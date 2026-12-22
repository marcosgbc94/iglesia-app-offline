export interface EditableSlide {
  tempId: string;
  uuid?: string;
  section: string;
  text: string;
  durationSeconds?: number | null;
  mixTitle?: string | null;
  tone?: string | null;
}

const SECTION_HEADER_RE =
  /^\s*\[?\s*((?:estrofa|verso|coro|pre[\s-]?coro|puente|intro|introducci[oó]n|outro|final|fin|instrumental|tag|refr[aá]n|coda|interludio|nota|lectura)(?:\s*\d+[a-z]?)?)\s*\]?\s*:?\s*$/i;

function normalizeSectionLabel(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return "Estrofa";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Wraps lines exceeding `maxChars` on word boundaries by replacing a single space
 * with `\n` so total character count and textarea cursor offsets stay intact while typing.
 * Never cuts a word mid-word and preserves trailing spaces on lines within the limit.
 */
export function wrapTextToMaxCharsLive(text: string, maxChars: number): string {
  const limit = Math.max(8, Math.floor(maxChars));
  const rawLines = text.split("\n");
  const out: string[] = [];

  for (const rawLine of rawLines) {
    let remaining = rawLine;
    while (remaining.length > limit) {
      let breakIdx = -1;
      for (let i = limit; i > 0; i--) {
        if (remaining[i] === " " || remaining[i] === "\t") {
          breakIdx = i;
          break;
        }
      }

      if (breakIdx > 0) {
        out.push(remaining.slice(0, breakIdx));
        remaining = remaining.slice(breakIdx + 1);
      } else {
        // First word itself is longer than limit: wait for the first space after it
        let nextSpace = -1;
        for (let i = limit + 1; i < remaining.length; i++) {
          if (remaining[i] === " " || remaining[i] === "\t") {
            nextSpace = i;
            break;
          }
        }
        if (nextSpace === -1) {
          break;
        }
        out.push(remaining.slice(0, nextSpace));
        remaining = remaining.slice(nextSpace + 1);
      }
    }
    out.push(remaining);
  }

  return out.join("\n");
}

export function getMaxLineLength(text: string): number {
  let max = 0;
  for (const line of text.split("\n")) {
    if (line.length > max) max = line.length;
  }
  return max;
}

function countExcessChars(text: string, limit: number): number {
  let excess = 0;
  for (const line of text.split("\n")) {
    if (line.length > limit) {
      excess += line.length - limit;
    }
  }
  return excess;
}

function hardBreakLongTokens(text: string, limit: number): string {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    if (line.length <= limit) {
      out.push(line);
      continue;
    }
    let idx = 0;
    while (idx < line.length) {
      out.push(line.slice(idx, idx + limit));
      idx += limit;
    }
  }
  return out.join("\n");
}

/**
 * Applies `maxChars` to a live textarea edit:
 * - Wraps lines with spaces on word boundaries without cutting words.
 * - Prevents continuing to type on a line that already reached `maxChars` without spaces
 *   (returns `blocked: true` and keeps `prevText`), while still allowing deletions, Enter,
 *   Space (which starts a new line), and editing other shorter lines.
 * - When pasting large text containing tokens longer than `maxChars`, hard-breaks them
 *   so no newly pasted line exceeds `maxChars`.
 */
export function enforceMaxCharsOnEdit(
  prevText: string,
  nextText: string,
  maxChars: number
): { text: string; blocked: boolean } {
  const limit = Math.max(8, Math.floor(maxChars));
  const wrapped = wrapTextToMaxCharsLive(nextText, limit);

  const prevExcess = countExcessChars(prevText, limit);
  const nextExcess = countExcessChars(wrapped, limit);

  if (nextExcess > prevExcess) {
    const addedLen = nextText.length - prevText.length;
    if (addedLen > 2) {
      return { text: hardBreakLongTokens(wrapped, limit), blocked: false };
    }
    return { text: prevText, blocked: true };
  }

  return { text: wrapped, blocked: false };
}

