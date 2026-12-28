# Rescue gameplay

## Purpose

Keep the English campaign playable offline across different frame rates.

## Requirements

### Requirement: English campaign
The game SHALL load all assets locally and provide ten sectors with English instructions.

#### Scenario: Enter Dock 09
- WHEN a player starts the first sector
- THEN the initial transmission asks Iria to pick up the blue battery in English

### Requirement: Ledge movement
The character SHALL preserve momentum on catching a ledge.

#### Scenario: Running jump at the first gap
- WHEN the player jumps near x=140 and releases jump before the catch
- THEN the grip stays fixed and horizontal travel exceeds four game pixels over the sampled second
- AND pressing jump again brings Iria onto the first raised platform

### Requirement: Lighthouse defense
The guardian SHALL resist gunfire while its shield anchors are active.

#### Scenario: Sustained fire before disabling the shield
- WHEN the player fires for one second on entering the last sector
- THEN the weapon overheats and the guardian retains all 19 health points
- AND activating the pulse clears hostile projectiles
