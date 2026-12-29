'use strict';
import * as THREE from 'three';

/* ============ Real Streets 3D ============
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
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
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
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 260;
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
const WORLD = 122;                       // half-size of the neighbourhood
const ROADS = [-90, -30, 30, 90];        // road centre lines (x and z)
const ROAD_W = 14;
const houseColliders = [];               // wall segments {minX,maxX,minZ,maxZ, name}
const houseBounds = [];                  // whole-house footprints (minimap / inside checks)
const circleColliders = [];              // {x,z,r,name}
const trafficCars = [];
const parkedCars = [];
const pedestrians = [];
const clouds = [];

function onRoad(x, z) {
  return ROADS.some(r => Math.abs(x - r) < ROAD_W / 2 + 1) || ROADS.some(r => Math.abs(z - r) < ROAD_W / 2 + 1);
}
function onSidewalk(x, z) {
  return ROADS.some(r => Math.abs(x - r) < ROAD_W / 2 + 3.2 || Math.abs(z - r) < ROAD_W / 2 + 3.2);
}
function box(w, h, d, mat, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

/* ground */
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD * 2 + 60, WORLD * 2 + 60), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  // a dirt lot in one corner — the "dirty" bit
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), M.dirt);
  dirt.rotation.x = -Math.PI / 2; dirt.position.set(-104, 0.02, 104); dirt.receiveShadow = true;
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
  const addWallCollider = (cx, cz, sw, sd) => {
    const c = toWorld(cx, cz);
    const w2 = (alongX ? sd : sw) / 2 + 0.18, d2 = (alongX ? sw : sd) / 2 + 0.18;
    houseColliders.push({ minX: c.x - w2, maxX: c.x + w2, minZ: c.z - d2, maxZ: c.z + d2, name: 'a house' });
  };
  addWallCollider(0, -D / 2 + T / 2, W, T);
  addWallCollider(-W / 2 + T / 2, 0, T, D);
  addWallCollider(W / 2 - T / 2, 0, T, D);
  addWallCollider(-W / 2 + fLeftW / 2, D / 2 - T / 2, fLeftW, T);
  addWallCollider(doorX + doorW / 2 + fRightW / 2, D / 2 - T / 2, fRightW, T);
  for (const f of furnitureLocal) {
    const c = toWorld(f.lx, f.lz);
    circleColliders.push({ x: c.x, z: c.z, r: f.r, name: 'furniture' });
  }
  const doorWorld = toWorld(doorX, D / 2 + 0.4);
  const hw = (alongX ? D : W) / 2 + 0.05, hd = (alongX ? W : D) / 2 + 0.05; // exact footprint
  const bounds = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
  houseBounds.push(bounds);

  return {
    x, z, faceAngle, D,
    door: doorWorld, doorPivot, insideLight, bounds, doorManual: false, interior,
    getDoorOpen: () => doorOpenAmt,
    setDoorOpen: v => { doorOpenAmt = v; doorPivot.rotation.y = v * 1.85; },
  };
}

const houseLots = [];
for (const bx of [-60, 0, 60]) for (const bz of [-60, 0, 60]) {
  const lots = [
    { x: bx - 12, z: bz - 12, face: Math.PI },   // face -Z street
    { x: bx + 12, z: bz - 12, face: Math.PI },
    { x: bx - 12, z: bz + 12, face: 0 },         // face +Z street
    { x: bx + 12, z: bz + 12, face: 0 },
  ];
  for (const lot of lots) houseLots.push(makeHouse(lot.x, lot.z, lot.face, pick(housePalettes)));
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
function makeTree(x, z, autumn = false) {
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
for (let i = 0; i < 7; i++) makeTree(rand(-112, -92), rand(92, 114), Math.random() < 0.3); // dirt lot scrub

const trafficLights = [];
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
  trafficLights.push({ lamps, phase });
}
for (const rx of ROADS) for (const rz of ROADS) {
  makeLamp(rx + 8.4, rz + 8.4, Math.PI);
  makeLamp(rx - 8.4, rz - 8.4, 0);
  makeTrafficLight(rx + 8.2, rz - 8.2, Math.PI / 2, rand(0, 12));
  makeTrafficLight(rx - 8.2, rz + 8.2, -Math.PI / 2, rand(0, 12));
}
for (let i = 0; i < 8; i++) { // hydrants + mailboxes
  const r = pick(ROADS), along = rand(-100, 100), side = pick([-1, 1]);
  const hyd = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: pick([0xc0392b, 0xd8b23a, 0x2e6da4]), roughness: 0.5, metalness: 0.3 });
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.66, 9), red); hb.position.y = 0.33; hb.castShadow = true; hyd.add(hb);
  const ht = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), red); ht.position.y = 0.68; hyd.add(ht);
  hyd.position.set(r + side * 8.6, 0, along); scene.add(hyd);
  circleColliders.push({ x: hyd.position.x, z: along, r: 0.4, name: 'a fire hydrant' });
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
  circleColliders.push({ x, z, r: 0.4, name: 'a traffic cone' });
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
/* perimeter hedge + fence so you can't leave the neighbourhood */
{
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x33491f, roughness: 1 });
  const mk = (w, d, x, z) => { const m = box(w, 2.2, d, hedgeMat, x, 1.1, z, false); scene.add(m); };
  mk(WORLD * 2 + 8, 2, 0, -WORLD - 1); mk(WORLD * 2 + 8, 2, 0, WORLD + 1);
  mk(2, WORLD * 2 + 8, -WORLD - 1, 0); mk(2, WORLD * 2 + 8, WORLD + 1, 0);
}

