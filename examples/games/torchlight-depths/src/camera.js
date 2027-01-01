// The one fixed view direction, shared by drawing, controls, wall cutting and checks.
export const YAW = Math.PI / 4,
  PITCH = Math.atan(Math.SQRT1_2),
  HIGH = 11.4; // true isometric
// Screen right and up to floor directions, and back.
export const toWorld = (x, y) => [(x - y) * Math.SQRT1_2, (-x - y) * Math.SQRT1_2];
export const toScreen = (dx, dz) => [(dx - dz) * Math.SQRT1_2, -(dx + dz) * Math.SQRT1_2 * Math.sin(PITCH)];
