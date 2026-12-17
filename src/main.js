import * as THREE from 'three';
import { createViewer } from './core/viewer.js?v=1.5.1';
import { loadModelInput, loadModelFolder } from './loaders/model-loader.js?v=1.5.1';
import { createModelRecord, disposeModel, replaceMaterialTexture, setModelWireframe } from './model/model-manager.js?v=1.5.1';
import { applyMaterialAppearance } from './model/material-appearance.js?v=1.5.1';
import { matchesMaterialScope } from './model/material-selection.js?v=1.5.1';
import { applyExpressionPreset, describeMorphName, EXPRESSION_PRESETS, resolveExpressionPresets } from './model/expression-presets.js?v=1.5.1';
import { getPosePreset } from './pose/pose-presets.js?v=1.5.1';
import { createPoseRig } from './pose/pose-rig.js?v=1.5.1';
import { createSpringRig } from './physics/spring-rig.js?v=1.5.1';
import { createPosePanel } from './ui/pose-panel.js?v=1.5.1';
import { createRangeControl } from './ui/range-control.js?v=1.5.1';

const getElement = id => document.getElementById(id);
const viewer = createViewer(getElement('viewer'));

let currentModel = null;
let wireframeEnabled = false;
let modelLoadSequence = 0;
let poseRig = null;
let currentPoseKey = 'orig';
let rootBaseline = null;
let selectedBone = null;
let currentExpressionKey = 'normal';
let springRig = null;
let shadowEnabled = false;
let loadingInProgress = false;

const appearanceSettings = {
  mode: 'standard',
  scope: 'all',
  selectedIndex: -1,
  adjustments: {
    roughness: 0.55,
    clearcoat: 0.2,
    clearcoatRoughness: 0.35,
    brightness: 1,
    tint: '#ffffff',
    normalScale: 1
  }
};

const posePanel = createPosePanel(getElement('pose-panel'), {
  onPreset: applyPosePreset,
  onTransform: setModelTransform,
  onBoneSelect: bone => {
    selectedBone = bone;
  },
  onBoneRotation: setBoneRotation,
  onResetBone: resetBone,
  onResetAll: resetAllPose,
  onMirror: mirrorBone,
  onCopyPose: copyPoseValues,
  onPhysicsChange: updatePhysicsSettings,
  onPhysicsReset: () => springRig?.reset(),
  onGizmoToggle: enabled => viewer.setGizmo(currentModel?.root, enabled && Boolean(currentModel)),
  onGizmoMode: mode => viewer.setGizmoMode(mode)
});

posePanel.setBones([]);
posePanel.setSpringCounts({});
posePanel.setPose('orig');
posePanel.setGizmoEnabled(false);

viewer.transformControls.addEventListener('objectChange', syncTransformControls);
viewer.setAnimationUpdate(deltaTime => springRig?.update(deltaTime));
viewer.setOnResume(() => springRig?.reset());
renderExpressionPresets();

function setStatus(message) {
  getElement('status-message').textContent = message;
}

function setLoadProgress(percent, message) {
  const progress = getElement('load-progress');
  const bar = getElement('load-progress-bar');
  const safePercent = Math.min(100, Math.max(0, Number(percent) || 0));
  progress.hidden = false;
  progress.classList.remove('is-error');
  progress.setAttribute('aria-valuenow', String(safePercent));
  bar.style.width = `${safePercent}%`;
  if (message) setStatus(message);
}

function finishLoadProgress(error = false) {
  const progress = getElement('load-progress');
  const bar = getElement('load-progress-bar');
  if (error) {
    progress.classList.add('is-error');
    bar.style.width = '100%';
  } else {
    progress.classList.remove('is-error');
    bar.style.width = '100%';
  }
  window.setTimeout(() => {
    progress.hidden = true;
    progress.setAttribute('aria-valuenow', '0');
    bar.style.width = '0';
  }, error ? 1200 : 350);
}

