export const POSE_PRESETS = [
  {
    key: 'orig',
    label: '元の姿勢',
    detail: '元の姿勢',
    wind: [0, 0, 0],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    rotations: {}
  },
  {
    key: 'hero_stand',
    label: '堂々立ち',
    detail: '堂々立ち',
    wind: [0, 0, 0],
    modelRotationY: 0,
    rotations: {
      chest: [-2, 0, 0],
      neck: [2, 0, 0],
      head: [2, 0, 0],
      thighR: [0, 0, -2],
      thighL: [0, 0, 2],
      upperArmR: [0, 0, 8],
      upperArmL: [0, 0, -8]
    }
  },
  {
    key: 'oblique_look',
    label: '斜め見返り',
    detail: '斜め見返り',
    wind: [0, 0, 0],
    modelRotationY: -25,
    rotations: {
      neck: [0, 18, 0],
      head: [0, 7, 0]
    }
  }
];

export function getPosePreset(key) {
  return POSE_PRESETS.find(preset => preset.key === key) || POSE_PRESETS[0];
}
