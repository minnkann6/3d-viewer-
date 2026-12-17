import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeBoneRole } from '../src/pose/bone-mapping.js';
import { POSE_PRESETS } from '../src/pose/pose-presets.js';

test('maps Bip001 rigs and excludes helper bones', () => {
  const mapped = new Map([
    ['Bip001 Pelvis', 'pelvis'],
    ['Bip001 Spine', 'spine'],
    ['Bip001 Spine1', 'spine'],
    ['Bip001 Spine2', 'chest'],
    ['Bip001 Neck', 'neck'],
    ['Bip001 Head', 'head'],
    ['Bip001 L Clavicle', 'clavicleL'],
    ['Bip001LUpperArm', 'upperArmL'],
    ['Bip001 R Forearm', 'forearmR'],
    ['Bip001 L Hand', 'handL'],
    ['Bip001 R Thigh', 'thighR'],
    ['Bip001LThigh', 'thighL'],
    ['Bip001 L Calf', 'calfL'],
    ['Bip001 R Foot', 'footR']
  ]);
  for (const [name, role] of mapped) assert.equal(normalizeBoneRole(name)?.role, role, name);
  for (const helper of [
    'Bip001 L UpperArmTwist',
    'Bone_Hair_01',
    'Bip001 L Finger0',
    'Bip001 R Toe0',
    'J_Bip_C_Skirt_01',
    'J_Bip_L_Chest_L',
    'Chest_R',
    'Bone_Chest_01',
    'Breast_L'
  ]) {
    assert.equal(normalizeBoneRole(helper), null, helper);
  }
});

test('does not split lowercase bone names on embedded L or R letters', () => {
  assert.equal(normalizeBoneRole('upperarm'), null);
  assert.equal(normalizeBoneRole('lowerleg'), null);
  assert.equal(normalizeBoneRole('l_upperarm')?.role, 'upperArmL');
  assert.equal(normalizeBoneRole('r_lowerleg')?.role, 'calfR');
});

test('maps J_Bip humanoid aliases with stable left/right roles', () => {
  const mapped = new Map([
    ['J_Bip_C_Hips', 'pelvis'],
    ['J_Bip_C_Spine', 'spine'],
    ['J_Bip_C_Chest', 'chest'],
    ['J_Bip_C_Neck', 'neck'],
    ['J_Bip_C_Head', 'head'],
    ['J_Bip_L_Shoulder', 'clavicleL'],
    ['J_Bip_R_UpperArm', 'upperArmR'],
    ['J_Bip_L_LowerArm', 'forearmL'],
    ['J_Bip_R_Hand', 'handR'],
    ['J_Bip_L_UpperLeg', 'thighL'],
    ['J_Bip_R_LowerLeg', 'calfR'],
    ['J_Bip_L_Foot', 'footL']
  ]);
  for (const [name, role] of mapped) assert.equal(normalizeBoneRole(name)?.role, role, name);
});

test('defines only three restrained presets with an original-pose default', () => {
  assert.deepEqual(POSE_PRESETS.map(preset => preset.key), [
    'orig', 'hero_stand', 'oblique_look'
  ]);
  assert.deepEqual(POSE_PRESETS[0].rotations, {});
  for (const preset of POSE_PRESETS) {
    assert.equal(preset.wind.length, 3, preset.key);
    assert.ok(preset.wind.every(Number.isFinite), preset.key);
  }
  assert.equal(POSE_PRESETS[0].modelRotationY || 0, 0);
  assert.equal(POSE_PRESETS[1].modelRotationY, 0);
  assert.equal(POSE_PRESETS[2].modelRotationY, -25);
  assert.deepEqual(POSE_PRESETS[2].rotations, { neck: [0, 18, 0], head: [0, 7, 0] });
});
