import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decrypt, encrypt } from '../src/lib/crypto';

test('a saved key comes back only with the same secret', () => {
  const saved = encrypt('test-key-value', 'secret-a');
  assert.ok(!saved.includes('test-key-value'));
  assert.equal(decrypt(saved, 'secret-a'), 'test-key-value');
  assert.equal(decrypt(saved, 'secret-b'), null);
  assert.equal(decrypt('not-a-saved-value', 'secret-a'), null);
});
