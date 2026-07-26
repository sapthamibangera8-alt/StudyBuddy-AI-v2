#StudyBuddy AI

Understand anything without leaving your notes.

StudyBuddy AI is a PDF-first study companion. You open your notes as a normal
PDF, and whenever something doesn't make sense, you select the word,
sentence, or paragraph and click Explain. A structured, study-guide
style explanation appears right next to the PDF — you never leave the page.

> No API key required StudyBuddy AI ships with its own lightweight,
> offline explanation engine, so it runs out of the box with zero
> configuration. 

>How the AI Engine Works

 Overview

Most "chat with your PDF" tools force you into a separate chatbot window,
disconnected from the page you were actually reading. StudyBuddy AI takes
the opposite approach:

- The PDF stays the main focus of the screen at all times.
- Explanations open in a side panel that lives on the same page
  never a popup, never a redirect, never a new tab.
- Every explanation is a mini study guide: Simple Explanation, Example,
  Real World Analogy, Key Points, and an Exam Tip — not just a wall of text.
- You can pin any explanation as a note, and it's automatically linked
  to the page number, the selected text, and a timestamp.


Features

PDF Viewer
- Upload PDF (file picker)
- Drag & drop PDF
- PDF.js rendering (continuous scroll, one canvas per page)
- Zoom in / out
- Page navigation (prev / next / jump to page)
- Page thumbnails in the sidebar
- Search inside the PDF (with jump-to-result)
- Native text selection (word, sentence, or paragraph)
- Dark mode (default) with a light mode toggle

AI Study Panel
- Floating Explain button appears on text selection
- Response streams into a right-side panel (~25–30% width)
- Beautifully formatted study-guide response:
  - Selected Text
  - Simple Explanation
  - Example
  - Real World Analogy
  - Key Points
  - Exam Tip
-  Expand — panel grows to 50% width (PDF shrinks to 50%), no new page
-  Pin Response — saves the explanation as a note (JSON, no database)
-  Pinned text stays highlighted inside the PDF
-  Ask Follow-up— keep asking questions in the same panel/thread

Notes
- Every pinned note stores: page number, selected text, full explanation,
  document name, and timestamp
- Notes are listed in the sidebar and clickable to reopen instantly
- Stored locally as JSON — no database required


 Architecture

- Frontend:Plain HTML/CSS/JavaScript — no build step, no framework.
- Backend:A single Flask app (app.py) exposing a small REST API.
- AI: A deterministic, rule-based text engine (see below) — not a
  wrapper around any paid API, so the whole app runs fully offline.
- Storage: Flat JSON file (notes/notes.json) for notes, and the
  filesystem (uploads/) for PDFs. No database engine to install or manage.


Folder Structure

studybudyai/
├── app.py                 # Flask backend (routes + local AI engine)
├── requirements.txt        # Python dependencies
├── README.md               # This file
├── .gitignore
├── templates/
│   └── index.html          # Single-page app shell
├── static/
│   ├── css/
│   │   └── style.css       # Dark-themed, Notion/Linear-inspired styling
│   └── js/
│       └── app.js          # PDF.js integration, selection, AI panel, notes
├── uploads/                 # Uploaded PDFs are stored here
└── notes/
    └── notes.json           # Pinned notes, stored as JSON (auto-created)


Installation

Requirements: Python 3.9+

bash
# 1. Move into the project folder
cd studybudyai

# 2. (Recommended) Create a virtual environment
python -m venv venv
source venv/bin/activate      # On Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt


That's it — there is no API key to configure and no database to set
up


##  How to Run

```bash
python app.py
```

Then open your browser at:

http://localhost:5000

Upload or drag-and-drop a PDF, select any text inside it, and click Explain


 How the AI Engine Works

StudyBuddy AI's explanation engine (inside `app.py`, function
`generate_explanation`) is a **rule-based, deterministic text generator**.
It does **not** call any external AI API and needs **no API key**. Given
the text you selected, it:

1. Splits it into sentences and extracts likely key terms.
2. Builds a **Simple Explanation** by rephrasing the first sentence around
   the detected topic.
3. Generates a templated **Example** and **Real World Analogy** that
   reference the topic.
4. Produces **Key Points** by splitting the passage into its component
   sentences or clauses.
5. Adds a generic but relevant **Exam Tip**.

This keeps the project **100% runnable offline**, with zero setup cost —
perfect for demos, coursework, or as a foundation to plug in a real
language model later.

---

## 🔌 Using a Real LLM Instead (Optional)

If you'd like genuinely intelligent explanations later, you only need to
change **one function** — everything else (frontend, routes, note storage)
stays exactly the same, because the response shape is already an object
with `simple_explanation`, `example`, `analogy`, `key_points`, and
`exam_tip`.

Open `app.py` and replace the body of `generate_explanation()` with a call
to any AI provider of your choice (OpenAI, Anthropic, a local model via
Ollama, etc.), returning a dictionary in the same shape. No other file
needs to change.

---

## 🖼 Screenshots

> Add your own screenshots here once you run the app locally.

- `docs/screenshot-viewer.png` — PDF viewer with sidebar
- `docs/screenshot-explain.png` — Explain panel open
- `docs/screenshot-expand.png` — Expanded AI panel
- `docs/screenshot-notes.png` — Pinned notes sidebar

---

## 🚀 Future Scope

- Multi-PDF library / recently opened documents
- Export pinned notes to Markdown or PDF
- Voice-based follow-up questions
- Collaborative notes (shared study groups)
- Optional real LLM integration toggle in settings
- Persistent per-page highlight overlays that survive zoom/re-render

---

## 🤝 Contribution Guide

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Keep the frontend dependency-free (vanilla JS/CSS) unless discussed
4. Follow the existing code style and add comments for non-obvious logic
5. Test that the app still runs with `python app.py` before opening a PR
6. Submit a pull request with a clear description of the change

---

