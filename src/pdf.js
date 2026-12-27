import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { pageParagraphs, textLines } from "./pdf-text.js";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export async function extractParagraphs(file, onProgress = () => {}) {
  const bytes = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  const pdf = await loadingTask.promise;
  const paragraphs = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress(pageNumber, pdf.numPages);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      paragraphs.push(...pageParagraphs(pageNumber, textLines(content.items)));
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  if (paragraphs.reduce((total, paragraph) => total + paragraph.text.length, 0) < 500) {
    throw new Error(
      "Im PDF wurde kaum Text gefunden. Es ist möglicherweise ein Scan ohne erkennbaren Text.",
    );
  }
  return paragraphs;
}

