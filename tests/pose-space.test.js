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
import { getFootCenterOffset, getNormalizedScale } from '../src/model/model-normalization.js';
import { normalizeBoneRole } from '../src/pose/bone-mapping.js';

function assertQuaternionNear(actual, expected, message) {
  const direct = Math.hypot(...actual.map((value, index) => value - expected[index]));
  const negated = Math.hypot(...actual.map((value, index) => value + expected[index]));
  assert.ok(Math.min(direct, negated) < 1e-8, message);
}

test('twisted Bip001 and aligned J_Bip rest axes produce the same character-space world turn', () => {
  assert.equal(normalizeBoneRole('Bip001 L UpperArm')?.role, 'upperArmL');
  assert.equal(normalizeBoneRole('J_Bip_L_UpperArm')?.role, 'upperArmL');
  const identity = [0, 0, 0, 1];
  const basis = buildCharacterBasis().quaternion;
  const testRigs = [
    {
      name: 'Bip001 rotated local axis',
      parentWorld: quaternionFromCharacterEuler([0, 0, 90]),
      restLocal: quaternionFromCharacterEuler([0, 0, -90])
    },
    { name: 'J_Bip aligned local axis', parentWorld: identity, restLocal: identity }
  ];
  for (const { name, parentWorld, restLocal } of testRigs) {
    const restWorld = multiplyQuaternions(parentWorld, restLocal);
    const adjustedLocal = characterDeltaToLocal(restLocal, restWorld, basis, [35, 18, -12]);
    const worldAfter = multiplyQuaternions(parentWorld, adjustedLocal);
    const worldDifference = multiplyQuaternions(worldAfter, inverseQuaternion(restWorld));
    const expectedWorldDelta = quaternionFromCharacterEuler([35, 18, -12]);
    assertQuaternionNear(worldDifference, expectedWorldDelta, `${name}: world rotation should be rig-independent`);
  }
});

test('oblique counter-turn faces forward and restrained arm rotations lower both arms', () => {
  const modelTurn = quaternionFromCharacterEuler([0, -25, 0]);
  const neckTurn = quaternionFromCharacterEuler([0, 18, 0]);
  const headTurn = quaternionFromCharacterEuler([0, 7, 0]);
  const combinedHeadTurn = multiplyQuaternions(multiplyQuaternions(modelTurn, neckTurn), headTurn);
  const forwardAfter = rotateVectorByQuaternion([0, 0, 1], combinedHeadTurn);
  assert.ok(Math.abs(forwardAfter[0]) < 1e-8);
  assert.ok(Math.abs(forwardAfter[2] - 1) < 1e-8);

  const leftArm = rotateVectorByQuaternion([1, 0, 0], quaternionFromCharacterEuler([0, 0, -8]));
  const rightArm = rotateVectorByQuaternion([-1, 0, 0], quaternionFromCharacterEuler([0, 0, 8]));
  assert.ok(leftArm[1] < 0);
  assert.ok(rightArm[1] < 0);
});

test('normalizing a scaled model places its foot center on a stable yaw pivot', () => {
  const initialScale = [0.01, 0.01, 0.01];
  const initialHeight = 1;
  const normalizedScale = getNormalizedScale(initialScale, initialHeight);
  assert.deepEqual(normalizedScale, [0.017, 0.017, 0.017]);

  const boundsCenter = { x: 0.4, y: 1.2, z: -0.2 };
  const boundsMinY = 0.1;
  const rootOffset = getFootCenterOffset(boundsCenter, boundsMinY);
  const footCenter = [
    boundsCenter.x + rootOffset[0],
    boundsMinY + rootOffset[1],
    boundsCenter.z + rootOffset[2]
  ];
  const yaw = quaternionFromCharacterEuler([0, -25, 0]);
  const rotatedFootCenter = rotateVectorByQuaternion(footCenter, yaw);
  assert.ok(rotatedFootCenter.every(value => Math.abs(value) < 1e-8));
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
