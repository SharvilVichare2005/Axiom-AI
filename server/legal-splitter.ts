import { randomUUID } from "node:crypto";

export interface LegalChunk {
  chunk_id: string;
  page_number: number;
  heading_path: string;
  text: string;
  defined_terms: string[];
  xref_links: string[];
  start_char: number;
  end_char: number;
}

/**
 * Common legal section heading patterns (e.g. "ARTICLE XII", "SECTION 12.4", "12.4 Termination", "SCHEDULE B").
 */
const HEADING_REGEX =
  /^(?:(?:ARTICLE|SECTION|CLAUSE|SCHEDULE|EXHIBIT|ATTACHMENT|PART)\s+([0-9A-ZIVXLC]+(?:\.[0-9A-Z]+)*)|([0-9]+\.[0-9]+(?:\.[0-9]+)*))\s*[:.-]?\s*([^\n\r]*)/im;

/**
 * Common cross-reference expressions (e.g., "Schedule B", "Section 1.2", "Exhibit 10", "Article IV").
 */
const XREF_REGEX =
  /\b(?:Schedule|Exhibit|Section|Article|Clause|Attachment)\s+([0-9A-ZIVXLC]+(?:\.[0-9A-Z]+)*|\"[^\"]+\"|\'[^\']+\')/gi;

/**
 * Common legal definition indicators (e.g., "“Assignment Event” means", '"Change of Control" shall mean').
 */
const DEFINED_TERM_REGEX =
  /(?:[\u201C\"\'\u2018]([A-Za-z0-9\s\-_]+)[\u201D\"\'\u2019]\s+(?:means|shall mean|has the meaning|refers to|includes))/gi;

/**
 * Provisos and exceptions that MUST NOT be split from the parent sentence.
 * As defined in Section VII.A of the Axiom AI research paper:
 * "It never separates a proviso or exception from the sentence it modifies."
 */
const PROVISO_STARTERS = [
  "provided that",
  "provided, however",
  "provided further",
  "provided always",
  "subject to",
  "notwithstanding the foregoing",
  "except that",
  "except as otherwise provided",
  "save that",
];

/**
 * Checks if a candidate sentence begins with a proviso/exception.
 */
function isProviso(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return PROVISO_STARTERS.some((prefix) => lower.startsWith(prefix));
}

/**
 * Checks if a candidate line is an enumerated subclause: (a), (b), (i), (ii), (1), (2), etc.
 */
function isEnumeratedSubclause(line: string): boolean {
  const trimmed = line.trim();
  return /^(?:\([0-9a-zivx]+\)|[0-9a-zivx]+\.|\u2022|\-|\*)\s+/i.test(trimmed);
}

/**
 * Semantic Legal Text Splitter.
 * Implements the 4 core rules from Section VII.A:
 * 1. Never separate a proviso or exception from the sentence it modifies.
 * 2. Keep enumerated sub-clauses together with their lead-in sentence.
 * 3. Keep a defined term with its definition.
 * 4. Prepend the hierarchical heading path to each chunk.
 */
export function splitLegalText(
  rawText: string,
  options?: {
    maxChunkSize?: number;
    chunkOverlap?: number;
    approxPageLength?: number;
  },
): LegalChunk[] {
  const maxChunkSize = options?.maxChunkSize ?? 1800;
  const chunkOverlap = options?.chunkOverlap ?? 200;
  const approxPageLength = options?.approxPageLength ?? 3200;

  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");

  const chunks: LegalChunk[] = [];
  let currentHeadingHierarchy: string[] = ["AGREEMENT"];
  let accumulatedUnits: { text: string; start: number; end: number }[] = [];
  let currentAccumulatedLength = 0;
  let runningCharOffset = 0;

  // Step 1: Pre-parse paragraphs while keeping enumerated sub-clauses and provisos bound together
  const semanticUnits: {
    text: string;
    heading: string;
    start: number;
    end: number;
  }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmedLine = rawLine.trim();
    const lineStart = runningCharOffset;
    const lineEnd = runningCharOffset + rawLine.length + 1; // including \n
    runningCharOffset = lineEnd;

    if (!trimmedLine) continue;

    // Detect structural headings
    const headingMatch = trimmedLine.match(HEADING_REGEX);
    if (headingMatch && trimmedLine.length < 140) {
      const fullHeading = trimmedLine.replace(/[:.-]+$/, "").trim();

      if (/^ARTICLE/i.test(trimmedLine) || /^SCHEDULE/i.test(trimmedLine) || /^EXHIBIT/i.test(trimmedLine)) {
        currentHeadingHierarchy = [fullHeading];
      } else {
        if (currentHeadingHierarchy.length > 2) {
          currentHeadingHierarchy = [currentHeadingHierarchy[0], fullHeading];
        } else {
          currentHeadingHierarchy.push(fullHeading);
        }
      }
    }

    const currentHeadingStr = currentHeadingHierarchy.join(" > ");

    // Check if this line is an enumerated subclause or a proviso to be grouped with previous unit
    if (
      (isEnumeratedSubclause(trimmedLine) || isProviso(trimmedLine)) &&
      semanticUnits.length > 0
    ) {
      const prev = semanticUnits[semanticUnits.length - 1];
      // If previous unit belongs to the same heading and isn't gigantic, append to it!
      if (
        prev.heading === currentHeadingStr &&
        prev.text.length + trimmedLine.length < maxChunkSize * 1.5
      ) {
        prev.text += "\n" + trimmedLine;
        prev.end = lineEnd;
        continue;
      }
    }

    semanticUnits.push({
      text: trimmedLine,
      heading: currentHeadingStr,
      start: lineStart,
      end: lineEnd,
    });
  }

  // Step 2: Form final LegalChunks by accumulating units up to maxChunkSize
  let currentChunkUnits: typeof semanticUnits = [];
  let currentChunkLen = 0;

  const flushChunk = () => {
    if (!currentChunkUnits.length) return;
    const firstUnit = currentChunkUnits[0];
    const lastUnit = currentChunkUnits[currentChunkUnits.length - 1];
    const startChar = firstUnit.start;
    const endChar = lastUnit.end;
    const headingPath = firstUnit.heading;

    const unitTexts = currentChunkUnits.map((u) => u.text).join("\n\n");
    // Prepend heading path as required by paper:
    const finalChunkText = `[${headingPath}]\n${unitTexts}`;

    // Extract defined terms
    const definedTerms: string[] = [];
    let termMatch: RegExpExecArray | null;
    DEFINED_TERM_REGEX.lastIndex = 0;
    while ((termMatch = DEFINED_TERM_REGEX.exec(unitTexts)) !== null) {
      if (termMatch[1]) definedTerms.push(termMatch[1].trim());
    }

    // Extract cross-reference links (e.g. Schedule B, Section 1.2)
    const xrefLinks: string[] = [];
    let xrefMatch: RegExpExecArray | null;
    XREF_REGEX.lastIndex = 0;
    while ((xrefMatch = XREF_REGEX.exec(unitTexts)) !== null) {
      if (xrefMatch[0]) xrefLinks.push(xrefMatch[0].trim());
    }

    const pageNumber = Math.max(1, Math.floor(startChar / approxPageLength) + 1);

    chunks.push({
      chunk_id: `chunk_${randomUUID().slice(0, 8)}`,
      page_number: pageNumber,
      heading_path: headingPath,
      text: finalChunkText,
      defined_terms: Array.from(new Set(definedTerms)),
      xref_links: Array.from(new Set(xrefLinks)),
      start_char: startChar,
      end_char: endChar,
    });
  };

  let currentChunkHeading = "";

  for (let i = 0; i < semanticUnits.length; i++) {
    const unit = semanticUnits[i];
    const neededLen = unit.text.length + 2;

    const headingChanged = currentChunkHeading && unit.heading !== currentChunkHeading;

    if (
      (headingChanged || currentChunkLen + neededLen > maxChunkSize) &&
      currentChunkUnits.length > 0
    ) {
      flushChunk();
      currentChunkUnits = [unit];
      currentChunkLen = unit.text.length;
      currentChunkHeading = unit.heading;
    } else {
      if (!currentChunkHeading) currentChunkHeading = unit.heading;
      currentChunkUnits.push(unit);
      currentChunkLen += neededLen;
    }
  }

  flushChunk();

  return chunks;
}
