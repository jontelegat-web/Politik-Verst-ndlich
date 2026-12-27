import assert from "node:assert/strict";
import test from "node:test";

import { cleanText, pageParagraphs, textLines } from "../src/pdf-text.js";

test("joins broken German words but preserves a space before und", () => {
  assert.equal(cleanText("Wahl-\nprogramm und Sozial- und Rentenpolitik"), "Wahlprogramm und Sozial- und Rentenpolitik");
});

test("creates page-scoped paragraph IDs and starts a new paragraph after a visible gap", () => {
  const paragraphs = pageParagraphs(12, [
    { text: "Erster Absatz.", y: 100, height: 10 },
    { text: "Erste Fortsetzung.", y: 89, height: 10 },
    { text: "Zweiter Absatz.", y: 60, height: 10 },
  ]);

  assert.deepEqual(
    paragraphs.map(({ id, seite, absatz, text }) => ({ id, seite, absatz, text })),
    [
      { id: "S12-A1", seite: 12, absatz: 1, text: "Erster Absatz. Erste Fortsetzung." },
      { id: "S12-A2", seite: 12, absatz: 2, text: "Zweiter Absatz." },
    ],
  );
});

test("joins adjacent PDF text items into lines without inventing spaces within words", () => {
  const lines = textLines([
    { str: "Wahl", transform: [10, 0, 0, 10, 0, 20], width: 22, height: 10 },
    { str: "programm", transform: [10, 0, 0, 10, 22, 20], width: 40, height: 10, hasEOL: true },
    { str: "danach", transform: [10, 0, 0, 10, 0, 8], width: 31, height: 10, hasEOL: true },
  ]);

  assert.deepEqual(lines.map(({ text }) => text), ["Wahlprogramm", "danach"]);
});
