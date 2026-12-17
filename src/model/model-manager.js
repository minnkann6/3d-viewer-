import * as THREE from 'three';
import { existingColorMapIssue, selectTextureEntry } from './texture-matching.js';
import { getFootCenterOffset, getNormalizedScale } from './model-normalization.js?v=1.5.0';
import { disposeMaterialAppearance } from './material-appearance.js?v=1.5.0';

function collectTextures(value, textures, visited = new Set()) {
  if (!value || typeof value !== 'object' || visited.has(value)) return;
  visited.add(value);
  if (value.isTexture) {
    textures.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectTextures(item, textures, visited);
    return;
  }
  for (const child of Object.values(value)) collectTextures(child, textures, visited);
}

function modelTextures(model) {
  const textures = new Set();
  for (const record of model.materials || []) {
    collectTextures(record.originalMaterial, textures);
    if (record.material !== record.originalMaterial) collectTextures(record.material, textures);
  }
  model.root.traverse(object => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      collectTextures(material, textures);
    }
  });
  return textures;
}

export async function createModelRecord(loadedModel, isWireframe = false, reportProgress) {
  const { root: modelRoot, bundle, textureEntries } = loadedModel;
  const initialBounds = new THREE.Box3().setFromObject(modelRoot);
  const initialSize = initialBounds.getSize(new THREE.Vector3());
  modelRoot.scale.fromArray(getNormalizedScale(modelRoot.scale.toArray(), initialSize.y));

  const bounds = new THREE.Box3().setFromObject(modelRoot);
  const center = bounds.getCenter(new THREE.Vector3());
  modelRoot.position.add(new THREE.Vector3(...getFootCenterOffset(center, bounds.min.y)));
  const modelPivot = new THREE.Object3D();
  modelPivot.name = `${loadedModel.name} Pivot`;
  modelPivot.add(modelRoot);

  const materials = new Map();
  const blendShapes = [];
  modelRoot.traverse(object => {
    if (!object.isMesh) return;
    if (object.geometry?.attributes.color) object.geometry.deleteAttribute('color');
    if (object.geometry?.attributes.position && !object.geometry.attributes.normal) {
      object.geometry.computeVertexNormals();
    }

    if (object.morphTargetDictionary && object.morphTargetInfluences) {
      for (const [name, index] of Object.entries(object.morphTargetDictionary)) {
        blendShapes.push({ name, influences: object.morphTargetInfluences, index });
      }
    }

    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      const existing = materials.get(material);
      if (existing) {
        existing.meshes.push(object);
        continue;
      }
      const materialName = material.name || `Material ${materials.size + 1}`;
      const displayName = materialName.replace(/^mi_/i, '').replace(/md\d+/i, '').replace(/[_-]{2,}/g, ' ') || materialName;
      const alphaMaterial = /(alpha|lash|trans)/i.test(materialName);
      Object.assign(material, {
        vertexColors: false,
        side: THREE.DoubleSide,
        wireframe: isWireframe
      });
      if (alphaMaterial) {
        material.transparent = true;
        if (!(material.alphaTest > 0)) material.alphaTest = 0.35;
      } else {
        material.transparent = false;
        material.alphaTest = 0;
      }
      if (material.map && !existingColorMapIssue(material)) {
        material.map.colorSpace = THREE.SRGBColorSpace;
        material.color?.setHex(0xffffff);
      } else if (!material.map && material.color) {
        material.color.setHex(0xe2e8f0);
      }
      material.needsUpdate = true;
      materials.set(material, {
        material,
        originalMaterial: material,
        name: displayName,
        meshes: [object]
      });
    }
  });

  const record = {
    name: loadedModel.name,
    root: modelPivot,
    modelRoot,
    bundle,
    materials: Array.from(materials.values()),
    blendShapes,
    textureEntries,
    additionalTextures: new Set()
  };
  console.debug('[Model normalization]', loadedModel.name, {
    pivotOrigin: modelPivot.position.toArray(),
    modelRootPosition: modelRoot.position.toArray(),
    modelRootScale: modelRoot.scale.toArray(),
    normalizedHeight: new THREE.Box3().setFromObject(modelRoot).getSize(new THREE.Vector3()).y
  });

  const textureLoader = new THREE.TextureLoader();
  for (const [materialIndex, materialRecord] of record.materials.entries()) {
    const material = materialRecord.material;
    const mapIssue = existingColorMapIssue(material);
    if (!mapIssue) {
      console.debug('[Texture auto-assign]', material.name, 'kept existing map:', material.map.name || '(unnamed)');
      continue;
    }
    const textureEntry = selectTextureEntry(material.name, materialRecord.name, textureEntries);
    if (!textureEntry) {
      console.debug('[Texture auto-assign]', material.name, 'skipped:', mapIssue, '(no matching diffuse texture)');
      continue;
    }
    const textureUrl = await bundle.getUrl(textureEntry);
    reportProgress?.(
      92 + Math.round(((materialIndex + 1) / Math.max(record.materials.length, 1)) * 6),
      `マテリアル割当中 (${materialIndex + 1}/${record.materials.length})`
    );
    const texture = await textureLoader.loadAsync(textureUrl);
    texture.colorSpace = THREE.SRGBColorSpace;
    const oldTexture = material.map;
    material.map = texture;
    material.color?.setHex(0xffffff);
    material.needsUpdate = true;
    record.additionalTextures.add(texture);
    if (oldTexture && !modelTextures(record).has(oldTexture)) oldTexture.dispose();
    console.debug('[Texture auto-assign]', material.name, `${oldTexture?.name || '(no map)'} -> ${textureEntry.name}`);
  }

  return record;
}

export async function replaceMaterialTexture(model, materialRecord, textureEntry) {
  const textureUrl = await model.bundle.getUrl(textureEntry);
  const texture = await new THREE.TextureLoader().loadAsync(textureUrl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const originalMaterial = materialRecord.originalMaterial || materialRecord.material;
  const oldTexture = originalMaterial.map;
  originalMaterial.map = texture;
  originalMaterial.color?.setHex(0xffffff);
  originalMaterial.needsUpdate = true;
  if (materialRecord.material !== originalMaterial) {
    materialRecord.material.map = texture;
    materialRecord.material.color?.setHex(0xffffff);
    materialRecord.material.needsUpdate = true;
  }
  model.additionalTextures.add(texture);
  if (oldTexture && !modelTextures(model).has(oldTexture)) {
    oldTexture.dispose();
    model.additionalTextures.delete(oldTexture);
  }
}

export function disposeModel(model) {
  if (!model) return;
  disposeMaterialAppearance(model);
  const geometries = new Set();
  const materials = new Set();
  const textures = modelTextures(model);
  for (const texture of model.additionalTextures || []) textures.add(texture);

  model.root.traverse(object => {
    if (!object.isMesh) return;
    if (object.geometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      materials.add(material);
      collectTextures(material, textures);
    }
  });

  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
  model.bundle.dispose();
  model.root.removeFromParent();
}

export function setModelWireframe(model, enabled) {
  for (const { material, originalMaterial } of model?.materials || []) {
    material.wireframe = enabled;
    material.needsUpdate = true;
    if (originalMaterial !== material) {
      originalMaterial.wireframe = enabled;
      originalMaterial.needsUpdate = true;
    }
  }
}
