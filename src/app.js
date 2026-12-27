import { parseExtraction } from "./extraction.js";
import "./style.css";

const questions = [
  {
    title: "Wirtschaft & Steuern",
    question: "Welche Maßnahmen plant die Partei bei Wirtschaft, Steuern und Staatsfinanzen?",
  },
  {
    title: "Soziales & Rente",
    question: "Was plant die Partei bei Rente, Gesundheit, Pflege und sozialer Absicherung?",
  },
  {
    title: "Klima & Energie",
    question: "Welche Ziele und Maßnahmen nennt die Partei bei Klima, Umwelt und Energie?",
  },
  {
    title: "Migration & Sicherheit",
    question: "Was plant die Partei bei Migration, Asyl, Integration und innerer Sicherheit?",
  },
  {
    title: "Bildung & Digitales",
    question: "Was plant die Partei bei Bildung, Forschung und Digitalisierung?",
  },
];

const MAX_PDF_BYTES = 4_000_000;

const elements = {
  file: document.querySelector("#program-file"),
  uploadCard: document.querySelector("#upload-card"),
  documentStatus: document.querySelector("#document-status"),
  documentError: document.querySelector("#document-error"),
  questionList: document.querySelector("#preset-questions"),
  customQuestion: document.querySelector("#custom-question"),
  analyze: document.querySelector("#analyze-button"),
  analysisError: document.querySelector("#analysis-error"),
  progress: document.querySelector("#progress"),
  results: document.querySelector("#results"),
  documentPreview: document.querySelector("#document-preview"),
  previewDocumentInfo: document.querySelector("#preview-document-info"),
  previewSearch: document.querySelector("#preview-search"),
  previewPage: document.querySelector("#preview-page"),
  previewCount: document.querySelector("#preview-count"),
  previewParagraphs: document.querySelector("#preview-paragraphs"),
  intro: document.querySelector(".intro"),
  monkey: document.querySelector("#monkey-button"),
  bananaCount: document.querySelector("#banana-count"),
  soundToggle: document.querySelector("#monkey-sound-toggle"),
  aboutButton: document.querySelector("#about-button"),
  aboutDialog: document.querySelector("#about-dialog"),
  aboutClose: document.querySelector("#about-close"),
};

const state = {
  paragraphs: [],
  fileName: "",
  pageCount: 0,
  busy: false,
  loadId: 0,
  cache: new Map(),
};

let bananasCollected = 0;
let soundEnabled = typeof window.AudioContext === "function";
let monkeyAudioContext;
let monkeyAnimationFrame;

document.querySelector("#current-year").textContent = String(new Date().getFullYear());
elements.aboutButton.addEventListener("click", () => elements.aboutDialog.showModal());
elements.aboutClose.addEventListener("click", () => elements.aboutDialog.close());
elements.aboutDialog.addEventListener("click", (event) => {
  if (event.target === elements.aboutDialog) elements.aboutDialog.close();
});
elements.soundToggle.disabled = !soundEnabled;
if (!soundEnabled) {
  elements.soundToggle.setAttribute("aria-label", "Ton wird von diesem Browser nicht unterstützt");
  elements.soundToggle.title = "Ton wird von diesem Browser nicht unterstützt";
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function clearError(element) {
  element.textContent = "";
  element.hidden = true;
}

function playMonkeySound() {
  if (!soundEnabled) return;
  if (!monkeyAudioContext) monkeyAudioContext = new window.AudioContext();
  if (monkeyAudioContext.state === "suspended") {
    void monkeyAudioContext.resume().catch(() => {
      soundEnabled = false;
      elements.soundToggle.disabled = true;
      elements.soundToggle.setAttribute("aria-pressed", "false");
      elements.soundToggle.setAttribute("aria-label", "Ton konnte nicht aktiviert werden");
      elements.soundToggle.title = "Ton konnte nicht aktiviert werden";
    });
  }

  const now = monkeyAudioContext.currentTime;
  const oscillator = monkeyAudioContext.createOscillator();
  const volume = monkeyAudioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(590 + (bananasCollected % 5) * 45, now);
  oscillator.frequency.exponentialRampToValueAtTime(980, now + 0.09);
  volume.gain.setValueAtTime(0.0001, now);
  volume.gain.exponentialRampToValueAtTime(0.07, now + 0.015);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  oscillator.connect(volume);
  volume.connect(monkeyAudioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.17);
}

function throwBananas() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const introBounds = elements.intro.getBoundingClientRect();
  const monkeyBounds = elements.monkey.getBoundingClientRect();
  const originX = monkeyBounds.left - introBounds.left + monkeyBounds.width / 2;
  const originY = monkeyBounds.top - introBounds.top + monkeyBounds.height / 2;

  for (let index = 0; index < 3; index += 1) {
    const banana = document.createElement("span");
    banana.className = "banana-particle";
    banana.setAttribute("aria-hidden", "true");
    banana.textContent = "🍌";
    banana.style.left = `${originX}px`;
    banana.style.top = `${originY}px`;
    banana.style.setProperty("--banana-dx", `${Math.round((Math.random() - 0.5) * 150)}px`);
    banana.style.setProperty("--banana-rotation", `${Math.round((Math.random() - 0.5) * 100)}deg`);
    banana.style.setProperty("--banana-duration", `${750 + Math.round(Math.random() * 300)}ms`);
    banana.addEventListener("animationend", () => banana.remove(), { once: true });
    elements.intro.append(banana);
  }
}

