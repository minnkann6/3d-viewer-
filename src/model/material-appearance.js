import * as THREE from 'three';
import { matchesMaterialScope } from './material-selection.js?v=1.5.1';

const COPIED_PROPERTIES = [
  'map', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap',
  'transparent', 'alphaTest', 'opacity', 'depthWrite', 'side', 'vertexColors',
  'emissive', 'roughness', 'metalness', 'normalScale'
];

function colorWithAdjustments(color, adjustments) {
  const output = color?.clone() || new THREE.Color(0xffffff);
  output.multiplyScalar(adjustments.brightness);
  output.multiply(new THREE.Color(adjustments.tint));
  return output;
}

function makeGradientTexture() {
  const texture = new THREE.DataTexture(
    new Uint8Array([36, 104, 176, 255]),
    4, 1, THREE.RedFormat
  );
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function makeStyledMaterial(original, mode, adjustments, gradient) {
  const properties = Object.fromEntries(
    COPIED_PROPERTIES
      .filter(property => original[property] !== undefined)
      .map(property => [property, original[property]])
  );
  properties.color = colorWithAdjustments(original.color, adjustments);
  properties.wireframe = original.wireframe;
  properties.visible = original.visible;

  if (mode === 'toon') {
    properties.gradientMap = gradient;
    const material = new THREE.MeshToonMaterial();
    Object.assign(material, properties);
    material.needsUpdate = true;
    material.name = original.name;
    return material;
  }

  properties.roughness = adjustments.roughness;
  properties.clearcoat = adjustments.clearcoat;
  properties.clearcoatRoughness = adjustments.clearcoatRoughness;
  properties.normalScale = original.normalScale?.clone().multiplyScalar(adjustments.normalScale)
    || new THREE.Vector2(adjustments.normalScale, adjustments.normalScale);
  const material = new THREE.MeshPhysicalMaterial();
  Object.assign(material, properties);
  material.needsUpdate = true;
  material.name = original.name;
  return material;
}

function replaceMeshMaterial(mesh, from, to) {
  if (Array.isArray(mesh.material)) {
    mesh.material = mesh.material.map(material => material === from ? to : material);
  } else if (mesh.material === from) {
    mesh.material = to;
  }
}

export function applyMaterialAppearance(model, {
  mode = 'standard',
  scope = 'all',
  selectedIndex = -1,
  adjustments = {}
} = {}) {
  const values = {
    roughness: 0.55,
    clearcoat: 0.2,
    clearcoatRoughness: 0.35,
    brightness: 1,
    tint: '#ffffff',
    normalScale: 1,
    ...adjustments
  };
  const gradient = mode === 'toon' ? (model.gradientTexture ||= makeGradientTexture()) : null;

  model.materials.forEach((record, index) => {
    const original = record.originalMaterial || record.material;
    const selected = mode !== 'standard' && matchesMaterialScope(record, scope, selectedIndex, index);
    if (selected && record.material !== original && record.appearanceMode === mode) {
      record.material.color.copy(colorWithAdjustments(original.color, values));
      if (mode === 'physical') {
        record.material.roughness = values.roughness;
        record.material.clearcoat = values.clearcoat;
        record.material.clearcoatRoughness = values.clearcoatRoughness;
        record.material.normalScale.copy(original.normalScale || new THREE.Vector2(1, 1))
          .multiplyScalar(values.normalScale);
      }
      return;
    }
    const next = selected ? makeStyledMaterial(original, mode, values, gradient) : original;
    if (next !== record.material) {
      for (const mesh of record.meshes) replaceMeshMaterial(mesh, record.material, next);
      if (record.material !== original) record.material.dispose();
      record.material = next;
    }
    record.appearanceMode = selected ? mode : 'standard';
  });

  if (mode !== 'toon' && model.gradientTexture) {
    model.gradientTexture.dispose();
    model.gradientTexture = null;
  }
}

export function disposeMaterialAppearance(model) {
  for (const record of model?.materials || []) {
    if (record.material !== record.originalMaterial) {
      for (const mesh of record.meshes) replaceMeshMaterial(mesh, record.material, record.originalMaterial);
      record.material.dispose();
      record.material = record.originalMaterial;
    }
    record.appearanceMode = 'standard';
  }
  model?.gradientTexture?.dispose();
  if (model) model.gradientTexture = null;
}
