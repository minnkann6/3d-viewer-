import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCharacterBasis,
  characterDeltaToLocal,
  inverseQuaternion,
  multiplyQuaternions,
  quaternionFromCharacterEuler,
  rotateVectorByQuaternion
} from '../src/pose/pose-space.js';
import { normalizeBoneRole } from '../src/pose/bone-mapping.js';

function assertQuaternionNear(actual, expected, message) {
  const direct = Math.hypot(...actual.map((value, index) => value - expected[index]));
  const negated = Math.hypot(...actual.map((value, index) => value + expected[index]));
  assert.ok(Math.min(direct, negated) < 1e-8, message);
}

test('twisted Bip001 and aligned J_Bip rest axes produce the same character-space world turn', () => {
  assert.equal(normalizeBoneRole('Bip001 L UpperArm')?.role, 'upperArmL');
  assert.equal(normalizeBoneRole('J_Bip_L_UpperArm')?.role, 'upperArmL');
  const basis = buildCharacterBasis({
    pelvis: [0, 0, 0],
    head: [0, 1, 1],
    leftShoulder: [1, 0.8, 0.8],
    rightShoulder: [-1, 0.8, 0.8]
  }).quaternion;
  const identity = [0, 0, 0, 1];
  const bipRestLocal = quaternionFromCharacterEuler([0, 0, 90]);
  const jBipRestLocal = identity;
  const deltaWorld = multiplyQuaternions(
    multiplyQuaternions(basis, quaternionFromCharacterEuler([35, 18, -12])),
    inverseQuaternion(basis)
  );
  assertQuaternionNear(rotateVectorByQuaternion([1, 0, 0], basis), [1, 0, 0], 'character left should face world +X');
  assertQuaternionNear(rotateVectorByQuaternion([0, 1, 0], basis), [0, Math.SQRT1_2, Math.SQRT1_2], 'character up should follow pelvis-to-head');

  for (const restLocal of [bipRestLocal, jBipRestLocal]) {
    const restWorld = restLocal;
    const adjustedLocal = characterDeltaToLocal(restLocal, restWorld, basis, [35, 18, -12]);
    const worldAfter = adjustedLocal;
    const worldDifference = multiplyQuaternions(worldAfter, inverseQuaternion(restWorld));
    assertQuaternionNear(worldDifference, deltaWorld, 'character-space world rotation should be rig-independent');
  }
});

test('character basis follows pelvis-to-head and orthogonalized shoulder direction', () => {
  const basis = buildCharacterBasis({
    pelvis: [0, 0, 0],
    head: [0, 2, 0],
    leftShoulder: [1, 1, 0.4],
    rightShoulder: [-1, 1, -0.4]
  });
  assert.ok(Math.abs(Math.hypot(...basis.up) - 1) < 1e-8);
  assert.ok(Math.abs(Math.hypot(...basis.left) - 1) < 1e-8);
  assert.ok(Math.abs(basis.left.reduce((sum, value, index) => sum + value * basis.up[index], 0)) < 1e-8);
});
