## StudyBuddy AI

Understand anything without leaving your notes.

StudyBuddy AI is a simple PDF-based study companion designed to make studying easier and less distracting.

You can open your class notes or study material as a PDF and read them normally. Whenever you come across a word, sentence, or paragraph that you don't understand, just select it and click **Explain**.

StudyBuddy AI then shows an easy-to-understand explanation beside your PDF. You don't need to open another website, switch between tabs, or copy and paste the text into a chatbot.

The idea is simple: **your notes stay in front of you, and help is always just one click away.**

### No API Key Required

StudyBuddy AI comes with a lightweight explanation engine that works locally. You don't need to create an account, add an API key, or configure an external AI service.

This makes the project easy to set up and useful even when you're working offline.

---

## How StudyBuddy AI Works

Most "Chat with PDF" applications move you into a separate chat window. This can make studying harder because you constantly have to move between your notes and the explanation.

StudyBuddy AI keeps everything together.

* Your PDF remains the main part of the screen.
* Select any word, sentence, or paragraph you want to understand.
* Click **Explain** to get help instantly.
* The explanation appears in a side panel next to the PDF.
* The response is organized like a small study guide instead of a large block of text.
* You can save useful explanations as notes and come back to them later.
* **Every explanation is linked to the exact page and selected text where it was created.**

### Page-Linked AI Explanations

One of the main features of StudyBuddy AI is that AI explanations stay connected to the page where the student asked the question.

For example, suppose you are reading **Page 2** and select a paragraph that you don't understand. After clicking **Explain**, StudyBuddy AI generates the explanation and links it to Page 2 and the selected text.

A small **AI explanation marker/link** is associated with that location. When you return to Page 2 later, you can click the marker to reopen the explanation in the side panel.

The same works across different pages. If you ask a question on Page 2 and another question on Page 5, each explanation stays connected to its own page and selected content.

This means students don't have to search through a long list of previous AI responses. The explanations remain connected to the notes they were created from.

For example:

```text
Page 1
 └── No saved explanations

Page 2
 ├── "What is polymorphism?"
 │    └── AI Explanation
 │
 └── "What is method overriding?"
      └── AI Explanation

Page 3
 └── "What is dynamic binding?"
      └── AI Explanation

Page 4
 └── No saved explanations
```

This turns the PDF into an **interactive study notebook**, where explanations are stored exactly where they are useful.

---

## Explanation Format

Each explanation contains:

* **Simple Explanation** – explains the concept in easy language.
* **Example** – gives a practical example.
* **Real-World Analogy** – connects the concept to something familiar.
* **Key Points** – highlights what you should remember.
* **Exam Tip** – gives a quick point that can help during revision.

You can also ask follow-up questions without leaving the same panel.

---

## Main Features

### PDF Viewer

StudyBuddy AI provides a built-in PDF reader with:

* Upload PDF using a file picker
* Drag and drop PDF files
* PDF.js-based rendering
* Continuous scrolling
* Zoom in and zoom out
* Previous and next page navigation
* Jump directly to a page
* Page thumbnails
* Search within the PDF
* Jump directly to search results
* Select text directly from the PDF
* Dark mode by default
* Light mode option

### AI Study Panel

When you select text from your notes, an **Explain** button appears.

The explanation opens in a side panel that takes around 25–30% of the screen.

The panel provides:

1. Selected Text
2. Simple Explanation
3. Example
4. Real-World Analogy
5. Key Points
6. Exam Tip

You can also:

* **Expand** the panel when you need more space.
* **Pin** an explanation to save it as a study note.
* **Ask Follow-up** questions and continue the discussion in the same panel.
* **Reopen Page-Linked Explanations** directly from the page where they were created.

The PDF doesn't disappear while you're using these features, so you can easily refer back to your notes.

### Page-Linked Explanation Markers

When an explanation is generated, StudyBuddy AI records:

* The PDF/document
* The page number
* The selected text
* The explanation
* The position of the selected content
* The date and time

The explanation is then associated with that location in the PDF.

When the student returns to that page, the saved explanation can be accessed through its marker/link and reopened in the AI Study Panel.

This allows multiple explanations to exist on different pages without mixing them together.

---

## Notes

When you find an explanation that you want to remember, you can pin it.

Each saved note contains:

* PDF/document name
* Page number
* Selected text
* Explanation
* Selected text position
* Date and time

Saved notes appear in the sidebar, and clicking a note takes you back to the relevant page and opens the associated explanation.

The notes are stored locally in a JSON file, so there is no database to install or maintain.

---

## Architecture

StudyBuddy AI is intentionally kept simple so that it is easy to run and understand.

### Frontend

* HTML
* CSS
* JavaScript
* PDF.js
* Page-linked explanation markers
* Text selection and position tracking

### Backend

* Python
* Flask
* REST API

### Explanation Engine

* Local rule-based text processing
* No external AI API
* No API key required
* Works offline

### Storage

* PDFs → `uploads/`
* Notes and page-linked explanations → `notes/notes.json`
* No database required

---

## Project Structure

