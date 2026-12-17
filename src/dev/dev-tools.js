import * as THREE from 'three';

const TEMP_MODEL_OPTIONS = [
  { label: 'MANUKA.unitypackage', path: './temp/MANUKA.unitypackage' }
];

export function initializeDevTools({ getModel, loadTempModel, setStatus }) {
  const panel = document.createElement('details');
  panel.className = 'dev-panel';
  panel.open = true;
  panel.innerHTML = `
    <summary>開発用モデル / デバッグ</summary>
    <div class="dev-model-row">
      <select aria-label="tempモデル"></select>
      <button class="small-button" type="button">読込</button>
    </div>
    <div class="debug-model-list">モデルを読み込むと情報が表示されます</div>
  `;
  document.getElementById('model-panel').appendChild(panel);

  const modelSelect = panel.querySelector('select');
  const loadButton = panel.querySelector('button');
  const debugList = panel.querySelector('.debug-model-list');
  for (const option of TEMP_MODEL_OPTIONS) modelSelect.add(new Option(option.label, option.path));

  loadButton.addEventListener('click', async () => {
    loadButton.disabled = true;
    try {
      const path = modelSelect.value;
      const response = await fetch(new URL(path, window.location.href));
      if (!response.ok) throw new Error(`${path} を取得できませんでした (${response.status})`);
      const file = new File([await response.blob()], path.split('/').pop());
      await loadTempModel(file);
    } catch (error) {
      console.error(error);
      setStatus(`開発用モデル読込エラー: ${error.message || error}`);
    } finally {
      loadButton.disabled = false;
    }
  });

  function updateDebugInfo() {
    debugList.replaceChildren();
    const model = getModel();
    if (!model) {
      debugList.textContent = 'モデルを読み込むと情報が表示されます';
      return;
    }

    const bounds = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3());
    const block = document.createElement('div');
    block.className = 'debug-model';
    const title = document.createElement('strong');
    title.textContent = model.name;
    const dimensions = document.createElement('div');
    dimensions.textContent = `バウンディングボックス (X × Y × Z): ${bounds.x.toFixed(3)} × ${bounds.y.toFixed(3)} × ${bounds.z.toFixed(3)}`;
    const materialHeading = document.createElement('div');
    materialHeading.textContent = `マテリアル名 (${model.materials.length})`;
    const materialNames = document.createElement('pre');
    materialNames.textContent = model.materials.map(item => item.material.name || '(無名)').join('\n') || 'なし';

    const boneNames = [];
    model.root.traverse(object => {
      if (object.isBone) boneNames.push(object.name || '(無名)');
    });
    const boneHeading = document.createElement('div');
    boneHeading.textContent = `ボーン名 (${boneNames.length})`;
    const bones = document.createElement('pre');
    bones.textContent = boneNames.join('\n') || 'なし';
    block.append(title, dimensions, materialHeading, materialNames, boneHeading, bones);
    debugList.appendChild(block);
  }

  window.addEventListener('viewer:modelchange', updateDebugInfo);
  updateDebugInfo();
}
