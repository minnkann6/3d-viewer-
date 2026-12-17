import * as THREE from 'three';
import { getPosePreset } from './pose-presets.js?v=1.1.0';
import { normalizeBoneRole } from './bone-mapping.js?v=1.1.0';

function setBoneRotation(record, degrees) {
  const euler = new THREE.Euler(...degrees.map(value => THREE.MathUtils.degToRad(value)), 'XYZ');
  record.bone.quaternion.copy(record.restQuaternion).multiply(new THREE.Quaternion().setFromEuler(euler));
  record.manualRotation = [...degrees];
}

export function createPoseRig(root) {
  const allBones = [];
  const mappedBones = [];
  const parts = new Map();
  root.traverse(object => {
    if (!object.isBone) return;
    const record = {
      bone: object,
      name: object.name || '(無名)',
      restQuaternion: object.quaternion.clone(),
      restPosition: object.position.clone(),
      restScale: object.scale.clone(),
      manualRotation: [0, 0, 0],
      mapping: normalizeBoneRole(object.name)
    };
    allBones.push(record);
    if (!record.mapping) return;
    mappedBones.push(record);
    if (!parts.has(record.mapping.role)) parts.set(record.mapping.role, record);
    console.debug('[Pose rig]', record.name, '->', record.mapping.role);
  });

  function resetBone(record) {
    if (!record) return;
    record.bone.quaternion.copy(record.restQuaternion);
    record.manualRotation = [0, 0, 0];
  }

  function resetAll() {
    for (const record of allBones) resetBone(record);
  }

  function applyPreset(key) {
    resetAll();
    const preset = getPosePreset(key);
    for (const [role, rotation] of Object.entries(preset.rotations)) {
      const record = parts.get(role);
      if (record) setBoneRotation(record, rotation);
    }
    return preset;
  }

  function setManualRotation(record, degrees) {
    if (record) setBoneRotation(record, degrees);
  }

  function mirror(record) {
    if (!record?.mapping.side) return null;
    const otherSide = record.mapping.side === 'L' ? 'R' : 'L';
    const target = parts.get(`${record.mapping.baseRole}${otherSide}`);
    if (!target) return null;
    const [x, y, z] = record.manualRotation;
    setBoneRotation(target, [x, -y, -z]);
    return target;
  }

  return { allBones, mappedBones, parts, resetBone, resetAll, applyPreset, setManualRotation, mirror };
}
