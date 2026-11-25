const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function inlineSegments(text) {
  const segments = [];
  const citation = /\[Source\s+(\d+)\]/gi;
  let lastIndex = 0;
  let match;
  while ((match = citation.exec(text))) {
    if (match.index > lastIndex) segments.push({ text: text.slice(lastIndex, match.index) });
    segments.push({ citation: match[1], text: [...match[1]].map((digit) => SUPERSCRIPT_DIGITS[Number(digit)]).join('') });
    lastIndex = citation.lastIndex;
  }
  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex) });
  return segments;
}

export function formatAssistantText(input = '') {
  const cleaned = String(input).replace(/\*\*/g, '').replace(/\*/g, '').trim();
  const blocks = [];
  let paragraph = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: 'paragraph', segments: inlineSegments(paragraph.join(' ')) });
    paragraph = [];
  };

  for (const line of cleaned.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
    } else if (/^-\s+/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: 'bullet', segments: inlineSegments(trimmed.replace(/^-\s+/, '')) });
    } else {
      paragraph.push(trimmed);
    }
  }
  flushParagraph();
  return blocks;
}