elements.monkey.addEventListener("click", () => {
  bananasCollected += 1;
  elements.bananaCount.textContent = `${bananasCollected} 🍌`;

  if (monkeyAnimationFrame) cancelAnimationFrame(monkeyAnimationFrame);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    elements.monkey.classList.remove("is-clicking");
    monkeyAnimationFrame = requestAnimationFrame(() => {
      elements.monkey.classList.add("is-clicking");
      monkeyAnimationFrame = undefined;
    });
  }
  playMonkeySound();
  throwBananas();
});

elements.monkey.addEventListener("animationend", () => {
  elements.monkey.classList.remove("is-clicking");
});

elements.soundToggle.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  elements.soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  elements.soundToggle.setAttribute("aria-label", soundEnabled ? "Ton ausschalten" : "Ton einschalten");
  elements.soundToggle.title = soundEnabled ? "Ton ausschalten" : "Ton einschalten";
  elements.soundToggle.textContent = soundEnabled ? "♫" : "♪";
});

function setDocumentStatus(message, status = "") {
  elements.documentStatus.replaceChildren();
  const dot = document.createElement("span");
  dot.className = `status-dot${status ? ` status-dot-${status}` : ""}`;
  dot.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.textContent = message;
  elements.documentStatus.append(dot, label);
  elements.documentStatus.title = message;
}

function refreshControls() {
  const disabled = state.busy || !state.paragraphs.length;
  elements.analyze.disabled = disabled;
  for (const button of elements.questionList.querySelectorAll("button")) {
    button.disabled = disabled;
  }
}

function renderParagraphPreview() {
  const query = elements.previewSearch.value.trim().toLocaleLowerCase("de");
  const selectedPage = Number(elements.previewPage.value);
  const matches = state.paragraphs.filter((paragraph) => {
    if (query) {
      return (
        paragraph.id.toLocaleLowerCase("de").includes(query) ||
        paragraph.text.toLocaleLowerCase("de").includes(query)
      );
    }
    return paragraph.seite === selectedPage;
  });
  const visible = matches.slice(0, 200);

  elements.previewParagraphs.replaceChildren();
  for (const paragraph of visible) {
    const item = document.createElement("article");
    item.className = "preview-paragraph";
    const label = document.createElement("p");
    label.className = "preview-id";
    label.textContent = `${paragraph.id} · PDF-Seite ${paragraph.seite}`;
    const text = document.createElement("p");
    text.className = "preview-text";
    text.textContent = paragraph.text;
    item.append(label, text);
    elements.previewParagraphs.append(item);
  }

  if (matches.length > visible.length) {
    const limit = document.createElement("p");
    limit.className = "preview-limit";
    limit.textContent = `Es werden die ersten ${visible.length} von ${matches.length} Treffern angezeigt. Suche nach einer bestimmten Fundstelle, um die Auswahl einzugrenzen.`;
    elements.previewParagraphs.append(limit);
  }

  elements.previewCount.textContent = query
    ? `${matches.length} Treffer im gesamten Programm`
    : `PDF-Seite ${selectedPage} · ${matches.length} Textblöcke`;
}

function showParagraphPreview(paragraphs, pageCount) {
  elements.previewPage.replaceChildren();
  for (let page = 1; page <= pageCount; page += 1) {
    const option = document.createElement("option");
    option.value = String(page);
    option.textContent = `PDF-Seite ${page}`;
    elements.previewPage.append(option);
  }
  elements.previewSearch.value = "";
  elements.previewDocumentInfo.textContent = `${pageCount} Seiten · ${paragraphs.length} Textblöcke`;
  elements.documentPreview.hidden = false;
  renderParagraphPreview();
}