function updateModelBadge() {
  if (!currentModel) return;
  const expression = EXPRESSION_PRESETS.find(item => item.key === currentExpressionKey) || EXPRESSION_PRESETS[0];
  getElement('status-message').textContent = `${currentModel.name} ・ ${getPosePreset(currentPoseKey).label} ・ ${expression.label}`;
}

function setPoseStatus(key) {
  currentPoseKey = key;
  updateModelBadge();
}

function setExpressionStatus(key) {
  currentExpressionKey = key;
  updateModelBadge();
}

function applyPosePreset(key) {
  if (!poseRig) return;
  const preset = getPosePreset(key);
  if (rootBaseline) {
    currentModel.root.position.copy(rootBaseline.position);
    currentModel.root.rotation.y = rootBaseline.rotationY + THREE.MathUtils.degToRad(preset.modelRotationY || 0);
  }
  poseRig.applyPreset(key);
  springRig?.capturePose();
  currentPoseKey = preset.key;
  posePanel.setPose(currentPoseKey);
  posePanel.setBoneRotation(selectedBone);
  if (rootBaseline) {
    posePanel.setRootValues({ x: 0, y: 0, z: 0, rotationY: preset.modelRotationY || 0 });
  }
  setPoseStatus(currentPoseKey);
  viewer.render();
}

function resetRootTransform() {
  if (!currentModel || !rootBaseline) return;
  currentModel.root.position.copy(rootBaseline.position);
  currentModel.root.rotation.y = rootBaseline.rotationY;
  posePanel.setRootValues({ x: 0, y: 0, z: 0, rotationY: 0 });
}

function setModelTransform(axis, value) {
  if (!currentModel || !rootBaseline) return;
  const root = currentModel.root;
  if (axis === 'rotationY') {
    root.rotation.y = rootBaseline.rotationY + THREE.MathUtils.degToRad(value);
  } else {
    root.position[axis] = rootBaseline.position[axis] + value;
  }
  viewer.render();
}

function syncTransformControls() {
  if (!currentModel || !rootBaseline) return;
  const root = currentModel.root;
  posePanel.setRootValues({
    x: root.position.x - rootBaseline.position.x,
    y: root.position.y - rootBaseline.position.y,
    z: root.position.z - rootBaseline.position.z,
    rotationY: THREE.MathUtils.radToDeg(root.rotation.y - rootBaseline.rotationY)
  });
}

function setBoneRotation(record, degrees) {
  poseRig?.setManualRotation(record, degrees);
  springRig?.capturePose();
  viewer.render();
}

function resetBone(record) {
  poseRig?.resetBone(record);
  springRig?.capturePose();
  viewer.render();
}

function resetAllPose() {
  poseRig?.resetAll();
  springRig?.capturePose();
  currentPoseKey = 'orig';
  posePanel.setPose(currentPoseKey);
  posePanel.setAllBoneValues();
  resetRootTransform();
  setPoseStatus(currentPoseKey);
  viewer.render();
}

function mirrorBone(record) {
  const mirrored = poseRig?.mirror(record);
  if (!mirrored) return;
  springRig?.capturePose();
  viewer.render();
}

async function copyPoseValues() {
  if (!poseRig) return;
  const modelRotationY = rootBaseline
    ? THREE.MathUtils.radToDeg(currentModel.root.rotation.y - rootBaseline.rotationY)
    : 0;
  const data = poseRig.serialize(modelRotationY);
  data.modelPosition = rootBaseline
    ? {
        x: Number((currentModel.root.position.x - rootBaseline.position.x).toFixed(3)),
        y: Number((currentModel.root.position.y - rootBaseline.position.y).toFixed(3)),
        z: Number((currentModel.root.position.z - rootBaseline.position.z).toFixed(3))
      }
    : { x: 0, y: 0, z: 0 };
  data.posePreset = currentPoseKey;
  try {
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setStatus('ポーズ値をコピーしました');
  } catch (error) {
    console.error(error);
    setStatus(`ポーズ値をコピーできません: ${error.message || error}`);
  }
}

