# 0003: Puddles are a see-through film with an analytic reflection

Status: proposed with work order torchlight-depths

**Context.** Puddles were opaque and dark, so in a lit room they read as holes in the floor.

**Decision.** Each room's puddles are one extra mesh, blended over the flagstones. The level shader follows the mirrored view ray to the two rear walls of that room (their positions travel in the vertex data), lights that point like any wall, and adds the flames' streaks.

**Consequences.** One more draw call per area with water. The reflection knows only the rear walls and the fires: pillars, figures and doorways are not mirrored.

**Addition.** A true mirror shows a flame only from a narrow line, so most pools looked like grey stains. Each fire now also scatters short drifting glints over the pools near it, strongest in line with the flame, and the edge of the water catches the light. This is stylised, not physical.

**Second addition.** The level dashes read as stripes and the film as a brown stain on warm stone. The body of the water is now a cold dark blue under any light, and the glints come from stretched noise, thickest on the shore nearest the flame. The hero's torch counts for about twice as much as a wall fire there, so the glints follow him.
