/** Abbreviations whose trailing period never ends a sentence (lowercase, without the final period). */
const ABBREVIATIONS = new Set([
  // Units ("8 km.") and bare "am"/"pm" are left out: they often end a sentence.
  "approx", "e.g", "i.e", "etc", "incl", "excl", "mr", "mrs", "ms", "dr", "st", "mt", "vs",
  "a.m", "p.m", "jan", "feb", "mar", "apr", "jun", "jul", "aug",
  "sep", "sept", "oct", "nov", "dec", "ave", "rd", "u.s", "u.k",
]);

/**
 * Splits free text into sentences, one claim-sized unit each. Line breaks are
 * boundaries. A period ends a sentence only when followed by whitespace and a
 * capital letter, digit or opening quote, and not after a known abbreviation
 * or a single-letter initial.
 */
export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const line of text.split(/\n+/)) {
    let start = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch !== "." && ch !== "!" && ch !== "?") continue;
      // Swallow runs like "?!" or "..." and a closing quote or bracket.
      let end = i + 1;
      while (end < line.length && /[.!?"'”’)]/.test(line[end]!)) end++;
      const rest = line.slice(end);
      if (!/^\s+["'“‘(]?[A-Z0-9]/.test(rest)) {
        i = end - 1;
        continue;
      }
      if (ch === "." && end === i + 1 && isAbbreviation(line.slice(start, i))) continue;
      sentences.push(line.slice(start, end).trim());
      start = end;
      i = end - 1;
    }
    const tail = line.slice(start).trim();
    if (tail) sentences.push(tail);
  }
  return sentences.filter((s) => s.length > 0);
}

function isAbbreviation(before: string): boolean {
  const lastWord = /([A-Za-z][A-Za-z.]*)$/.exec(before)?.[1];
  if (!lastWord) return false;
  if (lastWord.length === 1) return true; // initials such as "J. Smith"
  return ABBREVIATIONS.has(lastWord.toLowerCase());
}
