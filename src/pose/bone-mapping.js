const EXCLUDED_BONE_PATTERN = /(?:twist|finger|thumb|index|middle|ring|little|toe|prop|case|skirt|hair|piao|spring|physics|breast|bust|oppai|mune|bone\s+chest)/i;

const ROLE_DEFINITIONS = [
  { role: 'pelvis', label: '骨盤', pattern: /(?:pelvis|hips?)(?:\s|$)/ },
  { role: 'chest', label: '胸', pattern: /(?:chest|spine\s*(?:2|02))(?:\s|$)/ },
  { role: 'spine', label: '背骨', pattern: /(?:spine(?:\s*(?:0?1))?)(?:\s|$)/ },
  { role: 'neck', label: '首', pattern: /neck(?:\s|$)/ },
  { role: 'head', label: '頭', pattern: /head(?:\s|$)/ },
  { role: 'clavicle', label: '鎖骨', pattern: /(?:clavicle|shoulder)(?:\s|$)/, sided: true },
  { role: 'upperArm', label: '上腕', pattern: /(?:upper\s*arm|uparm)(?:\s|$)/, sided: true },
  { role: 'forearm', label: '前腕', pattern: /(?:forearm|lower\s*arm)(?:\s|$)/, sided: true },
  { role: 'hand', label: '手', pattern: /hand(?:\s|$)/, sided: true },
  { role: 'thigh', label: '太もも', pattern: /(?:thigh|upper\s*leg|upleg)(?:\s|$)/, sided: true },
  { role: 'calf', label: 'すね', pattern: /(?:calf|lower\s*leg|leg)(?:\s|$)/, sided: true },
  { role: 'foot', label: '足', pattern: /foot(?:\s|$)/, sided: true }
];

function boneTokens(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([LR])(?=(?:Upper|Lower|Fore|Hand|Foot|Thigh|Calf|Clavicle|Shoulder|Arm|Leg))/g, '$1 ')
    .toLowerCase()
    .replace(/^j\s+bip\s+/, '')
    .replace(/^bip\s*0*1\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeBoneRole(name) {
  const normalized = boneTokens(name);
  if (!normalized || EXCLUDED_BONE_PATTERN.test(normalized)) return null;
  const tokens = normalized.split(' ');
  const side = tokens.includes('l') || tokens.includes('left')
    ? 'L'
    : tokens.includes('r') || tokens.includes('right')
      ? 'R'
      : '';
  for (const definition of ROLE_DEFINITIONS) {
    if (!definition.pattern.test(normalized)) continue;
    if (definition.sided && !side) continue;
    if (!definition.sided && side) return null;
    return {
      role: definition.sided ? `${definition.role}${side}` : definition.role,
      label: `${definition.label}${side === 'L' ? '（左）' : side === 'R' ? '（右）' : ''}`,
      side,
      baseRole: definition.role
    };
  }
  return null;
}
