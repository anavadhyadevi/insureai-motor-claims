import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAssistantText } from './chatText.mjs';

test('strips bold and italic markup', () => {
  const blocks = formatAssistantText('**Coverage** includes *accidents*.');
  assert.equal(blocks[0].segments.map((segment) => segment.text).join(''), 'Coverage includes accidents.');
});

test('converts dash lines to bullet blocks', () => {
  const blocks = formatAssistantText('First paragraph.\n\n- Claim form\n- FIR');
  assert.deepEqual(blocks.map((block) => block.type), ['paragraph', 'bullet', 'bullet']);
});

test('maps source markers to superscript citations', () => {
  const blocks = formatAssistantText('Read this [Source 12].');
  assert.deepEqual(blocks[0].segments, [
    { text: 'Read this ' },
    { citation: '12', text: '¹²' },
    { text: '.' },
  ]);
});
