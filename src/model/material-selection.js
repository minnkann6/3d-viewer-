export function matchesMaterialScope(materialRecord, scope, selectedIndex = -1, index = -1) {
  if (scope === 'all') return true;
  if (scope === 'individual') return index === selectedIndex;
  const name = `${materialRecord.name} ${materialRecord.material?.name || ''}`;
  if (scope === 'hair') return /hair|bang/i.test(name);
  if (scope === 'skin') return /face|skin|body|head/i.test(name);
  return false;
}
