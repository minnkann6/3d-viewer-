const PART_TOKENS = [
  'bangs', 'alpha', 'cloth', 'down', 'face', 'hair', 'eye', 'body',
  'skin', 'lash', 'trans', 'upper', 'lower', 'up'
];
const AUXILIARY_MAP_PATTERN = /(?:^|_)(?:n|hm|id|het|fx|orm|m|s|e|eg|sdf|em|normal|mask|rough|metal|ao)(?:_|$)/i;
const GENERIC_MAP_PATTERN = /default|tile|switch_d/i;
const DIFFUSE_SUFFIX_PATTERN = /_(d|bc|albedo|basecolor|color|diff|diffuse)$/i;

function fileStem(path) {
  return String(path || '').split(/[\\/]/).pop().replace(/\.[^/.]+$/, '');
}

function normalizedKey(path) {
  return fileStem(path)
    .replace(/^(?:mi_|t_)/i, '')
    .replace(/md\d+/gi, '')
    .replace(DIFFUSE_SUFFIX_PATTERN, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function isColorCandidate(entry) {
  const stem = fileStem(entry.name);
  return !GENERIC_MAP_PATTERN.test(stem)
    && !AUXILIARY_MAP_PATTERN.test(stem)
    && !/_skin$/i.test(stem);
}

function diffusePriority(entry) {
  const suffix = fileStem(entry.name).match(DIFFUSE_SUFFIX_PATTERN)?.[1]?.toLowerCase();
  return suffix === 'd' ? 3 : suffix ? 2 : 1;
}

function bestCandidate(entries) {
  if (!entries.length) return null;
  const priority = Math.max(...entries.map(diffusePriority));
  const best = entries.filter(entry => diffusePriority(entry) === priority);
  return best.length === 1 ? best[0] : null;
}

function materialIdentityAndPart(key) {
  const part = PART_TOKENS.find(token => key.endsWith(token));
  if (!part || key.length <= part.length) return null;
  return { identity: key.slice(0, -part.length), part };
}

export function selectTextureEntry(materialName, materialCategory, textureEntries) {
  const candidates = textureEntries.filter(isColorCandidate);
  const materialKeys = [...new Set([materialName, materialCategory].map(normalizedKey).filter(Boolean))];
  const exact = candidates.filter(entry => materialKeys.includes(normalizedKey(entry.name)));
  if (exact.length) return bestCandidate(exact);

  const identities = materialKeys
    .map(materialIdentityAndPart)
    .filter(part => part && part.identity.length >= 4);
  if (!identities.length) return null;

  const matching = candidates.filter(entry => {
    const key = normalizedKey(entry.name);
    return identities.some(({ identity, part }) => key.startsWith(identity) && key.endsWith(part));
  });
  return bestCandidate(matching);
}

export function existingColorMapIssue(material) {
  const map = material?.map;
  if (!map) return 'no existing map';
  const image = map.image || map.source?.data;
  if (!image || image.complete === false) return 'existing map has no loaded image';
  const width = image.naturalWidth ?? image.videoWidth ?? image.width;
  const height = image.naturalHeight ?? image.videoHeight ?? image.height;
  if (width === 0 || height === 0) return 'existing map image is empty';

  const mapName = map.name || image.currentSrc || image.src || '';
  const mapStem = fileStem(mapName);
  if (GENERIC_MAP_PATTERN.test(mapName)
    || AUXILIARY_MAP_PATTERN.test(mapStem)
    || /_skin$/i.test(mapStem)) {
    return `existing map is not a color diffuse: ${mapName}`;
  }
  return null;
}
