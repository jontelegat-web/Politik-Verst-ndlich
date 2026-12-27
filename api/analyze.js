import { analyzeWithGemini } from "../src/gemini.js";

const MAX_BODY_BYTES = 4_000_000;
const MAX_PARAGRAPHS = 20_000;
const MAX_PARAGRAPH_CHARACTERS = 40_000;
const MAX_DOCUMENT_CHARACTERS = 1_000_000;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hostname(value) {
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isAllowedOrigin(origin, environment = process.env) {
  if (typeof origin !== "string") return false;
  const requestHost = hostname(origin);
  if (!requestHost) return false;

  const allowedHosts = [
    environment.VERCEL_URL,
    environment.VERCEL_PROJECT_PRODUCTION_URL,
    environment.APP_ALLOWED_ORIGIN,
  ]
    .filter(Boolean)
    .map(hostname)
    .filter(Boolean);

  if (allowedHosts.includes(requestHost)) return true;
  if (environment.NODE_ENV !== "production") {
    return requestHost === "localhost" || requestHost === "127.0.0.1";
  }
  return false;
}

export function validateAnalysisRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "Die Anfrage enthält keine gültigen Analysedaten.");
  }
  if (typeof body.question !== "string" || !body.question.trim() || body.question.length > 500) {
    throw new RequestError(400, "Die Frage darf nicht leer sein und höchstens 500 Zeichen enthalten.");
  }
  if (!Array.isArray(body.paragraphs) || body.paragraphs.length === 0) {
    throw new RequestError(400, "Das Wahlprogramm enthält keine auswertbaren Absätze.");
  }
  if (body.paragraphs.length > MAX_PARAGRAPHS) {
    throw new RequestError(413, "Das Wahlprogramm enthält zu viele Absätze für eine Anfrage.");
  }
  if (
    typeof body.turnstileToken !== "string" ||
    !body.turnstileToken.trim() ||
    body.turnstileToken.length > 2048
  ) {
    throw new RequestError(400, "Die Bot-Prüfung fehlt oder ist abgelaufen. Bitte bestätige sie erneut.");
  }

  const ids = new Set();
  let totalCharacters = 0;
  for (const paragraph of body.paragraphs) {
    if (
      !paragraph ||
      !Number.isInteger(paragraph.seite) ||
      !Number.isInteger(paragraph.absatz) ||
      paragraph.seite < 1 ||
      paragraph.absatz < 1 ||
      paragraph.id !== `S${paragraph.seite}-A${paragraph.absatz}` ||
      typeof paragraph.text !== "string" ||
      !paragraph.text.trim()
    ) {
      throw new RequestError(400, "Das Wahlprogramm enthält einen ungültigen Absatz.");
    }
    if (paragraph.text.length > MAX_PARAGRAPH_CHARACTERS || ids.has(paragraph.id)) {
      throw new RequestError(400, "Das Wahlprogramm enthält einen ungültigen oder doppelten Absatz.");
    }
    ids.add(paragraph.id);
    totalCharacters += paragraph.text.length;
    if (totalCharacters > MAX_DOCUMENT_CHARACTERS) {
      throw new RequestError(413, "Das Wahlprogramm ist für eine Anfrage zu lang.");
    }
  }

  return {
    question: body.question.trim(),
    paragraphs: body.paragraphs,
    turnstileToken: body.turnstileToken,
  };
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers["content-length"]);
  if (contentLength > MAX_BODY_BYTES) {
    throw new RequestError(413, "Die Anfrage ist zu groß.");
  }

  if (request.body && typeof request.body === "object" && !Buffer.isBuffer(request.body)) {
    return request.body;
  }
  if (typeof request.body === "string" || Buffer.isBuffer(request.body)) {
    return parseJson(Buffer.from(request.body));
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += bytes.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new RequestError(413, "Die Anfrage ist zu groß.");
    }
    chunks.push(bytes);
  }
  return parseJson(Buffer.concat(chunks));
}

function parseJson(bytes) {
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new RequestError(400, "Die Anfrage enthält kein gültiges JSON.");
  }
}

async function verifyTurnstile(token, expectedHostname, secret) {
  const form = new URLSearchParams({ secret, response: token });
  let response;
  try {
    response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
  } catch {
    throw new RequestError(503, "Der Bot-Schutz ist vorübergehend nicht erreichbar.");
  }
  if (!response.ok) {
    throw new RequestError(503, "Der Bot-Schutz ist vorübergehend nicht erreichbar.");
  }

  let verification;
  try {
    verification = await response.json();
  } catch {
    throw new RequestError(503, "Der Bot-Schutz hat keine gültige Antwort geliefert.");
  }
  if (!verification.success || verification.hostname?.toLowerCase() !== expectedHostname) {
    throw new RequestError(403, "Die Bot-Prüfung ist fehlgeschlagen. Bitte bestätige sie erneut.");
  }
}

function sendJson(response, status, body) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(body));
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    sendJson(response, 405, { error: "Diese Anfrage ist nicht erlaubt." });
    return;
  }

  if (!isAllowedOrigin(request.headers.origin)) {
    sendJson(response, 403, { error: "Diese Website darf keine Analyseanfrage senden." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (!apiKey || !turnstileSecret) {
    sendJson(response, 503, { error: "Der Analysedienst ist noch nicht vollständig eingerichtet." });
    return;
  }

  try {
    const input = validateAnalysisRequest(await readJsonBody(request));
    await verifyTurnstile(input.turnstileToken, hostname(request.headers.origin), turnstileSecret);
    const result = await analyzeWithGemini(
      apiKey,
      input.question,
      input.paragraphs,
      process.env.GEMINI_MODEL || "gemini-flash-latest",
    );
    sendJson(response, 200, result);
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }

    console.error("Analyseanfrage fehlgeschlagen", {
      name: error instanceof Error ? error.name : "Unbekannter Fehler",
    });
    sendJson(response, 502, {
      error: error instanceof Error ? error.message : "Die Analyse ist fehlgeschlagen. Bitte versuche es später erneut.",
    });
  }
}
