import { test } from "node:test";
import assert from "node:assert/strict";
import { REACH, FLAT, FOREST, EDGE_GAP, SOUTH_GAP, noise, distanceOut, heightAt, shadeAt, landGrid, forestSpots, streamLegs } from "../src/surroundings-layout.js";
import { STREAM, TILE } from "../src/town-pond.js";

// the town's ground as it is once loaded: 26 tiles across, from the top of the model down to the fair
const g = { x0: -13 * TILE, x1: 13 * TILE, z0: -50, z1: 96.15, y: 1.282 };
const land = landGrid(g);
const spots = forestSpots(g, land);
const near = (a, b) => Math.abs(a - b) < 1e-4;

test("the noise stays in 0..1 and is the same every time", () => {
  for (let i = 0; i < 500; i++) {
    const x = i * 1.37 - 300, z = i * -0.91 + 120;
    const n = noise(x, z);
    assert.ok(n >= 0 && n <= 1, `${n} at ${x}, ${z}`);
    assert.equal(noise(x, z), n);
  }
});

test("the land meets the town's grass exactly at its edge, and on a level meadow just past it", () => {
  // where they meet: exactly the grass's height (any step there would show as a seam)
  for (let x = g.x0; x <= g.x1; x += TILE)
    for (const z of [g.z0, g.z1]) assert.ok(near(land.surfaceAt(x, z), g.y), `drawn land off the grass at ${x}, ${z}`);
  for (let z = g.z0; z <= g.z1; z += TILE) {
    for (const x of [g.x0, g.x1]) assert.ok(near(land.surfaceAt(x, z), g.y), `drawn land off the grass at ${x}, ${z}`);
    assert.equal(shadeAt(g.x0, z, g), 1); // the same colour as the town's grass where they meet
  }
  // the meadow: level in the hills' formula, and within a hair of it as drawn (its grid starts to widen)
  for (let x = g.x0; x <= g.x1; x += 1.3)
    for (const z of [g.z0 - FLAT, g.z1 + FLAT]) {
      assert.equal(heightAt(x, z, g), g.y);
      assert.ok(Math.abs(land.surfaceAt(x, z) - g.y) < 0.1, `meadow not level at ${x}, ${z}`);
    }
});

test("the grid has lines on the town's edges and leaves exactly the town's ground open", () => {
  for (const v of [g.x0, g.x1]) assert.ok(land.xs.includes(v));
  for (const v of [g.z0, g.z1]) assert.ok(land.zs.includes(v));
  let open = 0;
  for (let j = 0; j < land.zs.length - 1; j++)
    for (let i = 0; i < land.xs.length - 1; i++)
      if (land.open(i, j)) open += (land.xs[i + 1] - land.xs[i]) * (land.zs[j + 1] - land.zs[j]);
  assert.ok(near(open, (g.x1 - g.x0) * (g.z1 - g.z0)));
  assert.ok(land.xs[0] <= g.x0 - REACH + 1e-6 && land.zs.at(-1) >= g.z1 + REACH - 1e-6);
});

test("the land is light: a few thousand triangles for all of it", () => {
  let squares = 0;
  for (let j = 0; j < land.zs.length - 1; j++) for (let i = 0; i < land.xs.length - 1; i++) if (!land.open(i, j)) squares++;
  assert.ok(squares * 2 < 4000, `${squares * 2} triangles`);
});

test("farther out the land rises into hills, never dips under the town's grass", () => {
  let highest = 0;
  for (let x = g.x0 - REACH; x <= g.x1 + REACH; x += 3)
    for (let z = g.z0 - REACH; z <= g.z1 + REACH; z += 3) {
      const h = heightAt(x, z, g);
      assert.ok(h >= g.y, `${h} at ${x}, ${z}`);
      highest = Math.max(highest, h - g.y);
    }
  assert.ok(highest > 10, `hills only ${highest} high`);
});

test("to the south, the camera's side, the hills stay low", () => {
  const north = [], south = [];
  for (let x = g.x0; x <= g.x1; x += 2) {
    north.push(heightAt(x, g.z0 - 40, g));
    south.push(heightAt(x, g.z1 + 40, g));
  }
  assert.ok(Math.max(...south) < Math.max(...north) * 0.6);
});

test("no pine stands on the town's ground, by its border rows or close in front of the camera", () => {
  assert.ok(spots.length > 300, `only ${spots.length} pines`);
  for (const p of spots) {
    const d = distanceOut(p.x, p.z, g);
    assert.ok(d >= EDGE_GAP && d <= FOREST, `pine at ${p.x}, ${p.z}`);
    if (p.z > g.z1) assert.ok(p.z - g.z1 >= SOUTH_GAP, `pine at ${p.x}, ${p.z} hides the fair`);
  }
});

test("every pine has its foot in the land as drawn, even on a slope", () => {
  for (const p of spots)
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(p.y < land.surfaceAt(p.x + a, p.z + b));
});

test("the forest is the same for every player", () => {
  assert.deepEqual(forestSpots(g, land), spots);
});

// with the stream past the town's edge
const gs = { ...g, streams: streamLegs({ ...g, tile: TILE }) };
const landS = landGrid(gs);

test("the stream goes on past the town's edge from its row of tiles, east then north to the land's end", () => {
  const [east, north] = gs.streams;
  assert.equal(east.x0, g.x1);
  assert.ok(Math.abs(east.z0 + TILE / 2 - STREAM.z) < 0.01 && Math.abs(east.z1 - east.z0 - TILE) < 1e-9);
  assert.equal(north.x0, east.x1);
  assert.ok(Math.abs(north.x1 - north.x0 - TILE) < 1e-9);
  assert.equal(north.z1, east.z1);
  assert.equal(north.z0, landS.zs[0]); // as far as the land goes
});

test("the land opens exactly over the stream, and meets it at the grass's height", () => {
  for (const r of gs.streams) {
    let open = 0;
    for (let j = 0; j < landS.zs.length - 1; j++)
      for (let i = 0; i < landS.xs.length - 1; i++)
        if (landS.open(i, j) && landS.xs[i] >= r.x0 - 1e-6 && landS.xs[i + 1] <= r.x1 + 1e-6 && landS.zs[j] >= r.z0 - 1e-6 && landS.zs[j + 1] <= r.z1 + 1e-6)
          open += (landS.xs[i + 1] - landS.xs[i]) * (landS.zs[j + 1] - landS.zs[j]);
    assert.ok(near(open, (r.x1 - r.x0) * (r.z1 - r.z0)));
    for (let t = 0; t <= 1; t += 0.05) {
      const x = r.x0 + (r.x1 - r.x0) * t;
      for (const z of [r.z0, r.z1]) if (z > landS.zs[0]) assert.ok(near(landS.surfaceAt(x, z), g.y), `bank at ${x}, ${z}`);
    }
  }
});

test("the forest keeps off the stream, and the valley along it stays low", () => {
  const spotsS = forestSpots(gs, landS);
  for (const p of spotsS) for (const r of gs.streams) assert.ok(p.x < r.x0 - EDGE_GAP + 1e-6 || p.x > r.x1 + EDGE_GAP - 1e-6 || p.z < r.z0 - EDGE_GAP + 1e-6 || p.z > r.z1 + EDGE_GAP - 1e-6, `pine at ${p.x}, ${p.z}`);
  const [, north] = gs.streams;
  for (let z = g.z0 - 60; z < g.z0; z += 5) assert.ok(heightAt(north.x0 - 2, z, gs) - g.y < 0.01 && heightAt(north.x0 - 2, z, gs) < heightAt(north.x0 - 30, z, gs) + 1e-6);
});
