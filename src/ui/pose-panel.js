import { POSE_PRESETS } from '../pose/pose-presets.js?v=1.5.1';
import { createRangeControl } from './range-control.js?v=1.5.1';

function createButton(text, className = 'small-button', ariaLabel = text) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = text;
  element.setAttribute('aria-label', ariaLabel);
  return element;
}

const formatMeters = value => `${value.toFixed(2)}m`;
const formatDegrees = value => `${value > 0 ? '+' : ''}${Math.round(value)}°`;

export function createPosePanel(container, callbacks) {
  container.replaceChildren();

  const presetRow = document.createElement('div');
  presetRow.className = 'pose-picker-row';
  const presetLabel = document.createElement('label');
  presetLabel.textContent = 'ポーズ:';
  const presetSelect = document.createElement('select');
  presetSelect.className = 'pose-select';
  presetSelect.id = 'pose-preset-select';
  presetSelect.setAttribute('aria-label', 'ポーズ');
  presetLabel.htmlFor = presetSelect.id;
  for (const preset of POSE_PRESETS) {
    presetSelect.add(new Option(preset.label, preset.key));
  }
  const resetPoseButton = createButton('リセット', 'small-button pose-reset-button');
  resetPoseButton.addEventListener('click', () => callbacks.onResetAll());
  presetSelect.addEventListener('change', () => callbacks.onPreset(presetSelect.value));
  presetRow.append(presetLabel, presetSelect, resetPoseButton);

  const transformDetails = document.createElement('details');
  transformDetails.className = 'pose-section';
  const transformSummary = document.createElement('summary');
  transformSummary.textContent = 'モデル移動・回転';
  transformDetails.appendChild(transformSummary);
  const transformGrid = document.createElement('div');
  transformGrid.className = 'model-transform-grid';
  const transformRows = new Map();
  const transformAxes = [
    { key: 'x', label: '位置 X', min: -1, max: 1, step: 0.01, format: formatMeters },
    { key: 'y', label: '位置 Y', min: -1, max: 1, step: 0.01, format: formatMeters },
    { key: 'z', label: '位置 Z', min: -1, max: 1, step: 0.01, format: formatMeters },
    { key: 'rotationY', label: '回転 Y', min: -180, max: 180, step: 1, stepAmount: 5, format: formatDegrees }
  ];
  for (const axis of transformAxes) {
    const row = createRangeControl({
      ...axis,
      value: 0,
      stepAmount: axis.stepAmount || 0.05,
      onChange: value => callbacks.onTransform(axis.key, value)
    });
    transformRows.set(axis.key, row);
    transformGrid.appendChild(row.element);
  }
  transformDetails.appendChild(transformGrid);

  const boneDetails = document.createElement('details');
  boneDetails.className = 'pose-section';
  const boneSummary = document.createElement('summary');
  boneSummary.textContent = 'ボーン手動操作';
  boneDetails.appendChild(boneSummary);

  const physicsDetails = document.createElement('details');
  physicsDetails.className = 'pose-section';
  const physicsSummary = document.createElement('summary');
  physicsSummary.textContent = '物理演算（揺れモノ）';
  physicsDetails.appendChild(physicsSummary);

  const physicsSettings = {
    enabled: true,
    categories: { hair: true, skirt: true, chest: true, other: true },
    softness: 0.45,
    damping: 0.65,
    gravity: 0.35,
    windStrength: 0,
    windDirection: 45,
    colliders: true
  };
  const physicsControls = [];
  const physicsRangeControls = [];

  function notifyPhysics() {
    callbacks.onPhysicsChange({
      ...physicsSettings,
      categories: { ...physicsSettings.categories }
    });
  }

  function addPhysicsToggle(label, key, category) {
    const row = document.createElement('label');
    row.className = 'toggle-row';
    const text = document.createElement('span');
    text.textContent = label;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = category ? physicsSettings.categories[category] : physicsSettings[key];
    input.addEventListener('change', () => {
      if (category) physicsSettings.categories[category] = input.checked;
      else physicsSettings[key] = input.checked;
      notifyPhysics();
    });
    row.append(text, input);
    physicsControls.push(input);
    physicsDetails.appendChild(row);
  }

  addPhysicsToggle('物理演算', 'enabled');
  for (const [category, label] of [
    ['hair', '髪'],
    ['skirt', 'スカート・裾'],
    ['chest', '胸'],
    ['other', 'その他']
  ]) {
    addPhysicsToggle(label, '', category);
  }

  const physicsRanges = [
    { key: 'softness', label: '揺れやすさ / 柔らかさ', min: 0, max: 1, step: 0.05, stepAmount: 0.05, value: 0.45 },
    { key: 'damping', label: '減衰（収まり）', min: 0, max: 1, step: 0.05, stepAmount: 0.05, value: 0.65 },
    { key: 'gravity', label: '重力', min: 0, max: 2, step: 0.05, stepAmount: 0.1, value: 0.35 },
    { key: 'windStrength', label: '風の強さ', min: 0, max: 2, step: 0.1, stepAmount: 0.1, value: 0 },
    { key: 'windDirection', label: '風向き', min: 0, max: 360, step: 5, stepAmount: 5, value: 45, format: value => `${Math.round(value)}°` }
  ];
  for (const setting of physicsRanges) {
    const { key, ...options } = setting;
    const row = createRangeControl({
      ...options,
      onChange: value => {
        physicsSettings[key] = value;
        notifyPhysics();
      }
    });
    physicsRangeControls.push(row);
    physicsDetails.appendChild(row.element);
  }
  addPhysicsToggle('簡易コライダー', 'colliders');

  const springCount = document.createElement('div');
  springCount.className = 'spring-count';
  springCount.textContent = '揺れボーン未検出';
  physicsDetails.appendChild(springCount);

  const springResetButton = createButton('揺れリセット', 'small-button');
  springResetButton.addEventListener('click', () => callbacks.onPhysicsReset());
  physicsDetails.appendChild(springResetButton);

  const boneSelect = document.createElement('select');
  boneSelect.className = 'bone-select';
  boneSelect.setAttribute('aria-label', '部位選択');
  const boneRows = [];
  const boneAxisRows = new Map();
  for (const [axisIndex, axisName] of ['X', 'Y', 'Z'].entries()) {
    const row = createRangeControl({
      label: `${axisName}回転`,
      min: -180,
      max: 180,
      step: 1,
      stepAmount: 5,
      value: 0,
      format: formatDegrees,
      className: 'bone-axis-row',
      onChange: value => {
        const selected = boneRows[Number(boneSelect.value)];
        if (!selected) return;
        const rotation = selected.manualRotation.slice();
        rotation[axisIndex] = value;
        callbacks.onBoneRotation(selected, rotation);
      }
    });
    boneAxisRows.set(axisIndex, row);
  }
  boneSelect.addEventListener('change', () => {
    const selected = boneRows[Number(boneSelect.value)];
    callbacks.onBoneSelect(selected || null);
    setBoneRotation(selected);
  });

  const boneAxes = document.createElement('div');
  boneAxes.className = 'bone-axis-grid';
  for (const row of boneAxisRows.values()) boneAxes.appendChild(row.element);

  const actionRow = document.createElement('div');
  actionRow.className = 'pose-action-row';

  const resetBoneButton = createButton('部位リセット', 'pose-action-button');
  resetBoneButton.addEventListener('click', () => {
    const selected = boneRows[Number(boneSelect.value)];
    if (!selected) return;
    callbacks.onResetBone(selected);
    setBoneRotation(selected);
  });

  const resetAllButton = createButton('全リセット', 'pose-action-button');
  resetAllButton.addEventListener('click', () => {
    callbacks.onResetAll();
    setPose('orig');
    setRootValues({ x: 0, y: 0, z: 0, rotationY: 0 });
    for (const bone of boneRows) {
      bone.manualRotation = [0, 0, 0];
    }
    setBoneRotation(boneRows[Number(boneSelect.value)]);
  });

  const mirrorButton = createButton('左右対称', 'pose-action-button', '左右対称 (ミラー)');
  mirrorButton.addEventListener('click', () => {
    const selected = boneRows[Number(boneSelect.value)];
    if (selected) callbacks.onMirror(selected);
  });

  const gizmoButton = createButton('ギズモ (OFF)', 'pose-action-button');
  gizmoButton.setAttribute('aria-pressed', 'false');
  const gizmoModes = document.createElement('div');
  gizmoModes.className = 'gizmo-mode-row';
  gizmoModes.hidden = true;
  const moveModeButton = createButton('移動', 'small-button is-active');
  const rotateModeButton = createButton('回転', 'small-button');
  moveModeButton.addEventListener('click', () => {
    callbacks.onGizmoMode('translate');
    moveModeButton.classList.add('is-active');
    rotateModeButton.classList.remove('is-active');
  });
  rotateModeButton.addEventListener('click', () => {
    callbacks.onGizmoMode('rotate');
    rotateModeButton.classList.add('is-active');
    moveModeButton.classList.remove('is-active');
  });
  gizmoModes.append(moveModeButton, rotateModeButton);

  let gizmoEnabled = false;
  gizmoButton.addEventListener('click', () => {
    gizmoEnabled = !gizmoEnabled;
    gizmoButton.textContent = `ギズモ (${gizmoEnabled ? 'ON' : 'OFF'})`;
    gizmoButton.classList.toggle('is-active', gizmoEnabled);
    gizmoButton.setAttribute('aria-pressed', String(gizmoEnabled));
    gizmoModes.hidden = !gizmoEnabled;
    callbacks.onGizmoToggle(gizmoEnabled);
  });

  actionRow.append(resetBoneButton, resetAllButton, mirrorButton, gizmoButton);
  const copyButton = createButton('ポーズ値コピー', 'pose-action-button pose-copy-button');
  copyButton.addEventListener('click', () => callbacks.onCopyPose());
  boneDetails.append(boneSelect, boneAxes, actionRow, copyButton, gizmoModes);
  container.append(presetRow, transformDetails, boneDetails, physicsDetails);

  function setPose(key) {
    presetSelect.value = key;
  }

  function setRootValues(values) {
    for (const [key, row] of transformRows) row.setValue(values[key] ?? 0);
  }

  function setBoneRotation(bone) {
    for (const [axis, row] of boneAxisRows) row.setValue(bone?.manualRotation[axis] || 0);
  }

  function setSpringCounts(counts = {}) {
    const labels = [['hair', '髪'], ['skirt', '裾'], ['chest', '胸'], ['other', 'その他']];
    const total = labels.reduce((sum, [key]) => sum + (counts[key] || 0), 0);
    springCount.textContent = total
      ? labels.filter(([key]) => counts[key]).map(([key, label]) => `${label} ${counts[key]}`).join(' / ')
      : '揺れボーン未検出';
  }

  function setBones(bones, hasModel = bones.length > 0) {
    boneRows.splice(0, boneRows.length, ...bones);
    presetSelect.disabled = !hasModel;
    resetPoseButton.disabled = !hasModel;
    for (const control of physicsControls) control.disabled = !hasModel;
    for (const control of physicsRangeControls) control.setDisabled(!hasModel);
    springResetButton.disabled = !hasModel;
    for (const row of transformRows.values()) row.setDisabled(!hasModel);
    for (const row of boneAxisRows.values()) row.setDisabled(bones.length === 0);
    boneSelect.replaceChildren();
    bones.forEach((record, index) => {
      const option = new Option(`${record.mapping.label} (${record.name})`, String(index));
      boneSelect.add(option);
    });
    boneSelect.disabled = bones.length === 0;
    resetBoneButton.disabled = bones.length === 0;
    resetAllButton.disabled = bones.length === 0;
    mirrorButton.disabled = bones.length === 0;
    gizmoButton.disabled = !hasModel;
    copyButton.disabled = !hasModel;
    if (bones.length) {
      boneSelect.value = '0';
      callbacks.onBoneSelect(bones[0]);
      setBoneRotation(bones[0]);
    } else {
      callbacks.onBoneSelect(null);
      setBoneRotation(null);
    }
  }

  function setAllBoneValues() {
    for (const bone of boneRows) bone.manualRotation = [0, 0, 0];
    setBoneRotation(boneRows[Number(boneSelect.value)]);
  }

  function setGizmoEnabled(enabled) {
    gizmoEnabled = enabled;
    gizmoButton.textContent = `ギズモ (${enabled ? 'ON' : 'OFF'})`;
    gizmoButton.classList.toggle('is-active', enabled);
    gizmoButton.setAttribute('aria-pressed', String(enabled));
    gizmoModes.hidden = !enabled;
  }

  return {
    setPose,
    setRootValues,
    setBones,
    setBoneRotation,
    setAllBoneValues,
    setGizmoEnabled,
    setSpringCounts
  };
}
