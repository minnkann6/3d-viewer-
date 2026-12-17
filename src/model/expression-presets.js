export const EXPRESSION_PRESETS = [
  { key: 'normal', label: '通常', roles: {} },
  { key: 'smile', label: '笑顔 😊', roles: { smile: 0.8, mouthOpen: 0.15 } },
  { key: 'serious', label: '真剣・クール ✨', roles: { serious: 0.65, browDown: 0.55 } },
  { key: 'blush', label: '照れ・はにかみ 💕', roles: { blush: 0.8, smile: 0.2 } },
  { key: 'prayer', label: '祈り・目閉じ 😊', roles: { eyeClose: 1, smile: 0.25 } },
  { key: 'anger', label: '怒り・威厳 💢', roles: { angry: 0.85, browDown: 0.8, mouthOpen: 0.2 } }
];

const MORPH_ROLE_MATCHERS = [
  { role: 'eyeClose', label: '目閉じ', patterns: [/eclose/, /close/, /blink/, /mabataki/, /fcleye.*close/] },
  { role: 'smile', label: '笑顔', patterns: [/esmile/, /smile/, /happy/, /joy/, /warai/] },
  { role: 'angry', label: '怒り', patterns: [/angry/, /anger/, /ikari/, /serious/, /brow(?!up)/] },
  { role: 'browDown', label: '眉下げ', patterns: [/browdown/, /bdown/, /fclbrw.*(?:ang|down)/] },
  { role: 'blush', label: '照れ', patterns: [/blush/, /shy/, /tere/, /cheek/] },
  { role: 'mouthOpen', label: '口開け', patterns: [/^mouth$/, /mouth.*(?:open|ah)/, /^open$/, /ah/, /bopen/, /fclmth.*(?:a|ah|open)/] },
  { role: 'browUp', label: '上眉', patterns: [/^up$/, /browup/, /bup/, /surprise/, /fclbrw.*(?:up|surprise)/] }
];

function normalizedName(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function matchMorphRoles(name) {
  const normalized = normalizedName(name);
  return MORPH_ROLE_MATCHERS
    .filter(({ patterns }) => patterns.some(pattern => pattern.test(normalized)))
    .map(({ role, label }) => ({ role, label }));
}

export function describeMorphName(name) {
  const roles = matchMorphRoles(name);
  if (!roles.length) return name;
  return `${roles.map(({ label }) => label).join('・')} (${name})`;
}

export function resolveExpressionPresets(blendShapes) {
  return EXPRESSION_PRESETS.map(preset => {
    if (preset.key === 'normal') return { ...preset, targets: [], available: true };
    const targets = blendShapes.flatMap(shape => {
      const roles = matchMorphRoles(shape.name);
      return roles
        .filter(({ role }) => Object.hasOwn(preset.roles, role))
        .map(({ role }) => ({ shape, role, value: preset.roles[role] }));
    });
    return { ...preset, targets, available: targets.length > 0 };
  });
}

export function applyExpressionPreset(key, blendShapes) {
  const presets = resolveExpressionPresets(blendShapes);
  const preset = presets.find(item => item.key === key) || presets[0];
  if (preset.key === 'normal') {
    for (const shape of blendShapes) shape.influences[shape.index] = 0;
  } else {
    const recognized = new Set(
      blendShapes.filter(shape => matchMorphRoles(shape.name).length)
    );
    for (const shape of recognized) shape.influences[shape.index] = 0;
    for (const { shape, value } of preset.targets) shape.influences[shape.index] = value;
  }
  console.debug(
    '[Expression preset]',
    preset.label,
    preset.key === 'normal' ? 'reset all morphs' : preset.targets.map(({ shape }) => shape.name)
  );
  return preset;
}