/* ---------- cars (everyday vehicles) ---------- */
const CAR_TYPES = {
  sedan:  { label: 'Sedan', len: 4.6, wid: 1.85, h: 1.45, cabinH: 0.62, accel: 8.5, maxSpeed: 38, grip: 9 },
  hatch:  { label: 'Hatchback', len: 4.1, wid: 1.8, h: 1.5, cabinH: 0.66, accel: 7.5, maxSpeed: 34, grip: 9 },
  suv:    { label: 'SUV', len: 4.7, wid: 1.95, h: 1.85, cabinH: 0.95, accel: 7, maxSpeed: 36, grip: 8 },
  pickup: { label: 'Pickup truck', len: 5.1, wid: 1.95, h: 1.8, cabinH: 0.8, accel: 6.5, maxSpeed: 34, grip: 7.5 },
  van:    { label: 'Van', len: 4.9, wid: 1.95, h: 2.05, cabinH: 1.15, accel: 5.5, maxSpeed: 30, grip: 7 },
  taxi:   { label: 'Taxi', len: 4.6, wid: 1.85, h: 1.45, cabinH: 0.62, accel: 8, maxSpeed: 36, grip: 9 },
  police: { label: 'Police car', len: 4.7, wid: 1.9, h: 1.5, cabinH: 0.62, accel: 10, maxSpeed: 44, grip: 10 },
};
const CAR_COLORS = [0xb8bcc2, 0xe8e6df, 0x2e2e33, 0x8a1f1f, 0x1f4d8a, 0x3a6b4f, 0x707a84, 0xd8b23a, 0x5a4632, 0x7a3a5c, 0x9aa2a8, 0x26436b];