/**
 * Splits a raw block of pasted or typed text on double line breaks (`\n\n`) into
 * structured PowerPoint-style slides, automatically extracting section headers like
 * `Coro:`, `Estrofa 1:`, `[Puente]`, etc.
 */
export function splitTextIntoSlides(
  rawText: string,
  options?: {
    startingVerseNumber?: number;
    defaultSection?: string;
    mixTitle?: string | null;
    tone?: string | null;
    maxCharsPerLine?: number;
  }
): EditableSlide[] {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks = normalized
    .split(/\n[ \t]*\n+/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  if (blocks.length === 0) return [];

  let verseCounter = options?.startingVerseNumber ?? 1;
  const result: EditableSlide[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split("\n");
    let section = i === 0 && options?.defaultSection ? options.defaultSection : "";
    let bodyLines = lines;

    const firstLineMatch = lines[0]?.match(SECTION_HEADER_RE);
    if (firstLineMatch && lines.length > 1) {
      section = normalizeSectionLabel(firstLineMatch[1]);
      bodyLines = lines.slice(1);
    } else if (!section) {
      section = `Estrofa ${verseCounter}`;
      verseCounter += 1;
    }

    const rawBody = bodyLines.join("\n").trim();
    if (!rawBody) continue;
    const body =
      options?.maxCharsPerLine && options.maxCharsPerLine > 0
        ? wrapTextToMaxCharsLive(rawBody, options.maxCharsPerLine)
        : rawBody;

    result.push({
      tempId: crypto.randomUUID(),
      section,
      text: body,
      durationSeconds: null,
      mixTitle: options?.mixTitle ?? null,
      tone: options?.tone ?? null,
    });
  }

  return result;
}

/**
 * Detects whether the user just typed or pasted a double newline inside a slide editor.
 * Returns `null` if no double newline is present; otherwise returns the split parts:
 * - `before`: text remaining in the current slide
 * - `afterBlocks`: one or more new slides to insert right after the current slide
 */
export function detectDoubleNewlineSplit(
  value: string,
  options?: {
    nextVerseNumber?: number;
    mixTitle?: string | null;
    tone?: string | null;
    maxCharsPerLine?: number;
  }
): { before: string; afterSlides: EditableSlide[] } | null {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Match a blank line: either text + \n\n + rest, or text + \n\n (trailing double Enter)
  const match = normalized.match(/\n[ \t]*\n/);
  if (!match || match.index === undefined) return null;

  const rawBefore = normalized.slice(0, match.index).trimEnd();
  const afterRaw = normalized.slice(match.index + match[0].length);

  // If user hit Enter twice on an empty slide, don't create empty slides
  if (!rawBefore.trim() && !afterRaw.trim()) return null;

  const before =
    options?.maxCharsPerLine && options.maxCharsPerLine > 0
      ? wrapTextToMaxCharsLive(rawBefore, options.maxCharsPerLine)
      : rawBefore;

  const trimmedAfter = afterRaw.trim();
  if (!trimmedAfter) {
    // Trailing double Enter: keep `before` in current slide and create 1 fresh empty slide
    const nextNum = options?.nextVerseNumber ?? 2;
    return {
      before,
      afterSlides: [
        {
          tempId: crypto.randomUUID(),
          section: `Estrofa ${nextNum}`,
          text: "",
          durationSeconds: null,
          mixTitle: options?.mixTitle ?? null,
          tone: options?.tone ?? null,
        },
      ],
    };
  }

  const parsedAfter = splitTextIntoSlides(afterRaw, {
    startingVerseNumber: options?.nextVerseNumber ?? 2,
    mixTitle: options?.mixTitle ?? null,
    tone: options?.tone ?? null,
    maxCharsPerLine: options?.maxCharsPerLine,
  });

  if (parsedAfter.length === 0) return null;
  return { before, afterSlides: parsedAfter };
}
