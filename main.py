# pyrefly: ignore [missing-import]
from fastapi import FastAPI, HTTPException, UploadFile, File
# pyrefly: ignore [missing-import]
from fastapi.middleware.cors import CORSMiddleware
# pyrefly: ignore [missing-import]
from fastapi.responses import StreamingResponse
# pyrefly: ignore [missing-import]
from pydantic import BaseModel
from typing import List, Optional
import requests
import json
import os
import re
import shutil

# --- Imports for SQLite Persistence ---
import database

# --- Imports for RAG ---
# pyrefly: ignore [missing-import]
import fitz  # PyMuPDF
# pyrefly: ignore [missing-import]
import chromadb
# pyrefly: ignore [missing-import]
from chromadb.utils import embedding_functions

# Initialize your offline backend engine
app = FastAPI()

# --- Initialize SQLite database on startup ---
@app.on_event("startup")
def startup_event():
    database.init_db()
    os.makedirs("./uploads", exist_ok=True)
    print("📂 Upload directory ready (./uploads)")
    
    # Clean up orphaned ChromaDB embeddings (files that no longer exist on disk)
    try:
        all_items = collection.get()
        if all_items and all_items['metadatas']:
            orphaned_ids = []
            seen_sources = set()
            for i, meta in enumerate(all_items['metadatas']):
                source = meta.get('source', '')
                if source and not os.path.exists(source):
                    orphaned_ids.append(all_items['ids'][i])
                    seen_sources.add(source)
            if orphaned_ids:
                collection.delete(ids=orphaned_ids)
                print(f"🧹 Cleaned up {len(orphaned_ids)} orphaned ChromaDB chunks from: {seen_sources}")
            else:
                print("✅ ChromaDB is clean — no orphaned embeddings found.")
    except Exception as cleanup_err:
        print(f"⚠️ ChromaDB cleanup warning: {cleanup_err}")

# Enable CORS for React
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Vector Database
chroma_client = chromadb.PersistentClient(path="./chroma_db")
embedding_model = embedding_functions.SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
collection = chroma_client.get_or_create_collection(name="localmind_docs", embedding_function=embedding_model)

# ==========================================
# 📝 REQUEST MODELS
# ==========================================
class AskRequest(BaseModel):
    file_path: Optional[str] = None          # Legacy single-file (backwards compat)
    target_files: Optional[List[str]] = None  # New multi-file parameter
    question: str
    user_language: Optional[str] = "English"

class FlashcardRequest(BaseModel):
    file_path: Optional[str] = None
    target_files: Optional[List[str]] = None
    user_language: Optional[str] = "English"

class FeynmanRequest(BaseModel):
    file_path: Optional[str] = None
    target_files: Optional[List[str]] = None
    user_explanation: str
    chat_history: Optional[List[dict]] = None  # [{"sender": "user"|"ai", "text": "..."}]
    user_language: Optional[str] = "English"

class PlannerRequest(BaseModel):
    file_path: Optional[str] = None
    target_files: Optional[List[str]] = None
    exam_date: str
    user_language: Optional[str] = "English"

class ChatMessageRequest(BaseModel):
    file_name: str
    user_text: str
    ai_text: str

class WeakTopicRequest(BaseModel):
    topic: str
    context: str

class DefineTermRequest(BaseModel):
    term: str
    target_files: Optional[List[str]] = None


def resolve_target_files(target_files: Optional[List[str]], file_path: Optional[str]) -> List[str]:
    """Resolve which files to query against.
    Prefers target_files list; falls back to wrapping file_path in a list.
    Returns empty list if neither is provided."""
    if target_files and len(target_files) > 0:
        return target_files
    if file_path:
        return [file_path]
    return []

