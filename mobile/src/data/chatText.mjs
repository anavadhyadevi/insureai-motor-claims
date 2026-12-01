const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function inlineSegments(text, citationNumbers) {
  const segments = [];
  const citation = /\[Source\s+(\d+)\]/gi;
  let lastIndex = 0;
  let match;
  while ((match = citation.exec(text))) {
    if (match.index > lastIndex) segments.push({ text: text.slice(lastIndex, match.index) });
    const number = citationNumbers.get(Number(match[1]));
    if (number) {
      segments.push({ citation: String(number), text: [...String(number)].map((digit) => SUPERSCRIPT_DIGITS[Number(digit)]).join('') });
    }
    lastIndex = citation.lastIndex;
  }
  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex) });
  return segments;
}

function cleanCitationPassage(source) {
  if (!source || typeof source !== 'object' || typeof source.passage !== 'string') return source;
  const passage = source.passage
    .replace(/^\s*(?:\[[^\]\r\n]*\|[^\]\r\n]*\]\s*)+/, '')
    .trim();
  return { ...source, passage };
}

export function formatAssistantText(input = '', sourceList = []) {
  const cleaned = String(input).replace(/\*\*/g, '').replace(/\*/g, '').trim();
  const citationNumbers = new Map();
  const citedSources = [];
  const citation = /\[Source\s+(\d+)\]/gi;
  let match;
  while ((match = citation.exec(cleaned))) {
    const sourceNumber = Number(match[1]);
    if (sourceNumber < 1 || sourceNumber > sourceList.length || citationNumbers.has(sourceNumber)) continue;
    citationNumbers.set(sourceNumber, citationNumbers.size + 1);
    citedSources.push(cleanCitationPassage(sourceList[sourceNumber - 1]));
  }
  const blocks = [];
  let paragraph = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: 'paragraph', segments: inlineSegments(paragraph.join(' '), citationNumbers) });
    paragraph = [];
  };

  for (const line of cleaned.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
    } else if (/^-\s+/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: 'bullet', segments: inlineSegments(trimmed.replace(/^-\s+/, ''), citationNumbers) });
    } else {
      paragraph.push(trimmed);
    }
  }
  flushParagraph();
  return { blocks, sources: citedSources };
}
