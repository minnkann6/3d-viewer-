const TARGET_MODEL_HEIGHT = 1.7;

export function getNormalizedScale(scale, sourceHeight) {
  const factor = TARGET_MODEL_HEIGHT / (sourceHeight || 1);
  return scale.map(component => component * factor);
}

export function getFootCenterOffset(center, minY) {
  return [-center.x, -minY, -center.z];
}
