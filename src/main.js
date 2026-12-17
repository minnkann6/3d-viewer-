import * as THREE from 'three';
import { createViewer } from './core/viewer.js?v=1.2.0';
import { loadModelInput, loadModelFolder } from './loaders/model-loader.js?v=1.2.0';
import {
  createModelRecord,
  disposeModel,
  replaceMaterialTexture,
  setModelWireframe
} from './model/model-manager.js?v=1.2.0';
import {
  applyExpressionPreset,
  describeMorphName,
  EXPRESSION_PRESETS,
  resolveExpressionPresets
} from './model/expression-presets.js?v=1.2.0';
import { getPosePreset } from './pose/pose-presets.js?v=1.2.0';
import { createPoseRig } from './pose/pose-rig.js?v=1.2.0';
import { createPosePanel } from './ui/pose-panel.js?v=1.2.0';
import { createRangeControl } from './ui/range-control.js?v=1.2.0';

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

const posePanel = createPosePanel(getElement('pose-panel'), {
  onPreset: applyPosePreset,
  onTransform: setModelTransform,
  onBoneSelect: bone => { selectedBone = bone; },
  onBoneRotation: setBoneRotation,
  onResetBone: resetBone,
  onResetAll: resetAllPose,
  onMirror: mirrorBone,
  onCopyPose: copyPoseValues,
  onGizmoToggle: enabled => viewer.setGizmo(currentModel?.root, enabled && Boolean(currentModel)),
  onGizmoMode: mode => viewer.setGizmoMode(mode)
});
posePanel.setBones([]);
posePanel.setPose('orig');
posePanel.setGizmoEnabled(false);
viewer.transformControls.addEventListener('objectChange', syncTransformControls);
renderExpressionPresets();

function setStatus(message) {
  getElement('status-message').textContent = message;
}

function setPoseStatus(key) {
  const badge = getElement('pose-status');
  badge.textContent = `ポーズ: ${getPosePreset(key).detail}`;
  badge.hidden = !currentModel;
}

function setExpressionStatus(key) {
  const badge = getElement('expression-status');
  const preset = EXPRESSION_PRESETS.find(item => item.key === key) || EXPRESSION_PRESETS[0];
  badge.textContent = `表情: ${preset.label}`;
  badge.hidden = !currentModel;
}

function applyPosePreset(key) {
  if (!poseRig) return;
  const preset = poseRig.applyPreset(key);
  currentPoseKey = preset.key;
  posePanel.setPose(currentPoseKey);
  posePanel.setBoneRotation(selectedBone);
  if (rootBaseline) {
    currentModel.root.position.copy(rootBaseline.position);
    currentModel.root.rotation.y = rootBaseline.rotationY
      + THREE.MathUtils.degToRad(preset.modelRotationY || 0);
    posePanel.setRootValues({
      x: 0,
      y: 0,
      z: 0,
      rotationY: preset.modelRotationY || 0
    });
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
  viewer.render();
}

function resetBone(record) {
  poseRig?.resetBone(record);
  viewer.render();
}

function resetAllPose() {
  poseRig?.resetAll();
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
  viewer.render();
}

async function copyPoseValues() {
  if (!poseRig) return;
  const modelRotationY = rootBaseline
    ? THREE.MathUtils.radToDeg(currentModel.root.rotation.y - rootBaseline.rotationY)
    : 0;
  const data = poseRig.serialize(modelRotationY);
  data.modelPosition = rootBaseline ? {
    x: Number((currentModel.root.position.x - rootBaseline.position.x).toFixed(3)),
    y: Number((currentModel.root.position.y - rootBaseline.position.y).toFixed(3)),
    z: Number((currentModel.root.position.z - rootBaseline.position.z).toFixed(3))
  } : { x: 0, y: 0, z: 0 };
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
  viewer.scene.remove(currentModel.root);
  disposeModel(currentModel);
  currentModel = null;
  poseRig = null;
  rootBaseline = null;
  selectedBone = null;
  posePanel.setBones([]);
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
  const textureControls = getElement('texture-controls');
  materialList.replaceChildren();
  materialSelect.replaceChildren();
  textureSelect.replaceChildren();

  if (!currentModel) {
    materialList.textContent = 'モデルを読み込むとマテリアルが表示されます';
    textureControls.hidden = true;
    return;
  }

  currentModel.materials.forEach((materialRecord, index) => {
    const button = document.createElement('button');
    button.className = 'material-toggle';
    button.type = 'button';
    button.textContent = materialRecord.name;
    button.setAttribute('aria-pressed', String(materialRecord.material.visible));
    button.addEventListener('click', () => {
      materialRecord.material.visible = !materialRecord.material.visible;
      button.setAttribute('aria-pressed', String(materialRecord.material.visible));
    });
    materialList.appendChild(button);
    materialSelect.add(new Option(materialRecord.name, String(index)));
  });

  currentModel.textureEntries.forEach((entry, index) => {
    textureSelect.add(new Option(entry.name, String(index)));
  });
  textureControls.hidden = !currentModel.materials.length || !currentModel.textureEntries.length;
}

function renderModelControls() {
  getElement('unload-model-button').disabled = !currentModel;
  renderMaterials();
  renderExpressionPresets();
  renderBlendShapes();
}

async function loadModelResult(loadOperation) {
  const sequence = ++modelLoadSequence;
  let loadedModel = null;
  let modelRecord = null;
  let installed = false;
  try {
    loadedModel = await loadOperation(setStatus);
    modelRecord = await createModelRecord(loadedModel, wireframeEnabled);
    if (sequence !== modelLoadSequence) {
      disposeModel(modelRecord);
      return;
    }

    const previousModel = currentModel;
    viewer.setGizmo(null, false);
    currentModel = modelRecord;
    viewer.scene.add(currentModel.root);
    installed = true;
    if (previousModel) {
      viewer.scene.remove(previousModel.root);
      disposeModel(previousModel);
    }
    poseRig = createPoseRig(currentModel.root);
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
    applyPosePreset('orig');
    setExpressionStatus(currentExpressionKey);
    setPoseStatus(currentPoseKey);
    renderModelControls();
    viewer.render();
    setStatus(`モデル読込完了: ${currentModel.name}`);
  } catch (error) {
    if (!installed) {
      if (modelRecord) disposeModel(modelRecord);
      else if (loadedModel) disposeModel({ ...loadedModel, additionalTextures: new Set() });
    }
    if (sequence === modelLoadSequence) {
      console.error(error);
      setStatus(`読込エラー: ${error.message || error}`);
    }
  }
}

getElement('model-file-input').addEventListener('change', event => {
  const [file] = event.currentTarget.files;
  if (file) void loadModelResult(report => loadModelInput(file, report));
  event.currentTarget.value = '';
});

getElement('model-folder-input').addEventListener('change', event => {
  const files = Array.from(event.currentTarget.files);
  if (files.length) void loadModelResult(report => loadModelFolder(files, report));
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
    if (currentModel === model) viewer.render();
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
lightControls.append(
  createRangeControl({
    label: 'ライト明るさ',
    min: 0,
    max: 3,
    step: 0.1,
    stepAmount: 0.1,
    value: 1.6,
    format: value => value.toFixed(1),
    onChange: value => viewer.setLightIntensity(value)
  }).element,
  createRangeControl({
    label: 'ライト角度',
    min: 0,
    max: 360,
    step: 5,
    stepAmount: 5,
    value: 45,
    format: value => `${Math.round(value)}°`,
    onChange: value => viewer.setLightAngle(value)
  }).element
);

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
