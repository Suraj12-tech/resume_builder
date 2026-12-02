const isBullet = (line) => /^\s*(?:[-*+]|\d+[.)]|[•●▪◦‣])\s+/.test(line);

export const normalizeAtsParagraphs = (value) => {
  if (typeof value !== "string") return "";

  const cleanText = Array.from(value).filter((character) => {
    const code = character.charCodeAt(0);
    return (code >= 32 && (code < 127 || code > 159)) || code === 9 || code === 10 || code === 13;
  }).join("").replace(/\r\n?/g, "\n");
  const result = [];
  let current = "";
  let nextSeparator = "";

  const flush = () => {
    const paragraph = current.trim();
    if (paragraph) {
      result.push(`${result.length ? nextSeparator : ""}${paragraph}`);
      current = "";
      nextSeparator = "";
    }
  };

  cleanText.split("\n").forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flush();
      if (result.length) nextSeparator = "\n\n";
    } else if (isBullet(line)) {
      flush();
      if (result.length && !nextSeparator) nextSeparator = "\n";
      current = line;
    } else {
      current = current ? `${current} ${line}` : line;
    }
  });
  flush();

  return result.join("");
};
