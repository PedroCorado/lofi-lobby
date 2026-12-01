// The land around the town (where everything goes: src/surroundings-layout.js), built to be light:
// - the land: one mesh on a grid that is fine by the town and coarse far out, ~2,800 triangles,
//   with the town's own grass tile repeated over it, so it meets the town's ground without a seam;
// - the forest: the camera never turns, so a pine far off always shows the same side. Each one is a
//   picture of the town's pine taken once, from the camera's angle, as the town loads (a few turns
//   of it, so they don't all look alike): two triangles a tree instead of the model's 109, one draw
//   call for the whole forest. The picture keeps the pine's light and shade, and the scene's light
//   and fog still fall on it (day, night, mist); which of its pixels face up is kept too, for the
//   Christmas snow.
// Only seen: none of it joins the town's meshes, so collision, ground height and the rays that look
// for the ground never meet it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { landGrid, shadeAt, forestSpots } from "./surroundings-layout.js";

// a box without its bottom face (a stone on a bank is never seen from below), and without UVs
function plainBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const index = [...g.index.array];
  index.splice(18, 6); // the faces go +x, -x, +y, -y, +z, -z: drop -y
  g.setIndex(index);
  g.clearGroups();
  g.deleteAttribute("uv");
  return g;
}

// where the camera looks from (main.js: CAM_OFFSET): the pictures of the pine are taken from there
const VIEW = new THREE.Vector3(0, -38, -42).normalize();
const TURNS = 4; // pictures of the pine, each turned a little more
const PX_PER_UNIT = 22; // the pictures' detail: finer than the atlas (6.25 texels a unit) at the closest zoom
const SUN = new THREE.Vector3(40, 80, 30).normalize(); // the light the pictures are taken in (the day's sun)
// how much a pixel of the picture faces up (0..1) is kept in its alpha, 0.5 (not at all) .. 1;
// alpha 0 is no pine (cut out)
const SNOW_UP = "clamp((diffuseColor.a - 0.5) * 2.0, 0.0, 1.0)";

