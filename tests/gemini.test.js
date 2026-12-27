import assert from "node:assert/strict";
import test from "node:test";

import { analyzeWithGemini, filterAnalysis } from "../src/gemini.js";

const paragraphs = [
  { id: "S1-A1", text: "Originalabsatz eins" },
  { id: "S1-A2", text: "Originalabsatz zwei" },
];

test("keeps only unique, verified paragraph IDs and removes statements without evidence", () => {
  const result = filterAnalysis(
    {
      gefunden: true,
      zusammenfassung: "Das steht im Programm.",
      aussagen: [
        { aussage: "Eine belegte Aussage", absatz_ids: ["[S1-A1]", "S1-A1", "S9-A7"] },
        { aussage: "Eine erfundene Fundstelle", absatz_ids: ["S9-A7"] },
      ],
    },
    paragraphs,
  );

  assert.deepEqual(result.aussagen, [{ aussage: "Eine belegte Aussage", absatz_ids: ["S1-A1"] }]);
  assert.equal(result.verworfen, 1);
});

test("rejects responses that are not in the expected analysis format", () => {
  assert.throws(() => filterAnalysis({ gefunden: "true", aussagen: [] }, paragraphs), /verwertbare Antwort/);
});

test("shows Google's explanation when it rejects an analysis request", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json(
      { error: { message: "Request contains an unsupported field." } },
      { status: 400 },
    );

  try {
    await assert.rejects(
      analyzeWithGemini("test-key", "Was steht im Programm?", paragraphs),
      /Google hat die Anfrage abgelehnt: Request contains an unsupported field\./,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("surfaces transient Gemini errors without waiting through repeated retries", async () => {
  const previousFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return Response.json(
      { error: { message: "Backend overloaded." } },
      { status: 503 },
    );
  };

  try {
    await assert.rejects(
      analyzeWithGemini("test-key", "Was steht im Programm?", paragraphs),
      /Google Gemini meldet HTTP 503: Backend overloaded\./,
    );
    assert.equal(requests, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