def get_language_directive(user_language: str) -> str:
    """Return a language instruction to inject into prompts. Empty if English."""
    if not user_language or user_language.lower() == "english":
        return ""
    return f"""\n\nPRIMARY DIRECTIVE (ROLE): You are an expert, intelligent Study Tutor. Your absolute main goal is to read the provided document context and directly ANSWER the user's query or provide the requested summary. DO NOT just repeat or translate the user's question. Act as a teacher and give the actual answer based on the context.

SECONDARY DIRECTIVE (LANGUAGE & SCRIPT PURITY): The user's interface language is {user_language}. You must output your final educational answer EXCLUSIVELY in the native script and alphabet of {user_language} (e.g., Devanagari for Hindi). Direct phonetic transliteration is required for technical computer science terms (e.g., 'VPC' becomes 'वीपीसी', 'RAG' becomes 'रैग'). Absolutely no English A-Z characters are allowed in the final output. 
   
Remember: Answer the question first, but write that answer strictly in the target script."""

# ==========================================
# 🧠 CORE RAG FUNCTIONS
# ==========================================
def process_pdf(file_path: str, force_reembed: bool = False):
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"⚠️ PDF File not found in backend folder: {file_path}")
        
    existing_docs = collection.get(where={"source": file_path})
    if existing_docs and existing_docs['ids']:
        if force_reembed:
            # Delete old chunks to force fresh embedding
            collection.delete(ids=existing_docs['ids'])
            print(f"🔄 Re-embedding {file_path} (deleted {len(existing_docs['ids'])} old chunks)")
        else:
            print(f"✅ Skipping embedding. {file_path} already exists.")
            return 

    print(f"📄 Extracting text from {file_path}...")
    doc = fitz.open(file_path)
    text = ""
    for page in doc:
        text += page.get_text()
    doc.close()
    
    # Log extraction quality
    clean_text = text.strip()
    print(f"📊 Extracted {len(clean_text)} characters from {file_path}")
    if len(clean_text) < 50:
        print(f"⚠️ WARNING: Very little text extracted from {file_path}. PDF may be image-based.")
        
    chunk_size = 800
    overlap = 100
    chunks = []
    for i in range(0, len(clean_text), chunk_size - overlap):
        chunk = clean_text[i:i+chunk_size].strip()
        if len(chunk) > 20:  # Skip tiny fragments
            chunks.append(chunk)
    
    if len(chunks) == 0 and len(clean_text) > 0:
        chunks = [clean_text]  # Use whatever we got
    
    for i, chunk in enumerate(chunks):
        collection.add(
            documents=[chunk],
            metadatas=[{"source": file_path, "chunk": i}],
            ids=[f"{file_path}_chunk_{i}"]
        )
    print(f"✅ Embedded {len(chunks)} chunks for {file_path}")

def get_relevant_context(query: str, target_files: List[str] = None, n_results: int = 3):
    """Query ChromaDB for relevant context.
    - If target_files is a non-empty list, filter to those specific documents.
    - If target_files is empty/None, search across ALL documents."""
    query_kwargs = {
        "query_texts": [query],
        "n_results": n_results
    }
    
    # Apply source filter only when specific files are selected
    if target_files and len(target_files) > 0:
        if len(target_files) == 1:
            query_kwargs["where"] = {"source": target_files[0]}
        else:
            query_kwargs["where"] = {"source": {"$in": target_files}}
    
    try:
        results = collection.query(**query_kwargs)
        if results and results['documents'] and results['documents'][0]:
            context = " ".join(results['documents'][0])
            print(f"📎 Retrieved {len(context)} chars of context for query: '{query[:60]}...'")
            return context
    except Exception as e:
        print(f"⚠️ ChromaDB query error: {e}")
    return ""

# ==========================================
# 🚀 FASTAPI ENDPOINTS
# ==========================================

@app.get("/")
def read_root():
    return {"status": "success", "message": "LocalMind Python Engine is running 100% offline!"}