function applyFacePreset(key) {
  const result = applyExpressionPreset(key, currentModel?.blendShapes || []);
  currentExpressionKey = result.key;
  setExpressionStatus(currentExpressionKey);
  renderExpressionPresets();
  renderBlendShapes();
  viewer.render();
}

function renderExpressionPresets() {
  const container = getElement('expression-preset-grid');
  container.replaceChildren();
  const presets = resolveExpressionPresets(currentModel?.blendShapes || []);
  for (const preset of presets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'expression-preset-button';
    button.textContent = preset.label;
    button.disabled = !preset.available;
    button.classList.toggle('is-active', preset.key === currentExpressionKey);
    button.setAttribute('aria-pressed', String(preset.key === currentExpressionKey));
    button.title = preset.available ? preset.label : '対応モーフなし';
    button.addEventListener('click', () => applyFacePreset(preset.key));
    container.appendChild(button);
  }
}

function disposeCurrentModel() {
  if (!currentModel) return;
  viewer.setGizmo(null, false);
  springRig = null;
  viewer.scene.remove(currentModel.root);
  disposeModel(currentModel);
  currentModel = null;
  poseRig = null;
  rootBaseline = null;
  selectedBone = null;
  appearanceSettings.selectedIndex = -1;
  posePanel.setBones([]);
  posePanel.setSpringCounts({});
  posePanel.setGizmoEnabled(false);
  currentPoseKey = 'orig';
  setPoseStatus(currentPoseKey);
  currentExpressionKey = 'normal';
  setExpressionStatus(currentExpressionKey);
  renderExpressionPresets();
}

function renderBlendShapes() {
  const list = getElement('blend-shape-list');
  list.replaceChildren();
  if (!currentModel) return;
  currentModel.blendShapes.slice(0, 30).forEach(shape => {
    const control = createRangeControl({
      label: describeMorphName(shape.name),
      min: -100,
      max: 200,
      step: 1,
      stepAmount: 5,
      value: Math.round(shape.influences[shape.index] * 100),
      format: value => `${Math.round(value)}%`,
      className: 'blend-shape-control',
      onChange: value => {
        shape.influences[shape.index] = value / 100;
        viewer.render();
      }
    });
    list.appendChild(control.element);
  });
}

function renderMaterials() {
  const materialList = getElement('material-list');
  const materialSelect = getElement('material-select');
  const textureSelect = getElement('texture-select');
  const appearanceSelect = getElement('appearance-material-select');
  const textureControls = getElement('texture-controls');
  materialList.replaceChildren();
  materialSelect.replaceChildren();
  textureSelect.replaceChildren();
  appearanceSelect.replaceChildren();
  if (!currentModel) {
    materialList.textContent = 'モデルを読み込むとマテリアルが表示されます';
    textureControls.hidden = true;
    appearanceSelect.hidden = true;
    return;
  }
  currentModel.materials.forEach((materialRecord, index) => {
    const button = document.createElement('button');
    button.className = 'material-toggle';
    button.type = 'button';
    button.textContent = materialRecord.name;
    button.setAttribute('aria-pressed', String(materialRecord.material.visible));
    button.addEventListener('click', () => {
      const visible = !materialRecord.material.visible;
      materialRecord.material.visible = visible;
      materialRecord.originalMaterial.visible = visible;
      button.setAttribute('aria-pressed', String(visible));
    });
    materialList.appendChild(button);
    materialSelect.add(new Option(materialRecord.name, String(index)));
    appearanceSelect.add(new Option(materialRecord.name, String(index)));
  });
  currentModel.textureEntries.forEach((entry, index) => {
    textureSelect.add(new Option(entry.name, String(index)));
  });
  textureControls.hidden = !currentModel.materials.length || !currentModel.textureEntries.length;
  const maxIndex = currentModel.materials.length - 1;
  if (appearanceSettings.selectedIndex < 0 || appearanceSettings.selectedIndex > maxIndex) {
    appearanceSettings.selectedIndex = maxIndex >= 0 ? 0 : -1;
  }
  appearanceSelect.hidden = appearanceSettings.scope !== 'individual';
  appearanceSelect.value = appearanceSettings.selectedIndex >= 0 ? String(appearanceSettings.selectedIndex) : '';
}

