import assert from 'node:assert/strict';
import test from 'node:test';
import { applyExpressionPreset, describeMorphName, matchMorphRoles, resolveExpressionPresets } from '../src/model/expression-presets.js';

test('matches common Unity, Japanese, and VRM expression target names', () => {
  assert.ok(matchMorphRoles('E_Close').some(({ role }) => role === 'eyeClose'));
  assert.ok(matchMorphRoles('Mabataki_L').some(({ role }) => role === 'eyeClose'));
  assert.ok(matchMorphRoles('Fcl_EYE_Close').some(({ role }) => role === 'eyeClose'));
  assert.ok(matchMorphRoles('Fcl_ALL_Joy').some(({ role }) => role === 'smile'));
  assert.ok(matchMorphRoles('B_Angry').some(({ role }) => role === 'angry'));
  assert.ok(matchMorphRoles('Fcl_MTH_A').some(({ role }) => role === 'mouthOpen'));
  assert.ok(matchMorphRoles('B_Up').some(({ role }) => role === 'browUp'));
  assert.ok(matchMorphRoles('Fcl_BRW_Angry').some(({ role }) => role === 'browDown'));
  assert.deepEqual(matchMorphRoles('Fcl_BRW_Up').map(({ role }) => role), ['browUp']);
  assert.match(describeMorphName('E_Close'), /目閉じ/);
});

test('separates serious role and avoids false-positive morph matches', () => {
  assert.deepEqual(matchMorphRoles('Serious').map(({ role }) => role), ['serious']);
  assert.deepEqual(matchMorphRoles('Brow_Happy').map(({ role }) => role), ['smile']);
  assert.deepEqual(matchMorphRoles('Brow_Down').map(({ role }) => role), ['browDown']);
  assert.deepEqual(matchMorphRoles('Mouth_Close').map(({ role }) => role), []);
  assert.deepEqual(matchMorphRoles('Ahoge_Move').map(({ role }) => role), []);
  assert.deepEqual(matchMorphRoles('Laugh').map(({ role }) => role), []);
  assert.ok(matchMorphRoles('M_Ah').some(({ role }) => role === 'mouthOpen'));
  assert.ok(matchMorphRoles('Mouth_Open').some(({ role }) => role === 'mouthOpen'));

  const seriousOnly = [{ name: 'Face_Serious', influences: [0], index: 0 }];
  const presets = resolveExpressionPresets(seriousOnly);
  assert.equal(presets.find(({ key }) => key === 'serious').available, true);
  assert.equal(presets.find(({ key }) => key === 'anger').available, false);
});

test('enables only expression presets with matches and leaves unmatched models safe', () => {
  const blendShapes = [
    { name: 'Fcl_EYE_Close', influences: [0], index: 0 },
    { name: 'Fcl_ALL_Joy', influences: [0], index: 0 },
    { name: 'Body_Size', influences: [0.4], index: 0 }
  ];
  const presets = resolveExpressionPresets(blendShapes);
  assert.equal(presets.find(({ key }) => key === 'normal').available, true);
  assert.equal(presets.find(({ key }) => key === 'prayer').available, true);
  assert.equal(presets.find(({ key }) => key === 'anger').available, false);
  applyExpressionPreset('smile', blendShapes);
  assert.equal(blendShapes[1].influences[0], 0.8);
  assert.equal(blendShapes[0].influences[0], 0);
  assert.equal(blendShapes[2].influences[0], 0.4);
  applyExpressionPreset('normal', blendShapes);
  assert.deepEqual(blendShapes.map(shape => shape.influences[0]), [0, 0, 0]);
  assert.doesNotThrow(() => resolveExpressionPresets([]));
});
