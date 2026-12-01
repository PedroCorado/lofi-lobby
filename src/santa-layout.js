// Santa's corner, at Christmas: Santa in his armchair at the bottom of the town, his sleigh, presents
// and a little tree, and a seat beside him (a big present) where anyone may sit for a photo, a
// minute at most. Where everything stands and the rules of the seat. Pure (no three.js): the town
// (src/santa.js, src/santa-photo.js), the server (worker/index.js) and the tests read the same.

// The seat, after the tic-tac-toe chairs (37, 38): the server keeps who sits where by this number
export const SANTA_SEAT = 39;
// How long anyone may sit beside Santa: the town stands you up then; the room frees the seat for the
// next one GRACE later, if a tab didn't (asleep, or not playing by the rules)
export const SANTA_MS = 60_000;
export const SANTA_GRACE_MS = 5_000;

// At the bottom of the town, left of the fair's sign, on the grass past the sand walk behind the
// roller coaster, facing the camera (south). The camera looks north from the south: with nothing tall
// between them (only the town's low south edge), whoever sits beside Santa is never hidden, and the fair
// is behind them. x, z of each piece's middle (the town's ground is at its height there).
export const SANTA = {
  chair: { x: -16.5, z: 93.1 }, // the armchair, Santa in it
  seat: { x: -13.9, z: 93.4 }, // the present beside it, where you sit
  sleigh: { x: -21.6, z: 93.1 },
  tree: { x: -10.6, z: 93.3 },
  rug: { x0: -19, x1: -12.2, z0: 91.4, z1: 92.3 }, // in front of the chair, toward the walk
  presents: [
    [-19.4, 92.0, 0.6, "#2f6fb5"], [-24.3, 92.3, 0.6, "#c8312d"], [-24.4, 93.6, 0.5, "#efe9dc"],
    [-12.3, 92.1, 0.5, "#2f7d3a"], [-8.6, 93.6, 0.5, "#d9a92e"],
  ],
  canes: [[-25.3, 93.1], [-7.6, 92.6]],
};

/** @returns {boolean} that sit is over: whoever sat at `since` must stand up by `now` (grace: the room's slack) */
export const santaTimeUp = (since, now, grace = 0) => !(now - since < SANTA_MS + grace);
/** @returns {number} seconds left on the seat beside Santa (0 when time is up) */
export const santaSecondsLeft = (since, now) => Math.max(0, Math.ceil((SANTA_MS - (now - since)) / 1000));
/** @returns {number} the Christmas a moment belongs to: December's year, and the same into January */
export const santaYear = (t) => {
  const d = new Date(t);
  return d.getUTCMonth() === 0 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
};
