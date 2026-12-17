import * as THREE from 'three';
import { getPosePreset } from './pose-presets.js?v=1.5.0';
import { normalizeBoneRole } from './bone-mapping.js?v=1.5.0';
import {
  buildCharacterBasis,
  characterDeltaToLocal,
  inverseQuaternion,
  rotateVectorByQuaternion
} from './pose-space.js?v=1.5.0';

function quaternionArray(quaternion) {
  return [quaternion.x, quaternion.y, quaternion.z, quaternion.w];
}

function vectorArray(vector) {
  return [vector.x, vector.y, vector.z];
}

function setBoneRotation(record, degrees, basis) {
  const local = characterDeltaToLocal(record.restLocal, record.restWorld, basis.quaternion, degrees);
  record.bone.quaternion.set(...local);
  record.manualRotation = [...degrees];
}

export function createPoseRig(root) {
  root.updateMatrixWorld(true);
  const allBones = [];
  const mappedBones = [];
  const parts = new Map();
  root.traverse(object => {
    if (!object.isBone) return;
    const record = {
      bone: object,
      name: object.name || '(無名)',
      restLocal: quaternionArray(object.quaternion),
      restWorld: quaternionArray(object.getWorldQuaternion(new THREE.Quaternion())),
      restParentWorld: object.parent
        ? quaternionArray(object.parent.getWorldQuaternion(new THREE.Quaternion()))
        : [0, 0, 0, 1],
      restPosition: object.position.clone(),
      manualRotation: [0, 0, 0],
      pelvisOffsetY: 0,
      mapping: normalizeBoneRole(object.name)
    };
    allBones.push(record);
    if (!record.mapping) return;
    mappedBones.push(record);
    if (!parts.has(record.mapping.role)) parts.set(record.mapping.role, record);
    console.debug('[Pose rig]', record.name, '->', record.mapping.role);
  });

  function worldPosition(role) {
    const record = parts.get(role);
    if (!record) return null;
    return vectorArray(record.bone.getWorldPosition(new THREE.Vector3()));
  }
  const basis = buildCharacterBasis({
    pelvis: worldPosition('pelvis'),
    head: worldPosition('head'),
    leftShoulder: worldPosition('clavicleL'),
    rightShoulder: worldPosition('clavicleR')
  });
  console.debug('[Pose rig] character basis', basis);
  const modelRoot = root.children[0] || null;

  function boneDirections() {
    root.updateMatrixWorld(true);
    return Object.fromEntries(['pelvis', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR']
      .map(role => {
        const record = parts.get(role);
        if (!record) return [role, null];
        const direction = new THREE.Vector3(0, 0, 1)
          .applyQuaternion(record.bone.getWorldQuaternion(new THREE.Quaternion()))
          .normalize();
        return [role, vectorArray(direction)];
      }));
  }

  function resetBone(record) {
    if (!record) return;
    record.bone.quaternion.set(...record.restLocal);
    record.bone.position.copy(record.restPosition);
    record.manualRotation = [0, 0, 0];
    record.pelvisOffsetY = 0;
  }

  function setPelvisOffset(offsetY) {
    const pelvis = parts.get('pelvis');
    if (!pelvis) return;
    const charUpInParent = rotateVectorByQuaternion(
      basis.up,
      inverseQuaternion(pelvis.restParentWorld)
    );
    pelvis.bone.position.copy(pelvis.restPosition).add(
      new THREE.Vector3(...charUpInParent).multiplyScalar(offsetY)
    );
    pelvis.pelvisOffsetY = offsetY;
  }

  function resetAll() {
    for (const record of allBones) resetBone(record);
  }

  function applyPreset(key) {
    const directionsBefore = boneDirections();
    resetAll();
    const preset = getPosePreset(key);
    for (const [role, rotation] of Object.entries(preset.rotations)) {
      const record = parts.get(role);
      if (record) setBoneRotation(record, rotation, basis);
    }
    setPelvisOffset(preset.pelvisOffsetY || 0);
    root.updateMatrixWorld(true);
    console.debug('[Pose diagnostics]', {
      preset: preset.key,
      pivotOrigin: root.getWorldPosition(new THREE.Vector3()).toArray(),
      modelRootPosition: modelRoot?.position.toArray() || null,
      modelRootScale: modelRoot?.scale.toArray() || null,
      characterBasis: {
        left: basis.left,
        up: basis.up,
        forward: basis.forward
      },
      boneWorldForwardBefore: directionsBefore,
      boneWorldForwardAfter: boneDirections()
    });
    return preset;
  }

  function setManualRotation(record, degrees) {
    if (record) setBoneRotation(record, degrees, basis);
  }

  function mirror(record) {
    if (!record?.mapping.side) return null;
    const otherSide = record.mapping.side === 'L' ? 'R' : 'L';
    const target = parts.get(`${record.mapping.baseRole}${otherSide}`);
    if (!target) return null;
    const [x, y, z] = record.manualRotation;
    setBoneRotation(target, [x, -y, -z], basis);
    return target;
  }

  function serialize(modelRotationY = 0) {
    return {
      basis: {
        left: basis.left,
        up: basis.up,
        forward: basis.forward
      },
      pelvisOffsetY: parts.get('pelvis')?.pelvisOffsetY || 0,
      bones: Object.fromEntries(mappedBones
        .filter(record => record.manualRotation.some(value => value !== 0))
        .map(record => [record.mapping.role, record.manualRotation])),
      modelRotationY
    };
  }

  return {
    allBones, mappedBones, parts, basis,
    resetBone, resetAll, applyPreset, setManualRotation, mirror, serialize
  };
}
