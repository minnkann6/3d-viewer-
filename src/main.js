import * as THREE from 'three';
import { createViewer } from './core/viewer.js?v=1.1.0';
import { loadModelInput, loadModelFolder } from './loaders/model-loader.js?v=1.1.0';
import {
  createModelRecord,
  disposeModel,
  replaceMaterialTexture,
  setModelWireframe
} from './model/model-manager.js?v=1.1.0';
import { getPosePreset } from './pose/pose-presets.js?v=1.1.0';
import { createPoseRig } from './pose/pose-rig.js?v=1.1.0';
import { createPosePanel } from './ui/pose-panel.js?v=1.1.0';

const getElement = id => document.getElementById(id);
const viewer = createViewer(getElement('viewer'));
let currentModel = null;
let wireframeEnabled = false;
let modelLoadSequence = 0;
let poseRig = null;
let currentPoseKey = 'orig';
let rootBaseline = null;
let selectedBone = null;

const posePanel = createPosePanel(getElement('pose-panel'), {
  onPreset: applyPosePreset,
  onTransform: setModelTransform,
  onBoneSelect: bone => { selectedBone = bone; },
  onBoneRotation: setBoneRotation,
  onResetBone: resetBone,
  onResetAll: resetAllPose,
  onMirror: mirrorBone,
  onGizmoToggle: enabled => viewer.setGizmo(currentModel?.root, enabled && Boolean(currentModel)),
  onGizmoMode: mode => viewer.setGizmoMode(mode)
});
posePanel.setBones([]);
posePanel.setPose('orig');
posePanel.setGizmoEnabled(false);
viewer.transformControls.addEventListener('objectChange', syncTransformControls);

function setStatus(message) {
  getElement('status-message').textContent = message;
}

function setPoseStatus(key) {
  const badge = getElement('pose-status');
  badge.textContent = `ポーズ: ${getPosePreset(key).detail}`;
  badge.hidden = !currentModel;
}

function applyPosePreset(key) {
  if (!poseRig) return;
  const preset = poseRig.applyPreset(key);
  currentPoseKey = preset.key;
  posePanel.setPose(currentPoseKey);
  posePanel.setBoneRotation(selectedBone);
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
}

function renderBlendShapes() {
  const panel = getElement('blend-shapes-panel');
  const list = getElement('blend-shape-list');
  list.replaceChildren();
  panel.hidden = !currentModel?.blendShapes.length;
  if (!currentModel) return;

  currentModel.blendShapes.slice(0, 30).forEach(shape => {
    const control = document.createElement('div');
    control.className = 'slider-control';

    const label = document.createElement('button');
    label.className = 'blend-shape-label';
    label.type = 'button';
    label.textContent = shape.name;
    label.setAttribute('aria-label', `${shape.name} を0%に戻す`);
    const value = document.createElement('span');
    value.className = 'blend-shape-value';
    value.textContent = `${Math.round(shape.influences[shape.index] * 100)}%`;

    const slider = document.createElement('input');
    slider.className = 'blend-shape-slider range-control';
    slider.type = 'range';
    slider.min = '-100';
    slider.max = '200';
    slider.step = '1';
    slider.value = String(Math.round(shape.influences[shape.index] * 100));
    slider.setAttribute('aria-label', `${shape.name} BlendShape`);
    slider.addEventListener('input', () => {
      shape.influences[shape.index] = Number(slider.value) / 100;
      value.textContent = `${slider.value}%`;
    });

    const resetButton = document.createElement('button');
    resetButton.className = 'blend-shape-reset';
    resetButton.type = 'button';
    resetButton.textContent = '0';
    resetButton.setAttribute('aria-label', `${shape.name} を0%に戻す`);
    const reset = () => {
      shape.influences[shape.index] = 0;
      slider.value = '0';
      value.textContent = '0%';
      viewer.render();
    };
    label.addEventListener('click', reset);
    resetButton.addEventListener('click', reset);

    control.append(label, slider, resetButton, value);
    list.appendChild(control);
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
    rootBaseline = {
      position: currentModel.root.position.clone(),
      rotationY: currentModel.root.rotation.y
    };
    currentPoseKey = 'orig';
    posePanel.setBones(poseRig.mappedBones, true);
    posePanel.setGizmoEnabled(false);
    applyPosePreset('orig');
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

function updateLightIntensity(intensity) {
  getElement('light-intensity-input').value = String(intensity);
  viewer.setLightIntensity(intensity);
  getElement('light-intensity-value').textContent = intensity.toFixed(1);
}

getElement('light-intensity-input').addEventListener('input', event => updateLightIntensity(Number(event.currentTarget.value)));
getElement('light-intensity-label').addEventListener('click', () => updateLightIntensity(0));

function updateLightAngle(degrees) {
  getElement('light-angle-input').value = String(degrees);
  viewer.setLightAngle(degrees);
  getElement('light-angle-value').textContent = `${degrees}°`;
}

getElement('light-angle-input').addEventListener('input', event => updateLightAngle(Number(event.currentTarget.value)));
getElement('light-angle-label').addEventListener('click', () => updateLightAngle(0));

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
