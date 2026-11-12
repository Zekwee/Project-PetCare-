/**
 * Formats Paw AI replies for narrow mobile chat bubbles:
 * converts Markdown tables into clean bullet lines, parses headings/lists,
 * and splits inline **bold**, *italic*, and `code` spans cleanly.
 */

const DIVIDER_RE = /^\s*\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)*\s*\|?\s*$/;
const HEADING_RE = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/;
const BULLET_RE = /^\s*[-*•]\s+(.+)$/;
const ORDERED_RE = /^\s*(\d+[.)])\s+(.+)$/;
const INLINE_RE = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*(?!\s)[^*\n]+?(?<!\s)\*)/g;

function isPipeRow(line) {
  return line.trim() !== '' && line.includes('|');
}

function isWrappedPipeRow(line) {
  const t = line.trim();
  return t.startsWith('|') && t.endsWith('|') && (t.match(/\|/g)?.length ?? 0) >= 3;
}

function formatTableRow(line) {
  const trimmed = line.trim().replace(/^\|+|\|+$/g, '');
  const cells = trimmed
    .split('|')
    .map((c) => c.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

  if (!cells.length) return null;
  const [lead, ...rest] = cells;
  if (!rest.length) return `- ${lead}`;

  let detail = '';
  for (const part of rest) {
    if (!detail) {
      detail = part;
    } else if (/[.!?]$/.test(detail)) {
      detail += ` ${part}`;
    } else {
      detail += `. ${part}`;
    }
  }
  return `- ${lead} — ${detail}`;
}

export function normalizeTablesToBullets(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];

  for (let i = 0; i < lines.length; ) {
    const line = lines[i];

    if (i + 1 < lines.length && line.includes('|') && DIVIDER_RE.test(lines[i + 1])) {
      i += 2;
      while (i < lines.length && isPipeRow(lines[i])) {
        const row = formatTableRow(lines[i]);
        if (row) out.push(row);
        i += 1;
      }
      continue;
    }

    if (isWrappedPipeRow(line) && i + 1 < lines.length && isWrappedPipeRow(lines[i + 1])) {
      while (i < lines.length && isWrappedPipeRow(lines[i])) {
        if (!DIVIDER_RE.test(lines[i])) {
          const row = formatTableRow(lines[i]);
          if (row) out.push(row);
        }
        i += 1;
      }
      continue;
    }

    out.push(line);
    i += 1;
  }

  return out.join('\n');
}

export function parseInlineSpans(text) {
  const str = String(text ?? '');
  if (!str) return [{ text: '' }];

  const spans = [];
  let last = 0;

  for (const match of str.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > last) {
      spans.push({ text: str.slice(last, index) });
    }
    const token = match[0];
    if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      spans.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      spans.push({ text: token.slice(1, -1), bold: true });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      spans.push({ text: token.slice(1, -1), italic: true });
    }
    last = index + token.length;
  }

  if (last < str.length) {
    spans.push({ text: str.slice(last) });
  }

  return spans.length ? spans : [{ text: str }];
}

export function parseAssistantBlocks(text) {
  const normalized = normalizeTablesToBullets(text);
  const lines = normalized.split('\n');
  const blocks = [];
  let para = [];

  const flushParagraph = () => {
    const joined = para.join('\n').trim();
    para = [];
    if (joined) {
      blocks.push({ type: 'paragraph', spans: parseInlineSpans(joined) });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    const heading = line.match(HEADING_RE);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'heading', spans: parseInlineSpans(heading[1].trim()) });
      continue;
    }

    const bullet = line.match(BULLET_RE);
    if (bullet) {
      flushParagraph();
      blocks.push({ type: 'bullet', marker: '•', spans: parseInlineSpans(bullet[1].trim()) });
      continue;
    }

    const ordered = line.match(ORDERED_RE);
    if (ordered) {
      flushParagraph();
      blocks.push({ type: 'bullet', marker: ordered[1], spans: parseInlineSpans(ordered[2].trim()) });
      continue;
    }

    para.push(line.trim());
  }

  flushParagraph();
  return blocks;
}

