// Deterministic pose-rig helpers for 2D characters inside the Three.js world.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function solveTwoBoneIK(root, target, upper = 118, lower = 112, side = 1) {
  const dx = (target.x - root.x) * side, dy = target.y - root.y;
  const d = clamp(Math.hypot(dx, dy), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4);
  const direction = Math.atan2(dx, dy);
  const shoulderOffset = Math.acos(clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1));
  const elbowInterior = Math.acos(clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1));
  return {
    shoulder: clamp((direction - shoulderOffset) * 180 / Math.PI, -150, 150),
    elbow: clamp((Math.PI - elbowInterior) * 180 / Math.PI, 0, 155),
  };
}

export function interpolatePose(frames, time) {
  if (!Array.isArray(frames) || !frames.length) return {};
  const sorted = [...frames].sort((a, b) => a.at - b.at);
  if (time <= sorted[0].at) return { ...sorted[0].pose };
  if (time >= sorted.at(-1).at) return { ...sorted.at(-1).pose };
  let i = 0;
  while (i < sorted.length - 1 && sorted[i + 1].at < time) i++;
  const a = sorted[i], b = sorted[i + 1], t = clamp((time - a.at) / Math.max(1e-6, b.at - a.at), 0, 1);
  const out = {};
  for (const key of new Set([...Object.keys(a.pose), ...Object.keys(b.pose)])) {
    const av = a.pose[key], bv = b.pose[key];
    if (typeof av === 'number' && typeof bv === 'number') out[key] = lerp(av, bv, t);
    else if (Array.isArray(av) && Array.isArray(bv)) out[key] = av.map((v, j) => typeof v === 'number' && typeof bv[j] === 'number' ? lerp(v, bv[j], t) : (t < 0.5 ? v : bv[j]));
    else out[key] = t < 0.5 ? av : bv;
  }
  return out;
}

export function walkPose(time, { speed = 7, stride = 0.55, armSwing = 22 } = {}) {
  const phase = time * speed, swing = Math.sin(phase) * armSwing;
  return { legs: 'walk', phase, armL: [8 - swing * stride, 6], armR: [8 + swing * stride, 6], bob: 0, squash: 0 };
}
