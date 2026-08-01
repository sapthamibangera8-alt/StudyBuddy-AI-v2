"""
StudyBuddy AI - Saved Explanations persistence
=================================================
Lightweight SQLite storage layer for the "Saved Explanations" feature.

Whenever a user requests an explanation for some selected text, the
result is automatically written to this store, keyed by
(pdf_filename, selected_text). Re-explaining the exact same passage
from the exact same PDF updates the existing row (fresh timestamp,
refreshed response) instead of creating a duplicate entry.

This module is intentionally separate from the existing `notes.json`
based "Pin" feature in app.py -- that feature is a manual, explicit
pin action from the user and is left completely untouched. Saved
Explanations, by contrast, happen automatically for every explanation
the AI engine generates.

No ORM is used, only the Python standard library `sqlite3`, so this
integrates cleanly into the existing project without adding new
dependencies.
"""

import os
import json
import sqlite3
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "studybuddy.db")


def get_connection() -> sqlite3.Connection:
    """Open a new connection to the SQLite database with row access by name."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the saved_explanations table if it doesn't already exist."""
    conn = get_connection()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS saved_explanations (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                pdf_filename  TEXT NOT NULL,
                selected_text TEXT NOT NULL,
                page          INTEGER,
                response_json TEXT NOT NULL,
                timestamp     TEXT NOT NULL,
                UNIQUE(pdf_filename, selected_text)
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def save_explanation(pdf_filename: str, selected_text: str, response: dict, page=None) -> dict:
    """
    Persist an auto-generated explanation.

    If a row already exists for this (pdf_filename, selected_text) pair,
    it is updated in place (fresh response + fresh timestamp) rather than
    duplicated -- this satisfies the "prevent duplicate entries" rule.

    Returns the saved row as a dict (id, pdf_filename, selected_text,
    page, timestamp) -- the response body itself is omitted here since
    the caller (the /api/explain route) already has it in hand.
    """
    pdf_filename = (pdf_filename or "Untitled.pdf").strip() or "Untitled.pdf"
    selected_text = (selected_text or "").strip()
    now = datetime.utcnow().isoformat() + "Z"
    response_json = json.dumps(response, ensure_ascii=False)

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO saved_explanations
                (pdf_filename, selected_text, page, response_json, timestamp)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(pdf_filename, selected_text) DO UPDATE SET
                response_json = excluded.response_json,
                page          = excluded.page,
                timestamp     = excluded.timestamp
            """,
            (pdf_filename, selected_text, page, response_json, now),
        )
        conn.commit()

        row = conn.execute(
            "SELECT id, pdf_filename, selected_text, page, timestamp "
            "FROM saved_explanations WHERE pdf_filename = ? AND selected_text = ?",
            (pdf_filename, selected_text),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_all_grouped() -> dict:
    """
    Return every saved explanation, grouped by PDF filename, newest first
    within each group.

    Shape:
        {
          "Operating Systems.pdf": [
              {"id": 12, "selected_text": "Deadlock", "page": 3, "timestamp": "..."},
              ...
          ],
          "Machine Learning.pdf": [ ... ]
        }
    """
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, pdf_filename, selected_text, page, timestamp
            FROM saved_explanations
            ORDER BY pdf_filename COLLATE NOCASE ASC, timestamp DESC
            """
        ).fetchall()
    finally:
        conn.close()

    grouped: dict = {}
    for row in rows:
        grouped.setdefault(row["pdf_filename"], []).append(
            {
                "id": row["id"],
                "selected_text": row["selected_text"],
                "page": row["page"],
                "timestamp": row["timestamp"],
            }
        )
    return grouped


def get_by_id(explanation_id: int):
    """Fetch a single saved explanation (including its full response body) by id."""
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM saved_explanations WHERE id = ?", (explanation_id,)
        ).fetchone()
    finally:
        conn.close()

    if not row:
        return None

    return {
        "id": row["id"],
        "pdf_filename": row["pdf_filename"],
        "selected_text": row["selected_text"],
        "page": row["page"],
        "response": json.loads(row["response_json"]),
        "timestamp": row["timestamp"],
    }


def delete_explanation(explanation_id: int) -> bool:
    """Delete a saved explanation by id. Returns True if a row was removed."""
    conn = get_connection()
    try:
        cur = conn.execute(
            "DELETE FROM saved_explanations WHERE id = ?", (explanation_id,)
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()
