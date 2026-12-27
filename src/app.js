import { extractParagraphs } from "./pdf.js";
import "./style.css";

const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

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

const elements = {
  file: document.querySelector("#pdf-file"),
  uploadCard: document.querySelector("#upload-card"),
  documentStatus: document.querySelector("#document-status"),
  documentError: document.querySelector("#document-error"),
  questionList: document.querySelector("#preset-questions"),
  customQuestion: document.querySelector("#custom-question"),
  analyze: document.querySelector("#analyze-button"),
  analysisError: document.querySelector("#analysis-error"),
  progress: document.querySelector("#progress"),
  results: document.querySelector("#results"),
  turnstile: document.querySelector("#turnstile-widget"),
  turnstileStatus: document.querySelector("#turnstile-status"),
};

const state = {
  paragraphs: [],
  fileName: "",
  pageCount: 0,
  busy: false,
  loadId: 0,
  turnstileToken: "",
  turnstileWidgetId: null,
  cache: new Map(),
};

document.querySelector("#current-year").textContent = String(new Date().getFullYear());

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function clearError(element) {
  element.textContent = "";
  element.hidden = true;
}

function setTurnstileStatus(message) {
  elements.turnstileStatus.textContent = message;
}

function initializeTurnstile() {
  if (!turnstileSiteKey) {
    setTurnstileStatus("Der Bot-Schutz ist noch nicht konfiguriert. Bitte die Website-Administratoren informieren.");
    return;
  }

  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.defer = true;
  script.onload = () => {
    if (!window.turnstile) {
      setTurnstileStatus("Der Bot-Schutz konnte nicht geladen werden. Bitte lade die Seite neu.");
      return;
    }

    state.turnstileWidgetId = window.turnstile.render(elements.turnstile, {
      sitekey: turnstileSiteKey,
      callback(token) {
        state.turnstileToken = token;
        setTurnstileStatus("Prüfung erfolgreich. Du kannst jetzt analysieren.");
        refreshControls();
      },
      "expired-callback"() {
        state.turnstileToken = "";
        setTurnstileStatus("Die Prüfung ist abgelaufen. Bitte bestätige den Bot-Schutz erneut.");
        refreshControls();
      },
      "error-callback"() {
        state.turnstileToken = "";
        setTurnstileStatus("Der Bot-Schutz ist nicht erreichbar. Bitte lade die Seite neu.");
        refreshControls();
      },
    });
    setTurnstileStatus("Bitte bestätige die Prüfung, um eine Analyse zu starten.");
  };
  script.onerror = () => {
    setTurnstileStatus("Der Bot-Schutz konnte nicht geladen werden. Bitte lade die Seite neu.");
  };
  document.head.append(script);
}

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
  const disabled = state.busy || !state.paragraphs.length || !state.turnstileToken;
  elements.analyze.disabled = disabled;
  for (const button of elements.questionList.querySelectorAll("button")) {
    button.disabled = disabled;
  }
}

async function submitAnalysis(question, paragraphs, turnstileToken) {
  let response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, paragraphs, turnstileToken }),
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
      summaryLabel.textContent = `Originaltext ansehen · Seite ${paragraph.seite}, Absatz ${paragraph.absatz}`;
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
  if (!state.turnstileToken) {
    showError(elements.analysisError, "Bestätige zuerst den Bot-Schutz.");
    return;
  }
  const turnstileToken = state.turnstileToken;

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
      result = await submitAnalysis(question.trim(), state.paragraphs, turnstileToken);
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
    state.turnstileToken = "";
    if (state.turnstileWidgetId !== null && window.turnstile) {
      window.turnstile.reset(state.turnstileWidgetId);
    }
    setTurnstileStatus("Bitte bestätige die Prüfung für deine nächste Anfrage erneut.");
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
  elements.results.hidden = true;
  refreshControls();

  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    showError(elements.documentError, "Bitte wähle eine PDF-Datei aus.");
    setDocumentStatus("Keine PDF-Datei ausgewählt");
    return;
  }

  setDocumentStatus("PDF wird im Browser gelesen …");
  try {
    const paragraphs = await extractParagraphs(file, (page, total) => {
      if (loadId === state.loadId) setDocumentStatus(`Lese Seite ${page} von ${total} …`);
    });
    if (loadId !== state.loadId) return;
    state.paragraphs = paragraphs;
    state.fileName = file.name;
    state.pageCount = Math.max(...paragraphs.map((paragraph) => paragraph.seite));
    setDocumentStatus(
      `${file.name} · ${state.pageCount} Seiten · ${paragraphs.length} Absätze`,
      "ready",
    );
  } catch (error) {
    if (loadId !== state.loadId) return;
    state.paragraphs = [];
    showError(
      elements.documentError,
      error instanceof Error ? error.message : "Die PDF-Datei konnte nicht gelesen werden.",
    );
    setDocumentStatus("PDF konnte nicht gelesen werden");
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
initializeTurnstile();
refreshControls();