function renderModelControls() {
  getElement('unload-model-button').disabled = !currentModel;
  renderMaterials();
  renderExpressionPresets();
  renderBlendShapes();
  getElement('appearance-mode-select').disabled = !currentModel;
  getElement('appearance-scope-select').disabled = !currentModel;
  getElement('appearance-material-select').disabled = !currentModel;
  applyAppearance();
}

function updatePhysicsSettings(settings) {
  if (!springRig) return;
  Object.assign(springRig.settings, settings);
  springRig.settings.categories = { ...settings.categories };
  if (!settings.enabled) springRig.reset();
}

function applyAppearance() {
  if (!currentModel) return;
  appearanceSettings.mode = getElement('appearance-mode-select').value;
  appearanceSettings.scope = getElement('appearance-scope-select').value;
  const rawSelected = getElement('appearance-material-select').value;
  appearanceSettings.selectedIndex = rawSelected === '' ? -1 : Number(rawSelected);
  applyMaterialAppearance(currentModel, appearanceSettings);
  const targetedMaterials = currentModel.materials.filter((material, index) =>
    matchesMaterialScope(material, appearanceSettings.scope, appearanceSettings.selectedIndex, index)
  );
  const normalMapAvailable = targetedMaterials.some(({ originalMaterial }) => Boolean(originalMaterial.normalMap));
  getElement('normal-strength-control').hidden = !normalMapAvailable;
  viewer.render();
}

async function loadModelResult(loadOperation) {
  if (loadingInProgress) return;
  loadingInProgress = true;
  const sequence = ++modelLoadSequence;
  let loadedModel = null;
  let modelRecord = null;
  let installed = false;
  try {
    setLoadProgress(5, 'モデルの読込を開始しています');
    loadedModel = await loadOperation(setStatus, setLoadProgress);
    setLoadProgress(92, 'マテリアル・ボーンを初期化中...');
    modelRecord = await createModelRecord(loadedModel, wireframeEnabled, setLoadProgress);
    if (sequence !== modelLoadSequence) {
      disposeModel(modelRecord);
      finishLoadProgress(false);
      return;
    }
    const previousModel = currentModel;
    viewer.setGizmo(null, false);
    springRig = null;
    currentModel = modelRecord;
    viewer.scene.add(currentModel.root);
    installed = true;
    if (previousModel) {
      viewer.scene.remove(previousModel.root);
      disposeModel(previousModel);
    }
    appearanceSettings.selectedIndex = -1;
    poseRig = createPoseRig(currentModel.root);
    springRig = createSpringRig(currentModel.root, poseRig.mappedBones.map(record => record.bone));
    posePanel.setSpringCounts(springRig.counts());
    console.debug('[Spring bones]', currentModel.name, springRig.counts());
    console.debug('[Morph targets]', currentModel.name, currentModel.blendShapes.map(shape => shape.name));
    console.debug(
      '[Expression preset mappings]',
      resolveExpressionPresets(currentModel.blendShapes).map(({ key, targets }) => ({
        key,
        morphs: targets.map(({ shape }) => shape.name)
      }))
    );
    rootBaseline = {
      position: currentModel.root.position.clone(),
      rotationY: currentModel.root.rotation.y
    };
    currentPoseKey = 'orig';
    currentExpressionKey = 'normal';
    applyExpressionPreset('normal', currentModel.blendShapes);
    posePanel.setBones(poseRig.mappedBones, true);
    posePanel.setGizmoEnabled(false);
    viewer.setShadowEnabled(shadowEnabled, currentModel);
    applyPosePreset('orig');
    setExpressionStatus(currentExpressionKey);
    setPoseStatus(currentPoseKey);
    renderModelControls();
    viewer.render();
    setLoadProgress(100, 'モデル読込完了');
    setStatus(`モデル読込完了: ${currentModel.name}`);
    updateModelBadge();
    finishLoadProgress(false);
  } catch (error) {
    if (!installed) {
      if (modelRecord) disposeModel(modelRecord);
      else if (loadedModel) disposeModel({ ...loadedModel, materials: [], additionalTextures: new Set() });
    }
    if (sequence === modelLoadSequence) {
      console.error(error);
      setStatus(`読込エラー: ${error.message || error}`);
    }
    finishLoadProgress(true);
  } finally {
    loadingInProgress = false;
  }
}

