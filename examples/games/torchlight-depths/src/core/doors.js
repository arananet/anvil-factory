// Where the two leaves of a door are: shut across the passage, or swung open
// about their posts. The rules, the drawing and the cut-away rule all read it, so
// what stops a body, and what is lowered, is exactly what is seen.
const { abs, max, min, sin, cos, PI } = Math;
export const LEAF = { hinge: 1.2, length: 1.17, thick: 0.14, top: 2.27 };
const SWING = 0.5, OPEN = PI / 2; // seconds, radians

// `time` runs on the same clock as the door's openedAt.
export function leavesOf(door, time) {
  const k = door.open ? max(0, min(1, (time - door.openedAt) / SWING)) : 0, swing = (1 - (1 - k) ** 3) * OPEN * (door.toward || 1) * (door.alongX ? 1 : -1), base = door.alongX ? 0 : PI / 2;
  return [-1, 1].map((end) => ({
    x: door.x + sin(base) * end * LEAF.hinge, z: door.z + cos(base) * end * LEAF.hinge, // the hinge
    yaw: base + (end < 0 ? 0 : PI) - end * swing,                                       // the way the leaf points from it
  }));
}
// The two open leaves as solids, once they have swung all the way.
export const swungOpen = (door, time) => door.open && time - door.openedAt >= SWING;
export const openLeaves = (door) => leavesOf(door, Infinity).map(({ x, z, yaw }) => {
  const dx = sin(yaw), dz = cos(yaw), size = (along) => (abs(along) > 0.5 ? LEAF.length : LEAF.thick);
  return { shape: "box", x: x + (dx * LEAF.length) / 2, z: z + (dz * LEAF.length) / 2, w: size(dx), d: size(dz), h: LEAF.top };
});
