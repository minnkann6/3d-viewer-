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
    detail: '堂々立ち（剣添え風）',
    wind: [-1.4, 0.1, -0.8],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    pelvisOffsetY: 0,
    rotations: {
      pelvis: [0, 0, -3], thighR: [-8, 0, 8], thighL: [4, 0, -7],
      spine: [-2, 0, 1], chest: [2, 0, -2], neck: [-4, 0, 0], head: [-3, 0, 0],
      upperArmR: [8, 0, 12], forearmR: [-12, 0, -5],
      upperArmL: [18, 0, -38], forearmL: [-18, 0, 20]
    }
  },
  {
    key: 'oblique_look',
    label: '斜め見返り',
    detail: '斜め見返り',
    wind: [0, 0.2, -1.5],
    pelvisOffsetY: 0,
    modelRotationY: -35,
    rotations: {
      pelvis: [0, -25, 0], spine: [0, -18, 0], chest: [0, -24, 0],
      neck: [-8, 28, 0], head: [-7, 18, 0],
      upperArmR: [18, 0, 24], forearmR: [-20, 0, -8],
      upperArmL: [-10, 0, -30], forearmL: [-8, 0, 14],
      thighR: [-8, 0, 5], thighL: [6, 0, -5]
    }
  },
  {
    key: 'wall_lean',
    label: '壁もたれ',
    detail: '壁もたれ',
    wind: [-0.8, 1.1, -1.2],
    pelvisOffsetY: -0.1,
    modelRotationY: 0,
    rotations: {
      pelvis: [0, 0, -9], spine: [2, 0, 8], chest: [0, 0, 8],
      neck: [-5, 0, -4], head: [-4, 0, -3],
      upperArmL: [0, 85, -12], forearmL: [5, 0, 12],
      upperArmR: [18, 28, 24], forearmR: [-25, 0, -8],
      thighL: [-48, 0, 8], calfL: [68, 0, 0],
      thighR: [12, 0, -5], calfR: [14, 0, 0]
    }
  },
  {
    key: 'crown_pray',
    label: '戴冠・祈り',
    detail: '戴冠・祈り',
    wind: [-0.15, 0.1, -0.1],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    rotations: {
      neck: [-5, 0, 0], head: [-5, 0, 0],
      upperArmL: [0, 0, 125], forearmL: [-35, 0, 8],
      upperArmR: [0, 0, -125], forearmR: [-35, 0, -8]
    }
  },
  {
    key: 'model_stand',
    label: 'モデル立ち',
    detail: 'モデル立ち',
    wind: [0.3, 0.1, -0.4],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    rotations: {
      pelvis: [0, 5, 8], spine: [0, -4, -5], chest: [0, 8, -3],
      neck: [0, -5, 0], head: [-2, 0, 0],
      thighR: [4, 0, 4], thighL: [-6, 0, -4],
      upperArmR: [5, 0, 12], forearmR: [-15, 0, -5],
      upperArmL: [8, 0, -18], forearmL: [-20, 0, 6]
    }
  },
  {
    key: 'hip',
    label: '腰当て',
    detail: '腰当て',
    wind: [0.2, 0, -0.3],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    rotations: {
      chest: [0, 0, -3], upperArmL: [12, 0, -48], forearmL: [-50, 0, 20],
      upperArmR: [12, 0, 48], forearmR: [-50, 0, -20]
    }
  },
  {
    key: 'arms_cross',
    label: '腕組み',
    detail: '腕組み',
    wind: [0, 0, 0],
    pelvisOffsetY: 0,
    modelRotationY: 0,
    rotations: {
      upperArmL: [0, -62, 0], forearmL: [0, 0, -72],
      upperArmR: [0, 62, 0], forearmR: [0, 0, 72]
    }
  },
  {
    key: 'sit',
    label: '座り',
    detail: '座り',
    wind: [0.1, 0, -0.2],
    pelvisOffsetY: -0.22,
    modelRotationY: 0,
    rotations: {
      pelvis: [0, 0, -5], spine: [-5, 0, 2], chest: [3, 0, 0],
      thighL: [-72, 0, 5], calfL: [82, 0, 0],
      thighR: [-48, 0, -10], calfR: [95, 0, 0],
      upperArmL: [18, 0, -22], forearmL: [-35, 0, 8],
      upperArmR: [18, 0, 22], forearmR: [-35, 0, -8]
    }
  },
  {
    key: 'dash',
    label: 'ダッシュ',
    detail: 'ダッシュ',
    wind: [0, 0, -1.8],
    pelvisOffsetY: -0.03,
    modelRotationY: 0,
    rotations: {
      pelvis: [-15, 0, -4], spine: [-20, 0, 4], chest: [-10, 0, 3],
      neck: [12, 0, 0], head: [8, 0, 0],
      upperArmL: [75, 0, -25], forearmL: [-95, 0, 12],
      upperArmR: [-70, 0, 30], forearmR: [-25, 0, -12],
      thighL: [-48, 0, 8], calfL: [68, 0, 0],
      thighR: [42, 0, -8], calfR: [10, 0, 0]
    }
  }
];

export function getPosePreset(key) {
  return POSE_PRESETS.find(preset => preset.key === key) || POSE_PRESETS[0];
}
