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
    [
      { filename: 'one.pdf' }, { filename: 'two.pdf' }, { filename: 'three.pdf' },
      { filename: 'four.pdf', page_start: 4, page_end: 4, passage: 'Cited passage four.' },
      { filename: 'five.pdf' },
    ],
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
  assert.deepEqual(sources, [
    { filename: 'four.pdf', page_start: 4, page_end: 4, passage: 'Cited passage four.' },
    { filename: 'two.pdf' },
  ]);
});

test('removes leading bracketed source metadata from cited passages only', () => {
  const { sources } = formatAssistantText('Answer [Source 1].', [{
    filename: 'bajaj_package_addons.pdf',
    page_start: 12,
    page_end: 12,
    passage: '[Bajaj Allianz | Motor Package | UIN: ABC123 | status=current]  The policy covers accidental damage.',
  }]);

  assert.equal(sources[0].passage, 'The policy covers accidental damage.');
  assert.equal(sources[0].filename, 'bajaj_package_addons.pdf');
  assert.equal(sources[0].page_start, 12);
});
