// Keyboard, mouse, touch and gamepad. Turns them into raw input for Control.
const MOVES = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const DEAD = 0.25;

export function connectDevices(control, hint) {
  const down = new Set();
  const state = () => {
    const s = { x: 0, z: 0, attack: down.has("Space"), dodge: down.has("ShiftLeft") || down.has("ShiftRight"), other: down.size > 0 };
    for (const k of down) if (MOVES[k]) { s.x += MOVES[k][0]; s.z += MOVES[k][1]; }
    s.x = Math.sign(s.x); s.z = Math.sign(s.z); return s;
  };
  addEventListener("keydown", (e) => {
    if (MOVES[e.code] || e.code === "Space") e.preventDefault();
    if (e.repeat || down.has(e.code) || e.target === hint) return;
    down.add(e.code);
    const s = state(); control.feed("keys", { ...s, attack: s.attack, dodge: s.dodge }, e.code === "Space" || e.code.startsWith("Shift"));
  });
  addEventListener("keyup", (e) => { if (down.delete(e.code)) control.feed("keys", state()); });
  addEventListener("blur", () => { down.clear(); control.release("keys"); });
  addEventListener("pointerdown", (e) => { if (!hint.contains(e.target)) control.touch(); });
  addEventListener("contextmenu", (e) => e.preventDefault());

  let was = "";
  // Gamepads have no events; this is asked once per frame and once per stepped call.
  return function pollGamepad() {
    const pad = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected);
    if (!pad) { if (was) { was = ""; control.release("pad"); } return; }
    let [x = 0, z = 0] = pad.axes; const l = Math.hypot(x, z);
    if (l < DEAD) x = z = 0;
    const press = (i) => !!pad.buttons[i]?.pressed, s = { x, z, attack: press(0), dodge: press(1) }, any = l >= DEAD || pad.buttons.some((b) => b.pressed), now = any ? `${x.toFixed(2)},${z.toFixed(2)},${pad.buttons.map((b) => +b.pressed).join("")}` : "";
    if (now === was) { if (any) control.touch(); return; }
    const before = was; was = now; control.feed("pad", s, (s.attack || s.dodge) && before !== now);
  };
}
