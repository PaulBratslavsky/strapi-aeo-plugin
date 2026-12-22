import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FORMAT, VERSION, readTransfer } from '../src/lib/transfer';

const file = (rest: object) => ({ format: FORMAT, version: VERSION, ...rest });

test('repeats in an import file are dropped', () => {
  const read = readTransfer(file({ brands: [{ name: 'Acme' }, { name: ' acme ' }], prompts: [{ text: 'Best CMS?' }, { text: 'best cms?' }, { text: 'Other?' }] }));
  assert.equal(read.brands.length, 1);
  assert.equal(read.prompts.length, 2);
});

test('files that are not exports are refused', () => {
  for (const bad of [null, [], {}, { format: 'other', version: VERSION }, file({ version: 99 }), file({ prompts: 'x' }), file({ brands: [{}] }), file({ prompts: [null] })]) {
    assert.throws(() => readTransfer(bad), { name: 'ValidationError' });
  }
});

test('an item without a name is pointed out by its place', () => {
  assert.throws(() => readTransfer(file({ brands: [{ name: 'Acme' }, {}] })), /Number 2 in the list of brands has no name/);
});

test('a large export can be read back', () => {
  const prompts = Array.from({ length: 1500 }, (_, i) => ({ text: `Prompt ${i}` }));
  assert.equal(readTransfer(file({ prompts })).prompts.length, 1500);
});
