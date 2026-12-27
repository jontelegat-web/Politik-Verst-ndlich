import assert from "node:assert/strict";
import test from "node:test";

import analyzeHandler, { isAllowedOrigin, validateAnalysisRequest } from "../api/analyze.js";

const paragraphs = [
  { id: "S1-A1", seite: 1, absatz: 1, text: "Ein aussagekräftiger Originalabsatz." },
];

test("accepts a same-site analysis request with well-formed paragraph references", () => {
  const request = validateAnalysisRequest({
    question: "Was steht im Programm?",
    paragraphs,
  });

  assert.equal(request.question, "Was steht im Programm?");
  assert.equal(request.paragraphs[0].id, "S1-A1");
});

test("rejects mismatched source paragraph IDs", () => {
  assert.throws(
    () =>
      validateAnalysisRequest({
        question: "Eine Frage?",
        paragraphs: [{ ...paragraphs[0], id: "S9-A9" }],
      }),
    /ungültigen Textblock/,
  );
});

test("accepts configured Vercel origins and rejects untrusted origins", () => {
  const environment = {
    NODE_ENV: "production",
    VERCEL_URL: "deployment-id.vercel.app",
    VERCEL_PROJECT_PRODUCTION_URL: "politik-verstaendlich.vercel.app",
  };

  assert.equal(isAllowedOrigin("https://politik-verstaendlich.vercel.app", environment), true);
  assert.equal(isAllowedOrigin("https://attacker.example", environment), false);
  assert.equal(isAllowedOrigin(null, environment), false);
});

test("only permits localhost origins outside production", () => {
  assert.equal(isAllowedOrigin("http://localhost:3000", { NODE_ENV: "development" }), true);
  assert.equal(isAllowedOrigin("http://localhost:3000", { NODE_ENV: "production" }), false);
});

test("forwards a validated request to Gemini using only the server-side API key", async () => {
  const previousFetch = globalThis.fetch;
  const originalEnvironment = Object.fromEntries(
    ["GEMINI_API_KEY", "VERCEL_PROJECT_PRODUCTION_URL", "NODE_ENV"].map((name) => [
      name,
      process.env[name],
    ]),
  );
  const requests = [];
  const environment = {
    GEMINI_API_KEY: "test-gemini-key",
    VERCEL_PROJECT_PRODUCTION_URL: "politik-verstaendlich.vercel.app",
    NODE_ENV: "production",
  };
  Object.assign(process.env, environment);
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  gefunden: true,
                  zusammenfassung: "Eine belegte Zusammenfassung.",
                  aussagen: [{ aussage: "Eine belegte Aussage.", absatz_ids: ["S1-A1"] }],
                }),
              },
            ],
          },
        },
      ],
    });
  };

  try {
    const request = {
      method: "POST",
      headers: {
        origin: "https://politik-verstaendlich.vercel.app",
        "content-length": "512",
      },
      body: {
        question: "Was steht im Programm?",
        paragraphs,
      },
    };
    const response = {
      headers: {},
      setHeader(name, value) {
        this.headers[name] = value;
      },
      end(body) {
        this.body = JSON.parse(body);
      },
    };

    await analyzeHandler(request, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["Cache-Control"], "no-store");
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /generativelanguage\.googleapis\.com/);
    assert.equal(requests[0].options.headers["x-goog-api-key"], "test-gemini-key");
    assert.deepEqual(response.body.aussagen[0].absatz_ids, ["S1-A1"]);
    assert.equal(JSON.stringify(response.body).includes("test-gemini-key"), false);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
});
