"""
StudyBuddy AI - Flask Backend
=================================================
"Understand anything without leaving your notes."

This backend powers:
    - PDF upload & storage
    - AI-style explanation generation (NO API KEY REQUIRED)
    - Pinned notes persistence (stored as JSON, no database)

NOTE ON THE "AI" ENGINE
------------------------
This project intentionally ships WITHOUT any external AI API
(no OpenAI key, no internet call, nothing to configure).

Instead, `engine.py`-style logic below (see `generate_explanation`)
uses a lightweight, deterministic, rule-based text engine to build
a structured study-guide response (Simple Explanation, Example,
Analogy, Key Points, Exam Tip) purely from the text the student
selected.

If you later want real LLM-quality answers, you can swap out
`generate_explanation()` with a call to any AI provider of your
choice -- the rest of the app (frontend, routes, note-saving)
will keep working exactly the same, since the response shape
(JSON with the five sections) stays identical.

Author: StudyBuddy AI
"""

import os
import re
import json
import uuid
import random
from datetime import datetime

from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

import db as saved_explanations_db

# --------------------------------------------------------------------------
# App configuration
# --------------------------------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
NOTES_FOLDER = os.path.join(BASE_DIR, "notes")
NOTES_FILE = os.path.join(NOTES_FOLDER, "notes.json")

ALLOWED_EXTENSIONS = {"pdf"}
MAX_CONTENT_LENGTH = 50 * 1024 * 1024  # 50 MB upload limit

app = Flask(__name__)
app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH

# Ensure required folders exist even on a fresh clone
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(NOTES_FOLDER, exist_ok=True)
if not os.path.exists(NOTES_FILE):
    with open(NOTES_FILE, "w", encoding="utf-8") as f:
        json.dump([], f)

# Saved Explanations (SQLite) -- separate from the JSON-based pinned notes
# above. Creates studybuddy.db / the saved_explanations table on first run.
saved_explanations_db.init_db()


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------

