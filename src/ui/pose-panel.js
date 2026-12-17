import { POSE_PRESETS } from '../pose/pose-presets.js?v=1.1.0';

function createButton(text, className = 'small-button', ariaLabel = text) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = text;
  element.setAttribute('aria-label', ariaLabel);
  return element;
}

function createRangeRow({ label, min, max, step, value, format, onChange, className = '' }) {
  const row = document.createElement('div');
  row.className = `pose-range-row ${className}`.trim();
  const labelButton = createButton(label, 'pose-range-label');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'range-control';
  slider.min = String(min);
  slider.max = String(max);
  slider.step = String(step);
  slider.value = String(value);
  slider.setAttribute('aria-label', label);
  const output = document.createElement('output');
  output.className = 'pose-range-value';

  const update = nextValue => {
    slider.value = String(nextValue);
    output.textContent = format(Number(nextValue));
    onChange(Number(nextValue));
  };
  output.textContent = format(value);
  slider.addEventListener('input', () => {
    output.textContent = format(Number(slider.value));
    onChange(Number(slider.value));
  });
  labelButton.addEventListener('click', () => update(0));
  row.append(labelButton, slider, output);
  return { element: row, setValue(nextValue) {
    slider.value = String(nextValue);
    output.textContent = format(Number(nextValue));
  } };
}

const formatMeters = value => `${value.toFixed(2)}m`;
const formatDegrees = value => `${value > 0 ? '+' : ''}${Math.round(value)}°`;

export function createPosePanel(container, callbacks) {
  container.replaceChildren();
  const presetHeading = document.createElement('div');
  presetHeading.className = 'pose-section-title';
  presetHeading.textContent = 'ポーズプリセット (10)';
  const presetGrid = document.createElement('div');
  presetGrid.className = 'pose-preset-grid';
  const presetButtons = new Map();
  for (const preset of POSE_PRESETS) {
    const button = createButton(preset.label, 'pose-preset-button');
    button.dataset.pose = preset.key;
    button.addEventListener('click', () => {
      setPose(preset.key);
      callbacks.onPreset(preset.key);
    });
    presetGrid.appendChild(button);
    presetButtons.set(preset.key, button);
  }

  const transformTitle = document.createElement('div');
  transformTitle.className = 'pose-section-title';
  transformTitle.textContent = 'モデル移動・回転';
  const transformGrid = document.createElement('div');
  transformGrid.className = 'model-transform-grid';
  const transformRows = new Map();
  const transformAxes = [
    { key: 'x', label: '位置 X', min: -1, max: 1, step: 0.01, format: formatMeters },
    { key: 'y', label: '位置 Y', min: -0.5, max: 1, step: 0.01, format: formatMeters },
    { key: 'z', label: '位置 Z', min: -1, max: 1, step: 0.01, format: formatMeters },
    { key: 'rotationY', label: '回転 Y', min: -180, max: 180, step: 1, format: formatDegrees }
  ];
  for (const axis of transformAxes) {
    const row = createRangeRow({
      ...axis,
      value: 0,
      onChange: value => callbacks.onTransform(axis.key, value)
    });
    transformRows.set(axis.key, row);
    transformGrid.appendChild(row.element);
  }

  const boneTitle = document.createElement('div');
  boneTitle.className = 'pose-section-title';
  boneTitle.textContent = 'ボーン手動操作';
  const boneSelect = document.createElement('select');
  boneSelect.className = 'bone-select';
  boneSelect.setAttribute('aria-label', '部位選択');
  const boneRows = [];
  const boneAxisRows = new Map();
  for (const [axisIndex, axisName] of ['X', 'Y', 'Z'].entries()) {
    const row = createRangeRow({
      label: `${axisName}回転`,
      min: -180,
      max: 180,
      step: 1,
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

  container.append(
    presetHeading, presetGrid,
    transformTitle, transformGrid,
    boneTitle, boneSelect, boneAxes, actionRow, gizmoModes
  );

  function setPose(key) {
    for (const [presetKey, button] of presetButtons) {
      button.classList.toggle('is-active', presetKey === key);
      button.setAttribute('aria-pressed', String(presetKey === key));
    }
  }

  function setRootValues(values) {
    for (const [key, row] of transformRows) row.setValue(values[key] ?? 0);
  }

  function setBoneRotation(bone) {
    for (const [axis, row] of boneAxisRows) row.setValue(bone?.manualRotation[axis] || 0);
  }

  function setBones(bones, hasModel = bones.length > 0) {
    boneRows.splice(0, boneRows.length, ...bones);
    for (const button of presetButtons.values()) button.disabled = bones.length === 0;
    for (const row of transformRows.values()) {
      row.element.querySelector('input').disabled = !hasModel;
      row.element.querySelector('button').disabled = !hasModel;
    }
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
    setGizmoEnabled
  };
}
