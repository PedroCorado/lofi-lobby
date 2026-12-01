// The wooden bridge that carries the pond's east side way over the stream (src/town-pond.js, STREAM):
// a low arch of the atlas's planks (the Lago pier's), two beams under it and a rail on each side.
// The geometries come in world units; src/main.js adds them to the town, where the rays that find
// the ground find the deck: anyone walks on it, over the water.
// The planks touch, with no gap between them: a ray down through a gap would find the water.
import * as THREE from "three";
import { ATLAS } from "./lake-layout.js";
import { plankBox } from "./nature-kit.js";

const PLANKS = 9;
const RISE = 0.35; // how much higher the deck's middle is than its ends
const THICK = 0.16;
const OVER = 0.9; // the deck goes on this far onto the way at each end

// x0..x1: across the way; z0..z1: the stream's banks; y: the grass's height
export function bridgeGeometries({ x0, x1, z0, z1, y }) {
  const a = z0 - OVER,
    b = z1 + OVER,
    len = b - a;
  const deckY = (z) => y + 0.06 + RISE * Math.sin(Math.PI * Math.min(1, Math.max(0, (z - a) / len)));
  const out = [];
  // the deck: planks across the way, each a little higher toward the middle
  const step = len / PLANKS;
  for (let k = 0; k < PLANKS; k++) {
    const z = a + (k + 0.5) * step;
    out.push(plankBox(x1 - x0 + 0.3, THICK, step, ATLAS.planks).translate((x0 + x1) / 2, deckY(z) - THICK / 2 + THICK, z));
  }
  // two beams under it, along the stream's width (down into the banks)
  for (const x of [x0 + 0.6, x1 - 0.6]) out.push(plankBox(0.32, 0.4, len - 0.4, ATLAS.bark).translate(x, y - 0.1, (a + b) / 2));
  // the rails: a post at each end and in the middle, a bar between them along the arch
  for (const x of [x0 - 0.05, x1 + 0.05]) {
    const posts = [a + 0.2, (a + b) / 2, b - 0.2].map((z) => ({ z, top: deckY(z) + THICK + 0.95 }));
    for (const p of posts) out.push(plankBox(0.22, 0.95, 0.22, ATLAS.bark).translate(x, p.top - 0.95 / 2, p.z));
    for (let k = 0; k < posts.length - 1; k++) {
      const p = posts[k], q = posts[k + 1];
      const run = q.z - p.z, rise = q.top - p.top;
      const bar = plankBox(0.14, 0.12, Math.hypot(run, rise), ATLAS.planks);
      bar.rotateX(-Math.atan2(rise, run));
      out.push(bar.translate(x, (p.top + q.top) / 2, (p.z + q.z) / 2));
    }
  }
  return out;
}
