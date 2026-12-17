import * as THREE from 'three';
import { detectSpringChains } from './spring-detection.js?v=1.5.0';

const COLLIDERS = [
  ['head', 0.12],
  ['chest', 0.16],
  ['pelvis', 0.15],
  ['thighL', 0.1],
  ['thighR', 0.1]
];

export function createSpringRig(root, poseBones = []) {
  const segments = detectSpringChains(root, poseBones).map(({ bone, child, category }) => ({
    bone,
    child,
    category,
    baseLocal: bone.quaternion.clone(),
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    initialized: false
  }));
  const settings = {
    enabled: true,
    categories: { hair: true, skirt: true, chest: true, other: true },
    softness: 0.45,
    damping: 0.65,
    gravity: 0.35,
    windStrength: 0,
    windDirection: 45,
    colliders: true
  };
  const temporary = {
    worldPosition: new THREE.Vector3(),
    childWorldPosition: new THREE.Vector3(),
    worldQuaternion: new THREE.Quaternion(),
    parentQuaternion: new THREE.Quaternion(),
    inverseParentQuaternion: new THREE.Quaternion(),
    direction: new THREE.Vector3(),
    target: new THREE.Vector3(),
    acceleration: new THREE.Vector3(),
    wind: new THREE.Vector3(),
    simulatedDirection: new THREE.Vector3(),
    correction: new THREE.Quaternion(),
    worldRotation: new THREE.Quaternion(),
    localRotation: new THREE.Quaternion(),
    colliderPosition: new THREE.Vector3()
  };
  const colliderBones = new Map();
  root.traverse(object => {
    if (!object.isBone) return;
    const name = object.name.toLowerCase();
    if (/(?:^|[_\s])head(?:$|[_\s])/.test(name)) colliderBones.set('head', object);
    else if (/(?:^|[_\s])pelvis|hips?(?:$|[_\s])/.test(name)) colliderBones.set('pelvis', object);
    else if (/(?:spine[_\s-]*2|chest|upper[_\s-]*chest)/.test(name)) colliderBones.set('chest', object);
    else if (/(?:thigh|upper[_\s-]*leg|upleg)/.test(name)
      && /(?:^|[_\s])(?:left|l)(?:$|[_\s])/.test(name)) colliderBones.set('thighL', object);
    else if (/(?:thigh|upper[_\s-]*leg|upleg)/.test(name)
      && /(?:^|[_\s])(?:right|r)(?:$|[_\s])/.test(name)) colliderBones.set('thighR', object);
  });
  const colliderRecords = COLLIDERS.flatMap(([role, radius]) => {
    const bone = colliderBones.get(role);
    return bone ? [{ bone, radius }] : [];
  });

  function reset() {
    for (const segment of segments) {
      segment.bone.quaternion.copy(segment.baseLocal);
      segment.initialized = false;
      segment.velocity.set(0, 0, 0);
    }
    root.updateMatrixWorld(true);
    for (const segment of segments) {
      segment.child.getWorldPosition(segment.position);
      segment.initialized = true;
    }
  }

  function capturePose() {
    reset();
  }

  function colliders() {
    return settings.colliders ? colliderRecords : [];
  }

  function update(deltaTime) {
    if (!settings.enabled || !segments.length) return;
    const dt = Math.min(Math.max(deltaTime, 0), 1 / 30);
    if (!dt) return;
    const windRadians = THREE.MathUtils.degToRad(settings.windDirection);
    temporary.wind.set(
      Math.sin(windRadians) * settings.windStrength,
      0,
      Math.cos(windRadians) * settings.windStrength
    );
    const activeColliders = colliders();
    const stiffness = 12 + (1 - settings.softness) * 48;
    const damping = 2 + settings.damping * 14;
    root.updateMatrixWorld(true);

    for (const segment of segments) {
      if (!settings.categories[segment.category]) {
        segment.bone.quaternion.copy(segment.baseLocal);
        continue;
      }
      const parent = segment.bone.parent;
      parent.updateWorldMatrix(true, false);
      parent.getWorldQuaternion(temporary.parentQuaternion);
      segment.bone.quaternion.copy(segment.baseLocal);
      segment.bone.updateWorldMatrix(true, false);
      segment.child.updateWorldMatrix(true, false);
      segment.bone.getWorldPosition(temporary.worldPosition);
      segment.bone.getWorldQuaternion(temporary.worldQuaternion);
      segment.child.getWorldPosition(temporary.childWorldPosition);
      temporary.direction.copy(temporary.childWorldPosition).sub(temporary.worldPosition);
      const length = temporary.direction.length();
      if (length < 1e-6) continue;
      temporary.target.copy(temporary.worldPosition).add(temporary.direction);
      if (!segment.initialized) {
        segment.position.copy(temporary.target);
        segment.initialized = true;
      }
      temporary.acceleration.copy(temporary.target).sub(segment.position).multiplyScalar(stiffness)
        .add(temporary.wind)
        .addScaledVector(segment.velocity, -damping);
      temporary.acceleration.y -= settings.gravity;
      segment.velocity.addScaledVector(temporary.acceleration, dt);
      if (!Number.isFinite(segment.velocity.length())) {
        segment.velocity.set(0, 0, 0);
        segment.position.copy(temporary.target);
        continue;
      }
      if (segment.velocity.length() > length * 8) segment.velocity.setLength(length * 8);
      segment.position.addScaledVector(segment.velocity, dt);
      temporary.direction.copy(segment.position).sub(temporary.worldPosition);
      if (temporary.direction.length() > length * 1.5) {
        temporary.direction.setLength(length * 1.5);
        segment.position.copy(temporary.worldPosition).add(temporary.direction);
      }

      for (const collider of activeColliders) {
        collider.bone.updateWorldMatrix(true, false);
        collider.bone.getWorldPosition(temporary.colliderPosition);
        const minimumDistance = collider.radius + 0.025;
        temporary.direction.copy(segment.position).sub(temporary.colliderPosition);
        const distance = temporary.direction.length();
        if (distance < minimumDistance) {
          if (distance < 1e-6) temporary.direction.set(0, 1, 0);
          segment.position.copy(temporary.colliderPosition)
            .add(temporary.direction.multiplyScalar(minimumDistance / (distance || 1)));
        }
      }

      temporary.simulatedDirection.copy(segment.position).sub(temporary.worldPosition).normalize();
      temporary.direction.normalize();
      temporary.correction.setFromUnitVectors(temporary.direction, temporary.simulatedDirection);
      temporary.worldRotation.copy(temporary.correction).multiply(temporary.worldQuaternion);
      temporary.inverseParentQuaternion.copy(temporary.parentQuaternion).invert();
      temporary.localRotation.copy(temporary.inverseParentQuaternion).multiply(temporary.worldRotation);
      segment.bone.quaternion.copy(temporary.localRotation);
    }
    root.updateMatrixWorld(true);
  }

  reset();
  return {
    segments,
    settings,
    reset,
    capturePose,
    update,
    counts() {
      return Object.fromEntries(['hair', 'skirt', 'chest', 'other']
        .map(category => [category, segments.filter(segment => segment.category === category).length]));
    }
  };
}