function makeCarMesh(type, colorHex) {
  const spec = CAR_TYPES[type];
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.08, metalness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.7 });
  const L = spec.len, W = spec.wid;
  const bodyY = 0.62;
  const body = box(W, 0.62, L, paint, 0, bodyY, 0); g.add(body);
  // sloped hood + rear deck (front = +Z)
  const hood = box(W * 0.94, 0.16, L * 0.3, paint, 0, bodyY + 0.36, L * 0.33); hood.rotation.x = 0.1; g.add(hood);
  const deck = box(W * 0.94, 0.16, L * 0.2, paint, 0, bodyY + 0.36, -L * 0.38); deck.rotation.x = -0.08; g.add(deck);
  // cabin
  const cabinLen = type === 'van' ? L * 0.72 : L * 0.46;
  const cabinZ = type === 'van' ? -L * 0.06 : -L * 0.05;
  const cabin = box(W * 0.86, spec.cabinH, cabinLen, glass, 0, bodyY + 0.31 + spec.cabinH / 2, cabinZ);
  g.add(cabin);
  const roof = box(W * 0.88, 0.09, cabinLen * (type === 'van' ? 0.98 : 0.82), paint, 0, bodyY + 0.31 + spec.cabinH + 0.02, cabinZ - (type === 'van' ? 0 : 0.1));
  g.add(roof);
  // pillars hint
  for (const sx of [-1, 1]) g.add(box(0.09, spec.cabinH, 0.14, paint, sx * W * 0.43, bodyY + 0.31 + spec.cabinH / 2, cabinZ + cabinLen / 2 - 0.1));
  if (type === 'pickup') {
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
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf5eed2, emissive: 0xffedb8, emissiveIntensity: 0.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xa01818, emissive: 0xd02020, emissiveIntensity: 0.7 });
  for (const sx of [-1, 1]) {
    g.add(box(0.42, 0.16, 0.06, headMat, sx * W * 0.33, bodyY + 0.22, L / 2 + 0.03, false));
    g.add(box(0.42, 0.15, 0.06, tailMat, sx * W * 0.33, bodyY + 0.24, -L / 2 - 0.03, false));
    g.add(box(0.2, 0.13, 0.05, trim, sx * (W / 2 + 0.09), bodyY + 0.52, L * 0.22, false));
  }
  g.add(box(0.52, 0.26, 0.04, M.whitePaint, 0, 0.48, -L / 2 - 0.16, false)); // rear plate
  // wheels (front pair get steering pivots)
  const wheelR = type === 'suv' || type === 'pickup' || type === 'van' ? 0.4 : 0.34;
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.95 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 0.8 });
  const mkWheel = (x, z, steered) => {
    const pivot = new THREE.Group(); pivot.position.set(x, wheelR, z);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 16), tyreMat);
    tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; pivot.add(tyre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.55, wheelR * 0.55, 0.28, 10), hubMat);
    hub.rotation.z = Math.PI / 2; pivot.add(hub);
    g.add(pivot);
    return { pivot, tyre, hub, steered };
  };
  const wheels = [
    mkWheel(-W / 2 + 0.05, L * 0.34, true), mkWheel(W / 2 - 0.05, L * 0.34, true),
    mkWheel(-W / 2 + 0.05, -L * 0.34, false), mkWheel(W / 2 - 0.05, -L * 0.34, false),
  ];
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
    ...mesh, type, heading,
    vel: new THREE.Vector3(),
    damage: 0, driven: false,
    bump: new THREE.Vector3(), bumpDecay: 0,
    policePhase: rand(0, 6),
  };
}

