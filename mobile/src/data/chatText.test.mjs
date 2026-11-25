import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAssistantText } from './chatText.mjs';

test('strips bold and italic markup', () => {
  const { blocks } = formatAssistantText('**Coverage** includes *accidents*.');
  assert.equal(blocks[0].segments.map((segment) => segment.text).join(''), 'Coverage includes accidents.');
});

test('converts dash lines to bullet blocks', () => {
  const { blocks } = formatAssistantText('First paragraph.\n\n- Claim form\n- FIR');
  assert.deepEqual(blocks.map((block) => block.type), ['paragraph', 'bullet', 'bullet']);
});

test('renumbers cited sources in citation order in the answer and source list', () => {
  const { blocks, sources } = formatAssistantText(
    'First [Source 4], then [Source 2], and [Source 4] again.',
    ['one', 'two', 'three', 'four', 'five'],
  );
  assert.deepEqual(blocks[0].segments, [
    { text: 'First ' },
    { citation: '1', text: '¹' },
    { text: ', then ' },
    { citation: '2', text: '²' },
    { text: ', and ' },
    { citation: '1', text: '¹' },
    { text: ' again.' },
  ]);
  assert.deepEqual(sources, ['four', 'two']);
});
