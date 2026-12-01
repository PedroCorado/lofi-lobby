import { test } from "node:test";
import assert from "node:assert/strict";
import { SANTA, SANTA_SEAT, SANTA_MS, SANTA_GRACE_MS, santaTimeUp, santaSecondsLeft, santaYear } from "../src/santa-layout.js";
import { SOUTH, WALK, walkable } from "../src/town-pond.js";
import { FAIR_SIGN } from "../src/fair-sign.js";
import { TTT_SEAT_O } from "../worker/tictactoe.js";

test("the seat beside Santa comes right after the tic-tac-toe chairs", () => {
  assert.equal(SANTA_SEAT, TTT_SEAT_O + 1);
});

test("a minute beside Santa: the town stands you up at 60 s, the room by 65 s", () => {
  const t = Date.UTC(2026, 11, 24, 20);
  assert.equal(santaTimeUp(t, t + SANTA_MS - 1), false);
  assert.equal(santaTimeUp(t, t + SANTA_MS), true);
  assert.equal(santaTimeUp(t, t + SANTA_MS + SANTA_GRACE_MS - 1, SANTA_GRACE_MS), false);
  assert.equal(santaTimeUp(t, t + SANTA_MS + SANTA_GRACE_MS, SANTA_GRACE_MS), true);
  // a seat with no time kept (from before this rule) is free to take
  assert.equal(santaTimeUp(undefined ?? 0, t, SANTA_GRACE_MS), true);
  assert.equal(santaSecondsLeft(t, t), 60);
  assert.equal(santaSecondsLeft(t, t + 59_001), 1);
  assert.equal(santaSecondsLeft(t, t + 75_000), 0);
});

test("the photo says the Christmas it was: December's year, still in January", () => {
  assert.equal(santaYear(Date.UTC(2026, 11, 1)), 2026);
  assert.equal(santaYear(Date.UTC(2026, 11, 31, 23)), 2026);
  assert.equal(santaYear(Date.UTC(2027, 0, 6)), 2026);
});

test("the corner stands where anyone can walk, at the bottom of the town: off the sand walk and the sign, nothing tall in front", () => {
  const spots = [SANTA.chair, SANTA.seat, SANTA.sleigh, SANTA.tree, ...SANTA.presents.map(([x, z]) => ({ x, z })), ...SANTA.canes.map(([x, z]) => ({ x, z }))];
  for (const { x, z } of spots) {
    assert.ok(walkable(x, z), `${x}, ${z}`);
    assert.ok(z > SOUTH.paths[3].z1 + 0.5, `${x}, ${z} on the sand walk`); // the walk behind the roller coaster stays open
    assert.ok(x < FAIR_SIGN.x - FAIR_SIGN.half - 1.5, `${x} by the sign`);
    assert.ok(x > SOUTH.paths[4].x1 - 0.2, `${x} on the west walk`);
  }
  // past the corner, toward the camera, only the town's edge: nothing between the camera and Santa
  assert.ok(WALK.z1 - SANTA.seat.z < 1.5);
  // you come up to the seat from the walk, and sit within reach
  const SIT_RANGE = 3.6; // src/main.js
  assert.ok(walkable(SANTA.seat.x, SOUTH.paths[3].z1 + 0.4));
  assert.ok(Math.hypot(0, SANTA.seat.z + 0.35 - (SANTA.seat.z - 1.6)) < SIT_RANGE);
  // the pieces don't stand in each other
  const chairX = [SANTA.chair.x - 1.7, SANTA.chair.x + 1.7], seatX = [SANTA.seat.x - 0.7, SANTA.seat.x + 0.7], sleighX = [SANTA.sleigh.x - 1.9, SANTA.sleigh.x + 2.1];
  assert.ok(sleighX[1] < chairX[0] && chairX[1] < seatX[0] + 0.5);
});
