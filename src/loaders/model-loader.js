import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';

const MODEL_EXTENSION = /\.(fbx|glb|gltf)$/i;
const TEXTURE_EXTENSION = /\.(png|jpe?g|webp|bmp)$/i;

function normalizePath(path) {
  let decodedPath = path;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    // Keep the original path when a URL contains malformed escape sequences.
  }
  return decodedPath.split(/[?#]/, 1)[0].replaceAll('\\', '/').replace(/^\.?\//, '').toLowerCase();
}

function basename(path) {
  return normalizePath(path).split('/').pop();
}

export class AssetBundle {
  constructor(entries) {
    this.entries = entries;
    this.objectUrls = new Map();
    this.pendingUrls = new Map();
  }

  async getUrl(entry) {
    if (this.objectUrls.has(entry)) return this.objectUrls.get(entry);
    if (this.pendingUrls.has(entry)) return this.pendingUrls.get(entry);
    const pendingUrl = entry.getBlob().then(blob => {
      const objectUrl = URL.createObjectURL(blob);
      this.objectUrls.set(entry, objectUrl);
      this.pendingUrls.delete(entry);
      return objectUrl;
    }).catch(error => {
      this.pendingUrls.delete(entry);
      throw error;
    });
    this.pendingUrls.set(entry, pendingUrl);
    return pendingUrl;
  }

  findTexture(requestedUrl) {
    const requestPath = normalizePath(requestedUrl);
    if (!requestPath) return null;

    const suffixMatches = this.entries.filter(entry => {
      const entryPath = normalizePath(entry.name);
      return requestPath === entryPath || requestPath.endsWith(`/${entryPath}`) || entryPath.endsWith(`/${requestPath}`);
    });
    if (suffixMatches.length === 1) return suffixMatches[0];

    const fileName = basename(requestPath);
    const nameMatches = this.entries.filter(entry => basename(entry.name) === fileName);
    return nameMatches.length === 1 ? nameMatches[0] : null;
  }

  get textures() {
    return this.entries.filter(entry => TEXTURE_EXTENSION.test(entry.name));
  }

  dispose() {
    for (const url of this.objectUrls.values()) URL.revokeObjectURL(url);
    this.objectUrls.clear();
    this.pendingUrls.clear();
  }
}

function makeFileEntry(file, name = file.webkitRelativePath || file.name) {
  return {
    name,
    size: file.size,
    getBlob: async () => file
  };
}

async function readUnityPackage(file) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('UnityPackageの解凍にはgzip対応ブラウザーが必要です');
  }

  const bytes = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(bytes);
  const decoder = new TextDecoder();
  const paths = new Map();
  const assets = new Map();
  const readString = (start, length) => decoder.decode(new Uint8Array(bytes, start, length)).replace(/\0.*$/s, '');

  for (let offset = 0; offset + 512 <= view.byteLength;) {
    const name = readString(offset, 100);
    if (!name) break;
    const prefix = readString(offset + 345, 155);
    const archivePath = prefix ? `${prefix}/${name}` : name;
    const size = Number.parseInt(readString(offset + 124, 12).trim() || '0', 8);
    if (!Number.isFinite(size) || size < 0) {
      throw new Error(`UnityPackage内のサイズが不正です: ${archivePath}`);
    }
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (dataEnd > view.byteLength) throw new Error(`UnityPackageが途中で切れています: ${archivePath}`);

    const match = archivePath.match(/^([^/]+)\/(pathname|asset)$/);
    if (match) {
      if (match[2] === 'pathname') paths.set(match[1], readString(dataStart, size).trim());
      else assets.set(match[1], bytes.slice(dataStart, dataEnd));
    }
    offset = dataStart + Math.ceil(size / 512) * 512;
  }

  const entries = [];
  for (const [assetId, path] of paths) {
    if (!MODEL_EXTENSION.test(path) && !TEXTURE_EXTENSION.test(path)) continue;
    const data = assets.get(assetId);
    if (!data) continue;
    const mimeType = /\.png$/i.test(path) ? 'image/png'
      : /\.jpe?g$/i.test(path) ? 'image/jpeg'
        : /\.webp$/i.test(path) ? 'image/webp'
          : 'application/octet-stream';
    const blob = new Blob([data], { type: mimeType });
    entries.push({ name: path, size: blob.size, getBlob: async () => blob });
  }
  return entries;
}

