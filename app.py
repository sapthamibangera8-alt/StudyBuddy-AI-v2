from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename
import os
import json

app = Flask(__name__)

# ----------------------------
# Folders
# ----------------------------

UPLOAD_FOLDER = "uploads"
NOTES_FOLDER = "notes"

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(NOTES_FOLDER, exist_ok=True)

ANNOTATION_FILE = os.path.join(
    NOTES_FOLDER,
    "annotations.json"
)

if not os.path.exists(ANNOTATION_FILE):
    with open(ANNOTATION_FILE, "w") as f:
        json.dump([], f)


# ----------------------------
# Home
# ----------------------------

@app.route("/")
def home():
    return render_template("index.html")


# ----------------------------
# Upload PDF
# ----------------------------

@app.route("/upload", methods=["POST"])
def upload():

    if "pdf" not in request.files:
        return jsonify({
            "success": False,
            "message": "No PDF Selected"
        })

    pdf = request.files["pdf"]

    if pdf.filename == "":
        return jsonify({
            "success": False,
            "message": "Empty Filename"
        })

    filename = secure_filename(pdf.filename)

    filepath = os.path.join(
        app.config["UPLOAD_FOLDER"],
        filename
    )

    pdf.save(filepath)

    return jsonify({
        "success": True,
        "filename": filename
    })


# ----------------------------
# Save AI Note
# ----------------------------

@app.route("/save_note", methods=["POST"])
def save_note():

    data = request.json

    with open(ANNOTATION_FILE, "r") as f:
        notes = json.load(f)

    notes.append(data)

    with open(ANNOTATION_FILE, "w") as f:
        json.dump(notes, f, indent=4)

    return jsonify({
        "success": True
    })


# ----------------------------
# Load AI Notes
# ----------------------------

@app.route("/load_notes")
def load_notes():

    with open(ANNOTATION_FILE, "r") as f:
        notes = json.load(f)

    return jsonify(notes)


# ----------------------------
# Start Server
# ----------------------------

if __name__ == "__main__":
    app.run(debug=True)