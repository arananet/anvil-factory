# 0002: One cut-away rule for everything in the way, door leaves included

Status: proposed with work order torchlight-depths

**Context.** Open door leaves hid the hero and the monsters he fought. The old rule only knew closed doors as solids, and only looked at the hero.

**Decisions**

1. `src/core/doors.js` alone says where a leaf is. The rules, the drawing and the cut-away rule in `framing.js` all read it, so what stops a body and what is lowered is what is seen. Each leaf is its own figure with its own height.
2. Whatever hides the hero, or a monster fighting him within 3 m, is cut to a 0.5 m stump. It is clipped in the vertex shader like a wall and keeps its full torch shadow, so the light does not jump. Near a fight it stays down until the fight is over.
3. Something already cut down does not count as hiding anyone in `state()`, because the contract asks about uncut geometry.
4. An open leaf is a solid like the shut door, from the moment it has swung all the way. Whoever stands in its place is shouldered aside first. It then joins the walking grid, the lines of sight and the fires' shadows.
5. The pilot starts a stroke only if it can land before a blow already on its way, and keeps an errand for 2 s unless it is done or a foe appears. It never picks a foe it cannot walk to, such as one behind the locked door. All of this uses only the normal inputs.

**Addition.** A wall never counts as being in the way of a figure that stands on the camera's side of it, and a fight no longer holds such a wall down. Before, the safety margin to each side reached into the wall behind a hero who stood close to it, and whole rear walls vanished. The top of a cut ignores nearby torch shadows, or the solid's own shadow would paint it black.

**Consequences.** More walls are down during fights than before. A cut solid stays down for 1.6 s after it last hid someone, so the view changes less often. The list of solids, and so `map().solids`, grows while doors are being opened.
