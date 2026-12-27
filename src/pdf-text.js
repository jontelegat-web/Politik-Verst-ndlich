function cleanText(text) {
  return text
    .replace(/\u00ad\s*/g, "")
    .replace(/([\p{L}])-\s+(?!und\b|oder\b|bzw\b|sowie\b)(\p{Ll})/giu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

function pageParagraphs(pageNumber, lines) {
  const paragraphs = [];
  let current = [];
  let previous = null;

  function saveParagraph() {
    const text = cleanText(current.map((line) => line.text).join(" "));
    if (text) {
      const number = paragraphs.length + 1;
      paragraphs.push({
        id: `S${pageNumber}-A${number}`,
        seite: pageNumber,
        absatz: number,
        text,
      });
    }
    current = [];
  }

  for (const line of lines) {
    if (previous && Math.abs(previous.y - line.y) > Math.max(previous.height * 1.7, 5)) {
      saveParagraph();
    }
    current.push(line);
    previous = line;
  }

  saveParagraph();
  return paragraphs;
}

function textLines(items) {
  const lines = [];
  let line = null;

  function saveLine() {
    if (line?.text.trim()) lines.push(line);
    line = null;
  }

  for (const item of items) {
    if (!("str" in item) || !item.str) continue;
    const transform = item.transform ?? [];
    const y = transform[5] ?? 0;
    const x = transform[4] ?? 0;
    const height = Math.max(item.height ?? Math.abs(transform[3] ?? 0), 1);

    if (line && Math.abs(line.y - y) > Math.max(height * 0.35, 2)) {
      saveLine();
    }
    if (!line) {
      line = { text: item.str, x, right: x + (item.width ?? 0), y, height };
    } else {
      const gap = x - line.right;
      const spacer = gap > Math.max(height * 0.16, 1) ? " " : "";
      line.text += spacer + item.str;
      line.right = x + (item.width ?? 0);
      line.height = Math.max(line.height, height);
    }
    if (item.hasEOL) saveLine();
  }

  saveLine();
  return lines;
}

export { cleanText, pageParagraphs, textLines };