@app.post("/reset-embeddings")
def reset_embeddings():
    """Wipe ALL ChromaDB embeddings so documents get freshly re-embedded on next use."""
    try:
        all_items = collection.get()
        if all_items and all_items['ids'] and len(all_items['ids']) > 0:
            collection.delete(ids=all_items['ids'])
            count = len(all_items['ids'])
            print(f"🧹 Reset: Deleted {count} embeddings from ChromaDB.")
            return {"status": "reset", "deleted_chunks": count}
        return {"status": "already_empty", "deleted_chunks": 0}
    except Exception as e:
        print(f"❌ Reset error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
# --- 0a. SINGLE PDF UPLOAD (backwards compat) ---
@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    """Accept a single PDF upload, save it, embed it, and register it in SQLite."""
    try:
        safe_name = file.filename.replace("..", "").replace("/", "_").replace("\\", "_")
        save_path = os.path.join("./uploads", safe_name)

        with open(save_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        print(f"📥 Saved uploaded PDF: {save_path}")

        process_pdf(save_path, force_reembed=True)

        doc = fitz.open(save_path)
        page_count = len(doc)
        doc.close()

        database.insert_document(name=save_path, pages=page_count, status="Ready")

        return {
            "status": "success",
            "file_path": save_path,
            "pages": page_count,
            "message": f"{safe_name} uploaded and embedded successfully."
        }

    except Exception as e:
        print(f"❌ Upload error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# --- 0b. MULTI-PDF UPLOAD ---
@app.post("/upload-pdfs")
async def upload_pdfs(files: List[UploadFile] = File(...)):
    """Accept multiple PDF uploads at once. Each file is saved, embedded,
    and registered in SQLite individually."""
    results = []
    errors = []

    for file in files:
        try:
            safe_name = file.filename.replace("..", "").replace("/", "_").replace("\\", "_")
            save_path = os.path.join("./uploads", safe_name)

            with open(save_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            print(f"📥 Saved uploaded PDF: {save_path}")

            process_pdf(save_path, force_reembed=True)

            doc = fitz.open(save_path)
            page_count = len(doc)
            doc.close()

            database.insert_document(name=save_path, pages=page_count, status="Ready")

            results.append({
                "file_path": save_path,
                "filename": safe_name,
                "pages": page_count,
                "status": "Ready"
            })
        except Exception as e:
            print(f"❌ Error processing {file.filename}: {str(e)}")
            errors.append({"filename": file.filename, "error": str(e)})

    return {
        "status": "success" if len(errors) == 0 else "partial",
        "uploaded": results,
        "errors": errors,
        "message": f"{len(results)} file(s) uploaded successfully. {len(errors)} error(s)."
    }

# --- DOCUMENT LIST ---
@app.get("/documents")
def get_documents():
    """Return all uploaded documents from SQLite."""
    return {"documents": database.get_all_documents()}

# --- DELETE DOCUMENT ---
@app.delete("/documents/{doc_id}")
def delete_document_endpoint(doc_id: int):
    """Delete a document from SQLite, ChromaDB, and disk."""
    try:
        file_path = database.delete_document(doc_id)
        if not file_path:
            raise HTTPException(status_code=404, detail="Document not found.")

        # Remove chunks from ChromaDB
        try:
            existing = collection.get(where={"source": file_path})
            if existing and existing['ids']:
                collection.delete(ids=existing['ids'])
                print(f"🗑️ Removed {len(existing['ids'])} chunks from ChromaDB for: {file_path}")
        except Exception as chroma_err:
            print(f"⚠️ ChromaDB cleanup warning: {str(chroma_err)}")

        # Delete the physical file
        if os.path.exists(file_path):
            os.remove(file_path)
            print(f"🗑️ Deleted file from disk: {file_path}")

        return {"status": "deleted", "file_path": file_path}

    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Delete error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# --- CHAT HISTORY ---
@app.get("/history/{file_name:path}")
def get_history(file_name: str):
    """Return saved chat history for a specific PDF."""
    return {"history": database.get_chat_history(file_name)}

@app.post("/history")
def save_history(request: ChatMessageRequest):
    """Save a user+AI message pair to chat history."""
    database.insert_chat_message(request.file_name, "user", request.user_text)
    database.insert_chat_message(request.file_name, "ai", request.ai_text)
    return {"status": "saved"}

# --- WEAK TOPIC TRACKER ---
@app.post("/log-weak-topic")
def log_weak_topic(request: WeakTopicRequest):
    """Log a weak topic: uses Ollama to generate a simple analogy, then saves to SQLite."""
    try:
        analogy_prompt = f"""You are a friendly tutor. A student is struggling with the concept: "{request.topic}".
Context of their confusion: "{request.context}"

Generate exactly 2 short sentences: a simple, real-world analogy that explains this concept
using everyday objects (like libraries, kitchens, filing cabinets, water pipes, etc.).
Keep it under 40 words total. Do NOT use any markdown formatting."""

        payload = {
            "model": "llama3.2",
            "prompt": analogy_prompt,
            "stream": False,
            "options": {"num_predict": 100, "temperature": 0.4}
        }

        response = requests.post("http://localhost:11434/api/generate", json=payload, timeout=30)
        ai_analogy = response.json().get("response", "No analogy generated.").strip()

        database.insert_or_update_weak_topic(
            topic_name=request.topic,
            explanation=request.context,
            analogy=ai_analogy
        )

        return {"status": "logged", "topic": request.topic, "analogy": ai_analogy}

    except Exception as e:
        print(f"❌ Weak topic error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/weak-topics")
def get_weak_topics():
    """Return all logged weak topics from SQLite."""
    return {"topics": database.get_all_weak_topics()}

# --- 1. CHAT TUTOR ---
@app.post("/ask-pdf")
async def ask_pdf(request: AskRequest):
    try:
        files = resolve_target_files(request.target_files, request.file_path)
        # Ensure all selected PDFs are embedded
        for f in files:
            process_pdf(f)
        context = get_relevant_context(request.question, target_files=files)
        
        # Guard: if no context was retrieved, tell the user honestly
        if not context or len(context.strip()) < 30:
            context_note = "[NO MEANINGFUL CONTEXT FOUND — The PDF may contain mostly images, charts, or non-extractable content.]"
        else:
            context_note = context
        
        prompt = f"""You are LocalMind, an expert, distraction-free tutor.

ABSOLUTE RULE — CONTEXT-ONLY ANSWERS:
You must ONLY describe and reference information that is EXPLICITLY present in the context below. 
Do NOT invent, assume, guess, or hallucinate ANY content that is not directly stated in the context.
If the context contains placeholder text like "Lorem ipsum", you MUST say the document contains placeholder/dummy text.
If the context is empty, minimal, or says NO MEANINGFUL CONTEXT FOUND, you MUST honestly say: "The document doesn't contain enough extractable text to answer this question. The PDF may consist of images, charts, or scanned content that I cannot read."
NEVER fabricate topics, concepts, or summaries that are not in the context.

OTHER RULES:
1. LENGTH: Short answers for simple questions (1-2 lines). Detailed answers for complex ones.
2. LANGUAGE: Respond in the same language as the question. Keep technical terms in English.
3. FORMATTING: Use **bold** for key terms, bullet lists, and `code` for identifiers.

Context from the document:
---
{context_note}
---

Question: {request.question}
Answer:{get_language_directive(request.user_language)}"""

        def generate_response():
            payload = {
                "model": "llama3.2", 
                "prompt": prompt,
                "stream": True,
                "options": {"temperature": 0.4}
            }
            with requests.post("http://localhost:11434/api/generate", json=payload, stream=True) as r:
                for line in r.iter_lines():
                    if line:
                        chunk = json.loads(line)
                        if "response" in chunk:
                            yield chunk["response"]

        return StreamingResponse(generate_response(), media_type="text/plain")

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- NEW: DEFINE TERM (Dynamic Jargon Decoder) ---
@app.post("/define-term")
async def define_term(request: DefineTermRequest):
    """Dynamically query the local LLM to return a 1-sentence dictionary definition,
    utilizing the context_files for RAG grounding."""
    try:
        # Get relevant context if target files are provided
        context = ""
        if request.target_files and len(request.target_files) > 0:
            for f in request.target_files:
                try:
                    process_pdf(f)
                except Exception:
                    pass  # Skip if file not found; still define the term
            context = get_relevant_context(request.term, target_files=request.target_files, n_results=2)

        define_prompt = f"""You are a concise technical dictionary. Define the term "{request.term}" in exactly ONE sentence.

RULES:
- Your definition must be a single, clear, factual sentence — no more than 30 words.
- If document context is provided, ground your definition in that context.
- Do NOT use any markdown formatting, bullet points, or line breaks.
- Do NOT start with "The term..." or repeat the term itself at the beginning.
- Example format: "A process by which data is transformed into a fixed-size hash value for efficient lookup."

{f'Document Context: {context}' if context else ''}
Term to define: {request.term}
Definition:"""

        payload = {
            "model": "llama3.2",
            "prompt": define_prompt,
            "stream": False,
            "options": {"num_predict": 80, "temperature": 0.2}
        }

        response = requests.post("http://localhost:11434/api/generate", json=payload, timeout=45)
        definition = response.json().get("response", "Definition not available.").strip()

        # Clean up: take only the first sentence if LLM rambles
        first_sentence = definition.split('.')[0].strip()
        if first_sentence and not first_sentence.endswith('.'):
            first_sentence += '.'

        return {"definition": first_sentence}

    except requests.exceptions.Timeout:
        return {"definition": "Definition timed out. Try again."}
    except Exception as e:
        print(f"❌ Define term error: {str(e)}")
        return {"definition": f"Could not define: {request.term}"}

# --- 2. HIGH-SPEED FLASHCARD GENERATOR ---
@app.post("/generate-flashcards")
async def generate_flashcards(request: FlashcardRequest):
    try:
        files = resolve_target_files(request.target_files, request.file_path)
        print(f"\n⏳ [1/3] Processing PDFs: {files}...")
        for f in files:
            process_pdf(f)
        
        print("🔍 [2/3] Searching for key concepts...")
        context = get_relevant_context("definitions, core concepts, summary", target_files=files, n_results=4)
        
        prompt = f"""You are a strict academic quiz engine. Your job is to extract educational key concepts from the provided text and convert them into flashcards.

CRITICAL LANGUAGE RULES:
- You must write all questions and answers ENTIRELY in the English language.
- Use ONLY standard Latin/English alphanumeric characters (A-Z, a-z, 0-9) and standard punctuation.
- Absolutely NO Chinese, Japanese, Cyrillic, or foreign Unicode characters are allowed under any circumstances.

CRITICAL FORMATTING RULES:
- Generate exactly 3 distinct, high-quality study flashcards from the provided document context.
- Do NOT output JSON. Do NOT write any introductory or summary text.
- Use the EXACT text delimiter format below to separate each card:

Q: [Insert Question]
A: [Insert Answer]
===
Q: [Insert Next Question]
A: [Insert Next Answer]
===

Context: {context}{get_language_directive(request.user_language)}"""

        payload = {
            "model": "llama3.2",
            "prompt": prompt,
            "stream": False,
            "options": {
                "num_predict": 600,
                "temperature": 0.2
            }
        }
        
        print("🤖 [3/3] AI is generating flashcards...")
        response = requests.post("http://localhost:11434/api/generate", json=payload, timeout=None)
        response_data = response.json()
        
        raw_text = response_data.get("response", "")
        
        # Parse plain-text delimiter format: Q:/A: separated by ===
        flashcards = []
        segments = raw_text.split("===")
        for segment in segments:
            segment = segment.strip()
            if not segment:
                continue
            q_match = re.search(r'Q:\s*(.+)', segment)
            a_match = re.search(r'A:\s*(.+(?:\n.+)*)', segment)
            if q_match and a_match:
                question = q_match.group(1).strip()
                answer = a_match.group(1).strip()
                if question and answer:
                    flashcards.append({"question": question, "answer": answer})
        
        # Fallback if parsing produced no valid cards
        if len(flashcards) == 0:
            print("⚠️ AI text parsing failed. Fallback triggered.")
            flashcards = [
                {"question": "AI output could not be parsed!", "answer": "Please click Generate Flashcards again."},
                {"question": "What is Active Recall?", "answer": "Testing yourself instead of just reading passively!"}
            ]
            
        return {"flashcards": flashcards}

    except requests.exceptions.Timeout:
        print("❌ Error: AI took too long!")
        return {"error": "AI took too long to respond. Try again!"}
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# --- 3. FEYNMAN SIMULATOR (with Secret Grading) ---
@app.post("/feynman-evaluate")
async def evaluate_feynman(request: FeynmanRequest):
    try:
        files = resolve_target_files(request.target_files, request.file_path)
        for f in files:
            process_pdf(f)
        context = get_relevant_context(request.user_explanation, target_files=files, n_results=2)
        
        # Build conversation history string for context
        history_text = ""
        if request.chat_history and len(request.chat_history) > 0:
            recent_history = request.chat_history[-10:]  # Last 10 messages for context
            history_lines = []
            for msg in recent_history:
                role = "Teacher" if msg.get("sender") == "user" else "Student (You)"
                history_lines.append(f"{role}: {msg.get('text', '')}")
            history_text = "\n".join(history_lines)
        
        # ===== STEP 1: Generate the conversational reply =====
        feynman_prompt = f"""You are a beginner student talking to your teacher. The user is the teacher who is explaining concepts to you.

ABSOLUTE PROHIBITIONS — You must NEVER output ANY of the following:
- State numbers (e.g., "State 1", "State 2", "State 3")
- Percentages or scores (e.g., "100% Right", "80% correct")
- Evaluation metrics, rubrics, or any internal assessment text
- Keep ALL scoring and evaluation strictly internal. Your visible output must be PURE conversational dialogue only.

Textbook context (ground truth): {context}

{f'Previous conversation:\\n{history_text}\\n' if history_text else ''}Teacher\'s latest explanation: "{request.user_explanation}"

CONTEXT MEMORY — READ THIS CAREFULLY:
Study the conversation history above. If a question has already been asked AND the teacher has answered it, you are FORBIDDEN from repeating that question or acting completely ignorant about it. You must progress the learning conversation naturally — ask a NEW follow-up question about a DIFFERENT aspect, go deeper into a sub-concept, or acknowledge your growing understanding.

BEHAVIORAL GUIDELINES:
- If their explanation is completely wrong: Gently push back and share what you think the concept actually means based on the textbook context.
- If their explanation is partially correct or uses too much jargon: Ask ONE specific, realistic beginner follow-up question about a part you still find confusing. It MUST be a question you have NOT asked before.
- If their explanation is perfect and uses a clear, solid analogy: You MUST respond with exactly: "Wow, I completely understand now! That makes perfect sense. Let\'s move on to the next topic!" — then stop asking questions entirely.

ADDITIONAL RULES:
- LANGUAGE MIRRORING: Respond in the EXACT same language the teacher used. Preserve technical terms in English.
- Keep your response to 2-4 sentences maximum.
- Do NOT repeat yourself. Do NOT ask a question you already asked.{get_language_directive(request.user_language)}"""

        ollama_payload = {
            "model": "llama3.2", 
            "prompt": feynman_prompt,
            "stream": False,
            "options": {"num_predict": 250, "temperature": 0.3}
        }

        response = requests.post("http://localhost:11434/api/generate", json=ollama_payload)
        response_data = response.json()
        reply = response_data.get("response", "I'm still a bit confused, can you explain that again?")

        # ===== STEP 2: Secret grading call =====
        grade = None
        try:
            grading_prompt = f"""You are a strict academic grading engine. Evaluate the teacher's explanation below against the textbook ground truth.

Textbook context (ground truth): {context}

Teacher's explanation: "{request.user_explanation}"

GRADING RUBRIC:
- A: Explanation is accurate, clear, and uses simple language or analogies. Demonstrates deep understanding.
- B: Explanation is mostly correct with minor gaps or slight jargon. Shows good understanding.
- C: Explanation is partially correct but has notable inaccuracies, excessive jargon, or is confusing.
- F: Explanation is fundamentally wrong, irrelevant, or demonstrates no understanding.

RULES:
- Output ONLY a single uppercase letter: A, B, C, or F
- Do NOT output any other text, explanation, or formatting.
- No sentences, no punctuation beyond the letter, no markdown.

Grade:"""

            grade_payload = {
                "model": "llama3.2",
                "prompt": grading_prompt,
                "stream": False,
                "options": {"num_predict": 5, "temperature": 0.1}
            }

            grade_response = requests.post("http://localhost:11434/api/generate", json=grade_payload, timeout=15)
            grade_raw = grade_response.json().get("response", "").strip().upper()

            # Extract only a valid grade letter
            grade_match = re.search(r'[ABCF]', grade_raw)
            if grade_match:
                grade = grade_match.group(0)
            else:
                grade = None  # Don't show grade if LLM gave garbage
                print(f"⚠️ Feynman grade could not be parsed from: '{grade_raw}'")

        except Exception as grade_err:
            print(f"⚠️ Feynman grading failed (non-critical): {str(grade_err)}")
            grade = None  # Grading failure is non-critical; reply still works

        result = {"reply": reply}
        if grade:
            result["grade"] = grade

        return result
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/generate-study-plan")
async def generate_study_plan(request: PlannerRequest):
    try:
        files = resolve_target_files(request.target_files, request.file_path)
        print(f"\n📅 [Planner] Starting plan for: {files}")
        for f in files:
            process_pdf(f)
        
        context = get_relevant_context("Table of Contents, main chapters, topics", target_files=files, n_results=1)
        
        prompt = f"""You are a study coach. Create a focused study plan based on the document context and exam date.

CRITICAL RULES:
- You must write all output ENTIRELY in English.
- Do NOT output JSON, markdown, or any formatting.
- Use the EXACT delimiter format below for each day.

OUTPUT FORMAT (use exactly this pattern):
Day 1 || Topic Title Here || Study goal description here ===
Day 2 || Next Topic || Next goal description ===
Day 3 || Another Topic || Another goal ===

Document Context: {context}
Exam Date: {request.exam_date}

Generate a realistic study plan with 5-8 days of coverage. Each day should cover a different topic from the document.{get_language_directive(request.user_language)}"""
        
        payload = {
            "model": "llama3.2",
            "prompt": prompt,
            "stream": False,
            "options": {
                "num_predict": 800, # Increased so it has plenty of room to finish
                "temperature": 0.2
            }
        }
        
        print("🤖 [Planner] Sending to Ollama...")
        response = requests.post("http://localhost:11434/api/generate", json=payload, timeout=None)
        
        raw_result = response.json().get("response", "")
        print(f"✅ [Planner] Raw AI Output: {raw_result}")
        
        # Parse plain-text delimiter format: Day X || Topic || Goal separated by ===
        plan_data = []
        segments = raw_result.split("===")
        for segment in segments:
            segment = segment.strip()
            if not segment:
                continue
            parts = segment.split("||")
            if len(parts) >= 3:
                day_part = parts[0].strip()
                topic = parts[1].strip()
                goal = parts[2].strip()
                day_match = re.search(r'\d+', day_part)
                day_num = int(day_match.group()) if day_match else len(plan_data) + 1
                plan_data.append({"day": day_num, "topic": topic, "goal": goal})
        
        # Fallback if parsing produced no valid entries
        if len(plan_data) == 0:
            print("⚠️ Planner text parsing failed. Fallback triggered.")
            plan_data = [{"day": 1, "topic": "AI Formatting Error", "goal": "The AI output could not be parsed. Try generating again!"}]
        
        # Inject weak topics as urgent revision blocks for Day 1 & Day 2
        weak_topics = database.get_all_weak_topics()
        revision_blocks = []
        for i, wt in enumerate(weak_topics[:2]):  # Top 2 weak topics
            revision_blocks.append({
                "day": i + 1,
                "topic": f"Urgent Revision: {wt['topic_name']}",
                "goal": f"Review your flagged weak spot: {wt['topic_name']} before proceeding. (Flagged {wt['mistake_count']} time{'s' if wt['mistake_count'] != 1 else ''})"
            })
        if revision_blocks:
            plan_data = revision_blocks + plan_data
                
        return {"plan": plan_data}
            
    except Exception as e:
        print(f"❌ [Planner] Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