getElement('model-file-input').addEventListener('change', event => {
  const [file] = event.currentTarget.files;
  if (file) void loadModelResult((report, progress) => loadModelInput(file, report, progress));
  event.currentTarget.value = '';
});

getElement('model-folder-input').addEventListener('change', event => {
  const files = Array.from(event.currentTarget.files);
  if (files.length) void loadModelResult((report, progress) => loadModelFolder(files, report, progress));
  event.currentTarget.value = '';
});

getElement('unload-model-button').addEventListener('click', () => {
  modelLoadSequence++;
  disposeCurrentModel();
  renderModelControls();
  setStatus('モデルを解除しました');
});

getElement('apply-texture-button').addEventListener('click', async () => {
  if (!currentModel) return;
  const materialRecord = currentModel.materials[Number(getElement('material-select').value)];
  const textureEntry = currentModel.textureEntries[Number(getElement('texture-select').value)];
  if (!materialRecord || !textureEntry) return;
  const model = currentModel;
  try {
    await replaceMaterialTexture(model, materialRecord, textureEntry);
    if (currentModel === model) {
      applyAppearance();
      viewer.render();
    }
  } catch (error) {
    console.error(error);
    setStatus(`テクスチャ読込エラー: ${error.message || error}`);
  }
});

document.querySelectorAll('.tab-button').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.tab-button, .tab-panel').forEach(item => item.classList.remove('is-active'));
    button.classList.add('is-active');
    getElement(button.dataset.panel).classList.add('is-active');
  });
});

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => viewer.setView(button.dataset.view));
});

function setWireframe(enabled) {
  wireframeEnabled = enabled;
  setModelWireframe(currentModel, enabled);
  getElement('solid-mode-button').classList.toggle('is-active', !enabled);
  getElement('wireframe-mode-button').classList.toggle('is-active', enabled);
  viewer.render();
}

getElement('solid-mode-button').addEventListener('click', () => setWireframe(false));
getElement('wireframe-mode-button').addEventListener('click', () => setWireframe(true));

document.querySelectorAll('[data-background]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-background]').forEach(item => item.classList.remove('is-active'));
    button.classList.add('is-active');
    viewer.setBackground(button.dataset.background);
  });
});

const lightControls = getElement('light-controls');
lightControls.replaceChildren();
const lightingRangeControls = new Map();

function addLightingRange(key, options, onChange) {
  const control = createRangeControl({ ...options, onChange });
  lightingRangeControls.set(key, control);
  lightControls.append(control.element);
}

addLightingRange('key', { label: 'キーライト強さ', min: 0, max: 3, step: 0.1, value: 1.6, format: value => value.toFixed(1) }, value => viewer.setLightValue('key', value));
addLightingRange('angle', { label: 'キーライト角度', min: 0, max: 360, step: 5, stepAmount: 5, value: 45, format: value => `${Math.round(value)}°` }, value => viewer.setLightAngle(value));
addLightingRange('fill', { label: 'フィルライト強さ', min: 0, max: 2, step: 0.1, value: 0.6, format: value => value.toFixed(1) }, value => viewer.setLightValue('fill', value));
addLightingRange('rim', { label: 'リムライト強さ', min: 0, max: 2, step: 0.1, value: 0.5, format: value => value.toFixed(1) }, value => viewer.setLightValue('rim', value));
addLightingRange('environment', { label: '環境反射の強さ', min: 0, max: 2, step: 0.1, value: 0.7, format: value => value.toFixed(1) }, value => viewer.setEnvironmentIntensity(value));
addLightingRange('exposure', { label: '露出', min: 0.5, max: 2, step: 0.05, value: 1, format: value => value.toFixed(2) }, value => viewer.setToneExposure(value));

