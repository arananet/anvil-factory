# Umbral Sumi

Ship a self-contained browser game in public/. Keep the English story and touch controls in the same build as the keyboard game.

The game loop in juego.js owns movement, checkpoints and the shrine gate. relato.js presents the prologue. combate.js handles shadows, parries and counters. arte.js draws the forest and seda.js animates cloth. tinta.js switches renderers and sumi.js supplies the WebGL treatment. sonidos.js embeds short effects.

Keep art style independent of game state. Verify progress survives switching with V. Check audio after a user gesture and inspect the end screen on a narrow display.
