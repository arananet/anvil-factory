# Umbral Sumi

## Purpose
Guide Ren through the forest to rescue Hana in a self-contained English game.

## Requirements

### Requirement: Local play
The game SHALL present English instructions and load its own assets.
#### Scenario: Start offline
- WHEN the player opens public/index.html
- THEN the help button reads How to play and all linked assets are local

### Requirement: Air control
Ren SHALL have two jump impulses before landing.
#### Scenario: Third jump
- WHEN the player presses jump three times in quick succession
- THEN only the first two presses add upward momentum

### Requirement: Shrine gate
The shrine SHALL require all five cranes.
#### Scenario: Missing crane
- WHEN Ren reaches the shrine with four cranes
- THEN she returns to the missing crane’s ledge
- AND reaching the shrine with five begins the shadow encounter

### Requirement: Final duel
Ren SHALL be able to parry and counter.
#### Scenario: Last strike
- WHEN Ren draws at the flash
- THEN the blades bind
- AND a close counter against an open opponent with one guard point starts the ending
