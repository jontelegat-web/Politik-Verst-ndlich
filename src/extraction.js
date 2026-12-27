const EXTRACTION_FORMAT = "politik-verstaendlich-text-v1";
const MAX_PAGE_COUNT = 2000;
const MAX_PARAGRAPHS = 20_000;
const MAX_PARAGRAPH_CHARACTERS = 40_000;
const MAX_DOCUMENT_CHARACTERS = 1_000_000;

export function parseExtraction(source) {
  let data;
  if (typeof source === "string") {
    try {
      data = JSON.parse(source);
    } catch {
      throw new Error("Die JSON-Datei ist ungültig. Erzeuge sie erneut mit vorbereiten.py.");
    }
  } else {
    data = source;
  }

  if (!data || typeof data !== "object" || Array.isArray(data) || data.format !== EXTRACTION_FORMAT) {
    throw new Error("Diese Datei ist kein gültiger Python-Export. Erzeuge sie mit vorbereiten.py.");
  }
  if (!Number.isInteger(data.seiten_anzahl) || data.seiten_anzahl < 1 || data.seiten_anzahl > MAX_PAGE_COUNT) {
    throw new Error("Der Python-Export enthält keine gültige Seitenzahl.");
  }
  if (!Array.isArray(data.absaetze) || data.absaetze.length === 0) {
    throw new Error("Der Export enthält keinen auslesbaren Text. Scans benötigen zuerst OCR.");
  }
  if (data.absaetze.length > MAX_PARAGRAPHS) {
    throw new Error("Der Export enthält zu viele Textblöcke für die Webapp.");
  }

  const ids = new Set();
  let gesamtzeichen = 0;
  const paragraphs = data.absaetze.map((absatz) => {
    if (
      !absatz ||
      !Number.isInteger(absatz.seite) ||
      !Number.isInteger(absatz.absatz) ||
      absatz.seite < 1 ||
      absatz.seite > data.seiten_anzahl ||
      absatz.absatz < 1 ||
      absatz.id !== `S${absatz.seite}-A${absatz.absatz}` ||
      typeof absatz.text !== "string" ||
      !absatz.text.trim() ||
      ids.has(absatz.id)
    ) {
      throw new Error("Der Python-Export enthält einen ungültigen oder doppelten Textblock.");
    }
    if (absatz.text.length > MAX_PARAGRAPH_CHARACTERS) {
      throw new Error("Ein Textblock ist zu lang für die Webapp.");
    }
    gesamtzeichen += absatz.text.length;
    if (gesamtzeichen > MAX_DOCUMENT_CHARACTERS) {
      throw new Error("Der Programmtext ist zu lang für eine Analyse mit der Webapp.");
    }

    ids.add(absatz.id);
    return {
      id: absatz.id,
      seite: absatz.seite,
      absatz: absatz.absatz,
      text: absatz.text,
    };
  });

  return {
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : "Wahlprogramm",
    pageCount: data.seiten_anzahl,
    paragraphs,
  };
}
