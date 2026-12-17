const CATEGORY_PATTERNS = [
  ['hair', /(?:bone[_\s-]*hair|hair|bang|ponytail|twin)/i],
  ['skirt', /(?:bone[_\s-]*skirt|skirt|hem|suso|cloth|coat|cape|bone[_\s-]*piao|piao|ribbon|scarf|tail)/i],
  ['chest', /(?:bone[_\s-]*chest|chest[_\s-]*[lr]|breast|bust|oppai|mune)/i],
  ['other', /(?:ear|acc|chain|dangle|feather|sleeve)/i]
];

const CORE_CHEST_PATTERN = /(?:^|[_\s])(?:spine(?:[_\s-]*[012])?|upper[_\s-]*chest|j[_\s-]*bip[_\s-]*c[_\s-]*chest)(?:$|[_\s])/i;

export function classifySpringBone(name, poseBones = new Set()) {
  const normalized = String(name || '').toLowerCase();
  if (!normalized || poseBones.has(name) || CORE_CHEST_PATTERN.test(normalized)) return null;
  for (const [category, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(normalized)) return category;
  }
  return null;
}

export function detectSpringChains(root, poseBones = []) {
  const excluded = new Set(poseBones);
  const bones = [];
  root.traverse(object => {
    if (object.isBone) bones.push(object);
  });
  return bones.flatMap(bone => {
    if (excluded.has(bone)) return [];
    const category = classifySpringBone(bone.name, excluded);
    if (!category) return [];
    const child = bone.children.find(object => object.isBone && object.position.lengthSq() > 0);
    return child ? [{ bone, child, category }] : [];
  });
}
