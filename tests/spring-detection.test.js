import assert from 'node:assert/strict';
import test from 'node:test';
import { classifySpringBone, detectColliderBones, detectSpringChains } from '../src/physics/spring-detection.js';

test('classifies secondary bones and excludes core chest and pose bones', () => {
  assert.equal(classifySpringBone('Bone_Hair_01'), 'hair');
  assert.equal(classifySpringBone('J_Bip_L_Chest_L'), 'chest');
  assert.equal(classifySpringBone('Bone_Skirt_Front'), 'skirt');
  assert.equal(classifySpringBone('Ear_R'), 'other');
  for (const name of ['Spine', 'Spine1', 'Spine2', 'J_Bip_C_Chest', 'J-Bip-C-Chest', 'UpperChest']) {
    assert.equal(classifySpringBone(name), null, name);
  }
  assert.equal(classifySpringBone('Hair_01', new Set(['Hair_01'])), null);
});

test('only discovers non-pose spring chains with a bone child', () => {
  const bone = (name, x = 0) => ({
    name,
    isBone: true,
    position: { lengthSq: () => x * x },
    children: [],
    traverse(callback) {
      callback(this);
      this.children.forEach(child => child.traverse(callback));
    }
  });
  const excluded = bone('Hair_01', 1);
  const spring = bone('Hair_02', 1);
  const springTip = bone('Hair_03', 1);
  const leaf = bone('Hair_04', 1);
  spring.children.push(springTip);
  springTip.children.push(leaf);
  const root = {
    traverse(callback) {
      excluded.traverse(callback);
      spring.traverse(callback);
    }
  };
  assert.deepEqual(
    detectSpringChains(root, [excluded]).map(({ bone: item }) => item.name),
    ['Hair_02', 'Hair_03']
  );
});

test('detects shared collider bones without matching secondary chest bones', () => {
  const makeBone = name => ({ name, isBone: true });
  const bones = [
    makeBone('J_Bip_L_Chest_L'),
    makeBone('Bone_Chest_01'),
    makeBone('J_Bip_C_Chest'),
    makeBone('J_Bip_C_Head'),
    makeBone('Bip001 Pelvis'),
    makeBone('Bip001LThigh'),
    makeBone('Bip001RThigh')
  ];
  const root = {
    traverse(callback) {
      for (const bone of bones) callback(bone);
    }
  };
  const specs = [['head', 0.12], ['chest', 0.16], ['pelvis', 0.15], ['thighL', 0.1], ['thighR', 0.1]];
  const found = detectColliderBones(root, specs);
  assert.deepEqual(
    Object.fromEntries(found.map(entry => [entry.role, entry.bone.name])),
    {
      head: 'J_Bip_C_Head',
      chest: 'J_Bip_C_Chest',
      pelvis: 'Bip001 Pelvis',
      thighL: 'Bip001LThigh',
      thighR: 'Bip001RThigh'
    }
  );
});
