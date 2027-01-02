'use strict';
import * as THREE from 'three';

/* ============ Realistic 3D Game ============
   Everyday driving in a 3D neighbourhood: chase cam from behind,
   press E to get out and walk, get into any parked car.
   No nitro, no weapons — just driving, traffic and real crashes. */

const $ = id => document.getElementById(id);
const canvas = $('game');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/* ---------- renderer / scene ---------- */
const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); // phone / iPad
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isCoarse ? 1.25 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc7e8);
scene.fog = new THREE.Fog(0xa8c8e4, 130, 320);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);

const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6b7050, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(isCoarse ? 512 : 2048, isCoarse ? 512 : 2048);
sun.shadow.camera.left = -95; sun.shadow.camera.right = 95; // wide enough that the view never falls off the shadow edge (training ground / other cities)
sun.shadow.camera.top = 95; sun.shadow.camera.bottom = -95;
sun.shadow.camera.far = 340;
sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);

/* ---------- procedural dirty textures ---------- */
function canvasTexture(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function speckle(g, s, n, colors, rMin, rMax) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(colors);
    const r = rand(rMin, rMax);
    g.beginPath(); g.arc(rand(0, s), rand(0, s), r, 0, 7); g.fill();
  }
}
const asphaltTex = canvasTexture(256, (g, s) => {
  g.fillStyle = '#43464a'; g.fillRect(0, 0, s, s);
  speckle(g, s, 2600, ['#3a3d41', '#4d5054', '#55585c', '#33363a'], 0.6, 2.2);
  speckle(g, s, 26, ['#2e3033', '#383b3f'], 6, 18);           // patches / oil
  g.strokeStyle = 'rgba(20,20,22,.55)'; g.lineWidth = 1.4;    // cracks
  for (let i = 0; i < 7; i++) {
    g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y);
    for (let j = 0; j < 6; j++) { x += rand(-34, 34); y += rand(-20, 20); g.lineTo(x, y); }
    g.stroke();
  }
}, 40);
const grassTex = canvasTexture(256, (g, s) => {
  g.fillStyle = '#5d7a3c'; g.fillRect(0, 0, s, s);
  speckle(g, s, 3200, ['#4f6c33', '#6a8a46', '#59763a', '#7a8a48', '#8a7a4a'], 1, 5);
  speckle(g, s, 60, ['#77683e', '#6b5d38'], 4, 12);           // dry dirty patches
}, 55);
const concreteTex = canvasTexture(256, (g, s) => {
  g.fillStyle = '#a9a8a2'; g.fillRect(0, 0, s, s);
  speckle(g, s, 1600, ['#9b9a94', '#b5b4ae', '#8f8e88'], 0.6, 2);
  g.strokeStyle = 'rgba(90,90,86,.6)'; g.lineWidth = 2;
  g.strokeRect(1, 1, s - 2, s - 2);
  g.beginPath(); g.moveTo(rand(0, s), 0); g.lineTo(rand(0, s), s); g.stroke();
}, 30);
const dirtTex = canvasTexture(256, (g, s) => {
  g.fillStyle = '#7d6647'; g.fillRect(0, 0, s, s);
  speckle(g, s, 2200, ['#6d583c', '#8d7552', '#99805c', '#5f4c33'], 1, 5);
}, 20);

/* ---------- materials ---------- */
const M = {
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.95 }),
  concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 1 }),
  dirt: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1 }),
  whitePaint: new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.8 }),
  yellowPaint: new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4c2e, roughness: 1 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.6, metalness: 0.5 }),
  hedge: new THREE.MeshStandardMaterial({ color: 0x41662f, roughness: 1 }),
  pole: new THREE.MeshStandardMaterial({ color: 0x565d63, roughness: 0.5, metalness: 0.6 }),
};

/* ---------- world layout ---------- */
const WORLD = 252;                       // half-size of the ginormous city
const ROADS = [-210, -150, -90, -30, 30, 90, 150, 210]; // road centre lines (x and z)
const COUNTRY2_OX = 700;                 // second country sits 700m east across the ocean
const WATER_CX = 420, WATER_CZ = 180, WATER_HALF = 124; // the Water City: a floating platform city in the south-east ocean
const TRAIN_CX = 0, TRAIN_CZ = -293; // 🎓 Driving School training ground: a cone-course platform in the north ocean (no city, no traffic)
const bridges = []; // [0]=home causeway, [1]=country-2 bridge — bomb either one and it COLLAPSES into the sea
function regionOx(x) { return x > 560 ? COUNTRY2_OX : (x > 340 ? WATER_CX : 0); }
const BRIDGE2 = { ax: 536, az: 184, bx: 614, bz: 128 }; // Water City east edge -> country-2 south-west shore
function bridge2Frame(x, z) {
  const dx = BRIDGE2.bx - BRIDGE2.ax, dz = BRIDGE2.bz - BRIDGE2.az, L = Math.hypot(dx, dz);
  const ux = dx / L, uz = dz / L, rx = x - BRIDGE2.ax, rz = z - BRIDGE2.az;
  return [rx * ux + rz * uz, -rx * uz + rz * ux, L];
}
function onBridge2(x, z, hw = 8) { const [al, pe, L] = bridge2Frame(x, z); return al > -5 && al < L + 5 && Math.abs(pe) < hw; }
function clampToCountry(pos) {
  // no invisible walls: you can drive/walk out into the ocean in any direction
  pos.x = clamp(pos.x, -340, 1020);
  pos.z = clamp(pos.z, -340, 340);
}
function waterDepth(x, z) {
  // how deep the water is here (0 on land, up to 2.4m out at sea, deepening past every shoreline)
  if (Math.abs(x - WATER_CX) < WATER_HALF + 2 && Math.abs(z - WATER_CZ) < WATER_HALF + 2) return 0; // Water City deck is dry
  if (Math.abs(x - TRAIN_CX) < 94 && z > -339 && z < -249) return 0; // Driving School training deck is dry
  if (x > COUNTRY2_OX + 84 && x < COUNTRY2_OX + 216 && z > -34 && z < 34) return 0; // country-2 airport grounds (runway/apron) are solid — planes land ON them, never fall through
  if (x > 158 && x < 182 && z > -64 && z < 64) return 0; // home runway is solid too
  if (x > 244 && x < 304 && z > WATER_CZ - 8 && z < WATER_CZ + 8 && !(bridges[0] && bridges[0].collapsed)) return 0; // causeway (unless collapsed!)
  if (onBridge2(x, z, 8) && !(bridges[1] && bridges[1].collapsed)) return 0; // Water City -> country-2 bridge (unless collapsed!)
  if (x < 380) {
    if (x > 34 && x < 56 && z < 0 && z >= -262) return 0; // mountain pass land stays dry
    let d = 0;
    if (z > 246) d = Math.max(d, clamp((z - 246) / 10, 0, 1) * 2.4);
    d = Math.max(d, clamp((Math.max(Math.abs(x), Math.abs(z)) - WORLD) / 10, 0, 1) * 2.4);
    return d;
  }
  let d = 0;
  if (z > 128) d = Math.max(d, clamp((z - 128) / 10, 0, 1) * 2.4);
  d = Math.max(d, clamp((Math.max(Math.abs(x - COUNTRY2_OX), Math.abs(z)) - 132) / 10, 0, 1) * 2.4);
  return d;
}
const ROAD_W = 14;
const houseColliders = [];               // wall segments {minX,maxX,minZ,maxZ, name}
const houseBounds = [];                  // whole-house footprints (minimap / inside checks)
const circleColliders = [];              // {x,z,r,name,disabled?}
const pickables = [];                    // bins/cones/hydrants you can pick up with J and throw
const trafficCars = [];
const parkedCars = [];
const pedestrians = [];
const clouds = [];

function onRoad(x, z) {
  if (onBridge2(x, z, 8) && !(bridges[1] && bridges[1].collapsed)) return true; // bridge to country 2
  { const [al, pe, L] = bridge2Frame(x, z); if (al > L - 5 && al < L + 42 && Math.abs(pe) < 8) return true; } // paved landing road into country 2
  if (x > 500 && x < 552 && Math.abs(z - (WATER_CZ + 4)) < 8) return true; // deck connector road to the country-2 bridge
  if (x > 200 && x < 304 && Math.abs(z - WATER_CZ) < ROAD_W / 2 + 1 && (x < 245 || !(bridges[0] && bridges[0].collapsed))) return true; // bridge approach road + causeway (collapsed span is sea now)
  const ox = regionOx(x);
  if (ox === WATER_CX) {
    const lines = [-90, -30, 30, 90];
    return lines.some(r => Math.abs((x - ox) - r) < ROAD_W / 2 + 1) || lines.some(r => Math.abs((z - WATER_CZ) - r) < ROAD_W / 2 + 1);
  }
  if (ox) return [-60, 0, 60].some(r => Math.abs((x - ox) - r) < ROAD_W / 2 + 1) || [-60, 0, 60].some(r => Math.abs(z - r) < ROAD_W / 2 + 1);
  return ROADS.some(r => Math.abs(x - r) < ROAD_W / 2 + 1) || ROADS.some(r => Math.abs(z - r) < ROAD_W / 2 + 1);
}
function onSidewalk(x, z) {
  if (onBridge2(x, z, 10.5) && !(bridges[1] && bridges[1].collapsed)) return true;
  { const [al, pe, L] = bridge2Frame(x, z); if (al > L - 5 && al < L + 42 && Math.abs(pe) < 10.5) return true; }
  if (x > 500 && x < 552 && Math.abs(z - (WATER_CZ + 4)) < 10.5) return true;
  if (x > 200 && x < 304 && Math.abs(z - WATER_CZ) < ROAD_W / 2 + 3.2) return true;
  const ox = regionOx(x);
  if (ox === WATER_CX) {
    const lines = [-90, -30, 30, 90];
    return lines.some(r => Math.abs((x - ox) - r) < ROAD_W / 2 + 3.2) || lines.some(r => Math.abs((z - WATER_CZ) - r) < ROAD_W / 2 + 3.2);
  }
  if (ox) return [-60, 0, 60].some(r => Math.abs((x - ox) - r) < ROAD_W / 2 + 3.2) || [-60, 0, 60].some(r => Math.abs(z - r) < ROAD_W / 2 + 3.2);
  return ROADS.some(r => Math.abs(x - r) < ROAD_W / 2 + 3.2 || Math.abs(z - r) < ROAD_W / 2 + 3.2);
}
function box(w, h, d, mat, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

/* ground */
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 2, WORLD * 2), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  // a dirt lot in one corner — the "dirty" bit
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), M.dirt);
  dirt.rotation.x = -Math.PI / 2; dirt.position.set(-230, 0.02, 230); dirt.receiveShadow = true;
  scene.add(dirt);
}

/* roads + sidewalks + markings */
{
  const roadGeo = new THREE.PlaneGeometry(ROAD_W, WORLD * 2);
  for (const r of ROADS) {
    for (const vertical of [true, false]) {
      const road = new THREE.Mesh(roadGeo, M.asphalt);
      road.rotation.x = -Math.PI / 2;
      if (vertical) road.position.set(r, 0.03, 0); else { road.rotation.z = Math.PI / 2; road.position.set(0, 0.03, r); }
      road.receiveShadow = true; scene.add(road);
      // sidewalks both sides
      for (const side of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(3, WORLD * 2), M.concrete);
        sw.rotation.x = -Math.PI / 2;
        if (vertical) { sw.rotation.z = 0; sw.position.set(r + side * (ROAD_W / 2 + 1.5), 0.045, 0); }
        else { sw.rotation.z = Math.PI / 2; sw.position.set(0, 0.045, r + side * (ROAD_W / 2 + 1.5)); }
        sw.receiveShadow = true; scene.add(sw);
      }
    }
  }
  // centre dashed lines, crosswalks, potholes & oil stains
  const dashGeo = new THREE.PlaneGeometry(0.28, 3);
  const dashMat = M.whitePaint;
  for (const r of ROADS) for (let p = -WORLD + 4; p < WORLD - 4; p += 7) {
    if (ROADS.some(o => Math.abs(p - o) < 11)) continue;
    const d1 = new THREE.Mesh(dashGeo, dashMat);
    d1.rotation.x = -Math.PI / 2; d1.position.set(r, 0.06, p); scene.add(d1);
    const d2 = new THREE.Mesh(dashGeo, M.yellowPaint);
    d2.rotation.x = -Math.PI / 2; d2.rotation.z = Math.PI / 2; d2.position.set(p, 0.06, r); scene.add(d2);
  }
  for (const rx of ROADS) for (const rz of ROADS) {
    for (let i = -2; i <= 2; i++) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 4.6), dashMat);
      cw.rotation.x = -Math.PI / 2; cw.position.set(rx + i * 1.7, 0.055, rz - ROAD_W / 2 - 1.4); scene.add(cw);
      const cw2 = cw.clone(); cw2.position.set(rx - ROAD_W / 2 - 1.4, 0.055, rz + i * 1.7); cw2.rotation.z = Math.PI / 2; scene.add(cw2);
    }
  }
  const stainMat = new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.4, transparent: true, opacity: 0.75 });
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x7fa8c8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 46; i++) {
    const onX = pick(ROADS), along = rand(-WORLD + 8, WORLD - 8), lane = rand(-5, 5);
    const s = new THREE.Mesh(new THREE.CircleGeometry(rand(0.6, 1.9), 10), Math.random() < 0.4 ? puddleMat : stainMat);
    s.rotation.x = -Math.PI / 2; s.scale.y = rand(0.5, 1);
    if (Math.random() < 0.5) s.position.set(onX + lane, 0.05, along); else s.position.set(along, 0.05, onX + lane);
    s.receiveShadow = true; scene.add(s);
  }
}

/* ---------- houses ---------- */
const housePalettes = [
  { wall: 0xd8c9a8, roof: 0x6e4a3a }, { wall: 0xb9c4c9, roof: 0x4c4f55 },
  { wall: 0xc9a689, roof: 0x75503c }, { wall: 0xd3d8c2, roof: 0x5c6152 },
  { wall: 0xe0d6c8, roof: 0x8a4a3c }, { wall: 0xaeb8a4, roof: 0x4a3f38 },
  { wall: 0xcfb8b0, roof: 0x5d4a52 }, { wall: 0xe3ddcf, roof: 0x71584a },
];
const windowMat = new THREE.MeshStandardMaterial({ color: 0x2c3e4f, roughness: 0.15, metalness: 0.4 });
const windowLitMat = new THREE.MeshStandardMaterial({ color: 0x8a6f3a, emissive: 0xffb85c, emissiveIntensity: 0.7, roughness: 0.3 });

function pitchedRoof(w, d, h, mat) {
  // triangular prism: ridge along x
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = Math.PI / 2;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function makeHouse(x, z, faceAngle, palette) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.95 });
  const W = rand(9.5, 12.5), D = rand(7.5, 9.5), H = rand(3.2, 4.4);
  // hollow walls so you can actually walk inside (front = +Z, door gap at -W/4)
  const T = 0.25, doorX = -W / 4, doorW = 1.55;
  const wallSeg = (cx, cz, sw, sd) => g.add(box(sw, H, sd, wallMat, cx, H / 2, cz));
  wallSeg(0, -D / 2 + T / 2, W, T);                                   // back wall
  wallSeg(-W / 2 + T / 2, 0, T, D);                                   // left wall
  wallSeg(W / 2 - T / 2, 0, T, D);                                    // right wall
  const fLeftW = (doorX - doorW / 2) - (-W / 2);
  const fRightW = (W / 2) - (doorX + doorW / 2);
  wallSeg(-W / 2 + fLeftW / 2, D / 2 - T / 2, fLeftW, T);             // front wall, left of door
  wallSeg(doorX + doorW / 2 + fRightW / 2, D / 2 - T / 2, fRightW, T); // front wall, right of door
  g.add(box(doorW, H - 2.35, T, wallMat, doorX, 2.35 + (H - 2.35) / 2, D / 2 - T / 2)); // lintel over door
  // wooden floor + ceiling inside — interiors are grouped so they only render when you're near (performance)
  const interior = new THREE.Group(); g.add(interior);
  const floorMat = new THREE.MeshStandardMaterial({ color: pick([0x9a7648, 0x8a6540, 0xa8825a]), roughness: 0.85 });
  const floor = box(W - 0.3, 0.1, D - 0.3, floorMat, 0, 0.05, 0, false); interior.add(floor);
  interior.add(box(W - 0.3, 0.12, D - 0.3, new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 1 }), 0, H - 0.06, 0, false));
  const roof = pitchedRoof(W + 0.9, D + 1.1, rand(1.9, 2.7), roofMat);
  roof.position.y = H; g.add(roof);
  // chimney
  g.add(box(0.8, 1.8, 0.8, new THREE.MeshStandardMaterial({ color: 0x9a6a58, roughness: 1 }), rand(-W / 4, W / 4), H + 1.6, 0));
  // front door on a hinge — swings open when you walk up on foot (front = +Z local)
  const doorMat = new THREE.MeshStandardMaterial({ color: pick([0x6b3a2a, 0x2f4a3a, 0x3a3a44, 0x7a2e2e]), roughness: 0.7 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(doorX - doorW / 2, 0, D / 2);
  const doorMesh = box(doorW, 2.3, 0.09, doorMat, doorW / 2, 1.15, 0);
  doorPivot.add(doorMesh);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), M.darkMetal);
  knob.position.set(doorW - 0.18, 1.05, 0.1); doorPivot.add(knob);
  g.add(doorPivot);
  let doorOpenAmt = 0;
  const porch = box(3.4, 0.18, 1.6, M.concrete, -W / 4, 0.09, D / 2 + 0.9); g.add(porch);
  const porchRoof = box(3.6, 0.12, 1.8, roofMat, -W / 4, 2.55, D / 2 + 0.85); porchRoof.rotation.x = 0.16; g.add(porchRoof);
  // garage door to one side with panel lines
  const garageMat = new THREE.MeshStandardMaterial({ color: 0xd9d9d6, roughness: 0.6, metalness: 0.2 });
  g.add(box(3.6, 2.4, 0.12, garageMat, W / 4, 1.25, D / 2 + 0.03));
  for (let i = 1; i < 4; i++) g.add(box(3.6, 0.06, 0.14, M.darkMetal, W / 4, i * 0.6, D / 2 + 0.04, false));
  // windows front + back + sides
  const winGeo = new THREE.BoxGeometry(1.3, 1.3, 0.1);
  const addWin = (wx, wy, wz, ry) => {
    const w = new THREE.Mesh(winGeo, Math.random() < 0.35 ? windowLitMat : windowMat);
    w.position.set(wx, wy, wz); w.rotation.y = ry; g.add(w);
    const frame = box(1.5, 1.5, 0.06, M.whitePaint, wx, wy, wz, false);
    frame.rotation.y = ry; frame.position.add(new THREE.Vector3(0, 0, 0));
    // frame slightly behind glass relative to facing dir — offset inward
    frame.translateZ(-0.03); g.add(frame);
  };
  addWin(-W / 2 + 1.4, 2.1, D / 2 + 0.05, 0);
  addWin(W / 2 - 1.4, 2.1, D / 2 + 0.05, 0);
  addWin(0, 2.1, -D / 2 - 0.05, Math.PI);
  addWin(-W / 2 - 0.05, 2.0, 0, -Math.PI / 2);
  addWin(W / 2 + 0.05, 2.0, 0, Math.PI / 2);
  if (H > 3.9) { addWin(-1.5, H - 0.9, D / 2 + 0.05, 0); addWin(1.5, H - 0.9, D / 2 + 0.05, 0); }
  // --- interior: kitchen, dining table, sofa+TV, bed, shelf, lamp ---
  const furnitureLocal = [];
  const addFurn = (lx, lz, r) => furnitureLocal.push({ lx, lz, r });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5a38, roughness: 0.85 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: pick([0x7a4a3a, 0x3a5a74, 0x5a6b4a, 0x8a7a5a]), roughness: 1 });
  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), new THREE.MeshStandardMaterial({ color: pick([0x8a3232, 0x32486e, 0x6e5a32]), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(W / 4, 0.11, 0.35); rug.receiveShadow = true; interior.add(rug);
  // kitchen counter + fridge along the back wall
  interior.add(box(3.4, 0.9, 0.7, new THREE.MeshStandardMaterial({ color: 0x9aa08e, roughness: 0.7 }), -W / 4, 0.45, -D / 2 + 0.62, false));
  interior.add(box(3.55, 0.07, 0.82, new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.4 }), -W / 4, 0.94, -D / 2 + 0.62, false));
  interior.add(box(0.95, 1.9, 0.8, new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.35, metalness: 0.5 }), -W / 2 + 0.85, 0.95, -D / 2 + 0.68, false));
  addFurn(-W / 4 - 0.9, -D / 2 + 0.62, 0.9); addFurn(-W / 4 + 0.9, -D / 2 + 0.62, 0.9); addFurn(-W / 2 + 0.85, -D / 2 + 0.68, 0.7);
  // dining table + chairs
  interior.add(box(1.9, 0.08, 1.05, woodMat, -0.8, 0.74, 0.7, false));
  interior.add(box(0.2, 0.7, 0.2, woodMat, -0.8, 0.37, 0.7, false));
  for (const s of [-1, 1]) {
    interior.add(box(0.52, 0.06, 0.5, woodMat, -0.8, 0.47, 0.7 + s * 0.85, false));
    interior.add(box(0.52, 0.55, 0.07, woodMat, -0.8, 0.78, 0.7 + s * 1.08, false));
  }
  addFurn(-0.8, 0.7, 1.05);
  // sofa facing the TV
  const sofaX = W / 4, sofaZ = 1.15;
  interior.add(box(2.5, 0.55, 0.95, fabricMat, sofaX, 0.42, sofaZ, false));
  interior.add(box(2.5, 0.85, 0.22, fabricMat, sofaX, 0.86, sofaZ + 0.42, false));
  for (const s of [-1, 1]) interior.add(box(0.24, 0.62, 0.95, fabricMat, sofaX + s * 1.16, 0.66, sofaZ, false));
  addFurn(sofaX, sofaZ, 1.45);
  // coffee table + TV stand with a glowing screen
  interior.add(box(1.35, 0.07, 0.62, woodMat, sofaX, 0.42, sofaZ - 1.25, false));
  interior.add(box(1.9, 0.55, 0.45, woodMat, sofaX, 0.28, -D / 2 + 0.5, false));
  const tvScreen = box(1.7, 0.95, 0.06, new THREE.MeshStandardMaterial({ color: 0x24384c, emissive: pick([0x3a6ea8, 0xa85a3a, 0x4a8a6a]), emissiveIntensity: 0.9, roughness: 0.3 }), sofaX, 1.18, -D / 2 + 0.55, false);
  interior.add(tvScreen);
  addFurn(sofaX, sofaZ - 1.25, 0.75); addFurn(sofaX, -D / 2 + 0.5, 1.1);
  // bed with blanket + pillow
  const bedX = -W / 2 + 1.3, bedZ = 1.25;
  interior.add(box(1.7, 0.35, 2.25, woodMat, bedX, 0.2, bedZ, false));
  interior.add(box(1.55, 0.28, 2.05, new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 1 }), bedX, 0.5, bedZ, false));
  interior.add(box(1.6, 0.1, 1.35, new THREE.MeshStandardMaterial({ color: pick([0x5a7a9e, 0x9e5a5a, 0x6b8a5a]), roughness: 1 }), bedX, 0.66, bedZ + 0.32, false));
  interior.add(box(0.95, 0.13, 0.45, M.whitePaint, bedX, 0.67, bedZ - 0.72, false));
  interior.add(box(1.7, 0.95, 0.1, woodMat, bedX, 0.68, bedZ - 1.16, false));
  addFurn(bedX, bedZ, 1.3);
  // bookshelf on the right wall + floor lamp + plant by the door
  interior.add(box(0.38, 1.95, 2.3, woodMat, W / 2 - 0.42, 0.98, -1.1, false));
  for (let i = 0; i < 3; i++) interior.add(box(0.1, 0.34, 2.0, new THREE.MeshStandardMaterial({ color: pick([0x8a4a3a, 0x3a5a8a, 0x6b7a4a, 0xb08a3a]), roughness: 0.9 }), W / 2 - 0.66, 0.55 + i * 0.55, -1.1, false));
  addFurn(W / 2 - 0.42, -1.1, 1.15);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.6, 8), M.darkMetal);
  lampPole.position.set(sofaX + 1.75, 0.8, sofaZ + 0.5); interior.add(lampPole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0xf0dfba, emissive: 0xffc978, emissiveIntensity: 0.8 }));
  shade.position.set(sofaX + 1.75, 1.68, sofaZ + 0.5); interior.add(shade);
  addFurn(sofaX + 1.75, sofaZ + 0.5, 0.35);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 9), new THREE.MeshStandardMaterial({ color: 0xa85f3c, roughness: 1 }));
  pot.position.set(doorX + 1.5, 0.21, D / 2 - 0.85); interior.add(pot);
  const plantTop = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7), M.hedge);
  plantTop.position.set(doorX + 1.5, 0.85, D / 2 - 0.85); interior.add(plantTop);
  addFurn(doorX + 1.5, D / 2 - 0.85, 0.45);
  // warm light, switched on only when you're inside
  const insideLight = new THREE.PointLight(0xffd9a0, 0, 14, 1.5);
  insideLight.position.set(0, 2.7, 0); interior.add(insideLight);

  // bushes + mailbox + trash bin
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(rand(0.5, 0.85), 8, 6), M.hedge);
    b.scale.y = 0.7; b.position.set(rand(-W / 2 + 1, W / 2 - 1), 0.4, D / 2 + rand(0.5, 1.1));
    b.castShadow = true; g.add(b);
  }
  const bin = box(0.62, 1.05, 0.62, new THREE.MeshStandardMaterial({ color: pick([0x3f6b4f, 0x39506e, 0x707478]), roughness: 0.8 }), W / 2 - 1.2, 0.53, D / 2 + 1.1);
  g.add(bin);

  g.position.set(x, 0, z);
  g.rotation.y = faceAngle;
  scene.add(g);

  // driveway from porch toward the street (world-aligned, along facing)
  const fwd = new THREE.Vector3(Math.sin(faceAngle), 0, Math.cos(faceAngle));
  const driveLen = 9;
  const drive = new THREE.Mesh(new THREE.PlaneGeometry(3.4, driveLen), M.concrete);
  drive.rotation.x = -Math.PI / 2; drive.rotation.z = -faceAngle;
  const dc = new THREE.Vector3(x, 0, z).addScaledVector(fwd, D / 2 + driveLen / 2);
  drive.position.set(dc.x, 0.04, dc.z); drive.receiveShadow = true;
  scene.add(drive);

  // colliders: individual wall segments (gap at the door) + furniture circles
  const alongX = Math.abs(Math.sin(faceAngle)) > 0.5;
  const cosF = Math.cos(faceAngle), sinF = Math.sin(faceAngle);
  const toWorld = (lx, lz) => ({ x: x + lx * cosF + lz * sinF, z: z - lx * sinF + lz * cosF });
  const lotWallCols = [], lotFurnCols = [];
  const addWallCollider = (cx, cz, sw, sd) => {
    const c = toWorld(cx, cz);
    const w2 = (alongX ? sd : sw) / 2 + 0.18, d2 = (alongX ? sw : sd) / 2 + 0.18;
    const col = { minX: c.x - w2, maxX: c.x + w2, minZ: c.z - d2, maxZ: c.z + d2, name: 'a house' };
    houseColliders.push(col); lotWallCols.push(col);
  };
  addWallCollider(0, -D / 2 + T / 2, W, T);
  addWallCollider(-W / 2 + T / 2, 0, T, D);
  addWallCollider(W / 2 - T / 2, 0, T, D);
  addWallCollider(-W / 2 + fLeftW / 2, D / 2 - T / 2, fLeftW, T);
  addWallCollider(doorX + doorW / 2 + fRightW / 2, D / 2 - T / 2, fRightW, T);
  for (const f of furnitureLocal) {
    const c = toWorld(f.lx, f.lz);
    const fc = { x: c.x, z: c.z, r: f.r, name: 'furniture' };
    circleColliders.push(fc); lotFurnCols.push(fc);
  }
  { const bc = toWorld(W / 2 - 1.2, D / 2 + 1.1); pickables.push({ obj: bin, x: bc.x, z: bc.z, kind: 'garbage can', landY: 0.53, vel: new THREE.Vector3(), carried: false, flying: false, col: null }); }
  const doorWorld = toWorld(doorX, D / 2 + 0.4);
  const hw = (alongX ? D : W) / 2 + 0.05, hd = (alongX ? W : D) / 2 + 0.05; // exact footprint
  const bounds = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
  houseBounds.push(bounds);

  return {
    x, z, faceAngle, D, group: g, destroyed: false, rubble: null, wallCols: lotWallCols, furnCols: lotFurnCols,
    door: doorWorld, doorPivot, insideLight, bounds, doorManual: false, interior,
    getDoorOpen: () => doorOpenAmt,
    setDoorOpen: v => { doorOpenAmt = v; doorPivot.rotation.y = v * 1.85; },
  };
}

const houseLots = [];
for (const bx of [-180, -120, -60, 0, 60, 120, 180]) for (const bz of [-180, -120, -60, 0, 60, 120, 180]) {
  const lots = [
    { x: bx - 12, z: bz - 12, face: Math.PI },   // face -Z street
    { x: bx + 12, z: bz - 12, face: Math.PI },
    { x: bx - 12, z: bz + 12, face: 0 },         // face +Z street
    { x: bx + 12, z: bz + 12, face: 0 },
  ];
  for (const lot of lots) {
    if (lot.z < -180) continue; // north edge is mountains, no houses
    if (lot.x > 140 && lot.z > -75 && lot.z < 75) continue; // airport grounds stay clear
    houseLots.push(makeHouse(lot.x, lot.z, lot.face, pick(housePalettes)));
  }
}
/* a few houses along the outer streets */
for (const [x, z, f] of [[-104, -62, Math.PI / 2], [-104, 2, Math.PI / 2], [-104, 64, Math.PI / 2],
                        [104, -62, -Math.PI / 2], [104, 2, -Math.PI / 2], [104, 64, -Math.PI / 2],
                        [-62, -104, Math.PI], [2, -104, Math.PI], [64, -104, Math.PI],
                        [-62, 104, Math.PI], [2, 104, Math.PI], [64, 104, Math.PI]]) {
  houseLots.push(makeHouse(x, z, f, pick(housePalettes)));
}

/* fences around back gardens (simple rails, collidable posts lines) */
function fenceRun(x1, z1, x2, z2) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const ang = Math.atan2(x2 - x1, z2 - z1);
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a6f4d, roughness: 1 });
  for (let i = 0; i <= len; i += 1.6) {
    const t = i / len;
    g.add(box(0.14, 1.05, 0.14, mat, lerp(x1, x2, t), 0.52, lerp(z1, z2, t)));
  }
  for (const h of [0.35, 0.8]) {
    const rail = box(0.08, 0.12, len, mat, (x1 + x2) / 2, h, (z1 + z2) / 2, false);
    rail.rotation.y = ang; g.add(rail);
  }
  scene.add(g);
  // collider as segments of circles
  const n = Math.ceil(len / 2.2);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    circleColliders.push({ x: lerp(x1, x2, t), z: lerp(z1, z2, t), r: 0.55, name: 'a fence' });
  }
}
fenceRun(-22, 18, 22, 18); fenceRun(-82, 42, -38, 42); fenceRun(38, 82, 82, 82);
fenceRun(-42, -82, -42, -38); fenceRun(82, 38, 82, 82);

/* ---------- trees, lamps, signs, hydrants, cones ---------- */
// keep street furniture out of the roadway (incl. intersections & country 2)
function clearOfRoads(x, z, margin = 2) {
  const half = ROAD_W / 2 + margin;
  if (x < 380) {
    for (const r of ROADS) if (Math.abs(x - r) < half || Math.abs(z - r) < half) return false;
  } else {
    for (const r of [-60, 0, 60]) if (Math.abs(x - (COUNTRY2_OX + r)) < half || Math.abs(z - r) < half) return false;
  }
  return true;
}
function makeTree(x, z, autumn = false) {
  if (!clearOfRoads(x, z, 2)) return;
  const g = new THREE.Group();
  const trunkH = rand(1.8, 2.8);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, trunkH, 7), M.trunk);
  trunk.position.y = trunkH / 2; trunk.castShadow = true; g.add(trunk);
  const greens = autumn ? [0xb56a32, 0xc9853a, 0x9a5a2e] : [0x4a7038, 0x557c40, 0x3d6030];
  const leafMat = new THREE.MeshStandardMaterial({ color: pick(greens), roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rand(1.3, 2.1), 9, 7), leafMat);
    s.position.set(rand(-0.9, 0.9), trunkH + rand(0.9, 1.9), rand(-0.9, 0.9));
    s.castShadow = true; g.add(s);
  }
  g.position.set(x, 0, z); scene.add(g);
  circleColliders.push({ x, z, r: 0.55, name: 'a tree' });
}
for (const r of ROADS) for (let p = -WORLD + 10; p < WORLD - 6; p += rand(13, 22)) {
  const side = Math.random() < 0.5 ? -1 : 1;
  if (Math.random() < 0.55) makeTree(r + side * (ROAD_W / 2 + 4.6), p + rand(-2, 2), Math.random() < 0.22);
  if (Math.random() < 0.45) makeTree(p + rand(-2, 2), r + side * (ROAD_W / 2 + 4.6), Math.random() < 0.22);
}
for (const lot of houseLots) if (Math.random() < 0.7) makeTree(lot.x + rand(-9, 9), lot.z + rand(-11, -7), Math.random() < 0.2);
for (let i = 0; i < 7; i++) makeTree(rand(-244, -224), rand(224, 244), Math.random() < 0.3); // dirt lot scrub

const trafficLights = [];
const intersections = []; // {x,z,off} — traffic cars stop at red lights here
function signalState(off, axis) {
  // 12s cycle: NS green 0-5, NS amber 5-6, EW green 6-11, EW amber 11-12
  const t = (((elapsed || 0) + off) % 12 + 12) % 12;
  if (axis === 'NS') return t < 5 ? 'green' : t < 6 ? 'amber' : 'red';
  return t >= 6 && t < 11 ? 'green' : t >= 11 ? 'amber' : 'red';
}
function makeLamp(x, z, ry) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 8), M.pole);
  pole.position.y = 2.7; pole.castShadow = true; g.add(pole);
  const arm = box(0.09, 0.09, 1.7, M.pole, 0, 5.3, 0.8); g.add(arm);
  const head = box(0.34, 0.14, 0.8, new THREE.MeshStandardMaterial({ color: 0xdad4b8, emissive: 0x77683c, emissiveIntensity: 0.25 }), 0, 5.22, 1.55);
  g.add(head);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  circleColliders.push({ x, z, r: 0.35, name: 'a street lamp' });
}
function makeTrafficLight(x, z, ry, phase) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.6, 8), M.pole);
  pole.position.y = 2.3; pole.castShadow = true; g.add(pole);
  const boxM = box(0.42, 1.15, 0.3, new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.6 }), 0, 4.2, 0);
  g.add(boxM);
  const cols = [0xff3b30, 0xffcc02, 0x2ecc71];
  const lamps = cols.map((c, i) => {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15 }));
    lamp.position.set(0, 4.58 - i * 0.36, 0.17); g.add(lamp);
    return lamp;
  });
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  circleColliders.push({ x, z, r: 0.35, name: 'a traffic light' });
  trafficLights.push({ lamps, off: phase, axis: Math.abs(ry - Math.PI / 2) < 0.1 ? 'EW' : 'NS' });
}
for (const rx of ROADS) for (const rz of ROADS) {
  makeLamp(rx + 8.4, rz + 8.4, Math.PI);
  makeLamp(rx - 8.4, rz - 8.4, 0);
  const off = (((rx + rz) / 60) % 12 + 12) % 12;
  intersections.push({ x: rx, z: rz, off });
  makeTrafficLight(rx + 8.2, rz - 8.2, Math.PI / 2, off);
  makeTrafficLight(rx - 8.2, rz + 8.2, -Math.PI / 2, off);
}
for (let i = 0; i < 8; i++) { // hydrants + mailboxes (on the sidewalk, never in the road)
  const r = pick(ROADS), side = pick([-1, 1]);
  let along = rand(-100, 100), tries = 0;
  while (!clearOfRoads(r + side * 8.6, along, 1) && tries++ < 8) along = rand(-100, 100);
  const hyd = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: pick([0xc0392b, 0xd8b23a, 0x2e6da4]), roughness: 0.5, metalness: 0.3 });
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.66, 9), red); hb.position.y = 0.33; hb.castShadow = true; hyd.add(hb);
  const ht = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), red); ht.position.y = 0.68; hyd.add(ht);
  hyd.position.set(r + side * 8.6, 0, along); scene.add(hyd);
  const hydCol = { x: hyd.position.x, z: along, r: 0.4, name: 'a fire hydrant' };
  circleColliders.push(hydCol);
  pickables.push({ obj: hyd, x: hyd.position.x, z: along, kind: 'fire hydrant', landY: 0, vel: new THREE.Vector3(), carried: false, flying: false, col: hydCol });
}
/* roadworks cones on the dirt lot corner + one street */
function makeCone(x, z) {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 10),
    new THREE.MeshStandardMaterial({ color: 0xe0671e, roughness: 0.7 }));
  cone.position.y = 0.43; cone.castShadow = true; g.add(cone);
  g.add(box(0.62, 0.07, 0.62, cone.material, 0, 0.04, 0));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.2, 10), M.whitePaint);
  band.position.y = 0.45; g.add(band);
  g.position.set(x, 0, z); scene.add(g);
  const coneCol = { x, z, r: 0.4, name: 'a traffic cone' };
  circleColliders.push(coneCol);
  pickables.push({ obj: g, x, z, kind: 'traffic cone', landY: 0, vel: new THREE.Vector3(), carried: false, flying: false, col: coneCol });
}
for (let i = 0; i < 6; i++) makeCone(-88 + i * 2.2, 96 + rand(-1, 1));
for (let i = 0; i < 4; i++) makeCone(36, -44 + i * 2.4);
/* stop / speed signs */
function makeSign(x, z, ry, color, text) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), M.pole);
  pole.position.y = 1.45; pole.castShadow = true; g.add(pole);
  const tex = canvasTexture(128, (cg, s) => {
    cg.fillStyle = color; cg.fillRect(0, 0, s, s);
    cg.fillStyle = '#fff'; cg.font = `bold ${text.length > 3 ? 34 : 44}px sans-serif`;
    cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.fillText(text, s / 2, s / 2 + 2);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
  sign.position.y = 2.6; g.add(sign);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  circleColliders.push({ x, z, r: 0.3, name: 'a sign post' });
}
for (const r of ROADS) { makeSign(r + 9.5, r - 12, Math.PI, '#b11f24', 'STOP'); makeSign(r - 12, r + 9.5, Math.PI / 2, '#b11f24', 'STOP'); }
makeSign(16, -38, Math.PI, '#e8b820', '30');

/* clouds */
for (let i = 0; i < 10; i++) {
  const g = new THREE.Group();
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.9 });
  for (let j = 0; j < 4; j++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rand(3, 6), 8, 6), cm);
    s.scale.y = 0.42; s.position.set(j * rand(2.5, 4) - 5, rand(-0.4, 0.4), rand(-1.5, 1.5)); g.add(s);
  }
  g.position.set(rand(-220, 220), rand(42, 62), rand(-220, 220));
  scene.add(g); clouds.push(g);
}
/* ---------- weather (V cycles: Sunny → Cloudy → Rain → Snow → Fog) ---------- */
const WEATHERS = ['☀️ Sunny', '☁️ Cloudy', '🌧️ Rain', '❄️ Snow', '🌫️ Fog'];
let weatherIdx = 0, weatherGrip = 1, precipSpeed = 24;
const PRECIP_N = 900;
const precipGeo = new THREE.BufferGeometry();
{
  const arr = new Float32Array(PRECIP_N * 3);
  for (let i = 0; i < PRECIP_N; i++) {
    arr[i * 3] = rand(-38, 38); arr[i * 3 + 1] = rand(0, 30); arr[i * 3 + 2] = rand(-38, 38);
  }
  precipGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
const precipMat = new THREE.PointsMaterial({ color: 0xaebfd4, size: 0.14, transparent: true, opacity: 0.55 });
const precip = new THREE.Points(precipGeo, precipMat);
precip.frustumCulled = false;
precip.visible = false;
scene.add(precip);
let rainGain = null;
function startRainSound() {
  if (!audioCtx) return;
  if (!rainGain) {
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    rainGain = audioCtx.createGain(); rainGain.gain.value = 0;
    src.connect(f); f.connect(rainGain); rainGain.connect(audioCtx.destination); src.start();
  }
  rainGain.gain.setTargetAtTime(muted ? 0 : 0.045, audioCtx.currentTime, 0.4);
}
function stopRainSound() { if (rainGain && audioCtx) rainGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.3); }
function applyWeather() {
  const w = weatherIdx;
  clouds.forEach(c => c.traverse(o => { if (o.isMesh) o.material.color.set(w === 1 || w === 2 ? 0x9aa2ab : 0xffffff); }));
  M.grass.color.set(w === 3 ? 0xdfe8ee : 0xffffff);
  M.dirt.color.set(w === 3 ? 0xcdd6da : 0xffffff);
  M.concrete.color.set(w === 3 ? 0xd4dde2 : 0xffffff);
  M.asphalt.color.set(w === 2 ? 0x8b939c : w === 3 ? 0xaab4bc : 0xffffff);
  M.asphalt.roughness = w === 2 ? 0.35 : 0.95;
  weatherGrip = [1, 0.85, 0.55, 0.5, 0.9][w];
  precip.visible = (w === 2 || w === 3);
  if (w === 2) { precipMat.color.set(0xaebfd4); precipMat.size = 0.14; precipMat.opacity = 0.55; }
  if (w === 3) { precipMat.color.set(0xffffff); precipMat.size = 0.22; precipMat.opacity = 0.85; }
  precipSpeed = w === 2 ? 24 : 2.6;
  scene.background.set([0x9fc7e8, 0xaeb6bd, 0x7d8aa0, 0xc3ccd4, 0xc8cfd4][w]);
  scene.fog.color.copy(scene.background);
  scene.fog.near = [130, 80, 55, 60, 10][w];
  scene.fog.far = [320, 250, 190, 240, 68][w];
  sun.intensity = [2.0, 1.25, 0.75, 1.1, 0.9][w];
  hemi.intensity = [0.85, 0.95, 0.75, 1.0, 0.95][w];
  $('weatherVal').textContent = WEATHERS[w];
  if (w === 2) startRainSound(); else stopRainSound();
}
applyWeather();

/* no perimeter hedge — the land ends at the shoreline and the ocean is open (drive/wade in anywhere) */

/* ---------- cars (everyday vehicles) ---------- */
const CAR_TYPES = {
  sedan:  { label: 'Sedan', len: 4.6, wid: 1.85, h: 1.45, cabinH: 0.62, accel: 8.5, maxSpeed: 38, grip: 9 },
  hatch:  { label: 'Hatchback', len: 4.1, wid: 1.8, h: 1.5, cabinH: 0.66, accel: 7.5, maxSpeed: 34, grip: 9 },
  suv:    { label: 'SUV', len: 4.7, wid: 1.95, h: 1.85, cabinH: 0.95, accel: 7, maxSpeed: 36, grip: 8 },
  pickup: { label: 'Pickup truck', len: 5.1, wid: 1.95, h: 1.8, cabinH: 0.8, accel: 6.5, maxSpeed: 34, grip: 7.5 },
  van:    { label: 'Van', len: 4.9, wid: 1.95, h: 2.05, cabinH: 1.15, accel: 5.5, maxSpeed: 30, grip: 7 },
  taxi:   { label: 'Taxi', len: 4.6, wid: 1.85, h: 1.45, cabinH: 0.62, accel: 8, maxSpeed: 36, grip: 9 },
  police: { label: 'Police car', len: 4.7, wid: 1.9, h: 1.5, cabinH: 0.62, accel: 16, maxSpeed: 62, grip: 10 }, // super fast cruisers
  plane: { label: 'Airplane', len: 12, wid: 13, h: 3, cabinH: 0, accel: 10, maxSpeed: 65, grip: 0 },
  offroad: { label: 'Off-Road 4x4', len: 4.3, wid: 1.9, h: 2.0, cabinH: 0.55, accel: 9, maxSpeed: 36, grip: 9, offroadSpeed: 0.95, offroadDrag: 0.35 },
  boat: { label: 'Speedboat', len: 7.5, wid: 2.6, h: 1.8, cabinH: 0, accel: 15, maxSpeed: 38, grip: 6 },
  // 🛒 shop cars (buy with lesson money — faster/weirder than the everyday cars)
  buggy:    { label: 'Dune Buggy', len: 3.9, wid: 1.85, h: 1.6, cabinH: 0.55, accel: 18, maxSpeed: 55, grip: 14, offroadSpeed: 0.98, offroadDrag: 0.3 },
  rocket:   { label: 'Rocket Racer', len: 4.4, wid: 1.8, h: 1.25, cabinH: 0.5, accel: 22, maxSpeed: 68, grip: 11, downforce: 0.07 },
  monster:  { label: 'Monster Truck', len: 5.6, wid: 2.35, h: 2.5, cabinH: 1.0, accel: 16, maxSpeed: 52, grip: 12, offroadSpeed: 0.92, offroadDrag: 0.38 },
  limo:     { label: 'Stretch Limo', len: 9.5, wid: 2.0, h: 1.6, cabinH: 0.7, accel: 12, maxSpeed: 48, grip: 9 },
  supercar: { label: 'Hyperion GT', len: 4.6, wid: 2.0, h: 1.15, cabinH: 0.45, accel: 26, maxSpeed: 78, grip: 12.5, downforce: 0.09 },
};
// 🛒 494 generated shop cars (gen1..gen494): FIVE distinct body styles by price tier —
// ❤️ hatchback · 🚙 SUV · 🛻 pickup · 🚐 van · 🏎️ supercar — each tier shaped & trimmed
// differently, and inside every tier each car is a bit faster/pricier than the last.
const GEN_STYLES = [
  { id: 'hatch', name: 'Hatchback' }, { id: 'suv', name: 'SUV' }, { id: 'pickup', name: 'Pickup' },
  { id: 'van', name: 'Van' }, { id: 'supercar', name: 'Supercar' },
];
{
  for (let i = 1; i <= 494; i++) {
    const style = GEN_STYLES[Math.floor((i - 1) / 99)]; // 99 cars per style
    const within = ((i - 1) % 99) / 98; // 0..1 progress inside the tier
    const tier = Math.floor((i - 1) / 99);
    const b = CAR_TYPES[style.id];
    CAR_TYPES['gen' + i] = {
      label: 'Gen ' + i, style: style.id,
      len: b.len + within * 0.5, wid: b.wid + within * 0.1, h: b.h, cabinH: b.cabinH,
      accel: 9 + tier * 3 + within * 3.5, maxSpeed: 36 + tier * 7 + within * 8, grip: 9 + tier * 1.1 + within * 1.2,
      downforce: style.id === 'supercar' ? 0.04 + within * 0.06 : 0,
      ...(b.offroadSpeed ? { offroadSpeed: b.offroadSpeed, offroadDrag: b.offroadDrag } : {}),
    };
  }
}
const CAR_COLORS = [0xb8bcc2, 0xe8e6df, 0x2e2e33, 0x8a1f1f, 0x1f4d8a, 0x3a6b4f, 0x707a84, 0xd8b23a, 0x5a4632, 0x7a3a5c, 0x9aa2a8, 0x26436b];

function makeCarMesh(type, colorHex) {
  const spec = CAR_TYPES[type];
  const g = new THREE.Group();
  const effType = spec.style || type; // generated shop cars render as their tier's body style
  const paint = (type === 'supercar' || type === 'rocket' || type === 'limo' || effType === 'supercar')
    ? new THREE.MeshPhysicalMaterial({ color: colorHex, roughness: 0.28, metalness: 0.65, clearcoat: 1, clearcoatRoughness: 0.12 }) // ✨ showroom clearcoat shine on the fancy cars
    : new THREE.MeshStandardMaterial({ color: colorHex, roughness: (type === 'monster' || type === 'buggy') ? 0.5 : 0.32, metalness: (type === 'monster' || type === 'buggy') ? 0.3 : 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.7 });
  const L = spec.len, W = spec.wid;
  const bodyY = (effType === 'offroad' || effType === 'monster' || effType === 'buggy' || effType === 'suv' || effType === 'pickup') ? 0.88 : 0.62; // lifted stance for SUV/pickup/trucks
  const body = box(W, 0.62, L, paint, 0, bodyY, 0); g.add(body);
  // sloped hood + rear deck (front = +Z)
  const hood = box(W * 0.94, 0.16, L * 0.3, paint, 0, bodyY + 0.36, L * 0.33); hood.rotation.x = 0.1; g.add(hood);
  const deck = box(W * 0.94, 0.16, L * 0.2, paint, 0, bodyY + 0.36, -L * 0.38); deck.rotation.x = -0.08; g.add(deck);
  // cabin
  const cabinLen = (effType === 'van' ? L * 0.72 : effType === 'hatch' ? L * 0.52 : effType === 'supercar' ? L * 0.4 : L * 0.46);
  const cabinZ = (effType === 'van' ? -L * 0.06 : -L * 0.05);
  if (effType === 'offroad') {
    // open-top 4x4: windshield, seats and a roll cage instead of a glass cabin
    const shield = box(W * 0.82, spec.cabinH, 0.08, glass, 0, bodyY + 0.31 + spec.cabinH / 2, cabinZ + cabinLen / 2 - 0.12);
    shield.rotation.x = -0.22; g.add(shield);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2e2e33, roughness: 0.95 });
    for (const sx of [-1, 1]) {
      g.add(box(0.55, 0.14, 0.55, seatMat, sx * W * 0.22, bodyY + 0.42, cabinZ + 0.25, false));
      g.add(box(0.55, 0.6, 0.12, seatMat, sx * W * 0.22, bodyY + 0.72, cabinZ - 0.05, false));
    }
    const cageTopY = bodyY + 0.31 + spec.cabinH + 0.28;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(box(0.1, spec.cabinH + 0.3, 0.1, trim, sx * W * 0.42, bodyY + 0.31 + (spec.cabinH + 0.3) / 2, cabinZ + sz * cabinLen * 0.42, false));
    }
    g.add(box(W * 0.9, 0.09, 0.09, trim, 0, cageTopY, cabinZ + cabinLen * 0.42, false));
    g.add(box(W * 0.9, 0.09, 0.09, trim, 0, cageTopY, cabinZ - cabinLen * 0.42, false));
    for (const sx of [-1, 1]) g.add(box(0.09, 0.09, cabinLen * 0.86, trim, sx * W * 0.42, cageTopY, cabinZ, false));
  } else {
    const cabin = box(W * 0.86, spec.cabinH, cabinLen, glass, 0, bodyY + 0.31 + spec.cabinH / 2, cabinZ);
    g.add(cabin);
    const roof = box(W * 0.88, 0.09, cabinLen * (type === 'van' ? 0.98 : 0.82), paint, 0, bodyY + 0.31 + spec.cabinH + 0.02, cabinZ - (type === 'van' ? 0 : 0.1));
    g.add(roof);
    // pillars hint
    for (const sx of [-1, 1]) g.add(box(0.09, spec.cabinH, 0.14, paint, sx * W * 0.43, bodyY + 0.31 + spec.cabinH / 2, cabinZ + cabinLen / 2 - 0.1));
  }
  if (effType === 'pickup') {
    // open bed: walls + dark floor behind cab
    const bedZ = -L * 0.28, bedLen = L * 0.42;
    g.add(box(W * 0.92, 0.1, bedLen, trim, 0, bodyY + 0.34, bedZ));
    for (const sx of [-1, 1]) g.add(box(0.1, 0.5, bedLen, paint, sx * (W / 2 - 0.05), bodyY + 0.55, bedZ));
    g.add(box(W * 0.92, 0.5, 0.1, paint, 0, bodyY + 0.55, bedZ - bedLen / 2));
    // crates in the bed
    g.add(box(0.8, 0.6, 0.8, new THREE.MeshStandardMaterial({ color: 0x8a6f4d, roughness: 1 }), -0.4, bodyY + 0.7, bedZ));
  }
  // bumpers, grille, lights, plate, mirrors
  g.add(box(W * 0.98, 0.3, 0.18, trim, 0, 0.42, L / 2 + 0.05));
  g.add(box(W * 0.98, 0.3, 0.18, trim, 0, 0.42, -L / 2 - 0.05));
  g.add(box(W * 0.55, 0.22, 0.06, trim, 0, bodyY + 0.18, L / 2 + 0.02));
  const fancy = type === 'supercar' || type === 'rocket' || effType === 'supercar';
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf5eed2, emissive: 0xffedb8, emissiveIntensity: fancy ? 2.2 : 0.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xa01818, emissive: 0xd02020, emissiveIntensity: fancy ? 1.8 : 0.7 });
  for (const sx of [-1, 1]) {
    g.add(box(0.42, 0.16, 0.06, headMat, sx * W * 0.33, bodyY + 0.22, L / 2 + 0.03, false));
    g.add(box(0.42, 0.15, 0.06, tailMat, sx * W * 0.33, bodyY + 0.24, -L / 2 - 0.03, false));
    g.add(box(0.2, 0.13, 0.05, trim, sx * (W / 2 + 0.09), bodyY + 0.52, L * 0.22, false));
  }
  g.add(box(0.52, 0.26, 0.04, M.whitePaint, 0, 0.48, -L / 2 - 0.16, false)); // rear plate
  // wheels (front pair get steering pivots)
  const wheelR = type === 'monster' ? 0.58 : type === 'offroad' ? 0.48 : (effType === 'suv' || effType === 'pickup' || type === 'buggy' || effType === 'van' ? 0.4 : 0.34);
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.95 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 0.8 });
  const mkWheel = (x, z, steered) => {
    const pivot = new THREE.Group(); pivot.position.set(x, wheelR, z);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, fancy ? 0.38 : 0.26, 16), tyreMat); // wide performance tyres on the fast cars
    tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; pivot.add(tyre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * (fancy ? 0.68 : 0.55), wheelR * (fancy ? 0.68 : 0.55), fancy ? 0.4 : 0.28, 10), hubMat);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
    g.add(pivot);
    return { pivot, tyre, hub, steered };
  };
  const wheels = [
    mkWheel(-W / 2 + 0.05, L * 0.34, true), mkWheel(W / 2 - 0.05, L * 0.34, true),
    mkWheel(-W / 2 + 0.05, -L * 0.34, false), mkWheel(W / 2 - 0.05, -L * 0.34, false),
  ];
  if (effType === 'offroad') {
    // bull bar up front
    for (const sx of [-1, 1]) g.add(box(0.14, 0.75, 0.14, trim, sx * W * 0.32, 0.62, L / 2 + 0.32, false));
    g.add(box(W * 0.8, 0.14, 0.14, trim, 0, 0.95, L / 2 + 0.32, false));
    g.add(box(W * 0.8, 0.14, 0.14, trim, 0, 0.45, L / 2 + 0.32, false));
    // spare wheel on the back
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 16), tyreMat);
    spare.rotation.x = Math.PI / 2; spare.position.set(0, bodyY + 0.35, -L / 2 - 0.28); spare.castShadow = true; g.add(spare);
    const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 10), hubMat);
    spareHub.rotation.x = Math.PI / 2; spareHub.position.copy(spare.position); g.add(spareHub);
    // roof light bar with glowing lamps
    const cageTopY2 = bodyY + 0.31 + spec.cabinH + 0.28;
    g.add(box(1.5, 0.16, 0.2, trim, 0, cageTopY2 + 0.12, cabinZ + cabinLen * 0.42, false));
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xf5eed2, emissive: 0xffedb8, emissiveIntensity: 1.2 });
    for (const lx of [-0.55, -0.18, 0.18, 0.55]) g.add(box(0.26, 0.2, 0.08, lampMat, lx, cageTopY2 + 0.12, cabinZ + cabinLen * 0.42 + 0.12, false));
    // snorkel pipe up the side
    g.add(box(0.14, 1.1, 0.14, trim, W * 0.48, bodyY + 0.75, cabinZ + cabinLen * 0.3, false));
  }
  let lightBar = null;
  if (type === 'taxi') {
    const sign = box(0.9, 0.28, 0.4, new THREE.MeshStandardMaterial({ color: 0xf5e9b8, emissive: 0xffd968, emissiveIntensity: 0.5 }),
      0, bodyY + 0.31 + spec.cabinH + 0.28, cabinZ);
    g.add(sign);
  }
  if (type === 'police') {
    lightBar = new THREE.Group();
    const red = box(0.55, 0.18, 0.3, new THREE.MeshStandardMaterial({ color: 0xd02020, emissive: 0xff2020, emissiveIntensity: 1.6 }), -0.36, 0, 0, false);
    const blue = box(0.55, 0.18, 0.3, new THREE.MeshStandardMaterial({ color: 0x2050e0, emissive: 0x2060ff, emissiveIntensity: 1.6 }), 0.36, 0, 0, false);
    lightBar.add(red, blue);
    lightBar.position.set(0, bodyY + 0.31 + spec.cabinH + 0.22, cabinZ);
    g.add(lightBar);
    lightBar.userData = { red, blue };
  }
  // 🎨 tier trim for the generated shop cars — each of the 5 styles looks its own way
  if (effType === 'suv') {
    for (const sx of [-1, 1]) g.add(box(0.12, 0.12, cabinLen * 0.8, trim, sx * W * 0.36, bodyY + 0.31 + spec.cabinH + 0.16, cabinZ, false)); // roof rails
    g.add(box(W * 0.92, 0.3, 0.2, trim, 0, 0.5, -L / 2 - 0.12, false)); // chunky rear bumper step
  } else if (effType === 'van') {
    g.add(box(W * 0.8, 0.5, 0.08, glass, 0, bodyY + 0.35, cabinZ + cabinLen * 0.46, false)); // big windshield band
    g.add(box(W + 0.04, 0.2, 0.25, trim, 0, 0.4, L / 2 + 0.08, false)); // flat front bumper
  } else if (effType === 'hatch') {
    g.add(box(W * 0.9, 0.28, 0.5, paint, 0, bodyY + 0.31 + spec.cabinH + 0.22, -L / 2 + 0.4, false)); // rear roof spoiler
    const hatchGlass = box(W * 0.78, spec.cabinH * 0.85, 0.08, glass, 0, bodyY + 0.35, -L / 2 + 0.12, false);
    hatchGlass.rotation.x = 0.45; g.add(hatchGlass); // sloped hatchback rear glass
  } else if (effType === 'supercar' && type !== 'supercar') {
    for (const sx of [-1, 1]) g.add(box(0.1, 0.32, 0.1, trim, sx * W * 0.3, bodyY + 0.52, -L / 2 + 0.35, false));
    g.add(box(W * 0.95, 0.08, 0.5, trim, 0, bodyY + 0.92, -L / 2 + 0.35, false)); // rear wing
    g.add(box(W + 0.04, 0.16, L * 0.92, trim, 0, 0.3, 0, false)); // side skirt
  }
  // 🛒 weird shop-car decorations
  if (type === 'rocket') {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dee2, roughness: 0.25, metalness: 0.85 });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 12), chrome);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, bodyY + 0.25, L / 2 + 0.55); nose.castShadow = true; g.add(nose);
    for (const sx of [-1, 1]) {
      const fin = box(0.08, 0.65, 1.1, paint, sx * (W / 2 - 0.12), bodyY + 0.75, -L / 2 + 0.7, false);
      fin.rotation.z = sx * -0.35; g.add(fin);
      const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.6, 10), chrome);
      exh.rotation.x = Math.PI / 2; exh.position.set(sx * W * 0.26, bodyY + 0.15, -L / 2 - 0.3); g.add(exh);
    }
  } else if (type === 'monster') {
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.34, 16), trim);
    spare.rotation.x = Math.PI / 2; spare.position.set(0, bodyY + 0.5, -L / 2 - 0.3); spare.castShadow = true; g.add(spare);
    for (const sx of [-1, 1]) g.add(box(0.16, 1.0, 0.16, trim, sx * W * 0.32, 0.8, L / 2 + 0.35, false)); // bull bar
    g.add(box(W * 0.82, 0.16, 0.16, trim, 0, 1.25, L / 2 + 0.35, false));
    g.add(box(W * 0.8, 0.14, 0.14, trim, 0, bodyY + 0.31 + spec.cabinH + 0.3, cabinZ, false)); // roof rack bar
  } else if (type === 'limo') {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dee2, roughness: 0.25, metalness: 0.85 });
    g.add(box(W + 0.06, 0.14, L * 0.9, chrome, 0, bodyY + 0.05, 0, false)); // chrome side stripe
    g.add(box(0.9, 0.09, 1.6, chrome, 0, bodyY + 0.31 + spec.cabinH + 0.18, cabinZ + cabinLen * 0.3, false)); // roof rail bit
  } else if (type === 'supercar') {
    for (const sx of [-1, 1]) g.add(box(0.1, 0.35, 0.1, trim, sx * W * 0.3, bodyY + 0.55, -L / 2 + 0.35, false));
    g.add(box(W * 0.95, 0.08, 0.5, trim, 0, bodyY + 0.95, -L / 2 + 0.35, false)); // rear spoiler wing
    g.add(box(W + 0.04, 0.18, L * 0.94, trim, 0, 0.32, 0, false)); // low side skirt
  } else if (type === 'buggy') {
    for (const sx of [-1, 1]) g.add(box(0.12, 0.12, cabinLen * 0.9, trim, sx * W * 0.42, bodyY + 0.31 + spec.cabinH + 0.25, cabinZ, false)); // roll bars
    g.add(box(W * 0.85, 0.12, 0.12, trim, 0, bodyY + 0.31 + spec.cabinH + 0.25, cabinZ + cabinLen * 0.42, false));
    g.add(box(W * 0.85, 0.14, 0.14, trim, 0, 0.95, L / 2 + 0.3, false)); // front bumper bar
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { group: g, wheels, spec, lightBar, paintMat: paint };
}

function spawnCar(type, color, x, z, heading) {
  const mesh = makeCarMesh(type, color);
  mesh.group.position.set(x, 0, z);
  mesh.group.rotation.order = 'YXZ'; // yaw first, then pitch/roll — so the body can lean like a real car
  mesh.group.rotation.y = heading;
  scene.add(mesh.group);
  return {
    ...mesh, type, heading, colorHex: color, engineOn: true,
    vel: new THREE.Vector3(),
    damage: 0, driven: false, fuel: rand(55, 100),
    bump: new THREE.Vector3(), bumpDecay: 0,
    policePhase: rand(0, 6),
  };
}

/* ---------- speedboat (enter with E at the dock, drive with W/S/A/D) ---------- */
function spawnBoat(colorHex, x, z, heading) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.4, metalness: 0.3 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.8 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 });
  g.add(box(2.6, 0.9, 6.4, paint, 0, 0.75, 0)); // hull
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.8, 4), paint);
  bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.72);
  bow.position.set(0, 0.75, 4.4); bow.castShadow = true; g.add(bow);
  g.add(box(2.65, 0.28, 6.45, accent, 0, 0.98, 0, false)); // stripe
  g.add(box(2.3, 0.18, 5.6, M.whitePaint, 0, 1.28, 0.2, false)); // deck
  const shieldB = box(2.0, 0.85, 0.09, glassM, 0, 1.75, 1.15, false);
  shieldB.rotation.x = -0.35; g.add(shieldB);
  const seatMat2 = new THREE.MeshStandardMaterial({ color: 0x8a3a3a, roughness: 0.95 });
  for (const sz of [0.3, -1.5]) {
    g.add(box(2.0, 0.16, 0.6, seatMat2, 0, 1.45, sz, false));
    g.add(box(2.0, 0.65, 0.14, seatMat2, 0, 1.75, sz - 0.32, false));
  }
  g.add(box(0.7, 0.9, 0.5, M.whitePaint, 0.45, 1.7, 0.95, false)); // console
  const wheelB = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 12), darkM);
  wheelB.rotation.x = Math.PI / 2 - 0.4; wheelB.position.set(0.45, 2.0, 0.8); g.add(wheelB);
  // outboard motor + spinning prop
  g.add(box(0.55, 1.1, 0.5, darkM, 0, 1.05, -3.5, false));
  g.add(box(0.08, 0.7, 0.9, darkM, 0, 0.45, -3.6, false));
  const propMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), darkM);
  propMesh.rotation.x = Math.PI / 2; propMesh.position.set(0, 0.5, -3.85); g.add(propMesh);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, -0.45, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = heading;
  scene.add(g);
  return {
    group: g, wheels: [], spec: CAR_TYPES.boat, type: 'boat', isBoat: true,
    heading, colorHex, paintMat: paint, prop: propMesh, engineOn: true,
    vel: new THREE.Vector3(), damage: 0, driven: false, fuel: 85,
    bump: new THREE.Vector3(), bumpDecay: 0, policePhase: 0, fuse: 0, exploded: false,
  };
}

/* ---------- drivers inside parked cars: steal their car and they bail out as pedestrians ---------- */
function addDriver(car) {
  const shirts = [0xc0392b, 0x2e6da4, 0x3a7d44, 0xe8b820, 0xe8e6df, 0x7a3a5c, 0x404048, 0xd97b29];
  const pants = [0x2a2a2e, 0x4a3a2a, 0x2a3a5c, 0x6b6b72];
  const p = makePerson(pick(shirts), pick(pants));
  p.group.position.copy(car.group.position);
  p.group.visible = false;
  scene.add(p.group);
  const oxR = regionOx(car.group.position.x);
  const ped = {
    ...p, alongX: true, road: 0, offset: 0, dir: 1, speed: rand(1.1, 1.8), walkPhase: rand(0, 6),
    knocked: 0, heading: 0, driverFor: car, state: 'inCar', standT: 0,
    loX: oxR - 100, hiX: oxR + 100, midX: oxR, midZ: oxR === WATER_CX ? WATER_CZ : 0,
  };
  car.driver = ped;
  pedestrians.push(ped);
  return ped;
}
function ejectDriver(car) {
  const d = car.driver;
  if (!d || d.state !== 'inCar') return;
  d.state = 'exiting'; d.standT = 1.6;
  const fwdD = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  const rightD = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
  d.group.position.copy(car.group.position).addScaledVector(rightD, -2.3).addScaledVector(fwdD, 0.4);
  d.group.position.y = 0; clampToCountry(d.group.position);
  d.group.rotation.y = car.heading;
  d.group.visible = true;
  setTimeout(() => showMsg('👋 Hey! That was my car!', 1800), 900); // after the "Driving the..." message
}

/* ---------- airplane (enter with E like a car, fly with W/S/A/D) ---------- */
function spawnPlane(colorHex, x, z, heading) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.4, metalness: 0.3 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.8 });
  // fuselage (front = +Z)
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.8, 10.5, 14), paint);
  fus.rotation.x = Math.PI / 2; fus.position.set(0, 1.45, 0); g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 14), accent);
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.45, 6.4); g.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.6, 12), paint);
  tail.rotation.x = -Math.PI / 2; tail.position.set(0, 1.6, -6.4); g.add(tail);
  // cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), glassM);
  canopy.scale.set(0.9, 0.55, 1.9); canopy.position.set(0, 2.15, 2.4); g.add(canopy);
  // main wing + tailplane + fin
  g.add(box(13, 0.18, 2.0, paint, 0, 1.15, 0.8));
  g.add(box(13, 0.19, 0.5, accent, 0, 1.15, 1.72));
  g.add(box(4.6, 0.14, 1.2, paint, 0, 1.95, -6.1));
  g.add(box(0.16, 1.9, 1.5, accent, 0, 2.6, -6.1));
  // propeller (spins up with throttle)
  const prop = new THREE.Group(); prop.position.set(0, 1.45, 7.7);
  const blade = box(0.3, 3.6, 0.09, darkM, 0, 0, 0); prop.add(blade);
  const blade2 = box(3.6, 0.3, 0.09, darkM, 0, 0, 0); prop.add(blade2);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), accent); prop.add(hub);
  g.add(prop);
  // landing gear
  for (const [wx, wz] of [[0, 4.4], [-1.2, -0.4], [1.2, -0.4]]) {
    g.add(box(0.16, 0.9, 0.16, darkM, wx, 0.55, wz, false));
    const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), darkM);
    wm.rotation.z = Math.PI / 2; wm.position.set(wx, 0.42, wz); g.add(wm);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, 0, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = heading;
  scene.add(g);
  return {
    group: g, wheels: [], spec: CAR_TYPES.plane, type: 'plane', isPlane: true,
    heading, colorHex, paintMat: paint, prop, engineOn: true,
    vel: new THREE.Vector3(), damage: 0, driven: false, fuel: 100,
    bump: new THREE.Vector3(), bumpDecay: 0, policePhase: 0,
    throttle: 0, vy: 0, _flySpeed: 0, fuse: 0, exploded: false, _inCountry2: x > 380,
  };
}

/* your house + your car starts nose-in in its driveway */
const homeLot = houseLots.find(h => h.x === -48 && h.z === 12) || houseLots[0];
const homeFwd = new THREE.Vector3(Math.sin(homeLot.faceAngle), 0, Math.cos(homeLot.faceAngle));
const HOME_SPAWN = (() => {
  const p = new THREE.Vector3(homeLot.x, 0, homeLot.z).addScaledVector(homeFwd, homeLot.D / 2 + 3.6);
  return { x: p.x, z: p.z, heading: homeLot.faceAngle + Math.PI }; // nose facing the house
})();
let playerCar = spawnCar('sedan', 0x9e2b25, HOME_SPAWN.x, HOME_SPAWN.z, HOME_SPAWN.heading);
playerCar.driven = true;
playerCar.fuel = 100;
{ // welcome mat + HOME sign so you know which house is yours
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.95), new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 1 }));
  mat.rotation.x = -Math.PI / 2; mat.rotation.z = -homeLot.faceAngle;
  const mp = new THREE.Vector3(homeLot.door.x, 0.12, homeLot.door.z).addScaledVector(homeFwd, 0.85);
  mat.position.set(mp.x, 0.12, mp.z); mat.receiveShadow = true; scene.add(mat);
  const side = new THREE.Vector3(homeFwd.z, 0, -homeFwd.x);
  const sp = new THREE.Vector3(homeLot.door.x, 0, homeLot.door.z).addScaledVector(side, 1.9).addScaledVector(homeFwd, 0.4);
  makeSign(sp.x, sp.z, homeLot.faceAngle, '#2e5a88', 'HOME');
}
/* parked cars you can drive */
const parkedTypes = ['sedan', 'hatch', 'suv', 'pickup', 'van', 'sedan', 'hatch', 'suv'];
const otherLots = houseLots.filter(h => h !== homeLot);
for (let i = 0; i < 16; i++) {
  const lot = pick(otherLots);
  const fwd = new THREE.Vector3(Math.sin(lot.faceAngle), 0, Math.cos(lot.faceAngle));
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  const p = new THREE.Vector3(lot.x, 0, lot.z).addScaledVector(fwd, rand(7.5, 10)).addScaledVector(side, pick([-2.6, 2.6]));
  const pc0 = spawnCar(pick(parkedTypes), pick(CAR_COLORS), p.x, p.z, lot.faceAngle + Math.PI); // nose out
  parkedCars.push(pc0); addDriver(pc0);
}
/* one police SUV parked by the corner */
const copCar = spawnCar('police', 0xe8e8e8, -33.2, -52, 0);
parkedCars.push(copCar);
/* a neighbour's car with its driver always parked just east of home (so you can steal it and watch them bail out) */
const neighborCar = spawnCar('hatch', 0x2e6da4, -9, 20.5, 0);
parkedCars.push(neighborCar); addDriver(neighborCar);
/* off-road 4x4s to find: one on the beach, one by the snowfield */
parkedCars.push(spawnCar('offroad', 0x3a9e4f, 67, 234, 0)); // on the beach by the path, facing the ocean
const mountainTruck = spawnCar('offroad', 0xd96a2e, -40, -146, Math.PI / 2); // by the snowfield, facing east
mountainTruck.fuel = 100;
parkedCars.push(mountainTruck);

/* traffic: cars looping around blocks on the right-hand lane */
function loopWaypoints(bx, bz, clockwise) {
  const h = 26.4; // lane centre offset from block centre (roads are at ±30)
  const pts = [
    new THREE.Vector3(bx - h, 0, bz - h), new THREE.Vector3(bx + h, 0, bz - h),
    new THREE.Vector3(bx + h, 0, bz + h), new THREE.Vector3(bx - h, 0, bz + h),
  ];
  if (!clockwise) pts.reverse();
  return pts;
}
for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
  const cw = Math.random() < 0.5;
  const wps = loopWaypoints(bx, bz, cw);
  const n = pick([1, 2, 2]);
  for (let i = 0; i < n; i++) {
    const t = Math.random();
    const car = spawnCar(pick(['sedan', 'sedan', 'hatch', 'suv', 'pickup', 'van', 'taxi', 'offroad']), pick(CAR_COLORS), 0, 0, 0);
    if (car.type === 'taxi') { car.paintMat.color.set(0xe8b820); }
    car.loop = wps; car.wpIndex = Math.floor(t * 4); car.loopT = t * 4 - car.wpIndex;
    // start the car actually on its loop, between waypoints
    const a = wps[car.wpIndex % 4], b = wps[(car.wpIndex + 1) % 4];
    car.group.position.lerpVectors(a, b, car.loopT);
    car.heading = Math.atan2(b.x - a.x, b.z - a.z);
    car.group.rotation.y = car.heading;
    car.speed = rand(7.5, 11);
    trafficCars.push(car);
  }
}
/* a TON of police cruisers roaming the whole city on patrol loops (plus parked/second-country ones below) */
function spawnPatrolCop(bx, bz) {
  const wps = loopWaypoints(bx, bz, Math.random() < 0.5);
  const cop = spawnCar('police', 0xe8e8e8, 0, 0, 0);
  const t = Math.random();
  cop.loop = wps; cop.wpIndex = Math.floor(t * 4); cop.loopT = t * 4 - cop.wpIndex;
  const a = wps[cop.wpIndex % 4], b = wps[(cop.wpIndex + 1) % 4];
  cop.group.position.lerpVectors(a, b, cop.loopT);
  cop.heading = Math.atan2(b.x - a.x, b.z - a.z);
  cop.group.rotation.y = cop.heading;
  cop.speed = rand(11, 15);
  trafficCars.push(cop);
  return cop;
}
for (const [bx, bz] of [
  [0, 0], [-180, -180], [-120, -120], [120, -180], [-180, 60], [180, 180], [0, 180],
]) spawnPatrolCop(bx, bz);
/* every police car in the neighbourhood (parked cruiser + patrolling cruiser) */
const policeCars = [...parkedCars, ...trafficCars].filter(c => c.type === 'police');
/* ---------- 🛒 SHOP & MONEY: earn $100 every 5 school lessons; everything you own is SAVED on this device ---------- */
const SHOP_CARS = [
  { id: 'sedan', name: 'Everyday Sedan', price: 0, color: 0x9e2b25, blurb: 'Your trusty first car' },
  { id: 'buggy', name: '🏜️ Dune Buggy', price: 300, color: 0xe8762a, blurb: 'Light, grippy, flies over sand & grass' },
  { id: 'rocket', name: '🚀 Rocket Racer', price: 500, color: 0xd8dee2, blurb: 'Chrome nose cone, fins, VERY fast' },
  { id: 'monster', name: '🚜 Monster Truck', price: 1200, color: 0x3a7d44, blurb: 'Huge wheels — goes anywhere, crushes the dunes' },
  { id: 'limo', name: '🥂 Stretch Limo', price: 2500, color: 0x1c1e22, blurb: '9.5 metres of pure luxury' },
  { id: 'supercar', name: '🏎️ Hyperion GT', price: 5000, color: 0xe8b820, blurb: 'The fastest car in the world (here)' },
];
// …plus 494 more, each a bit pricier and a bit better than the one before (500 cars total!)
{
  const ADJ = ['Apex', 'Velocity', 'Nebula', 'Quantum', 'Zenith', 'Vertex', 'Vortex', 'Tempest', 'Titan', 'Turbo', 'Ultra', 'Vivid', 'Voyager', 'Wraith', 'Xenon', 'Yonder', 'Zephyr', 'Onyx', 'Orbit', 'Pulse', 'Raptor', 'Rebel', 'Sable', 'Solar', 'Stealth', 'Stratos'];
  const NOUN = ['Falcon', 'Comet', 'Viper', 'Phantom', 'Spectre', 'Drifter', 'Ranger', 'Stallion', 'Cobra', 'Puma', 'Lynx', 'Orion', 'Vega', 'Atlas', 'Blaze', 'Drift', 'Kestrel', 'Mamba', 'Regal'];
  for (let i = 1; i <= 494; i++) {
    const price = 5250 + (i - 1) * 75 + Math.floor(((i - 1) * (i - 1)) / 8);
    const col = new THREE.Color().setHSL((i * 0.618) % 1, 0.72, 0.55).getHex();
    const nm = `${ADJ[Math.floor((i - 1) / 19)]} ${NOUN[(i - 1) % 19]}`;
    const style = GEN_STYLES[Math.floor((i - 1) / 99)];
    CAR_TYPES['gen' + i].label = nm; // HUD/spawn messages show the car's real name, not "Gen N"
    SHOP_CARS.push({
      id: 'gen' + i,
      name: nm,
      price, color: col,
      blurb: `${style.name} #${i} of 494 — faster & pricier than the last`,
    });
  }
}
function loadSaved(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; } }
function saveSaved(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
let money = Math.max(0, loadSaved('rs3dMoney', 0) || 0);
let lessonsDoneTotal = Math.max(0, loadSaved('rs3dLessonsDone', 0) || 0);
let ownedCars = loadSaved('rs3dOwnedCars', ['sedan']);
if (!Array.isArray(ownedCars) || !ownedCars.includes('sedan')) ownedCars = ['sedan'];
let selectedCarId = loadSaved('rs3dSelectedCar', 'sedan');
if (!SHOP_CARS.some(c => c.id === selectedCarId) || !ownedCars.includes(selectedCarId)) selectedCarId = 'sedan';
function saveEconomy() { saveSaved('rs3dMoney', money); saveSaved('rs3dOwnedCars', ownedCars); saveSaved('rs3dSelectedCar', selectedCarId); saveSaved('rs3dLessonsDone', lessonsDoneTotal); }
function applyCarSelection(id, fromLoad = false) {
  const cat = SHOP_CARS.find(c => c.id === id);
  if (!cat || !ownedCars.includes(id)) return false;
  if (playerCar.type === id) { selectedCarId = id; saveEconomy(); return true; }
  const old = playerCar;
  const nc = spawnCar(id, cat.color, old.group.position.x, old.group.position.z, old.heading);
  nc.heading = old.heading; nc.group.rotation.y = old.heading;
  nc.damage = old.damage || 0; nc.fuel = old.fuel ?? 100; nc.engineOn = old.engineOn !== false; nc.driven = true;
  scene.remove(old.group);
  if (!fromLoad && typeof allVehicles !== 'undefined') { const ai = allVehicles.indexOf(old); if (ai >= 0) allVehicles[ai] = nc; }
  playerCar = nc;
  if (!fromLoad && currentCar === old) currentCar = nc; // (load-time: currentCar isn't declared yet — short-circuit avoids the TDZ)
  selectedCarId = id;
  saveEconomy();
  return true;
}
if (selectedCarId !== 'sedan') applyCarSelection(selectedCarId, true); // your saved car greets you in the driveway
function renderShop(force = false) {
  $('shopMoney').textContent = `💰 $${money.toLocaleString()} — earn $10 for every school lesson you finish 🎓`;
  const shopBtn = $('shopBtn'); if (shopBtn) shopBtn.textContent = `🛒 Shop $${money.toLocaleString()}`;
  if (!force && $('shop').classList.contains('hidden')) return; // 500 rows: only rebuild the list when the shop is actually open
  const list = $('shopList'); list.innerHTML = '';
  for (const c of SHOP_CARS) {
    const spec = CAR_TYPES[c.id];
    const row = document.createElement('div'); row.className = 'shopItem';
    const owned = ownedCars.includes(c.id), selected = selectedCarId === c.id;
    const styleName = spec.style ? GEN_STYLES.find(s => s.id === spec.style).name : '';
    const dot = `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#${c.color.toString(16).padStart(6, '0')};border:1px solid #999;vertical-align:-1px;margin-right:4px"></span>`;
    row.innerHTML = `<b>${dot}${c.name}</b> — ${c.blurb}<br><small>${styleName ? styleName + ' · ' : ''}Top speed ~${Math.round(spec.maxSpeed * 3.6)} km/h · ` +
      (owned ? (selected ? '✅ YOU\'RE DRIVING THIS' : '') : `$${c.price.toLocaleString()}`) + `</small>`;
    const btn = document.createElement('button');
    if (selected) { btn.textContent = '✅ Selected'; btn.disabled = true; }
    else if (owned) { btn.textContent = 'Drive this'; btn.onclick = () => { applyCarSelection(c.id); renderShop(); showMsg(`🚗 Now driving the ${c.name}!`, 2000); hornSound(); }; }
    else { btn.textContent = `Buy $${c.price.toLocaleString()}`; btn.disabled = money < c.price;
      btn.onclick = () => { if (money < c.price) return; money -= c.price; ownedCars.push(c.id); saveEconomy(); applyCarSelection(c.id); renderShop(); showMsg(`🎉 You bought the ${c.name}!`, 2400); hornSound(); }; }
    row.appendChild(btn);
    list.appendChild(row);
  }
}
function openShop() { renderShop(true); $('shop').classList.remove('hidden'); }
$('shopBtn')?.addEventListener('click', () => { openShop(); canvas.focus(); });
$('startShopBtn')?.addEventListener('click', () => openShop());
$('shopClose').addEventListener('click', () => { $('shop').classList.add('hidden'); if (started) canvas.focus(); });
function earnLessonMoney() { // called on every completed lesson: 💰 $50 for EVERY lesson finished
  lessonsDoneTotal++;
  money += 10;
  saveEconomy();
  renderShop();
  return true;
}
renderShop();
let wanted = 0, escapeT = 0, catchRisk = 0, lastReinforceAt = -99, waterWelcomed = false;
let seatbeltOn = false, lightsOn = false, leftSignal = false, rightSignal = false, sigAccum = 0, sigLastHeading = 0;
function spawnPoliceReinforcements(n) {
  if (policeCars.length >= 16) return 0;
  const now = performance.now() / 1000;
  if (now - lastReinforceAt < 2) return 0; // don't flood on repeated contact in the same bump
  lastReinforceAt = now;
  n = Math.min(n, 16 - policeCars.length);
  const tp = driving ? currentCar.group.position : playerPerson.group.position;
  const ox = regionOx(tp.x);
  const isWater = ox === WATER_CX, oz = isWater ? WATER_CZ : 0;
  const xLines = isWater ? [-90, -30, 30, 90].map(r => ox + r) : ox ? [-60, 0, 60].map(r => ox + r) : ROADS;
  const zLines = isWater ? [-90, -30, 30, 90].map(r => oz + r) : ox ? [-60, 0, 60] : ROADS;
  const cands = [];
  for (const ix of xLines) for (const iz of zLines) {
    const d = Math.hypot(ix - tp.x, iz - tp.z);
    if (d >= 42 && d <= 95) cands.push({ x: ix, z: iz, d });
  }
  // reinforcements come from BEHIND you (the way you came from), never from in front
  const pHeading = driving ? currentCar.heading : playerPerson.group.rotation.y;
  const behindX = -Math.sin(pHeading), behindZ = -Math.cos(pHeading);
  const behindScore = c => (c.x - tp.x) * behindX + (c.z - tp.z) * behindZ;
  cands.sort((a, b) => (behindScore(b) - behindScore(a)) || (Math.abs(a.d - 68) - Math.abs(b.d - 68)));
  const spots = [];
  for (const c of cands) {
    if (spots.length >= n) break;
    if (spots.every(s => Math.hypot(s.x - c.x, s.z - c.z) > 14)) spots.push(c);
  }
  while (spots.length < n) { // near the map edge: fall back to a ring BEHIND you
    const a = Math.atan2(behindX, behindZ) + rand(-1.1, 1.1), r = rand(52, 85);
    spots.push({ x: clamp(tp.x + Math.sin(a) * r, ox ? ox - 115 : -238, ox ? ox + 115 : 238), z: clamp(tp.z + Math.cos(a) * r, ox ? oz - 115 : -238, ox ? oz + 115 : 238) });
  }
  let made = 0;
  for (const s of spots) {
    const heading = Math.atan2(tp.x - s.x, tp.z - s.z);
    const cop = spawnCar('police', 0xe8e8e8, s.x, s.z, heading);
    cop.fuel = 100; cop.chasing = true; cop.reinforcement = true;
    trafficCars.push(cop); policeCars.push(cop); allVehicles.push(cop);
    const p = makePerson(0x1f2a44, 0x181c24); // an officer rides along
    p.group.position.copy(cop.group.position); p.group.visible = false; scene.add(p.group);
    const off = { ...p, car: cop, state: 'inCar', walkPhase: 0 };
    cop.officer = off; officers.push(off);
    made++;
  }
  return made;
}
function limitPoliceChaseToFive() { // only ever FIVE police cars on you at once: the five nearest chasers keep coming
  const tp = driving ? currentCar.group.position : playerPerson.group.position;
  const chasers = policeCars.filter(c => c.chasing && !c.exploded && !c._sunk && !(driving && c === currentCar));
  // prefer cruisers BEHIND you: police always approach from the rear, never cut you off from the front
  const pH2 = driving ? currentCar.heading : playerPerson.group.rotation.y;
  const bs2 = c => (c.group.position.x - tp.x) * -Math.sin(pH2) + (c.group.position.z - tp.z) * -Math.cos(pH2);
  chasers.sort((a, b) => (bs2(b) > 0 ? 4000 : 0) - (bs2(a) > 0 ? 4000 : 0) || Math.hypot(a.group.position.x - tp.x, a.group.position.z - tp.z) - Math.hypot(b.group.position.x - tp.x, b.group.position.z - tp.z));
  for (let i = 5; i < chasers.length; i++) chasers[i].chasing = false;
}
function triggerPoliceChase() {
  const wasWanted = wanted > 0;
  wanted = 1; escapeT = 0;
  const before = policeCars.length;
  const made = spawnPoliceReinforcements(wasWanted ? 1 : 3); // fresh hits bring cruisers in from BEHIND you
  const spawned = policeCars.slice(before);
  const tp = driving ? currentCar.group.position : playerPerson.group.position;
  if (!wasWanted) {
    // start of a chase: exactly five cars on you — 3 fresh ones thundering in from behind + the 2 nearest cruisers BEHIND you
    for (const c of policeCars) c.chasing = false;
    const pH = driving ? currentCar.heading : playerPerson.group.rotation.y;
    const behindScore2 = c => (c.group.position.x - tp.x) * -Math.sin(pH) + (c.group.position.z - tp.z) * -Math.cos(pH);
    const existing = policeCars.filter(c => !spawned.includes(c) && !c.exploded && !c._sunk && !(driving && c === currentCar) && behindScore2(c) > -4);
    existing.sort((a, b) => behindScore2(b) - behindScore2(a));
    for (let i = 0; i < Math.min(2, existing.length); i++) existing[i].chasing = true;
    for (const c of spawned) c.chasing = true;
  } else {
    for (const c of spawned) c.chasing = true;
    limitPoliceChaseToFive(); // hitting another cop swaps the crew, but never more than five after you
  }
  limitPoliceChaseToFive();
  showMsg(wasWanted
    ? (made ? '🚓 MORE police are coming for you (from behind)!' : '🚓 The police are still after you!')
    : '🚓 You hit a police car — five police cars are coming from behind you! Outrun them!', 3000);
  noiseBurst(0.4, 0.2, 1600); // siren-ish chirp
}
function clearPoliceChase(lost) {
  wanted = 0; escapeT = 0; catchRisk = 0;
  for (const c of policeCars) {
    if (!c.chasing) continue;
    c.chasing = false;
    if (!c.loop) { // reinforcement cruiser: settle into a normal patrol loop around the nearest block
      const ox2 = regionOx(c.group.position.x);
      const isW2 = ox2 === WATER_CX;
      const centres = ox2 ? [-60, 0, 60] : [-180, -120, -60, 0, 60, 120, 180];
      const centresZ = isW2 ? [-60, 0, 60].map(r => WATER_CZ + r) : centres;
      const nearC = (list, v) => list.reduce((b, cc) => Math.abs(cc - v) < Math.abs(b - v) ? cc : b, list[0]);
      c.loop = loopWaypoints(ox2 + nearC(centres, c.group.position.x - ox2), nearC(centresZ, c.group.position.z), true);
      c.speed = rand(8, 12);
    }
    { // head for its nearest loop waypoint
      let best = 0, bestD = 1e9;
      c.loop.forEach((w, i) => { const d = Math.hypot(w.x - c.group.position.x, w.z - c.group.position.z); if (d < bestD) { bestD = d; best = i; } });
      c.wpIndex = best + 1;
    }
  }
  if (lost) showMsg('😎 You lost the police!', 2200);
}
function flashPolice(car, t) {
  if (!car.lightBar) return;
  const phase = Math.sin(t * 9 + car.policePhase) > 0;
  car.lightBar.userData.red.material.emissiveIntensity = phase ? 2.2 : 0.15;
  car.lightBar.userData.blue.material.emissiveIntensity = phase ? 0.15 : 2.2;
}

/* ---------- airport in home country (east edge) ---------- */
{
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(18, 120), M.asphalt);
  runway.rotation.x = -Math.PI / 2; runway.position.set(170, 0.045, 0); runway.receiveShadow = true; scene.add(runway);
  for (let z = -54; z <= 54; z += 9) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), M.whitePaint);
    d.rotation.x = -Math.PI / 2; d.position.set(170, 0.06, z); scene.add(d);
  }
  const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(28, 10), M.asphalt);
  taxiway.rotation.x = -Math.PI / 2; taxiway.position.set(156, 0.04, 14); taxiway.receiveShadow = true; scene.add(taxiway);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(32, 26), M.concrete);
  apron.rotation.x = -Math.PI / 2; apron.position.set(157, 0.04, -20); apron.receiveShadow = true; scene.add(apron);
  // hangar + control tower + windsock
  const hangar = new THREE.Group();
  hangar.add(box(26, 9, 20, new THREE.MeshStandardMaterial({ color: 0x8a959e, roughness: 0.7, metalness: 0.3 }), 0, 4.5, 0));
  const hroof = pitchedRoof(27, 21, 4, new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: 0.95 }));
  hroof.position.y = 9; hangar.add(hroof);
  hangar.add(box(0.3, 7, 16, M.darkMetal, 13.1, 3.5, 0, false));
  hangar.position.set(168, 0, -52); scene.add(hangar); // clear of the eastbound lane and the x=150 road
  houseBounds.push({ minX: 154.8, maxX: 181.2, minZ: -62.2, maxZ: -41.8 });
  houseColliders.push({ minX: 154.8, maxX: 181.2, minZ: -62.2, maxZ: -41.8, name: 'a hangar' });
  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.9, 14, 10), M.concrete);
  shaft.position.y = 7; shaft.castShadow = true; tower.add(shaft);
  tower.add(box(5.4, 2.8, 5.4, windowMat, 0, 15.2, 0));
  tower.add(box(6, 0.5, 6, new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: 0.9 }), 0, 16.9, 0));
  tower.position.set(163, 0, 30); scene.add(tower);
  circleColliders.push({ x: 163, z: 30, r: 2.2, name: 'the control tower' });
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.5, 8), M.pole);
  sockPole.position.set(181, 3.25, -52); sockPole.castShadow = true; scene.add(sockPole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 10), new THREE.MeshStandardMaterial({ color: 0xe0671e, roughness: 0.8 }));
  sock.rotation.z = -Math.PI / 2; sock.position.set(182.4, 6.1, -52); scene.add(sock);
  circleColliders.push({ x: 181, z: -52, r: 0.4, name: 'a windsock pole' });
}
const plane1 = spawnPlane(0xf2f2f2, 170, 48, Math.PI); // nose north, ready at the south end
parkedCars.push(plane1);

/* ---------- the ocean + COUNTRY 2 (completely different: sand, terracotta houses, bright cars) ---------- */
{
  const ocean = new THREE.Mesh(new THREE.CircleGeometry(1700, 24),
    new THREE.MeshStandardMaterial({ color: 0x2e6ea8, roughness: 0.15, metalness: 0.25 }));
  ocean.rotation.x = -Math.PI / 2; ocean.position.set(350, -0.7, 0); scene.add(ocean);
}
/* ---------- WATER CITY 🌊 a whole city floating on a platform in the ocean (exactly like land, but on water) ---------- */
const apartmentTowers = []; // enterable towers with stairs/elevator/roof cannon (filled by the Water City builder)
const WATER_PALETTES = [
  { wall: 0xe8f0ee, roof: 0x2e7a8a }, { wall: 0xd8ecec, roof: 0x3a8ab0 },
  { wall: 0xf0e9d8, roof: 0xa85f3c }, { wall: 0xe2e2e8, roof: 0x51606e },
];
const waterLots = [];
{
  const CX = WATER_CX, CZ = WATER_CZ, H = WATER_HALF;
  const pontMat = new THREE.MeshStandardMaterial({ color: 0x2b4a5a, roughness: 0.6, metalness: 0.5 });
  // main deck: a giant floating slab with its top at driving height (y=0)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 8, 2.2, H * 2 + 8), M.concrete); // paved city deck, not mud
  deck.position.set(CX, -1.12, CZ); deck.receiveShadow = true; scene.add(deck);
  // glowing aqua edge trim so the platform reads from the air/sea
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2ea8b8, emissive: 0x1a7a8a, emissiveIntensity: 0.7 });
  scene.add(box(H * 2 + 8, 0.14, 1.4, trimMat, CX, 0.05, CZ - H - 3.6, false));
  scene.add(box(H * 2 + 8, 0.14, 1.4, trimMat, CX, 0.05, CZ + H + 3.6, false));
  scene.add(box(1.4, 0.14, H * 2 + 8, trimMat, CX - H - 3.6, 0.05, CZ, false));
  scene.add(box(1.4, 0.14, H * 2 + 8, trimMat, CX + H + 3.6, 0.05, CZ, false));
  // pontoons along every side, half-submerged
  for (const s of [-1, 1]) {
    const pN = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, H * 2, 10), pontMat);
    pN.rotation.z = Math.PI / 2; pN.position.set(CX, -1.15, CZ + s * (H + 7)); scene.add(pN);
    const pE = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, H * 2, 10), pontMat);
    pE.rotation.x = Math.PI / 2; pE.position.set(CX + s * (H + 7), -1.15, CZ); scene.add(pE);
  }
  // support pillars dropping into the sea
  for (const [px, pz] of [[-H, -H], [0, -H], [H, -H], [-H, 0], [H, 0], [-H, H], [0, H], [H, H]]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 4.5, 10), pontMat);
    pil.position.set(CX + px, -1.8, CZ + pz); scene.add(pil);
  }
  // roads: the same grid as a land city, painted on the deck
  for (const r of [-90, -30, 30, 90]) {
    const rv = new THREE.Mesh(new THREE.PlaneGeometry(14, H * 2 + 8), M.asphalt);
    rv.rotation.x = -Math.PI / 2; rv.position.set(CX + r, 0.03, CZ); rv.receiveShadow = true; scene.add(rv);
    const rh = new THREE.Mesh(new THREE.PlaneGeometry(H * 2 + 8, 14), M.asphalt);
    rh.rotation.x = -Math.PI / 2; rh.position.set(CX, 0.035, CZ + r); rh.receiveShadow = true; scene.add(rh);
    for (let p = -118; p <= 118; p += 10) {
      if ([-90, -30, 30, 90].some(o => Math.abs(p - o) < 11)) continue;
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3), M.whitePaint);
      d1.rotation.x = -Math.PI / 2; d1.position.set(CX + r, 0.06, CZ + p); scene.add(d1);
      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.28), M.whitePaint);
      d2.rotation.x = -Math.PI / 2; d2.position.set(CX + p, 0.06, CZ + r); scene.add(d2);
    }
  }
  // houses on blocks, just like home (enterable, with interiors) — except the park block and the apartment-tower lots
  const TOWER_SPOTS = [
    { x: CX + 48, z: CZ - 72, h: 22 }, { x: CX + 72, z: CZ - 72, h: 16 }, { x: CX - 72, z: CZ + 48, h: 19 },
  ];
  for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
    const lots = [
      { x: CX + bx - 12, z: CZ + bz - 12, face: Math.PI }, { x: CX + bx + 12, z: CZ + bz - 12, face: Math.PI },
      { x: CX + bx - 12, z: CZ + bz + 12, face: 0 }, { x: CX + bx + 12, z: CZ + bz + 12, face: 0 },
    ];
    for (const lot of lots) {
      if (bx === -60 && bz === -60) continue; // park block (below)
      if (TOWER_SPOTS.some(t => t.x === lot.x && t.z === lot.z)) continue; // apartment towers (below)
      const h = makeHouse(lot.x, lot.z, lot.face, pick(WATER_PALETTES));
      waterLots.push(h); houseLots.push(h);
    }
  }
  // 🌳 PARK district: grassy hills, a pond, paths and benches where houses would be
  {
    const px = CX - 60, pz = CZ - 60;
    const grassDisc = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), M.grass);
    grassDisc.rotation.x = -Math.PI / 2; grassDisc.position.set(px, 0.045, pz); grassDisc.receiveShadow = true; scene.add(grassDisc);
    for (const rot of [0, Math.PI / 2]) {
      const path = new THREE.Mesh(new THREE.PlaneGeometry(48, 4), M.concrete);
      path.rotation.x = -Math.PI / 2; path.rotation.z = rot; path.position.set(px, 0.06, pz); path.receiveShadow = true; scene.add(path);
    }
    const hillMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x5d8a3e, roughness: 1 });
    for (const [hx, hz, hr, hs] of [[px, pz - 4, 15, 0.32], [px - 16, pz + 12, 9, 0.3], [px + 15, pz + 14, 8, 0.36]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 16, 10), hillMat);
      hill.scale.y = hs; hill.position.set(hx, 0, hz); hill.castShadow = true; hill.receiveShadow = true; scene.add(hill);
      circleColliders.push({ x: hx, z: hz, r: hr * 0.72, name: 'a park hill' });
    }
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.16, 20),
      new THREE.MeshStandardMaterial({ color: 0x2e8ab8, roughness: 0.15, metalness: 0.15 }));
    pond.position.set(px + 19, 0.09, pz + 17); scene.add(pond);
    for (const [tx, tz] of [[px - 20, pz - 18], [px + 8, pz - 20], [px - 12, pz + 4], [px + 20, pz - 6], [px - 22, pz + 16], [px + 6, pz + 20]]) makeTree(tx, tz, Math.random() < 0.2);
    for (const [bx2, bz2, ry] of [[px + 12, pz + 17, 0.6], [px + 24, pz + 12, -0.8], [px - 8, pz - 12, 2.4]]) {
      const bench = box(2.4, 0.18, 0.7, M.concrete, bx2, 0.5, bz2, false);
      bench.rotation.y = ry; scene.add(bench);
    }
  }
  // ⛲ FOUNTAIN plaza in the middle block
  {
    const fx = CX, fz = CZ;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6, 0.8, 20), M.concrete);
    basin.position.set(fx, 0.4, fz); basin.castShadow = true; basin.receiveShadow = true; scene.add(basin);
    const fwater = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: 0x3aa8c8, roughness: 0.1, metalness: 0.2 }));
    fwater.position.set(fx, 0.82, fz); scene.add(fwater);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 2.2, 10), M.concrete);
    spout.position.set(fx, 1.6, fz); spout.castShadow = true; scene.add(spout);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x9fe0f5, emissive: 0x5ab8d8, emissiveIntensity: 0.8 }));
    orb.position.set(fx, 2.9, fz); scene.add(orb);
    circleColliders.push({ x: fx, z: fz, r: 6.2, name: 'the fountain' });
  }
  // 🏢 APARTMENT TOWERS: taller city buildings with lit windows, like a real downtown
  {
    const towerTex = canvasTexture(128, (cg, s) => {
      cg.fillStyle = '#8494a2'; cg.fillRect(0, 0, s, s);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) {
        cg.fillStyle = Math.random() < 0.35 ? '#ffd97a' : (Math.random() < 0.5 ? '#2e3d4a' : '#5a7a8a');
        cg.fillRect(8 + c * 20, 8 + r * 15, 13, 9);
      }
    });
    for (const t of TOWER_SPOTS) {
      const tint = pick([0xffffff, 0xd8c8b0, 0xb8c8d8]);
      const tMat = new THREE.MeshStandardMaterial({ map: towerTex, color: tint, roughness: 0.85 });
      const tw = 11, hw = tw / 2, roofY = t.h + 0.7;
      // hollow walls with a doorway gap on the south side — you can walk in!
      scene.add(box(tw, t.h, 0.4, tMat, t.x, t.h / 2, t.z - hw + 0.2)); // north wall
      scene.add(box(0.4, t.h, tw, tMat, t.x - hw + 0.2, t.h / 2, t.z)); // west wall
      scene.add(box(0.4, t.h, tw, tMat, t.x + hw - 0.2, t.h / 2, t.z)); // east wall
      scene.add(box(hw - 1.2, t.h, 0.4, tMat, t.x - (1.2 + (hw - 1.2) / 2), t.h / 2, t.z + hw - 0.2)); // south wall left of door
      scene.add(box(hw - 1.2, t.h, 0.4, tMat, t.x + (1.2 + (hw - 1.2) / 2), t.h / 2, t.z + hw - 0.2)); // south wall right of door
      scene.add(box(2.4, t.h - 3, 0.4, tMat, t.x, 3 + (t.h - 3) / 2, t.z + hw - 0.2)); // lintel over the door
      // roof slab (with hatches open over the stair top and the elevator shaft)
      scene.add(box(8.7, 0.7, tw + 0.7, M.darkMetal, t.x - 1.35, t.h + 0.35, t.z, false));
      scene.add(box(2.7, 0.7, 8.7, M.darkMetal, t.x + hw - 1.35, t.h + 0.35, t.z + 1.35, false));
      // low parapet around the roof edge (visual)
      for (const [px2, pz2, pw, pd2] of [[t.x, t.z - hw + 0.3, tw, 0.35], [t.x - hw + 0.3, t.z, 0.35, tw], [t.x + hw - 0.3, t.z, 0.35, tw]])
        scene.add(box(pw, 0.9, pd2, tMat, px2, roofY + 0.45, pz2, false));
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.4, 10), M.darkMetal);
      tank.position.set(t.x + 2.5, roofY + 1.2, t.z - 2.5); tank.castShadow = true; scene.add(tank);
      // staircase up the east wall (solid steps ascending south->north)
      const nSteps = 14;
      for (let i = 0; i < nSteps; i++) {
        const sh = roofY * (i + 1) / nSteps;
        scene.add(box(2, sh, 0.85, M.concrete, t.x + hw - 1.3, sh / 2, t.z + 4.6 - i * (9.2 / nSteps), false));
      }
      // elevator shaft on the west wall: corner posts + a moving platform (press G inside to ride)
      const shaftX = t.x - hw + 1.4;
      for (const [sx2, sz2] of [[shaftX - 0.9, -2.1], [shaftX + 0.9, -2.1], [shaftX - 0.9, 2.1], [shaftX + 0.9, 2.1]])
        scene.add(box(0.22, t.h, 0.22, M.darkMetal, sx2, t.h / 2, t.z + sz2, false));
      const elevMesh = box(2.1, 0.25, 4.3, M.whitePaint, shaftX, -0.12, t.z, false);
      scene.add(elevMesh);
      // rooftop cannon 💣 (auto-aims at police cars below when you hold U up here)
      const cannonGroup = new THREE.Group();
      const cBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.7, 12), M.darkMetal);
      cBase.position.y = 0.35; cBase.castShadow = true; cannonGroup.add(cBase);
      const barrel = box(0.45, 0.45, 3.4, M.darkMetal, 0, 1.05, 1.2, false);
      barrel.rotation.x = 0.35; cannonGroup.add(barrel);
      cannonGroup.position.set(t.x + 1.2, roofY, t.z - 0.8);
      scene.add(cannonGroup);
      apartmentTowers.push({ x: t.x, z: t.z, h: t.h, roofY, elevY: 0, elevToRoof: false, elevMesh, cannonGroup, cannonX: t.x + 1.2, cannonZ: t.z - 0.8 });
      houseBounds.push({ minX: t.x - hw, maxX: t.x + hw, minZ: t.z - hw, maxZ: t.z + hw });
      // south wall colliders leave the centre doorway OPEN
      houseColliders.push({ minX: t.x - hw - 0.3, maxX: t.x - 1.2, minZ: t.z + hw - 0.3, maxZ: t.z + hw + 0.3, name: 'an apartment tower' });
      houseColliders.push({ minX: t.x + 1.2, maxX: t.x + hw + 0.3, minZ: t.z + hw - 0.3, maxZ: t.z + hw + 0.3, name: 'an apartment tower' });
      houseColliders.push({ minX: t.x - hw - 0.3, maxX: t.x + hw + 0.3, minZ: t.z - hw - 0.3, maxZ: t.z - hw + 0.3, name: 'an apartment tower' });
      houseColliders.push({ minX: t.x - hw - 0.3, maxX: t.x - hw + 0.3, minZ: t.z - hw, maxZ: t.z + hw, name: 'an apartment tower' });
      houseColliders.push({ minX: t.x + hw - 0.3, maxX: t.x + hw + 0.3, minZ: t.z - hw, maxZ: t.z + hw, name: 'an apartment tower' });
    }
  }
  // 🏖️ BEACH strip along the south edge of the deck: sand, umbrellas and deck chairs over the ocean
  {
    const sandStrip = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 18),
      new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xdcc28e, roughness: 1 }));
    sandStrip.rotation.x = -Math.PI / 2; sandStrip.position.set(CX, 0.04, CZ + H - 9); sandStrip.receiveShadow = true; scene.add(sandStrip);
    const umbCols = [0xe84a3a, 0x2ea8b8, 0xe8b820, 0x7a9e4f];
    for (let i = 0; i < 4; i++) {
      const ux = CX - 78 + i * 52, uz = CZ + H - 9 + rand(-3, 3);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6), M.whitePaint);
      pole.position.set(ux, 1.15, uz); scene.add(pole);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.7, 10),
        new THREE.MeshStandardMaterial({ color: umbCols[i], roughness: 0.8 }));
      cone.position.set(ux, 2.5, uz); cone.castShadow = true; scene.add(cone);
      const chair = box(0.7, 0.25, 1.8, new THREE.MeshStandardMaterial({ color: umbCols[i], roughness: 0.8 }), ux + 1.6, 0.35, uz + 1.5, false);
      chair.rotation.x = -0.35; scene.add(chair);
      circleColliders.push({ x: ux, z: uz, r: 0.35, name: 'a beach umbrella' });
    }
  }
  // planter trees along the streets + lamps on every corner, like a land city
  for (const r of [-90, -30, 30, 90]) for (let p = -112; p < 112; p += rand(18, 30)) {
    const side = Math.random() < 0.5 ? -1 : 1;
    if (Math.random() < 0.4) makeTree(CX + r + side * 11.5, CZ + p + rand(-2, 2), Math.random() < 0.3);
    if (Math.random() < 0.4) makeTree(CX + p + rand(-2, 2), CZ + r + side * 11.5, Math.random() < 0.3);
  }
  for (const rx of [-90, -30, 30, 90]) for (const rz of [-90, -30, 30, 90]) {
    makeLamp(CX + rx + 8.4, CZ + rz + 8.4, Math.PI);
    makeLamp(CX + rx - 8.4, CZ + rz - 8.4, 0);
    const off = ((((rx + rz) / 30) % 12) + 12) % 12;
    intersections.push({ x: CX + rx, z: CZ + rz, off });
    makeTrafficLight(CX + rx + 8.2, CZ + rz - 8.2, Math.PI / 2, off);
    makeTrafficLight(CX + rx - 8.2, CZ + rz + 8.2, -Math.PI / 2, off);
  }
  // traffic looping the blocks, exactly like home
  const WC_COLORS = [0xe8f0ee, 0x2ea8b8, 0xe8b820, 0xd96a3a, 0x51606e, 0xe8e0d0];
  for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
    const wps = loopWaypoints(CX + bx, CZ + bz, Math.random() < 0.5);
    const n = pick([1, 1, 2]);
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const car = spawnCar(pick(['sedan', 'hatch', 'suv', 'pickup', 'van', 'taxi']), pick(WC_COLORS), 0, 0, 0);
      if (car.type === 'taxi') car.paintMat.color.set(0xe8b820);
      car.loop = wps; car.wpIndex = Math.floor(t * 4); car.loopT = t * 4 - car.wpIndex;
      const a = wps[car.wpIndex % 4], b = wps[(car.wpIndex + 1) % 4];
      car.group.position.lerpVectors(a, b, car.loopT);
      car.heading = Math.atan2(b.x - a.x, b.z - a.z);
      car.group.rotation.y = car.heading;
      car.speed = rand(7.5, 11);
      trafficCars.push(car);
    }
  }
  // two patrolling police cruisers on the platform
  for (const [bx, bz] of [[-60, -60], [0, 60]]) {
    const cop = spawnPatrolCopWater(CX + bx, CZ + bz);
    policeCars.push(cop);
  }
  function spawnPatrolCopWater(bx, bz) {
    const wps = loopWaypoints(bx, bz, Math.random() < 0.5);
    const cop = spawnCar('police', 0xe8e8e8, 0, 0, 0);
    const t = Math.random();
    cop.loop = wps; cop.wpIndex = Math.floor(t * 4); cop.loopT = t * 4 - cop.wpIndex;
    const a = wps[cop.wpIndex % 4], b = wps[(cop.wpIndex + 1) % 4];
    cop.group.position.lerpVectors(a, b, cop.loopT);
    cop.heading = Math.atan2(b.x - a.x, b.z - a.z);
    cop.group.rotation.y = cop.heading;
    cop.speed = rand(11, 14);
    trafficCars.push(cop);
    return cop;
  }
  // parked cars with drivers on the driveways (stealable, like everywhere else)
  for (let i = 0; i < 7; i++) {
    const lot = pick(waterLots);
    const fwd = new THREE.Vector3(Math.sin(lot.faceAngle), 0, Math.cos(lot.faceAngle));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const p = new THREE.Vector3(lot.x, 0, lot.z).addScaledVector(fwd, rand(7.5, 10)).addScaledVector(side, pick([-2.6, 2.6]));
    const pc = spawnCar(pick(['sedan', 'hatch', 'suv', 'pickup', 'van']), pick(WC_COLORS), p.x, p.z, lot.faceAngle + Math.PI);
    parkedCars.push(pc); addDriver(pc);
  }
  // bridge causeway from the mainland east shore straight to the platform (mind the rails!)
  {
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(54, 2.2, 14), M.asphalt); // proper asphalt causeway deck
    deckB.position.set(272, -1.12, CZ); deckB.receiveShadow = true; scene.add(deckB);
    const roadB = new THREE.Mesh(new THREE.PlaneGeometry(54, 13), M.asphalt);
    roadB.rotation.x = -Math.PI / 2; roadB.position.set(272, 0.03, CZ); roadB.receiveShadow = true; scene.add(roadB);
    const landStrip = new THREE.Mesh(new THREE.PlaneGeometry(46, 13), M.asphalt); // road on the mainland leading to the bridge
    landStrip.rotation.x = -Math.PI / 2; landStrip.position.set(228, 0.03, CZ); landStrip.receiveShadow = true; scene.add(landStrip);
    const bridge1 = { id: 'causeway', collapsed: false, meshes: [], railCols: [] };
    bridges.push(bridge1);
    for (const m of [deckB, roadB]) { m.userData.origY = m.position.y; m.userData.origRz = m.rotation.z || 0; bridge1.meshes.push(m); }
    for (const s of [-1, 1]) {
      const railM = box(54, 0.5, 0.4, pontMat, 272, 0.85, CZ + s * 6.6, false);
      railM.userData.origY = railM.position.y; railM.userData.origRz = 0; bridge1.meshes.push(railM); scene.add(railM);
      const rc = { minX: 247, maxX: 298, minZ: CZ + s * 6.6 - 0.5, maxZ: CZ + s * 6.6 + 0.5, name: 'the bridge rail' };
      houseColliders.push(rc); bridge1.railCols.push(rc);
    }
    for (let bx = 256; bx <= 292; bx += 12) for (const s of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 4.5, 8), pontMat);
      pil.position.set(bx, -1.8, CZ + s * 5.5); scene.add(pil);
    }
  }
  // 🌉 BRIDGE from the Water City east edge all the way to country 2 (the other country, not home!)
  {
    const { ax, az, bx, bz } = BRIDGE2;
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, yaw = Math.atan2(-dz, dx);
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(L + 14, 2.2, 13), M.asphalt); // proper asphalt bridge deck at normal road speed
    deck2.position.set(mx, -1.12, mz); deck2.rotation.y = yaw; deck2.receiveShadow = true; scene.add(deck2);
    { // paved connector from the deck's east road onto the bridge (no mud gap)
      const conn = new THREE.Mesh(new THREE.PlaneGeometry(46, 12), M.asphalt);
      conn.rotation.x = -Math.PI / 2; conn.position.set(CX + H - 26, 0.035, CZ + 4); conn.receiveShadow = true; scene.add(conn);
    }
    { // paved landing road from the bridge end into country 2's road grid (no mud gap)
      const extC = box(46, 0.12, 12, M.asphalt, bx + ux * 21, 0.02, bz + uz * 21, false);
      extC.rotation.y = yaw; scene.add(extC);
    }
    const bridge2 = { id: 'country2', collapsed: false, meshes: [], railCols: [] };
    bridges.push(bridge2);
    for (const m of [deck2]) { m.userData.origY = m.position.y; m.userData.origRz = m.rotation.z || 0; bridge2.meshes.push(m); }
    for (const s of [-1, 1]) {
      const railC = new THREE.Vector3(mx - uz * s * 6.4, 0.85, mz + ux * s * 6.4);
      const rail = box(L + 14, 0.5, 0.4, pontMat, railC.x, railC.y, railC.z, false);
      rail.rotation.y = yaw; rail.userData.origY = rail.position.y; rail.userData.origRz = rail.rotation.z || 0; bridge2.meshes.push(rail); scene.add(rail);
      // round rail posts you can drive BETWEEN — the old diagonal box colliders blocked the whole roadway!
      for (let d = 0; d <= L + 4; d += 5) {
        const t = d / L;
        const rc = { x: ax + dx * t - uz * s * 6.4, z: az + dz * t + ux * s * 6.4, r: 0.55, name: 'the country-2 bridge rail' };
        circleColliders.push(rc); bridge2.railCols.push(rc);
      }
    }
    for (const t of [0.12, 0.32, 0.52, 0.72, 0.9]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 4.5, 10), pontMat);
      pil.position.set(ax + dx * t, -1.8, az + dz * t); scene.add(pil);
    }
    makeSign(bx + 4, bz + 10, 2.2, '#b06a48', 'COUNTRY 2');
  }
  // boat dock on the south-west edge with its own speedboat moored alongside
  {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(36, 1.8, 12),
      new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x9a7a58, roughness: 1 }));
    pier.position.set(CX - H - 14, -0.95, CZ + 62); pier.receiveShadow = true; scene.add(pier);
    for (const [px, pz] of [[-14, -4], [-14, 4], [14, -4], [14, 4]]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3.5, 8), pontMat);
      pil.position.set(CX - H - 14 + px, -1.2, CZ + 62 + pz); scene.add(pil);
    }
    scene.add(box(2, 1.2, 2, M.concrete, CX - H - 24, 0.6, CZ + 58, false)); // crates on the dock
    scene.add(box(1.6, 1, 1.6, M.concrete, CX - H - 21, 0.5, CZ + 66, false));
    parkedCars.push(spawnBoat(0x2e9ec4, CX - H - 16, CZ + 70, -Math.PI / 2)); // nose west, ready to roll
  }
  // lighthouse holding the north-east corner, lamp burning day and night
  {
    const lx = CX + H - 10, lz = CZ - H + 10;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 3, 12), M.concrete);
    base.position.set(lx, 1.5, lz); base.castShadow = true; scene.add(base);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.8 }));
    tower.position.set(lx, 9, lz); tower.castShadow = true; scene.add(tower);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 });
    for (const by of [5.5, 10.5]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.0, 1.8, 12), bandMat);
      band.position.set(lx, by, lz); scene.add(band);
    }
    const lampM = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffd97a, emissiveIntensity: 2.4 }));
    lampM.position.set(lx, 15.8, lz); scene.add(lampM);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.8, 12), bandMat);
    roof.position.set(lx, 17.6, lz); roof.castShadow = true; scene.add(roof);
    const ll = new THREE.PointLight(0xffd9a0, 50, 150, 1.4);
    ll.position.set(lx, 16, lz); scene.add(ll);
    circleColliders.push({ x: lx, z: lz, r: 3.2, name: 'the lighthouse' });
    houseBounds.push({ minX: lx - 3, maxX: lx + 3, minZ: lz - 3, maxZ: lz + 3 });
  }
  // edge lamps twinkling around the deck + the city sign at the bridge entrance
  {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2b3a42, roughness: 0.6, metalness: 0.5 });
    const lampMat2 = new THREE.MeshStandardMaterial({ color: 0xbfeef5, emissive: 0x9fe8f5, emissiveIntensity: 1.6 });
    for (let p = -H + 4; p <= H - 4; p += 24) {
      for (const [ex, ez] of [[CX + p, CZ - H + 4], [CX + p, CZ + H - 4], [CX - H + 4, CZ + p], [CX + H - 4, CZ + p]]) {
        scene.add(box(0.16, 1.1, 0.16, postMat, ex, 0.55, ez, false));
        scene.add(box(0.34, 0.2, 0.34, lampMat2, ex, 1.15, ez, false));
      }
    }
    makeSign(CX - H - 6, CZ - 10, Math.PI / 2, '#0e7a8a', 'WATER CITY');
  }
}
/* ---------- 🎓 DRIVING SCHOOL TRAINING GROUND: a cone course on its own ocean platform (no city, no traffic) ---------- */
{
  const TX = TRAIN_CX, TZ = TRAIN_CZ;
  const pontMatT = new THREE.MeshStandardMaterial({ color: 0x2b4a5a, roughness: 0.6, metalness: 0.5 });
  const tDeck = new THREE.Mesh(new THREE.BoxGeometry(188, 2.2, 88), M.concrete);
  tDeck.position.set(TX, -1.12, TZ); tDeck.receiveShadow = true; scene.add(tDeck);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(168, 13), M.asphalt); // main practice lane
  lane.rotation.x = -Math.PI / 2; lane.position.set(TX, 0.03, TZ); lane.receiveShadow = true; scene.add(lane);
  const lane2 = new THREE.Mesh(new THREE.PlaneGeometry(168, 10), M.asphalt); // second lane (parking/reversing practice)
  lane2.rotation.x = -Math.PI / 2; lane2.position.set(TX, 0.03, TZ - 24); lane2.receiveShadow = true; scene.add(lane2);
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 13), M.whitePaint);
  startLine.rotation.x = -Math.PI / 2; startLine.position.set(TX - 72, 0.05, TZ); scene.add(startLine);
  const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 13), M.whitePaint);
  finishLine.rotation.x = -Math.PI / 2; finishLine.position.set(TX + 72, 0.05, TZ); scene.add(finishLine);
  // roundabout ring at the west end
  const ring = new THREE.Mesh(new THREE.RingGeometry(8.5, 10.2, 36), M.whitePaint);
  ring.rotation.x = -Math.PI / 2; ring.position.set(TX - 58, 0.045, TZ); scene.add(ring);
  // cone gates down the main lane + a slalom line
  for (let cx = -64; cx <= 70; cx += 13) { makeCone(cx, TZ - 6.5); makeCone(cx, TZ + 6.5); }
  for (const [gx, gz] of [[-40, 0], [-15, -4], [10, 0], [35, -4], [60, 0]]) makeCone(gx, TZ + gz);
  for (let i = 0; i < 5; i++) makeCone(TX - 70 + i * 34, TZ - 24 + (i % 2) * 8); // reversing practice cones
  // painted parking bays at the east end of the second lane
  for (let i = 0; i <= 4; i++) {
    const div = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 9), M.whitePaint);
    div.rotation.x = -Math.PI / 2; div.position.set(TX + 56 + i * 6, 0.05, TZ - 24); scene.add(div);
  }
  const bayBack = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.35), M.whitePaint);
  bayBack.rotation.x = -Math.PI / 2; bayBack.position.set(TX + 68, 0.05, TZ - 28.5); scene.add(bayBack);
  // edge pillars into the sea + signs
  for (const [px, pz] of [[-88, -38], [0, -38], [88, -38], [-88, 38], [0, 38], [88, 38]]) {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 4.5, 10), pontMatT);
    pil.position.set(TX + px, -1.8, TZ + pz); scene.add(pil);
  }
  makeSign(TX - 84, TZ - 12, Math.PI / 2, '#2e5a88', 'SCHOOL');
  makeSign(TX + 84, TZ + 10, -Math.PI / 2, '#2e5a88', 'SCHOOL');
  makeSign(TX - 24, TZ + 9, Math.PI, '#b11f24', 'STOP'); // 🛑 stop sign at the lane crossing point (school lesson)
}
const C2_PALETTES = [
  { wall: 0xf2e6cf, roof: 0xb06a48 }, { wall: 0xe8d8c8, roof: 0xa85f3c },
  { wall: 0xd9e2e2, roof: 0x8a6a58 }, { wall: 0xf5ead6, roof: 0xc08552 },
  { wall: 0xe6d3b8, roof: 0x9e5638 }, { wall: 0xefe0cc, roof: 0x93502f },
];
const C2_COLORS = [0xe8b820, 0xd96a3a, 0x3a9e8a, 0xe8e0d0, 0xb84a6e, 0x4a7ab8, 0xe8e3da];
const c2Lots = [];
{
  const OX = COUNTRY2_OX;
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(264, 264),
    new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xd3b57e, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(OX, 0.01, 0); sand.receiveShadow = true; scene.add(sand);
  for (const r of [-60, 0, 60]) {
    const rv = new THREE.Mesh(new THREE.PlaneGeometry(14, 264), M.asphalt);
    rv.rotation.x = -Math.PI / 2; rv.position.set(OX + r, 0.03, 0); rv.receiveShadow = true; scene.add(rv);
    const rh = new THREE.Mesh(new THREE.PlaneGeometry(264, 14), M.asphalt);
    rh.rotation.x = -Math.PI / 2; rh.position.set(OX, 0.035, r); rh.receiveShadow = true; scene.add(rh);
    for (let p = -120; p <= 120; p += 10) {
      if ([-60, 0, 60].some(o => Math.abs(p - o) < 11)) continue;
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3), M.whitePaint);
      d1.rotation.x = -Math.PI / 2; d1.position.set(OX + r, 0.06, p); scene.add(d1);
      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.28), M.whitePaint);
      d2.rotation.x = -Math.PI / 2; d2.position.set(OX + p, 0.06, r); scene.add(d2);
    }
  }
  for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
    const lots = [
      { x: OX + bx - 12, z: bz - 12, face: Math.PI }, { x: OX + bx + 12, z: bz - 12, face: Math.PI },
      { x: OX + bx - 12, z: bz + 12, face: 0 }, { x: OX + bx + 12, z: bz + 12, face: 0 },
    ];
    for (const lot of lots) {
      const h = makeHouse(lot.x, lot.z, lot.face, pick(C2_PALETTES));
      c2Lots.push(h); houseLots.push(h);
    }
  }
  for (const r of [-60, 0, 60]) for (let p = -118; p < 118; p += rand(14, 24)) {
    const side = Math.random() < 0.5 ? -1 : 1;
    if (Math.random() < 0.55) makeTree(OX + r + side * 11.5, p + rand(-2, 2), Math.random() < 0.25);
    if (Math.random() < 0.45) makeTree(OX + p + rand(-2, 2), r + side * 11.5, Math.random() < 0.25);
  }
  for (const rx of [-60, 0, 60]) for (const rz of [-60, 0, 60]) {
    makeLamp(OX + rx + 8.4, rz + 8.4, Math.PI);
    makeLamp(OX + rx - 8.4, rz - 8.4, 0);
    const off2 = (((rx + rz) / 60) % 12 + 12) % 12;
    intersections.push({ x: OX + rx, z: rz, off: off2 });
    makeTrafficLight(OX + rx + 8.2, rz - 8.2, Math.PI / 2, off2);
    makeTrafficLight(OX + rx - 8.2, rz + 8.2, -Math.PI / 2, off2);
  }
  // perimeter hedge
  const hk = (w, d, hx, hz) => { const m = box(w, 2.2, d, M.hedge, hx, 1.1, hz, false); scene.add(m); };
  // (no perimeter hedge in country 2 either — open shoreline all around)
  // airport of country 2: runway along X at z=0
  const runway2 = new THREE.Mesh(new THREE.PlaneGeometry(120, 16), M.asphalt);
  runway2.rotation.x = -Math.PI / 2; runway2.position.set(OX + 150, 0.045, 0); runway2.receiveShadow = true; scene.add(runway2);
  for (let x = OX + 96; x <= OX + 204; x += 9) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.5), M.whitePaint);
    d.rotation.x = -Math.PI / 2; d.position.set(x, 0.06, 0); scene.add(d);
  }
  const apron2 = new THREE.Mesh(new THREE.PlaneGeometry(30, 24), M.concrete);
  apron2.rotation.x = -Math.PI / 2; apron2.position.set(OX + 112, 0.04, -20); apron2.receiveShadow = true; scene.add(apron2);
  const taxi2 = new THREE.Mesh(new THREE.PlaneGeometry(22, 10), M.asphalt);
  taxi2.rotation.x = -Math.PI / 2; taxi2.position.set(OX + 122, 0.04, -12); taxi2.receiveShadow = true; scene.add(taxi2);
  const hangar2 = new THREE.Group();
  hangar2.add(box(22, 8, 18, new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.8 }), 0, 4, 0));
  const hroof2 = pitchedRoof(23, 19, 3.5, new THREE.MeshStandardMaterial({ color: 0xa85f3c, roughness: 0.95 }));
  hroof2.position.y = 8; hangar2.add(hroof2);
  hangar2.add(box(0.3, 6, 14, M.darkMetal, -11.1, 3, 0, false));
  hangar2.position.set(OX + 120, 0, -32); scene.add(hangar2);
  houseBounds.push({ minX: OX + 108.8, maxX: OX + 131.2, minZ: -41.2, maxZ: -22.8 });
  houseColliders.push({ minX: OX + 108.8, maxX: OX + 131.2, minZ: -41.2, maxZ: -22.8, name: 'a hangar' });
  const tower2 = new THREE.Group();
  const shaft2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.7, 12, 10), M.concrete);
  shaft2.position.y = 6; shaft2.castShadow = true; tower2.add(shaft2);
  tower2.add(box(5, 2.6, 5, windowMat, 0, 13.4, 0));
  tower2.add(box(5.6, 0.5, 5.6, new THREE.MeshStandardMaterial({ color: 0xa85f3c, roughness: 0.9 }), 0, 15, 0));
  tower2.position.set(OX + 98, 0, 26); scene.add(tower2);
  circleColliders.push({ x: OX + 98, z: 26, r: 2.2, name: 'the control tower' });
  // traffic on country-2 streets (bright local colours)
  for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
    const wps = loopWaypoints(OX + bx, bz, Math.random() < 0.5);
    const n = pick([1, 1, 2]);
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const car = spawnCar(pick(['sedan', 'hatch', 'suv', 'pickup', 'van', 'taxi']), pick(C2_COLORS), 0, 0, 0);
      if (car.type === 'taxi') car.paintMat.color.set(0xe8b820);
      car.loop = wps; car.wpIndex = Math.floor(t * 4); car.loopT = t * 4 - car.wpIndex;
      const a = wps[car.wpIndex % 4], b = wps[(car.wpIndex + 1) % 4];
      car.group.position.lerpVectors(a, b, car.loopT);
      car.heading = Math.atan2(b.x - a.x, b.z - a.z);
      car.group.rotation.y = car.heading;
      car.speed = rand(7.5, 11);
      trafficCars.push(car);
    }
  }
  // roaming police cruisers in country 2 too
  for (const [bx, bz] of [[-60, -60], [0, 60]]) {
    const wps = loopWaypoints(OX + bx, bz, Math.random() < 0.5);
    const cop = spawnCar('police', 0xe8e8e8, 0, 0, 0);
    const t = Math.random();
    cop.loop = wps; cop.wpIndex = Math.floor(t * 4); cop.loopT = t * 4 - cop.wpIndex;
    const a = wps[cop.wpIndex % 4], b = wps[(cop.wpIndex + 1) % 4];
    cop.group.position.lerpVectors(a, b, cop.loopT);
    cop.heading = Math.atan2(b.x - a.x, b.z - a.z);
    cop.group.rotation.y = cop.heading;
    cop.speed = rand(11, 15);
    trafficCars.push(cop); policeCars.push(cop);
  }
  // parked cars on country-2 driveways
  for (let i = 0; i < 7; i++) {
    const lot = pick(c2Lots);
    const fwd = new THREE.Vector3(Math.sin(lot.faceAngle), 0, Math.cos(lot.faceAngle));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const p = new THREE.Vector3(lot.x, 0, lot.z).addScaledVector(fwd, rand(7.5, 10)).addScaledVector(side, pick([-2.6, 2.6]));
    const pc1 = spawnCar(pick(['sedan', 'hatch', 'suv', 'pickup', 'van']), pick(C2_COLORS), p.x, p.z, lot.faceAngle + Math.PI);
    parkedCars.push(pc1); addDriver(pc1);
  }
}
const plane2 = spawnPlane(0xe86a4a, COUNTRY2_OX + 95, 0, Math.PI / 2); // nose east, west end of runway 2
parkedCars.push(plane2);
/* ---------- boat dock + store on the beach ⛵ ---------- */
{
  const dockMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x8a6f4d, roughness: 1 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 34), dockMat);
  pier.position.set(90, 0.55, 262); pier.castShadow = true; pier.receiveShadow = true; scene.add(pier);
  for (const [px, pz] of [[87.5, 250], [92.5, 250], [87.5, 262], [92.5, 262], [87.5, 274], [92.5, 274]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.2, 8), M.trunk);
    post.position.set(px, -0.6, pz); scene.add(post);
    circleColliders.push({ x: px, z: pz, r: 0.45, name: 'a dock post' });
  }
  const dockSignTex = canvasTexture(256, (cg, s) => {
    cg.fillStyle = '#2e7ab8'; cg.fillRect(0, 0, s, s);
    cg.fillStyle = '#fff'; cg.font = 'bold 64px sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.fillText('BOATS', s / 2, s / 2 + 4);
  });
  const store = new THREE.Group();
  store.add(box(9, 3.6, 7, new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.85 }), 0, 1.8, 0));
  store.add(box(9.7, 0.35, 7.7, new THREE.MeshStandardMaterial({ color: 0x2e7ab8, roughness: 0.7 }), 0, 3.8, 0));
  store.add(box(6, 1.3, 0.12, windowLitMat, 0, 1.7, 3.55, false));
  store.add(box(1.4, 2.4, 0.12, new THREE.MeshStandardMaterial({ color: 0x6b3a2a, roughness: 0.8 }), -2.6, 1.2, 3.55, false));
  const dsign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.4), new THREE.MeshStandardMaterial({ map: dockSignTex, side: THREE.DoubleSide }));
  dsign.position.set(0, 4.7, 3.6); store.add(dsign);
  store.position.set(76, 0, 238); scene.add(store);
  houseBounds.push({ minX: 70.8, maxX: 81.2, minZ: 234.3, maxZ: 241.7 });
  houseColliders.push({ minX: 70.8, maxX: 81.2, minZ: 234.3, maxZ: 241.7, name: 'a boat store' });
  parkedCars.push(spawnBoat(0xe8e8e8, 95.5, 272, 0)); // moored by the pier, nose out to sea
/* ---------- boat fuel docks ⛽🚤 floating petrol stations for boats ---------- */
const boatFuelDocks = [];
function makeBoatFuelDock(x, z) {
  const g = new THREE.Group();
  const pont = new THREE.Mesh(new THREE.BoxGeometry(11, 1.1, 7),
    new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x707880, roughness: 0.9 }));
  pont.position.y = -0.25; pont.receiveShadow = true; g.add(pont);
  const pumpMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6, metalness: 0.3 });
  g.add(box(1.1, 1.7, 0.8, pumpMat, -2.5, 1.1, 0, false));
  g.add(box(1.1, 1.7, 0.8, pumpMat, 2.5, 1.1, 0, false));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 8), M.darkMetal);
  pole.position.set(0, 2.1, -2.8); g.add(pole);
  const fuelTex = canvasTexture(256, (cg, s) => {
    cg.fillStyle = '#c0392b'; cg.fillRect(0, 0, s, s);
    cg.fillStyle = '#fff'; cg.font = 'bold 92px sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.fillText('FUEL', s / 2, s / 2 + 4);
  });
  const fsign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2),
    new THREE.MeshStandardMaterial({ map: fuelTex, side: THREE.DoubleSide, emissive: 0x661111, emissiveIntensity: 0.4 }));
  fsign.position.set(0, 3.6, -2.8); g.add(fsign);
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xe8762a, roughness: 0.7 });
  for (const [bx2, bz2] of [[-6, -4], [6, -4], [-6, 4], [6, 4]]) {
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), buoyMat);
    buoy.position.set(bx2, -0.35, bz2); g.add(buoy);
  }
  g.position.set(x, 0, z);
  scene.add(g);
  boatFuelDocks.push({ x, z });
  return g;
}
makeBoatFuelDock(104, 272); // home beach pier
makeBoatFuelDock(272, 255); // Water City dock
makeBoatFuelDock(COUNTRY2_OX, 152); // country-2 south shore
}

const allVehicles = [playerCar, ...parkedCars, ...trafficCars];

/* police officers hidden in police cars — they get out and come for you when close */
const officers = [];
for (const pc of policeCars) {
  const p = makePerson(0x1f2a44, 0x181c24);
  p.group.position.copy(pc.group.position);
  p.group.visible = false;
  scene.add(p.group);
  const off = { ...p, car: pc, state: 'inCar', walkPhase: 0 };
  pc.officer = off;
  officers.push(off);
}

/* ---------- gas stations ⛽ (stop in the zone, tank fills automatically) ---------- */
const gasStations = [];
const gasSignTex = canvasTexture(256, (cg, s) => {
  cg.fillStyle = '#b03a2e'; cg.fillRect(0, 0, s, s);
  cg.fillStyle = '#fff'; cg.font = 'bold 92px sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.fillText('GAS', s / 2, s / 2 + 6);
});
function makeGasStation(x, z) {
  const g = new THREE.Group();
  const fore = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), M.concrete);
  fore.rotation.x = -Math.PI / 2; fore.position.y = 0.045; fore.receiveShadow = true; g.add(fore);
  const shopMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.55, metalness: 0.25 });
  g.add(box(10, 4, 6, shopMat, 0, 2, -8.5));
  g.add(box(10.6, 0.45, 6.6, redMat, 0, 4.2, -8.5));
  g.add(box(7, 1.6, 0.12, windowLitMat, 0, 1.9, -5.45, false));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshStandardMaterial({ map: gasSignTex, side: THREE.DoubleSide }));
  sign.position.set(0, 5.6, -5.4); g.add(sign);
  // canopy on poles + pumps underneath
  g.add(box(15.2, 0.45, 11.2, redMat, 0, 5.05, 1));
  g.add(box(15, 0.4, 11, M.whitePaint, 0, 5.45, 1));
  for (const [px2, pz2] of [[-6.8, -3.2], [6.8, -3.2], [-6.8, 5.2], [6.8, 5.2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 5.1, 8), M.pole);
    pole.position.set(px2, 2.55, pz2); pole.castShadow = true; g.add(pole);
    circleColliders.push({ x: x + px2, z: z + pz2, r: 0.35, name: 'a gas station pole' });
  }
  for (const sx of [-2.6, 2.6]) {
    g.add(box(0.75, 1.5, 0.55, redMat, sx, 0.75, 0.8));
    g.add(box(0.82, 0.32, 0.62, M.whitePaint, sx, 1.66, 0.8, false));
    g.add(box(0.5, 0.4, 0.06, windowMat, sx, 1.15, 1.09, false));
    circleColliders.push({ x: x + sx, z: z + 0.8, r: 0.7, name: 'a gas pump' });
  }
  // tall price sign
  const sp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6.5, 8), M.pole);
  sp2.position.set(8.6, 3.25, 6.8); sp2.castShadow = true; g.add(sp2);
  const psign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({ map: gasSignTex, side: THREE.DoubleSide }));
  psign.position.set(8.6, 6.2, 6.8); g.add(psign);
  circleColliders.push({ x: x + 8.6, z: z + 6.8, r: 0.35, name: 'a gas station sign' });
  g.position.set(x, 0, z); scene.add(g);
  houseBounds.push({ minX: x - 5.2, maxX: x + 5.2, minZ: z - 11.7, maxZ: z - 5.3 });
  houseColliders.push({ minX: x - 5.2, maxX: x + 5.2, minZ: z - 11.7, maxZ: z - 5.3, name: 'a gas station shop' });
  gasStations.push({ x, z });
}
makeGasStation(60, 60);
makeGasStation(-60, -60);
makeGasStation(-120, 120);
makeGasStation(120, -120);
makeGasStation(152, 28); // by the airport taxiway
makeGasStation(COUNTRY2_OX + 60, 60);
makeGasStation(WATER_CX + 60, WATER_CZ + 60); // ⛽ the gas station out on the water!
makeGasStation(-180, -180);
makeGasStation(180, 180);

/* ---------- new places: mountains, beach, forest, pond, desert mesas ---------- */
function makePalm(x, z) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, rand(4.5, 6.5), 7), M.trunk);
  trunk.position.y = 2.8; trunk.rotation.z = rand(-0.16, 0.16); trunk.castShadow = true; g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: pick([0x4a8a3e, 0x5a9a48, 0x3d7a34]), roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const top = new THREE.Mesh(new THREE.SphereGeometry(rand(1.3, 1.9), 8, 6), leafMat);
    top.scale.y = 0.45;
    top.position.set(rand(-1, 1), 5.9 + rand(0, 0.5), rand(-1, 1));
    top.castShadow = true; g.add(top);
  }
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshStandardMaterial({ color: 0x7a5a34, roughness: 1 }));
    nut.position.set(rand(-0.5, 0.5), 5.5, rand(-0.5, 0.5)); g.add(nut);
  }
  g.position.set(x, 0, z); scene.add(g);
  circleColliders.push({ x, z, r: 0.45, name: 'a palm tree' });
}
{
  // MOUNTAINS along the north edge (snow caps) + foothills + a snowfield with pines
  const rockMats = [0x9aa0a4, 0x8a8d90, 0xa8a29a].map(c => new THREE.MeshStandardMaterial({ map: dirtTex, color: c, roughness: 1 }));
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.9 });
  for (let x = -248; x <= 248; x += rand(24, 34)) {
    if (Math.abs(x - 45) < 48) continue; // the PASS: wide clear gap so no cone base can encroach on the road
    const h = rand(24, 42), r = rand(17, 27), z = -245 + rand(-5, 5); // peaks sit north of the coast road, rising from the sea
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), pick(rockMats));
    cone.position.set(x, h / 2 - 1, z); cone.rotation.y = rand(0, 3); scene.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, h * 0.34, 7), snowMat);
    cap.position.set(x, h - h * 0.34 / 2 - 1, z); cap.rotation.y = cone.rotation.y; scene.add(cap);
    circleColliders.push({ x, z, r: r * 0.72, name: 'a mountain' });
  }
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x6b7a5a, roughness: 1 });
  for (let x = -240; x <= 240; x += rand(26, 36)) {
    if (Math.abs(x - 45) < 40) continue; // pass corridor stays clear of foothills too
    const h = rand(9, 16), r = rand(10, 16), z = -228 + rand(-3, 3); // north of the coast road, never on it
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), hillMat);
    cone.position.set(x, h / 2 - 1, z); scene.add(cone);
    if (Math.random() < 0.6) circleColliders.push({ x, z, r: r * 0.7, name: 'a hill' });
  }
  const snowPlane = new THREE.Mesh(new THREE.PlaneGeometry(80, 20), snowMat);
  snowPlane.rotation.x = -Math.PI / 2; snowPlane.position.set(-40, 0.02, -218); snowPlane.receiveShadow = true; scene.add(snowPlane);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2e4a2e, roughness: 1 });
  for (let i = 0; i < 12; i++) {
    const px = rand(-75, -5), pz = rand(-228, -220);
    const pg = new THREE.Group();
    const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 7), M.trunk);
    pt.position.y = 0.8; pt.castShadow = true; pg.add(pt);
    for (let k = 0; k < 2; k++) {
      const pc = new THREE.Mesh(new THREE.ConeGeometry(1.6 - k * 0.45, 2.2, 8), pineMat);
      pc.position.y = 2.2 + k * 1.5; pc.castShadow = true; pg.add(pc);
    }
    pg.position.set(px, 0, pz); scene.add(pg);
    circleColliders.push({ x: px, z: pz, r: 0.45, name: 'a pine tree' });
  }
  // BEACH along the south edge: sand, palms, umbrellas, towels, beach balls
  const sandPlane = new THREE.Mesh(new THREE.PlaneGeometry(520, 30),
    new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xe3c98f, roughness: 1 }));
  sandPlane.rotation.x = -Math.PI / 2; sandPlane.position.set(0, 0.015, 238); sandPlane.receiveShadow = true; scene.add(sandPlane);
  for (let x = -240; x <= 240; x += rand(18, 30)) makePalm(x + rand(-3, 3), rand(230, 246));
  const umbColors = [0xe0671e, 0x2e9ed8, 0xe8b820, 0xd84a7a, 0x3aa84a];
  for (let i = 0; i < 6; i++) {
    const ux = rand(-230, 230), uz = rand(233, 245);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 6), M.whitePaint);
    pole.position.set(ux, 1.05, uz); scene.add(pole);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 10), new THREE.MeshStandardMaterial({ color: pick(umbColors), roughness: 0.8 }));
    umb.position.set(ux, 2.15, uz); umb.castShadow = true; scene.add(umb);
    const towel = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshStandardMaterial({ color: pick(umbColors), roughness: 1 }));
    towel.rotation.x = -Math.PI / 2; towel.rotation.z = rand(0, 3);
    towel.position.set(ux + rand(-2, 2), 0.045, uz + rand(-1.5, 1.5)); towel.receiveShadow = true; scene.add(towel);
  }
  for (let i = 0; i < 4; i++) {
    const bx = rand(-150, 150), bz = rand(162, 176);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), new THREE.MeshStandardMaterial({ color: pick(umbColors), roughness: 0.5 }));
    ball.position.set(bx, 0.35, bz); ball.castShadow = true; scene.add(ball);
    pickables.push({ obj: ball, x: bx, z: bz, kind: 'beach ball', landY: 0.35, vel: new THREE.Vector3(), carried: false, flying: false, col: null });
  }
  // FOREST down the west edge
  for (let i = 0; i < 42; i++) makeTree(rand(-178, -156), rand(-130, 130), Math.random() < 0.3);
  // POND in the south-east block centre
  const pond = new THREE.Mesh(new THREE.CircleGeometry(7, 20),
    new THREE.MeshStandardMaterial({ color: 0x3a7ab8, roughness: 0.15, metalness: 0.2 }));
  pond.rotation.x = -Math.PI / 2; pond.position.set(120, 0.035, 120); pond.receiveShadow = true; scene.add(pond);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + rand(-0.3, 0.3);
    const rock = new THREE.Mesh(new THREE.SphereGeometry(rand(0.5, 1), 8, 6), rockMat);
    rock.scale.y = 0.6;
    rock.position.set(120 + Math.cos(ang) * 7.4, 0.3, 120 + Math.sin(ang) * 7.4);
    rock.castShadow = true; scene.add(rock);
  }
  // DESERT MESAS + CACTI in country 2
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0xa85f3c, roughness: 1 });
  const mesaTopMat = new THREE.MeshStandardMaterial({ color: 0x8a4a30, roughness: 1 });
  for (const dx of [-95, -25, 55, 120]) {
    const mx = COUNTRY2_OX + dx, mz = -124 + rand(-4, 4);
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(16, 24, 13, 10), mesaMat);
    mesa.position.set(mx, 6.5, mz); scene.add(mesa);
    const mcap = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 1.4, 10), mesaTopMat);
    mcap.position.set(mx, 13.4, mz); scene.add(mcap);
    circleColliders.push({ x: mx, z: mz, r: 20, name: 'a mesa' });
  }
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3d7a3a, roughness: 0.9 });
  for (let i = 0; i < 12; i++) {
    const cx = COUNTRY2_OX + rand(-115, 115), cz = rand(-115, 115);
    if (!clearOfRoads(cx, cz, 1)) continue;
    const cg = new THREE.Group();
    const ch = rand(2, 3.4);
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, ch, 8), cactusMat);
    main.position.y = ch / 2; main.castShadow = true; cg.add(main);
    const armH = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 7), cactusMat);
    armH.rotation.z = Math.PI / 2; armH.position.set(0.55, ch * 0.62, 0); cg.add(armH);
    const armV = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.1, 7), cactusMat);
    armV.position.set(0.95, ch * 0.62 + 0.45, 0); cg.add(armV);
    cg.position.set(cx, 0, cz); cg.rotation.y = rand(0, 6.28); scene.add(cg);
    circleColliders.push({ x: cx, z: cz, r: 0.5, name: 'a cactus' });
  }
}

/* ---------- beach path, lifeguard tower, mountain backdrop, foothill trail ---------- */
let beachFoam = null;
{
  const pathMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xa88a5e, roughness: 1 });
  const pathSeg = (x1, z1, x2, z2, w = 5) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, len), pathMat);
    m.position.set((x1 + x2) / 2, 0.03, (z1 + z2) / 2);
    m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
    m.receiveShadow = true; scene.add(m);
  };
  // drive from the coast road down to the sand, then all along the shoreline
  pathSeg(60, 208, 60, 249, 6);
  pathSeg(-248, 239, 248, 239, 6);
  makeSign(54, 212, 0, '#2e7ab8', 'BEACH');
  // wet sand band + animated foam edge at the waterline
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(520, 8),
    new THREE.MeshStandardMaterial({ color: 0xb89a68, roughness: 0.55 }));
  wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0.028, 249); wet.receiveShadow = true; scene.add(wet);
  beachFoam = new THREE.Mesh(new THREE.PlaneGeometry(520, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0.4 }));
  beachFoam.rotation.x = -Math.PI / 2; beachFoam.position.set(0, 0.045, 251); scene.add(beachFoam);
  // lifeguard tower
  const lg = new THREE.Group();
  const lgRed = new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.7 });
  for (const [lx, lz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 7), M.whitePaint);
    leg.position.set(lx * 0.8, 2.6, lz * 0.8); leg.rotation.z = -lx * 0.12; leg.rotation.x = lz * 0.12; leg.castShadow = true; lg.add(leg);
    circleColliders.push({ x: 84 + lx * 0.8, z: 242 + lz * 0.8, r: 0.4, name: 'the lifeguard tower' });
  }
  lg.add(box(4.4, 0.3, 4.4, M.whitePaint, 0, 5.1, 0));
  lg.add(box(3.2, 2.2, 3.2, new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.8 }), 0, 6.4, 0));
  lg.add(box(3.8, 0.7, 3.8, lgRed, 0, 7.8, 0));
  lg.add(box(2.6, 1.2, 0.1, windowMat, 0, 6.6, 1.65, false));
  lg.position.set(84, 0, 242); scene.add(lg);
  // shallow water you can drive/wade into (cars and planes sink here)
  const shallowMat = new THREE.MeshStandardMaterial({ color: 0x3a86c8, transparent: true, opacity: 0.5, roughness: 0.15, metalness: 0.1 });
  const shallow1 = new THREE.Mesh(new THREE.PlaneGeometry(380, 75), shallowMat);
  shallow1.rotation.x = -Math.PI / 2; shallow1.position.set(5, 0.02, 212); scene.add(shallow1);
  const shallow2 = new THREE.Mesh(new THREE.PlaneGeometry(260, 55), shallowMat);
  shallow2.rotation.x = -Math.PI / 2; shallow2.position.set(COUNTRY2_OX, 0.02, 152); scene.add(shallow2);
  // beach chairs + sandcastles near the waterline
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.9 });
  for (const [chx, chz] of [[-30, 242], [-24, 244], [70, 243], [76, 241], [120, 242]]) {
    const ch = new THREE.Group();
    const seat = box(0.9, 0.08, 1.5, chairMat, 0, 0.45, 0); seat.rotation.x = 0.5; ch.add(seat);
    const backr = box(0.9, 1.1, 0.08, chairMat, 0, 0.85, -0.55); backr.rotation.x = -0.5; ch.add(backr);
    ch.add(box(0.08, 0.5, 0.08, M.darkMetal, -0.4, 0.25, 0.5, false));
    ch.add(box(0.08, 0.5, 0.08, M.darkMetal, 0.4, 0.25, 0.5, false));
    ch.position.set(chx, 0, chz); ch.rotation.y = rand(-0.4, 0.4) + Math.PI; scene.add(ch);
  }
  const castleMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xd8bc88, roughness: 1 });
  for (const [scx, scz] of [[-52, 249], [95, 250], [140, 247]]) {
    const cg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 0.9, 9), castleMat);
    base.position.y = 0.45; base.castShadow = true; cg.add(base);
    for (const [tx, tz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.3, 8), castleMat);
      tur.position.set(tx, 0.95, tz); tur.castShadow = true; cg.add(tur);
      const troof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 8), lgRed);
      troof.position.set(tx, 1.85, tz); cg.add(troof);
    }
    // a toy sword planted in the sandcastle
    const sword = new THREE.Group();
    const bladeS = box(0.09, 0.75, 0.025, new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.25, metalness: 0.8 }), 0, 0.45, 0, false);
    sword.add(bladeS);
    sword.add(box(0.36, 0.07, 0.07, new THREE.MeshStandardMaterial({ color: 0xd8a832, roughness: 0.35, metalness: 0.7 }), 0, 0.08, 0, false));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0x6b4c2e, roughness: 0.9 }));
    grip.position.y = -0.06; sword.add(grip);
    sword.position.set(0, 1.05, 0); sword.rotation.z = 0.28; sword.rotation.y = rand(0, 3);
    cg.add(sword);
    cg.position.set(scx, 0, scz); scene.add(cg);
    circleColliders.push({ x: scx, z: scz, r: 1.1, name: 'a sandcastle' });
  }
  // far backdrop peaks (beyond the hedge, for depth in the fog)
  const farMat = new THREE.MeshStandardMaterial({ color: 0x7d8aa0, roughness: 1 });
  for (let x = -260; x <= 260; x += rand(34, 48)) {
    if (Math.abs(x - 45) < 55) continue; // pass vista stays open
    const h = rand(38, 58), r = rand(24, 36);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), farMat);
    cone.position.set(x, h / 2 - 2, -268 + rand(-6, 6)); scene.add(cone);
  }
  // scree boulders scattered at the mountain bases
  const screeMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x9a9da2, roughness: 1 });
  for (let i = 0; i < 26; i++) {
    const sx = rand(-245, 245), sz = rand(-232, -222), sr = rand(0.8, 2.4);
    if (Math.abs(sx - 45) < 24) continue; // keep boulders off the pass road and the coast road
    const rock = new THREE.Mesh(new THREE.SphereGeometry(sr, 9, 7), screeMat);
    rock.scale.y = 0.55; rock.position.set(sx, sr * 0.32, sz); rock.rotation.y = rand(0, 3);
    rock.castShadow = true; scene.add(rock);
    if (sr > 1.3) circleColliders.push({ x: sx, z: sz, r: sr * 0.85, name: 'a boulder' });
  }
  // winding dirt trail through the foothills (past the snowfield) — built for the 4x4
  const trailPts = [[-150, -212], [-110, -223], [-70, -210], [-30, -224], [10, -211], [50, -223], [90, -212], [130, -224], [165, -215]];
  for (let i = 0; i < trailPts.length - 1; i++) pathSeg(trailPts[i][0], trailPts[i][1], trailPts[i + 1][0], trailPts[i + 1][1], 5);
  makeSign(-153, -209, 0, '#7a5a34', 'TRAIL');
}

/* ---------- mountain PASS: a clear dirt road through the range to a summit overlook ---------- */
{
  const passMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xa88a5e, roughness: 1 });
  const segP = (x1, z1, x2, z2, w = 7) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, len), passMat);
    m.position.set((x1 + x2) / 2, 0.03, (z1 + z2) / 2);
    m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
    m.receiveShadow = true; scene.add(m);
  };
  segP(44, -138, 56, -168);
  segP(56, -168, 42, -205);
  segP(42, -205, 48, -232);
  segP(48, -232, 45, -256);
  const passLand = new THREE.Mesh(new THREE.BoxGeometry(26, 0.05, 92), M.grass);
  passLand.position.set(45, 0.01, -218); passLand.receiveShadow = true; scene.add(passLand);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(9, 20), passMat);
  pad.rotation.x = -Math.PI / 2; pad.position.set(45, 0.04, -252); pad.receiveShadow = true; scene.add(pad);
  makeSign(33, -205, 0, '#7a5a34', 'PASS');
  makeSign(37, -143, 0, '#7a5a34', 'PASS');
  // orange-topped guideposts lining the pass road so you can follow it through
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.8 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xe0671e, emissive: 0x883300, emissiveIntensity: 0.5, roughness: 0.6 });
  for (const [gx, gz] of [[44, -138], [56, -168], [42, -205], [48, -232], [45, -252]]) {
    for (const sx of [-4.8, 4.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 7), postMat);
      post.position.set(gx + sx, 0.65, gz); post.castShadow = true; scene.add(post);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), tipMat);
      tip.position.set(gx + sx, 1.38, gz); scene.add(tip);
      circleColliders.push({ x: gx + sx, z: gz, r: 0.3, name: 'a pass guidepost' });
    }
  }
}

/* ---------- JAIL at (150,-185): smash the barred window (F x4) to escape ---------- */
let jailWindow = null; // (legacy name: the home jail's window)
const jails = []; // every jail in the world: home city, Water City, other country
function jailAt(p) { return jails.find(j => p.x > j.rect.minX && p.x < j.rect.maxX && p.z > j.rect.minZ && p.z < j.rect.maxZ) || null; }
function posInJail(p) { return !!jailAt(p); }
function pushOutOfJail(pos, m = 1.6) { // police cars/officers are never allowed inside any jail's walls
  const j = jailAt(pos); if (!j) return;
  const R = j.rect;
  const dW = pos.x - R.minX, dE = R.maxX - pos.x, dN = pos.z - R.minZ, dS = R.maxZ - pos.z;
  const mn = Math.min(dW, dE, dN, dS);
  if (mn === dW) pos.x = R.minX - m; else if (mn === dE) pos.x = R.maxX + m;
  else if (mn === dN) pos.z = R.minZ - m; else pos.z = R.maxZ + m;
}
function makeJail(cx, cz) {
  const rect = { minX: cx - 11, maxX: cx + 11, minZ: cz - 7, maxZ: cz + 7 };
  const J = { rect, cx, cz, winPos: new THREE.Vector3(cx - 4, 1.5, cz + 7), spawn: { x: cx, z: cz + 3 }, light: null, window: null };
  jails.push(J);
  {
  const brickMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xa88a7a, roughness: 0.95 });
  const barMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.45, metalness: 0.6 });
  const jail = new THREE.Group();
  const seg = (cx, cz, w, h, d, y0 = 0) => { const m = box(w, h, d, brickMat, cx, y0 + h / 2, cz); jail.add(m); return m; };
  seg(-7.8, 7, 6.4, 4.2, 0.3);
  seg(3.8, 7, 14.4, 4.2, 0.3);
  seg(-4, 7, 1.2, 0.9, 0.3, 0);
  seg(-4, 7, 1.2, 2.0, 0.3, 2.2);
  seg(0, -7, 22, 4.2, 0.3);
  seg(-11, 0, 0.3, 4.2, 14);
  seg(11, 0, 0.3, 4.2, 14);
  jail.add(box(21.4, 0.1, 13.4, M.concrete, 0, 0.05, 0, false));
  jail.add(box(21.4, 0.18, 13.4, new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 1 }), 0, 4.05, 0, false));
  const jroof = pitchedRoof(22.6, 14.6, 2.4, new THREE.MeshStandardMaterial({ color: 0x5d4a52, roughness: 0.95 }));
  jroof.position.y = 4.2; jail.add(jroof);
  jail.add(box(1.6, 2.6, 0.15, M.darkMetal, 2, 1.3, 7.1, false));
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 6), barMat);
    bar.position.set(1.45 + i * 0.37, 1.3, 7.22); jail.add(bar);
  }
  const jailSignTex = canvasTexture(256, (cg, s) => {
    cg.fillStyle = '#2e3238'; cg.fillRect(0, 0, s, s);
    cg.fillStyle = '#fff'; cg.font = 'bold 84px sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.fillText('JAIL', s / 2, s / 2 + 4);
  });
  const jsign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.7), new THREE.MeshStandardMaterial({ map: jailSignTex, side: THREE.DoubleSide }));
  jsign.position.set(0, 3.5, 7.2); jail.add(jsign);
  const bars = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const vb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), barMat);
    vb.position.set(-4.45 + i * 0.225, 1.55, 7); bars.add(vb);
  }
  bars.add(box(1.2, 0.08, 0.08, barMat, -4, 1.15, 7, false));
  bars.add(box(1.2, 0.08, 0.08, barMat, -4, 1.95, 7, false));
  jail.add(bars);
  jail.add(box(2.2, 0.5, 1.1, M.darkMetal, -8.5, 0.45, 3, false));
  jail.add(box(2.05, 0.2, 0.95, new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 1 }), -8.5, 0.8, 3, false));
  jail.add(box(0.9, 0.14, 0.5, M.whitePaint, -9.2, 0.95, 3, false));
  jail.add(box(1.8, 0.08, 1.0, M.darkMetal, 0, 0.75, 1, false));
  jail.add(box(0.18, 0.7, 0.18, M.darkMetal, 0, 0.37, 1, false));
  const toilet = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 10), M.whitePaint);
  toilet.position.set(9.5, 0.28, 5.5); jail.add(toilet);
  jail.add(box(0.7, 0.9, 0.35, M.whitePaint, 9.5, 1.0, 5.85, false));
  jail.add(box(0.9, 0.85, 0.6, M.whitePaint, 8.2, 0.43, -5.5, false));
  jail.position.set(cx, 0, cz); scene.add(jail);
  J.light = new THREE.PointLight(0xffd9a0, 0, 18, 1.5);
  J.light.position.set(cx, 3.4, cz); scene.add(J.light);
  houseBounds.push({ ...rect, jail: true });
  houseColliders.push({ minX: rect.minX, maxX: cx - 4.6, minZ: rect.maxZ - 0.33, maxZ: rect.maxZ + 0.33, name: 'the jail' });
  houseColliders.push({ minX: cx - 3.4, maxX: rect.maxX, minZ: rect.maxZ - 0.33, maxZ: rect.maxZ + 0.33, name: 'the jail' });
  houseColliders.push({ minX: rect.minX - 0.33, maxX: rect.minX + 0.33, minZ: rect.minZ, maxZ: rect.maxZ, name: 'the jail' });
  houseColliders.push({ minX: rect.maxX - 0.33, maxX: rect.maxX + 0.33, minZ: rect.minZ, maxZ: rect.maxZ, name: 'the jail' });
  houseColliders.push({ minX: rect.minX, maxX: rect.maxX, minZ: rect.minZ - 0.33, maxZ: rect.minZ + 0.33, name: 'the jail' });
  const winCol = { x: cx - 4, z: cz + 7, r: 0.8, name: 'jail bars' };
  circleColliders.push(winCol);
  J.window = { pos: J.winPos, hp: 4, broken: false, escaped: false, bars, col: winCol, jail: J };
  if (!jailWindow) jailWindow = J.window; // legacy reference = first (home) jail
  return J;
  }
}
makeJail(150, -185); // 🏠 home-city jail
makeJail(COUNTRY2_OX - 84, -84); // 🏜️ other-country jail (same city, own lockup)
makeJail(WATER_CX - 84, WATER_CZ - 84); // 🌊 Water City jail on the platform

/* ---------- people ---------- */
function makePerson(shirtColor, pantsColor) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: pick([0xe8b98d, 0xc98d5f, 0x8a5a38, 0xf0c8a8]), roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.95 });
  const pants = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.95 });
  const torso = box(0.52, 0.72, 0.3, shirt, 0, 1.12, 0); g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skin);
  head.position.y = 1.68; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, 1.5),
    new THREE.MeshStandardMaterial({ color: pick([0x2b1d12, 0x5a3a20, 0x8a8a8a, 0x1a1a1a]), roughness: 1 }));
  hair.position.y = 1.72; g.add(hair);
  const mkLimb = (mat) => {
    const pivot = new THREE.Group();
    const limb = box(0.16, 0.72, 0.18, mat, 0, -0.36, 0);
    pivot.add(limb); pivot.position.y = 0.78; // relative to group; set properly below
    return pivot;
  };
  const armL = mkLimb(shirt), armR = mkLimb(shirt);
  armL.position.set(-0.36, 1.42, 0); armR.position.set(0.36, 1.42, 0);
  const legL = mkLimb(pants), legR = mkLimb(pants);
  legL.position.set(-0.15, 0.8, 0); legR.position.set(0.15, 0.8, 0);
  legL.children[0].position.y = -0.4; legR.children[0].position.y = -0.4;
  armL.children[0].position.y = -0.34; armR.children[0].position.y = -0.34;
  g.add(armL, armR, legL, legR);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: g, armL, armR, legL, legR };
}
const shirtColors = [0xc0392b, 0x2e6da4, 0x3a7d44, 0xe8b820, 0xe8e6df, 0x7a3a5c, 0x404048, 0xd97b29];
const playerPerson = makePerson(0xc0392b, 0x2a3242);
playerPerson.group.position.set(homeLot.door.x, 0, homeLot.door.z + 1.5);
playerPerson.group.visible = false; // you're in the car at spawn
scene.add(playerPerson.group);

for (let i = 0; i < 9; i++) {
  const p = makePerson(pick(shirtColors), pick([0x2a2a2e, 0x4a3a2a, 0x2a3a5c, 0x6b6b72]));
  const road = pick(ROADS), alongX = Math.random() < 0.5;
  const offset = pick([-1, 1]) * (ROAD_W / 2 + 1.7);
  const dir = pick([-1, 1]);
  const pos = rand(-95, 95);
  p.group.position.set(alongX ? pos : road + offset, 0, alongX ? road + offset : pos);
  scene.add(p.group);
  pedestrians.push({ ...p, alongX, road, offset, dir, speed: rand(1.1, 1.9), walkPhase: rand(0, 6), knocked: 0, heading: 0 });
}

/* ---------- particles (smoke / dust / sparks) ---------- */
const puffTex = canvasTexture(64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
});
const particles = [];
for (let i = 0; i < 140; i++) {
  const mat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.visible = false; scene.add(sp);
  particles.push({ sp, life: 0, maxLife: 1, vel: new THREE.Vector3(), grow: 2, maxSize: 2 });
}
function puff(pos, color, size, life, vel) {
  const p = particles.find(q => q.life <= 0);
  if (!p) return;
  p.life = p.maxLife = life;
  p.sp.visible = true;
  p.sp.position.copy(pos);
  p.sp.material.color.set(color);
  p.sp.scale.set(size, size, 1);
  p.maxSize = size * 2.4; p.grow = (p.maxSize - size) / life;
  p.vel.copy(vel);
}
let sparkPoints = null, sparkData = [];
{
  const N = 60;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  sparkPoints = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffc24d, size: 0.16, transparent: true, opacity: 0.95 }));
  sparkPoints.visible = false; sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);
  sparkData = Array.from({ length: N }, () => ({ vel: new THREE.Vector3(), life: 0 }));
}
function sparks(pos, n = 26) {
  const attr = sparkPoints.geometry.getAttribute('position');
  sparkPoints.visible = true;
  sparkData.forEach((s, i) => {
    s.life = rand(0.25, 0.6);
    attr.setXYZ(i, pos.x, pos.y, pos.z);
    s.vel.set(rand(-4, 4), rand(1, 5), rand(-4, 4));
    if (i >= n) s.life = 0;
  });
  attr.needsUpdate = true;
}

/* ---------- audio (synthesised, no files) ---------- */
let audioCtx = null, engineOsc = null, engineGain = null, engineFilter = null, muted = false;
function initAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audioCtx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    const osc2 = audioCtx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 28;
    engineFilter = audioCtx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter); osc2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(audioCtx.destination);
    engineOsc.start(); osc2.start();
    engineOsc._sub = osc2;
  } catch (e) { /* audio optional */ }
}
function noiseBurst(duration, volume, freq) {
  if (!audioCtx || muted) return;
  const len = Math.floor(audioCtx.sampleRate * duration);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = volume;
  src.connect(f); f.connect(g); g.connect(audioCtx.destination); src.start();
}
function thump(vol) {
  if (!audioCtx || muted) return;
  const o = audioCtx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(85, audioCtx.currentTime);
  o.frequency.exponentialRampToValueAtTime(34, audioCtx.currentTime + 0.22);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
  o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.32);
}
function crashSound(severity) {
  noiseBurst(0.28, clamp(severity, 0.05, 0.7), 900);
  thump(clamp(severity * 0.9, 0.05, 0.8));
  if (severity > 0.35) setTimeout(() => noiseBurst(0.2, 0.25, 500), 60); // creaking metal
}
function hornSound() {
  if (!audioCtx || muted) return;
  for (const f of [370, 466]) {
    const o = audioCtx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const g = audioCtx.createGain(); g.gain.value = 0.07;
    o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.45);
  }
}
function doorSound() { noiseBurst(0.12, 0.3, 1200); thump(0.18); }
/* ---------- 🔒 seatbelt (Y) · 💡 lights (L) · ⬅➡ indicators (Z/X) ---------- */
function toggleSeatbelt() {
  if (!driving) { showMsg('🔒 Get in the car first (E), then press Y to buckle up'); return; }
  seatbeltOn = !seatbeltOn;
  window.__schoolEvent = 'belt';
  doorSound();
  showMsg(seatbeltOn ? '🔒 Seatbelt ON — safe to drive!' : '⚠️ Seatbelt OFF — the car will only crawl! Press Y to buckle up', 1800);
}
function toggleLights() {
  if (!driving) { showMsg('💡 Get in the car first (E), then press L for lights'); return; }
  lightsOn = !lightsOn;
  window.__schoolEvent = 'lights';
  doorSound();
  showMsg(lightsOn ? '💡 Headlights ON' : '💡 Headlights OFF', 1300);
}
function toggleSignal(side) {
  if (!driving) { showMsg('⬅➡ Get in the car first (E), then use Z / X for indicators'); return; }
  if (side === 'L') { leftSignal = !leftSignal; rightSignal = false; } else { rightSignal = !rightSignal; leftSignal = false; }
  sigAccum = 0; sigLastHeading = currentCar.heading;
  window.__schoolEvent = side === 'L' ? 'sigL' : 'sigR';
  doorSound();
  showMsg(leftSignal ? '⬅ Left signal ON' : rightSignal ? '➡ Right signal ON' : '⬅➡ Signals OFF', 1300);
}
let lightRig = null, sigRig = null, underglow = null;
function updateLightsSignals() {
  if (!lightRig) {
    lightRig = new THREE.SpotLight(0xfff2cc, 0, 75, 0.55, 0.5, 1.2);
    scene.add(lightRig); scene.add(lightRig.target);
    underglow = new THREE.PointLight(0x00e5ff, 0, 10, 1.6); // ✨ neon underglow for the fancy shop cars
    scene.add(underglow);
    sigRig = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), m); s.visible = false; sigRig.add(s); }
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 }); // 🔴 brake lights: glow when you brake or reverse
    for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), brakeMat); s.visible = false; sigRig.add(s); }
    scene.add(sigRig);
  }
  if (!driving) { lightRig.intensity = 0; if (underglow) underglow.intensity = 0; sigRig.children.forEach(s => s.visible = false); return; }
  const car = currentCar, p = car.group.position, h = car.heading;
  const fx = Math.sin(h), fz = Math.cos(h), rx = fz, rz = -fx;
  const halfLen = (car.spec.len || 4.5) / 2, halfWid = (car.spec.wid || 1.9) / 2;
  lightRig.intensity = lightsOn ? 90 : 0;
  if (underglow) {
    const glowCar = car.type === 'supercar' || car.type === 'rocket';
    underglow.intensity = glowCar ? 16 : 0;
    if (glowCar) {
      underglow.color.set(car.type === 'supercar' ? 0x00e5ff : 0xff7a1a);
      underglow.position.set(p.x, p.y + 0.35, p.z);
    }
  }
  if (lightsOn) {
    lightRig.position.set(p.x + fx * halfLen, p.y + 1.1, p.z + fz * halfLen);
    lightRig.target.position.set(p.x + fx * 32, p.y, p.z + fz * 32);
  }
  const blink = (elapsed % 0.9) < 0.5;
  const corners = [
    [p.x + fx * halfLen - rx * halfWid, p.z + fz * halfLen - rz * halfWid], // front left
    [p.x + fx * halfLen + rx * halfWid, p.z + fz * halfLen + rz * halfWid], // front right
    [p.x - fx * halfLen - rx * halfWid, p.z - fz * halfLen - rz * halfWid], // rear left
    [p.x - fx * halfLen + rx * halfWid, p.z - fz * halfLen + rz * halfWid], // rear right
  ];
  sigRig.children.forEach((s, i) => {
    if (i < 4) { s.position.set(corners[i][0], p.y + 0.95, corners[i][1]); s.visible = blink && (i % 2 === 0 ? rightSignal : leftSignal); } // corners[0,2] are the car's right side (code's "right" vector points driver's-left) — blink the CORRECT side
    else { // brake lights at the rear corners
      const c = corners[i - 2]; // i=4 -> rear-left (corners[2]), i=5 -> rear-right (corners[3])
      s.position.set(c[0], p.y + 0.95, c[1]);
      const fwdSp = car.isPlane ? 0 : (car.vel.x * fx + car.vel.z * fz);
      s.visible = !car.isPlane && !!((keys['KeyS'] || keys['ArrowDown']) || fwdSp < -0.5);
    }
  });
  if (leftSignal || rightSignal) { // indicators auto-cancel after you've turned
    const dh = Math.abs(Math.atan2(Math.sin(h - sigLastHeading), Math.cos(h - sigLastHeading)));
    sigAccum += dh;
    if (sigAccum > 1.2) { leftSignal = rightSignal = false; sigAccum = 0; } // auto-cancel after the turn (~70°), like a real car
  }
  sigLastHeading = h;
}
/* ---------- H: honk at cars & pedestrians ---------- */
function doHonk() {
  window.__schoolEvent = 'horn';
  hornSound();
  const cp = currentCar.group.position;
  for (const ped of pedestrians) {
    if (ped.dead || ped.state === 'exiting') continue;
    const dx = ped.group.position.x - cp.x, dz = ped.group.position.z - cp.z;
    const d = Math.hypot(dx, dz);
    if (d < 12) {
      ped.startleT = 1.1;
      ped.startleDir = { x: dx / (d || 1), z: dz / (d || 1) };
    }
  }
  for (const v of trafficCars) {
    const dx = v.group.position.x - cp.x, dz = v.group.position.z - cp.z;
    const d = Math.hypot(dx, dz);
    if (d >= 16) continue;
    if (v.type === 'police') { triggerPoliceChase(); showMsg('🚔 You honked at the police — they\'re coming after you!', 2200); }
    else if (!v.exploded && !v.chasing) {
      v.honkStopT = 1.4;
      v.bump.add(new THREE.Vector3(dx / (d || 1) * 1.2, 0, dz / (d || 1) * 1.2));
    }
  }
}

/* ---------- game state ---------- */
const keys = {};
let driving = true;
let currentCar = playerCar;
let camMode = 0; // 0 chase, 1 far, 2 hood
let camYaw = 0, camPitch = 0.32, camYawOff = 0;
let walkPhase = 0, personVelY = 0, grounded = true;
let shake = 0, msgTimer = 0, started = false;
let nearCar = null;
let punchT = 0;
let carriedPickable = null, nearPickable = null;
let gameOverTimer = 0, gameOverReason = '';
let arrestT = 0; // police tackle progress when an officer is on you
let bombStock = 5; // you carry 5 bombs; each one takes 5 seconds to reload
const bombs = [], scorches = [];
let nearDoor = null;
let insideHouse = null;
let camFrontYaw = 0;
let aDownAt = 0;
let wheelSpin = 0;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

function showMsg(text, ms = 1800) {
  const el = $('msg');
  el.textContent = text; el.classList.add('show');
  msgTimer = ms / 1000;
}
function carLabel(car) { return CAR_TYPES[car.type].label; }

/* ---------- collisions ---------- */
function resolveCircle(pos, radius, name) {
  // returns impact speed (into the obstacle) or 0
  let impact = 0;
  for (const c of circleColliders) {
    if (c.disabled) continue; // picked-up props have no collider until they land
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d2 = dx * dx + dz * dz, min = radius + c.r;
    if (d2 < min * min && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = c.x + dx / d * min; pos.z = c.z + dz / d * min;
    }
  }
  return impact;
}
function collideHouses(pos, vel, radius, samplePoints) {
  // samplePoints: [{dx,dz}] in car space (or single point for a person)
  let hitNormal = null, hitName = '';
  for (const h of houseColliders) {
    if (h.disabled) continue; // blown-up houses have no walls left
    for (const sp of samplePoints) {
      const wx = pos.x + sp.dx, wz = pos.z + sp.dz;
      if (wx > h.minX - radius * 0.4 && wx < h.maxX + radius * 0.4 && wz > h.minZ - radius * 0.4 && wz < h.maxZ + radius * 0.4) {
        const pens = [
          { amt: (h.maxX + radius * 0.4) - wx, nx: 1, nz: 0 },
          { amt: wx - (h.minX - radius * 0.4), nx: -1, nz: 0 },
          { amt: (h.maxZ + radius * 0.4) - wz, nx: 0, nz: 1 },
          { amt: wz - (h.minZ - radius * 0.4), nx: 0, nz: -1 },
        ].sort((a, b) => a.amt - b.amt);
        const p = pens[0];
        pos.x += p.nx * p.amt; pos.z += p.nz * p.amt;
        hitNormal = { nx: p.nx, nz: p.nz }; hitName = h.name;
      }
    }
  }
  if (!hitNormal) return 0;
  const vn = vel.x * hitNormal.nx + vel.z * hitNormal.nz;
  return { impact: -vn, name: hitName, nx: hitNormal.nx, nz: hitNormal.nz };
}
function carSamplePoints(car) {
  const hx = Math.sin(car.heading), hz = Math.cos(car.heading);
  const rx = hz, rz = -hx; // right vector (approx)
  const L = car.spec.len / 2 - 0.25, W = car.spec.wid / 2 - 0.1;
  const pts = [];
  for (const a of [-L, 0, L]) for (const b of [-W, 0, W]) {
    pts.push({ dx: hx * a + rx * b, dz: hz * a + rz * b });
  }
  return pts;
}

/* ---------- driving ---------- */
function updateDriving(dt) {
  const car = currentCar;
  if (car.exploded) { car.vel.set(0, 0, 0); return 0; } // a wreck can't move
  const spec = car.spec;
  const fwd = _v1.set(Math.sin(car.heading), 0, Math.cos(car.heading));
  const right = _v2.set(Math.cos(car.heading), 0, -Math.sin(car.heading));
  const fwdSpeed = car.vel.dot(fwd);
  const latSpeed = car.vel.dot(right);

  const gasRaw = keys['KeyW'] || keys['ArrowUp'];
  const gas = gasRaw && (car.fuel ?? 100) > 0 && car.engineOn !== false && waterDepth(car.group.position.x, car.group.position.z) < 1.4; // empty tank, engine off, or drowned engine = no throttle
  const brakeKey = keys['KeyS'] || keys['ArrowDown'];
  const handbrake = keys['Space'];
  const steerIn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
  // fuel burns while driving (faster the harder you push it)
  if (!schoolMode) car.fuel = clamp((car.fuel ?? 100) - dt * (car.engineOn === false ? 0 : (0.3 + Math.abs(fwdSpeed) * 0.035 + (gasRaw ? 0.35 : 0))), 0, 100); // 🎓 school cars never run dry
  if (car.fuel <= 20 && !car._lowWarned) { car._lowWarned = true; showMsg('⛽ Low fuel! Find a gas station!', 2200); }
  if (car.fuel > 30) car._lowWarned = false;
  if (car.fuel <= 0 && !car._fuelOutMsg) { car._fuelOutMsg = true; showMsg('⛽ Out of fuel! Coast to a stop — walk to a gas station... or reset (↺ gives you emergency fuel)', 3200); }

  let damageFactor = 1 - clamp(car.damage / 130, 0, 0.55);
  const offroad = !onRoad(car.group.position.x, car.group.position.z) && !onSidewalk(car.group.position.x, car.group.position.z);
  const maxSpeed = spec.maxSpeed * (offroad ? (spec.offroadSpeed ?? 0.45) : 1) * damageFactor;

  const aeroTaper = fwdSpeed > 0 ? 1 - 0.55 * clamp(fwdSpeed / spec.maxSpeed, 0, 1) : 1; // 🌬 air drag: acceleration naturally tapers off near top speed, like a real car
  if (gas && fwdSpeed < maxSpeed) car.vel.addScaledVector(fwd, spec.accel * damageFactor * aeroTaper * dt * (fwdSpeed < 0 ? 2.2 : 1));
  if (brakeKey) {
    if (fwdSpeed > 0.6) car.vel.addScaledVector(fwd, -20 * dt);
    else if (fwdSpeed > -11 && (car.fuel ?? 100) > 0 && car.engineOn !== false) car.vel.addScaledVector(fwd, -spec.accel * 0.75 * dt); // no fuel / engine off = no reverse either (braking above still works)
  }
  // rolling drag + offroad drag
  const drag = offroad ? (spec.offroadDrag ?? 1.6) : 0.35;
  car.vel.multiplyScalar(Math.max(0, 1 - drag * dt * 0.55));
  if (!gas && !brakeKey && Math.abs(fwdSpeed) < 0.4) car.vel.multiplyScalar(Math.max(0, 1 - 3 * dt));
  // grip: kill lateral slide unless handbraking
  const downforce = spec.downforce ? clamp(Math.abs(fwdSpeed) * spec.downforce, 0, 6) : 0; // 🏎 fast cars press harder into the road at speed
  const grip = (handbrake ? 1.1 : spec.grip + downforce) * weatherGrip; // rain/snow = slippery
  const latAfter = latSpeed * Math.exp(-grip * dt);
  car.vel.addScaledVector(right, latAfter - latSpeed);
  // steering: less at speed, more with handbrake
  const steerMax = 0.62 / (1 + Math.abs(fwdSpeed) * 0.045) * (handbrake ? 1.5 : 1);
  const steer = steerIn * steerMax;
  car.steerVis = lerp(car.steerVis || 0, steer, 1 - Math.exp(-10 * dt));
  if (Math.abs(fwdSpeed) > 0.15) {
    car.heading += (steer * fwdSpeed / (spec.len * 0.62)) * dt * 0.55;
  }
  car.group.rotation.y = car.heading;
  // body lean ("heel") in corners + pitch under acceleration/braking, wheels already steer below
  const speedRatio = clamp(Math.abs(fwdSpeed) / spec.maxSpeed, 0, 1);
  const targetRoll = car.steerVis * speedRatio * 0.5;
  const targetPitch = (gas ? -0.018 : 0) + (brakeKey && fwdSpeed > 1 ? 0.022 : 0);
  car.group.rotation.z = lerp(car.group.rotation.z || 0, targetRoll, 1 - Math.exp(-6 * dt));
  car.group.rotation.x = lerp(car.group.rotation.x || 0, targetPitch, 1 - Math.exp(-6 * dt));

  // integrate
  car.group.position.addScaledVector(car.vel, dt);
  clampToCountry(car.group.position);
  // firm on sand, drives through shallows — but once the water is OVER the car, it sinks
  {
    const wdNow = waterDepth(car.group.position.x, car.group.position.z);
    const targetY = wdNow >= 1.9 ? -1.8 : 0;
    car.group.position.y = lerp(car.group.position.y || 0, targetY, 1 - Math.exp(-3 * dt));
    if (wdNow > 0.05) car.vel.multiplyScalar(Math.max(0, 1 - 1.8 * dt));
    // 🔒 no seatbelt, no speed: the car only crawls until you buckle up (Y)
    if (!car.isPlane && !seatbeltOn && fwdSpeed > 5) {
      car.vel.addScaledVector(fwd, -(fwdSpeed - 5) * 0.9);
      if (!car._beltWarnT || elapsed - car._beltWarnT > 4) { car._beltWarnT = elapsed; showMsg('⚠️ Put your seatbelt on first! Press Y', 1800); }
    }
  }

  // wheels
  wheelSpin += fwdSpeed * dt / 0.34;
  for (const w of car.wheels) {
    w.pivot.rotation.y = w.steered ? car.steerVis : 0;
    w.tyre.rotation.x = wheelSpin; w.hub.rotation.x = wheelSpin;
  }

  // collisions
  const pos = car.group.position;
  const hit = collideHouses(pos, car.vel, 0.5, carSamplePoints(car));
  if (hit && hit.impact > 0.5) registerCrash(car, hit, fwdSpeed);
  if (hit) {
    const vn = car.vel.x * hit.nx + car.vel.z * hit.nz;
    if (vn < 0) { car.vel.x -= hit.nx * vn * 1.35; car.vel.z -= hit.nz * vn * 1.35; car.vel.multiplyScalar(0.55); }
  }
  // circle obstacles (trees, lamps, fences...)
  const preX = pos.x, preZ = pos.z;
  const preVx = car.vel.x, preVz = car.vel.z;
  resolveCircle(pos, 1.35, 'obstacle');
  const pushed = Math.hypot(pos.x - preX, pos.z - preZ);
  if (pushed > 0.02) {
    const impact = Math.abs(fwdSpeed) * clamp(pushed * 6, 0, 1);
    if (Math.abs(fwdSpeed) > 2.5) registerCrash(car, { impact, name: 'something', nx: (preX - pos.x), nz: (preZ - pos.z) }, fwdSpeed, pos);
    car.vel.multiplyScalar(0.45);
    car.vel.x += (preVx - car.vel.x) * 0; // keep simple
  }

  // car-vs-car
  const allCars = parkedCars.concat(trafficCars.filter(c => c !== car));
  for (const other of allCars) {
    if (other === car) continue;
    const dx = pos.x - other.group.position.x, dz = pos.z - other.group.position.z;
    const d = Math.hypot(dx, dz);
    const minD = (car.spec.len + other.spec.len) * 0.36;
    if (d < minD && d > 0.001) {
      const nx = dx / d, nz = dz / d;
      const overlap = minD - d;
      pos.x += nx * overlap * 0.7; pos.z += nz * overlap * 0.7;
      const relSpeed = Math.abs(car.vel.dot(fwd));
      if (other.loop) other.bump.add(new THREE.Vector3(nx * -overlap * 2, 0, nz * -overlap * 2));
      if (relSpeed > 2) {
        registerCrash(car, { impact: relSpeed * 0.8, name: 'another car', nx, nz }, fwdSpeed, pos);
        crashSound(clamp(relSpeed / 22, 0.1, 0.7));
        other.damage = clamp(other.damage + relSpeed * 0.5, 0, 100);
        car.vel.multiplyScalar(0.35);
        car.vel.x += nx * relSpeed * 0.25; car.vel.z += nz * relSpeed * 0.25;
      }
      if (other.type === 'police') triggerPoliceChase();
    }
  }

  // pedestrians: gentle knock-over (they get up, no gore)
  for (const ped of pedestrians) {
    const dx = pos.x - ped.group.position.x, dz = pos.z - ped.group.position.z;
    if (dx * dx + dz * dz < 3.4 && ped.knocked <= 0) {
      ped.knocked = 2.5;
      car.vel.multiplyScalar(0.75);
      showMsg('⚠ You bumped a pedestrian! Brake sooner.');
      noiseBurst(0.15, 0.15, 700);
    }
  }
  // officers on foot: running one over KILLS him (any way you hit an officer, he dies)
  for (const off of officers) {
    if (off.dead || off.state === 'inCar') continue;
    const dx = pos.x - off.group.position.x, dz = pos.z - off.group.position.z;
    if (dx * dx + dz * dz < 3.4) {
      killOfficer(off);
      car.vel.multiplyScalar(0.75);
      thump(0.4); noiseBurst(0.15, 0.2, 800); shake = Math.max(shake, 0.3);
      showMsg('💀 You ran over a police officer — he dies! His cruiser is yours to steal (E)!', 2200);
    }
  }

  // smoke / dust effects
  const speedAbs = car.vel.length();
  if (car.damage > 45 && Math.random() < dt * (car.damage > 80 ? 16 : 7)) {
    const hoodPos = pos.clone().addScaledVector(fwd, spec.len * 0.32); hoodPos.y = 1.05;
    puff(hoodPos, car.damage > 80 ? 0x2a2a2a : 0x9a9a9a, 0.55, rand(0.8, 1.4),
      new THREE.Vector3(rand(-0.3, 0.3), rand(1, 1.8), rand(-0.3, 0.3)));
  }
  if (car.damage > 88 && Math.random() < dt * 10) {
    const hoodPos = pos.clone().addScaledVector(fwd, spec.len * 0.3); hoodPos.y = 1.1;
    puff(hoodPos, 0xe0671e, 0.45, 0.5, new THREE.Vector3(0, rand(1.4, 2.2), 0));
  }
  if (offroad && speedAbs > 3 && Math.random() < dt * 22) {
    const rear = pos.clone().addScaledVector(fwd, -spec.len * 0.35);
    rear.y = 0.4; rear.x += rand(-0.7, 0.7); rear.z += rand(-0.7, 0.7);
    puff(rear, 0xa8895e, 0.7, rand(0.6, 1.1), new THREE.Vector3(rand(-0.5, 0.5), rand(0.5, 1.2), rand(-0.5, 0.5)));
  }
  if (handbrake && speedAbs > 6 && Math.random() < dt * 24) {
    const rear = pos.clone().addScaledVector(fwd, -spec.len * 0.35);
    rear.y = 0.35;
    puff(rear, 0xcccccc, 0.6, rand(0.5, 0.9), new THREE.Vector3(rand(-0.4, 0.4), rand(0.4, 1), rand(-0.4, 0.4)));
  }
  if (offroad && speedAbs > 4) shake = Math.max(shake, 0.12);
  // 🔥 exhaust flames when the fast cars are really pushing it
  if ((car.type === 'supercar' || car.type === 'rocket') && gas && fwdSpeed > 18 && Math.random() < dt * 30) {
    const rear = pos.clone().addScaledVector(fwd, -spec.len * 0.52);
    rear.y = pos.y + 0.5;
    puff(rear, 0xff8c2a, 0.4, 0.22, fwd.clone().multiplyScalar(-6).add(new THREE.Vector3(0, 0.6, 0)));
  }
  if ((car.type === 'supercar' || car.type === 'rocket') && speedAbs > 40) shake = Math.max(shake, clamp((speedAbs - 40) / spec.maxSpeed, 0, 1) * 0.09); // speed shimmer

  // engine audio
  if (engineOsc && car.engineOn === false) engineGain.gain.value = 0;
  else if (engineOsc && !muted) {
    const rpm = 50 + Math.abs(fwdSpeed) * 7 + (gas ? 25 : 0);
    engineOsc.frequency.value = rpm;
    engineOsc._sub.frequency.value = rpm / 2;
    engineGain.gain.value = 0.05 + (gas ? 0.045 : 0.015);
    engineFilter.frequency.value = 320 + Math.abs(fwdSpeed) * 14;
  }
  return fwdSpeed;
}

function registerCrash(car, hit, fwdSpeed, atPos) {
  const now = performance.now() / 1000;
  if (now - (car._lastCrash || -9) < 0.4) return;
  car._lastCrash = now;
  const severity = clamp((hit.impact || 0) / 16, 0.04, 1);
  const dmg = (hit.impact || 0) * 1.15;
  car.damage = clamp(car.damage + dmg, 0, 100);
  shake = Math.max(shake, severity * 0.9);
  const p = atPos ? atPos.clone() : car.group.position.clone();
  p.y = 0.9;
  sparks(p, Math.floor(8 + severity * 26));
  puff(p, 0x8a8a8a, 0.8, 0.7, new THREE.Vector3(rand(-0.6, 0.6), 1.2, rand(-0.6, 0.6)));
  crashSound(severity * 0.75);
  const names = { 'a house': '💥 You hit a house!', 'another car': '💥 Crash with another car!', 'a tree': '💥 Straight into a tree!', 'a fence': '💥 You smashed through a fence!', 'a street lamp': '💥 You hit a street lamp!' };
  showMsg(names[hit.name] || '💥 Crash!', 1500);
  // visual dent: squash the front slightly with damage
  const squash = 1 - clamp(car.damage / 100, 0, 0.35) * 0.35;
  car.group.scale.set(1 + (1 - squash) * 0.3, 1, squash + (1 - squash) * 0.35);
}

/* ---------- on foot ---------- */
function towerAtPos(x, z) {
  for (const t of apartmentTowers) if (Math.abs(x - t.x) < 5.5 && Math.abs(z - t.z) < 5.5) return t;
  return null;
}
function inTowerShaft(t, x, z) { return Math.abs(x - (t.x - 4.1)) < 1.4 && Math.abs(z - t.z) < 2.4; }
function towerSurfaceY(x, z) { // floor height inside an apartment tower (stairs ramp / elevator / roof terrace)
  const t = towerAtPos(x, z);
  if (!t) return null;
  if (inTowerShaft(t, x, z)) return t.elevY;
  if (x > t.x + 3.1) return clamp((t.z + 4.6 - z) / 9.2, 0, 1) * t.roofY; // staircase up the east wall
  if (playerPerson.group.position.y > t.h - 1.5) return t.roofY; // already upstairs: the roof terrace
  return 0;
}
function updateFoot(dt) {
  const person = playerPerson;
  const gp = person.group.position;
  const moveX = ((keys['KeyD'] || keys['ArrowRight']) ? 1 : 0) - ((keys['KeyA'] || keys['ArrowLeft']) ? 1 : 0);
  const moveZ = ((keys['KeyS'] || keys['ArrowDown']) ? 1 : 0) - ((keys['KeyW'] || keys['ArrowUp']) ? 1 : 0);
  // camera-relative movement: camYaw is the direction the camera looks
  const fwdX = Math.sin(camYaw), fwdZ = Math.cos(camYaw);
  const rightX = -Math.cos(camYaw), rightZ = Math.sin(camYaw);
  let mx = rightX * moveX + fwdX * (-moveZ);
  let mz = rightZ * moveX + fwdZ * (-moveZ);
  const len = Math.hypot(mx, mz);
  const running = keys['ShiftLeft'] || keys['ShiftRight'];
  const speed = (running ? 8.2 : 4.3) * (1 - Math.min(waterDepth(gp.x, gp.z) * 0.16, 0.55)); // wading is slow
  if (len > 0.01) {
    mx /= len; mz /= len;
    gp.x += mx * speed * dt; gp.z += mz * speed * dt;
    person.group.rotation.y = Math.atan2(mx, mz);
    walkPhase += dt * (running ? 11 : 7.5);
  }
  // arrow keys move your guy too (↑↓←→ above); drag the mouse to look around

  // jump / gravity (floors inside apartment towers: stairs, elevator, roof terrace)
  if (keys['Space'] && grounded) { personVelY = 4.6; grounded = false; }
  personVelY -= 13 * dt;
  gp.y += personVelY * dt;
  for (const t of apartmentTowers) { // elevator rides toward its target while you stand in the shaft
    if (inTowerShaft(t, gp.x, gp.z)) {
      const target = t.elevToRoof ? t.roofY : 0;
      t.elevY = clamp(t.elevY + Math.sign(target - t.elevY) * 3.2 * dt, 0, t.roofY);
      if (Math.abs(target - t.elevY) < Math.abs(Math.sign(target - t.elevY) * 3.2 * dt)) t.elevY = target;
    }
    if (t.elevMesh) t.elevMesh.position.y = t.elevY - 0.12;
  }
  const surfY = towerSurfaceY(gp.x, gp.z);
  const floorY = surfY === null ? 0 : surfY;
  if (gp.y <= floorY) { gp.y = floorY; personVelY = 0; grounded = true; }
  { const wdF = waterDepth(gp.x, gp.z); if (wdF > 0.05 && grounded && surfY === null) gp.y = -wdF * 0.62; } // wade/sink in the sea

  clampToCountry(gp);
  const hit = collideHouses(gp, { x: 0, z: 0 }, 0.35, [{ dx: 0, dz: 0 }]);
  resolveCircle(gp, 0.42, 'obstacle');
  // a closed front door blocks you — press G (near the door) to open it
  for (const h of houseLots) {
    if (h.getDoorOpen() > 0.55) continue;
    const dx = gp.x - h.door.x, dz = gp.z - h.door.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.0 && d > 0.001) { gp.x = h.door.x + dx / d * 1.0; gp.z = h.door.z + dz / d * 1.0; }
  }

  // limb swing
  const sw = len > 0.01 ? Math.sin(walkPhase) * (running ? 0.95 : 0.65) : 0;
  person.legL.rotation.x = sw; person.legR.rotation.x = -sw;
  person.armL.rotation.x = -sw * 0.8; person.armR.rotation.x = sw * 0.8;
  if (!grounded) { person.legL.rotation.x = 0.5; person.legR.rotation.x = -0.35; person.armL.rotation.x = -2.4; person.armR.rotation.x = -2.4; }
  if (carriedPickable) { person.armL.rotation.x = -1.15; person.armR.rotation.x = -1.15; } // holding it out front with both hands
  if (punchT > 0) { // F punch: right arm swings out front
    punchT -= dt;
    const pp = clamp(1 - Math.max(punchT, 0) / 0.28, 0, 1);
    person.armR.rotation.x = -1.55 * Math.sin(pp * Math.PI);
  }
  person.group.position.y = gp.y;

  // find car to enter
  nearCar = null;
  let bestD = 4.2;
  for (const c of [playerCar, ...parkedCars]) {
    const d = Math.hypot(gp.x - c.group.position.x, gp.z - c.group.position.z);
    if (d < bestD) { bestD = d; nearCar = c; }
  }
  // a STOPPED police cruiser (e.g. its officer got out and is chasing you on foot, slowly) can be stolen!
  for (const c of trafficCars) {
    if (c.type !== 'police' || c.exploded || c._sunk) continue;
    const spd = c._arrestParked ? 0 : (c.chasing ? (c._chaseSpeed || 0) : (c.loop ? c.speed : 0));
    if (spd > 2) continue;
    const d = Math.hypot(gp.x - c.group.position.x, gp.z - c.group.position.z);
    if (d < bestD) { bestD = d; nearCar = c; }
  }
  // nearest front door + are we inside a house?
  nearDoor = null; insideHouse = null;
  for (const h of houseLots) {
    const dd = Math.hypot(gp.x - h.door.x, gp.z - h.door.z);
    if (dd < 3.4) nearDoor = h;
    const b = h.bounds;
    if (gp.x > b.minX && gp.x < b.maxX && gp.z > b.minZ && gp.z < b.maxZ) insideHouse = h;
  }
  for (const j of jails) if (j.light) j.light.intensity = posInJail(gp) ? 14 : 0;
  const curJail = jailAt(gp);
  if (curJail && curJail.window.broken && !curJail.window.escaped && gp.z > curJail.rect.maxZ + 2) {
    curJail.window.escaped = true;
    showMsg('🏃 You escaped from jail! The police are coming — keep moving!', 3200);
    wanted = 1;
    for (const c of policeCars) if (!c.exploded && !c._sunk && !(driving && currentCar === c)) c.chasing = true;
    spawnPoliceReinforcements(2); // escaping brings more of them
    limitPoliceChaseToFive(); // still only five cars actually after you
  }
  // nearest pick-up-able prop (garbage can / cone / hydrant) for J
  nearPickable = null;
  if (!carriedPickable) {
    let bestPd = 2.3;
    for (const pk of pickables) {
      if (pk.carried || pk.flying) continue;
      const d = Math.hypot(gp.x - pk.x, gp.z - pk.z);
      if (d < bestPd) { bestPd = d; nearPickable = pk; }
    }
  }
  // repair own/nearby car while on foot
  if (keys['KeyR'] && nearCar && nearCar.damage > 0) {
    nearCar.damage = Math.max(0, nearCar.damage - dt * 14);
    if (Math.random() < dt * 8) {
      const p = nearCar.group.position.clone(); p.y = 1; p.x += rand(-1, 1); p.z += rand(-1, 1);
      puff(p, 0xffd968, 0.3, 0.35, new THREE.Vector3(0, 1, 0));
    }
    if (nearCar.group.scale.z < 0.98) {
      const s = nearCar.group.scale;
      s.z = Math.min(1, s.z + dt * 0.05); s.x = Math.max(1, s.x - dt * 0.02);
    }
    if (nearCar.exploded && nearCar.damage < 85) {
      nearCar.exploded = false; nearCar.fuse = 0; nearCar._landedSmoke = false;
      nearCar.fuel = Math.max(nearCar.fuel || 0, 40);
      if (nearCar.paintMat && nearCar.colorHex !== undefined) nearCar.paintMat.color.set(nearCar.colorHex);
      nearCar.group.scale.set(1, 1, 1);
      showMsg('🔧 Repaired! Good as new... mostly.', 1800);
    }
  }
  if (engineOsc && engineGain) engineGain.gain.value = 0;
}

/* ---------- traffic & pedestrians ---------- */
function updatePoliceChase(car, dt, t) {
  if (driving && car === currentCar) return;
  const pos = car.group.position;
  const tp = driving ? currentCar.group.position : playerPerson.group.position;
  if (posInJail(tp)) { car._chaseSpeed = 0; flashPolice(car, t); return; } // you're locked up: cruisers wait OUTSIDE the jail
  const dx = tp.x - pos.x, dz = tp.z - pos.z;
  const dist = Math.hypot(dx, dz);
  let desired = Math.atan2(dx, dz);
  // steer around houses/trees in the way
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const probeX = pos.x + fx * 7, probeZ = pos.z + fz * 7;
  let blocked = houseBounds.some(b => probeX > b.minX - 1.4 && probeX < b.maxX + 1.4 && probeZ > b.minZ - 1.4 && probeZ < b.maxZ + 1.4);
  if (!blocked) blocked = circleColliders.some(c => { const ex = probeX - c.x, ez = probeZ - c.z, rr = c.r + 1.5; return ex * ex + ez * ez < rr * rr; });
  if (blocked && dist > 8) {
    let diff = ((desired - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    desired += diff > 0 ? -1.0 : 1.0;
  }
  car.heading = angleLerp(car.heading, desired, 1 - Math.exp(-3 * dt));
  const nfx = Math.sin(car.heading), nfz = Math.cos(car.heading);
  let sp = clamp(dist * 1.5, 0, 44); // SUPER fast when closing in from far away, easing off right at your bumper
  if (dist < 16) sp = Math.max(0, (dist - 4) * 2.2);
  if (car._slowT > 0) { car._slowT -= dt; sp *= 0.25; }
  // don't plough through innocent traffic
  for (const other of [...parkedCars, ...trafficCars]) {
    if (other === car) continue;
    const ox = other.group.position.x - pos.x, oz = other.group.position.z - pos.z;
    const ahead = ox * nfx + oz * nfz, lat = ox * nfz - oz * nfx;
    if (ahead > 0 && ahead < 5.5 && Math.abs(lat) < 2.1) { sp = Math.min(sp, other === currentCar && driving ? sp : 6); }
  }
  { const wdNow = waterDepth(pos.x, pos.z); if (wdNow > 0.05) sp *= clamp(1 - wdNow * 0.5, 0.15, 1); } // water drag slows them down
  pos.x += nfx * sp * dt; pos.z += nfz * sp * dt;
  clampToCountry(pos);
  collideHouses(pos, { x: 0, z: 0 }, 1.7, [{ dx: 0, dz: 0 }]); // police cars bounce off houses too
  resolveCircle(pos, 1.1, 'obstacle');
  pushOutOfJail(pos); // hard rule: no police car ever gets inside the jail
  // deep water sinks police cars too, just like yours — once under, that cruiser is finished
  {
    const wdAfter = waterDepth(pos.x, pos.z);
    pos.y = lerp(pos.y || 0, wdAfter >= 1.9 ? -1.8 : 0, 1 - Math.exp(-3 * dt));
    if (wdAfter >= 1.9 && pos.y < -1.2) car._sunk = true;
    if (car._sunk) {
      car.chasing = false; car._chaseSpeed = 0; flashPolice(car, t);
      if (!car._sunkMsg) { car._sunkMsg = true; showMsg('🚓 A police car sank under the water!', 1800); }
      return;
    }
  }
  car.group.rotation.y = car.heading;
  car._chaseSpeed = sp;
  car._spin = (car._spin || 0) + sp * dt / 0.34;
  for (const w of car.wheels) { w.tyre.rotation.x = car._spin; w.hub.rotation.x = car._spin; }
  flashPolice(car, t);
  // ram your car if it catches up at speed
  const now = performance.now() / 1000;
  if (driving && dist < (car.spec.len + currentCar.spec.len) * 0.36 + 0.8 && sp > 5 && now - (car._lastRam || -9) > 4) {
    car._lastRam = now; car._slowT = 1.1;
    currentCar.vel.x += nfx * 6; currentCar.vel.z += nfz * 6;
    currentCar.vel.multiplyScalar(0.55);
    currentCar.damage = clamp(currentCar.damage + 7, 0, 100);
    shake = Math.max(shake, 0.55);
    const rp = currentCar.group.position.clone(); rp.y = 0.9;
    sparks(rp, 20); crashSound(0.55);
    showMsg('🚓 The police rammed you!', 1800);
  }
}
/* ---------- boating the speedboat ---------- */
function updateBoating(dt) {
  const car = currentCar;
  if (car.exploded) { car.vel.set(0, 0, 0); return 0; }
  const pos = car.group.position;
  const gas = (keys['KeyW'] || keys['ArrowUp']) && (car.fuel ?? 100) > 0 && car.engineOn !== false;
  const brakeKey = keys['KeyS'] || keys['ArrowDown'];
  const steerIn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
  if (car.engineOn !== false && !schoolMode) car.fuel = clamp((car.fuel ?? 100) - dt * (gas ? 1.1 : 0.15), 0, 100); // 🎓 no fuel drain in school
  const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  const fwdSpeed = car.vel.dot(fwd);
  if (gas && fwdSpeed < 38) car.vel.addScaledVector(fwd, 15 * dt);
  if (brakeKey) {
    if (fwdSpeed > 0.5) car.vel.addScaledVector(fwd, -18 * dt);
    else if (fwdSpeed > -7 && (car.fuel ?? 100) > 0 && car.engineOn !== false) car.vel.addScaledVector(fwd, -8 * dt);
  }
  const wd = waterDepth(pos.x, pos.z);
  car.vel.multiplyScalar(Math.max(0, 1 - 0.55 * Math.max(wd, 0.35) * dt)); // water drag (plus a little even beached)
  if (wd < 0.25) car.vel.multiplyScalar(Math.max(0, 1 - 2.2 * dt)); // grinding to a halt on the sand
  car.heading += steerIn * dt * (0.35 + Math.abs(fwdSpeed) * 0.022) * (fwdSpeed < 0 ? -1 : 1);
  pos.addScaledVector(car.vel, dt);
  clampToCountry(pos);
  const floatY = wd >= 0.25 ? -0.45 : 0;
  pos.y = lerp(pos.y || 0, floatY, 1 - Math.exp(-4 * dt));
  // ⛽ refuel alongside a boat fuel dock when you're stopped next to it
  for (const d of boatFuelDocks) {
    if (Math.hypot(pos.x - d.x, pos.z - d.z) < 12 && Math.abs(fwdSpeed) < 1.5) {
      if ((car.fuel ?? 100) < 100) {
        car.fuel = clamp((car.fuel || 0) + 18 * dt, 0, 100);
        car._dockMsgT = (car._dockMsgT || 0) - dt;
        if (car._dockMsgT <= 0) { car._dockMsgT = 2.5; showMsg('⛽ Refueling at the boat dock…', 1600); }
      }
      break;
    }
  }
  car.group.rotation.y = car.heading;
  car.group.rotation.z = lerp(car.group.rotation.z || 0, Math.sin(elapsed * 0.9) * 0.035 - steerIn * clamp(Math.abs(fwdSpeed) * 0.004, 0, 0.18), 1 - Math.exp(-5 * dt));
  car.group.rotation.x = lerp(car.group.rotation.x || 0, Math.sin(elapsed * 1.25) * 0.025 - (gas ? 0.03 : 0), 1 - Math.exp(-5 * dt));
  if (car.prop) car.prop.rotation.z += (gas ? 26 : 2) * dt;
  if (Math.abs(fwdSpeed) > 6 && wd >= 0.25 && Math.random() < dt * 20) {
    const wakeP = pos.clone().addScaledVector(fwd, -3.8); wakeP.y = 0.06;
    puff(wakeP, 0xeef6fa, rand(0.8, 1.4), rand(0.7, 1.2), new THREE.Vector3(rand(-0.5, 0.5), 0.25, rand(-0.5, 0.5)));
  }
  if (engineOsc && car.engineOn !== false && !muted) {
    const rpm = 55 + Math.abs(fwdSpeed) * 4 + (gas ? 30 : 0);
    engineOsc.frequency.value = rpm;
    engineOsc._sub.frequency.value = rpm / 2;
    engineGain.gain.value = 0.05 + (gas ? 0.04 : 0.01);
    engineFilter.frequency.value = 380 + Math.abs(fwdSpeed) * 6;
  } else if (engineOsc) engineGain.gain.value = 0;
  return fwdSpeed;
}

/* ---------- flying the airplane ---------- */
function updateFlight(dt) {
  const car = currentCar;
  if (car.exploded) return 0; // a wrecked airplane can't fly (it falls in updateExplosions)
  const pos = car.group.position;
  const gas = (keys['KeyW'] || keys['ArrowUp']) && (car.fuel ?? 100) > 0 && car.engineOn !== false;
  const brakeKey = keys['KeyS'] || keys['ArrowDown'];
  const steerIn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
  if (gas) car.throttle = clamp(car.throttle + dt * 0.55, 0, 1);
  if (brakeKey) car.throttle = clamp(car.throttle - dt * 0.8, 0, 1);
  if (!gas && !brakeKey) car.throttle *= Math.exp(-0.1 * dt);
  const groundYat = -waterDepth(pos.x, pos.z) * 0.75;
  const onGround = pos.y <= groundYat + 0.05;
  // SPACE toggles take-off (on the ground) and landing (in the air)
  const spaceDown = !!keys['Space'];
  if (spaceDown && !car._spacePrev) {
    if (onGround && !car._takeoff) {
      car._takeoff = true; car._landing = false; car._nav = true; // autopilot does all the work: fly to the other island
      car._dest = car._inCountry2
        ? { x: 170, z: 110, heading: Math.PI, label: 'the home island', touch: { x: 170, z: 0 } }
        : { x: COUNTRY2_OX + 40, z: 0, heading: Math.PI / 2, label: 'the other country', touch: { x: COUNTRY2_OX + 140, z: 0 } };
      showMsg('✈️ Taking off — autopilot will fly you to ' + car._dest.label + '! (SPACE to land, A/D to take over)', 2400);
    }
    else if (!onGround && !car._landing) {
      car._takeoff = false; car._landing = true;
      if (!car._dest) { // manual takeoff? autopilot still flies the landing approach for you
        car._nav = true;
        car._dest = car._inCountry2
          ? { x: 170, z: 110, heading: Math.PI, label: 'the home island', touch: { x: 170, z: 0 } }
          : { x: COUNTRY2_OX + 40, z: 0, heading: Math.PI / 2, label: 'the other country', touch: { x: COUNTRY2_OX + 140, z: 0 } };
      }
      showMsg('✈️ Landing... (autopilot flies the approach)', 1600);
    }
    else if (!onGround && car._landing) { car._landing = false; car._nav = true; showMsg('✈️ Going around — climbing (autopilot resuming)', 1600); }
  }
  car._spacePrev = spaceDown;
  if (gas && car._landing) car._landing = false; // throttling up cancels the landing
  if (car._takeoff && car.engineOn !== false) { car.throttle = Math.max(car.throttle, 0.85); if (pos.y > 25) car._takeoff = false; }
  if (car._landing && !onGround) car.throttle = lerp(car.throttle, 0.32, 1 - Math.exp(-0.8 * dt)); // settle to a gentle approach speed
  if (onGround) { car._landing = false; if (!car._takeoff) car._nav = false; }
  if (onGround && !gas && !brakeKey && !car._takeoff) car.throttle *= Math.exp(-1.2 * dt); // auto-brake to a stop after touchdown
  // autopilot cruise: hands off the throttle and she holds ~53 m/s herself (SPACE handles take-off/landing)
  if (!onGround && !gas && !brakeKey && !car._landing && car.engineOn !== false && (car.fuel ?? 100) > 0) {
    car.throttle = lerp(car.throttle, 0.85, 1 - Math.exp(-0.4 * dt));
  }
  if (!schoolMode) car.fuel = clamp((car.fuel ?? 100) - dt * (0.25 + car.throttle * 1.15), 0, 100); // 🎓 no fuel drain in school
  if ((car.fuel || 0) <= 0) car.throttle = 0;
  if (car.engineOn === false) car.throttle = 0; // engine off = glide down
  const targetSpeed = car.throttle * 62;
  car._flySpeed = lerp(car._flySpeed || 0, targetSpeed, 1 - Math.exp(-(onGround ? 0.8 : 1.4) * dt));
  const speed = car._flySpeed;
  // heading + banking (autopilot steers itself to the destination island/runway unless you grab A/D)
  const turnFactor = onGround ? clamp(speed / 20, 0, 1.2) : clamp(speed / 25, 0.3, 1.3);
  let effSteer = steerIn;
  if (!onGround && steerIn !== 0) car._nav = false; // hands on the controls = autopilot off
  if (car._nav && !onGround && car._dest && steerIn === 0) {
    const dest = car._dest;
    const ddx = dest.x - pos.x, ddz = dest.z - pos.z, dd = Math.hypot(ddx, ddz);
    car._navDist = dd;
    let desiredH = Math.atan2(ddx, ddz);
    const alignErr = Math.abs(((desiredH - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (dd < 75 && alignErr < 0.6) { // lined up with the runway: final approach, then she lands herself
      desiredH = dest.heading;
      if (!car._landing) { car._landing = true; car._takeoff = false; showMsg('✈️ Autopilot landing — ' + dest.label + ' runway ahead!', 2000); }
    }
    const herr = ((desiredH - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    effSteer = clamp(herr * 1.5, -1, 1);
  }
  car.heading += effSteer * dt * 0.55 * turnFactor;
  car.group.rotation.y = car.heading;
  car.group.rotation.z = lerp(car.group.rotation.z || 0, onGround ? 0 : effSteer * 0.5, 1 - Math.exp(-5 * dt));
  // climb/sink: lifts off above ~27 m/s; landing mode (Space) descends gently at -4.5 m/s
  let targetVy = speed > 27 ? clamp((speed - 27) * 0.32, 0, 11) : (onGround ? 0 : -3);
  if (!onGround && !car._landing) {
    // autopilot altitude hold at ~45m (sinks gently only if stalling)
    const holdVy = clamp((45 - pos.y) * 0.3, -3.5, 9);
    targetVy = speed > 27 ? holdVy : Math.min(holdVy, -3);
  }
  if (car._landing && !onGround) targetVy = pos.y < 7 ? -1.8 : (car._nav && (car._navDist || 0) > 150 ? -2.4 : -4.5); // gentle flare near the ground, shallow descent when still far out
  if (car._landing && !onGround && car._nav && car._dest && car._dest.touch && pos.y >= 7) {
    // 🎯 glidepath: descend at the rate that puts you on the touchdown point, not through the runway
    const fx2 = Math.sin(car._dest.heading), fz2 = Math.cos(car._dest.heading);
    const along = Math.max(40, (car._dest.touch.x - pos.x) * fx2 + (car._dest.touch.z - pos.z) * fz2);
    targetVy = clamp(-pos.y * speed / along * 0.95, -5.5, -1.2);
  }
  car.vy = lerp(car.vy || 0, targetVy, 1 - Math.exp(-2 * dt));
  const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  pos.addScaledVector(fwd, speed * dt);
  pos.y += car.vy * dt;
  if (pos.y < groundYat) {
    if (car.vy < -9 && !car._bounceCd) {
      // a crash damages the plane toward 100% — it does NOT just explode (100% still gives you the 5s fuse to escape)
      car._bounceCd = 2;
      car.damage = clamp(car.damage + 12, 0, 100);
      const lp = pos.clone(); lp.y = 1;
      sparks(lp, 24); crashSound(0.6); shake = Math.max(shake, 0.7);
      if (waterDepth(pos.x, pos.z) > 1) {
        showMsg(`💥 Splashdown! Plane ${Math.round(car.damage)}% damaged — bounce/land gently, don't pile up damage!`, 2000);
        car.vy = 2.5; pos.y = -0.4;
      } else {
        showMsg(`💥 Hard landing! Plane ${Math.round(car.damage)}% damaged`, 1800);
        car.vy = 3.5; pos.y = groundYat + 0.1;
      }
    } else {
      pos.y = groundYat; car.vy = 0; // settles into the water if it lands in the sea
    }
  }
  if (car._bounceCd > 0) car._bounceCd -= dt;
  pos.y = Math.min(pos.y, 130);
  pos.x = clamp(pos.x, -220, 980);
  pos.z = clamp(pos.z, -420, 420);
  // pitch visual follows climb
  car.group.rotation.x = lerp(car.group.rotation.x || 0, clamp(-car.vy * 0.04, -0.35, 0.25), 1 - Math.exp(-5 * dt));
  // near-miss houses at low altitude
  if (pos.y < 9 && pos.y >= 0 && !car._nearCd) {
    const hitHouse = houseBounds.some(b => pos.x > b.minX - 2 && pos.x < b.maxX + 2 && pos.z > b.minZ - 2 && pos.z < b.maxZ + 2);
    if (hitHouse) {
      car._nearCd = 3;
      car.damage = clamp(car.damage + 5, 0, 100); // clips chip away at the damage % — no instant explosion
      const hp = pos.clone(); hp.y = 1.5;
      sparks(hp, 18); crashSound(0.4);
      showMsg('⚠ Too low — you clipped a house!', 1600);
      car.vy = Math.max(car.vy, 6);
    }
  }
  if (car._nearCd > 0) car._nearCd -= dt;
  // propeller + engine sound
  if (car.prop) car.prop.rotation.z += (2 + car.throttle * 40) * dt;
  if (engineOsc && !muted) {
    const rpm = 45 + car.throttle * 120 + speed * 0.8;
    engineOsc.frequency.value = rpm;
    engineOsc._sub.frequency.value = rpm / 2;
    engineGain.gain.value = 0.04 + car.throttle * 0.05;
    engineFilter.frequency.value = 400 + car.throttle * 500;
  }
  // ocean crossing teleports (aligned approaches to each country's runway)
  if (!car._teleCd) car._teleCd = 0;
  car._teleCd = Math.max(0, car._teleCd - dt);
  if (car._teleCd <= 0) {
    if (!car._inCountry2 && pos.x > 430 && Math.abs(pos.z) < 70) { // (not over the Water City — fly straight there instead)
      pos.set(COUNTRY2_OX - 165, 42, 0);
      car.heading = Math.PI / 2; car.group.rotation.y = car.heading;
      car.group.rotation.x = 0; car.group.rotation.z = 0;
      car._flySpeed = Math.max(speed, 42); car.vy = -2;
      car._inCountry2 = true; car._teleCd = 4;
      showMsg('✈️ Welcome to the other country! Land on the runway ahead.', 3000);
    } else if (car._inCountry2 && pos.x < 430 && Math.abs(pos.z) < 70) {
      pos.set(170, 42, 118);
      car.heading = Math.PI; car.group.rotation.y = car.heading;
      car.group.rotation.x = 0; car.group.rotation.z = 0;
      car._flySpeed = Math.max(speed, 42); car.vy = -2;
      car._inCountry2 = false; car._teleCd = 4;
      showMsg('✈️ Back home! Land on the runway ahead.', 3000);
    }
  }
  return speed;
}
function updateTraffic(dt, t) {
  if (wanted > 0) {
    const focus = driving ? currentCar.group.position : playerPerson.group.position;
    let nearest = 1e9;
    for (const c of policeCars) {
      if ((driving && c === currentCar) || c._sunk || !c.chasing) continue; // only actual chasers block your escape (sunken ones never count)
      nearest = Math.min(nearest, Math.hypot(c.group.position.x - focus.x, c.group.position.z - focus.z));
    }
    escapeT = nearest > 75 ? escapeT + dt : 0; // harder to shake them: stay 75m clear for a full 8 seconds
    // red catch-risk gauge: how close the nearest chasing cruiser is to getting you
    let nearestChase = 1e9;
    for (const c of policeCars) {
      if (!c.chasing || (driving && c === currentCar)) continue;
      nearestChase = Math.min(nearestChase, Math.hypot(c.group.position.x - focus.x, c.group.position.z - focus.z));
    }
    catchRisk = nearestChase >= 1e9 ? 0 : clamp((82 - nearestChase) / 82, 0, 1);
    if (nearestChase > 75) catchRisk = Math.min(catchRisk, 0.12 * clamp(1 - escapeT / 8, 0, 1)); // pulling away: gauge drains as you escape
    if (escapeT > 8) clearPoliceChase(true);
    else for (const c of policeCars) if (c.chasing) updatePoliceChase(c, dt, t);
  } else catchRisk = 0;
  for (const car of trafficCars) {
    if (car.chasing || car.exploded || car._arrestParked || (driving && car === currentCar)) continue; // never drive the player's (stolen) car itself
    const wps = car.loop;
    const target = wps[car.wpIndex % wps.length];
    const pos = car.group.position;
    _v3.copy(target).sub(pos);
    const dist = Math.hypot(_v3.x, _v3.z);
    if (dist < 3.2) { car.wpIndex++; continue; }
    const desired = Math.atan2(_v3.x, _v3.z);
    // slow for the corner
    let sp = car.speed;
    car.fuel = clamp((car.fuel ?? 100) - dt * 0.35, 0, 100);
    if ((car.fuel || 0) <= 0) { // out of fuel: coast to a stop, then quietly "refuel" a while later
      sp = 0;
      car._deadT = (car._deadT || 0) + dt;
      if (car._deadT > 8) { car.fuel = 60; car._deadT = 0; }
    }
    const angDiff = Math.abs(((desired - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (angDiff > 0.5) sp *= 0.45;
    car.heading = angleLerp(car.heading, desired, 1 - Math.exp(-2.4 * dt));
    // keep position snapped to lane path but allow bump offset
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    // obey the traffic light at the next intersection (stop on red/amber, go on green)
    {
      const axis = Math.abs(fz) > Math.abs(fx) ? 'NS' : 'EW';
      for (const inx of intersections) {
        const dx2 = inx.x - pos.x, dz2 = inx.z - pos.z;
        const aheadDt = dx2 * fx + dz2 * fz;
        if (aheadDt < 1.2 || aheadDt > 16) continue;
        const latDt = Math.abs(dx2 * fz - dz2 * fx);
        if (latDt > 5) continue;
        const sig = signalState(inx.off, axis);
        if (sig === 'amber' && aheadDt < 6) break; // too close to stop safely — proceed
        if (sig !== 'green') sp = Math.min(sp, clamp((aheadDt - 5) * 1.1, 0, car.speed));
        break;
      }
    }
    if (car.honkStopT > 0) { car.honkStopT -= dt; sp = 0; } // honked at: brake briefly
    pos.x += fx * sp * dt; pos.z += fz * sp * dt;
    // gentle lane pull toward the straight line to target so corners look tidy
    pos.addScaledVector(_v3.normalize(), sp * dt * 0.35);
    if (car.bump.lengthSq() > 0.0004) {
      pos.addScaledVector(car.bump, Math.min(1, dt * 4));
      car.bump.multiplyScalar(Math.exp(-2.2 * dt));
    }
    // traffic cars bounce off houses instead of driving straight through them
    collideHouses(pos, { x: 0, z: 0 }, 1.7, [{ dx: 0, dz: 0 }]);
    resolveCircle(pos, 1.1, 'obstacle');
    car.group.rotation.y = car.heading;
    wheelSpin += 0; // traffic wheels spin below via own accumulator
    car._spin = (car._spin || 0) + sp * dt / 0.34;
    for (const w of car.wheels) { w.tyre.rotation.x = car._spin; w.hub.rotation.x = car._spin; }
    if (car.lightBar) {
      const phase = Math.sin(t * 9 + car.policePhase) > 0;
      car.lightBar.userData.red.material.emissiveIntensity = phase ? 2.2 : 0.15;
      car.lightBar.userData.blue.material.emissiveIntensity = phase ? 0.15 : 2.2;
    }
  }
  for (const car of parkedCars) {
    if (car.chasing) continue;
    if (car.lightBar) {
      const phase = Math.sin(t * 9 + car.policePhase) > 0;
      car.lightBar.userData.red.material.emissiveIntensity = phase ? 2.2 : 0.15;
      car.lightBar.userData.blue.material.emissiveIntensity = phase ? 0.15 : 2.2;
    }
  }
}
/* ---------- police officers on foot + arrest + jail ---------- */
function breakJailWindow(w = jailWindow) {
  if (!w) return;
  w.broken = true;
  w.bars.visible = false;
  w.col.disabled = true;
  const jp = w.pos.clone(); jp.y = 1.5;
  sparks(jp, 30);
  noiseBurst(0.3, 0.4, 3000); thump(0.4);
  showMsg('💥 Bars blown/broken — climb out and RUN! (south)', 2800);
}
function killOfficer(off) { // any way an officer dies: punch, bullet, bomb, thrown prop, or being run over
  if (!off || off.dead) return;
  off.dead = true; off.state = 'dead'; off._notice = 0;
}
function nearestJail(px, pz) { // the jail of the city you're caught in
  let best = jails[0], bd = 1e9;
  for (const j of jails) { const d = Math.hypot(j.cx - px, j.cz - pz); if (d < bd) { bd = d; best = j; } }
  return best;
}
function sendToJail() {
  const J = nearestJail(playerPerson.group.position.x, playerPerson.group.position.z);
  const W = J.window;
  if (W && W.broken) {
    W.broken = false; W.hp = 4; W.escaped = false;
    W.bars.visible = true; W.col.disabled = false;
  }
  playerPerson.group.position.set(J.spawn.x, 0, J.spawn.z);
  playerPerson.group.rotation.y = -0.78;
  personVelY = 0; grounded = true;
  for (const off of officers) {
    off.dead = false; off.state = 'inCar'; off.group.visible = false; off.group.rotation.x = 0;
    off.car._arrestParked = false;
    if (wanted > 0 && !(driving && currentCar === off.car)) off.car.chasing = true;
  }
  hornSound();
  arrestT = 0;
  showMsg("🚔 YOU'RE IN JAIL! The police wait OUTSIDE — smash the barred window with F (4 hits) or bomb it to escape!", 4200);
}
function updateOfficers(dt) {
  const pp = driving ? currentCar.group.position : playerPerson.group.position;
  const ppInJail = !driving && posInJail(pp); // while you're locked up, no officer may come in after you
  let nearOfficer = false;
  for (const off of officers) {
    const car = off.car, gp = off.group.position;
    if (off.dead) { // shot officers stay down for good (until respawn/jail reset)
      off.group.rotation.x = lerp(off.group.rotation.x, Math.PI / 2, 1 - Math.exp(-8 * dt));
      continue;
    }
    if (off.state === 'inCar') {
      gp.copy(car.group.position); gp.y = car.group.position.y;
      if (wanted > 0 && !car.exploded && !(driving && currentCar === car) && !ppInJail) {
        const d = Math.hypot(pp.x - car.group.position.x, pp.z - car.group.position.z);
        // dumb officers: they only notice you when you're really close, and even then they take a moment to react
        off._notice = d < 4.5 ? (off._notice || 0) + dt : 0;
        if (off._notice > 0.35) {
          off.state = 'chase';
          const rightO = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
          gp.copy(car.group.position).addScaledVector(rightO, -2.3); gp.y = 0; clampToCountry(gp); pushOutOfJail(gp, 0.8);
          off.group.visible = true;
          car._arrestParked = true; car.chasing = false; car.vel.set(0, 0, 0);
          showMsg('🚔 An officer is after you — RUN! (Shift)', 2200);
          hornSound();
        }
      }
      continue;
    }
    if (off.state === 'chase') {
      if (ppInJail) { off.state = 'return'; continue; } // they can't follow you into jail — back to the car OUTSIDE
      const dx = pp.x - gp.x, dz = pp.z - gp.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 22 || (driving && dist > 16)) { off.state = 'return'; continue; } // stickier now: they keep coming much longer
      if (dist > 0.7) {
        gp.x += dx / dist * 5.3 * dt; gp.z += dz / dist * 5.3 * dt; // faster than a walk (you must sprint at 8.2 or drive to shake them)
        off.group.rotation.y = Math.atan2(dx, dz);
        off.walkPhase += dt * 11;
      }
      collideHouses(gp, { x: 0, z: 0 }, 0.35, [{ dx: 0, dz: 0 }]);
      resolveCircle(gp, 0.42, 'obstacle');
      clampToCountry(gp);
      if (ppInJail) pushOutOfJail(gp, 0.8);
      if (!driving && dist < 1.25 && !ppInJail) {
        arrestT = Math.min(1, arrestT + dt * 0.9);
        nearOfficer = true;
        off.armL.rotation.x = -1.25; off.armR.rotation.x = -1.25; // reaching to grab you
      }
      continue;
    }
    if (off.state === 'return') {
      const dx = car.group.position.x - gp.x, dz = car.group.position.z - gp.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.6) {
        off.state = 'inCar'; off.group.visible = false;
        car._arrestParked = false;
        if (wanted > 0 && !(driving && currentCar === off.car) && !ppInJail) car.chasing = true;
        continue;
      }
      gp.x += dx / dist * 4.4 * dt; gp.z += dz / dist * 4.4 * dt;
      off.group.rotation.y = Math.atan2(dx, dz);
      off.walkPhase += dt * 9;
      collideHouses(gp, { x: 0, dz: 0 }, 0.35, [{ dx: 0, dz: 0 }]);
      resolveCircle(gp, 0.42, 'obstacle');
      clampToCountry(gp);
      if (ppInJail) pushOutOfJail(gp, 0.8);
    }
  }
  for (const off of officers) {
    if (off.state === 'inCar' || off.dead) continue;
    const sw = Math.sin(off.walkPhase || 0) * 0.7;
    if (!(off.state === 'chase' && arrestT > 0.05)) {
      off.armL.rotation.x = -sw * 0.7; off.armR.rotation.x = sw * 0.7;
    }
    off.legL.rotation.x = sw; off.legR.rotation.x = -sw;
  }
  if (!nearOfficer) arrestT = Math.max(0, arrestT - dt * 1.8);
  if (arrestT >= 1 && !driving) { arrestT = 0; sendToJail(); }
}

function updatePedestrians(dt) {
  for (const ped of pedestrians) {
    const gp = ped.group.position;
    if (ped.dead) { // killed by a thrown garbage can / cone / beach ball — they stay down
      ped.group.rotation.x = lerp(ped.group.rotation.x, Math.PI / 2, 1 - Math.exp(-8 * dt));
      continue;
    }
    if (ped.state === 'exiting') {
      ped.standT -= dt;
      ped.armL.rotation.x = -2.3; ped.armR.rotation.x = -2.3; // arms up: "Hey, that's my car!"
      if (ped.standT <= 0) {
        // become a normal pedestrian on the nearest sidewalk
        const oxR = regionOx(gp.x);
        const isWater = oxR === WATER_CX;
        const xLines = isWater ? [-90, -30, 30, 90].map(r => WATER_CX + r) : oxR ? [-60, 0, 60].map(r => COUNTRY2_OX + r) : ROADS;
        const zLines = isWater ? [-90, -30, 30, 90].map(r => WATER_CZ + r) : oxR ? [-60, 0, 60] : ROADS;
        ped.midX = oxR; ped.midZ = isWater ? WATER_CZ : 0; ped.loX = oxR - 100; ped.hiX = oxR + 100;
        let bestLine = zLines[0], bestD = 1e9, alongX = true;
        for (const r of xLines) { const dd = Math.abs(gp.x - r); if (dd < bestD) { bestD = dd; bestLine = r; alongX = false; } }
        for (const r of zLines) { const dd = Math.abs(gp.z - r); if (dd < bestD) { bestD = dd; bestLine = r; alongX = true; } }
        ped.alongX = alongX; ped.road = bestLine;
        ped.offset = 8.7 * (alongX ? (gp.z >= bestLine ? 1 : -1) : (gp.x >= bestLine ? 1 : -1));
        if (alongX) gp.z = bestLine + ped.offset; else gp.x = bestLine + ped.offset;
        ped.dir = Math.random() < 0.5 ? -1 : 1;
        ped.state = 'walk';
        ped.armL.rotation.x = 0; ped.armR.rotation.x = 0;
      }
      continue;
    }
    if (ped.startleT > 0) {
      ped.startleT -= dt;
      ped.armL.rotation.x = -2.3; ped.armR.rotation.x = -2.3; // arms up, scatter!
      gp.x += ped.startleDir.x * ped.speed * 2.1 * dt;
      gp.z += ped.startleDir.z * ped.speed * 2.1 * dt;
      ped.group.rotation.y = Math.atan2(ped.startleDir.x, ped.startleDir.z);
      ped.walkPhase += dt * 12;
      const sw2 = Math.sin(ped.walkPhase) * 0.8;
      ped.legL.rotation.x = sw2; ped.legR.rotation.x = -sw2;
      collideHouses(gp, { x: 0, z: 0 }, 0.35, [{ dx: 0, dz: 0 }]);
      resolveCircle(gp, 0.42, 'obstacle');
      clampToCountry(gp);
      continue;
    }
    if (ped.knocked > 0) {
      ped.knocked -= dt;
      ped.group.rotation.x = lerp(ped.group.rotation.x, Math.PI / 2, 1 - Math.exp(-8 * dt));
      continue;
    }
    ped.group.rotation.x = lerp(ped.group.rotation.x, 0, 1 - Math.exp(-6 * dt));
    if (ped.alongX) {
      gp.x += ped.dir * ped.speed * dt;
      ped.heading = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (gp.x > (ped.hiX ?? 100)) ped.dir = -1;
      if (gp.x < (ped.loX ?? -100)) ped.dir = 1;
    } else {
      gp.z += ped.dir * ped.speed * dt;
      ped.heading = ped.dir > 0 ? 0 : Math.PI;
      const mz = ped.midZ || 0;
      if (gp.z > mz + 100) ped.dir = -1;
      if (gp.z < mz - 100) ped.dir = 1;
    }
    ped.group.rotation.y = ped.heading;
    ped.walkPhase += dt * 7;
    const sw = Math.sin(ped.walkPhase) * 0.55;
    ped.legL.rotation.x = sw; ped.legR.rotation.x = -sw;
    ped.armL.rotation.x = -sw * 0.75; ped.armR.rotation.x = sw * 0.75;
  }
}

/* ---------- 100% damage: 5 seconds to get out, then BOOM ---------- */
/* ---------- B: bombs (5 carried, each reloads in 5 seconds) ---------- */
function spawnBombMesh(start, vel, fuseDelay) {
  const grp = new THREE.Group();
  const bodyM = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x2e2e33, roughness: 0.5, metalness: 0.4 }));
  bodyM.castShadow = true; grp.add(bodyM);
  const topMat = new THREE.MeshStandardMaterial({ color: 0xb03a2e, emissive: 0xff3020, emissiveIntensity: 0.15, roughness: 0.5 });
  const fuseTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.35, 8), topMat);
  fuseTop.position.y = 0.5; grp.add(fuseTop);
  grp.position.copy(start);
  scene.add(grp);
  bombs.push({ obj: grp, vel, spin: rand(4, 9), landed: false, fuseDelay, topMat });
}
function dropBomb(dir = 1) { // dir=1 forward (B), dir=-1 backward (Q)
  if (schoolMode) { showMsg('🎓 No bombs in Driving School — lessons only!', 1500); return; }
  if (bombStock < 1) {
    const waitS = Math.max(1, Math.ceil((1 - bombStock) * 2));
    showMsg(`⏳ Bomb reloading… next one in ${waitS}s`, 1400);
    return;
  }
  bombStock -= 1;
  window.__schoolEvent = 'bomb';
  if (!driving) {
    // on foot: lob it in the direction you're facing (B) or behind you (Q)
    const gp = playerPerson.group.position;
    const ry = playerPerson.group.rotation.y;
    const fwdF = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const startF = gp.clone().addScaledVector(fwdF, dir * 0.6); startF.y = gp.y + 1.4;
    const velF = fwdF.clone().multiplyScalar(dir * 9); velF.y = 4.5;
    spawnBombMesh(startF, velF, 1.2);
    noiseBurst(0.1, 0.15, 2000);
    showMsg('💣 Bomb away!', 900);
    return;
  }
  const car = currentCar;
  const isP = !!car.isPlane;
  const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  const start = car.group.position.clone().addScaledVector(fwd, isP ? 0 : dir * car.spec.len * 0.45);
  start.y = car.group.position.y + (isP ? 1.0 : 1.6); // chucked out like on foot, not dropped underneath
  const vel = isP
    ? fwd.clone().multiplyScalar((car._flySpeed || 0) + dir * 8).setY(car.vy || 0)
    : car.vel.clone().multiplyScalar(0.55).addScaledVector(fwd, dir * 10); // thrown forward/backward with a lob
  if (!isP) vel.y += 4.5;
  spawnBombMesh(start, vel, isP ? 0 : 2.0);
  noiseBurst(0.1, 0.15, 1200);
  showMsg('💣 Bomb away!', 900);
}
/* ---------- houses can be completely blown up ---------- */
function makeRubble(x, z, ry) {
  const g = new THREE.Group();
  const rubbleMat = new THREE.MeshStandardMaterial({ map: dirtTex, color: 0x8a7a66, roughness: 1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a352f, roughness: 1 });
  const ash = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 7), darkMat);
  ash.scale.set(1.3, 0.32, 1); ash.position.y = 0.4; ash.castShadow = true; g.add(ash);
  for (let i = 0; i < 5; i++) {
    const w = box(rand(2, 4.5), rand(1, 2.4), 0.35, i % 2 ? rubbleMat : darkMat, rand(-4, 4), rand(0.6, 1.4), rand(-3, 3));
    w.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.5, 0.5)); g.add(w);
  }
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(rand(0.3, 0.9), 7, 6), i % 2 ? rubbleMat : darkMat);
    s.position.set(rand(-5, 5), 0.3, rand(-4, 4)); s.castShadow = true; g.add(s);
  }
  const doorSlab = box(1.3, 0.08, 2.3, new THREE.MeshStandardMaterial({ color: 0x6b3a2a, roughness: 0.9 }), rand(-3, 3), 0.15, rand(-2, 2), false);
  doorSlab.rotation.y = rand(0, 3); g.add(doorSlab);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  return g;
}
function destroyHouse(lot) {
  if (!lot || lot.destroyed) return;
  lot.destroyed = true; lot.bounds.destroyed = true;
  lot.group.visible = false;
  lot.wallCols.forEach(c => c.disabled = true);
  lot.furnCols.forEach(c => c.disabled = true);
  lot.rubble = makeRubble(lot.x, lot.z, lot.faceAngle);
  const p = new THREE.Vector3(lot.x, 2, lot.z);
  for (let i = 0; i < 10; i++) {
    puff(p.clone().add(new THREE.Vector3(rand(-3, 3), rand(0, 2), rand(-3, 3))),
      i % 3 ? 0x333333 : 0xe0671e, rand(1.4, 2.6), rand(1, 2),
      new THREE.Vector3(rand(-2, 2), rand(2, 4), rand(-2, 2)));
  }
  sparks(p, 40);
  showMsg('💥 House destroyed!', 1800);
}
function blastHousesAt(p, reach) {
  for (const lot of houseLots) {
    if (lot.destroyed) continue;
    const b = lot.bounds;
    const cx = clamp(p.x, b.minX, b.maxX), cz = clamp(p.z, b.minZ, b.maxZ);
    if (Math.hypot(p.x - cx, p.z - cz) < reach) destroyHouse(lot);
  }
}

/* 🌉 bridge collapse: bomb a bridge span and it drops into the sea — cars sink, you swim ashore! */
function collapseBridge(b) {
  if (!b || b.collapsed) return;
  b.collapsed = true;
  for (const m of b.meshes) { m.position.y = (m.userData.origY ?? m.position.y) - 3.4; m.rotation.z = (m.userData.origRz || 0) + 0.1; }
  for (const c of b.railCols) c.disabled = true;
  showMsg('💥 The bridge collapsed into the sea! Get out and SWIM to shore!', 3200);
  shake = Math.max(shake, 0.9);
  noiseBurst(0.8, 0.7, 400); thump(1);
}
function restoreBridges() {
  for (const b of bridges) {
    b.collapsed = false;
    for (const m of b.meshes) { if (m.userData.origY !== undefined) m.position.y = m.userData.origY; m.rotation.z = m.userData.origRz || 0; }
    for (const c of b.railCols) c.disabled = false;
  }
}
function collapseBridgesAt(p) {
  const b1 = bridges[0], b2 = bridges[1];
  if (b1 && p.x > 243 && p.x < 302 && p.z > WATER_CZ - 9 && p.z < WATER_CZ + 9) collapseBridge(b1);
  if (b2 && onBridge2(p.x, p.z, 10.5)) collapseBridge(b2);
}
function explodeBombAt(p) {
  const fp = p.clone(); fp.y = 1;
  for (let i = 0; i < 14; i++) {
    puff(fp.clone().add(new THREE.Vector3(rand(-1.5, 1.5), rand(0, 1.2), rand(-1.5, 1.5))),
      i % 3 ? 0x333333 : 0xe0671e, rand(1.4, 2.8), rand(1, 2),
      new THREE.Vector3(rand(-2, 2), rand(1.5, 4), rand(-2, 2)));
  }
  sparks(fp, 70);
  noiseBurst(0.8, 0.85, 600); thump(1);
  // scorch mark that fades away
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(rand(2.2, 3.2), 18),
    new THREE.MeshStandardMaterial({ color: 0x1c1c1c, transparent: true, opacity: 0.75, roughness: 1 }));
  scorch.rotation.x = -Math.PI / 2; scorch.position.set(p.x, 0.055, p.z); scorch.receiveShadow = true;
  scene.add(scorch); scorches.push({ mesh: scorch, age: 0 });
  // blast damage to vehicles (may set off their 5-second fuses — chain reactions!)
  for (const v of allVehicles) {
    if (v.exploded) continue;
    const d = Math.hypot(v.group.position.x - p.x, v.group.position.z - p.z);
    if (d < 10) {
      v.damage = clamp(v.damage + 15 + 55 * (1 - d / 10), 0, 100);
      if (v === currentCar && driving) { v.vel.multiplyScalar(0.4); }
    }
  }
  for (const ped of pedestrians) {
    if (ped.knocked <= 0 && Math.hypot(ped.group.position.x - p.x, ped.group.position.z - p.z) < 6) ped.knocked = 2.5;
  }
  for (const off of officers) { // caught in a bomb blast: officers DIE (not just knocked down)
    if (!off.dead && off.state !== 'inCar' && Math.hypot(off.group.position.x - p.x, off.group.position.z - p.z) < 6) killOfficer(off);
  }
  collapseBridgesAt(p); // 🌉 a bomb on a bridge drops the whole span into the sea
  // bomb inside the jail / at the barred window: blow the bars out and escape (it must not kill you — the cell is tiny!)
  let jailEscapeBlast = false;
  for (const j of jails) { // any jail: a blast inside it blows its bars out
    if (j.window && !j.window.broken && p.x > j.rect.minX - 2 && p.x < j.rect.maxX + 2 && p.z > j.rect.minZ - 2 && p.z < j.rect.maxZ + 2) {
      jailEscapeBlast = true;
      breakJailWindow(j.window);
    }
  }
  // caught in your own blast (or standing next to someone else's) = YOU LOST
  const pp = driving ? currentCar.group.position : playerPerson.group.position;
  const pd = Math.hypot(pp.x - p.x, pp.y - p.y, pp.z - p.z); // 3D distance: a blast far BELOW you (rooftop cannon!) can't hurt you
  if (!jailEscapeBlast && pd < 7 && gameOverTimer <= 0 && $('gameover').classList.contains('hidden')) {
    gameOverTimer = 0.7;
    gameOverReason = '💥 You were caught in the explosion!';
  }
  if (pd < 18) shake = Math.max(shake, 0.8);
  showMsg('💥 BOOM!', 1600);
  if (jailEscapeBlast) showMsg('💥 You blew the jail bars out — climb out and RUN! (south)', 3000);
  blastHousesAt(p, 6); // houses within the blast are completely blown up (its message shows last)
}
function updateBombs(dt) {
  if (bombStock < 5) bombStock = Math.min(5, bombStock + dt / 2); // one bomb back every 2 seconds
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];
    if (!b.landed) {
      b.age = (b.age || 0) + dt;
      b.vel.y -= 16 * dt;
      b.obj.position.addScaledVector(b.vel, dt);
      b.obj.rotation.x += b.spin * dt; b.obj.rotation.z += b.spin * 0.6 * dt;
      // impact fuse: explodes the instant it hits ground, a vehicle, a pedestrian or a house wall
      let struck = b.obj.position.y <= 0.42;
      if (!struck && b.age > 0.4) {
        for (const v of allVehicles) {
          if (v.exploded) continue;
          const rr = v.isPlane ? 5 : 2.6;
          if (Math.hypot(v.group.position.x - b.obj.position.x, v.group.position.z - b.obj.position.z) < rr && b.obj.position.y < 2.4) { struck = true; break; }
        }
      }
      if (!struck) {
        for (const ped of pedestrians) {
          if (ped.dead) continue;
          if (Math.hypot(ped.group.position.x - b.obj.position.x, ped.group.position.z - b.obj.position.z) < 1.0 && b.obj.position.y < 2.2) { struck = true; break; }
        }
      }
      if (!struck && b.obj.position.y < 4) {
        struck = houseBounds.some(hb => !hb.destroyed && !hb.jail && b.obj.position.x > hb.minX && b.obj.position.x < hb.maxX && b.obj.position.z > hb.minZ && b.obj.position.z < hb.maxZ);
      }
      if (!struck && b.obj.position.y < 3.2) {
        // any jail's bars: a bomb hitting the barred window blows it open
        struck = jails.some(j => j.window && !j.window.broken && Math.hypot(j.winPos.x - b.obj.position.x, j.winPos.z - b.obj.position.z) < 1.3);
      }
      if (struck) { explodeBombAt(b.obj.position.clone()); scene.remove(b.obj); bombs.splice(i, 1); continue; }
    } else {
      b.fuseDelay -= dt;
      b.obj.position.y = 0.42;
      if (b.topMat) b.topMat.emissiveIntensity = Math.sin(elapsed * 18) > 0 ? 2.2 : 0.15; // blinking fuse
      if (b.fuseDelay <= 0) { explodeBombAt(b.obj.position.clone()); scene.remove(b.obj); bombs.splice(i, 1); }
    }
  }
  for (let i = scorches.length - 1; i >= 0; i--) {
    const s = scorches[i]; s.age += dt;
    if (s.age > 25) s.mesh.material.opacity = 0.75 * clamp(1 - (s.age - 25) / 10, 0, 1);
    if (s.age > 35) { scene.remove(s.mesh); scorches.splice(i, 1); }
  }
}

/* ---------- U: machine gun — hold U to fire (in a car or on foot) ---------- */
const bullets = [];
let gunCooldown = 0, gunMsgShown = false;
const bulletGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 5);
const bulletMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb340, emissiveIntensity: 2.2 });
{ // little gun in your right hand (visible on foot)
  const gunDark = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.6, metalness: 0.4 });
  playerPerson.armR.add(box(0.09, 0.13, 0.55, gunDark, 0, -0.68, 0.22, false));
}
function fireBulletOnce() {
  let origin, dir, inherit = null;
  if (driving) {
    const car = currentCar;
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    origin = car.group.position.clone().addScaledVector(fwd, (car.spec.len || 4.5) / 2 + 1.1);
    origin.y = car.group.position.y + (car.isPlane ? 1.5 : 1.0);
    dir = fwd.clone();
    if (car.isPlane) { dir.y = clamp((car.vy || 0) / 40, -0.3, 0.3); inherit = fwd.clone().multiplyScalar(car._flySpeed || 0); }
    else inherit = car.vel.clone().multiplyScalar(0.6);
  } else {
    const gp = playerPerson.group.position, ry = playerPerson.group.rotation.y;
    dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    origin = gp.clone().addScaledVector(dir, 0.75); origin.y = gp.y + 1.32;
    playerPerson.armR.rotation.x = -1.5; // arm raised, aiming forward
  }
  dir.x += rand(-0.014, 0.014); dir.z += rand(-0.014, 0.014); dir.y += rand(-0.008, 0.014);
  dir.normalize();
  const mesh = new THREE.Mesh(bulletGeo, bulletMat);
  mesh.position.copy(origin);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  scene.add(mesh);
  const vel = dir.clone().multiplyScalar(95);
  if (inherit) vel.add(inherit);
  bullets.push({ obj: mesh, vel, life: 1.4, fromCar: driving ? currentCar : null });
  puff(origin, 0xffcf7a, 0.32, 0.1, dir.clone().multiplyScalar(2));
  noiseBurst(0.07, 0.16, 2400);
  shake = Math.max(shake, 0.06);
  if (!gunMsgShown) { gunMsgShown = true; showMsg('🔫 Machine gun — hold U to keep firing!', 1400); }
}
function bulletHitAt(bp, fromCar) {
  for (const v of allVehicles) {
    if (v === fromCar || v.exploded) continue;
    const vp = v.group.position;
    const rad = ((v.spec.len || 4.5) + (v.spec.wid || 1.9)) * 0.36;
    if (Math.hypot(vp.x - bp.x, vp.z - bp.z) < rad && Math.abs(bp.y - (vp.y + 1)) < 1.9) {
      v.damage = clamp((v.damage || 0) + 4, 0, 100);
      sparks(bp.clone(), 8);
      if (v.type === 'police') triggerPoliceChase();
      if (v.driver) ejectDriver(v); // shooter through the window: driver bails out!
      return true;
    }
  }
  for (const ped of pedestrians) {
    if (ped.dead || ped.state === 'inCar') continue;
    const gp = ped.group.position;
    if (Math.hypot(gp.x - bp.x, gp.z - bp.z) < 0.9 && bp.y < gp.y + 2.2) { ped.knocked = 2.5; sparks(bp.clone(), 6); return true; }
  }
  for (const off of officers) {
    if (off.state === 'inCar' || off.dead) continue;
    const gp = off.group.position;
    if (Math.hypot(gp.x - bp.x, gp.z - bp.z) < 0.9 && bp.y < gp.y + 2.2) {
      killOfficer(off); sparks(bp.clone(), 10); // shot officer DIES and stays down
      showMsg('💀 Police officer down!', 1600);
      return true;
    }
  }
  if (bp.y < 4.5 && houseBounds.some(hb => !hb.destroyed && bp.x > hb.minX - 0.2 && bp.x < hb.maxX + 0.2 && bp.z > hb.minZ - 0.2 && bp.z < hb.maxZ + 0.2)) {
    sparks(bp.clone(), 6); return true;
  }
  for (const c of circleColliders) {
    if (c.disabled) continue;
    if (Math.hypot(c.x - bp.x, c.z - bp.z) < c.r + 0.25 && bp.y < 3.2) { sparks(bp.clone(), 5); return true; }
  }
  return false;
}
function updateMachineGun(dt) {
  gunCooldown -= dt;
  if (started && keys['KeyU'] && gunCooldown <= 0) { fireBulletOnce(); gunCooldown = 0.11; }
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.life -= dt;
    let dead = b.life <= 0;
    for (let s = 0; s < 3 && !dead; s++) {
      b.obj.position.addScaledVector(b.vel, dt / 3);
      if (b.obj.position.y <= 0.06) { puff(b.obj.position.clone(), 0xb8a888, 0.4, 0.35, new THREE.Vector3(0, 1, 0)); dead = true; break; }
      if (bulletHitAt(b.obj.position, b.fromCar)) { dead = true; break; }
    }
    if (dead) { scene.remove(b.obj); bullets.splice(i, 1); }
  }
}

/* ---------- rooftop cannon: hold U on a tower roof to lob explosive shells down at police cars ---------- */
const cannonShells = [];
let cannonCd = 0;
const shellGeo = new THREE.SphereGeometry(0.3, 10, 8);
const shellMat = new THREE.MeshStandardMaterial({ color: 0x2b2b30, emissive: 0xff6a1a, emissiveIntensity: 0.7, roughness: 0.5, metalness: 0.4 });
function updateCannon(dt) {
  cannonCd -= dt;
  if (started && !driving && keys['KeyU'] && cannonCd <= 0) {
    const gp = playerPerson.group.position;
    const t = apartmentTowers.find(tt => gp.y > tt.h - 1.5 && Math.abs(gp.x - tt.x) < 6 && Math.abs(gp.z - tt.z) < 6);
    if (t) {
      cannonCd = 0.55;
      let best = null, bd = 95;
      for (const c of policeCars) {
        if (c.exploded || c._sunk || (driving && c === currentCar)) continue;
        const d = Math.hypot(c.group.position.x - gp.x, c.group.position.z - gp.z);
        if (d < bd) { bd = d; best = c; }
      }
      const origin = new THREE.Vector3(t.cannonX, t.roofY + 1.4, t.cannonZ);
      let targetPos;
      if (best) { targetPos = best.group.position.clone(); targetPos.y = 1; }
      else {
        const ry = playerPerson.group.rotation.y;
        targetPos = gp.clone(); targetPos.x += Math.sin(ry) * 38; targetPos.z += Math.cos(ry) * 38; targetPos.y = 0;
      }
      const dir = targetPos.clone().sub(origin);
      const dist = dir.length(); dir.normalize();
      if (t.cannonGroup) t.cannonGroup.rotation.y = Math.atan2(dir.x, dir.z);
      const mesh = new THREE.Mesh(shellGeo, shellMat);
      mesh.position.copy(origin);
      scene.add(mesh);
      const vel = dir.clone().multiplyScalar(58);
      vel.y += dist * 0.1; // lob it so gravity drop lands on target
      cannonShells.push({ obj: mesh, vel, life: 5, target: best });
      noiseBurst(0.3, 0.5, 500); thump(0.7); shake = Math.max(shake, 0.35);
      showMsg(best ? '💣 Cannon firing on the police car below!' : '💣 Cannon fired!', 1200);
    }
  }
  for (let i = cannonShells.length - 1; i >= 0; i--) {
    const s = cannonShells[i];
    s.life -= dt;
    s.vel.y -= 12 * dt;
    s.obj.position.addScaledVector(s.vel, dt);
    const p = s.obj.position;
    let hit = false;
    if (s.target && !s.target.exploded) {
      const tp = s.target.group.position;
      if (Math.hypot(p.x - tp.x, p.z - tp.z) < 3.4 && Math.abs(p.y - (tp.y + 1)) < 2.4) hit = true;
    }
    if (!hit && p.y <= -waterDepth(p.x, p.z) * 0.75 + 0.3) hit = true;
    if (hit) {
      const bp = p.clone();
      explodeBombAt(bp); // full blast (player on the roof is safe: blast check is 3D now)
      if (s.target && !s.target.exploded) { s.target.damage = clamp((s.target.damage || 0) + 65, 0, 100); sparks(bp.clone(), 26); }
      scene.remove(s.obj); cannonShells.splice(i, 1);
    } else if (s.life <= 0) { scene.remove(s.obj); cannonShells.splice(i, 1); }
  }
}

function explodeCar(car) {
  car.exploded = true; car.fuse = 0; car.damage = 100; car.chasing = false; // a wreck never moves again (until repaired)
  if (car.paintMat) car.paintMat.color.set(0x161616); // burnt black
  car.group.scale.set(1, 1, 1);
  const p = car.group.position.clone(); p.y = 1.2;
  for (let i = 0; i < 10; i++) {
    puff(p.clone().add(new THREE.Vector3(rand(-1.5, 1.5), rand(0, 1), rand(-1.5, 1.5))),
      i % 3 ? 0x333333 : 0xe0671e, rand(1.2, 2.4), rand(0.9, 1.8),
      new THREE.Vector3(rand(-1, 1), rand(1.5, 3.2), rand(-1, 1)));
  }
  sparks(p, 60);
  blastHousesAt(p, 4); // a vehicle explosion can take a house with it
  collapseBridgesAt(p); // ...and a bridge span too
  noiseBurst(0.7, 0.8, 650); thump(0.9); // big bang
  // chain damage to nearby vehicles
  for (const other of allVehicles) {
    if (other === car) continue;
    if (Math.hypot(other.group.position.x - p.x, other.group.position.z - p.z) < 7) {
      other.damage = clamp(other.damage + 25, 0, 100);
    }
  }
  // if you're in it or right next to it, that's game over
  const playerPos = driving ? currentCar.group.position : playerPerson.group.position;
  const playerDist = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
  if (playerDist < 7 && gameOverTimer <= 0 && $('gameover').classList.contains('hidden')) {
    gameOverTimer = 0.9;
    gameOverReason = car.isPlane
      ? (driving && car === currentCar ? '✈️ Your airplane exploded with you in it!' : '💥 You were right next to the airplane explosion!')
      : (driving && car === currentCar ? '🚗 Your car exploded with you in it!' : '💥 You were right next to the explosion!');
  }
  if (driving && car === currentCar) {
    // throw you out of the wreck
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
    const exitPos = car.group.position.clone().addScaledVector(right, -2.6).addScaledVector(fwd, 0.5);
    exitPos.y = 0;
    clampToCountry(exitPos);
    playerPerson.group.position.copy(exitPos);
    playerPerson.group.rotation.y = car.heading;
    playerPerson.group.visible = true;
    car.engineOn = false; // key out, engine off
    car.vel.set(0, 0, 0);
    driving = false;
    camYaw = car.heading; camYawOff = 0;
    shake = 1.2;
    showMsg('💥 BOOM! Your car exploded!', 3000);
  } else {
    const fp = driving ? currentCar.group.position : playerPerson.group.position;
    if (Math.hypot(fp.x - p.x, fp.z - p.z) < 18) shake = Math.max(shake, 0.7);
    showMsg('💥 A car exploded!', 2200);
  }
}
/* ---------- water over the vehicle: EVACUATE IMMEDIATELY (5s) or it blows up with you in it ---------- */
function updateEvacuation(dt) {
  if (!driving) return;
  const car = currentCar;
  if (car.exploded || car.isBoat) return; // boats belong in deep water — no evacuate countdown
  const threshold = car.isPlane ? 2.2 : 1.9;
  const wd = waterDepth(car.group.position.x, car.group.position.z);
  if (wd >= threshold) {
    car._evacT = (car._evacT || 0) + dt;
    const sec = Math.max(0, Math.ceil(5 - car._evacT));
    if (sec !== car._evacTick) {
      car._evacTick = sec;
      thump(0.25);
      showMsg(`🌊 EVACUATE IMMEDIATELY! ${sec}s — get out (E)!`, 1100);
    }
    if (car._evacT >= 5) explodeCar(car);
  } else {
    car._evacT = 0; car._evacTick = 99;
  }
}

function updateExplosions(dt) {
  for (const car of allVehicles) {
    if (car.exploded) {
      // a wrecked airplane falls out of the sky and stays put
      if (car.isPlane && car.group.position.y > 0) {
        car.group.position.y = Math.max(0, car.group.position.y - 14 * dt);
        if (car.group.position.y === 0 && !car._landedSmoke) {
          car._landedSmoke = true;
          const lp = car.group.position.clone(); lp.y = 1.2;
          for (let i = 0; i < 6; i++) puff(lp, 0x333333, rand(1.2, 2), rand(0.8, 1.4), new THREE.Vector3(rand(-0.8, 0.8), rand(0.8, 1.6), rand(-0.8, 0.8)));
          sparks(lp, 30);
        }
      }
      continue;
    }
    if (car.damage >= 100 && !(car.fuse > 0)) {
      car.fuse = 5; car._tick = 99;
      if (driving && car === currentCar) showMsg('💥💥 100% DAMAGE — GET OUT (E)! 5 seconds!', 2500);
      else showMsg('💥 A car is about to explode!', 1800);
    }
    if (car.fuse > 0 && waterDepth(car.group.position.x, car.group.position.z) > 0.4) {
      // dunked in water at 100%: it cools the wreck — damage settles at 95%, fuse cancelled
      if (car.damage > 95) car.damage = 95;
      car.fuse = 0; car._tick = 99;
      if (driving && car === currentCar) showMsg('💦 Water cooled it! Damage down to 95% — still get it repaired (R / tow truck)', 2600);
      else if (!driving && playerPerson.group.position.distanceTo(car.group.position) < 12) showMsg('💦 The water cooled it — damage down to 95%!', 2000);
    }
    if (car.fuse > 0) {
      car.fuse -= dt;
      const fp2 = car.group.position.clone();
      fp2.y = car.isPlane ? 1.6 : 1.0;
      if (Math.random() < dt * 18) {
        puff(fp2.clone().add(new THREE.Vector3(rand(-0.8, 0.8), 0, rand(-0.8, 0.8))),
          Math.random() < 0.5 ? 0xe0671e : 0x2a2a2a, rand(0.6, 1.1), rand(0.4, 0.8),
          new THREE.Vector3(rand(-0.4, 0.4), rand(1.2, 2.2), rand(-0.4, 0.4)));
      }
      const sec = Math.max(0, Math.ceil(car.fuse));
      if (sec !== car._tick) {
        car._tick = sec;
        thump(0.18);
        if (driving && car === currentCar) showMsg(`💥 GET OUT! Exploding in ${sec}...`, 1100);
      }
      if (car.fuse <= 0) explodeCar(car);
    }
  }
}

/* ---------- J: pick up / throw props (garbage cans, cones, hydrants) ---------- */
function togglePickupThrow() {
  if (carriedPickable) {
    const pk = carriedPickable;
    carriedPickable = null; pk.carried = false; pk.flying = true;
    const ry = playerPerson.group.rotation.y;
    pk.vel.set(Math.sin(ry) * 10, 5.5, Math.cos(ry) * 10);
    noiseBurst(0.12, 0.15, 2000);
    showMsg(`🎯 You threw the ${pk.kind}!`, 1200);
  } else if (nearPickable) {
    const pk = nearPickable;
    carriedPickable = pk; pk.carried = true; pk.hitDone = false;
    scene.attach(pk.obj); // bins live inside house groups — bring this one into the world
    if (pk.col) pk.col.disabled = true;
    thump(0.15);
    showMsg(`Picked up the ${pk.kind} — J to throw it`, 1400);
  }
}
function updatePickables(dt) {
  for (const pk of pickables) {
    if (pk.carried) {
      const gp = playerPerson.group.position;
      const ry = playerPerson.group.rotation.y;
      pk.obj.position.set(gp.x + Math.sin(ry) * 0.75, gp.y + 1.0, gp.z + Math.cos(ry) * 0.75);
      pk.obj.rotation.set(0, ry, 0);
      if (pk.col) { pk.col.x = pk.obj.position.x; pk.col.z = pk.obj.position.z; pk.col.disabled = true; }
    } else if (pk.flying) {
      pk.vel.y -= 14 * dt;
      pk.obj.position.addScaledVector(pk.vel, dt);
      pk.obj.rotation.x += 8 * dt; pk.obj.rotation.z += 3 * dt;
      // a thrown can/cone/ball that hits someone is lethal; hitting a car dents it (+5%)
      if (!pk.hitDone) {
        for (const ped of pedestrians) {
          if (ped.dead) continue;
          if (Math.hypot(ped.group.position.x - pk.obj.position.x, ped.group.position.z - pk.obj.position.z) < 1.0 && pk.obj.position.y < 2.2) {
            ped.dead = true; ped.knocked = 999;
            pk.hitDone = true; pk.vel.multiplyScalar(0.3);
            thump(0.4); noiseBurst(0.15, 0.3, 800);
            showMsg(`💀 You killed a pedestrian with a ${pk.kind}!`, 2200);
            break;
          }
        }
        if (!pk.hitDone) {
          for (const off of officers) { // a thrown prop kills an officer too
            if (off.dead || off.state === 'inCar') continue;
            if (Math.hypot(off.group.position.x - pk.obj.position.x, off.group.position.z - pk.obj.position.z) < 1.0 && pk.obj.position.y < 2.2) {
              killOfficer(off);
              pk.hitDone = true; pk.vel.multiplyScalar(0.3);
              thump(0.4); noiseBurst(0.15, 0.3, 800);
              showMsg(`💀 You killed a police officer with a ${pk.kind}!`, 2200);
              break;
            }
          }
        }
      }
      if (!pk.hitDone) {
        for (const v of allVehicles) {
          if (v.exploded) continue;
          const rr = v.isPlane ? 5 : 2.6;
          if (Math.hypot(v.group.position.x - pk.obj.position.x, v.group.position.z - pk.obj.position.z) < rr && pk.obj.position.y < 2.4) {
            v.damage = clamp(v.damage + 5, 0, 100);
            pk.hitDone = true; pk.vel.multiplyScalar(0.25); pk.vel.y = Math.min(pk.vel.y, 1);
            const sp2 = v.group.position.clone(); sp2.y = 1.1; sparks(sp2, 8);
            noiseBurst(0.15, 0.3, 1800); thump(0.25);
            showMsg(`👊 Hit the ${carLabel(v)}! +5% damage`, 1400);
            break;
          }
        }
      }
      if (pk.obj.position.y <= pk.landY) {
        pk.obj.position.y = pk.landY;
        pk.flying = false; pk.vel.set(0, 0, 0);
        pk.obj.rotation.set(Math.random() < 0.35 ? Math.PI * 0.9 : 0, Math.random() * 6.28, Math.random() < 0.35 ? 0.4 : 0);
        pk.x = pk.obj.position.x; pk.z = pk.obj.position.z;
        if (pk.col) { pk.col.x = pk.x; pk.col.z = pk.z; pk.col.disabled = false; }
        noiseBurst(0.12, 0.25, 700); thump(0.2);
      }
    }
  }
}

/* ---------- F: punch (on foot) ---------- */
function doPunch() {
  const now = performance.now() / 1000;
  if (now - (doPunch._last || 0) < 0.3) return;
  doPunch._last = now;
  punchT = 0.28;
  const gp = playerPerson.group.position;
  const ry = playerPerson.group.rotation.y;
  const fwdX = Math.sin(ry), fwdZ = Math.cos(ry); // direction you're facing
  noiseBurst(0.08, 0.1, 2600); // whoosh
  // police officers in front of you DIE from one punch (and their cruiser is left for the taking)
  for (const off of officers) {
    if (off.state === 'inCar' || off.dead) continue;
    const dx = off.group.position.x - gp.x, dz = off.group.position.z - gp.z;
    if (Math.hypot(dx, dz) < 2.1 && dx * fwdX + dz * fwdZ > 0.2) {
      killOfficer(off);
      thump(0.5); noiseBurst(0.15, 0.3, 900); shake = Math.max(shake, 0.25);
      showMsg('💀 You punched the police officer — he dies! Press E to steal his cruiser!', 2000);
      return;
    }
  }
  // pedestrians in front of you go down
  for (const ped of pedestrians) {
    const dx = ped.group.position.x - gp.x, dz = ped.group.position.z - gp.z;
    if (Math.hypot(dx, dz) < 2.1 && dx * fwdX + dz * fwdZ > 0.2 && ped.knocked <= 0) {
      ped.knocked = 2.5;
      window.__schoolEvent = 'punch';
      thump(0.3);
      showMsg('👊 You punched a pedestrian!', 1400);
      return;
    }
  }
  // cars get dented
  if (nearCar) {
    const dx = nearCar.group.position.x - gp.x, dz = nearCar.group.position.z - gp.z;
    if (Math.hypot(dx, dz) < 3.6 && dx * fwdX + dz * fwdZ > -0.5) {
      nearCar.damage = clamp(nearCar.damage + 3, 0, 100);
      window.__schoolEvent = 'punch';
      const sp = nearCar.group.position.clone(); sp.y = 1.1;
      sparks(sp, 10);
      noiseBurst(0.15, 0.3, 1800); thump(0.25);
      shake = Math.max(shake, 0.15);
      showMsg(`👊 You dented the ${carLabel(nearCar)}!`, 1300);
      return;
    }
  }
  // jail window bars (any jail): smash them with F to escape
  for (const j of jails) {
    const W = j.window;
    if (!W || W.broken) continue;
    const jw = W.pos;
    const dxj = jw.x - gp.x, dzj = jw.z - gp.z;
    if (Math.hypot(dxj, dzj) < 2.4 && dxj * fwdX + dzj * fwdZ > 0.3) {
      W.hp--;
      const jp = jw.clone(); jp.y = 1.5;
      sparks(jp, 10);
      noiseBurst(0.18, 0.35, 2400); thump(0.3);
      if (W.hp <= 0) breakJailWindow(W);
      else showMsg(`🔨 The bars bend… ${W.hp} more hit${W.hp === 1 ? '' : 's'}!`, 1300);
      return;
    }
  }
  // walls / trees / furniture in front: ouch
  const ax = gp.x + fwdX * 1.2, az = gp.z + fwdZ * 1.2;
  const hitWall = houseBounds.some(b => ax > b.minX && ax < b.maxX && az > b.minZ && az < b.maxZ) ||
    circleColliders.some(c => Math.hypot(ax - c.x, az - c.z) < c.r + 0.35);
  if (hitWall) {
    window.__schoolEvent = 'punch'; // punching a cone/wall counts for the school punch lesson
    thump(0.35);
    showMsg('👊 Ouch — solid!', 1100);
  }
}

/* ---------- YOU LOST screen ---------- */
function showGameOver() {
  if (!$('gameover').classList.contains('hidden')) return;
  $('goReason').textContent = gameOverReason || '💥 You were too close to the explosion!';
  $('gameover').classList.remove('hidden');
  if (engineGain) engineGain.gain.value = 0;
  $('againBtn').focus();
}
function respawnAtHome() {
  restoreBridges(); // collapsed bridges are rebuilt for a fresh start
  playerCar.damage = 0; playerCar.exploded = false; playerCar.fuse = 0; playerCar.fuel = 100; playerCar.engineOn = true;
  bombStock = 5;
  if (schoolMode) { schoolMode = false; $('schoolCard').classList.add('hidden'); }
  if (towing) { const towObj = towing.boatTow ? towing.tug : towing.truck; if (towObj) scene.remove(towObj.group); towing = null; }
  for (const lot of houseLots) {
    if (!lot.destroyed) continue;
    lot.destroyed = false; lot.bounds.destroyed = false;
    lot.group.visible = true;
    if (lot.rubble) { scene.remove(lot.rubble); lot.rubble = null; }
    lot.wallCols.forEach(c => c.disabled = false);
    lot.furnCols.forEach(c => c.disabled = false);
  }
  if (playerCar.paintMat) playerCar.paintMat.color.set(0x9e2b25);
  playerCar.group.scale.set(1, 1, 1);
  playerCar.group.position.set(HOME_SPAWN.x, 0, HOME_SPAWN.z);
  playerCar.heading = HOME_SPAWN.heading;
  playerCar.group.rotation.x = 0; playerCar.group.rotation.z = 0;
  playerCar.group.rotation.y = HOME_SPAWN.heading;
  playerCar.vel.set(0, 0, 0);
  currentCar = playerCar;
  driving = true;
  playerPerson.group.visible = false;
  playerPerson.group.position.set(homeLot.door.x, 0, homeLot.door.z + 1.5);
  camMode = 0; camYaw = HOME_SPAWN.heading; camYawOff = 0; camFrontYaw = HOME_SPAWN.heading;
  clearPoliceChase(false);
  for (const ped of pedestrians) { ped.dead = false; ped.knocked = 0; ped.group.rotation.x = 0; }
  for (const off of officers) { off.dead = false; off.state = 'inCar'; off.group.visible = false; off.group.rotation.x = 0; off.car._arrestParked = false; }
  $('gameover').classList.add('hidden');
  showMsg('🏠 Back home in your driveway — fresh start!', 2400);
  canvas.focus();
}

/* ---------- vehicles can't merge into each other ---------- */
function vehicleCircle(car, front) {
  const off = (car.isPlane ? 3.6 : car.spec.len * 0.28) * (front ? 1 : -1);
  return {
    x: car.group.position.x + Math.sin(car.heading) * off,
    z: car.group.position.z + Math.cos(car.heading) * off,
    r: car.isPlane ? 1.6 : Math.max(car.spec.wid * 0.62, 1.05),
  };
}
function separateVehicles() {
  const movable = new Set(trafficCars);
  for (let i = 0; i < allVehicles.length; i++) {
    for (let j = i + 1; j < allVehicles.length; j++) {
      const a = allVehicles[i], b = allVehicles[j];
      if (driving && (a === currentCar || b === currentCar)) continue; // driving code handles your collisions (with damage)
      if ((a.isPlane && a.group.position.y > 4) || (b.isPlane && b.group.position.y > 4)) continue; // flying over cars
      const aMove = movable.has(a) && !a.exploded ? 1 : 0;
      const bMove = movable.has(b) && !b.exploded ? 1 : 0;
      const totalW = aMove + bMove;
      if (!totalW) continue; // two parked vehicles never move
      for (const fa of [1, -1]) for (const fb of [1, -1]) {
        const ca = vehicleCircle(a, fa > 0), cb = vehicleCircle(b, fb > 0);
        const dx = cb.x - ca.x, dz = cb.z - ca.z;
        const d = Math.hypot(dx, dz), min = ca.r + cb.r;
        if (d < min && d > 0.001) {
          const overlap = min - d, nx = dx / d, nz = dz / d;
          if (aMove) { a.group.position.x -= nx * overlap * (aMove / totalW); a.group.position.z -= nz * overlap * (aMove / totalW); }
          if (bMove) { b.group.position.x += nx * overlap * (bMove / totalW); b.group.position.z += nz * overlap * (bMove / totalW); }
        }
      }
    }
  }
}

/* ---------- tow truck (🛻 button or N): comes to you, hauls your car to the nearest gas station ---------- */
let towing = null;
function spawnTowTruck(x, z, heading) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xe06a1e, roughness: 0.45, metalness: 0.4 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 0.7, metalness: 0.4 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 });
  g.add(box(2.3, 1.5, 2.2, paint, 0, 1.45, 3.4)); // cab
  g.add(box(2.2, 0.9, 1.6, paint, 0, 1.0, 5.2)); // hood
  const shieldT = box(2.0, 0.9, 0.08, glassM, 0, 1.85, 4.45, false); shieldT.rotation.x = -0.15; g.add(shieldT);
  g.add(box(2.5, 0.25, 7.5, darkM, 0, 1.05, -1.2)); // flatbed
  g.add(box(2.5, 0.5, 0.15, darkM, 0, 1.35, -4.9, false)); // bed end rail
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 8), darkM);
  stack.position.set(0.95, 2.6, 2.6); g.add(stack);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xd87820, emissive: 0xff8c1a, emissiveIntensity: 0.4, roughness: 0.5 });
  g.add(box(0.55, 0.24, 0.32, beaconMat, 0, 2.35, 3.4, false));
  const wheels = [];
  const tyreM = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.95 });
  const hubM = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 0.8 });
  for (const [wx, wz] of [[-1.05, 4.6], [1.05, 4.6], [-1.05, -2.8], [1.05, -2.8], [-1.05, -4.2], [1.05, -4.2]]) {
    const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.35, 14), tyreM);
    wm.rotation.z = Math.PI / 2; wm.position.set(wx, 0.52, wz); wm.castShadow = true; g.add(wm); wheels.push(wm);
    const hm = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.38, 10), hubM);
    hm.rotation.z = Math.PI / 2; hm.position.set(wx, 0.52, wz); g.add(hm);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, 0, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = heading;
  scene.add(g);
  return { group: g, heading, wheels, beaconMat, _spd: 0 };
}
function bedWorld(truck) {
  return new THREE.Vector3(0, 1.35, -3.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), truck.heading).add(truck.group.position);
}
function towSamplePoints(truck) { // the flatbed is ~11m long: collide with the WHOLE footprint, not just the centre
  const hx = Math.sin(truck.heading), hz = Math.cos(truck.heading), rx = hz, rz = -hx;
  const pts = [];
  for (const a of [-4.6, 0, 4.8]) for (const b of [-1, 1]) pts.push({ dx: hx * a + rx * b, dz: hz * a + rz * b });
  return pts;
}
function towCollide(truck) {
  const pos = truck.group.position;
  collideHouses(pos, { x: 0, z: 0 }, 0.5, towSamplePoints(truck));
  for (const s of towSamplePoints(truck)) {
    for (const c of circleColliders) {
      if (c.disabled) continue;
      const px = pos.x + s.dx, pz = pos.z + s.dz;
      const dx = px - c.x, dz = pz - c.z, min = c.r + 0.9, d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) { const d = Math.sqrt(d2); pos.x += (c.x + dx / d * min) - px; pos.z += (c.z + dz / d * min) - pz; }
    }
  }
  clampToCountry(pos); pos.y = 0;
}
function driveTowTruckToward(truck, target, dt, maxSpeed, slowAtEnd = true, excludeCar = null, state = null) {
  const pos = truck.group.position;
  const dx = target.x - pos.x, dz = target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  // stuck detection: barely moving with a clear road ahead? reverse out, then try again (never reverse into traffic)
  if (state) {
    const fx0 = Math.sin(truck.heading), fz0 = Math.cos(truck.heading), rx0 = fz0, rz0 = -fx0;
    let blockedAhead = false;
    for (const v of allVehicles) {
      if (v === excludeCar || v.exploded || v.group.position.y > 2) continue;
      const vx = v.group.position.x - pos.x, vz = v.group.position.z - pos.z;
      const ah = vx * fx0 + vz * fz0, lt = vx * rx0 + vz * rz0;
      if (ah > -2 && ah < 10 && Math.abs(lt) < 3.4) { blockedAhead = true; break; }
    }
    if (!blockedAhead && (truck._spd || 0) < 0.8 && dist > 3) state._stuckT = (state._stuckT || 0) + dt; else state._stuckT = 0;
    if (state._stuckT > 2.5 && !state._unstick) { state._unstick = 1.1; state._stuckT = 0; }
    if (state._unstick > 0) {
      let blockedBehind = false;
      for (const v of allVehicles) {
        if (v === excludeCar || v.exploded || v.group.position.y > 2) continue;
        const vx = v.group.position.x - pos.x, vz = v.group.position.z - pos.z;
        const ah = vx * fx0 + vz * fz0, lt = vx * rx0 + vz * rz0;
        if (ah > -9 && ah < 0 && Math.abs(lt) < 3.2) { blockedBehind = true; break; }
      }
      if (blockedBehind) state._unstick = 0; // someone's right behind us: just wait instead of reversing into them
      else {
        state._unstick -= dt;
        pos.x -= fx0 * 3.2 * dt;
        pos.z -= fz0 * 3.2 * dt;
        pos.y = 0;
        truck.group.rotation.y = truck.heading;
        for (const w of truck.wheels) w.rotation.x -= 3.2 * dt / 0.52;
        towCollide(truck);
        return dist;
      }
    }
  }
  let desired = Math.atan2(dx, dz);
  const fwdX = Math.sin(truck.heading), fwdZ = Math.cos(truck.heading);
  const rightX = fwdZ, rightZ = -fwdX;
  let speedCap = maxSpeed;
  let obsLat = 0, obsDist = 1e9;
  // look ahead with SEVEN probes (centre + both sides, near + far): houses, street furniture
  for (const [pd, pl] of [[5, 0], [9, 0], [13, 0], [9, -3], [9, 3], [13, -3], [13, 3]]) {
    const px = pos.x + fwdX * pd + rightX * pl, pz = pos.z + fwdZ * pd + rightZ * pl;
    let hit = false;
    for (const b of houseBounds) {
      if (b.destroyed) continue;
      if (px > b.minX - 2 && px < b.maxX + 2 && pz > b.minZ - 2 && pz < b.maxZ + 2) { hit = true; break; }
    }
    if (!hit) for (const c of circleColliders) {
      if (c.disabled) continue;
      if (Math.hypot(px - c.x, pz - c.z) < c.r + 1.6) { hit = true; break; }
    }
    if (hit && pd < obsDist) { obsDist = pd; obsLat = pl; }
  }
  // vehicles: follow at a safe gap behind same-direction traffic; ease around or stop for anything else
  for (const v of allVehicles) {
    if (v === excludeCar || v.exploded || v.group.position.y > 2) continue;
    const vp = v.group.position;
    const vx = vp.x - pos.x, vz = vp.z - pos.z;
    const ahead = vx * fwdX + vz * fwdZ, lat = vx * rightX + vz * rightZ;
    const vRad = ((v.spec.len || 4.5) + (v.spec.wid || 1.9)) * 0.36;
    if (!(ahead > -vRad && ahead < 16 && Math.abs(lat) < 3.2 + vRad * 0.4)) continue;
    const sameDir = Math.cos(((v.heading - truck.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 0.6;
    if (sameDir && ahead > 0) {
      speedCap = Math.min(speedCap, clamp((ahead - vRad - 5) * 1.3, 0, maxSpeed)); // keep a safe following gap
      if (Math.abs(lat) > 2.1 && ahead < 11 && ahead < obsDist) { obsDist = ahead; obsLat = lat; } // straddling our lane: nudge around
    } else if (ahead > -2) {
      if (ahead < 9 && Math.abs(lat) < 3.1 && ahead < obsDist) { obsDist = Math.max(ahead, 1); obsLat = lat; }
      if (ahead < 5 && Math.abs(lat) < 2.5) speedCap = 0; // blocking us head-on/too close: stop and wait, don't plough in
    }
  }
  // pedestrians (everyone on foot): slow right down well before them
  const stopForPed = (px, pz) => {
    const vx = px - pos.x, vz = pz - pos.z;
    const ahead = vx * fwdX + vz * fwdZ, lat = vx * rightX + vz * rightZ;
    if (ahead > 0 && ahead < 10 && Math.abs(lat) < 2.1) speedCap = Math.min(speedCap, clamp((ahead - 3.5) * 1.5, 0, maxSpeed));
  };
  for (const ped of pedestrians) { if (!ped.dead && ped.state !== 'inCar') stopForPed(ped.group.position.x, ped.group.position.z); }
  for (const off of officers) { if (off.state !== 'inCar' && !off.dead) stopForPed(off.group.position.x, off.group.position.z); }
  if (!driving) stopForPed(playerPerson.group.position.x, playerPerson.group.position.z);
  // steer gently away from whichever side the obstacle is on; dead ahead = slow almost to a stop
  let bias = 0;
  if (obsDist < 1e8) {
    if (obsLat > 0.8) bias = -0.5; else if (obsLat < -0.8) bias = 0.5;
    if (obsDist < 6) bias *= 1.5;
    if (Math.abs(obsLat) <= 0.8) speedCap = Math.min(speedCap, clamp((obsDist - 4) * 1.3, 0, maxSpeed));
  }
  desired += bias;
  truck.heading = angleLerp(truck.heading, desired, 1 - Math.exp(-2.3 * dt));
  let sp = slowAtEnd ? Math.min(speedCap, Math.max(2.5, dist * 0.9)) : speedCap;
  const adiff = Math.abs(((desired - truck.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  sp *= clamp(1 - adiff * 0.55, 0.25, 1); // slow right down for corners and avoidance swerves
  if (bias !== 0) sp *= 0.65;
  { // brake firmly, accelerate gently — it's carrying a whole car
    const cur = truck._spd || 0;
    truck._spd = lerp(cur, sp, 1 - Math.exp(-(sp < cur ? 3.4 : 1.1) * dt));
  }
  pos.x += Math.sin(truck.heading) * truck._spd * dt;
  pos.z += Math.cos(truck.heading) * truck._spd * dt;
  pos.y = 0;
  truck.group.rotation.y = truck.heading;
  for (const w of truck.wheels) w.rotation.x += truck._spd * dt / 0.52;
  towCollide(truck);
  return dist;
}
/* A* pathfinding across the grass between houses (no more going all the way around the blocks!):
   every house footprint, tree/pole and deep water is an obstacle; the shortest clear path wins. */
function towBlockedAt(x, z, inf) {
  for (const b of houseBounds) {
    if (b.destroyed) continue;
    if (x > b.minX - inf && x < b.maxX + inf && z > b.minZ - inf && z < b.maxZ + inf) return true;
  }
  for (const c of circleColliders) {
    if (c.disabled) continue;
    if (Math.hypot(x - c.x, z - c.z) < c.r + inf * 0.8) return true;
  }
  return waterDepth(x, z) > 1.4; // shallows are passable (costly), deep water is not — bridges/platform are dry
}
function towSegmentClear(a, b) {
  const len = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(len / 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (towBlockedAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 2.0)) return false;
  }
  return true;
}
function towGridRoute(from, to) {
  const CS = 4, PAD = 40;
  let x0 = Math.max(-336, Math.floor((Math.min(from.x, to.x) - PAD) / CS) * CS);
  let x1 = Math.min(1016, Math.ceil((Math.max(from.x, to.x) + PAD) / CS) * CS);
  let z0 = Math.max(-336, Math.floor((Math.min(from.z, to.z) - PAD) / CS) * CS);
  let z1 = Math.min(336, Math.ceil((Math.max(from.z, to.z) + PAD) / CS) * CS);
  const nx = Math.round((x1 - x0) / CS) + 1, nz = Math.round((z1 - z0) / CS) + 1;
  if (nx * nz > 120000) return null;
  const si = clamp(Math.round((from.x - x0) / CS), 0, nx - 1), sj = clamp(Math.round((from.z - z0) / CS), 0, nz - 1);
  const gi = clamp(Math.round((to.x - x0) / CS), 0, nx - 1), gj = clamp(Math.round((to.z - z0) / CS), 0, nz - 1);
  const N = nx * nz, idx = (i, j) => j * nx + i;
  const blocked = new Uint8Array(N), wcost = new Float32Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * CS, z = z0 + j * CS;
    blocked[idx(i, j)] = towBlockedAt(x, z, 2.4) ? 1 : 0;
    const wd = waterDepth(x, z);
    wcost[idx(i, j)] = wd > 0.05 ? 1 + wd * 2.5 : 1; // prefer dry land, wade only if needed
  }
  blocked[idx(si, sj)] = 0; blocked[idx(gi, gj)] = 0; // start/goal always usable
  const dist = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const H = (i, j) => Math.hypot(i - gi, j - gj);
  const heapI = [], heapJ = [], heapF = [];
  const hpush = (i, j, f) => {
    heapI.push(i); heapJ.push(j); heapF.push(f);
    let c = heapI.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heapF[p] <= heapF[c]) break; [heapF[p], heapF[c]] = [heapF[c], heapF[p]]; [heapI[p], heapI[c]] = [heapI[c], heapI[p]]; [heapJ[p], heapJ[c]] = [heapJ[c], heapJ[p]]; c = p; }
  };
  const hpop = () => {
    const ti = heapI[0], tj = heapJ[0];
    const li = heapI.pop(), lj = heapJ.pop(), lf = heapF.pop();
    if (heapI.length) {
      heapI[0] = li; heapJ[0] = lj; heapF[0] = lf;
      let c = 0;
      for (;;) {
        let l = 2 * c + 1, r = l + 1, m = c;
        if (l < heapF.length && heapF[l] < heapF[m]) m = l;
        if (r < heapF.length && heapF[r] < heapF[m]) m = r;
        if (m === c) break;
        [heapF[m], heapF[c]] = [heapF[c], heapF[m]]; [heapI[m], heapI[c]] = [heapI[c], heapI[m]]; [heapJ[m], heapJ[c]] = [heapJ[c], heapJ[m]];
        c = m;
      }
    }
    return [ti, tj];
  };
  const start = idx(si, sj), goal = idx(gi, gj);
  dist[start] = 0; hpush(si, sj, H(si, sj));
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false;
  while (heapI.length) {
    const [i, j] = hpop(), cur = idx(i, j);
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    for (const [di, dj, dc] of DIRS) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const ni = idx(ii, jj);
      if (blocked[ni] || closed[ni]) continue;
      if (di !== 0 && dj !== 0 && (blocked[idx(i + di, j)] || blocked[idx(i, j + dj)])) continue; // no cutting corners through houses
      const nd = dist[cur] + dc * wcost[ni];
      if (nd < dist[ni]) { dist[ni] = nd; came[ni] = cur; hpush(ii, jj, nd + H(ii, jj)); }
    }
  }
  if (!found) return null;
  const cells = [];
  for (let c = goal; c !== -1; c = came[c]) {
    cells.push({ x: x0 + (c % nx) * CS, z: z0 + Math.floor(c / nx) * CS });
    if (c === start) break;
  }
  cells.reverse();
  const pts = [{ x: from.x, z: from.z }, ...cells, { x: to.x, z: to.z }];
  // smooth: skip ahead wherever a straight line is clear (cuts across the grass between houses)
  const smooth = [pts[0]];
  let ci = 0;
  while (ci < pts.length - 1) {
    let nj = pts.length - 1;
    while (nj > ci + 1 && !towSegmentClear(pts[ci], pts[nj])) nj--;
    smooth.push(pts[nj]);
    ci = nj;
  }
  return smooth.slice(1);
}
function towRoute(from, to) {
  const planned = towGridRoute(from, to);
  if (planned && planned.length) return planned; // direct smart route between the houses
  const ox = regionOx(from.x); // fallback: the old road route
  const isWater = ox === WATER_CX;
  const xLines = isWater ? [-90, -30, 30, 90].map(r => ox + r) : ox ? [-60, 0, 60].map(r => ox + r) : ROADS;
  const zLines = isWater ? [-90, -30, 30, 90].map(r => WATER_CZ + r) : ox ? [-60, 0, 60] : ROADS;
  const nearestTo = p => {
    let best = { x: xLines[0], z: zLines[0] }, bd = 1e9;
    for (const ix of xLines) for (const iz of zLines) {
      const d = Math.hypot(p.x - ix, p.z - iz);
      if (d < bd) { bd = d; best = { x: ix, z: iz }; }
    }
    return best;
  };
  const a = nearestTo(from), b = nearestTo(to);
  const raw = [a, { x: b.x, z: a.z }, b, { x: to.x, z: to.z }];
  // drive on the correct side of the road (3.4m right of the centreline, like the traffic lanes)
  // instead of down the middle into oncoming cars; the final point stays exact
  let prev = { x: from.x, z: from.z };
  return raw.map((p, i) => {
    if (i === raw.length - 1) return p;
    const dx = p.x - prev.x, dz = p.z - prev.z, L = Math.hypot(dx, dz) || 1;
    const q = { x: p.x + (dz / L) * 3.4, z: p.z - (dx / L) * 3.4 }; // right vector = (hz, -hx)
    prev = { x: p.x, z: p.z };
    return q;
  });
}
/* ---------- water tow: a little tugboat that rescues stranded boats to the nearest boat fuel dock ---------- */
function spawnTowBoat(x, z, heading) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xe06a1e, roughness: 0.5, metalness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.7 });
  g.add(box(2.6, 1.2, 7.2, paint, 0, 0.15, 0)); // hull
  g.add(box(2.2, 0.5, 6.4, M.darkMetal, 0, 0.85, 0, false)); // deck
  g.add(box(1.9, 1.5, 2.2, white, 0, 1.7, 1.6)); // wheelhouse
  g.add(box(1.9, 0.7, 0.1, new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 }), 0, 2.0, 2.75, false));
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 8), M.darkMetal);
  stack.position.set(0.7, 2.2, 0.4); g.add(stack);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xd87820, emissive: 0xff8c1a, emissiveIntensity: 0.4 });
  g.add(box(0.5, 0.28, 0.3, beaconMat, 0, 2.6, 1.6, false));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, -0.45, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = heading;
  scene.add(g);
  return { group: g, heading, wheels: [], beaconMat, _spd: 0 };
}
function driveTugToward(tug, target, dt, maxSpeed) {
  const pos = tug.group.position;
  const dx = target.x - pos.x, dz = target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  tug.heading = angleLerp(tug.heading, Math.atan2(dx, dz), 1 - Math.exp(-1.8 * dt));
  let sp = Math.min(maxSpeed, Math.max(1.5, dist * 0.8));
  const cur = tug._spd || 0;
  tug._spd = lerp(cur, sp, 1 - Math.exp(-(sp < cur ? 2.5 : 0.9) * dt));
  pos.x += Math.sin(tug.heading) * tug._spd * dt;
  pos.z += Math.cos(tug.heading) * tug._spd * dt;
  pos.y = -0.45 + Math.sin(elapsed * 2) * 0.07;
  tug.group.rotation.y = tug.heading;
  tug.group.rotation.z = Math.sin(elapsed * 1.7) * 0.03;
  tug.group.rotation.x = Math.sin(elapsed * 1.3) * 0.02;
  if (tug._spd > 4 && Math.random() < dt * 16) {
    const wp = pos.clone(); wp.y = 0.05;
    wp.x -= Math.sin(tug.heading) * 4; wp.z -= Math.cos(tug.heading) * 4;
    puff(wp, 0xeef6fa, rand(0.8, 1.3), rand(0.6, 1.1), new THREE.Vector3(rand(-0.5, 0.5), 0.3, rand(-0.5, 0.5)));
  }
  clampToCountry(pos); pos.y = -0.45 + Math.sin(elapsed * 2) * 0.07;
  return dist;
}
function updateBoatTow(T, dt) {
  const boat = T.car, tug = T.tug;
  T.towT += dt;
  boat.vel.set(0, 0, 0);
  playerPerson.group.position.copy(boat.group.position);
  if (tug.beaconMat) tug.beaconMat.emissiveIntensity = Math.sin(elapsed * 10) > 0 ? 2.4 : 0.2;
  if (T.towT > 80) { // failsafe: just get the boat fuelled at the dock
    boat.group.position.set(T.dock.x, -0.45, T.dock.z + 6);
    boat.fuel = 100; T.phase = 'leave'; T.towT = 0;
    showMsg('⛽ Your boat is at the fuel dock — tank full!', 2600);
  }
  if (T.phase === 'arrive') {
    const d = driveTugToward(tug, boat.group.position, dt, 15);
    if (d < 6) {
      T.phase = 'tow';
      showMsg('🚤 Rope attached — towing your boat to the fuel dock…', 2400);
      hornSound();
    }
  } else if (T.phase === 'tow') {
    const d = driveTugToward(tug, T.dock, dt, 9);
    const behind = tug.group.position.clone();
    behind.x -= Math.sin(tug.heading) * 10; behind.z -= Math.cos(tug.heading) * 10; behind.y = -0.45 + Math.sin(elapsed * 1.6 + 1) * 0.07;
    boat.group.position.lerp(behind, 1 - Math.exp(-3 * dt));
    boat.heading = tug.heading; boat.group.rotation.y = tug.heading;
    if (d < 5) {
      boat.fuel = 100;
      showMsg('⛽ Delivered to the boat fuel dock — tank full!', 2800);
      doorSound();
      T.phase = 'leave'; T.towT = 0;
    }
  } else if (T.phase === 'leave') {
    const bp = boat.group.position.clone();
    boat.group.position.y = -0.45 + Math.sin(elapsed * 1.6 + 1) * 0.07;
    const away = tug.group.position.clone().add(new THREE.Vector3(Math.sin(tug.heading), 0, Math.cos(tug.heading)).multiplyScalar(45));
    driveTugToward(tug, away, dt, 13);
    T.towT += dt;
    if (T.towT > 16 || tug.group.position.distanceTo(bp) > 48) { scene.remove(tug.group); towing = null; }
  }
}
function requestTow() {
  if (towing) { showMsg('🛻 The tow truck is already on its way!'); return; }
  if (driving && currentCar.isBoat) { // 🚤 boats get the water tow instead
    const boat = currentCar;
    let bestDock = boatFuelDocks[0], bd = 1e9;
    for (const d of boatFuelDocks) { const dd = Math.hypot(d.x - boat.group.position.x, d.z - boat.group.position.z); if (dd < bd) { bd = dd; bestDock = d; } }
    const tug = spawnTowBoat(bestDock.x, bestDock.z, Math.atan2(boat.group.position.x - bestDock.x, boat.group.position.z - bestDock.z));
    towing = { boatTow: true, tug, car: boat, dock: bestDock, phase: 'arrive', towT: 0 };
    driving = false; playerPerson.group.visible = false; boat.engineOn = false; boat.vel.set(0, 0, 0);
    showMsg('🚤 Water tow requested — the tugboat is coming to fetch your boat!', 2400);
    hornSound();
    return;
  }
  const car = driving ? currentCar : (nearCar || currentCar);
  let best = null, bd = 1e9;
  for (const s of gasStations) { const d = Math.hypot(s.x - car.group.position.x, s.z - car.group.position.z); if (d < bd) { bd = d; best = s; } }
  const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
  const spawnPos = car.group.position.clone().addScaledVector(fwd, -16); spawnPos.y = 0; clampToCountry(spawnPos);
  const truck = spawnTowTruck(spawnPos.x, spawnPos.z, car.heading);
  const hitchPos0 = car.group.position.clone().addScaledVector(fwd, -7.5);
  const approachPos = hitchPos0.clone().addScaledVector(fwd, -7);
  const arriveRoute = towRoute(truck.group.position, { x: approachPos.x, z: approachPos.z });
  arriveRoute.push({ x: hitchPos0.x, z: hitchPos0.z });
  towing = { truck, car, phase: 'arrive', station: best, attachT: 0, drivingToStation: false, route: towRoute(truck.group.position, { x: best.x + 2, z: best.z + 4 }), wp: 0, haulT: 0, arriveRoute, wpA: 0 };
  if (driving) { driving = false; playerPerson.group.visible = false; car.engineOn = false; }
  car.vel.set(0, 0, 0);
  showMsg('🛻 Tow truck requested — hang tight!', 2200);
  hornSound();
}
function updateTow(dt) {
  if (!towing) return;
  const T = towing;
  if (T.boatTow) { updateBoatTow(T, dt); return; }
  const car = T.car, truck = T.truck;
  car.vel.set(0, 0, 0);
  playerPerson.group.position.copy(car.group.position); // you ride along inside your car
  if (truck.beaconMat) truck.beaconMat.emissiveIntensity = Math.sin(elapsed * 10) > 0 ? 2.4 : 0.2;
  if (T.phase === 'arrive') {
    T.arriveT = (T.arriveT || 0) + dt;
    const fwdC = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const hitch = car.group.position.clone().addScaledVector(fwdC, -7.5); hitch.y = 0;
    if (T.arriveT > 25) { truck.group.position.copy(hitch); truck.heading = car.heading; truck.group.rotation.y = truck.heading; truck._spd = 0; } // stuck behind a house? just roll up
    const isLastA = T.wpA >= T.arriveRoute.length - 1;
    const wpApt = T.arriveRoute[Math.min(T.wpA, T.arriveRoute.length - 1)];
    const d = driveTowTruckToward(truck, wpApt, dt, 10.5, isLastA, car, T);
    if (d < 3.2 && !isLastA) T.wpA++;
    if (isLastA && d < 1.2) { T.phase = 'haul'; T.attachT = 0; thump(0.3); showMsg('🛻 Hooking up your car...', 1500); }
  } else if (T.phase === 'haul') {
    T.attachT += dt;
    car.group.position.lerp(bedWorld(truck), 1 - Math.exp(-3 * dt));
    car.heading = angleLerp(car.heading, truck.heading, 1 - Math.exp(-3 * dt));
    car.group.rotation.y = car.heading;
    car.group.rotation.x *= Math.exp(-3 * dt); car.group.rotation.z *= Math.exp(-3 * dt);
    if (T.attachT > 1.3 && !T.drivingToStation) { T.drivingToStation = true; showMsg('🛻 Towing you to the gas station...', 2200); hornSound(); }
    if (T.drivingToStation) {
      T.haulT = (T.haulT || 0) + dt;
      const dest = T.route[T.route.length - 1];
      if (T.haulT > 75) { truck.group.position.set(dest.x, 0, dest.z); truck._spd = 0; T.wp = T.route.length - 1; } // truly stuck after a minute+: just roll in
      const wp = T.route[Math.min(T.wp, T.route.length - 1)];
      const d = driveTowTruckToward(truck, wp, dt, 12, T.wp >= T.route.length - 1, car, T);
      car.group.position.copy(bedWorld(truck));
      car.heading = truck.heading; car.group.rotation.y = truck.heading;
      if (d < 3.2 && T.wp < T.route.length - 1) T.wp++;
      if (d < 3 && T.wp >= T.route.length - 1) T.phase = 'done';
    }
  } else if (T.phase === 'done') {
    const dropSpot = new THREE.Vector3(T.station.x + 3.5, 0, T.station.z + 5);
    car.group.position.lerp(dropSpot, 1 - Math.exp(-3 * dt));
    car.heading = angleLerp(car.heading, truck.heading, 1 - Math.exp(-3 * dt));
    car.group.rotation.y = car.heading;
    car.group.rotation.x *= Math.exp(-3 * dt); car.group.rotation.z *= Math.exp(-3 * dt);
    if (dropSpot.distanceTo(car.group.position) < 0.7) {
      car.group.position.copy(dropSpot); car.group.position.y = 0;
      car.fuel = 100; car._lowWarned = false; car._fuelOutMsg = false;
      playerPerson.group.position.set(car.group.position.x + 2.4, 0, car.group.position.z + 0.6);
      playerPerson.group.visible = true;
      showMsg('⛽ Delivered to the gas station — tank full!', 2800);
      doorSound();
      T.phase = 'leave'; T._leftAt = truck.group.position.clone();
    }
  } else if (T.phase === 'leave') {
    T.leaveT = (T.leaveT || 0) + dt;
    const away = truck.group.position.clone().add(new THREE.Vector3(Math.sin(truck.heading), 0, Math.cos(truck.heading)).multiplyScalar(40));
    driveTowTruckToward(truck, away, dt, 12, false, car, T);
    if (truck.group.position.distanceTo(T._leftAt) > 45 || T.leaveT > 25) { scene.remove(truck.group); towing = null; }
  }
}

/* ---------- engine on/off (button or T) ---------- */
function toggleEngine() {
  if (!driving) { showMsg('⏻ Get in a vehicle first (E), then toggle the engine'); return; }
  currentCar.engineOn = !currentCar.engineOn;
  if (currentCar.engineOn) {
    doorSound(); initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    showMsg('⏻ Engine ON', 1200);
  } else {
    if (engineGain) engineGain.gain.value = 0;
    showMsg('⏻ Engine OFF — you\'ll coast to a stop', 1400);
  }
}

/* ---------- enter / exit ---------- */
function toggleCar() {
  if (driving) {
    const car = currentCar;
    if (car.isPlane && (car.group.position.y > 0.4 || (car._flySpeed || 0) > 2)) {
      showMsg('✈️ Land the airplane first, then get out!'); return;
    }
    if (car.vel.length() > 1.2 && !(car.fuse > 0)) { showMsg('Slow down to get out!'); return; } // fuse lit? jump out at speed!
    // step out on the left side of the car
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
    const exitPos = car.group.position.clone().addScaledVector(right, -2.1).addScaledVector(fwd, 0.4);
    clampToCountry(exitPos);
    playerPerson.group.position.copy(exitPos);
    playerPerson.group.rotation.y = car.heading;
    playerPerson.group.visible = true;
    car.engineOn = false; // key out, engine off
    car.vel.set(0, 0, 0);
    seatbeltOn = false; leftSignal = rightSignal = false;
    driving = false;
    camYaw = car.heading; // on-foot camera sits right behind you, exactly like everywhere else in the world
    camYawOff = 0; camPitch = 0.32; camMode = 0; // normal close behind-you view on foot, in every city
    doorSound();
    showMsg('🚶 On foot — walk to any car and press E to drive it.', 2200);
  } else {
    if (!nearCar) return;
    if (nearCar.exploded) { showMsg('💥 That car is wrecked — hold R next to it to repair it'); return; }
    currentCar = nearCar;
    currentCar.heading = currentCar.group.rotation.y;
    currentCar.engineOn = true; // key turns, engine starts
    seatbeltOn = false; lightsOn = false; leftSignal = rightSignal = false; // buckle up (Y) every time you get in!
    ejectDriver(currentCar); // if someone was sitting in it, they bail out as a pedestrian
    if (currentCar.type === 'police') {
      // stealing a cruiser: dump its officer on foot beside it (dumb officers won't catch you anyway)
      currentCar.chasing = false; currentCar._arrestParked = false; currentCar._chaseSpeed = 0;
      const off = currentCar.officer;
      if (off && off.state === 'inCar') {
        const rightO = new THREE.Vector3(Math.cos(currentCar.heading), 0, -Math.sin(currentCar.heading));
        off.group.position.copy(currentCar.group.position).addScaledVector(rightO, -2.3);
        off.group.position.y = 0; clampToCountry(off.group.position); pushOutOfJail(off.group.position, 0.8);
        off.group.rotation.y = currentCar.heading;
        off.state = 'chase'; off.group.visible = true; off._notice = 0;
        setTimeout(() => showMsg('🚓 You stole the police car! The officer is left standing there!', 2200), 900);
      }
    }
    currentCar._evacT = 0; currentCar._evacTick = 99;
    if (currentCar.isPlane) {
      currentCar.throttle = 0; currentCar.vy = 0; currentCar._flySpeed = 0;
      currentCar._inCountry2 = currentCar.group.position.x > 380;
      currentCar.group.position.y = Math.max(0, currentCar.group.position.y);
    }
    driving = true;
    playerPerson.group.visible = false;
    camMode = 0; camYawOff = 0;
    doorSound();
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    showMsg(currentCar.isPlane
      ? '✈️ Airplane — W/S throttle, A/D turn, Space climb. Fly east across the ocean!'
      : `🚗 Driving the ${carLabel(currentCar)}`, 2200);
  }
  updatePrompt();
}
function updatePrompt() {
  const el = $('prompt');
  if (!started) { el.classList.add('hidden'); return; }
  let text = '';
  if (driving) {
    text = (currentCar.fuse > 0)
      ? `💥 EXPLODING IN ${Math.max(0, Math.ceil(currentCar.fuse))}s — PRESS E TO GET OUT!`
      : (!seatbeltOn && !currentCar.isPlane && !currentCar.isBoat)
      ? '🔒 Seatbelt OFF — press Y to buckle up before driving!'
      : currentCar.isPlane
      ? (currentCar.group.position.y < 0.4
          ? '✈️ Press SPACE — autopilot takes off and flies you to the other island! · E to get out'
          : (currentCar._landing ? '✈️ Landing (autopilot flies the approach)… press SPACE to go around' : (currentCar._nav ? '✈️ Autopilot flying you to your island — just press SPACE when you want to land' : '✈️ Flying — press SPACE to land')))
      : (currentCar.vel.length() < 1.2 ? 'Press E to get out and walk' : '');
  } else if (arrestT > 0.12) {
    text = `🚔 POLICE ARE ARRESTING YOU ${Math.round(arrestT * 100)}% — RUN! (Shift to sprint)`;
  } else if (carriedPickable) {
    text = `Press J to throw the ${carriedPickable.kind}!`;
  } else if (nearDoor) {
    text = nearDoor.doorManual ? 'Press G to close the front door 🚪' : 'Press G to open the front door 🚪';
  } else if (nearPickable) {
    text = `Press J to pick up the ${nearPickable.kind}`;
  } else if (!driving && jailAt(playerPerson.group.position)) {
    const j = jailAt(playerPerson.group.position);
    text = (j.window && j.window.broken)
      ? '🏃 The bars are out — climb out the window (south) and RUN!'
      : '🚔 You\'re in jail! Smash the barred window with F (4 hits) — or throw a bomb (B) at it 💣';
  } else if (!driving && apartmentTowers.some(t => inTowerShaft(t, playerPerson.group.position.x, playerPerson.group.position.z))) {
    const t = apartmentTowers.find(tt => inTowerShaft(tt, playerPerson.group.position.x, playerPerson.group.position.z));
    text = `🛗 Elevator — press G to go ${t.elevToRoof ? 'DOWN' : 'UP'} (stairs are by the east wall)`;
  } else if (!driving && (() => { const t = towerAtPos(playerPerson.group.position.x, playerPerson.group.position.z); return t && playerPerson.group.position.y > t.h - 1.5; })()) {
    text = '🏢 On the roof! Hold U to fire the CANNON down at police cars below 💣';
  } else if (!driving && towerAtPos(playerPerson.group.position.x, playerPerson.group.position.z)) {
    text = '🏢 Inside the apartment tower — stairs by the east wall, elevator (G) on the west';
  } else if (insideHouse) {
    text = '🏠 You\'re inside — mind the furniture!';
  } else if (nearCar) {
    if (nearCar.exploded) {
      text = '💥 Wrecked! Hold R to repair it';
    } else {
      const body = nearCar.damage > 5 ? ` · ${Math.round(nearCar.damage)}% damaged` : '';
      const verb = nearCar.isPlane ? 'fly' : 'drive';
      const atStation = gasStations.some(s => Math.hypot(nearCar.group.position.x - s.x, nearCar.group.position.z - s.z) < 9.5);
      text = `Press E — ${verb} the ${carLabel(nearCar)}${body}` +
        (atStation && (nearCar.fuel ?? 100) < 100 ? ' · ⛽ refueling…'
          : gasStations.some(s => Math.hypot(playerPerson.group.position.x - s.x, playerPerson.group.position.z - s.z) < 12) && (nearCar.fuel ?? 100) < 100 ? ' · drive onto the forecourt to refuel ⛽'
          : nearCar.damage > 0 ? ' · hold R to repair' : '');
    }
  } else {
    text = 'Walk to a car (E) · B/Q bombs 💣';
  }
  if (text) { el.textContent = text; el.classList.remove('hidden'); }
  else el.classList.add('hidden');
}

/* ---------- house doors + interior lights ---------- */
function updateHouseDoors(dt) {
  const fp = driving ? null : playerPerson.group.position;
  const focus = driving ? currentCar.group.position : fp;
  for (const h of houseLots) {
    // only render the furniture when you're near this house (keeps the game fast)
    const fdx = focus.x - h.x, fdz = focus.z - h.z;
    h.interior.visible = fdx * fdx + fdz * fdz < 32 * 32;
    let target = h.doorManual ? 1 : 0; // doors open/close with G
    const cur = h.getDoorOpen();
    if (Math.abs(cur - target) > 0.005) h.setDoorOpen(lerp(cur, target, 1 - Math.exp(-6 * dt)));
    const b = h.bounds;
    const inside = fp && fp.x > b.minX && fp.x < b.maxX && fp.z > b.minZ && fp.z < b.maxZ;
    h.insideLight.intensity = inside ? 16 : 0;
  }
}

/* ---------- camera ---------- */
function updateCamera(dt) {
  if (driving) {
    const car = currentCar;
    const speedAbs = car.isPlane ? (car._flySpeed || 0) : car.vel.length(); // plane speed lives in _flySpeed, not vel
    { // 🏎 speed sensation: the faster the fancy cars go, the wider the view feels (like a real racing camera)
      const fancyCar = car.type === 'supercar' || car.type === 'rocket';
      const targetFov = fancyCar ? 75 + clamp(speedAbs / car.spec.maxSpeed, 0, 1) * 13 : 75;
      if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov = lerp(camera.fov, targetFov, 1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix(); }
    }
    if (camMode === 3) {
      // front view: camera ahead of the car, looking back at its grille/headlights
      camFrontYaw = angleLerp(camFrontYaw, car.heading + camYawOff, 1 - Math.exp(-5 * dt));
      const f = new THREE.Vector3(Math.sin(camFrontYaw), 0, Math.cos(camFrontYaw));
      const desiredF = car.group.position.clone().addScaledVector(f, car.spec.len / 2 + (car.isPlane ? 10 : 6.5));
      desiredF.y = car.group.position.y + 2.0;
      // pull in so the front camera doesn't end up inside a house (e.g. facing one in your driveway)
      const noseF = car.group.position.clone().addScaledVector(f, car.spec.len / 2);
      let foundF = false;
      for (let tt = 1; tt >= 0.02; tt -= 0.06) {
        const px3 = lerp(noseF.x, desiredF.x, tt), pz3 = lerp(noseF.z, desiredF.z, tt);
        const inHouse = houseBounds.some(b => px3 > b.minX - 0.2 && px3 < b.maxX + 0.2 && pz3 > b.minZ - 0.2 && pz3 < b.maxZ + 0.2);
        if (!inHouse) { desiredF.x = px3; desiredF.z = pz3; foundF = true; break; }
      }
      if (!foundF) { desiredF.x = noseF.x; desiredF.z = noseF.z; } // tight spot (driveway): sit on the nose
      camera.position.lerp(desiredF, 1 - Math.exp(-8 * dt));
      if (shake > 0.01) camera.position.x += rand(-shake, shake) * 0.1;
      const lookF = car.group.position.clone(); lookF.y = car.group.position.y + 1.0;
      camera.lookAt(lookF);
      if (speedAbs > 4) camYawOff = lerp(camYawOff, 0, dt * 0.8);
      return;
    }
    // when reversing, swing the camera around so you can see where you're backing up to
    const fwdSpeedC = car.vel.x * Math.sin(car.heading) + car.vel.z * Math.cos(car.heading);
    const reversing = fwdSpeedC < -0.8;
    const targetYaw = car.heading + (reversing ? Math.PI : 0) + camYawOff;
    camYaw = angleLerp(camYaw, targetYaw, 1 - Math.exp(-4.5 * dt));
    let dist = 8.6 + speedAbs * 0.05, height = 3.1;
    if (car.isPlane) { dist = 19 + speedAbs * 0.14; height = 5.2; } // sit well behind the wings, like the car cam
    if (camMode === 1) { dist = car.isPlane ? 30 : 15; height = car.isPlane ? 9 : 6; }
    if (camMode === 2) {
      // hood cam: on the nose, looking forward
      const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
      const p = car.group.position.clone().addScaledVector(fwd, car.spec.len * 0.36);
      p.y = car.group.position.y + (car.isPlane ? 2.7 : 1.35); // plane hood cam sits above the canopy
      camera.position.copy(p);
      const look = p.clone().addScaledVector(fwd, 12); look.y = car.group.position.y + (car.isPlane ? 1.2 : 1.1);
      camera.lookAt(look);
      return;
    }
    const back = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const desired = car.group.position.clone().addScaledVector(back, -dist);
    desired.y = car.group.position.y + height + camPitch * 2;
    // pull the camera in before it enters a house (reversing toward a wall swings it in front of you)
    {
      const cx = car.group.position.x, cz = car.group.position.z;
      for (let tt = 1; tt >= 0.15; tt -= 0.07) {
        const px4 = lerp(cx, desired.x, tt), pz4 = lerp(cz, desired.z, tt);
        const inH = houseBounds.some(b => px4 > b.minX - 0.2 && px4 < b.maxX + 0.2 && pz4 > b.minZ - 0.2 && pz4 < b.maxZ + 0.2);
        if (!inH) { desired.x = px4; desired.z = pz4; break; }
      }
    }
    camera.position.lerp(desired, 1 - Math.exp(-7 * dt));
    if (shake > 0.01) {
      camera.position.x += rand(-shake, shake) * 0.14;
      camera.position.y += rand(-shake, shake) * 0.1;
    }
    const look = car.group.position.clone(); look.y = 1.2;
    camera.lookAt(look);
    // ease the drag offset back behind the car while driving fast
    if (speedAbs > 4) camYawOff = lerp(camYawOff, 0, dt * 0.8);
  } else {
    if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
    const gp = playerPerson.group.position;
    // in any jail: camera sits BEHIND you at head height inside the cell (not up on the roof looking down)
    const jailHere = jailAt(gp);
    const inJail = !!jailHere;
    const dist = camMode === 1 ? 11 : (insideHouse || inJail) ? 3.2 : 6.2;
    const back = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const desired = gp.clone().addScaledVector(back, -dist);
    desired.y = (insideHouse || inJail) ? gp.y + 1.9 : gp.y + 2.6 + camPitch * 4; // stay under the ceiling indoors / in the cell
    clampToCountry(desired); // whole-world clamp — the old home-city-only clamp put the camera hundreds of metres away in the other cities
    if (inJail) {
      const R = jailHere.rect;
      desired.x = clamp(desired.x, R.minX + 0.5, R.maxX - 0.5);
      desired.z = clamp(desired.z, R.minZ + 0.5, R.maxZ - 0.5);
    } else if (insideHouse) {
      // keep the camera inside the room with you
      const b = insideHouse.bounds;
      desired.x = clamp(desired.x, b.minX + 0.45, b.maxX - 0.45);
      desired.z = clamp(desired.z, b.minZ + 0.45, b.maxZ - 0.45);
    } else {
      // pull the camera in before it clips through a house wall
      const headP = new THREE.Vector3(gp.x, desired.y, gp.z);
      let foundP = false;
      for (let tt = 1; tt >= 0.05; tt -= 0.06) {
        const px2 = lerp(headP.x, desired.x, tt), pz2 = lerp(headP.z, desired.z, tt);
        const inside = houseBounds.some(b => px2 > b.minX - 0.25 && px2 < b.maxX + 0.25 && pz2 > b.minZ - 0.25 && pz2 < b.maxZ + 0.25);
        if (!inside) { desired.x = px2; desired.z = pz2; foundP = true; break; }
      }
      if (!foundP) { desired.x = headP.x; desired.z = headP.z; }
    }
    camera.position.lerp(desired, 1 - Math.exp(-9 * dt));
    const look = gp.clone(); look.y = gp.y + 1.5;
    camera.lookAt(look);
  }
}

/* ---------- minimap ---------- */
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const focus0 = driving ? currentCar.group.position : playerPerson.group.position;
  const ox = regionOx(focus0.x);
  const isWater = ox === WATER_CX, oz = isWater ? WATER_CZ : 0;
  const range = ox ? 132 : WORLD;
  const roadSet = isWater ? [-90, -30, 30, 90] : ox ? [-60, 0, 60] : ROADS;
  const S = 160, scale = S / (range * 2 + 10);
  const pxX = x => (x - ox + range + 5) * scale;
  const pxZ = z => (z - oz + range + 5) * scale;
  mm.clearRect(0, 0, S, S);
  mm.fillStyle = isWater ? '#1d5a6e' : ox ? '#8a7a52' : '#3d5a2e'; mm.fillRect(0, 0, S, S);
  mm.fillStyle = '#55585c';
  for (const r of roadSet) { mm.fillRect(pxX(r + ox) - 3, 0, 6, S); mm.fillRect(0, pxZ(r + oz) - 3, S, 6); }
  mm.fillStyle = '#8a7a63';
  for (const h of houseBounds) { if (h.destroyed) continue; mm.fillRect(pxX(h.minX), pxZ(h.minZ), Math.max(2, (h.maxX - h.minX) * scale), Math.max(2, (h.maxZ - h.minZ) * scale)); }
  mm.fillStyle = '#d8d8d8';
  for (const c of parkedCars) { mm.beginPath(); mm.arc(pxX(c.group.position.x), pxZ(c.group.position.z), 1.6, 0, 7); mm.fill(); }
  mm.fillStyle = '#ffb340';
  for (const c of trafficCars) { mm.beginPath(); mm.arc(pxX(c.group.position.x), pxZ(c.group.position.z), 1.8, 0, 7); mm.fill(); }
  const focus = focus0;
  const heading = driving ? currentCar.heading : playerPerson.group.rotation.y;
  mm.save();
  mm.translate(pxX(focus.x), pxZ(focus.z));
  mm.rotate(-heading + Math.PI);
  mm.fillStyle = '#ff4545';
  mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4, 5); mm.lineTo(-4, 5); mm.closePath(); mm.fill();
  mm.restore();
}

/* ---------- HUD ---------- */
function updateHUD(fwdSpeed) {
  if (started && !waterWelcomed && regionOx((driving ? currentCar : playerPerson).group.position.x) === WATER_CX) {
    waterWelcomed = true;
    showMsg('🌊 Welcome to the Water City — a whole city on the ocean! ⛽ Gas station on the platform, dock on the south-west pier!', 4200);
  }
  if (driving) {
    $('speedVal').textContent = Math.round(Math.abs(fwdSpeed) * 3.6);
    $('gearVal').textContent = fwdSpeed < -0.4 ? 'R' : 'D';
    $('modeVal').textContent = '🚗 Driving' + (wanted > 0 ? ' · 🚓 POLICE AFTER YOU!' : '');
    $('carName').textContent = `${carLabel(currentCar)} · ${Math.round(currentCar.damage)}% damaged`;
  } else {
    $('speedVal').textContent = '0';
    $('gearVal').textContent = '🚶';
    $('modeVal').textContent = '🚶 On foot' + (wanted > 0 ? ' · 🚓 POLICE OUTSIDE!' : '');
    $('carName').textContent = nearCar ? `Near: ${carLabel(nearCar)} (${Math.round(nearCar.damage)}% damaged)` : 'Find a car to drive';
    $('carName').textContent += ' · E = get in/out';
  }
  const dmg = driving ? currentCar.damage : (nearCar ? nearCar.damage : currentCar.damage);
  $('damageFill').style.width = clamp(dmg, 0, 100) + '%';
  $('damagePct').textContent = Math.round(dmg) + '%';
  const fc = driving ? currentCar : (nearCar || currentCar);
  const fv = clamp(fc.fuel ?? 100, 0, 100);
  $('fuelFill').style.width = fv + '%';
  $('fuelFill').style.background = fv <= 20 ? '#e5484d' : '#e8a33a';
  $('fuelPct').textContent = Math.round(fv) + '%';
  const showRisk = driving && wanted > 0;
  $('wantedWrap').classList.toggle('hidden', !showRisk);
  if (showRisk) {
    const pct = Math.round(catchRisk * 100);
    $('wantedFill').style.width = pct + '%';
    $('wantedFill').style.background = pct >= 80 ? '#ff1744' : pct >= 45 ? '#ff2d2d' : '#ff7a3c';
    $('wantedPct').textContent = pct + '%' + (pct >= 90 ? ' — CATCHING YOU!' : pct >= 60 ? ' — almost caught!' : pct >= 25 ? ' — closing in!' : ' — losing them…');
  }
  $('bombVal').textContent = schoolMode ? '🎓 none in school' : '💣'.repeat(Math.floor(bombStock + 1e-6)) + (bombStock < 5 ? ' ⏳' : '');
  $('beltVal').textContent = driving ? (seatbeltOn ? '🔒 Belt ON' : '⚠️ Belt OFF (Y)') : '🔒 Belt (Y in car)';
  $('beltVal').style.color = (driving && !seatbeltOn) ? '#ff6a55' : '#8fd89f';
  $('engineBtn').textContent = currentCar.engineOn ? '⏻ Engine: ON' : '⏻ Engine: OFF';
  $('engineBtn').style.opacity = driving ? '1' : '0.55';
  updatePrompt();
}

/* ---------- input ---------- */
window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (!started) return;
  if (e.code === 'KeyE') toggleCar();
  if (e.code === 'KeyF') { if (driving) toggleCar(); else doPunch(); }
  if (e.code === 'KeyJ' && !driving) togglePickupThrow();
  if (e.code === 'KeyB') dropBomb(1);
  if (e.code === 'KeyQ') dropBomb(-1);
  if (e.code === 'KeyC') { camMode = (camMode + 1) % 4; if (camMode === 3) camFrontYaw = currentCar.heading; showMsg(['📷 Chase camera', '📷 Far camera', '📷 Hood camera', '📷 Front camera'][camMode], 1000); }
  if (e.code === 'KeyA' && driving) aDownAt = performance.now();
  if (e.code === 'KeyG' && !driving) { // 🛗 elevator in an apartment tower: toggle up/down while standing in the shaft
    const gp = playerPerson.group.position;
    const t = apartmentTowers.find(tt => inTowerShaft(tt, gp.x, gp.z));
    if (t) { t.elevToRoof = !t.elevToRoof; doorSound(); showMsg(t.elevToRoof ? '🛗 Elevator going up…' : '🛗 Elevator going down…', 1200); }
  }
  if (e.code === 'KeyG' && !driving && nearDoor) {
    nearDoor.doorManual = !nearDoor.doorManual;
    doorSound();
    showMsg(nearDoor.doorManual ? '🚪 Front door opened' : '🚪 Front door closed', 1200);
  }
  if (e.code === 'KeyH' && driving) doHonk();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyN') requestTow();
  if (e.code === 'KeyT') toggleEngine();
  if (e.code === 'KeyU' && !gunMsgShown) { gunMsgShown = true; showMsg('🔫 Machine gun — hold U to fire!', 1200); }
  if (e.code === 'KeyY') toggleSeatbelt();
  if (e.code === 'KeyL') toggleLights();
  if (e.code === 'KeyZ') toggleSignal('L');
  if (e.code === 'KeyX') toggleSignal('R');
  if (e.code === 'KeyV') {
    weatherIdx = (weatherIdx + 1) % WEATHERS.length;
    applyWeather();
    showMsg('🌦️ Weather: ' + WEATHERS[weatherIdx] + (weatherIdx === 2 ? ' — roads are slippery!' : weatherIdx === 3 ? ' — snow everywhere, grip is low!' : ''), 2000);
  }
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
  // a quick TAP of A (not a hold to steer) flips to the front camera and back
  if (e.code === 'KeyA' && driving && aDownAt && performance.now() - aDownAt < 300) {
    camMode = camMode === 3 ? 0 : 3;
    if (camMode === 3) camFrontYaw = currentCar.heading;
    showMsg(camMode === 3 ? '📷 Front of your car' : '📷 Chase camera', 1000);
  }
  if (e.code === 'KeyA') aDownAt = 0;
});

let dragging = false, lastPX = 0, lastPY = 0;
canvas.addEventListener('pointerdown', e => { dragging = true; lastPX = e.clientX; lastPY = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
  lastPX = e.clientX; lastPY = e.clientY;
  if (driving) camYawOff += dx * 0.005;
  else camYaw += dx * 0.005; // on foot the drag moves the camera directly — no spin/momentum
  camPitch = clamp(camPitch + dy * 0.003, 0.05, 0.9);
});
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointercancel', () => { dragging = false; });

/* touch buttons */
const touchMap = { left: 'KeyA', right: 'KeyD', gas: 'KeyW', brake: 'KeyS' };
const touchActions = { bombF: 'KeyB', bombB: 'KeyQ', punch: 'KeyF', door: 'KeyG', pickup: 'KeyJ', space: 'Space', run: 'ShiftLeft', horn: 'KeyH', gun: 'KeyU', belt: 'KeyY', lights: 'KeyL', sigL: 'KeyZ', sigR: 'KeyX' };
document.querySelectorAll('#touch button[data-tk]').forEach(btn => {
  const tk = btn.dataset.tk;
  const on = e => {
    e.preventDefault(); btn.classList.add('on');
    if (tk === 'enter') toggleCar();
    else if (touchActions[tk]) {
      const code = touchActions[tk];
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
      if (tk !== 'space' && tk !== 'run' && tk !== 'gun') setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })), 120); // gun/space/run stay held until finger lifts
    } else keys[touchMap[tk]] = true;
  };
  const off = e => {
    e.preventDefault(); btn.classList.remove('on');
    if (touchActions[tk]) window.dispatchEvent(new KeyboardEvent('keyup', { code: touchActions[tk], key: touchActions[tk], bubbles: true }));
    else if (touchMap[tk]) keys[touchMap[tk]] = false;
  };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});

function toggleMute() {
  muted = !muted;
  $('soundBtn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
  $('soundBtn').setAttribute('aria-pressed', String(!muted));
  if (engineGain) engineGain.gain.value = 0;
  if (rainGain && audioCtx) rainGain.gain.setTargetAtTime(muted ? 0 : (weatherIdx === 2 ? 0.045 : 0), audioCtx.currentTime, 0.2);
}
$('soundBtn').addEventListener('click', () => { toggleMute(); canvas.focus(); });
$('helpBtn').addEventListener('click', () => $('help').classList.remove('hidden'));
$('helpClose').addEventListener('click', () => { $('help').classList.add('hidden'); canvas.focus(); });
$('againBtn').addEventListener('click', respawnAtHome);
$('towBtn').addEventListener('click', () => { requestTow(); canvas.focus(); });
$('engineBtn').addEventListener('click', () => { toggleEngine(); canvas.focus(); });
$('resetBtn').addEventListener('click', () => {
  const car = driving ? currentCar : (nearCar || currentCar);
  car.vel.set(0, 0, 0);
  // ↺ Reset always brings the car home to YOUR driveway (nose-in, like spawn)
  car.group.position.set(HOME_SPAWN.x, 0, HOME_SPAWN.z);
  car.heading = HOME_SPAWN.heading; car.group.rotation.y = HOME_SPAWN.heading;
  car.group.rotation.x = 0; car.group.rotation.z = 0;
  car.damage = Math.max(0, car.damage - 25);
  car.fuel = Math.max(car.fuel || 0, 35); // emergency splash of fuel so you're never stranded for good
  camYawOff = 0; camYaw = HOME_SPAWN.heading; camPitch = 0.32;
  if (driving) { camMode = 0; snapCamBehindCar(); }
  clearPoliceChase(false);
  showMsg('↺ Car reset — back home in your driveway 🏠', 1500);
  canvas.focus();
});
$('playBtn').addEventListener('click', () => {
  started = true;
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  canvas.focus();
  showMsg('🗺 Drive around the neighbourhood. Press E to get out and walk!', 3200);
});

/* ---------- 🎓 DRIVING SCHOOL: choose it on the start screen; 1,000 lessons, all different ---------- */
const SCHOOL_GOTO = [ // all on the training ground — no city traffic out here
  { n: 'the start line 🏁', x: TRAIN_CX - 72, z: TRAIN_CZ }, { n: 'the finish line 🏁', x: TRAIN_CX + 72, z: TRAIN_CZ },
  { n: 'the slalom end 🚧', x: TRAIN_CX + 60, z: TRAIN_CZ }, { n: 'the roundabout 🔄', x: TRAIN_CX - 58, z: TRAIN_CZ },
  { n: 'the parking bays 🅿️', x: TRAIN_CX + 68, z: TRAIN_CZ - 24 }, { n: 'the reversing cones 🔙', x: TRAIN_CX - 20, z: TRAIN_CZ - 24 },
  { n: 'the far cone gate 🚧', x: TRAIN_CX + 35, z: TRAIN_CZ - 4 },
];
const SCHOOL_PARKS = [
  { n: 'parking bay 1 🅿️', x: TRAIN_CX + 59, z: TRAIN_CZ - 24 }, { n: 'parking bay 2 🅿️', x: TRAIN_CX + 65, z: TRAIN_CZ - 24 },
  { n: 'parking bay 3 🅿️', x: TRAIN_CX + 71, z: TRAIN_CZ - 24 }, { n: 'parking bay 4 🅿️', x: TRAIN_CX + 77, z: TRAIN_CZ - 24 },
  { n: 'the start line 🏁', x: TRAIN_CX - 72, z: TRAIN_CZ },
];
const SCHOOL_SLALOM = [[-40, 0], [-15, -4], [10, 0], [35, -4], [60, 0]].map(([dx, dz]) => ({ x: TRAIN_CX + dx, z: TRAIN_CZ + dz }));
function buildSchoolLessons() {
  const L = [];
  // 🎓 A REAL driving curriculum: seatbelt first, then the proper skills of driving a real car — no punching, no silliness.
  L.push({ type: 'belt', title: 'Seatbelt first!', desc: 'Before you move anywhere: if you\'re not in the car, press E to get in. Then press Y to put your seatbelt ON. In real life the car barely crawls until you buckle up — same here!' });
  const types = ['belt', 'lights', 'signalL', 'signalR', 'drive', 'speed', 'stop', 'reverse', 'turnL', 'turnR', 'slalom', 'roundabout', 'handbrake', 'park', 'goto', 'camera', 'engine', 'follow', 'speedzone', 'targetspeed', 'stopsign', 'parkbrake'];
  for (let i = 1; L.length < 1000; i++) {
    const type = types[i % types.length], sub = Math.floor(i / types.length);
    if (type === 'drive') { const a = 20 + ((sub * 37) % 160); L.push({ type, amount: a, title: 'Driving forward', desc: `Press and HOLD W to drive forward ${a} metres. Ease off gently near the end — smooth driving!` }); }
    else if (type === 'speed') { const a = 25 + ((sub * 7) % 60); L.push({ type, amount: a, title: 'Picking up speed', desc: `Hold W and reach at least ${a} km/h. Watch the speedometer (bottom right) — ease off once you're there.` }); }
    else if (type === 'stop') L.push({ type, title: 'Smooth stop', desc: 'First get faster than 15 km/h (hold W), then brake with S and come to a COMPLETE stop. Smooth, not jerky!' });
    else if (type === 'reverse') { const a = 6 + ((sub * 3) % 14); L.push({ type, amount: a, title: 'Reversing', desc: `Hold S to reverse ${a} metres. The camera swings around so you can see behind you — use it!` }); }
    else if (type === 'turnL') { const a = 45 + ((sub * 29) % 270); L.push({ type, amount: a, title: 'Turning left', desc: `Drive along and hold A (or ←) to steer left, turning ${a}° in total. Slow down for corners!` }); }
    else if (type === 'turnR') { const a = 45 + ((sub * 31) % 270); L.push({ type, amount: a, title: 'Turning right', desc: `Drive along and hold D (or →) to steer right, turning ${a}° in total. Slow down for corners!` }); }
    else if (type === 'belt') L.push({ type, title: 'Seatbelt check', desc: 'Real drivers buckle up EVERY time. Make sure your seatbelt is ON: press Y if the belt light (bottom right) says OFF.' });
    else if (type === 'lights') L.push({ type, title: 'Headlights', desc: 'Press L to turn the headlights ON — see the road light up ahead of you. Press L again to turn them off. Good drivers check their lights!' });
    else if (type === 'signalL') L.push({ type, title: 'Left signal', desc: 'Like a real driver: BEFORE you turn, press Z to turn the LEFT indicator on, then drive a few metres — it blinks amber and switches itself off after the turn.' });
    else if (type === 'signalR') L.push({ type, title: 'Right signal', desc: 'Like a real driver: BEFORE you turn, press X to turn the RIGHT indicator on, then drive a few metres — it blinks amber and switches itself off after the turn.' });
    else if (type === 'engine') L.push({ type, title: 'Starting the engine', desc: 'In the car with your seatbelt on, press T (or the ⏻ button) to switch the engine OFF, then press it again to start her up like a real driver.' });
    else if (type === 'camera') L.push({ type, title: 'Checking your mirrors', desc: 'Real drivers check mirrors constantly! Press C to cycle views: chase → far → hood → front. A quick TAP of A flips chase ↔ front.' });
    else if (type === 'goto') { const s = SCHOOL_GOTO[(sub * 3 + i) % SCHOOL_GOTO.length]; L.push({ type, x: s.x, z: s.z, title: 'Driving there', desc: `Drive to ${s.n}. Follow the mini-map (top right) — the red arrow is you. Take it steady!` }); }
    else if (type === 'park') { const s = SCHOOL_PARKS[(sub * 2 + i) % SCHOOL_PARKS.length]; L.push({ type, x: s.x, z: s.z, title: 'Parking up', desc: `Drive to ${s.n} and park up: stop within a few metres of the spot and stay stopped for a second.` }); }
    else if (type === 'follow') L.push({ type, title: 'Following distance', desc: 'The blue school car is looping the ground. Get BEHIND it and follow at a safe gap (about 2 car lengths) for 5 seconds — not tailgating, not miles back!' });
    else if (type === 'speedzone') L.push({ type, title: 'Speed zone', desc: 'School zone! Drive the lane keeping UNDER 30 km/h for 8 seconds. Fast drivers look at the speedometer — be a fast driver.' });
    else if (type === 'targetspeed') { const a = [40, 50, 60][sub % 3]; L.push({ type, amount: a, title: 'Holding speed', desc: `Hold about ${a} km/h (within 8 either way) for 5 seconds — the hardest real skill: steady throttle, eyes on the road.` }); }
    else if (type === 'stopsign') L.push({ type, title: 'Stop sign', desc: 'Drive to the STOP sign by the lane and come to a COMPLETE stop right at it (within a few metres), wait a moment, then you\'re done.' });
    else if (type === 'parkbrake') L.push({ type, title: 'Parking brake', desc: 'Come to a stop, then HOLD SPACE to pull the handbrake/parking brake on for a second — that\'s the brake you use when parked on a hill!' });
    else if (type === 'slalom') L.push({ type, title: 'Slalom cones', desc: 'Weave through the slalom cones down the middle lane: pass each cone gate in order (A/D gently!) and reach the far end. Slow and smooth wins.' });
    else if (type === 'roundabout') { const a = [180, 360, 540][sub % 3]; L.push({ type, amount: a, title: 'Roundabout', desc: `Drive onto the roundabout ring at the west end and go around it for ${a}° of turning. Signal-free, just keep it smooth!` }); }
    else L.push({ type, title: 'Handbrake stop', desc: 'Get over 20 km/h, then tap/hold SPACE (handbrake) to come to a quick controlled stop — like a real emergency brake. Don\'t overdo it or you\'ll spin!' });
  }
  return L;
}
const SCHOOL_LESSONS = buildSchoolLessons(); // exactly 1,000, every one different
let schoolMode = false, lessonIdx = 0, lessonState = null;
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
function schoolFocus() {
  const p = driving ? currentCar.group.position : playerPerson.group.position;
  const h = driving ? currentCar.heading : playerPerson.group.rotation.y;
  const kmh = driving ? (currentCar.isPlane ? (currentCar._flySpeed || 0) : currentCar.vel.length()) * 3.6 : 0;
  return { p, h, kmh };
}
function startLesson(idx) {
  lessonIdx = clamp(idx, 0, 999);
  const L = SCHOOL_LESSONS[lessonIdx];
  const { p, h } = schoolFocus();
  lessonState = {
    accum: 0, lastX: p.x, lastZ: p.z, prevH: h, prevEngine: currentCar.engineOn, prevCam: camMode,
    wasFast: false, stopT: 0, gate: 0, phase: L.type === 'entercar' ? (driving ? 0 : 1) : (driving ? 1 : 0), doneT: 0, lastProg: '',
  };
  $('schoolTitle').textContent = `🎓 Lesson ${lessonIdx + 1}/1000 — ${L.title}`;
  $('schoolDesc').textContent = L.desc;
  $('schoolProg').textContent = '';
  $('schoolArrow').classList.add('hidden');
  try { localStorage.setItem('realistic3dSchoolIdx', String(lessonIdx)); } catch (e) {}
  showMsg(`🎓 Lesson ${lessonIdx + 1}: ${L.title}`, 2200);
}
function advanceLesson() {
  if (lessonIdx + 1 >= 1000) {
    exitSchoolTeleport();
    try { localStorage.setItem('realistic3dSchoolIdx', '0'); } catch (e) {}
    showMsg('🎓📜 You passed ALL 1,000 driving lessons — expert driver! Free drive unlocked (it always was).', 5000);
    hornSound();
    return;
  }
  startLesson(lessonIdx + 1);
}
function completeLesson() {
  if (lessonState.doneT > 0) return;
  lessonState.doneT = 1.4;
  const paid = earnLessonMoney(); // 💰 $100 for every 5 lessons finished (saved forever)
  showMsg(paid ? '✅ Lesson complete! 💰 +$10 — spend it in the 🛒 Shop!' : '✅ Lesson complete! Well done!', 1800);
  noiseBurst(0.2, 0.18, 1800); thump(0.3);
}
/* 🧭 ground GPS: a glowing BLUE line of dots on the floor from you to the lesson target + a pulsing target pin */
let gpsGroup = null, gpsDiscs = [], gpsRing = null, gpsPin = null, gpsMat = null;
function updateGPS() {
  if (!gpsGroup) {
    gpsGroup = new THREE.Group();
    gpsMat = new THREE.MeshBasicMaterial({ color: 0x22aaff, transparent: true, opacity: 0.85 });
    const discGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.12, 12);
    for (let i = 0; i < 46; i++) { const d = new THREE.Mesh(discGeo, gpsMat); gpsGroup.add(d); gpsDiscs.push(d); }
    gpsRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.95, 28), gpsMat);
    gpsRing.rotation.x = -Math.PI / 2; gpsGroup.add(gpsRing);
    gpsPin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.7, 4), gpsMat);
    gpsPin.rotation.x = Math.PI; gpsGroup.add(gpsPin);
    scene.add(gpsGroup);
  }
  let at = null;
  if (schoolMode && started && lessonState) {
    const L = SCHOOL_LESSONS[lessonIdx], S = lessonState;
    if (L.type === 'goto' || L.type === 'park') at = { x: L.x, z: L.z };
    else if (L.type === 'stopsign') at = { x: TRAIN_CX - 20, z: TRAIN_CZ + 7 };
    else if (L.type === 'slalom') at = SCHOOL_SLALOM[Math.min(S.gate || 0, SCHOOL_SLALOM.length - 1)];
    else if (L.type === 'follow' && schoolCar) at = schoolCar.group.position;
  }
  if (!at) { gpsGroup.visible = false; return; }
  gpsGroup.visible = true;
  const p = (driving ? currentCar : playerPerson).group.position;
  const n = gpsDiscs.length;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    gpsDiscs[i].position.set(p.x + (at.x - p.x) * t, 0.12, p.z + (at.z - p.z) * t);
  }
  gpsMat.opacity = 0.65 + 0.3 * Math.sin(elapsed * 4);
  gpsRing.position.set(at.x, 0.08, at.z);
  const pulse = 1 + 0.16 * Math.sin(elapsed * 4);
  gpsRing.scale.set(pulse, pulse, 1);
  gpsPin.position.set(at.x, 3.1 + 0.45 * Math.sin(elapsed * 3), at.z);
  gpsPin.rotation.y = elapsed * 1.5;
}
function updateSchool(dt) {
  if (!schoolMode || !started || !lessonState) return;
  const L = SCHOOL_LESSONS[lessonIdx], S = lessonState;
  if (S.doneT > 0) { S.doneT -= dt; if (S.doneT <= 0) advanceLesson(); return; }
  const ev = window.__schoolEvent; window.__schoolEvent = null;
  const { p, h, kmh } = schoolFocus();
  const moved = Math.hypot(p.x - S.lastX, p.z - S.lastZ);
  const fwdSpeed = driving && !currentCar.isPlane ? (currentCar.vel.x * Math.sin(currentCar.heading) + currentCar.vel.z * Math.cos(currentCar.heading)) : 0;
  let prog = '', done = false;
  switch (L.type) {
    case 'drive':
      if (driving && kmh > 1) S.accum += moved;
      prog = `🚗 ${Math.min(Math.round(S.accum), L.amount)} / ${L.amount} m driven`;
      done = S.accum >= L.amount; break;
    case 'speed':
      prog = `🏁 ${Math.round(kmh)} / ${L.amount} km/h`;
      done = driving && kmh >= L.amount; break;
    case 'stop':
      if (driving && kmh > 15) S.wasFast = true;
      if (driving && S.wasFast && kmh < 1) S.stopT += dt; else if (kmh >= 1) S.stopT = 0;
      prog = S.wasFast ? '🛑 Now brake to a full stop…' : '🏁 First get over 15 km/h, then stop!';
      done = S.wasFast && S.stopT > 0.5; break;
    case 'reverse':
      if (driving && fwdSpeed < -1) S.accum += -fwdSpeed * dt;
      prog = `🔙 ${Math.min(Math.round(S.accum), L.amount)} / ${L.amount} m reversed`;
      done = S.accum >= L.amount; break;
    case 'turnL': case 'turnR': {
      const dDeg = wrapPi(h - S.prevH) * 180 / Math.PI;
      if (driving && kmh > 3) S.accum += L.type === 'turnL' ? Math.max(0, dDeg) : Math.max(0, -dDeg);
      prog = `↩️ ${Math.min(Math.round(S.accum), L.amount)}° / ${L.amount}° turned`;
      done = S.accum >= L.amount; break;
    }
    case 'horn': prog = '🔊 Press H in the car'; done = ev === 'horn'; break;
    case 'engine':
      prog = currentCar.engineOn ? '⏻ Press T to switch OFF' : '⏻ Now press T to switch back ON';
      done = currentCar.engineOn !== S.prevEngine; break;
    case 'camera':
      prog = '📷 Press C (or tap A quickly)';
      done = camMode !== S.prevCam; break;
    case 'exitcar':
      if (S.phase === 0 && driving) S.phase = 1;
      prog = S.phase ? '🚶 Press E to get out' : '🚗 Get in a car first (E), drive a moment…';
      done = S.phase === 1 && !driving; break;
    case 'entercar':
      if (S.phase === 0 && !driving) S.phase = 1;
      prog = S.phase ? '🚗 Press E to get in' : '🚶 Walk to a parked car…';
      done = S.phase === 1 && driving; break;
    case 'walk':
      if (!driving) S.accum += moved;
      prog = `🚶 ${Math.min(Math.round(S.accum), L.amount)} / ${L.amount} m walked`;
      done = S.accum >= L.amount; break;
    case 'sprint':
      if (!driving && (keys['ShiftLeft'] || keys['ShiftRight'])) S.accum += moved;
      prog = `🏃 ${Math.min(Math.round(S.accum), L.amount)} / ${L.amount} m sprinted (hold Shift)`;
      done = S.accum >= L.amount; break;
    case 'goto': {
      const d = Math.hypot(p.x - L.x, p.z - L.z);
      prog = `🧭 ${Math.round(d)} m to go — follow the mini-map!`;
      done = d < 10; break;
    }
    case 'park': {
      const d = Math.hypot(p.x - L.x, p.z - L.z);
      if (driving && d < 9 && kmh < 1) S.stopT += dt; else S.stopT = 0;
      prog = d < 9 ? '🅿️ Hold still right there…' : `🧭 ${Math.round(d)} m to the parking spot`;
      done = S.stopT > 1; break;
    }
    case 'belt':
      prog = seatbeltOn ? '🔒 Belt ON — well done!' : '🔒 Press Y to buckle up';
      done = ev === 'belt' && seatbeltOn; break;
    case 'lights':
      prog = lightsOn ? '💡 Lights ON — see the beam ahead!' : '💡 Press L to turn the headlights ON';
      done = ev === 'lights' && lightsOn; break;
    case 'signalL': case 'signalR': {
      const on = L.type === 'signalL' ? leftSignal : rightSignal;
      if (driving && on) { S.accum += moved; S.turnAccum = (S.turnAccum || 0) + Math.abs(wrapPi(h - S.prevH)); }
      prog = `${L.type === 'signalL' ? '⬅' : '➡'} ${on ? 'ON — now roll and make the turn (it auto-cancels)' : 'press ' + (L.type === 'signalL' ? 'Z' : 'X') + ' to signal BEFORE turning'} (${Math.round(S.accum)} / 4 m, ${Math.round((S.turnAccum || 0) * 180 / Math.PI)}° turned)`;
      done = S.accum > 4 && (S.turnAccum || 0) > 0.7; break;
    }
    case 'follow': {
      ensureSchoolCar();
      const sc = schoolCar, sp = sc.group.position;
      const rx2 = sp.x - p.x, rz2 = sp.z - p.z;
      const aheadF = rx2 * Math.sin(sc.heading) + rz2 * Math.cos(sc.heading);
      const latF = rx2 * Math.cos(sc.heading) - rz2 * Math.sin(sc.heading);
      if (driving && aheadF > 5 && aheadF < 20 && Math.abs(latF) < 3.5) S.accum += dt;
      prog = aheadF <= 5 ? '🚗 You\'re TOO CLOSE — back off! Get behind the blue school car' : aheadF < 20 && Math.abs(latF) < 3.5 ? `🚗 Perfect gap (${Math.round(aheadF)} m) — hold it… ${S.accum.toFixed(1)} / 5 s` : '🚗 Get behind the blue school car and follow ~2 car lengths back';
      done = S.accum >= 5; break;
    }
    case 'speedzone':
      if (driving && kmh > 2 && kmh <= 30) S.accum += dt; else if (kmh > 30) S.accum = 0;
      prog = `🐢 ${S.accum.toFixed(1)} / 8 s under 30 km/h (now ${Math.round(kmh)})`;
      done = S.accum >= 8; break;
    case 'targetspeed':
      if (driving && Math.abs(kmh - L.amount) <= 8) S.accum += dt; else S.accum = Math.max(0, S.accum - dt * 2);
      prog = `🎯 Hold ${L.amount} km/h ±8 (${Math.round(kmh)} now) — ${S.accum.toFixed(1)} / 5 s`;
      done = S.accum >= 5; break;
    case 'stopsign': {
      const d = Math.hypot(p.x - (TRAIN_CX - 20), p.z - (TRAIN_CZ + 7));
      if (driving && d < 4.5 && kmh < 1) S.stopT += dt; else S.stopT = 0;
      prog = d < 4.5 ? '🛑 Stopped at the sign — hold it…' : `🛑 ${Math.round(d)} m to the STOP sign — stop right at it`;
      done = S.stopT > 1.2; break;
    }
    case 'parkbrake':
      if (driving && kmh < 1 && keys['Space']) S.stopT += dt; else S.stopT = 0;
      prog = S.stopT > 0.15 ? '🅿️ Parking brake ON — feel it hold!' : '🅿️ Stop the car, then HOLD SPACE (handbrake)';
      done = S.stopT > 1; break;
    case 'slalom': {
      const g = SCHOOL_SLALOM[Math.min(S.gate, SCHOOL_SLALOM.length - 1)];
      if (S.gate < SCHOOL_SLALOM.length && Math.hypot(p.x - g.x, p.z - g.z) < 6) S.gate++;
      prog = `🚧 Cone gate ${Math.min(S.gate, SCHOOL_SLALOM.length)} / ${SCHOOL_SLALOM.length} — weave through them in order!`;
      done = S.gate >= SCHOOL_SLALOM.length; break;
    }
    case 'roundabout': {
      const dDeg = Math.abs(wrapPi(h - S.prevH)) * 180 / Math.PI;
      if (driving && kmh > 3) S.accum += dDeg;
      prog = `🔄 ${Math.min(Math.round(S.accum), L.amount)}° / ${L.amount}° around`;
      done = S.accum >= L.amount; break;
    }
    case 'handbrake':
      if (driving && kmh > 12 && keys['Space']) S.stopT += dt; else if (kmh < 8) S.stopT = 0;
      prog = S.stopT > 0.15 ? '🛑 Handbrake on — feel her slow!' : '🚨 Speed up past 20 km/h, then hold SPACE (handbrake)';
      done = S.stopT > 0.6; break;
  }
  // 🧭 direction arrow: clear guidance to the lesson target without blocking your view
  {
    let at = null;
    if (L.type === 'goto' || L.type === 'park') at = { x: L.x, z: L.z };
    else if (L.type === 'stopsign') at = { x: TRAIN_CX - 20, z: TRAIN_CZ + 7 };
    else if (L.type === 'slalom') at = SCHOOL_SLALOM[Math.min(S.gate || 0, SCHOOL_SLALOM.length - 1)];
    const arrowEl = $('schoolArrow');
    if (at) {
      const dx = at.x - p.x, dz = at.z - p.z, dist = Math.hypot(dx, dz);
      const rel = wrapPi(Math.atan2(dx, dz) - camYaw);
      arrowEl.classList.remove('hidden');
      $('schoolArrowIcon').style.transform = `rotate(${rel * 180 / Math.PI}deg)`;
      $('schoolArrowDist').textContent = `${Math.round(dist)} m`;
    } else arrowEl.classList.add('hidden');
  }
  if (prog !== S.lastProg) { S.lastProg = prog; $('schoolProg').textContent = prog; }
  S.lastX = p.x; S.lastZ = p.z; S.prevH = h; S.prevEngine = currentCar.engineOn; S.prevCam = camMode;
  if (done) completeLesson();
}
function snapCamBehindCar() { // jump the camera straight behind the car (no swooping across the map)
  const p = currentCar.group.position, h = currentCar.heading;
  const far = camMode === 1;
  camera.position.set(p.x - Math.sin(h) * (far ? 15 : 8.6), p.y + (far ? 6 : 3.1), p.z - Math.cos(h) * (far ? 15 : 8.6));
  camera.lookAt(p.x, p.y + 1.2, p.z);
}
/* 🚗 the school car: a lead car that loops the training ground so you can practise following at a safe distance */
let schoolCar = null;
const SCHOOL_LOOP = [
  { x: TRAIN_CX + 70, z: TRAIN_CZ - 18 }, { x: TRAIN_CX + 70, z: TRAIN_CZ + 18 },
  { x: TRAIN_CX - 70, z: TRAIN_CZ + 18 }, { x: TRAIN_CX - 70, z: TRAIN_CZ - 18 },
];
function ensureSchoolCar() {
  if (schoolCar) return schoolCar;
  schoolCar = spawnCar('sedan', 0x2e6da4, TRAIN_CX - 20, TRAIN_CZ, Math.PI / 2);
  schoolCar._wp = 0; schoolCar._spin = 0;
  parkedCars.push(schoolCar); // drivable/collidable like any parked car, but it drives itself during school
  return schoolCar;
}
function updateSchoolCar(dt) {
  if (!schoolCar || !schoolMode) return;
  const car = schoolCar, pos = car.group.position;
  const wp = SCHOOL_LOOP[car._wp % SCHOOL_LOOP.length];
  const dx = wp.x - pos.x, dz = wp.z - pos.z, d = Math.hypot(dx, dz);
  if (d < 4) { car._wp++; return; }
  car.heading = angleLerp(car.heading, Math.atan2(dx, dz), 1 - Math.exp(-2.4 * dt));
  const sp = 6.5;
  pos.x += Math.sin(car.heading) * sp * dt;
  pos.z += Math.cos(car.heading) * sp * dt;
  pos.y = 0;
  car.group.rotation.y = car.heading;
  car._spin = (car._spin || 0) + sp * dt / 0.34;
  for (const w of car.wheels) { w.tyre.rotation.x = car._spin; w.hub.rotation.x = car._spin; }
}
function enterSchoolTeleport() { // 🎓 into the training ground: your car on the start line, no traffic anywhere
  playerCar.group.position.set(TRAIN_CX - 45, 0, TRAIN_CZ); // start just past the roundabout, clear view down the lane
  playerCar.heading = Math.PI / 2; playerCar.group.rotation.y = Math.PI / 2;
  playerCar.group.rotation.x = 0; playerCar.group.rotation.z = 0;
  playerCar.vel.set(0, 0, 0); playerCar.engineOn = true;
  playerCar.fuel = 100; // 🎓 school car starts full — and never drains in school
  currentCar = playerCar; driving = true; playerPerson.group.visible = false;
  camMode = 1; camYaw = Math.PI / 2; camYawOff = 0; camPitch = 0.32; // far behind-car view: see the whole training lane
  clearPoliceChase(false);
  snapCamBehindCar();
}
function exitSchoolTeleport() { // back home to the driveway, free driving
  schoolMode = false;
  $('schoolCard').classList.add('hidden');
  $('schoolArrow').classList.add('hidden');
  playerCar.group.position.set(HOME_SPAWN.x, 0, HOME_SPAWN.z);
  playerCar.heading = HOME_SPAWN.heading; playerCar.group.rotation.y = HOME_SPAWN.heading;
  playerCar.group.rotation.x = 0; playerCar.group.rotation.z = 0;
  playerCar.vel.set(0, 0, 0); playerCar.engineOn = true;
  currentCar = playerCar; driving = true; playerPerson.group.visible = false;
  camMode = 0; camYaw = HOME_SPAWN.heading; camYawOff = 0; camPitch = 0.32;
  clearPoliceChase(false);
  snapCamBehindCar();
}
$('schoolBtn').addEventListener('click', () => {
  started = true;
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  canvas.focus();
  schoolMode = true;
  $('schoolCard').classList.remove('hidden');
  enterSchoolTeleport();
  let saved = 0;
  try { saved = parseInt(localStorage.getItem('realistic3dSchoolIdx') || '0', 10) || 0; } catch (e) {}
  startLesson(clamp(saved, 0, 999));
  showMsg('🎓 Welcome to Driving School! Follow the lesson card — 1,000 lessons, from your very first drive to expert touring!', 3600);
});
$('schoolSkip').addEventListener('click', () => { if (schoolMode) advanceLesson(); });
$('schoolExit').addEventListener('click', () => {
  exitSchoolTeleport();
  showMsg('🚗 School dismissed — free driving! (Reopen Driving School anytime from the start screen after a reload.)', 2600);
  canvas.focus();
});

/* ---------- resize ---------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));
resize();
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) document.getElementById('touch').style.display = 'flex'; // phones/iPads always get controls

/* ---------- main loop ---------- */
let lastT = performance.now(), elapsed = 0, mmTimer = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  elapsed += dt;

  // camera yaw on foot follows drag offset continuously
  let fwdSpeed = 0;
  if (started) {
    if (driving) {
      camYawOff = clamp(camYawOff, -2.4, 2.4);
      fwdSpeed = currentCar.isPlane ? updateFlight(dt) : currentCar.isBoat ? updateBoating(dt) : updateDriving(dt);
    } else {
      updateFoot(dt); // on-foot camera yaw is driven directly by drag/arrows — steady, no momentum
    }
    // guards: a glitch in traffic/doors must never freeze the whole game
    try { updateTraffic(dt, elapsed); } catch (e) { if (!window.__trafficErr) { window.__trafficErr = 1; console.error('traffic update failed', e); } }
    try { separateVehicles(); } catch (e) { if (!window.__sepErr) { window.__sepErr = 1; console.error('vehicle separation failed', e); } }
    updatePedestrians(dt);
    try { updateHouseDoors(dt); } catch (e) { if (!window.__houseErr) { window.__houseErr = 1; console.error('house update failed', e); } }
    try { updateExplosions(dt); } catch (e) { if (!window.__boomErr) { window.__boomErr = 1; console.error('explosion update failed', e); } }
    try { updateBombs(dt); } catch (e) { if (!window.__bombErr) { window.__bombErr = 1; console.error('bomb update failed', e); } }
    try { updateMachineGun(dt); } catch (e) { if (!window.__gunErr) { window.__gunErr = 1; console.error('machine gun update failed', e); } }
    try { updateCannon(dt); } catch (e) { if (!window.__cannonErr) { window.__cannonErr = 1; console.error('cannon update failed', e); } }
    try { updateSchool(dt); } catch (e) { if (!window.__schoolErr) { window.__schoolErr = 1; console.error('school update failed', e); } }
    try { updateLightsSignals(); } catch (e) { if (!window.__lightsErr) { window.__lightsErr = 1; console.error('lights update failed', e); } }
    try { updateSchoolCar(dt); } catch (e) { if (!window.__schoolCarErr) { window.__schoolCarErr = 1; console.error('school car update failed', e); } }
    try { updateGPS(); } catch (e) { if (!window.__gpsErr) { window.__gpsErr = 1; console.error('gps update failed', e); } }
    try { updateEvacuation(dt); } catch (e) { if (!window.__evacErr) { window.__evacErr = 1; console.error('evacuation update failed', e); } }
    try { updatePickables(dt); } catch (e) { if (!window.__pickErr) { window.__pickErr = 1; console.error('pickable update failed', e); } }
    try { updateTow(dt); } catch (e) { if (!window.__towErr) { window.__towErr = 1; console.error('tow update failed', e); } }
    try { updateOfficers(dt); } catch (e) { if (!window.__copErr) { window.__copErr = 1; console.error('officer update failed', e); } }
    // refuel while stopped at a gas station (driving it, or parked at the pumps on foot)
    try {
      const rc = driving ? currentCar : nearCar;
      if (rc && !rc.exploded && (rc.fuel ?? 100) < 100) {
        const inZone = gasStations.some(s => Math.hypot(rc.group.position.x - s.x, rc.group.position.z - s.z) < 9.5);
        const slowEnough = rc.isPlane ? (rc._flySpeed || 0) < 2 : rc.vel.length() < 1.2;
        if (inZone && slowEnough) {
          if (rc.fuel < 95) rc._fuelFullMsg = false;
          rc.fuel = Math.min(100, (rc.fuel || 0) + 15 * dt);
          if (rc.fuel > 30) rc._lowWarned = false;
          if (rc.fuel > 10) rc._fuelOutMsg = false;
          if (rc.fuel >= 100 && !rc._fuelFullMsg) { rc._fuelFullMsg = true; showMsg('⛽ Tank full — good to go!', 1800); }
        }
      }
    } catch (e) { if (!window.__fuelErr) { window.__fuelErr = 1; console.error('refuel failed', e); } }
    if (gameOverTimer > 0) { gameOverTimer -= dt; if (gameOverTimer <= 0) showGameOver(); }
  }

  // particles
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; p.sp.material.opacity = 0; continue; }
    p.sp.position.addScaledVector(p.vel, dt);
    const size = p.sp.scale.x + p.grow * dt;
    p.sp.scale.set(size, size, 1);
    p.sp.material.opacity = 0.55 * (p.life / p.maxLife);
  }
  // sparks
  if (sparkPoints.visible) {
    const attr = sparkPoints.geometry.getAttribute('position');
    let alive = false;
    sparkData.forEach((s, i) => {
      if (s.life <= 0) return;
      alive = true;
      s.life -= dt;
      s.vel.y -= 12 * dt;
      attr.setXYZ(i, attr.getX(i) + s.vel.x * dt, Math.max(0.05, attr.getY(i) + s.vel.y * dt), attr.getZ(i) + s.vel.z * dt);
    });
    attr.needsUpdate = true;
    if (!alive) sparkPoints.visible = false;
  }

  // clouds drift
  for (const c of clouds) { c.position.x += dt * 0.7; if (c.position.x > 240) c.position.x = -240; }
  // gentle waves lapping the beach
  if (beachFoam) {
    beachFoam.position.z = 251 + Math.sin(elapsed * 0.7) * 1.1;
    beachFoam.material.opacity = 0.38 + 0.18 * Math.sin(elapsed * 0.7 + 1);
  }
  // rain/snow falls around the camera
  if (precip.visible) {
    precip.position.set(camera.position.x, 0, camera.position.z);
    const arr = precipGeo.getAttribute('position');
    for (let i = 0; i < PRECIP_N; i++) {
      let y = arr.getY(i) - precipSpeed * dt;
      if (y < 0) y += 30;
      arr.setY(i, y);
    }
    arr.needsUpdate = true;
  }
  // traffic lights cycle (same phases the cars obey)
  for (const tl of trafficLights) {
    const s = signalState(tl.off, tl.axis);
    const state = s === 'green' ? 2 : s === 'amber' ? 1 : 0;
    tl.lamps.forEach((lamp, i) => { lamp.material.emissiveIntensity = i === state ? 2.4 : 0.12; });
  }
  // police car of the *player* when driven flashes too
  if (currentCar.lightBar) {
    const phase = Math.sin(elapsed * 9) > 0;
    currentCar.lightBar.userData.red.material.emissiveIntensity = phase ? 2.2 : 0.15;
    currentCar.lightBar.userData.blue.material.emissiveIntensity = phase ? 0.15 : 2.2;
  }

  // sun follows focus for tight shadows
  const focus = driving ? currentCar.group.position : playerPerson.group.position;
  sun.position.set(focus.x + 55, 85, focus.z + 35);
  sun.target.position.copy(focus);

  // message fade
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) $('msg').classList.remove('show'); }
  shake = Math.max(0, shake - dt * 2.2);

  updateCamera(dt);
  if (started) {
    updateHUD(fwdSpeed);
    mmTimer -= dt;
    if (mmTimer <= 0) { drawMinimap(); mmTimer = 0.12; }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
