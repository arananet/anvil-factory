# 0004: The hero shows through a boss, and the lens spares the room's walls

Status: proposed with work order torchlight-depths

**Context.** A boss is 2.6 m tall. In the worst of seeds 1-12 he stood between camera and hero for about a fifth of the boss fight. The tilt-shift band followed the floor of the room, so the rear walls and their torches were smeared, and blurred embers broke up into dots.

**Decisions**

1. Within 5 m of a living boss the hero is drawn once more, before himself, only where something stands in front of him (`throughFragment`, reversed depth test). He shows half transparent with a warm outline. Bodies are still never cut away.
2. The sharp band includes the 3.1 m rear walls, within the spec's limit of the central 80 %. Each blur tap averages four pixels.
3. A struck boss flashes at 0.3 of full white. He fills ten times the area of a skeleton and is struck twice a second.

**Consequences.** One more draw call in boss fights. Large rooms leave only the outer tenth of the height for the blur. `state().view.heroOccluded` still speaks of walls, doors and props only.