async function readZip(file, reportProgress) {
  if (!window.JSZip) throw new Error('ZIP読込ライブラリ(JSZip)を読み込めませんでした');
  const zip = await window.JSZip.loadAsync(file, {
    onUpdate: progress => reportProgress?.(10 + Math.round(progress.percent * 0.35), 'アーカイブ展開中...')
  });
  const entries = [];
  zip.forEach((path, item) => {
    if (item.dir) return;
    entries.push({
      name: path,
      size: item._data?.uncompressedSize || 0,
      getBlob: () => item.async('blob')
    });
  });
  return entries;
}

async function entriesForFile(file, reportProgress) {
  if (/\.unitypackage$/i.test(file.name)) return readUnityPackage(file);
  if (/\.zip$/i.test(file.name)) return readZip(file, reportProgress);
  return [makeFileEntry(file)];
}

export async function loadModelInput(file, reportStatus, reportProgress) {
  const entries = await entriesForFile(file, reportProgress);
  return loadModelEntries(entries, reportStatus, reportProgress);
}

export async function loadModelFolder(files, reportStatus, reportProgress) {
  const entries = Array.from(files, file => makeFileEntry(file));
  return loadModelEntries(entries, reportStatus, reportProgress);
}

export async function loadModelEntries(entries, reportStatus, reportProgress) {
  const modelEntries = entries
    .filter(entry => MODEL_EXTENSION.test(entry.name) && !entry.name.startsWith('__MACOSX'))
    .sort((left, right) => (right.size || 0) - (left.size || 0));
  if (!modelEntries.length) throw new Error('モデル（.fbx / .glb / .gltf）が見つかりません');

  const bundle = new AssetBundle(entries);
  const selectedModel = modelEntries[0];
  const fileName = selectedModel.name.split(/[\\/]/).pop();
  reportStatus(`読込中: ${fileName}...`);
  reportProgress?.(45, `読込中: ${fileName}`);

  try {
    const textureUrls = new Map();
    for (const [index, textureEntry] of bundle.textures.entries()) {
      textureUrls.set(textureEntry, await bundle.getUrl(textureEntry));
      const textureProgress = bundle.textures.length
        ? 45 + Math.round(((index + 1) / bundle.textures.length) * 20)
        : 65;
      reportProgress?.(textureProgress, `テクスチャ読込中 (${index + 1}/${bundle.textures.length})`);
    }

    const loadingManager = new THREE.LoadingManager();
    loadingManager.setURLModifier(requestedUrl => {
      if (/^data:/i.test(requestedUrl)) return requestedUrl;
      if (/^blob:/i.test(requestedUrl) && Array.from(bundle.objectUrls.values()).includes(requestedUrl)) {
        return requestedUrl;
      }
      const textureEntry = bundle.findTexture(requestedUrl);
      return textureEntry ? textureUrls.get(textureEntry) : requestedUrl;
    });

    const modelUrl = await bundle.getUrl(selectedModel);
    const loader = /\.(glb|gltf)$/i.test(fileName)
      ? new GLTFLoader(loadingManager)
      : new FBXLoader(loadingManager);
    reportProgress?.(65, 'モデル解析中...');
    const loadedObject = await loader.loadAsync(modelUrl, event => {
      if (event.total) {
        const percent = 65 + Math.round((event.loaded / event.total) * 25);
        reportProgress?.(percent, `モデル読込中 (${Math.round(event.loaded / 1024)} KB)`);
      }
    });
    const modelRoot = loadedObject.scene || loadedObject;
    return {
      root: modelRoot,
      name: fileName.replace(/\.[^/.]+$/, ''),
      bundle,
      textureEntries: bundle.textures
    };
  } catch (error) {
    bundle.dispose();
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(detail
      ? `モデル読込に失敗しました: ${fileName} (${detail})`
      : `モデル読込に失敗しました: ${fileName}`);
  }
}
