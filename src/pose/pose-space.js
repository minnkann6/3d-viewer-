const EPSILON = 1e-8;

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function normalize(vector, fallback) {
  const length = Math.hypot(...vector);
  return length > EPSILON ? vector.map(value => value / length) : [...fallback];
}

function quaternionFromBasis(left, up, forward) {
  const m00 = left[0], m01 = up[0], m02 = forward[0];
  const m10 = left[1], m11 = up[1], m12 = forward[1];
  const m20 = left[2], m21 = up[2], m22 = forward[2];
  const trace = m00 + m11 + m22;
  let x, y, z, w;
  if (trace > 0) {
    const scale = Math.sqrt(trace + 1) * 2;
    w = 0.25 * scale;
    x = (m21 - m12) / scale;
    y = (m02 - m20) / scale;
    z = (m10 - m01) / scale;
  } else if (m00 > m11 && m00 > m22) {
    const scale = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / scale;
    x = 0.25 * scale;
    y = (m01 + m10) / scale;
    z = (m02 + m20) / scale;
  } else if (m11 > m22) {
    const scale = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / scale;
    x = (m01 + m10) / scale;
    y = 0.25 * scale;
    z = (m12 + m21) / scale;
  } else {
    const scale = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / scale;
    x = (m02 + m20) / scale;
    y = (m12 + m21) / scale;
    z = 0.25 * scale;
  }
  return normalizeQuaternion([x, y, z, w]);
}

export function normalizeQuaternion(quaternion) {
  const length = Math.hypot(...quaternion);
  return quaternion.map(value => value / (length || 1));
}

export function multiplyQuaternions(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ];
}

export function inverseQuaternion([x, y, z, w]) {
  const lengthSquared = x * x + y * y + z * z + w * w || 1;
  return [-x / lengthSquared, -y / lengthSquared, -z / lengthSquared, w / lengthSquared];
}

export function quaternionFromCharacterEuler([x, y, z]) {
  const halfX = x * Math.PI / 360;
  const halfY = y * Math.PI / 360;
  const halfZ = z * Math.PI / 360;
  const sx = Math.sin(halfX), cx = Math.cos(halfX);
  const sy = Math.sin(halfY), cy = Math.cos(halfY);
  const sz = Math.sin(halfZ), cz = Math.cos(halfZ);
  return normalizeQuaternion([
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz
  ]);
}

export function buildCharacterBasis({ pelvis, head, leftShoulder, rightShoulder } = {}) {
  const up = normalize(pelvis && head ? subtract(head, pelvis) : [0, 1, 0], [0, 1, 0]);
  let left = leftShoulder && rightShoulder
    ? subtract(leftShoulder, rightShoulder)
    : [1, 0, 0];
  left = normalize(subtract(left, up.map(value => value * dot(left, up))), [1, 0, 0]);
  let forward = normalize(cross(left, up), [0, 0, 1]);
  left = normalize(cross(up, forward), left);
  return {
    left,
    up,
    forward,
    quaternion: quaternionFromBasis(left, up, forward)
  };
}

export function characterDeltaToLocal(restLocal, restWorld, basisQuaternion, deltaDegrees) {
  // Character +X is left and controls front/back flexion; +Y is horizontal twist;
  // +Z is up and controls lateral bend. Positive angles follow the right-hand rule.
  const deltaChar = quaternionFromCharacterEuler(deltaDegrees);
  const deltaWorld = multiplyQuaternions(
    multiplyQuaternions(basisQuaternion, deltaChar),
    inverseQuaternion(basisQuaternion)
  );
  const localDelta = multiplyQuaternions(
    multiplyQuaternions(inverseQuaternion(restWorld), deltaWorld),
    restWorld
  );
  return normalizeQuaternion(multiplyQuaternions(restLocal, localDelta));
}

export function rotateVectorByQuaternion(vector, quaternion) {
  const [x, y, z, w] = quaternion;
  const q = [x, y, z];
  const uv = cross(q, vector);
  const uuv = cross(q, uv);
  return vector.map((value, index) => value + 2 * (w * uv[index] + uuv[index]));
}
