export type EvidenceChunk = {
  index: number;
  start: number;
  end: number;
  text: string;
  score: number;
};
const stop = new Set([
  "the",
  "and",
  "for",
  "are",
  "with",
  "that",
  "this",
  "from",
  "you",
  "your",
  "has",
  "have",
  "was",
  "were",
  "will",
  "shall",
  "into",
  "under",
  "between",
  "such",
  "not",
  "but",
  "all",
  "any",
  "can",
  "may",
  "our",
  "their",
  "its",
  "than",
  "then",
  "what",
  "when",
  "where",
  "which",
  "who",
  "how",
  "why",
  "does",
  "did",
  "been",
  "being",
  "about",
  "also",
  "each",
  "other",
  "more",
  "most",
  "some",
  "only",
  "said",
  "upon",
  "hereby",
  "thereof",
  "therein",
  "including",
  "subject",
  "party",
  "parties",
  "agreement",
  "document",
]);
export function terms(value: string): string[] {
  return (value.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter(
    (t) => !stop.has(t),
  );
}
export function chunkText(
  text: string,
  size = 1400,
  overlap = 180,
): Omit<EvidenceChunk, "score">[] {
  const clean = text.replace(/\r/g, "").trim(),
    out = [] as Omit<EvidenceChunk, "score">[];
  if (!clean) return out;
  let start = 0,
    index = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const cut = clean.lastIndexOf("\n", end);
      const sentence = clean.lastIndexOf(". ", end);
      const boundary = Math.max(cut, sentence);
      if (boundary > start + Math.floor(size * 0.55)) end = boundary + 1;
    }
    const part = clean.slice(start, end).trim();
    if (part) out.push({ index: index++, start, end, text: part });
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return out;
}
export function retrieveChunks(
  documents: { id: number; name: string; text: string }[],
  query: string,
  limit = 5,
): Array<EvidenceChunk & { documentId: number; name: string }> {
  const q = terms(query);
  if (!q.length) return [];
  const queryTerms = new Set(q);
  const df = new Map<string, number>();
  const all = documents.flatMap((d) =>
    chunkText(d.text).map((chunk) => {
      const words = terms(chunk.text);
      const freq = new Map<string, number>();
      for (const word of words) {
        if (queryTerms.has(word)) freq.set(word, (freq.get(word) || 0) + 1);
      }
      for (const term of freq.keys()) df.set(term, (df.get(term) || 0) + 1);
      return { ...chunk, documentId: d.id, name: d.name, freq, length: words.length };
    }),
  );
  const n = all.length;
  return all
    .filter((c) => c.freq.size > 0)
    .map((c) => {
      let score = 0;
      for (const t of q) {
        const tf = c.freq.get(t) || 0,
          idf = Math.log(
            1 + (n - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5),
          );
        score +=
          (idf * (tf * 2.2)) /
          (tf + 1.2 * (0.25 + (0.75 * c.length) / 220));
      }
      return { ...c, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(10, limit)))
    .map(({ freq, length, ...c }) => c);
}
