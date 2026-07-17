// =======================================================
// StudyBuddy AI
// script.js
// Part 1
// =======================================================

// ---------- PDF Worker ----------
pdfjsLib.GlobalWorkerOptions.workerSrc =
"https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";

// ---------- Variables ----------
let currentPdf = null;
let currentScale = 1.4;
let currentFileName = "";

// ---------- Elements ----------
const openPdfBtn = document.getElementById("openPdfBtn");
const hiddenPdfInput = document.getElementById("hiddenPdfInput");

const pdfContainer = document.getElementById("pdfContainer");
const pageList = document.getElementById("pageList");
const welcomeScreen = document.getElementById("welcomeScreen");

const zoomInBtn = document.getElementById("zoomInBtn");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const zoomLevel = document.getElementById("zoomLevel");

const selectionMenu = document.getElementById("selectionMenu");

const explainBtn = document.getElementById("explainBtn");
const copyBtn = document.getElementById("copyBtn");
const saveNoteBtn = document.getElementById("saveNoteBtn");

const aiPanel = document.getElementById("aiPanel");
const aiContent = document.getElementById("aiContent");
const closeAiPanel = document.getElementById("closeAiPanel");

// ---------- Open PDF ----------
openPdfBtn.addEventListener("click", () => {

    hiddenPdfInput.click();

});

// ---------- Choose PDF ----------
hiddenPdfInput.addEventListener("change", async function () {

    const file = this.files[0];

    if (!file) return;

    currentFileName = file.name;

    uploadPDF(file);

    const reader = new FileReader();

    reader.onload = async function () {

        const bytes = new Uint8Array(reader.result);

        currentPdf = await pdfjsLib.getDocument(bytes).promise;

        welcomeScreen.style.display = "none";

        pdfContainer.style.display = "block";

        renderPDF();

    };

    reader.readAsArrayBuffer(file);

});

// ---------- Upload ----------
function uploadPDF(file) {

    const formData = new FormData();

    formData.append("pdf", file);

    fetch("/upload", {

        method: "POST",

        body: formData

    })
        .then(res => res.json())
        .then(data => {

            console.log("Upload:", data);

        });

}

// ---------- Render PDF ----------
async function renderPDF() {

    pdfContainer.innerHTML = "";

    pageList.innerHTML = "";

    zoomLevel.innerText =
        Math.round(currentScale * 100) + "%";

    for (let pageNumber = 1;
        pageNumber <= currentPdf.numPages;
        pageNumber++) {

        const page =
            await currentPdf.getPage(pageNumber);

        const viewport =
            page.getViewport({
                scale: currentScale
            });

        // Wrapper

        const wrapper =
            document.createElement("div");

        wrapper.className = "page-wrapper";

        // Canvas

        const canvas =
            document.createElement("canvas");

        canvas.className = "pdf-page";

        canvas.width = viewport.width;

        canvas.height = viewport.height;

        wrapper.appendChild(canvas);

        pdfContainer.appendChild(wrapper);

        // Sidebar Button

        const pageButton =
            document.createElement("div");

        pageButton.className = "page-item";

        pageButton.innerText =
            "Page " + pageNumber;

        pageButton.onclick = () => {

            wrapper.scrollIntoView({

                behavior: "smooth"

            });

        };

        pageList.appendChild(pageButton);

        const ctx =
            canvas.getContext("2d");

        await page.render({

            canvasContext: ctx,

            viewport: viewport

        }).promise;

    }

}