def allowed_file(filename: str) -> bool:
    """Check whether an uploaded file has an allowed (.pdf) extension."""
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def read_notes() -> list:
    """Read all saved notes from the local JSON store."""
    try:
        with open(NOTES_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def write_notes(notes: list) -> None:
    """Persist the notes list back to the local JSON store."""
    with open(NOTES_FILE, "w", encoding="utf-8") as f:
        json.dump(notes, f, indent=2, ensure_ascii=False)


def split_sentences(text: str) -> list:
    """Very small, dependency-free sentence splitter."""
    text = text.strip().replace("\n", " ")
    sentences = re.split(r"(?<=[.!?])\s+", text)
    return [s.strip() for s in sentences if s.strip()]


def extract_key_terms(text: str, limit: int = 5) -> list:
    """
    Pull out likely 'important' words from the selected text.
    Heuristic: capitalized words, longer words, and words that
    aren't common stopwords are treated as candidate key terms.
    """
    stopwords = {
        "the", "a", "an", "is", "are", "was", "were", "of", "in", "on",
        "to", "and", "or", "for", "with", "as", "by", "this", "that",
        "it", "be", "has", "have", "had", "from", "at", "which", "such",
        "these", "those", "can", "will", "than", "into", "also", "not"
    }
    words = re.findall(r"[A-Za-z][A-Za-z\-]{2,}", text)
    seen = []
    for w in words:
        lw = w.lower()
        if lw in stopwords:
            continue
        if lw not in [s.lower() for s in seen]:
            seen.append(w)
    # Prefer longer / capitalized words first (likely more meaningful)
    seen.sort(key=lambda w: (not w[0].isupper(), -len(w)))
    return seen[:limit] if seen else ["this topic"]


def generate_explanation(selected_text: str, mode: str = "explain", question: str = "") -> dict:
    """
    Build a structured, study-guide-style explanation for the given
    selected text, entirely offline and without any external API.

    Returns a dict with keys:
        simple_explanation, example, analogy, key_points (list), exam_tip
    """
    text = selected_text.strip()
    sentences = split_sentences(text)
    key_terms = extract_key_terms(text)
    topic = key_terms[0] if key_terms else "this concept"

    first_sentence = sentences[0] if sentences else text

    # ---- Simple Explanation -------------------------------------------------
    if mode == "followup" and question:
        simple = (
            f"Regarding your follow-up question — \"{question}\" — here is how it "
            f"connects to \"{topic}\": {first_sentence} In short, focus on how "
            f"{topic.lower()} relates to the rest of the selected passage, since "
            f"that relationship is usually what exam questions probe."
        )
    else:
        if len(sentences) > 1:
            simple = (
                f"In simple terms, this passage is explaining {topic.lower()}. "
                f"{first_sentence} Put another way: the core idea boils down to "
                f"understanding how {topic.lower()} behaves and why it matters "
                f"in this context, rather than memorizing it word-for-word."
            )
        else:
            simple = (
                f"This is describing {topic.lower()}. Breaking it down: {first_sentence} "
                f"Think of it as one clear rule or fact you should be able to restate "
                f"in your own words during an exam."
            )

    # ---- Example -------------------------------------------------------------
    example_templates = [
        f"Imagine you had to explain '{topic}' to a junior student using only one "
        f"real scenario — you'd pick a situation where {topic.lower()} directly "
        f"determines the outcome, then walk through it step by step.",
        f"Suppose a question gives you a case involving {topic.lower()}. You would "
        f"first identify the key factor mentioned in your notes, then apply it the "
        f"same way it's described here to reach the answer.",
        f"A practical example: take a everyday situation similar to what's "
        f"described here, replace the technical terms with plain language, and "
        f"check whether {topic.lower()} still explains what happens.",
    ]
    example = random.Random(text).choice(example_templates)

    # ---- Real World Analogy ---------------------------------------------------
    analogy_templates = [
        f"Think of {topic.lower()} like a set of traffic rules — on their own "
        f"they're just instructions, but together they keep the whole system "
        f"(traffic, or in this case the concept) moving smoothly without collisions.",
        f"You can compare {topic.lower()} to a recipe: each ingredient (or rule) "
        f"plays a specific role, and if you skip or misunderstand one step, the "
        f"final result doesn't come out the way it should.",
        f"{topic} is a bit like the rules of a sport — they may seem arbitrary "
        f"until you watch the whole game, at which point you see exactly why "
        f"each rule exists.",
    ]
    analogy = random.Random(topic).choice(analogy_templates)

    # ---- Key Points -------------------------------------------------------------
    key_points = []
    if len(sentences) >= 2:
        key_points = sentences[:5]
    else:
        # Split long single sentence into clause-based points
        clauses = re.split(r",|;", text)
        clauses = [c.strip() for c in clauses if len(c.strip()) > 3]
        key_points = clauses[:5] if clauses else [text]

    if not key_points:
        key_points = [text[:140] + ("..." if len(text) > 140 else "")]

    # ---- Exam Tip -----------------------------------------------------------------
    tip_templates = [
        f"When {topic.lower()} shows up in an exam, examiners usually test whether "
        f"you understand WHY it works, not just the definition — so practice "
        f"explaining it out loud in one or two sentences.",
        f"Common mistake: students memorize {topic.lower()} word-for-word but "
        f"can't apply it to a new example. Practice applying it to a scenario "
        f"you make up yourself.",
        f"For {topic.lower()}, examiners love diagram-based or scenario-based "
        f"questions — make sure you can sketch or describe the process, not "
        f"just recite it.",
    ]
    exam_tip = random.Random(topic + "tip").choice(tip_templates)

    return {
        "simple_explanation": simple,
        "example": example,
        "analogy": analogy,
        "key_points": key_points,
        "exam_tip": exam_tip,
    }


# --------------------------------------------------------------------------
# Routes - Pages
# --------------------------------------------------------------------------

@app.route("/")
def index():
    """Render the main single-page application."""
    return render_template("index.html")


# --------------------------------------------------------------------------
# Routes - PDF Upload / Serving
# --------------------------------------------------------------------------

@app.route("/api/upload", methods=["POST"])
def upload_pdf():
    """Handle a PDF upload (via file picker or drag & drop)."""
    if "file" not in request.files:
        return jsonify({"success": False, "error": "No file part in request."}), 400

    file = request.files["file"]

    if file.filename == "":
        return jsonify({"success": False, "error": "No file selected."}), 400

    if not allowed_file(file.filename):
        return jsonify({"success": False, "error": "Only PDF files are supported."}), 400

    original_name = secure_filename(file.filename)
    unique_name = f"{uuid.uuid4().hex[:8]}_{original_name}"
    save_path = os.path.join(app.config["UPLOAD_FOLDER"], unique_name)
    file.save(save_path)

    return jsonify({
        "success": True,
        "filename": unique_name,
        "original_name": original_name,
        "url": f"/uploads/{unique_name}"
    })


@app.route("/uploads/<path:filename>")
def serve_upload(filename):
    """Serve an uploaded PDF file back to PDF.js on the frontend."""
    return send_from_directory(app.config["UPLOAD_FOLDER"], filename)


# --------------------------------------------------------------------------
# Routes - AI Explanation (local engine, no API key needed)
# --------------------------------------------------------------------------

@app.route("/api/explain", methods=["POST"])
def explain():
    """
    Generate a structured explanation for selected PDF text.

    Expected JSON body:
        {
            "text": "<selected text>",
            "page": 3,
            "document_name": "Chapter1.pdf"
        }

    Every successful explanation is automatically persisted to the
    "Saved Explanations" SQLite store, grouped under `document_name`.
    Re-requesting an explanation for the exact same text + PDF simply
    refreshes that existing entry's timestamp rather than duplicating it
    (see db.save_explanation).
    """
    data = request.get_json(silent=True) or {}
    selected_text = (data.get("text") or "").strip()
    page = data.get("page", None)
    document_name = (data.get("document_name") or "Untitled.pdf").strip() or "Untitled.pdf"

    if not selected_text:
        return jsonify({"success": False, "error": "No text provided."}), 400

    if len(selected_text) > 4000:
        selected_text = selected_text[:4000]

    result = generate_explanation(selected_text, mode="explain")

    saved = saved_explanations_db.save_explanation(
        pdf_filename=document_name,
        selected_text=selected_text,
        response=result,
        page=page,
    )

    return jsonify({
        "success": True,
        "selected_text": selected_text,
        "page": page,
        "response": result,
        "saved_explanation_id": saved["id"] if saved else None
    })


@app.route("/api/followup", methods=["POST"])
def followup():
    """
    Handle a follow-up question inside an existing explanation thread.

    Expected JSON body:
        {
            "text": "<original selected text>",
            "question": "<student's follow-up question>",
            "page": 3
        }
    """
    data = request.get_json(silent=True) or {}
    selected_text = (data.get("text") or "").strip()
    question = (data.get("question") or "").strip()
    page = data.get("page", None)

    if not selected_text or not question:
        return jsonify({"success": False, "error": "Missing text or question."}), 400

    result = generate_explanation(selected_text, mode="followup", question=question)

    return jsonify({
        "success": True,
        "question": question,
        "page": page,
        "response": result
    })


# --------------------------------------------------------------------------
# Routes - Notes (Pinned Explanations)
# --------------------------------------------------------------------------

@app.route("/api/notes", methods=["GET"])
def get_notes():
    """Return all saved (pinned) notes."""
    return jsonify({"success": True, "notes": read_notes()})


@app.route("/api/notes", methods=["POST"])
def save_note():
    """
    Pin a new note.

    Expected JSON body:
        {
            "page": 3,
            "selected_text": "...",
            "response": { ...explanation object... },
            "document_name": "Chapter1.pdf"
        }
    """
    data = request.get_json(silent=True) or {}
    selected_text = (data.get("selected_text") or "").strip()

    if not selected_text:
        return jsonify({"success": False, "error": "No selected text provided."}), 400

    notes = read_notes()

    note = {
        "id": uuid.uuid4().hex,
        "page": data.get("page"),
        "selected_text": selected_text,
        "response": data.get("response", {}),
        "document_name": data.get("document_name", "Untitled.pdf"),
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }

    notes.insert(0, note)
    write_notes(notes)

    return jsonify({"success": True, "note": note})


@app.route("/api/notes/<note_id>", methods=["DELETE"])
def delete_note(note_id):
    """Remove a pinned note by id."""
    notes = read_notes()
    filtered = [n for n in notes if n.get("id") != note_id]

    if len(filtered) == len(notes):
        return jsonify({"success": False, "error": "Note not found."}), 404

    write_notes(filtered)
    return jsonify({"success": True})


# --------------------------------------------------------------------------
# Routes - Saved Explanations (auto-saved, SQLite-backed)
# --------------------------------------------------------------------------
#
# These are distinct from the "Pinned Notes" routes above. Every call to
# /api/explain automatically writes/updates a row here -- the user never
# has to click anything to save an explanation. This section only exposes
# read (list / detail) and delete operations.

@app.route("/api/saved-explanations", methods=["GET"])
def list_saved_explanations():
    """
    Return every auto-saved explanation, grouped by PDF filename.

    Response shape:
        {
            "success": true,
            "grouped": {
                "Operating Systems.pdf": [
                    {"id": 1, "selected_text": "Deadlock", "page": 3, "timestamp": "..."},
                    ...
                ],
                "Machine Learning.pdf": [ ... ]
            }
        }
    """
    grouped = saved_explanations_db.get_all_grouped()
    return jsonify({"success": True, "grouped": grouped})


@app.route("/api/saved-explanations/<int:explanation_id>", methods=["GET"])
def get_saved_explanation(explanation_id):
    """
    Fetch a single saved explanation (including its full response body)
    by id. Used to load a previously generated explanation back into the
    AI panel WITHOUT calling the AI engine again.
    """
    record = saved_explanations_db.get_by_id(explanation_id)
    if not record:
        return jsonify({"success": False, "error": "Saved explanation not found."}), 404

    return jsonify({"success": True, "explanation": record})


@app.route("/api/saved-explanations/<int:explanation_id>", methods=["DELETE"])
def delete_saved_explanation(explanation_id):
    """Remove a single saved explanation by id."""
    deleted = saved_explanations_db.delete_explanation(explanation_id)
    if not deleted:
        return jsonify({"success": False, "error": "Saved explanation not found."}), 404

    return jsonify({"success": True})


# --------------------------------------------------------------------------
# Entry point
# --------------------------------------------------------------------------

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