// ground: { x0, x1, z0, z1, y, tile } — the town's ground rectangle, the grass's height, its tiles' size
// atlas, grassUV: { u0, u1, v0, v1 } — the town's texture and its plain grass in it
// pine: { geometry, material } — the town's pine, its foot at the origin (or null: no forest)
// renderer: to take the pictures of the pine; coverSnow(material, up): the town's Christmas snow
// stream: what the town's pond is made of, for the stream past the edge (ground.streams):
//   { water, bed, bank (materials), stoneColors, waterY, bedY }
export function createSurroundings({ ground: g, atlas, grassUV, pine, renderer, coverSnow, stream }) {
  const group = new THREE.Group();
  group.name = "Surroundings";
  const own = []; // made here, freed by dispose()
  const keep = (x) => (own.push(x), x);
  let forestMaterial = null;

  // ---- the land ----
  const land = landGrid(g);
  const { xs, zs, H } = land;
  const cols = xs.length;
  const pos = [], uv = [], col = [], index = [];
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      pos.push(x, H[j * cols + i], z);
      uv.push((x - g.x0) / g.tile, (g.z0 - z) / g.tile); // one grass tile per town tile, on the town's grid
      const s = shadeAt(x, z, g);
      col.push(s, s, s);
    }),
  );
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      if (land.open(i, j)) continue;
      const a = j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      index.push(a, d, c, a, c, b); // cut from a to c, as surfaceAt reads it
    }
  let landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  landGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  landGeometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  landGeometry.setIndex(index);
  // each triangle its own normal: the hills' low-poly facets, like the rest of the town
  landGeometry = keep(landGeometry.toNonIndexed());
  landGeometry.computeVertexNormals();
  const grass = grassTexture(atlas, grassUV);
  const landMaterial = keep(new THREE.MeshLambertMaterial(grass ? { map: keep(grass), vertexColors: true } : { color: "#5cc87a", vertexColors: true }));
  const landMesh = new THREE.Mesh(landGeometry, landMaterial);
  landMesh.name = "SurroundingLand";
  landMesh.receiveShadow = true; // the town's edge still shades it
  group.add(landMesh);
  const drawn = [landMesh];

  // ---- the stream past the town's edge: as the town's pond is built, water over a bed between
  // earth banks, with stones along the banks near the town (farther out the mist has them) ----
  if (g.streams && stream) {
    const quads = { water: [], bed: [], bank: [] };
    const flat = (r, y) => new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    // a bank from (ax, az) to (bx, bz), facing the water on `side` (+1: toward +x or +z)
    const bank = (ax, az, bx, bz, side) => {
      const len = Math.hypot(bx - ax, bz - az), h = g.y - stream.bedY;
      const w = new THREE.PlaneGeometry(len, h);
      if (ax === bx) w.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      else if (side < 0) w.rotateY(Math.PI);
      quads.bank.push(w.translate((ax + bx) / 2, stream.bedY + h / 2, (az + bz) / 2));
    };
    for (const r of g.streams) {
      quads.water.push(flat(r, stream.waterY));
      quads.bed.push(flat(r, stream.bedY));
    }
    const [east, north] = g.streams;
    bank(east.x0, east.z0, east.x1, east.z0, 1); // its north bank, to the bend
    bank(east.x0, east.z1, north.x1, east.z1, -1); // its south bank, round the bend
    bank(north.x0, north.z0, north.x0, east.z0, 1); // up the valley: the west bank
    bank(north.x1, north.z0, north.x1, north.z1, -1); // and the east bank
    const add = (geos, material, name) => {
      const mesh = new THREE.Mesh(keep(mergeGeometries(geos)), material);
      geos.forEach((q) => q.dispose());
      mesh.name = name;
      mesh.receiveShadow = true;
      group.add(mesh);
      drawn.push(mesh);
    };
    add(quads.water, stream.water, "SurroundingStream");
    add(quads.bed, stream.bed, "SurroundingStreamBed");
    add(quads.bank, stream.bank, "SurroundingStreamBank");
    // stones along the banks' tops, in the pond's colours, out to where the mist takes them
    const stones = [];
    const c = new THREE.Color();
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const line = (ax, az, bx, bz, inward) => {
      const len = Math.hypot(bx - ax, bz - az);
      for (let s = 0.5; s < Math.min(len, 34); s += 1.2) {
        const t = s / len, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const w = 0.7 + rnd() * 0.5, h = 0.35 + rnd() * 0.3, d = 0.6 + rnd() * 0.4;
        const along = ax === bx;
        const box = plainBox(along ? d : w, h, along ? w : d).rotateY((rnd() - 0.5) * 0.5);
        box.translate(x + (along ? inward * 0.15 : 0), g.y - 0.1 + h / 2, z + (along ? 0 : inward * 0.15));
        c.set(stream.stoneColors[Math.floor(rnd() * stream.stoneColors.length)]);
        box.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: box.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
        stones.push(box);
      }
    };
    line(east.x0, east.z0, east.x1, east.z0, 1);
    line(east.x0, east.z1, north.x1, east.z1, -1);
    line(north.x0, east.z0, north.x0, north.z0, 1);
    line(north.x1, east.z1, north.x1, north.z0, -1);
    const stoneMaterial = keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    const stoneMesh = new THREE.Mesh(keep(mergeGeometries(stones)), stoneMaterial);
    stones.forEach((s) => s.dispose());
    stoneMesh.name = "SurroundingStreamStones";
    stoneMesh.receiveShadow = true; // (a shadow a few pixels wide, drawn again every frame: not worth it)
    group.add(stoneMesh);
    drawn.push(stoneMesh);
  }

  // ---- the forest: pictures of the pine ----
  if (pine) {
    const shot = photographPine(renderer, pine.geometry, atlas);
    pine.geometry.dispose(); // a copy of the town's pine, needed only for the pictures
    own.push(shot.target);
    const spots = forestSpots(g, land);
    const card = keep(new THREE.PlaneGeometry(1, 1));
    // the card stands across the camera's view, its foot on the pine's foot; its normals face up,
    // so the scene lights it as it lights the ground (the picture already has the pine's shading)
    const right = new THREE.Vector3().crossVectors(VIEW, shot.up);
    card.translate(0, 0.5, 0);
    const basis = new THREE.Matrix4().makeBasis(right, shot.up, VIEW.clone().negate());
    card.applyMatrix4(new THREE.Matrix4().makeScale(shot.width, shot.height, 1).premultiply(new THREE.Matrix4().makeTranslation(shot.left + shot.width / 2, shot.bottom, 0)));
    card.applyMatrix4(basis);
    const n = card.attributes.normal;
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
    // one picture of the TURNS side by side: which one, per tree, by its turn
    const cardMaterial = keep(new THREE.MeshLambertMaterial({ map: shot.target.texture, alphaTest: 0.25 }));
    cardMaterial.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float turn;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + turn) / ${TURNS}.0;`);
    };
    coverSnow(cardMaterial, SNOW_UP);
    const forest = new THREE.InstancedMesh(card, cardMaterial, spots.length);
    const turns = new Float32Array(spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, k) => {
      forest.setMatrixAt(k, m4.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z));
      turns[k] = Math.floor((p.rot / (Math.PI * 2)) * TURNS) % TURNS;
    });
    card.setAttribute("turn", new THREE.InstancedBufferAttribute(turns, 1));
    forest.name = "SurroundingForest";
    forest.castShadow = forest.receiveShadow = false; // a flat picture would cast (and catch) a wrong shadow
    forest.computeBoundingSphere();
    group.add(forest);
    forestMaterial = cardMaterial;
  }

  return {
    group,
    drawn, // the land and the stream, for the town's Christmas snow and rain shine
    // the rain darkens the town (k: 1 dry .. 0.82 soaked); the land goes with it, the forest's pictures here
    wet(k) {
      forestMaterial?.color.setScalar(k);
    },
    dispose() {
      group.removeFromParent();
      for (const x of own) x.dispose();
    },
  };
}

// the town's plain grass, cut out of the atlas on its own, so it can repeat over the land
// (null if the atlas isn't here: the land is then plain green)
function grassTexture(atlas, { u0, u1, v0, v1 }) {
  const img = atlas.image;
  if (!img?.width) return null;
  const x = Math.round(u0 * img.width),
    y = Math.round((1 - v1) * img.height),
    w = Math.max(1, Math.round((u1 - u0) * img.width)),
    h = Math.max(1, Math.round((v1 - v0) * img.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  canvas.getContext("2d").drawImage(img, x, y, w, h, 0, 0, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter; // the town's pixels
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// TURNS pictures of the pine, side by side, seen exactly as the camera sees the forest: straight
// along VIEW. Lit by a fixed sun (the up faces as bright as the ground, the others darker), with how
// much each pixel faces up in its alpha. Returns the picture and where the card goes around the foot.
function photographPine(renderer, geometry, atlas) {
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(VIEW, -VIEW.y).normalize(); // the picture's up
  const right = new THREE.Vector3().crossVectors(VIEW, up);
  // the picture's frame: every turn of the pine fits it
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  let left = Infinity, rightX = -Infinity, bottom = Infinity, top = -Infinity;
  for (let t = 0; t < TURNS; t++) {
    const turn = new THREE.Matrix4().makeRotationY((t / TURNS) * Math.PI * 2);
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(turn);
      const a = v.dot(right), b = v.dot(up);
      left = Math.min(left, a), rightX = Math.max(rightX, a), bottom = Math.min(bottom, b), top = Math.max(top, b);
    }
  }
  const width = rightX - left,
    height = top - bottom;
  const W = Math.ceil(width * PX_PER_UNIT),
    Hpx = Math.ceil(height * PX_PER_UNIT);
  const target = new THREE.WebGLRenderTarget(W * TURNS, Hpx, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
    generateMipmaps: false,
    colorSpace: THREE.SRGBColorSpace,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, sun: { value: SUN } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN;
      void main() { vUv = uv; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sun; varying vec2 vUv; varying vec3 vN;
      void main() {
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        // up faces as bright as the ground under the same sun (0.4 + 0.73 * 0.82 = 1), the sides
        // darker, as the town's own pines look
        float light = 0.4 + 0.73 * max(dot(n, sun), 0.0);
        gl_FragColor = vec4(c.rgb * light, 0.5 + 0.5 * smoothstep(0.3, 0.7, n.y));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  const studio = new THREE.Scene();
  studio.add(mesh);
  const camera = new THREE.OrthographicCamera(left, rightX, top, bottom, 0.1, 200);
  camera.up.copy(up);
  camera.position.copy(VIEW).multiplyScalar(-100);
  camera.lookAt(0, 0, 0);
  // take them, leaving the renderer as it was
  const was = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), shadows: renderer.shadowMap.enabled };
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.setRenderTarget(target);
  renderer.clear();
  for (let t = 0; t < TURNS; t++) {
    mesh.rotation.y = (t / TURNS) * Math.PI * 2;
    target.viewport.set(t * W, 0, W, Hpx);
    renderer.setRenderTarget(target);
    renderer.render(studio, camera);
  }
  renderer.setRenderTarget(was.target);
  renderer.setClearColor(was.color, was.alpha);
  renderer.autoClear = was.autoClear;
  renderer.shadowMap.enabled = was.shadows;
  material.dispose();
  return { target, up, width, height, left, bottom };
}