/* your house + your car starts nose-in in its driveway */
const homeLot = houseLots.find(h => h.x === -48 && h.z === 12) || houseLots[0];
const homeFwd = new THREE.Vector3(Math.sin(homeLot.faceAngle), 0, Math.cos(homeLot.faceAngle));
const HOME_SPAWN = (() => {
  const p = new THREE.Vector3(homeLot.x, 0, homeLot.z).addScaledVector(homeFwd, homeLot.D / 2 + 3.6);
  return { x: p.x, z: p.z, heading: homeLot.faceAngle + Math.PI }; // nose facing the house
})();
const playerCar = spawnCar('sedan', 0x9e2b25, HOME_SPAWN.x, HOME_SPAWN.z, HOME_SPAWN.heading);
playerCar.driven = true;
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
  parkedCars.push(spawnCar(pick(parkedTypes), pick(CAR_COLORS), p.x, p.z, lot.faceAngle + Math.PI)); // nose out
}
/* one police SUV parked by the corner */
const copCar = spawnCar('police', 0xe8e8e8, -33.2, -52, 0);
parkedCars.push(copCar);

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
    const car = spawnCar(pick(['sedan', 'sedan', 'hatch', 'suv', 'pickup', 'van', 'taxi']), pick(CAR_COLORS), 0, 0, 0);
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
/* a police cruiser patrolling the central loop */
{
  const wps = loopWaypoints(0, 0, true);
  const cop = spawnCar('police', 0xe8e8e8, wps[0].x, wps[0].z, Math.PI / 2);
  cop.loop = wps; cop.wpIndex = 1; cop.loopT = 0; cop.speed = 13;
  trafficCars.push(cop);
}
/* every police car in the neighbourhood (parked cruiser + patrolling cruiser) */
const policeCars = [...parkedCars, ...trafficCars].filter(c => c.type === 'police');
let wanted = 0, escapeT = 0;
function triggerPoliceChase() {
  if (wanted > 0) return;
  wanted = 1; escapeT = 0;
  for (const c of policeCars) if (!(driving && c === currentCar)) c.chasing = true;
  showMsg('🚓 You hit a police car — they\'re coming after you! Outrun them!', 3000);
  noiseBurst(0.4, 0.2, 1600); // siren-ish chirp
}
function clearPoliceChase(lost) {
  wanted = 0; escapeT = 0;
  for (const c of policeCars) {
    if (!c.chasing) continue;
    c.chasing = false;
    if (c.loop) { // patrolling cruiser: head for its nearest loop waypoint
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

/* ---------- game state ---------- */
const keys = {};
let driving = true;
let currentCar = playerCar;
let camMode = 0; // 0 chase, 1 far, 2 hood
let camYaw = 0, camPitch = 0.32, camYawOff = 0;
let walkPhase = 0, personVelY = 0, grounded = true;
let shake = 0, msgTimer = 0, started = false;
let nearCar = null;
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
  const spec = car.spec;
  const fwd = _v1.set(Math.sin(car.heading), 0, Math.cos(car.heading));
  const right = _v2.set(Math.cos(car.heading), 0, -Math.sin(car.heading));
  const fwdSpeed = car.vel.dot(fwd);
  const latSpeed = car.vel.dot(right);

  const gas = keys['KeyW'] || keys['ArrowUp'];
  const brakeKey = keys['KeyS'] || keys['ArrowDown'];
  const handbrake = keys['Space'];
  const steerIn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);

  let damageFactor = 1 - clamp(car.damage / 130, 0, 0.55);
  const offroad = !onRoad(car.group.position.x, car.group.position.z) && !onSidewalk(car.group.position.x, car.group.position.z);
  const maxSpeed = spec.maxSpeed * (offroad ? 0.45 : 1) * damageFactor;

  if (gas && fwdSpeed < maxSpeed) car.vel.addScaledVector(fwd, spec.accel * damageFactor * dt * (fwdSpeed < 0 ? 2.2 : 1));
  if (brakeKey) {
    if (fwdSpeed > 0.6) car.vel.addScaledVector(fwd, -20 * dt);
    else if (fwdSpeed > -11) car.vel.addScaledVector(fwd, -spec.accel * 0.75 * dt);
  }
  // rolling drag + offroad drag
  const drag = offroad ? 1.6 : 0.35;
  car.vel.multiplyScalar(Math.max(0, 1 - drag * dt * 0.55));
  if (!gas && !brakeKey && Math.abs(fwdSpeed) < 0.4) car.vel.multiplyScalar(Math.max(0, 1 - 3 * dt));
  // grip: kill lateral slide unless handbraking
  const grip = handbrake ? 1.1 : spec.grip;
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
  car.group.position.x = clamp(car.group.position.x, -WORLD + 1.5, WORLD - 1.5);
  car.group.position.z = clamp(car.group.position.z, -WORLD + 1.5, WORLD - 1.5);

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

  // engine audio
  if (engineOsc && !muted) {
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
  const speed = running ? 8.2 : 4.3;
  if (len > 0.01) {
    mx /= len; mz /= len;
    gp.x += mx * speed * dt; gp.z += mz * speed * dt;
    person.group.rotation.y = Math.atan2(mx, mz);
    walkPhase += dt * (running ? 11 : 7.5);
  }
  // arrow keys move your guy too (↑↓←→ above); drag the mouse to look around

  // jump / gravity
  if (keys['Space'] && grounded) { personVelY = 4.6; grounded = false; }
  personVelY -= 13 * dt;
  gp.y += personVelY * dt;
  if (gp.y <= 0) { gp.y = 0; personVelY = 0; grounded = true; }

  gp.x = clamp(gp.x, -WORLD + 1, WORLD - 1);
  gp.z = clamp(gp.z, -WORLD + 1, WORLD - 1);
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
  person.group.position.y = gp.y;

  // find car to enter
  nearCar = null;
  let bestD = 4.2;
  for (const c of [playerCar, ...parkedCars]) {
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
  }
  if (engineOsc && engineGain) engineGain.gain.value = 0;
}

/* ---------- traffic & pedestrians ---------- */
function updatePoliceChase(car, dt, t) {
  if (driving && car === currentCar) return;
  const pos = car.group.position;
  const tp = driving ? currentCar.group.position : playerPerson.group.position;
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
  let sp = 27;
  if (dist < 16) sp = Math.max(0, (dist - 4) * 1.5);
  if (car._slowT > 0) { car._slowT -= dt; sp *= 0.25; }
  // don't plough through innocent traffic
  for (const other of [...parkedCars, ...trafficCars]) {
    if (other === car) continue;
    const ox = other.group.position.x - pos.x, oz = other.group.position.z - pos.z;
    const ahead = ox * nfx + oz * nfz, lat = ox * nfz - oz * nfx;
    if (ahead > 0 && ahead < 5.5 && Math.abs(lat) < 2.1) { sp = Math.min(sp, other === currentCar && driving ? sp : 6); }
  }
  pos.x = clamp(pos.x + nfx * sp * dt, -WORLD + 1.5, WORLD - 1.5);
  pos.z = clamp(pos.z + nfz * sp * dt, -WORLD + 1.5, WORLD - 1.5);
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
function updateTraffic(dt, t) {
  if (wanted > 0) {
    const focus = driving ? currentCar.group.position : playerPerson.group.position;
    let nearest = 1e9;
    for (const c of policeCars) {
      if (driving && c === currentCar) continue;
      nearest = Math.min(nearest, Math.hypot(c.group.position.x - focus.x, c.group.position.z - focus.z));
    }
    escapeT = nearest > 55 ? escapeT + dt : 0;
    if (escapeT > 6) clearPoliceChase(true);
    else for (const c of policeCars) if (c.chasing) updatePoliceChase(c, dt, t);
  }
  for (const car of trafficCars) {
    if (car.chasing) continue;
    const wps = car.loop;
    const target = wps[car.wpIndex % wps.length];
    const pos = car.group.position;
    _v3.copy(target).sub(pos);
    const dist = Math.hypot(_v3.x, _v3.z);
    if (dist < 3.2) { car.wpIndex++; continue; }
    const desired = Math.atan2(_v3.x, _v3.z);
    // slow for the corner
    let sp = car.speed;
    const angDiff = Math.abs(((desired - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (angDiff > 0.5) sp *= 0.45;
    car.heading = angleLerp(car.heading, desired, 1 - Math.exp(-2.4 * dt));
    // keep position snapped to lane path but allow bump offset
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    pos.x += fx * sp * dt; pos.z += fz * sp * dt;
    // gentle lane pull toward the straight line to target so corners look tidy
    pos.addScaledVector(_v3.normalize(), sp * dt * 0.35);
    if (car.bump.lengthSq() > 0.0004) {
      pos.addScaledVector(car.bump, Math.min(1, dt * 4));
      car.bump.multiplyScalar(Math.exp(-2.2 * dt));
    }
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
function updatePedestrians(dt) {
  for (const ped of pedestrians) {
    const gp = ped.group.position;
    if (ped.knocked > 0) {
      ped.knocked -= dt;
      ped.group.rotation.x = lerp(ped.group.rotation.x, Math.PI / 2, 1 - Math.exp(-8 * dt));
      continue;
    }
    ped.group.rotation.x = lerp(ped.group.rotation.x, 0, 1 - Math.exp(-6 * dt));
    if (ped.alongX) {
      gp.x += ped.dir * ped.speed * dt;
      ped.heading = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (gp.x > 100) ped.dir = -1;
      if (gp.x < -100) ped.dir = 1;
    } else {
      gp.z += ped.dir * ped.speed * dt;
      ped.heading = ped.dir > 0 ? 0 : Math.PI;
      if (gp.z > 100) ped.dir = -1;
      if (gp.z < -100) ped.dir = 1;
    }
    ped.group.rotation.y = ped.heading;
    ped.walkPhase += dt * 7;
    const sw = Math.sin(ped.walkPhase) * 0.55;
    ped.legL.rotation.x = sw; ped.legR.rotation.x = -sw;
    ped.armL.rotation.x = -sw * 0.75; ped.armR.rotation.x = sw * 0.75;
  }
}

/* ---------- enter / exit ---------- */
function toggleCar() {
  if (driving) {
    const car = currentCar;
    if (car.vel.length() > 1.2) { showMsg('Slow down to get out!'); return; }
    // step out on the left side of the car
    const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    const right = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading));
    const exitPos = car.group.position.clone().addScaledVector(right, -2.1).addScaledVector(fwd, 0.4);
    exitPos.x = clamp(exitPos.x, -WORLD + 1, WORLD - 1);
    exitPos.z = clamp(exitPos.z, -WORLD + 1, WORLD - 1);
    playerPerson.group.position.copy(exitPos);
    playerPerson.group.rotation.y = car.heading;
    playerPerson.group.visible = true;
    car.vel.set(0, 0, 0);
    driving = false;
    camYaw = car.heading;
    camYawOff = 0;
    doorSound();
    showMsg('🚶 On foot — walk to any car and press E to drive it.', 2200);
  } else {
    if (!nearCar) return;
    currentCar = nearCar;
    currentCar.heading = currentCar.group.rotation.y;
    if (!trafficCars.includes(currentCar)) {
      // remove from parked list if it was parked & now driven: keep reference, park list may duplicate — guard in collisions
    }
    driving = true;
    playerPerson.group.visible = false;
    camMode = 0; camYawOff = 0;
    doorSound();
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    showMsg(`🚗 Driving the ${carLabel(currentCar)}`, 1600);
  }
  updatePrompt();
}
function updatePrompt() {
  const el = $('prompt');
  if (!started) { el.classList.add('hidden'); return; }
  let text = '';
  if (driving) {
    text = currentCar.vel.length() < 1.2 ? 'Press E to get out and walk' : '';
  } else if (nearDoor) {
    text = nearDoor.doorManual ? 'Press G to close the front door 🚪' : 'Press G to open the front door 🚪';
  } else if (insideHouse) {
    text = '🏠 You\'re inside — mind the furniture!';
  } else if (nearCar) {
    const body = nearCar.damage > 5 ? ` · ${Math.round(nearCar.damage)}% damaged` : '';
    text = `Press E — drive the ${carLabel(nearCar)}${body}` + (nearCar.damage > 0 ? ' · hold R to repair' : '');
  } else {
    text = 'Walk to a car, then press E to drive it';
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
    const speedAbs = car.vel.length();
    if (camMode === 3) {
      // front view: camera ahead of the car, looking back at its grille/headlights
      camFrontYaw = angleLerp(camFrontYaw, car.heading + camYawOff, 1 - Math.exp(-5 * dt));
      const f = new THREE.Vector3(Math.sin(camFrontYaw), 0, Math.cos(camFrontYaw));
      const desiredF = car.group.position.clone().addScaledVector(f, car.spec.len / 2 + 6.5);
      desiredF.y = 2.0;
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
      const lookF = car.group.position.clone(); lookF.y = 1.0;
      camera.lookAt(lookF);
      if (speedAbs > 4) camYawOff = lerp(camYawOff, 0, dt * 0.8);
      return;
    }
    const targetYaw = car.heading + camYawOff;
    camYaw = angleLerp(camYaw, targetYaw, 1 - Math.exp(-4.5 * dt));
    let dist = 8.6 + speedAbs * 0.05, height = 3.1;
    if (camMode === 1) { dist = 15; height = 6; }
    if (camMode === 2) {
      // hood cam: on the nose, looking forward
      const fwd = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
      const p = car.group.position.clone().addScaledVector(fwd, car.spec.len * 0.36);
      p.y = 1.35;
      camera.position.copy(p);
      const look = p.clone().addScaledVector(fwd, 12); look.y = 1.1;
      camera.lookAt(look);
      return;
    }
    const back = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const desired = car.group.position.clone().addScaledVector(back, -dist);
    desired.y = height + camPitch * 2;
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
    const gp = playerPerson.group.position;
    const dist = camMode === 1 ? 11 : (insideHouse ? 3.4 : 6.2);
    const back = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const desired = gp.clone().addScaledVector(back, -dist);
    desired.y = insideHouse ? gp.y + 2.1 : gp.y + 2.6 + camPitch * 4; // stay under the ceiling indoors
    desired.x = clamp(desired.x, -WORLD - 4, WORLD + 4);
    desired.z = clamp(desired.z, -WORLD - 4, WORLD + 4);
    if (insideHouse) {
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
  const S = 160, scale = S / (WORLD * 2 + 10);
  const px = x => (x + WORLD + 5) * scale;
  mm.clearRect(0, 0, S, S);
  mm.fillStyle = '#3d5a2e'; mm.fillRect(0, 0, S, S);
  mm.fillStyle = '#55585c';
  for (const r of ROADS) { mm.fillRect(px(r) - 3, 0, 6, S); mm.fillRect(0, px(r) - 3, S, 6); }
  mm.fillStyle = '#8a7a63';
  for (const h of houseBounds) mm.fillRect(px(h.minX), px(h.minZ), Math.max(2, (h.maxX - h.minX) * scale), Math.max(2, (h.maxZ - h.minZ) * scale));
  mm.fillStyle = '#d8d8d8';
  for (const c of parkedCars) { mm.beginPath(); mm.arc(px(c.group.position.x), px(c.group.position.z), 1.6, 0, 7); mm.fill(); }
  mm.fillStyle = '#ffb340';
  for (const c of trafficCars) { mm.beginPath(); mm.arc(px(c.group.position.x), px(c.group.position.z), 1.8, 0, 7); mm.fill(); }
  const focus = driving ? currentCar.group.position : playerPerson.group.position;
  const heading = driving ? currentCar.heading : playerPerson.group.rotation.y;
  mm.save();
  mm.translate(px(focus.x), px(focus.z));
  mm.rotate(-heading + Math.PI);
  mm.fillStyle = '#ff4545';
  mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4, 5); mm.lineTo(-4, 5); mm.closePath(); mm.fill();
  mm.restore();
}

/* ---------- HUD ---------- */
function updateHUD(fwdSpeed) {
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
  updatePrompt();
}

/* ---------- input ---------- */
window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (!started) return;
  if (e.code === 'KeyE' || e.code === 'KeyF') toggleCar();
  if (e.code === 'KeyC') { camMode = (camMode + 1) % 4; if (camMode === 3) camFrontYaw = currentCar.heading; showMsg(['📷 Chase camera', '📷 Far camera', '📷 Hood camera', '📷 Front camera'][camMode], 1000); }
  if (e.code === 'KeyA' && driving) aDownAt = performance.now();
  if (e.code === 'KeyG' && !driving && nearDoor) {
    nearDoor.doorManual = !nearDoor.doorManual;
    doorSound();
    showMsg(nearDoor.doorManual ? '🚪 Front door opened' : '🚪 Front door closed', 1200);
  }
  if (e.code === 'KeyH' && driving) hornSound();
  if (e.code === 'KeyM') toggleMute();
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
document.querySelectorAll('#touch button[data-tk]').forEach(btn => {
  const tk = btn.dataset.tk;
  const on = e => { e.preventDefault(); btn.classList.add('on'); if (tk === 'enter') toggleCar(); else keys[touchMap[tk]] = true; };
  const off = e => { e.preventDefault(); btn.classList.remove('on'); if (touchMap[tk]) keys[touchMap[tk]] = false; };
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
}
$('soundBtn').addEventListener('click', () => { toggleMute(); canvas.focus(); });
$('helpBtn').addEventListener('click', () => $('help').classList.remove('hidden'));
$('helpClose').addEventListener('click', () => { $('help').classList.add('hidden'); canvas.focus(); });
$('resetBtn').addEventListener('click', () => {
  const car = driving ? currentCar : (nearCar || currentCar);
  car.vel.set(0, 0, 0);
  const spots = [[HOME_SPAWN.x, HOME_SPAWN.z, HOME_SPAWN.heading], [-30, -26.8, Math.PI / 2], [33.2, -30, Math.PI], [-26.8, 30, -Math.PI / 2]];
  const s = pick(spots);
  car.group.position.set(s[0], 0, s[1]); car.heading = s[2]; car.group.rotation.y = s[2];
  car.damage = Math.max(0, car.damage - 25);
  camYawOff = 0;
  clearPoliceChase(false);
  showMsg('↺ Car reset to the road', 1300);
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

/* ---------- resize ---------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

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
      fwdSpeed = updateDriving(dt);
    } else {
      updateFoot(dt); // on-foot camera yaw is driven directly by drag/arrows — steady, no momentum
    }
    // guards: a glitch in traffic/doors must never freeze the whole game
    try { updateTraffic(dt, elapsed); } catch (e) { if (!window.__trafficErr) { window.__trafficErr = 1; console.error('traffic update failed', e); } }
    updatePedestrians(dt);
    try { updateHouseDoors(dt); } catch (e) { if (!window.__houseErr) { window.__houseErr = 1; console.error('house update failed', e); } }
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
  // traffic lights cycle
  for (const tl of trafficLights) {
    const phase = ((elapsed + tl.phase) % 12);
    const state = phase < 5 ? 2 : phase < 6.5 ? 1 : 0; // green, amber, red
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