async function submitAnalysis(question, paragraphs) {
  let response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, paragraphs }),
    });
  } catch {
    throw new Error("Der Analysedienst ist nicht erreichbar. Prüfe deine Internetverbindung und versuche es erneut.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Der Analysedienst hat keine lesbare Antwort geliefert.");
  }
  if (!response.ok) {
    throw new Error(
      typeof result.error === "string"
        ? result.error
        : "Die Analyse ist fehlgeschlagen. Bitte versuche es später erneut.",
    );
  }
  return result;
}

async function extractPdf(file) {
  let response;
  try {
    response = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: file,
    });
  } catch {
    throw new Error("Der Python-Extraktor ist nicht erreichbar. Prüfe deine Internetverbindung und versuche es erneut.");
  }

  let extraction;
  try {
    extraction = await response.json();
  } catch {
    throw new Error("Der Python-Extraktor hat keine lesbare Antwort geliefert.");
  }
  if (!response.ok) {
    throw new Error(
      typeof extraction.error === "string"
        ? extraction.error
        : "Die PDF konnte nicht verarbeitet werden. Bitte versuche es erneut.",
    );
  }
  return extraction;
}

function createQuestionButtons() {
  elements.questionList.replaceChildren();

  for (const [index, item] of questions.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "preset-card";
    button.disabled = true;
    button.setAttribute("aria-label", `${item.title}: ${item.question}`);

    const number = document.createElement("span");
    number.className = "preset-number";
    number.textContent = String(index + 1).padStart(2, "0");

    const title = document.createElement("span");
    title.className = "preset-title";
    title.textContent = item.title;

    const description = document.createElement("span");
    description.className = "preset-description";
    description.textContent = item.question;

    const arrow = document.createElement("span");
    arrow.className = "preset-arrow";
    arrow.textContent = "↗";
    arrow.setAttribute("aria-hidden", "true");

    button.append(number, title, description, arrow);
    button.addEventListener("click", () => runAnalysis(item.question));
    elements.questionList.append(button);
  }

  refreshControls();
}

function hashDocument(paragraphs) {
  const content = paragraphs.map((paragraph) => `${paragraph.id}\n${paragraph.text}`).join("\n\n");
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(content)).then((digest) => {
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  });
}