```text
studybudyai/
│
├── app.py                  # Flask backend and explanation engine
├── requirements.txt        # Python dependencies
├── README.md               # Project documentation
├── .gitignore
│
├── templates/
│   └── index.html          # Main application page
│
├── static/
│   ├── css/
│   │   └── style.css       # Application styling
│   │
│   └── js/
│       └── app.js          # PDF viewer, selection, markers and notes
│
├── uploads/                # Uploaded PDF files
│
└── notes/
    └── notes.json          # Saved notes and page-linked explanations
```

---

## Installation

### Requirements

* Python 3.9 or later

### 1. Open the project folder

```bash
cd studybudyai
```

### 2. Create a virtual environment

This step is recommended but optional.

**Windows:**

```bash
python -m venv venv
venv\Scripts\activate
```

**macOS/Linux:**

```bash
python -m venv venv
source venv/bin/activate
```

### 3. Install the required packages

```bash
pip install -r requirements.txt
```

That's all.

You don't need to configure an API key or install a database.

---

## Running the Application

Start the Flask server:

```bash
python app.py
```

Then open your browser and visit:

```text
http://localhost:5000
```

Upload a PDF or drag one into the application.

Select any text from your notes and click **Explain**.

The explanation will appear beside the PDF and can be associated with the current page for later access.

---

## How the Explanation Engine Works

StudyBuddy AI currently uses a lightweight, rule-based explanation engine located inside `app.py`.

The main function is:

```text
generate_explanation()
```

When you select some text, the engine roughly follows these steps:

### 1. Read the selected text

The system receives the word, sentence, or paragraph you selected.

### 2. Identify important information

It breaks the text into sentences and looks for important terms and topics.

### 3. Create a simple explanation

The selected content is rephrased into easier language so that it is easier to understand.

### 4. Generate an example

The system creates a simple example related to the identified topic.

### 5. Add a real-world analogy

The concept is connected to something familiar to make it easier to remember.

### 6. Extract key points

Important sentences or parts of the selected content are presented as quick revision points.

### 7. Add an exam tip

A short revision-oriented tip is provided to help students remember the concept.

### 8. Link the explanation to the PDF

The system records the current document, page number, selected text, and text position.

This allows the explanation to remain connected to the place where the student originally asked the question.

The goal is to keep the application **simple, fast, offline, and easy to demonstrate** without depending on paid AI services.

---

## Why Use a Rule-Based Engine?

The current version is intentionally designed without an external AI API.

This gives StudyBuddy AI a few advantages:

* No API key needed
* No API costs
* Works offline
* Easy to set up
* Easy to demonstrate
* Simple architecture
* Good starting point for future AI integration

It also means the current explanation engine is not as flexible or intelligent as a modern large language model.

The project is designed so that a real AI model can be added later without rebuilding the entire application.

---

## Adding a Real AI Model Later

If you want to make StudyBuddy AI more intelligent in the future, the explanation engine can be replaced with a real language model.

For example, you could integrate:

* OpenAI
* Anthropic
* Ollama
* Another locally hosted model

The rest of the application can remain mostly unchanged.

The important part is that the AI continues to return the same structured information:

```text
simple_explanation
example
analogy
key_points
exam_tip
```

The page-linking system can continue to store the AI response together with:

```text
document
page_number
selected_text
text_position
timestamp
```

This means the AI can become more intelligent later while the existing PDF viewer, page-linked explanations, and note system remain intact.

---

## Screenshots

Screenshots can be added after running the project locally.

Suggested screenshots:

```text
docs/
├── screenshot-viewer.png
├── screenshot-explain.png
├── screenshot-page-linked.png
├── screenshot-expand.png
└── screenshot-notes.png
```

### Suggested screenshots

* PDF viewer with the sidebar
* Selected text with the Explain button
* Explanation panel
* Page containing an AI explanation marker
* Reopening a saved explanation from its page
* Expanded explanation panel
* Saved/pinned notes

---

## Future Improvements

There are several ways StudyBuddy AI can be improved in future versions:

* Support multiple PDFs
* Add recently opened documents
* Export notes as Markdown or PDF
* Add voice-based questions
* Add collaborative study notes
* Add optional real AI/LLM integration
* Add better text highlighting
* Keep highlights after zooming or re-rendering
* Improve page-linked explanation markers
* Add AI-generated summaries for entire pages
* Generate flashcards from selected content
* Generate practice questions for exam preparation
* Add a quiz mode based on the uploaded notes
* Allow students to see all explanations associated with a particular page

---

## What Makes StudyBuddy AI Different?

StudyBuddy AI is not trying to replace your notes with another chatbot.

Instead, it focuses on **helping you understand what you are already reading**.

You stay on the same PDF, select what you don't understand, and get the explanation right beside it.

More importantly, the explanation doesn't get lost after you move to another page. **It stays connected to the exact page and text where you asked the question**, so you can return to it whenever you need it.




This makes StudyBuddy AI more than just a PDF reader or chatbot. It works like an **interactive study notebook**, where your questions and explanations become part of your notes.

**Read → Select → Explain → Understand → Save → Revisit**

That's the idea behind StudyBuddy AI.

