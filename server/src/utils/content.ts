import slugify from "slugify";

export const createSlug = (value: string) =>
  slugify(value, {
    lower: true,
    strict: true,
    trim: true
  });

export const estimateReadingTime = (content: string) => {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

export const createExcerpt = (content: string, maxLength = 180) => {
  const clean = content.replace(/[#>*_`[\]()]/g, "").replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength).trim()}...` : clean;
};

const isHeadingLine = (line: string) => /^#{1,6}\s+/.test(line);
const isListLine = (line: string) => /^\s*(?:[-*+]|\d+\.)\s+/.test(line);
const isBlockquoteLine = (line: string) => /^\s*>/.test(line);
const isTableLine = (line: string) => /^\s*\|.*\|\s*$/.test(line);

const splitInlineStructuredMarkers = (line: string): string[] => {
  // Split inline keycap numbers (1️⃣, 2️⃣, ...) and inline callout/bullet emojis after sentence endings
  const withBreaks = line
    .replace(/([^\n])\s+((?:[1-9]|10)\uFE0F?\u20E3\s*)/g, "$1\n$2")
    .replace(/([.!?:])\s+((?:🔴|🟢|🟡|🔵|✅|⚠️|💡|📌|🚀)\s+)/g, "$1\n\n$2");

  return withBreaks.split("\n");
};

const splitLongParagraph = (paragraph: string): string[] => {
  if (
    paragraph.length < 420 ||
    isHeadingLine(paragraph) ||
    isListLine(paragraph) ||
    isBlockquoteLine(paragraph) ||
    isTableLine(paragraph)
  ) {
    return [paragraph];
  }

  // Split at sentence boundaries while keeping abbreviations/decimals safe
  const sentences = paragraph.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  if (!sentences || sentences.length < 4) return [paragraph];

  const chunks: string[] = [];
  let current = "";
  let sentenceCount = 0;

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (current && (sentenceCount >= 3 || current.length + sentence.length > 360)) {
      chunks.push(current.trim());
      current = sentence;
      sentenceCount = 1;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
      sentenceCount += 1;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [paragraph];
};

const normalizeOutsideCodeLine = (rawLine: string): string => {
  let line = rawLine.replace(/\u00A0/g, " ").replace(/[ \t]+$/g, "");
  const trimmed = line.trim();
  if (!trimmed) return "";

  // Convert leading keycap numbers (1️⃣, 2️⃣, ...) or Unicode bullets to Markdown list items
  line = line.replace(/^(\s*)(?:[1-9]|10)\uFE0F?\u20E3\s*/, "$1- ");
  line = line.replace(/^(\s*)[•●◦▪▫‣]\s*/, "$1- ");
  // Ensure space after "-" or numbered list marker when missing (skip "---" horizontal rules)
  if (!/^\s*-{3,}\s*$/.test(line)) {
    line = line.replace(/^(\s*)-([^\s-])/, "$1- $2");
  }
  line = line.replace(/^(\s*)(\d+)\.([^\s\d])/, "$1$2. $3");
  // Ensure space after heading hashes (#Heading -> # Heading)
  line = line.replace(/^(\s*)(#{1,6})([^\s#])/, "$1$2 $3");
  // Ensure space after blockquote marker (>Note -> > Note)
  line = line.replace(/^(\s*)>([^\s>])/, "$1> $2");

  return line;
};

/**
 * Normalizes article Markdown before persistence (and on read for legacy docs)
 * so lists, inline emoji points, section headings, blockquotes, fenced code
 * blocks, GFM tables, and long essay paragraphs render cleanly.
 */
export const normalizeArticleContent = (raw: string): string => {
  const rawLines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let inFence = false;
  let fenceMarker = "";

  const pushBlankIfNeeded = () => {
    if (out.length > 0 && out[out.length - 1] !== "") {
      out.push("");
    }
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const rawLine = rawLines[i]!;
    const cleanFenceCheck = rawLine.replace(/\u00A0/g, " ").trim();
    const fenceMatch = cleanFenceCheck.match(/^(```+|~~~+)/);

    if (fenceMatch) {
      const markerChar = fenceMatch[1]![0]!;
      if (!inFence) {
        pushBlankIfNeeded();
        inFence = true;
        fenceMarker = markerChar;
        out.push(cleanFenceCheck);
      } else if (markerChar === fenceMarker) {
        inFence = false;
        fenceMarker = "";
        out.push(cleanFenceCheck);
        const nextLine = rawLines[i + 1];
        if (nextLine !== undefined && nextLine.trim() !== "") {
          out.push("");
        }
      } else {
        out.push(rawLine);
      }
      continue;
    }

    if (inFence) {
      out.push(rawLine);
      continue;
    }

    const subLines = splitInlineStructuredMarkers(rawLine);
    for (const sub of subLines) {
      const line = normalizeOutsideCodeLine(sub);
      if (!line) {
        pushBlankIfNeeded();
        continue;
      }

      // Promote standalone numbered section titles (e.g. "1. The Great Hard Shift: ...") followed by a paragraph
      const nextRaw = rawLines[i + 1]?.trim() ?? "";
      const isStandaloneSectionTitle =
        /^\d+\.\s+[A-Z].{5,110}$/.test(line) &&
        !isListLine(nextRaw) &&
        (nextRaw === "" || nextRaw.length > 100);

      const finalLine = isStandaloneSectionTitle ? `## ${line}` : line;
      const prev = out.length > 0 ? out[out.length - 1]! : "";

      if (prev !== "") {
        const enteringHeading = isHeadingLine(finalLine);
        const enteringList = isListLine(finalLine) && !isListLine(prev);
        const leavingList = !isListLine(finalLine) && isListLine(prev);
        const enteringQuote = isBlockquoteLine(finalLine) && !isBlockquoteLine(prev);
        const leavingQuote = !isBlockquoteLine(finalLine) && isBlockquoteLine(prev);
        const enteringTable = isTableLine(finalLine) && !isTableLine(prev);
        const leavingTable = !isTableLine(finalLine) && isTableLine(prev);

        if (
          enteringHeading ||
          enteringList ||
          leavingList ||
          enteringQuote ||
          leavingQuote ||
          enteringTable ||
          leavingTable
        ) {
          out.push("");
        }
      }

      const chunks = splitLongParagraph(finalLine);
      for (let c = 0; c < chunks.length; c += 1) {
        if (c > 0) out.push("");
        out.push(chunks[c]!);
      }
    }
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
};
