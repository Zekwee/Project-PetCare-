import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeTablesToBullets, parseAssistantBlocks, parseInlineSpans } from './assistantFormat.js';

test('normalizeTablesToBullets converts markdown tables into clean mobile bullets', () => {
  const input = [
    "Here's a quick guide for Picachu:",
    '',
    '| Food type | How often | Tips |',
    '|------|------|---|',
    '| **Unlimited hay** (timothy, oat) | Every day | Keeps teeth healthy. |',
    '| **Fresh veggies** | 1-2 cups / day | Wash well |',
  ].join('\n');

  const out = normalizeTablesToBullets(input);
  assert.ok(!out.includes('|------|'));
  assert.ok(!out.includes('| Food type |'));
  assert.ok(out.includes('- **Unlimited hay** (timothy, oat) — Every day. Keeps teeth healthy.'));
  assert.ok(out.includes('- **Fresh veggies** — 1-2 cups / day. Wash well'));
});

test('parseInlineSpans parses bold, italic, and code without raw markdown tokens', () => {
  const spans = parseInlineSpans('Give **Unlimited hay** and *fresh* `water` daily.');
  assert.deepEqual(spans, [
    { text: 'Give ' },
    { text: 'Unlimited hay', bold: true },
    { text: ' and ' },
    { text: 'fresh', italic: true },
    { text: ' ' },
    { text: 'water', bold: true },
    { text: ' daily.' },
  ]);
});

test('parseAssistantBlocks structures headings, bullets, ordered lists, and paragraphs', () => {
  const blocks = parseAssistantBlocks('### Quick Tips\n\n- **Hay:** All day\n1. Check water\n\nAll good!');
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].spans[0].text, 'Quick Tips');
  assert.equal(blocks[1].type, 'bullet');
  assert.equal(blocks[1].marker, '•');
  assert.equal(blocks[1].spans[0].bold, true);
  assert.equal(blocks[2].type, 'bullet');
  assert.equal(blocks[2].marker, '1.');
  assert.equal(blocks[3].type, 'paragraph');
  assert.equal(blocks[3].spans[0].text, 'All good!');
});

