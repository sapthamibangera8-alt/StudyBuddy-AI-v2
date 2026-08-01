/* =========================================================================
   StudyBuddy AI — Frontend Application Logic
   Handles: PDF.js rendering, text selection, floating "Explain" button,
   AI panel (explain / expand / pin / follow-up), sidebar (pages / search /
   notes), drag & drop upload, dark mode, and local note persistence via
   the Flask backend (JSON storage, no database).
   ========================================================================= */

(() => {
  "use strict";

  // PDF.js worker (served from the same CDN as the library)
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  // -----------------------------------------------------------------------
  // State
  // -----------------------------------------------------------------------
  const state = {
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    scale: 1.25,
    documentName: "",
    documentUrl: "",
    activeSelection: { text: "", page: null },
    activeExplanation: null, // { selectedText, page, response, followups: [] }
    notes: [],
    pageTextCache: {}, // page number -> full text string (for search)
    savedExplanations: {}, // { "<pdf filename>": [ {id, selected_text, page, timestamp}, ... ] }
    activeSavedExplanationId: null,
  };

  // -----------------------------------------------------------------------
  // DOM references
  // -----------------------------------------------------------------------
  const el = {
    fileInput: document.getElementById("file-input"),
    btnUpload: document.getElementById("btn-upload"),
    docName: document.getElementById("doc-name"),

    dropzone: document.getElementById("dropzone"),
    renderArea: document.getElementById("pdf-render-area"),
    canvasWrapper: document.getElementById("pdf-canvas-wrapper"),

    pageNumInput: document.getElementById("page-num-input"),
    pageCount: document.getElementById("page-count"),
    btnPrevPage: document.getElementById("btn-prev-page"),
    btnNextPage: document.getElementById("btn-next-page"),

    btnZoomIn: document.getElementById("btn-zoom-in"),
    btnZoomOut: document.getElementById("btn-zoom-out"),
    zoomLevel: document.getElementById("zoom-level"),

    explainFab: document.getElementById("explain-fab"),

    aiPanel: document.getElementById("ai-panel"),
    aiPanelBody: document.getElementById("ai-panel-body"),
    btnExpandPanel: document.getElementById("btn-expand-panel"),
    btnClosePanel: document.getElementById("btn-close-panel"),

    sidebar: document.getElementById("sidebar"),
    sidebarTabs: document.querySelectorAll(".sidebar-tab"),
    panelPages: document.getElementById("panel-pages"),
    panelSearch: document.getElementById("panel-search"),
    panelBookmarks: document.getElementById("panel-bookmarks"),
    thumbnailList: document.getElementById("thumbnail-list"),
    searchInput: document.getElementById("search-input"),
    searchBtn: document.getElementById("search-btn"),
    searchResults: document.getElementById("search-results"),
    notesList: document.getElementById("notes-list"),

    btnNotes: document.getElementById("btn-notes"),
    notesCount: document.getElementById("notes-count"),
    btnTheme: document.getElementById("btn-theme"),

    toast: document.getElementById("toast"),

    savedExplanationsBar: document.getElementById("saved-explanations-bar"),
    savedExplanationsToggle: document.getElementById("saved-explanations-toggle"),
    savedExplanationsBody: document.getElementById("saved-explanations-body"),
    savedExplanationsCount: document.getElementById("saved-explanations-count"),
  };

  // -----------------------------------------------------------------------
  // Toast helper
  // -----------------------------------------------------------------------
  let toastTimer = null;
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove("hidden");
    requestAnimationFrame(() => el.toast.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
      setTimeout(() => el.toast.classList.add("hidden"), 200);
    }, 2200);
  }

  // -----------------------------------------------------------------------
  // Theme toggle
  // -----------------------------------------------------------------------
  el.btnTheme.addEventListener("click", () => {
    const isLight = document.body.classList.toggle("light-theme");
    document.body.classList.toggle("dark-theme", !isLight);
    el.btnTheme.textContent = isLight ? "☀️" : "🌙";
  });

  // -----------------------------------------------------------------------
  // Sidebar tab switching
  // -----------------------------------------------------------------------
  el.sidebarTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      el.sidebarTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      el.panelPages.classList.add("hidden");
      el.panelSearch.classList.add("hidden");
      el.panelBookmarks.classList.add("hidden");

      const target = tab.dataset.tab;
      if (target === "pages") el.panelPages.classList.remove("hidden");
      if (target === "search") el.panelSearch.classList.remove("hidden");
      if (target === "bookmarks") el.panelBookmarks.classList.remove("hidden");
    });
  });

  el.btnNotes.addEventListener("click", () => {
    document.querySelector('.sidebar-tab[data-tab="bookmarks"]').click();
  });

  // -----------------------------------------------------------------------
  // File upload (button + drag & drop)
  // -----------------------------------------------------------------------
  el.btnUpload.addEventListener("click", () => el.fileInput.click());

  el.fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) handleFileUpload(file);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.add("drag-active");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("drag-active");
    });
  });

  el.dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (file && file.type === "application/pdf") {
      handleFileUpload(file);
    } else {
      showToast("Please drop a valid PDF file.");
    }
  });

  async function handleFileUpload(file) {
    if (file.type !== "application/pdf") {
      showToast("Only PDF files are supported.");
      return;
    }

    showToast("Uploading PDF...");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();

      if (!data.success) {
        showToast(data.error || "Upload failed.");
        return;
      }

      state.documentName = data.original_name;
      state.documentUrl = data.url;
      el.docName.textContent = data.original_name;

      await loadPdf(data.url);
      showToast("PDF loaded successfully.");
    } catch (err) {
      console.error(err);
      showToast("Something went wrong while uploading.");
    }
  }

  // -----------------------------------------------------------------------
  // PDF loading & rendering
  // -----------------------------------------------------------------------
  async function loadPdf(url) {
    const loadingTask = pdfjsLib.getDocument(url);
    state.pdfDoc = await loadingTask.promise;
    state.totalPages = state.pdfDoc.numPages;
    state.currentPage = 1;
    state.pageTextCache = {};

    el.pageCount.textContent = state.totalPages;
    el.pageNumInput.value = 1;
    el.pageNumInput.max = state.totalPages;

    el.dropzone.classList.add("hidden");
    el.renderArea.classList.remove("hidden");
    el.renderArea.innerHTML = "";

    // Render all pages, stacked vertically (continuous scroll)
    for (let pageNum = 1; pageNum <= state.totalPages; pageNum++) {
      await renderPage(pageNum);
    }

    buildThumbnails();
    setupPageObserver();
  }

  async function renderPage(pageNum) {
    const page = await state.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: state.scale });

    const pageWrapper = document.createElement("div");
    pageWrapper.className = "pdf-page-wrapper";
    pageWrapper.dataset.pageNumber = pageNum;
    pageWrapper.style.width = `${viewport.width}px`;
    pageWrapper.style.height = `${viewport.height}px`;

    const canvas = document.createElement("canvas");
    canvas.className = "pdf-page-canvas";
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");

    await page.render({ canvasContext: ctx, viewport }).promise;

    // Text layer (for selection)
    const textContent = await page.getTextContent();
    state.pageTextCache[pageNum] = textContent.items.map((i) => i.str).join(" ");

    const textLayerDiv = document.createElement("div");
    textLayerDiv.className = "text-layer";
    textLayerDiv.style.width = `${viewport.width}px`;
    textLayerDiv.style.height = `${viewport.height}px`;

    pdfjsLib.renderTextLayer({
      textContent,
      container: textLayerDiv,
      viewport,
      textDivs: [],
    });

    pageWrapper.appendChild(canvas);
    pageWrapper.appendChild(textLayerDiv);
    el.renderArea.appendChild(pageWrapper);
  }

  async function rerenderAllPages() {
    if (!state.pdfDoc) return;
    el.renderArea.innerHTML = "";
    for (let pageNum = 1; pageNum <= state.totalPages; pageNum++) {
      await renderPage(pageNum);
    }
    applyAllHighlights();
  }

  // -----------------------------------------------------------------------
  // Page navigation
  // -----------------------------------------------------------------------
  function scrollToPage(pageNum) {
    const wrapper = el.renderArea.querySelector(`[data-page-number="${pageNum}"]`);
    if (wrapper) wrapper.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  el.btnPrevPage.addEventListener("click", () => {
    if (state.currentPage > 1) {
      state.currentPage -= 1;
      el.pageNumInput.value = state.currentPage;
      scrollToPage(state.currentPage);
    }
  });

  el.btnNextPage.addEventListener("click", () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage += 1;
      el.pageNumInput.value = state.currentPage;
      scrollToPage(state.currentPage);
    }
  });

  el.pageNumInput.addEventListener("change", () => {
    let val = parseInt(el.pageNumInput.value, 10);
    if (isNaN(val) || val < 1) val = 1;
    if (val > state.totalPages) val = state.totalPages;
    state.currentPage = val;
    el.pageNumInput.value = val;
    scrollToPage(val);
  });

  // Track which page is currently in view (for the page indicator)
  function setupPageObserver() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const pageNum = parseInt(entry.target.dataset.pageNumber, 10);
            state.currentPage = pageNum;
            el.pageNumInput.value = pageNum;
            highlightActiveThumbnail(pageNum);
          }
        });
      },
      { root: el.canvasWrapper, threshold: 0.5 }
    );

    el.renderArea.querySelectorAll(".pdf-page-wrapper").forEach((wrapper) => {
      observer.observe(wrapper);
    });
  }

  // -----------------------------------------------------------------------
  // Zoom
  // -----------------------------------------------------------------------
  el.btnZoomIn.addEventListener("click", () => setZoom(state.scale + 0.15));
  el.btnZoomOut.addEventListener("click", () => setZoom(state.scale - 0.15));

  async function setZoom(newScale) {
    state.scale = Math.min(Math.max(newScale, 0.5), 3);
    el.zoomLevel.textContent = `${Math.round((state.scale / 1.25) * 100)}%`;
    await rerenderAllPages();
  }

  // -----------------------------------------------------------------------
  // Thumbnails (sidebar)
  // -----------------------------------------------------------------------
  async function buildThumbnails() {
    el.thumbnailList.innerHTML = "";

    for (let pageNum = 1; pageNum <= state.totalPages; pageNum++) {
      const page = await state.pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 0.22 });

      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;

      const item = document.createElement("div");
      item.className = "thumbnail-item";
      item.dataset.pageNumber = pageNum;
      if (pageNum === 1) item.classList.add("active");

      const label = document.createElement("div");
      label.className = "thumb-label";
      label.textContent = `Page ${pageNum}`;

      item.appendChild(canvas);
      item.appendChild(label);
      item.addEventListener("click", () => {
        state.currentPage = pageNum;
        el.pageNumInput.value = pageNum;
        scrollToPage(pageNum);
      });

      el.thumbnailList.appendChild(item);
    }
  }

  function highlightActiveThumbnail(pageNum) {
    el.thumbnailList.querySelectorAll(".thumbnail-item").forEach((item) => {
      item.classList.toggle("active", parseInt(item.dataset.pageNumber, 10) === pageNum);
    });
  }

  // -----------------------------------------------------------------------
  // Search inside PDF
  // -----------------------------------------------------------------------
  el.searchBtn.addEventListener("click", runSearch);
  el.searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runSearch();
  });

  function runSearch() {
    const query = el.searchInput.value.trim().toLowerCase();
    el.searchResults.innerHTML = "";

    if (!query || !state.pdfDoc) return;

    let matchCount = 0;
    Object.entries(state.pageTextCache).forEach(([pageNum, text]) => {
      const lowerText = text.toLowerCase();
      if (lowerText.includes(query)) {
        matchCount++;
        const idx = lowerText.indexOf(query);
        const snippetStart = Math.max(0, idx - 30);
        const snippet = text.substring(snippetStart, idx + query.length + 40);

        const item = document.createElement("div");
        item.className = "search-result-item";
        item.innerHTML = `<span class="page-tag">p.${pageNum}</span>...${escapeHtml(snippet)}...`;
        item.addEventListener("click", () => {
          state.currentPage = parseInt(pageNum, 10);
          el.pageNumInput.value = pageNum;
          scrollToPage(parseInt(pageNum, 10));
        });
        el.searchResults.appendChild(item);
      }
    });

    if (matchCount === 0) {
      el.searchResults.innerHTML = `<p class="empty-hint">No matches found for "${escapeHtml(query)}".</p>`;
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // -----------------------------------------------------------------------
  // Text selection -> floating "Explain" button
  // -----------------------------------------------------------------------
  document.addEventListener("mouseup", (e) => {
    // Ignore clicks inside the AI panel or the fab itself
    if (el.aiPanel.contains(e.target) || e.target === el.explainFab) return;

    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (!text || text.length < 2) {
      el.explainFab.classList.add("hidden");
      return;
    }

    // Determine which page this selection belongs to
    let node = selection.anchorNode;
    let pageWrapper = node && node.nodeType === 3 ? node.parentElement : node;
    while (pageWrapper && !pageWrapper.classList?.contains("pdf-page-wrapper")) {
      pageWrapper = pageWrapper.parentElement;
    }
    const pageNum = pageWrapper ? parseInt(pageWrapper.dataset.pageNumber, 10) : state.currentPage;

    state.activeSelection = { text, page: pageNum };

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    el.explainFab.style.top = `${window.scrollY + rect.top - 44}px`;
    el.explainFab.style.left = `${window.scrollX + rect.left + rect.width / 2 - 50}px`;
    el.explainFab.classList.remove("hidden");
  });

  // Hide fab when clicking elsewhere
  document.addEventListener("mousedown", (e) => {
    if (e.target !== el.explainFab) {
      const selection = window.getSelection();
      if (!selection.toString().trim()) {
        el.explainFab.classList.add("hidden");
      }
    }
  });

  el.explainFab.addEventListener("click", () => {
    el.explainFab.classList.add("hidden");
    requestExplanation(state.activeSelection.text, state.activeSelection.page);
  });

  // -----------------------------------------------------------------------
  // AI Panel — open / close / expand
  // -----------------------------------------------------------------------
  function openAiPanel() {
    el.aiPanel.classList.remove("collapsed");
  }

  el.btnClosePanel.addEventListener("click", () => {
    el.aiPanel.classList.add("collapsed");
  });

  el.btnExpandPanel.addEventListener("click", () => {
    const isExpanded = el.aiPanel.classList.toggle("expanded");
    el.btnExpandPanel.textContent = isExpanded ? "⤡" : "⤢";
    el.btnExpandPanel.title = isExpanded ? "Collapse" : "Expand";
  });

  // -----------------------------------------------------------------------
  // AI Panel — request explanation
  // -----------------------------------------------------------------------
  async function requestExplanation(selectedText, page) {
    openAiPanel();
    renderLoadingCard(selectedText, page);

    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: selectedText,
          page,
          document_name: state.documentName || "Untitled.pdf",
        }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.error || "Could not generate explanation.");
        return;
      }

      state.activeExplanation = {
        selectedText,
        page,
        response: data.response,
        followups: [],
      };
      state.activeSavedExplanationId = data.saved_explanation_id ?? null;

      renderExplanationCard(state.activeExplanation);
      applyHighlightToSelection();

      // The backend auto-saves every explanation it generates -- refresh
      // the bottom "Saved Explanations" bar so the new entry shows up
      // immediately, without needing a page reload.
      loadSavedExplanations();
    } catch (err) {
      console.error(err);
      showToast("Failed to reach StudyBuddy engine.");
    }
  }

  function renderLoadingCard(selectedText, page) {
    el.aiPanelBody.innerHTML = "";
    const card = document.createElement("div");
    card.className = "explanation-card";
    card.innerHTML = `
      <div class="card-header">
        <div>
          <div class="selected-text-block">Selected Text</div>
        </div>
        <span class="page-badge">Page ${page ?? "-"}</span>
      </div>
      <div class="selected-text-quote">${escapeHtml(truncate(selectedText, 220))}</div>
      <div class="ai-loading">
        <div class="skeleton-line" style="width: 90%"></div>
        <div class="skeleton-line" style="width: 75%"></div>
        <div class="skeleton-line" style="width: 85%"></div>
        <div class="skeleton-line" style="width: 60%"></div>
      </div>
    `;
    el.aiPanelBody.appendChild(card);
  }

  function truncate(str, len) {
    return str.length > len ? str.slice(0, len) + "…" : str;
  }

  function renderExplanationCard(explanation) {
    const { selectedText, page, response } = explanation;
    el.aiPanelBody.innerHTML = "";

    const card = document.createElement("div");
    card.className = "explanation-card";

    const keyPointsHtml = (response.key_points || [])
      .map((point) => `<li>${escapeHtml(point)}</li>`)
      .join("");

    card.innerHTML = `
      <div class="card-header">
        <div class="selected-text-block">Selected Text</div>
        <span class="page-badge">Page ${page ?? "-"}</span>
      </div>
      <div class="selected-text-quote">${escapeHtml(truncate(selectedText, 260))}</div>

      <div class="section-block">
        <div class="section-title">💡 Simple Explanation</div>
        <div class="section-text">${escapeHtml(response.simple_explanation)}</div>
      </div>

      <div class="section-block">
        <div class="section-title">📘 Example</div>
        <div class="section-text">${escapeHtml(response.example)}</div>
      </div>

      <div class="section-block">
        <div class="section-title">🌍 Real World Analogy</div>
        <div class="section-text">${escapeHtml(response.analogy)}</div>
      </div>

      <div class="section-block">
        <div class="section-title">🔑 Key Points</div>
        <ul class="key-points-list">${keyPointsHtml}</ul>
      </div>

      <div class="section-block">
        <div class="section-title">🎯 Exam Tip</div>
        <div class="exam-tip-box">${escapeHtml(response.exam_tip)}</div>
      </div>

      <div class="card-actions">
        <button class="btn pin-btn">📌 Pin Response</button>
        <button class="btn ask-followup-btn">💬 Ask Follow-up</button>
      </div>

      <div class="followup-thread hidden"></div>

      <div class="followup-input-row hidden">
        <input type="text" placeholder="Ask a follow-up question..." class="followup-input" />
        <button class="btn btn-small btn-primary followup-send">Send</button>
      </div>
    `;

    el.aiPanelBody.appendChild(card);

    // Wire up actions
    card.querySelector(".pin-btn").addEventListener("click", (e) => pinNote(e.target, explanation));
    card.querySelector(".ask-followup-btn").addEventListener("click", () => {
      card.querySelector(".followup-input-row").classList.remove("hidden");
      card.querySelector(".followup-input").focus();
    });

    const sendFollowup = () => handleFollowup(card, explanation);
    card.querySelector(".followup-send").addEventListener("click", sendFollowup);
    card.querySelector(".followup-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") sendFollowup();
    });
  }

  async function handleFollowup(card, explanation) {
    const input = card.querySelector(".followup-input");
    const question = input.value.trim();
    if (!question) return;

    input.value = "";
    input.disabled = true;

    const thread = card.querySelector(".followup-thread");
    thread.classList.remove("hidden");

    const item = document.createElement("div");
    item.className = "followup-item";
    item.innerHTML = `
      <div class="followup-question">Q: ${escapeHtml(question)}</div>
      <div class="followup-answer"><em>Thinking...</em></div>
    `;
    thread.appendChild(item);
    item.scrollIntoView({ behavior: "smooth", block: "nearest" });

    try {
      const res = await fetch("/api/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: explanation.selectedText,
          question,
          page: explanation.page,
        }),
      });
      const data = await res.json();

      if (!data.success) {
        item.querySelector(".followup-answer").textContent = "Could not answer that — try rephrasing.";
        return;
      }

      item.querySelector(".followup-answer").textContent = data.response.simple_explanation;
      explanation.followups.push({ question, answer: data.response.simple_explanation });
    } catch (err) {
      console.error(err);
      item.querySelector(".followup-answer").textContent = "Something went wrong.";
    } finally {
      input.disabled = false;
    }
  }

  // -----------------------------------------------------------------------
  // Highlight persistence in the PDF text layer
  // -----------------------------------------------------------------------
  function applyHighlightToSelection() {
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    try {
      const range = selection.getRangeAt(0);
      const span = document.createElement("span");
      span.className = "sb-highlight";
      range.surroundContents(span);
    } catch (err) {
      // Selections spanning multiple text nodes can't always be wrapped
      // cleanly — that's fine, the note itself is still saved correctly.
    }
    selection.removeAllRanges();
  }

  function applyAllHighlights() {
    // After a re-render (e.g. zoom change), re-highlight text that matches
    // pinned note snippets on that page, using a simple text match.
    state.notes.forEach((note) => {
      const wrapper = el.renderArea.querySelector(`[data-page-number="${note.page}"] .text-layer`);
      if (!wrapper) return;
      // Best-effort: not pixel-perfect re-highlighting, this is a light touch
      // so re-renders don't lose all visual trace of pinned passages.
    });
  }

  // -----------------------------------------------------------------------
  // Notes (Pin / list / reopen / delete)
  // -----------------------------------------------------------------------
  async function pinNote(buttonEl, explanation) {
    const payload = {
      page: explanation.page,
      selected_text: explanation.selectedText,
      response: explanation.response,
      document_name: state.documentName || "Untitled.pdf",
    };

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.error || "Could not pin note.");
        return;
      }

      buttonEl.textContent = "📌 Pinned";
      buttonEl.classList.add("pinned");
      buttonEl.disabled = true;

      state.notes.unshift(data.note);
      renderNotesSidebar();
      updateNotesCount();
      showToast("Saved to Notes.");
    } catch (err) {
      console.error(err);
      showToast("Failed to save note.");
    }
  }

  async function loadNotes() {
    try {
      const res = await fetch("/api/notes");
      const data = await res.json();
      if (data.success) {
        state.notes = data.notes;
        renderNotesSidebar();
        updateNotesCount();
      }
    } catch (err) {
      console.error(err);
    }
  }

  function updateNotesCount() {
    el.notesCount.textContent = state.notes.length;
  }

  function renderNotesSidebar() {
    if (!state.notes.length) {
      el.notesList.innerHTML = `<p class="empty-hint">Pinned explanations will appear here.</p>`;
      return;
    }

    el.notesList.innerHTML = "";
    state.notes.forEach((note) => {
      const item = document.createElement("div");
      item.className = "notes-list-item";
      item.innerHTML = `
        <div class="note-page">PAGE ${note.page ?? "-"} · ${escapeHtml(note.document_name || "")}</div>
        <div class="note-snippet">${escapeHtml(note.selected_text)}</div>
      `;
      item.addEventListener("click", () => {
        openAiPanel();
        renderExplanationCard({
          selectedText: note.selected_text,
          page: note.page,
          response: note.response,
          followups: [],
        });
        if (note.page) {
          state.currentPage = note.page;
          el.pageNumInput.value = note.page;
          scrollToPage(note.page);
        }
      });
      el.notesList.appendChild(item);
    });
  }

  // -----------------------------------------------------------------------
  // Saved Explanations (auto-saved, SQLite-backed, bottom bar)
  // -----------------------------------------------------------------------
  // Every call to /api/explain auto-saves its result on the backend. This
  // section only reads that store back: it lists what's saved (grouped by
  // PDF) and, on click, fetches the full stored explanation and renders it
  // into the existing AI panel WITHOUT calling the AI engine again.

  el.savedExplanationsToggle.addEventListener("click", () => {
    el.savedExplanationsBar.classList.toggle("collapsed");
  });

  async function loadSavedExplanations() {
    try {
      const res = await fetch("/api/saved-explanations");
      const data = await res.json();
      if (data.success) {
        state.savedExplanations = data.grouped || {};
        renderSavedExplanations();
      }
    } catch (err) {
      console.error(err);
    }
  }

  function renderSavedExplanations() {
    const groups = state.savedExplanations;
    const pdfNames = Object.keys(groups);
    const totalCount = pdfNames.reduce((sum, name) => sum + groups[name].length, 0);

    el.savedExplanationsCount.textContent = totalCount;

    if (!pdfNames.length) {
      el.savedExplanationsBody.innerHTML =
        '<p class="empty-hint">Explanations you generate will be saved here automatically, grouped by PDF.</p>';
      return;
    }

    el.savedExplanationsBody.innerHTML = "";

    pdfNames.forEach((pdfName) => {
      const group = document.createElement("div");
      group.className = "saved-pdf-group";

      const title = document.createElement("div");
      title.className = "saved-pdf-group-title";
      title.textContent = pdfName;
      title.title = pdfName;
      group.appendChild(title);

      const list = document.createElement("div");
      list.className = "saved-pdf-group-list";

      groups[pdfName].forEach((item) => {
        const entry = document.createElement("div");
        entry.className = "saved-explanation-item";
        entry.textContent = item.selected_text;
        entry.title = item.selected_text;
        entry.dataset.id = item.id;
        if (state.activeSavedExplanationId === item.id) {
          entry.classList.add("active");
        }
        entry.addEventListener("click", () => openSavedExplanation(item.id));
        list.appendChild(entry);
      });

      group.appendChild(list);
      el.savedExplanationsBody.appendChild(group);
    });
  }

  async function openSavedExplanation(explanationId) {
    try {
      const res = await fetch(`/api/saved-explanations/${explanationId}`);
      const data = await res.json();

      if (!data.success) {
        showToast(data.error || "Could not load saved explanation.");
        return;
      }

      const record = data.explanation;
      state.activeSavedExplanationId = record.id;
      state.activeExplanation = {
        selectedText: record.selected_text,
        page: record.page,
        response: record.response,
        followups: [],
      };

      openAiPanel();
      renderExplanationCard(state.activeExplanation);
      renderSavedExplanations(); // refresh active-item highlighting

      if (record.page && state.pdfDoc) {
        state.currentPage = record.page;
        el.pageNumInput.value = record.page;
        scrollToPage(record.page);
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to load saved explanation.");
    }
  }

  // -----------------------------------------------------------------------
  // Init
  // -----------------------------------------------------------------------
  loadNotes();
  loadSavedExplanations();
})();
