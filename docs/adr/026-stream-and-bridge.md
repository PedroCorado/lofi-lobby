# ADR 026: A stream into the pond, under a wooden bridge

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

The pond in the middle of the town ([ADR 023](023-pond-in-the-middle-and-fair-terrace.md)) was a still pool with nothing coming in or out: it read as a dead spot. Water needs somewhere to come from.

## Decision

- **The stream is part of the pond's plan** (`STREAM`, `streamTile` in `src/town-pond.js`): one row of tiles, from the pond's right shore under the newsstand east to the town's edge. Its tiles are water like the pond's, so `reshapeTown` builds them the same way (bed, the animated water that freezes at Christmas, earth banks, stones), and fishing, the cats and the rain know them.
- **A wooden bridge carries the east side way over it** (`src/bridge.js`): a low arch of the atlas's planks on the way's two tiles, with beams and rails. It is part of the town, so the rays that find the ground find its deck. Its tiles are in the plan's `bridge` set: water to draw, but not `wet` and not `inside`, so the town and the server (`worker/index.js`, which sends anyone standing in the pond to the spawn) both let anyone walk across. The planks touch: a ray down through a gap would find the water.
- **Past the edge it goes on, only seen** (`streamLegs` in `src/surroundings-layout.js`): east for 4 tiles, then north up to the land's end. The land's distance is measured from the town and the stream, so it lies level along the stream and the hills rise on either side, a valley; the forest keeps off it. `surroundings.js` builds it from the pond's own materials, with stones near the town and none past where the mist takes them. The edge opens where it goes out (`edgeLayout(openings)`, [ADR 025](025-the-towns-edge.md)); the plan's `beyond` tile tells `reshapeTown` not to close it with a bank there.
- The east bench by the pond moves from z 34.6 to 37.4 on the same straight shore, below the stream's mouth, and a small pine of the pond's grove moves north of it. The newsstand keeps its room in front (a test checks it).
- It costs ~2,100 triangles a frame (the bridge, the stream's stones, a few more lines in the land's grid); the stones past the edge cast no shadow.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A winding stream | The town is built of square tiles and the pond's shore is stepped; a curve cut through them would show the tiles' straight sides (the same reason as the pond's shore). |
| A stream the trainers can follow out | The town ends at its edge ([ADR 025](025-the-towns-edge.md)); out there is scenery. |
| Coming in at the pond's top, by the benches | The road and its benches face the pond there, and a bridge on the main road would crowd it. |

## Consequences

- `pond.box` is still the pond's alone (the stream's tiles are not in it), so what was placed by the pond's box doesn't spread to the stream.
- Anything new on the east side way near z 33 stands on the bridge, or must keep off the water like the rest of the pond.