viewer.setEnvironmentEnabled(true);
viewer.setLightingPreset('studio');

getElement('lighting-preset-select').addEventListener('change', event => {
  const preset = viewer.setLightingPreset(event.currentTarget.value);
  if (!preset) return;
  for (const [key, value] of [
    ['key', preset.key],
    ['fill', preset.fill],
    ['rim', preset.rim],
    ['exposure', preset.exposure],
    ['environment', preset.environment],
    ['angle', preset.angle]
  ]) {
    lightingRangeControls.get(key).setValue(value);
  }
  for (const [id, color] of [
    ['key-light-color', preset.keyColor],
    ['fill-light-color', preset.fillColor],
    ['rim-light-color', preset.rimColor]
  ]) {
    getElement(id).value = color;
  }
});

getElement('ibl-enabled').addEventListener('change', event => viewer.setEnvironmentEnabled(event.currentTarget.checked));
getElement('shadow-enabled').addEventListener('change', event => {
  shadowEnabled = event.currentTarget.checked;
  viewer.setShadowEnabled(shadowEnabled, currentModel);
});

for (const [id, light] of [['key-light-color', 'key'], ['fill-light-color', 'fill'], ['rim-light-color', 'rim']]) {
  getElement(id).addEventListener('input', event => viewer.setLightColor(light, event.currentTarget.value));
}

const appearanceControls = getElement('appearance-controls');
for (const [key, config] of [
  ['roughness', { label: '粗さ（ツヤ）', min: 0, max: 1, step: 0.05, value: 0.55 }],
  ['clearcoat', { label: 'クリアコート強度', min: 0, max: 1, step: 0.05, value: 0.2 }],
  ['clearcoatRoughness', { label: 'クリアコート滑らかさ', min: 0, max: 1, step: 0.05, value: 0.35 }],
  ['brightness', { label: '明るさ補正', min: 0.5, max: 1.5, step: 0.05, value: 1 }],
  ['normalScale', { label: 'ノーマル強度', min: 0, max: 2, step: 0.1, value: 1 }]
]) {
  const row = createRangeControl({
    ...config,
    format: value => value.toFixed(2),
    className: key === 'normalScale' ? 'normal-strength-control' : '',
    onChange: value => {
      appearanceSettings.adjustments[key] = value;
      applyAppearance();
    }
  });
  if (key === 'normalScale') row.element.id = 'normal-strength-control';
  appearanceControls.appendChild(row.element);
}

getElement('appearance-tint').addEventListener('input', event => {
  appearanceSettings.adjustments.tint = event.currentTarget.value;
  applyAppearance();
});
getElement('appearance-mode-select').addEventListener('change', applyAppearance);
getElement('appearance-scope-select').addEventListener('change', () => {
  getElement('appearance-material-select').hidden = getElement('appearance-scope-select').value !== 'individual';
  applyAppearance();
});
getElement('appearance-material-select').addEventListener('change', applyAppearance);

getElement('hide-ui-button').addEventListener('click', () => document.body.classList.add('ui-hidden'));
getElement('show-ui-button').addEventListener('click', () => document.body.classList.remove('ui-hidden'));
getElement('save-screenshot-button').addEventListener('click', () => {
  try {
    const link = document.createElement('a');
    link.download = `3d-pose-studio-${Date.now()}.png`;
    link.href = viewer.captureScreenshot();
    link.click();
  } catch (error) {
    console.error(error);
    setStatus(`撮影エラー: ${error.message || error}`);
  }
});

window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  modelLoadSequence++;
  disposeCurrentModel();
  viewer.dispose();
});
