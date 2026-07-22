# ===========================================
# 🗄️ DATABASE.PY — SQLite Persistence Layer
# LocalMind Study OS
# ===========================================
# Manages three tables:
#   1. documents   — uploaded PDF metadata
#   2. chat_history — conversation persistence per PDF
#   3. weak_topics  — concepts the student struggles with
# ===========================================

import sqlite3
import os
from datetime import datetime

# Database file lives next to main.py
DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "localmind.db")


def get_connection():
    """Get a new SQLite connection with row_factory for dict-like access."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create all required tables if they don't already exist.
    Called once at FastAPI startup."""
    conn = get_connection()
    cursor = conn.cursor()

    # --- Table 1: Uploaded Documents ---
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            pages INTEGER DEFAULT 0,
            status TEXT DEFAULT 'Ready',
            timestamp TEXT NOT NULL
        )
    """)

    # --- Table 2: Chat History (per PDF) ---
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS chat_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_name TEXT NOT NULL,
            sender TEXT NOT NULL,
            text TEXT NOT NULL,
            timestamp TEXT NOT NULL
        )
    """)

    # --- Table 3: Weak Topics Tracker ---
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS weak_topics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            topic_name TEXT NOT NULL UNIQUE,
            mistake_count INTEGER DEFAULT 1,
            last_failed_explanation TEXT,
            ai_analogy TEXT,
            timestamp TEXT NOT NULL
        )
    """)

    conn.commit()
    conn.close()
    print("✅ SQLite database initialized (localmind.db)")


# ===========================================
# 📄 DOCUMENT HELPERS
# ===========================================

def insert_document(name: str, pages: int, status: str = "Ready"):
    """Insert a new document record. If it already exists, update it."""
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()

    cursor.execute("""
        INSERT INTO documents (name, pages, status, timestamp)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
            pages = excluded.pages,
            status = excluded.status,
            timestamp = excluded.timestamp
    """, (name, pages, status, now))

    conn.commit()
    conn.close()


def get_all_documents():
    """Return all uploaded documents as a list of dicts."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM documents ORDER BY timestamp DESC")
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows


def get_document_by_id(doc_id: int):
    """Look up a single document by its ID. Returns dict or None."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def delete_document(doc_id: int) -> str | None:
    """Delete a document by ID. Returns the document's file path (name)
    so the caller can also clean up ChromaDB and the physical file.
    Returns None if the document was not found."""
    conn = get_connection()
    cursor = conn.cursor()

    # Fetch the name before deleting
    cursor.execute("SELECT name FROM documents WHERE id = ?", (doc_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return None

    file_path = row["name"]
    cursor.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
    conn.commit()
    conn.close()
    return file_path


# ===========================================
# 💬 CHAT HISTORY HELPERS
# ===========================================

def insert_chat_message(file_name: str, sender: str, text: str):
    """Save a single chat message (user or ai) linked to a PDF."""
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()

    cursor.execute("""
        INSERT INTO chat_history (file_name, sender, text, timestamp)
        VALUES (?, ?, ?, ?)
    """, (file_name, sender, text, now))

    conn.commit()
    conn.close()


def get_chat_history(file_name: str):
    """Retrieve all chat messages for a specific PDF, ordered chronologically."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT sender, text, timestamp FROM chat_history
        WHERE file_name = ?
        ORDER BY id ASC
    """, (file_name,))
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows


# ===========================================
# 🧠 WEAK TOPICS HELPERS
# ===========================================

def insert_or_update_weak_topic(topic_name: str, explanation: str, analogy: str):
    """Insert a new weak topic or increment its mistake_count if it exists."""
    conn = get_connection()
    cursor = conn.cursor()
    now = datetime.now().isoformat()

    cursor.execute("""
        INSERT INTO weak_topics (topic_name, mistake_count, last_failed_explanation, ai_analogy, timestamp)
        VALUES (?, 1, ?, ?, ?)
        ON CONFLICT(topic_name) DO UPDATE SET
            mistake_count = weak_topics.mistake_count + 1,
            last_failed_explanation = excluded.last_failed_explanation,
            ai_analogy = excluded.ai_analogy,
            timestamp = excluded.timestamp
    """, (topic_name, explanation, analogy, now))

    conn.commit()
    conn.close()


def get_all_weak_topics():
    """Return all weak topics ordered by mistake count (most struggled first)."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM weak_topics ORDER BY mistake_count DESC")
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows
