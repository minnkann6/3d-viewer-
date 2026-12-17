import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesMaterialScope } from '../src/model/material-selection.js';

test('matches full model, skin, hair, and individual material scopes', () => {
  const records = [
    { name: 'Face Skin' },
    { name: 'Long Hair' },
    { name: 'Jacket' }
  ];
  assert.ok(matchesMaterialScope(records[2], 'all', -1, 2));
  assert.ok(matchesMaterialScope(records[0], 'skin'));
  assert.ok(matchesMaterialScope(records[1], 'hair'));
  assert.ok(matchesMaterialScope(records[2], 'individual', 2, 2));
  assert.equal(matchesMaterialScope(records[2], 'individual', 1, 2), false);
});
