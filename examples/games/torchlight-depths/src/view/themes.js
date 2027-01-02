// How each of the four kinds of depth looks.
import { hex } from "./mesh.js";
export const LOOKS = {
  halls: { stone: hex(0x94826c), floor: hex(0x8a7a67), grout: hex(0x2c2722), moss: [0.06, 0.075, 0.03], damp: 0.14, cloth: hex(0x74332b), trim: hex(0x94794a), fire: [1.0, 0.52, 0.17], flame: [1.35, 0.55, 0.1] },
  flooded: { stone: hex(0x737f74), floor: hex(0x6c786f), grout: hex(0x1c2622), moss: [0.042, 0.075, 0.038], damp: 0.33, cloth: hex(0x3f5a4c), trim: hex(0x8c8a55), fire: [1.0, 0.58, 0.20], flame: [1.25, 0.68, 0.14] },
  crypt: { stone: hex(0xa9a08c), floor: hex(0x9d937f), grout: hex(0x38332c), moss: [0.085, 0.085, 0.06], damp: 0.06, cloth: hex(0x54385c), trim: hex(0xbcae84), fire: [0.95, 0.62, 0.28], flame: [1.3, 0.8, 0.26] },
  forge: { stone: hex(0x625a57), floor: hex(0x686059), grout: hex(0x1a1513), moss: [0.03, 0.027, 0.026], damp: 0.20, cloth: hex(0x6b2f1a), trim: hex(0x8a5a2c), fire: [1.15, 0.42, 0.09], flame: [1.45, 0.42, 0.05] },
};