function renderResults(question, result) {
  const byId = new Map(state.paragraphs.map((paragraph) => [paragraph.id, paragraph]));
  const section = document.createElement("section");
  section.className = "results-card";

  const heading = document.createElement("div");
  heading.className = "results-heading";
  const step = document.createElement("span");
  step.className = "step-number";
  step.textContent = "02";
  const headingCopy = document.createElement("div");
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "DIE AUSWERTUNG";
  const title = document.createElement("h2");
  title.textContent = "Antwort mit Originalstellen";
  headingCopy.append(eyebrow, title);
  heading.append(step, headingCopy);
  section.append(heading);

  const source = document.createElement("div");
  source.className = "result-source";
  source.textContent = `PROGRAMM · ${state.fileName}`;
  section.append(source);

  const questionHeading = document.createElement("h3");
  questionHeading.className = "result-question-label";
  questionHeading.textContent = "DEINE FRAGE";
  const questionText = document.createElement("p");
  questionText.className = "result-question";
  questionText.textContent = question;
  section.append(questionHeading, questionText);

  const summary = document.createElement("div");
  summary.className = "summary-block";
  const summaryTitle = document.createElement("h3");
  summaryTitle.textContent = "Zusammenfassung";
  const summaryText = document.createElement("p");
  summaryText.textContent = result.zusammenfassung;
  summary.append(summaryTitle, summaryText);
  section.append(summary);

  if (!result.gefunden) {
    const notice = document.createElement("p");
    notice.className = "result-notice";
    notice.textContent = "Dazu steht nichts im Programm.";
    section.append(notice);
  }

  for (const statement of result.aussagen) {
    const card = document.createElement("article");
    card.className = "statement-card";
    const statementText = document.createElement("p");
    statementText.className = "statement-text";
    statementText.textContent = statement.aussage;
    card.append(statementText);

    const sources = document.createElement("div");
    sources.className = "source-list";
    for (const id of statement.absatz_ids) {
      const paragraph = byId.get(id);
      if (!paragraph) continue;

      const details = document.createElement("details");
      details.className = "source-details";
      const summaryLabel = document.createElement("summary");
      summaryLabel.textContent = `Originaltext ansehen · PDF-Seite ${paragraph.seite}, Textblock ${paragraph.absatz}`;
      const original = document.createElement("blockquote");
      original.textContent = paragraph.text;
      details.append(summaryLabel, original);
      sources.append(details);
    }
    card.append(sources);
    section.append(card);
  }

  if (result.verworfen > 0) {
    const notice = document.createElement("p");
    notice.className = "result-notice result-notice-muted";
    notice.textContent = `${result.verworfen} Aussage${result.verworfen === 1 ? "" : "n"} ohne gültige Fundstelle wurde${result.verworfen === 1 ? "" : "n"} ausgeblendet.`;
    section.append(notice);
  }

  if (result.aussagen.length === 0 && result.gefunden) {
    const notice = document.createElement("p");
    notice.className = "result-notice result-notice-muted";
    notice.textContent = "Es wurden keine Aussagen mit einer gültigen Fundstelle gefunden.";
    section.append(notice);
  }

  elements.results.replaceChildren(section);
  elements.results.hidden = false;
  elements.results.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function runAnalysis(question) {
  if (!state.paragraphs.length || !question.trim()) return;

  clearError(elements.analysisError);
  elements.results.hidden = true;
  state.busy = true;
  elements.progress.hidden = false;
  elements.progress.replaceChildren();
  const spinner = document.createElement("span");
  spinner.className = "progress-spinner";
  spinner.setAttribute("aria-hidden", "true");
  const message = document.createElement("span");
  message.textContent = "Das Programm wird geprüft. Die Analyse kann einen Moment dauern …";
  elements.progress.append(spinner, message);
  refreshControls();

  try {
    const cacheKey = `${await hashDocument(state.paragraphs)}\n${question.trim()}`;
    let result = state.cache.get(cacheKey);
    if (!result) {
      result = await submitAnalysis(question.trim(), state.paragraphs);
      state.cache.set(cacheKey, result);
    }
    renderResults(question.trim(), result);
  } catch (error) {
    showError(
      elements.analysisError,
      error instanceof Error ? error.message : "Die Analyse ist fehlgeschlagen. Bitte versuche es erneut.",
    );
  } finally {
    state.busy = false;
    elements.progress.hidden = true;
    refreshControls();
  }
}

async function loadPdf(file) {
  if (!file) return;
  const loadId = state.loadId + 1;
  state.loadId = loadId;
  clearError(elements.documentError);
  clearError(elements.analysisError);
  state.paragraphs = [];
  state.fileName = "";
  state.pageCount = 0;
  elements.results.hidden = true;
  elements.documentPreview.hidden = true;
  elements.previewPage.replaceChildren();
  elements.previewParagraphs.replaceChildren();
  refreshControls();

  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    showError(elements.documentError, "Bitte wähle eine PDF-Datei aus.");
    setDocumentStatus("Keine PDF-Datei ausgewählt");
    return;
  }
  if (file.size > MAX_PDF_BYTES) {
    showError(elements.documentError, "Die PDF darf höchstens 4 MB groß sein.");
    setDocumentStatus("PDF ist zu groß");
    return;
  }

  setDocumentStatus("PDF wird mit Python verarbeitet …");
  try {
    const extraction = parseExtraction(await extractPdf(file));
    if (loadId !== state.loadId) return;
    state.paragraphs = extraction.paragraphs;
    state.fileName = file.name.replace(/\.pdf$/i, "");
    state.pageCount = extraction.pageCount;
    setDocumentStatus(
      `${state.fileName} · ${state.pageCount} Seiten · ${state.paragraphs.length} Textblöcke`,
      "ready",
    );
    showParagraphPreview(state.paragraphs, state.pageCount);
  } catch (error) {
    if (loadId !== state.loadId) return;
    state.paragraphs = [];
    showError(
      elements.documentError,
      error instanceof Error ? error.message : "Die PDF konnte nicht verarbeitet werden.",
    );
    setDocumentStatus("PDF konnte nicht verarbeitet werden");
  }
  refreshControls();
}

elements.file.addEventListener("change", (event) => {
  loadPdf(event.currentTarget.files?.[0]);
  event.currentTarget.value = "";
});

for (const eventName of ["dragenter", "dragover"]) {
  elements.uploadCard.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.uploadCard.classList.add("is-dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  elements.uploadCard.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.uploadCard.classList.remove("is-dragging");
  });
}
elements.uploadCard.addEventListener("drop", (event) => {
  loadPdf(event.dataTransfer?.files?.[0]);
});

elements.customQuestion.addEventListener("input", () => {
  clearError(elements.analysisError);
});
elements.previewSearch.addEventListener("input", renderParagraphPreview);
elements.previewPage.addEventListener("change", renderParagraphPreview);
elements.analyze.addEventListener("click", () => {
  const question = elements.customQuestion.value.trim();
  if (!question) {
    showError(elements.analysisError, "Schreibe zuerst deine Frage in das Textfeld.");
    elements.customQuestion.focus();
    return;
  }
  runAnalysis(question);
});

createQuestionButtons();
refreshControls();
