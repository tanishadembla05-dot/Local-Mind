from fastapi import APIRouter
from pydantic import BaseModel
from typing import List

class DefineRequest(BaseModel):
    term: str
    context_files: List[str] = []
    language: str = "English"

@app.post("/define-term")
async def define_term(req: DefineRequest):
    # Construct a prompt tailored for your local offline LLM (Ollama/Llama.cpp)
    prompt = (
        f"Define the technical term '{req.term}' in exactly one simple, easy-to-understand "
        f"sentence in {req.language}. Do not use complex jargon or Markdown formatting."
    )
    
    # --- Replace this line with your actual local LLM generation call ---
    # ai_definition = local_llm.generate(prompt)
    
    # Placeholder mock response for verification:
    ai_definition = f"AI Definition: A clear, context-aware explanation of {req.term} tailored to your active syllabus in {req.language}."
    
    return {"definition": ai_definition}