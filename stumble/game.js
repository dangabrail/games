// Stumble Royale — an original 3D bean battle-royale racer (32 beans, 3 rounds).
// Gameplay inspired by party-endurance racers; all art/code/names are original.
import * as THREE from 'three';

/* ============================== Save data ============================== */
const SAVE_KEY = 'stumble-royale-v1';
// Costumes: each skin is a distinct outfit with its own accessories/silhouette,
// not just a recolour. `look` selects the costume builder in buildCostume().
const SKINS = [
  { name: 'Classic Bean',  emoji: '🫘', look: 'classic',   body: 0xe8344b, belly: 0xff8fa3, pants: 0x3742fa, price: 0 },
  { name: 'Party Animal',  emoji: '🎉', look: 'party',     body: 0xff6ec7, belly: 0xffd1ee, pants: 0x2f9df4, price: 100 },
  { name: 'Cap Captain',   emoji: '🧢', look: 'cap',       body: 0x2f9df4, belly: 0xbfe6ff, pants: 0xffffff, price: 150 },
  { name: 'Propeller Kid', emoji: '🚁', look: 'propeller', body: 0xffb703, belly: 0xffe9a8, pants: 0xe8344b, price: 200 },
  { name: 'Pirate Bean',   emoji: '🏴‍☠️', look: 'pirate',    body: 0x8a5a33, belly: 0xf2ddae, pants: 0x22223a, price: 300 },
  { name: 'Robot Bean',    emoji: '🤖', look: 'robot',     body: 0xb8c4d4, belly: 0xe8eef7, pants: 0x5b6b82, price: 400, metal: 0.85, rough: 0.32 },
  { name: 'Dino Bean',     emoji: '🦖', look: 'dino',      body: 0x7bc82f, belly: 0xe2f7b0, pants: 0x2f9df4, price: 500 },
  { name: 'Astro Bean',    emoji: '👨‍🚀', look: 'astro',     body: 0xf2f4f8, belly: 0xffffff, pants: 0xff8c42, price: 600 },
  { name: 'Super Bean',    emoji: '🦸', look: 'hero',      body: 0x3742fa, belly: 0x9db4ff, pants: 0xffd23f, price: 800 },
  { name: 'Royal Bean',    emoji: '👑', look: 'royal',     body: 0x9b4dff, belly: 0xdcc2ff, pants: 0xf4c542, price: 1200 },
];
let save = { coins: 120, gems: 5, trophies: 0, skin: 0, owned: [0], name: 'You' };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s === 'object') save = Object.assign(save, s); } catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

const BOT_NAMES = ['Blobby','Wobbles','Noodle','Pudding','Sir Bounces','Mochi','Pickles','Socks','Bongo','Waffles','Gumbo','Pebble','Turbo','Mallow','Ziggy','Bubbles','Custard','Nugget','Pixel','Rocco','Slinky','Tofu','Umberto','Violetta','Waldo','Yeti','Zelda','Marbles','Cupcake','Dumpling','Finn'];
const BOT_COLORS = [0xe8344b,0x2f9df4,0x7bc82f,0x9b4dff,0xffb703,0xff6ec7,0x2ed3b7,0xff7b3f,0x3f6dff,0xf441a6,0x31c453,0xffd23f];

/* ============================== Audio ============================== */
let audioCtx = null, soundOn = true;
function ac() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(f0, f1, dur, type = 'sine', vol = 0.12, delay = 0) {
  if (!soundOn) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  click() { tone(700, 900, 0.08, 'square', 0.06); },
  jump() { tone(420, 900, 0.16, 'sine', 0.10); },
  dive() { tone(800, 250, 0.2, 'sawtooth', 0.05); },
  bounce() { tone(180, 520, 0.14, 'square', 0.10); },
  boing() { tone(160, 700, 0.28, 'sine', 0.14); },
  hit() { tone(220, 90, 0.18, 'square', 0.12); },
  splash() { tone(500, 120, 0.25, 'sine', 0.10); },
  count() { tone(440, 440, 0.12, 'square', 0.10); },
  go() { tone(880, 880, 0.3, 'square', 0.12); },
  qualify() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.13, i * 0.1)); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.13, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.11, i * 0.14)); },
};

/* ============================== Dance music (original funk loop) ============================== */
let danceTimer = null, danceGain = null, danceStep = 0, danceNextT = 0, noiseBuf = null;
function ensureNoise(c) {
  if (noiseBuf) return noiseBuf;
  const len = Math.floor(c.sampleRate * 0.5);
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function startDanceMusic() {
  if (danceTimer) return;
  const c = ac(); if (!c) return;
  ensureNoise(c);
  danceGain = c.createGain(); danceGain.gain.value = soundOn ? 0.5 : 0; danceGain.connect(c.destination);
  danceStep = 0; danceNextT = c.currentTime + 0.08;
  const spb = 60 / 112 / 4; // 16th notes @112bpm
  const bassSeq = [0, -1, 0, -1, 12, -1, 0, -1, 0, -1, 0, -1, 10, -1, 12, 7];
  const leadSeq = [12, -1, -1, 15, -1, -1, 19, -1, 15, -1, 12, -1, 15, -1, 10, -1];
  const baseFreq = 55; // A1
  function envOsc(freq, t, dur, type, vol, glideTo) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(danceGain); o.start(t); o.stop(t + dur + 0.03);
  }
  function noiseHit(t, dur, vol, rate) {
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = rate || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(g).connect(danceGain); src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.03);
  }
  function schedule() {
    if (danceGain) danceGain.gain.value = soundOn ? 0.5 : 0;
    while (danceNextT < c.currentTime + 0.3) {
      const s = danceStep % 16, t = danceNextT;
      const b = bassSeq[s];
      if (b >= 0) envOsc(baseFreq * Math.pow(2, b / 12), t, spb * 0.95, 'sawtooth', 0.16);
      if (s % 4 === 0) envOsc(150, t, 0.12, 'sine', 0.5, 42); // kick
      if (s === 4 || s === 12) { noiseHit(t, 0.13, 0.2, 0.9); envOsc(190, t, 0.08, 'triangle', 0.12); } // snare
      if (s % 4 === 2) noiseHit(t, 0.04, 0.07, 2.2); // offbeat hat
      if (s % 8 === 6) noiseHit(t, 0.07, 0.05, 2.6); // extra hat tick
      const ld = leadSeq[s];
      if (ld >= 0 && Math.floor(danceStep / 16) % 2 === 1) envOsc(baseFreq * 4 * Math.pow(2, ld / 12), t, spb * 1.6, 'triangle', 0.07);
      danceNextT += spb; danceStep++;
    }
  }
  danceTimer = setInterval(schedule, 90);
}
function stopDanceMusic() {
  if (danceTimer) { clearInterval(danceTimer); danceTimer = null; }
  if (danceGain) { try { danceGain.disconnect(); } catch (e) {} danceGain = null; }
}

/* ============================== DOM ============================== */
const $ = id => document.getElementById(id);
const els = {
  canvas: $('world'), hud: $('hud'), lobby: $('lobby'), result: $('result'), pauseMenu: $('pause-menu'),
  place: $('hud-place'), qual: $('hud-qual'), round: $('hud-round'), timer: $('hud-timer'),
  bar: $('progress-bar'), banner: $('position-banner'), countdown: $('countdown'), toast: $('toast'),
  coins: $('cur-coins'), gems: $('cur-gems'), trophies: $('cur-trophies'),
  rEmoji: $('result-emoji'), rTitle: $('result-title'), rSub: $('result-sub'),
  rRewards: $('result-rewards'), listQualified: $('list-qualified'), listEliminated: $('list-eliminated'),
  boardRed: $('board-eliminated'), boardGreen: $('board-qualified'),
  btnNext: $('btn-next'), btnAgain: $('btn-again'), touch: $('touch'), feed: $('feed'),
  courseSelect: $('course-select'), courseGrid: $('course-grid'),
  courseRoundLabel: $('course-round-label'), courseSubLabel: $('course-sub-label'),
};

function pushFeed(msg, isMe = false) {
  const div = document.createElement('div');
  div.className = 'feed-item' + (isMe ? ' me' : '');
  div.textContent = msg;
  els.feed.prepend(div);
  while (els.feed.children.length > 4) els.feed.lastChild.remove();
  setTimeout(() => div.classList.add('fading'), 3400);
  setTimeout(() => div.remove(), 4000);
}

let toastTimer = null;
function toast(msg, ms = 2200) {
  els.toast.textContent = msg; els.toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
}
function banner(msg, ms = 1600) {
  els.banner.textContent = msg; els.banner.hidden = false;
  clearTimeout(banner._t); banner._t = setTimeout(() => { els.banner.hidden = true; }, ms);
}
function refreshCurrency() {
  els.coins.textContent = save.coins; els.gems.textContent = save.gems; els.trophies.textContent = save.trophies;
}

/* ============================== Three setup ============================== */
const renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
(function skyGradient() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2f7fe8'); gr.addColorStop(0.45, '#67b8ff'); gr.addColorStop(0.75, '#a8dcff'); gr.addColorStop(1, '#d6f2ff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  scene.background = new THREE.CanvasTexture(cv);
})();
scene.fog = new THREE.Fog(0xa8dcff, 60, 175);

// Per-course mood skies/lighting (day / sunset / night / storm)
const SKY3 = (() => {
  function make(stops) {
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(cv);
  }
  return {
    day: scene.background,
    sunset: make([[0, '#3b4a8a'], [0.4, '#c95f7a'], [0.72, '#ff9e5e'], [1, '#ffd9a0']]),
    night: make([[0, '#060a24'], [0.5, '#14245a'], [0.8, '#2b3a75'], [1, '#46589e']]),
    storm: make([[0, '#46536a'], [0.5, '#71859e'], [0.8, '#a8bccc'], [1, '#cfdde8']]),
  };
})();
const MOODS = {
  day:    { sky: 'day',    fog: 0xa8dcff, sun: 0xffffff, sunI: 1.6,  hemi: 0.95, hemiC: 0xcfe8ff },
  sunset: { sky: 'sunset', fog: 0xffb27a, sun: 0xffb27a, sunI: 1.25, hemi: 0.65, hemiC: 0xffd2b0 },
  night:  { sky: 'night',  fog: 0x33477e, sun: 0xa8bfff, sunI: 0.95, hemi: 0.45, hemiC: 0x8fa8e8 },
  storm:  { sky: 'storm',  fog: 0x9db2c4, sun: 0xdfe8f2, sunI: 1.15, hemi: 0.7,  hemiC: 0xc4d4e4 },
};
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
camera.position.set(14, 10, 22);

const hemiLight = new THREE.HemisphereLight(0xcfe8ff, 0x3a7d4f, 0.95);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -26;
sun.shadow.camera.far = 90; sun.shadow.bias = -0.0004;
scene.add(sun); scene.add(sun.target);

// Glowing sun sprite that follows the camera at a distance
const sunSprite = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.25, 'rgba(255,230,140,0.95)'); gr.addColorStop(1, 'rgba(255,210,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(46, 46, 1); scene.add(sp); return sp;
})();

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + '|' + (opts.rough ?? 0.75);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.75, metalness: 0 }));
  return matCache.get(key);
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const ballGeo = new THREE.SphereGeometry(1, 20, 14);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14);

const topMatCache = new Map();
const waterTextures = [];
function topMaterial(color, water = false) {
  const cacheKey = color + (water ? 'w' : '');
  if (topMatCache.has(cacheKey)) return topMatCache.get(cacheKey);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const base = '#' + color.toString(16).padStart(6, '0');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (water) {
    // wavy slide stripes
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 5;
    for (let row = 0; row < 4; row++) {
      g.beginPath();
      for (let x = 0; x <= 128; x += 8) {
        const y = 18 + row * 32 + Math.sin(x / 14 + row) * 5;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  } else {
    // subtle diagonal sheen stripes
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = -128; i < 256; i += 32) { g.save(); g.translate(i, 0); g.rotate(0.6); g.fillRect(0, -40, 12, 220); g.restore(); }
  }
  // speckles for a lightly textured toy-plastic feel
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  // white edge trim
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 7; g.strokeRect(4, 4, 120, 120);
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(11, 11, 106, 106);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (water) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; waterTextures.push(tex); }
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: water ? 0.25 : 0.62 });
  topMatCache.set(cacheKey, m);
  return m;
}
function sideMaterial(color) {
  const key = 'side' + color;
  if (topMatCache.has(key)) return topMatCache.get(key);
  const c = new THREE.Color(color).multiplyScalar(0.68);
  const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  topMatCache.set(key, m);
  return m;
}
function checkerTexture(c1 = '#ffffff', c2 = '#22223a', cells = 8) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); const s = 128 / cells;
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    g.fillStyle = (x + y) % 2 ? c1 : c2; g.fillRect(x * s, y * s, s, s);
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* Sky decor: clouds + distant islands */
const decorGroup = new THREE.Group(); scene.add(decorGroup);
(function buildDecor() {
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 });
  const rng = mulberry(777);
  for (let i = 0; i < 16; i++) {
    const cl = new THREE.Group();
    const n = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      const s = new THREE.Mesh(ballGeo, cloudMat);
      s.position.set(j * 1.6 - n, rng() * 0.7, rng() * 1.2);
      s.scale.set(2.2 + rng() * 2, 1 + rng() * 0.6, 1.6 + rng());
      cl.add(s);
    }
    cl.position.set((rng() - 0.5) * 220, 26 + rng() * 16, 30 - rng() * 260);
    decorGroup.add(cl);
  }
  for (let i = 0; i < 8; i++) {
    const isl = new THREE.Group();
    const coneH = 10 + rng() * 10;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9 + rng() * 7, coneH, 7), mat(0x57b26a));
    cone.position.y = -4; isl.add(cone);
    const topY = -4 + coneH / 2;
    const sand = new THREE.Mesh(cylGeo, mat(0xf2ddae));
    sand.scale.set(3.2, 0.8, 3.2); sand.position.y = topY - 0.2; isl.add(sand);
    // little blob trees
    for (let ti = 0; ti < 3; ti++) {
      const trunk = new THREE.Mesh(cylGeo, mat(0x8a5a33));
      trunk.scale.set(0.25, 1.4, 0.25);
      trunk.position.set((rng() - 0.5) * 3.5, topY + 0.8, (rng() - 0.5) * 3.5);
      isl.add(trunk);
      const leaf = new THREE.Mesh(ballGeo, mat(ti % 2 ? 0x2faf4f : 0x7bc82f));
      leaf.scale.set(1.5, 1.3, 1.5);
      leaf.position.set(trunk.position.x, topY + 2.0, trunk.position.z);
      isl.add(leaf);
    }
    const side = i % 2 ? 1 : -1;
    isl.position.set(side * (38 + rng() * 30), -3, -rng() * 240);
    decorGroup.add(isl);
  }
  // Sea far below
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x1f8fe0, roughness: 0.4 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -14, -120); decorGroup.add(sea);
})();

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================== Bean players ============================== */
function nameSprite(text, isMe) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = 'rgba(20,24,50,0.85)';
  g.strokeText(text, 128, 34); g.fillStyle = isMe ? '#ffd23f' : '#ffffff'; g.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.3, 0.58, 1); sp.position.y = 2.05;
  return sp;
}

function buildHat(type, colorA, colorB) {
  const hat = new THREE.Group();
  let spin = null;
  if (type === 1) { // party cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 14), new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.6 }));
    cone.position.y = 0.28; cone.rotation.z = 0.16; cone.castShadow = true; hat.add(cone);
    const pom = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
    pom.scale.setScalar(0.13); pom.position.set(-0.09, 0.58, 0); hat.add(pom);
  } else if (type === 2) { // cap
    const capMat = new THREE.MeshStandardMaterial({ color: colorA, roughness: 0.6 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    dome.scale.set(1, 0.72, 1); dome.position.y = 0.02; dome.castShadow = true; hat.add(dome);
    const brim = new THREE.Mesh(boxGeo, capMat);
    brim.scale.set(0.42, 0.06, 0.34); brim.position.set(0, 0.03, 0.40); brim.rotation.x = 0.12; hat.add(brim);
    const button = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xffffff }));
    button.scale.setScalar(0.08); button.position.y = 0.27; hat.add(button);
  } else if (type === 3) { // propeller
    const stick = new THREE.Mesh(cylGeo, new THREE.MeshStandardMaterial({ color: 0x8d99ae }));
    stick.scale.set(0.05, 0.34, 0.05); stick.position.y = 0.17; hat.add(stick);
    spin = new THREE.Group(); spin.position.y = 0.36;
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.5 }));
      blade.scale.set(0.42, 0.035, 0.13); blade.position.x = s * 0.21; spin.add(blade);
    }
    hat.add(spin);
  }
  hat.position.y = 1.46;
  hat.userData.spin = spin;
  return hat;
}
// Builds the distinct outfit/accessories for a costume look.
// Returns { group, spin, cape } — spin = propeller blades, cape = fluttering pivot.
function buildCostume(look, cols) {
  const g = new THREE.Group();
  let spin = null, cape = null;
  const std = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  if (look === 'party') {
    g.add(buildHat(1, cols.pants, cols.body));
    // Bowtie
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 10), std(cols.pants));
      wing.rotation.z = s * Math.PI / 2; wing.position.set(s * 0.13, 1.0, 0.44); g.add(wing);
    }
    const knot = new THREE.Mesh(ballGeo, std(0xffffff)); knot.scale.setScalar(0.07); knot.position.set(0, 1.0, 0.46); g.add(knot);
  } else if (look === 'cap') {
    g.add(buildHat(2, cols.pants, cols.body));
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 10, 20), std(cols.body));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.34; scarf.scale.set(1, 1, 0.7); g.add(scarf);
  } else if (look === 'propeller') {
    const h = buildHat(3, cols.pants, cols.body); g.add(h); spin = h.userData.spin;
    const pack = new THREE.Mesh(boxGeo, std(cols.pants));
    pack.scale.set(0.56, 0.72, 0.26); pack.position.set(0, 1.0, -0.5); pack.castShadow = true; g.add(pack);
    const pocket = new THREE.Mesh(boxGeo, std(0xffffff));
    pocket.scale.set(0.36, 0.3, 0.06); pocket.position.set(0, 0.92, -0.65); g.add(pocket);
  } else if (look === 'pirate') {
    const bandana = new THREE.Mesh(new THREE.SphereGeometry(0.40, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0xe8344b, 0.7));
    bandana.scale.set(1.15, 0.75, 1.15); bandana.position.y = 1.38; bandana.rotation.z = 0.18; bandana.castShadow = true; g.add(bandana);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 8), std(0xe8344b, 0.7));
    knot.position.set(0.42, 1.42, -0.18); knot.rotation.z = -0.9; g.add(knot);
    // Eyepatch over the right eye + gold earring
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), std(0x181824, 0.4));
    patch.rotation.x = Math.PI / 2 - 0.25; patch.position.set(0.17, 1.22, 0.46); g.add(patch);
    const strap = new THREE.Mesh(boxGeo, std(0x181824, 0.4));
    strap.scale.set(0.62, 0.05, 0.03); strap.position.set(0, 1.36, 0.42); strap.rotation.z = 0.5; g.add(strap);
    const earring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 8, 16), new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.8, roughness: 0.3 }));
    earring.position.set(-0.46, 1.08, 0.05); g.add(earring);
  } else if (look === 'robot') {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd7e0ec, metalness: 0.9, roughness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x232838, metalness: 0.6, roughness: 0.4 });
    // Antenna with glowing tip
    const rod = new THREE.Mesh(cylGeo, chrome); rod.scale.set(0.045, 0.4, 0.045); rod.position.y = 1.66; g.add(rod);
    const tip = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0xff5d73 }));
    tip.scale.setScalar(0.1); tip.position.y = 1.9; g.add(tip);
    // Ear discs
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), chrome);
      ear.rotation.z = Math.PI / 2; ear.position.set(s * 0.48, 1.2, 0); g.add(ear);
    }
    // Visor with glowing eyes (covers the bean eyes)
    const visor = new THREE.Mesh(boxGeo, dark);
    visor.scale.set(0.58, 0.24, 0.08); visor.position.set(0, 1.2, 0.43); g.add(visor);
    for (const s of [-1, 1]) {
      const eyeGlow = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0x54f0ff }));
      eyeGlow.scale.set(0.07, 0.045, 0.02); eyeGlow.position.set(s * 0.15, 1.2, 0.48); g.add(eyeGlow);
    }
    // Chest panel with buttons
    const panel = new THREE.Mesh(boxGeo, dark);
    panel.scale.set(0.42, 0.34, 0.06); panel.position.set(0, 0.82, 0.42); g.add(panel);
    [0xff5d73, 0x3ddc5a, 0xffd23f].forEach((c, i) => {
      const b = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: c }));
      b.scale.setScalar(0.045); b.position.set((i - 1) * 0.13, 0.84, 0.46); g.add(b);
    });
  } else if (look === 'dino') {
    const spikeMat = std(cols.pants, 0.5);
    const spikes = [
      [0, 1.42, -0.16, -0.35, 1.0], [0, 1.22, -0.38, -0.8, 0.9],
      [0, 0.96, -0.46, -1.1, 0.8], [0, 0.70, -0.44, -1.35, 0.65],
    ];
    for (const [sx, sy, sz, rx, sc] of spikes) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11 * sc, 0.34 * sc, 8), spikeMat);
      sp.position.set(sx, sy, sz); sp.rotation.x = rx; sp.castShadow = true; g.add(sp);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.6, 10), std(cols.body, 0.55));
    tail.position.set(0, 0.30, -0.52); tail.rotation.x = 1.95; g.add(tail);
  } else if (look === 'astro') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.28, roughness: 0.08, depthWrite: false }));
    helmet.position.y = 1.02; g.add(helmet);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 10, 24), std(0xff8c42, 0.4));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.52; g.add(rim);
    const pack = new THREE.Mesh(boxGeo, std(0xdfe6f2, 0.45));
    pack.scale.set(0.58, 0.74, 0.28); pack.position.set(0, 1.02, -0.52); pack.castShadow = true; g.add(pack);
    for (const s of [-1, 1]) {
      const tank = new THREE.Mesh(cylGeo, std(0x9fb4cc, 0.35));
      tank.scale.set(0.09, 0.5, 0.09); tank.position.set(s * 0.16, 1.08, -0.68); g.add(tank);
    }
    const chest = new THREE.Mesh(boxGeo, std(0x3742fa, 0.5));
    chest.scale.set(0.34, 0.26, 0.06); chest.position.set(0, 0.92, 0.44); g.add(chest);
  } else if (look === 'hero') {
    // Cape on a shoulder pivot so it can flutter
    cape = new THREE.Group(); cape.position.set(0, 1.38, -0.40);
    const capeMesh = new THREE.Mesh(boxGeo, std(0xe8344b, 0.65));
    capeMesh.scale.set(0.8, 1.05, 0.05); capeMesh.position.set(0, -0.5, -0.06); capeMesh.castShadow = true; cape.add(capeMesh);
    const emblem = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 4), std(0xffd23f, 0.4));
    emblem.rotation.x = Math.PI; emblem.rotation.y = Math.PI / 4; emblem.position.set(0, 1.05, 0.46); emblem.scale.set(1, 1, 0.4); g.add(emblem);
    g.add(cape);
    // Mask with white eye lenses
    const mask = new THREE.Mesh(boxGeo, std(0x181824, 0.5));
    mask.scale.set(0.56, 0.2, 0.07); mask.position.set(0, 1.21, 0.43); g.add(mask);
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      lens.scale.set(0.09, 0.055, 0.02); lens.position.set(s * 0.16, 1.21, 0.475); g.add(lens);
    }
  } else if (look === 'royal') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.75, roughness: 0.25 });
    const band = new THREE.Mesh(cylGeo, gold); band.scale.set(0.30, 0.16, 0.30); band.position.y = 1.52; band.castShadow = true; g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 6), gold);
      spike.position.set(Math.cos(a) * 0.24, 1.70, Math.sin(a) * 0.24); g.add(spike);
      const gemC = [0xe8344b, 0x2f9df4, 0x3ddc5a, 0xff6ec7, 0xffd23f][i];
      const gem = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: gemC }));
      gem.scale.setScalar(0.055); gem.position.set(Math.cos(a) * 0.30, 1.52, Math.sin(a) * 0.30); g.add(gem);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 10, 22), std(0xffffff, 0.9));
    collar.rotation.x = Math.PI / 2; collar.position.y = 1.30; collar.scale.set(1, 1, 0.65); g.add(collar);
  }
  return { group: g, spin, cape };
}

function buildBean(def) {
  const group = new THREE.Group();
  const inner = new THREE.Group(); group.add(inner);
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.body, roughness: def.rough ?? 0.55, metalness: def.metal ?? 0 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: def.belly, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: def.pants, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.55, 6, 16), bodyMat);
  body.position.y = 0.98; body.castShadow = true; inner.add(body);
  const belly = new THREE.Mesh(ballGeo, bellyMat);
  belly.scale.set(0.30, 0.38, 0.20); belly.position.set(0, 0.88, 0.30); inner.add(belly);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x1c1c28, roughness: 0.3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(ballGeo, eyeMat);
    eye.scale.set(0.125, 0.16, 0.07); eye.position.set(sx * 0.17, 1.2, 0.40); inner.add(eye);
    const pupil = new THREE.Mesh(ballGeo, pupilMat);
    pupil.scale.set(0.055, 0.075, 0.03); pupil.position.set(sx * 0.17, 1.23, 0.465); inner.add(pupil);
    const glint = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.scale.setScalar(0.022); glint.position.set(sx * 0.17 - 0.02, 1.27, 0.49); inner.add(glint);
    const cheek = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xff9db0, transparent: true, opacity: 0.65, roughness: 1 }));
    cheek.scale.set(0.075, 0.05, 0.02); cheek.position.set(sx * 0.29, 1.06, 0.38); inner.add(cheek);
  }
  // Smile
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 14, Math.PI), pupilMat);
  mouth.position.set(0, 1.09, 0.44); mouth.rotation.z = Math.PI; mouth.rotation.x = -0.15;
  inner.add(mouth);
  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.47, 1.18, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.3, 4, 10), bodyMat);
    arm.position.y = -0.26; arm.castShadow = true; pivot.add(arm);
    pivot.rotation.z = sx * 0.25;
    inner.add(pivot); arms.push(pivot);
  }
  const feet = [];
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    const footG = new THREE.Group();
    const sole = new THREE.Mesh(boxGeo, soleMat);
    sole.scale.set(0.32, 0.10, 0.46); sole.position.y = -0.08; footG.add(sole);
    const upper = new THREE.Mesh(boxGeo, pantsMat);
    upper.scale.set(0.29, 0.17, 0.42); upper.position.set(0, 0.03, -0.01); upper.castShadow = true; footG.add(upper);
    footG.position.set(sx * 0.23, 0.13, 0.04);
    inner.add(footG); feet.push(footG);
  }
  const costume = buildCostume(def.look || 'classic', { body: def.body, pants: def.pants, belly: def.belly });
  inner.add(costume.group);
  // Crown (shown when champion)
  const crown = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.25, metalness: 0.7 });
  const band = new THREE.Mesh(cylGeo, gold); band.scale.set(0.30, 0.16, 0.30); crown.add(band);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), gold);
    const a = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.24, 0.18, Math.sin(a) * 0.24); crown.add(spike);
  }
  const gem = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xe8344b, roughness: 0.2 }));
  gem.scale.setScalar(0.08); gem.position.set(0, 0, 0.30); crown.add(gem);
  crown.position.y = 1.62; crown.visible = false; inner.add(crown);

  group.add(nameSprite(def.name, !!def.isPlayer));
  return { group, inner, bodyMat, bellyMat, pantsMat, arms, feet, crown, costumeG: costume.group, hatSpin: costume.spin, cape: costume.cape };
}

function makePlayer(i, def) {
  const b = buildBean(def);
  scene.add(b.group);
  return {
    idx: i, isPlayer: !!def.isPlayer, name: def.name,
    group: b.group, inner: b.inner, mats: { body: b.bodyMat, belly: b.bellyMat, pants: b.pantsMat },
    arms: b.arms, feet: b.feet, crown: b.crown, costumeG: b.costumeG, hatSpin: b.hatSpin, cape: b.cape,
    vel: new THREE.Vector3(), radius: 0.45, height: 1.55,
    grounded: false, groundPlat: null, facing: Math.PI,
    runPhase: Math.random() * 6, idlePhase: Math.random() * 6,
    lane: (Math.random() - 0.5) * 10, laneTimer: Math.random() * 3,
    skill: def.isPlayer ? 1 : (def.skill ?? (0.4 + Math.random() * 0.55)),
    speed: def.isPlayer ? 8.4 : (def.speed ?? (6.9 + Math.random() * 1.9)),
    cpIdx: 0, respawn: new THREE.Vector3(),
    finished: false, place: 0, stun: 0, spinCd: 0, bumpCd: 0, padCd: 0, diveT: 0, diveDir: new THREE.Vector3(),
    emoteT: 0, emoteType: 0, squash: 0, active: true, jumpHeld: false,
    shoveCd: 0, punchT: 0, dustT: 0,
    aiJumpCd: 0, wanderPhase: Math.random() * 12,
  };
}
let players = [];
function createPlayers() {
  for (const p of players) scene.remove(p.group);
  players = [];
  const mySkin = SKINS[save.skin] || SKINS[0];
  players.push(makePlayer(0, { name: save.name || 'You', isPlayer: true, body: mySkin.body, belly: mySkin.belly, pants: mySkin.pants, look: mySkin.look, metal: mySkin.metal, rough: mySkin.rough }));
  for (let i = 0; i < TOTAL_PLAYERS - 1; i++) {
    const c = BOT_COLORS[Math.floor(Math.random() * BOT_COLORS.length)];
    // Random distinct costume per bot (classic is most common)
    const ci = Math.random() < 0.3 ? 0 : Math.floor(Math.random() * SKINS.length);
    const cs = SKINS[ci];
    const pantsC = BOT_COLORS[Math.floor(Math.random() * BOT_COLORS.length)];
    // Skill tiers: a few elites are FASTER than you (you have to be very good),
    // plenty are slower. Player base speed is 8.4.
    const roll = Math.random();
    let bSpeed, bSkill;
    if (roll < 0.18) { bSpeed = 8.8 + Math.random() * 0.9; bSkill = 0.85 + Math.random() * 0.15; }      // elite
    else if (roll < 0.48) { bSpeed = 8.1 + Math.random() * 0.7; bSkill = 0.65 + Math.random() * 0.2; }  // good
    else if (roll < 0.78) { bSpeed = 7.3 + Math.random() * 0.8; bSkill = 0.45 + Math.random() * 0.25; } // medium
    else { bSpeed = 6.1 + Math.random() * 1.1; bSkill = 0.2 + Math.random() * 0.3; }                    // slower
    players.push(makePlayer(i + 1, { name: BOT_NAMES[i % BOT_NAMES.length], body: c, belly: 0xffffff, pants: Math.random() < 0.5 ? cs.pants : pantsC, look: cs.look, metal: cs.metal, rough: cs.rough, speed: bSpeed, skill: bSkill }));
    const p = players[players.length - 1];
    p.mats.belly.color.setHSL(Math.random(), 0.4, 0.82);
  }
}
const me = () => players[0];

/* ============================== Course building ============================== */
// Format: 25 beans race -> top 15 qualify -> 5 race -> top 5 qualify -> final, 1 winner takes the crown.
const ROUNDS = [
  { name: 'ROUND 1 · COLOR DASH', qual: 15, limit: 210, palette: [0xff5d73, 0x2f9df4, 0xffd23f, 0x7bc82f, 0x9b4dff, 0xff8c42], seed: 1234 },
  { name: 'ROUND 2 · BUMPER BAY', qual: 5, limit: 190, palette: [0x2ed3b7, 0xff6ec7, 0x3f6dff, 0xffb703, 0x7bc82f, 0xe8344b], seed: 987 },
  { name: 'FINAL · CROWN CLIMB', qual: 1, limit: 170, palette: [0x9b4dff, 0xe8344b, 0xffb703, 0x22223a], seed: 555 },
];
const TOTAL_PLAYERS = 25;

// 15 pickable courses. difficulty 1 (easy) .. 5 (extreme) also speeds up sweepers,
// hammers, rolling balls and fans. Sections named after builders in buildCourse().
const COURSES = [
  { name: 'Sunny Dash',       emoji: '☀️', difficulty: 1, seed: 101, palette: [0xffd23f, 0xff8c42, 0xff5d73, 0x7bc82f], sections: ['stones', 'spinnerBridge', 'bumpers', 'stairs'] },
  { name: 'Bouncy Meadow',    emoji: '🌸', difficulty: 1, seed: 202, palette: [0x7bc82f, 0x3ddc5a, 0xffd23f, 0xff6ec7], sections: ['bumpers', 'stones', 'leap', 'spinnerBridge'] },
  { name: 'Wobbly Beams',     emoji: '🎢', difficulty: 2, seed: 303, mood: 'sunset', palette: [0x2f9df4, 0x9b4dff, 0xff6ec7, 0x2ed3b7], sections: ['beams', 'stones', 'stairs', 'bumpers'] },
  { name: 'Splash Slide',     emoji: '💦', difficulty: 1, seed: 404, palette: [0x2f9df4, 0x54c8ff, 0x2ed3b7, 0xffd23f], sections: ['waterslide', 'stones', 'waterslide', 'bumpers'] },
  { name: 'Fan Zone Frenzy',  emoji: '🌪️', difficulty: 2, seed: 505, palette: [0x9b4dff, 0x3f6dff, 0xff8c42, 0x7bc82f], sections: ['fans', 'spinnerBridge', 'moving', 'bumpers'] },
  { name: 'Hammer Time',      emoji: '🔨', difficulty: 3, seed: 606, palette: [0xff8c42, 0xe8344b, 0xffd23f, 0x22223a], sections: ['hammers', 'stones', 'spinnerBridge', 'leap'] },
  { name: 'Ferry Crossing',   emoji: '⛴️', difficulty: 3, seed: 707, palette: [0x2ed3b7, 0xffb703, 0x2f9df4, 0xff6ec7], sections: ['moving', 'beams', 'stairs', 'spinnerBridge'] },
  { name: 'Aqua Rush',        emoji: '🌊', difficulty: 3, seed: 808, palette: [0x1f8fe0, 0x54c8ff, 0x2f9df4, 0x9b4dff], sections: ['waterslide', 'fans', 'waterslide', 'doubleSpin'], extra: ['leap'] },
  { name: 'Spin City',        emoji: '🌀', difficulty: 4, seed: 909, mood: 'sunset', palette: [0xe8344b, 0xffd23f, 0x2f9df4, 0x22223a], sections: ['doubleSpin', 'bumpers', 'hammers', 'stones'], extra: ['fans', 'leap'] },
  { name: 'Leap of Faith',    emoji: '🚀', difficulty: 4, seed: 111, mood: 'sunset', palette: [0xffb703, 0xff5d73, 0x9b4dff, 0x7bc82f], sections: ['leap', 'moving', 'beams', 'doubleSpin'], extra: ['hammers', 'bumpers'] },
  { name: 'Tidal Wave Slide', emoji: '🏄', difficulty: 4, seed: 222, palette: [0x2f9df4, 0x2ed3b7, 0x54c8ff, 0xe8344b], sections: ['waterslide', 'bumpers', 'hammers', 'waterslide'], extra: ['waterslide', 'doubleSpin'] },
  { name: 'Storm Speedway',   emoji: '⛈️', difficulty: 5, seed: 333, mood: 'storm', palette: [0x3f6dff, 0x22223a, 0xffd23f, 0xff6ec7], sections: ['fans', 'doubleSpin', 'leap', 'hammers'], extra: ['fans', 'gauntlet'] },
  { name: 'Nightmare Alley',  emoji: '💀', difficulty: 7, seed: 444, mood: 'night', palette: [0x22223a, 0xe8344b, 0x9b4dff, 0xff8c42], sections: ['hammers', 'doubleSpin', 'beams', 'leap', 'bumpers'], extra: ['gauntlet', 'fans'] },
  { name: 'Tsunami Plunge',   emoji: '🌪️', difficulty: 6, seed: 555, mood: 'storm', palette: [0x1f8fe0, 0x9b4dff, 0xe8344b, 0x2ed3b7], sections: ['waterslide', 'doubleSpin', 'waterslide', 'hammers', 'leap'], extra: ['bumpers', 'fans'] },
  { name: 'Crown Rush',       emoji: '👑', difficulty: 7, seed: 666, mood: 'night', palette: [0xf4c542, 0xe8344b, 0x9b4dff, 0x2f9df4], sections: ['doubleSpin', 'hammers', 'fans', 'moving', 'leap'], extra: ['gauntlet', 'doubleSpin'] },
  { name: 'Hospital Dash',    emoji: '🏥', difficulty: 6, seed: 777, palette: [0xffffff, 0xe8344b, 0x2ed3b7, 0x54c8ff], sections: ['beams', 'stairs', 'spinnerBridge', 'bumpers'], extra: ['fans', 'gauntlet'] },
];
const SECTION_ICONS = { stones: '🪨', spinnerBridge: '🌀', bumpers: '🎳', moving: '⛴️', beams: '🌉', fans: '🌪️', hammers: '🔨', leap: '🚀', stairs: '🪜', doubleSpin: '🌀🌀', waterslide: '💦', gauntlet: '💀' };

let course = null; // {group, plats, spinners, hammers, bumpers, fans, finishZ, checkpoints, startZ}
let courseGroup = null;

let buildCounter = 0;
function buildCourse(roundIdx, courseIdx = 0) {
  if (courseGroup) { scene.remove(courseGroup); }
  courseGroup = new THREE.Group(); scene.add(courseGroup);
  const C = COURSES[courseIdx] || COURSES[0];
  const diffMult = 0.88 + C.difficulty * 0.09; // 0.97 (easy) .. 1.51 (nightmare)
  // Apply this course's mood: sky, fog and lighting
  const mood = MOODS[C.mood || 'day'];
  scene.background = SKY3[mood.sky];
  if (scene.fog) scene.fog.color.setHex(mood.fog); // fog is null only during thumbnail capture
  sun.color.setHex(mood.sun); sun.intensity = mood.sunI;
  hemiLight.intensity = mood.hemi; hemiLight.color.setHex(mood.hemiC);
  // Every race is a fresh build: seed varies per build so layouts, obstacle
  // positions/speeds and colours shuffle every single race.
  buildCounter++;
  const rand = mulberry(C.seed + buildCounter * 7919 + Math.floor(Math.random() * 65535));
  const plats = [], spinners = [], hammers = [], bumpers = [], fans = [], checkpoints = [], rolling = [], balloons = [], poles = [];
  const palette = C.palette.slice();
  for (let i = palette.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = palette[i]; palette[i] = palette[j]; palette[j] = t; }
  const pal = i => palette[Math.abs(i) % palette.length];
  let firstSlideZ = null;
  let colorI = 0;

  function plat(cx, cz2, w, d, top = 0, color = null, opts = {}) {
    const thick = opts.thick ?? 1.2;
    const col = color ?? pal(colorI++);
    const sm = sideMaterial(col);
    const m = new THREE.Mesh(boxGeo, [sm, sm, topMaterial(col, !!opts.water), sm, sm, sm]);
    m.scale.set(w, thick, d);
    if (opts.slopeTo != null) {
      const midH = (top + opts.slopeTo) / 2;
      m.position.set(cx, midH - thick / 2, cz2);
      m.rotation.x = -Math.atan2(top - opts.slopeTo, d); // far (-z) end lower
    } else {
      m.position.set(cx, top - thick / 2, cz2);
    }
    m.castShadow = true; m.receiveShadow = true;
    courseGroup.add(m);
    const p = {
      mesh: m, x: cx, z: cz2, w, d, top, bottom: top - thick,
      move: opts.move || null, baseX: cx, baseZ: cz2, dx: 0, dz: 0,
      pad: !!opts.pad, water: !!opts.water, slopeTo: opts.slopeTo ?? null, startTop: top,
    };
    if (p.move) { p.move.phase = rand() * Math.PI * 2; }
    plats.push(p);
    return p;
  }

  // Start platform + checkpoint 0
  const startPlat = plat(0, 8, 17, 17, 0, 0xffd23f);
  plat(0, 15.2, 17, 2.2, 0, 0xe8344b, { thick: 1.2 });
  checkpoints.push(new THREE.Vector3(0, 0, 12));
  let zEdge = -0.5; // front (finish-ward) edge of last safe platform

  function entry(color) {
    const p = plat(0, zEdge - 2.5, 11 + rand() * 2.5, 5, 0, color ?? pal(colorI++));
    zEdge -= 5;
    checkpoints.push(new THREE.Vector3(0, 0, zEdge + 2.5));
    return p;
  }
  function addSpinner(x, z, top, speedA, len = 6.4) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(cylGeo, mat(0xf2f4f8));
    pole.scale.set(0.28, 1.1, 0.28); pole.position.y = 0.55; g.add(pole);
    const hub = new THREE.Mesh(ballGeo, mat(0xe8344b)); hub.scale.setScalar(0.42); hub.position.y = 0.85; g.add(hub);
    const barG = new THREE.Group(); barG.position.y = 0.85;
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(boxGeo, mat(0xff8c42));
      arm.scale.set(len / 2, 0.34, 0.5); arm.position.x = s * len / 4; arm.castShadow = true; barG.add(arm);
      const tip = new THREE.Mesh(ballGeo, mat(0xffd23f));
      tip.scale.setScalar(0.42); tip.position.x = s * len / 2; barG.add(tip);
    }
    g.add(barG);
    g.position.set(x, top, z);
    courseGroup.add(g);
    spinners.push({ group: g, barG, x, z, top, y: top + 0.85, len, speed: speedA * diffMult, angle: rand() * 6 });
  }
  function addBumperBall(x, z, top) {
    const m = new THREE.Mesh(ballGeo, mat(pal(colorI++), { rough: 0.35 }));
    m.scale.setScalar(0.78); m.position.set(x, top + 0.78, z); m.castShadow = true;
    courseGroup.add(m);
    bumpers.push({ mesh: m, x, z, y: top + 0.78, r: 0.78 });
  }
  function addRollingBall(cx, cz2, top, amp, speedA, r = 1.05) {
    const gBall = new THREE.Group();
    const m = new THREE.Mesh(ballGeo, mat(0xff8c42, { rough: 0.35 }));
    m.scale.setScalar(r); m.castShadow = true; gBall.add(m);
    const bandMat = mat(0xffffff, { rough: 0.4 });
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, 0.07, 8, 24), bandMat);
      band.rotation.y = (i / 3) * Math.PI; gBall.add(band);
    }
    gBall.position.set(cx, top + r, cz2);
    courseGroup.add(gBall);
    rolling.push({ mesh: gBall, cx, x: cx, z: cz2, y: top + r, r, amp: amp * (0.85 + rand() * 0.3), speed: speedA * diffMult * (0.9 + rand() * 0.3), phase: rand() * 6, prevX: cx });
  }
  function addHammer(x, z, top, phase) {
    const pivotY = top + 3.4;
    const pivot = new THREE.Group(); pivot.position.set(x, pivotY, z);
    const supportL = new THREE.Mesh(boxGeo, mat(0x8d99ae)); supportL.scale.set(0.5, 3.4, 0.5); supportL.position.set(-6.2, -1.7, 0); supportL.castShadow = true; pivot.add(supportL);
    const supportR = supportL.clone(); supportR.position.x = 6.2; pivot.add(supportR);
    const beam = new THREE.Mesh(boxGeo, mat(0x8d99ae)); beam.scale.set(13, 0.5, 0.5); pivot.add(beam);
    const armG = new THREE.Group();
    const arm = new THREE.Mesh(boxGeo, mat(0xff8c42)); arm.scale.set(0.4, 2.7, 0.4); arm.position.y = -1.35; arm.castShadow = true; armG.add(arm);
    const head = new THREE.Mesh(boxGeo, mat(0xe8344b)); head.scale.set(1.5, 1.1, 0.9); head.position.y = -2.8; head.castShadow = true; armG.add(head);
    pivot.add(armG);
    courseGroup.add(pivot);
    hammers.push({ pivot, armG, x, z, top, pivotY, phase, headPos: new THREE.Vector3() });
  }
  function addFanZone(cx, cz2, w, d, dirx, dirz, power) {
    fans.push({ x: cx, z: cz2, w, d, dirx, dirz, power: power * diffMult });
    const prop = new THREE.Group();
    const base = new THREE.Mesh(boxGeo, mat(0x3742fa)); base.scale.set(1.6, 1.8, 1.6); prop.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.16, 8, 20), mat(0xf2f4f8));
    ring.position.y = 0.2; prop.add(ring);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.16, depthWrite: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5, 14, 1, true), coneMat);
    cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.2, 3.2); prop.add(cone);
    // Place prop on the side the wind blows FROM, aiming along dir
    prop.position.set(cx - dirx * (w / 2 + 1.2), 0.9, cz2 - dirz * (d / 2 + 1.2));
    prop.rotation.y = Math.atan2(dirx, dirz);
    courseGroup.add(prop);
  }
  // A pole stretched across the water slide at surface height +0.78, sweeping
  // side to side. Jump over it or it knocks you back up the slide.
  function addSlidePole(z, topY) {
    const gP = new THREE.Group();
    const bar = new THREE.Mesh(cylGeo, mat(0xe8344b, { rough: 0.4 }));
    bar.scale.set(0.16, 9.6, 0.16); bar.rotation.z = Math.PI / 2; bar.castShadow = true; gP.add(bar);
    for (const s of [-1, 1]) {
      const end = new THREE.Mesh(ballGeo, mat(0xffd23f, { rough: 0.35 }));
      end.scale.setScalar(0.34); end.position.x = s * 4.8; gP.add(end);
    }
    const y = topY + 0.78;
    gP.position.set(0, y, z);
    courseGroup.add(gP);
    poles.push({ mesh: gP, x: 0, z, y, amp: 2.0 + rand() * 1.4, speed: 1.1 + rand() * 0.8, phase: rand() * 6 });
  }
  function flagPair(z) {
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(cylGeo, mat(0xffffff));
      pole.scale.set(0.09, 3.4, 0.09); pole.position.set(s * 8.6, 1.7, z); courseGroup.add(pole);
      const topB = new THREE.Mesh(ballGeo, mat(pal(colorI++)));
      topB.scale.setScalar(0.34); topB.position.set(s * 8.6, 3.5, z); courseGroup.add(topB);
    }
  }

  const sections = {
    stones() {
      entry();
      const lanes = [-4.2, 0, 4.2];
      for (let i = 0; i < 3; i++) {
        zEdge -= 2.2;
        const cz2 = zEdge - 1.4;
        const order = lanes.slice().sort(() => rand() - 0.5);
        plat(order[0], cz2, 4.6, 2.8, 0); plat(order[2], cz2, 4.6, 2.8, 0);
        plat(order[1], cz2 - 0.0, 0.001, 0.001, -50); // (dummy removed below)
        plats.pop(); courseGroup.remove(courseGroup.children[courseGroup.children.length - 1]);
        zEdge = cz2 - 1.4;
      }
      plat(0, zEdge - 3, 12.5, 6, 0); zEdge -= 6;
    },
    spinnerBridge() {
      entry();
      const cz2 = zEdge - 8;
      plat(0, cz2, 13, 16, 0);
      addSpinner((rand() - 0.5) * 5, cz2, 0, (1.7 + rand() * 0.7) * (rand() < 0.5 ? -1 : 1));
      addSpinner((rand() - 0.5) * 4, cz2 - 0.0, 0, 0, 0.001); spinners.pop(); courseGroup.remove(courseGroup.children[courseGroup.children.length - 1]);
      addBumperBall(-5.4, cz2 + 5, 0); addBumperBall(5.4, cz2 - 5, 0);
      zEdge -= 16; flagPair(zEdge + 8);
    },
    doubleSpin() {
      entry();
      const cz2 = zEdge - 9;
      plat(0, cz2, 13, 18, 0);
      addSpinner(-2.5 + (rand() - 0.5) * 2, cz2 + 4.5, 0, (1.8 + rand() * 0.8) * (rand() < 0.5 ? -1 : 1));
      addSpinner(2.5 + (rand() - 0.5) * 2, cz2 - 4.5, 0, (1.9 + rand() * 0.8) * (rand() < 0.5 ? -1 : 1));
      addRollingBall(0, cz2, 0, 4.4, 1.35, 0.9);
      zEdge -= 18;
    },
    bumpers() {
      entry();
      const cz2 = zEdge - 8;
      plat(0, cz2, 14, 16, 0);
      for (const bx of [-4.4, 0, 4.4]) for (const bz of [5, -5]) if (rand() < 0.85) addBumperBall(bx + (rand() - 0.5) * 0.8, cz2 + bz, 0);
      addRollingBall(0, cz2 - 0.5, 0, 4.6, 1.15);
      zEdge -= 16;
    },
    moving() {
      entry();
      const edge = zEdge;
      // Moving platform ferrying sideways across a gap, then landing deck.
      plat(0, edge - 11, 13, 6, 0);
      plat(0, edge - 5.5, 4.2, 4.2, 0, 0xffd23f, { move: { axis: 'x', amp: 3.8 + rand() * 1.6, speed: 0.9 + rand() * 0.5 } });
      zEdge = edge - 14;
    },
    beams() {
      entry();
      const cz2 = zEdge - 8;
      const bw = C.difficulty >= 5 ? 1.35 : C.difficulty >= 3 ? 1.6 : 1.9; // harder courses = thinner beams
      for (const bx of [-4.4, 0, 4.4]) plat(bx + (rand() - 0.5) * 1.4, cz2, bw, 16, 0);
      // low side rails on the middle beam segments make it fairer
      plat(0, zEdge - 18, 12.5, 4, 0); zEdge -= 20;
    },
    fans() {
      entry();
      const cz2 = zEdge - 9;
      plat(0, cz2, 12.5, 18, 0);
      const fd = rand() < 0.5 ? 1 : -1;
      addFanZone(0, cz2 + 4.5, 12, 8, fd, 0, 20);
      addFanZone(0, cz2 - 4.5, 12, 8, -fd, 0, 20);
      zEdge -= 18;
    },
    hammers() {
      entry();
      const cz2 = zEdge - 9;
      plat(0, cz2, 13, 18, 0);
      addHammer(0, cz2 + 4, 0, rand() * 6);
      addHammer(0, cz2 - 4.5, 0, rand() * 6);
      zEdge -= 18;
    },
    leap() {
      const e = entry();
      // Launch pad on the front edge of the entry deck
      plat(0, zEdge + 1.2, 5, 2.4, 0.14, 0x3ddc5a, { pad: true, thick: 0.28 });
      plats[plats.length - 1].mesh.position.y = 0;
      const edge = zEdge;
      plat(0, edge - 10.5, 13, 6, 0);
      zEdge = edge - 13.5;
      void e;
    },
    waterslide() {
      entry();
      if (firstSlideZ == null) firstSlideZ = zEdge;
      // Real water slide: three continuous sloped decks getting steeper and
      // steeper, side walls, a splash pool at the bottom, steps back up.
      const segs = [{ len: 8, drop: 0.6 }, { len: 8, drop: 1.0 }, { len: 8, drop: 1.3 }];
      const slideCols = [0x2f9df4, 0x54c8ff, 0x1f8fe0];
      let h = -0.1;
      segs.forEach((sg, si) => {
        const cz2 = zEdge - sg.len / 2;
        plat(0, cz2, 11.5, sg.len, h, slideCols[si % 3], { water: true, slopeTo: h - sg.drop, thick: 1.1 });
        const ang = Math.atan2(sg.drop, sg.len);
        const midH = h - sg.drop / 2;
        for (const s of [-1, 1]) {
          const wall = new THREE.Mesh(boxGeo, mat(0xf2f4f8, { rough: 0.5 }));
          wall.scale.set(0.5, 0.85, sg.len + 0.4);
          wall.position.set(s * 5.95, midH + 0.38, cz2);
          wall.rotation.x = -ang; wall.castShadow = true; courseGroup.add(wall);
          const cap = new THREE.Mesh(boxGeo, mat(0xe8344b, { rough: 0.5 }));
          cap.scale.set(0.62, 0.18, sg.len + 0.4);
          cap.position.set(s * 5.95, midH + 0.86, cz2);
          cap.rotation.x = -ang; courseGroup.add(cap);
        }
        if (si < 2) addSlidePole(cz2 - sg.len / 2, h - sg.drop);
        if (si === 2) addSlidePole(cz2 - sg.len * 0.55, h - sg.drop * 0.55);
        h -= sg.drop; zEdge -= sg.len;
      });
      const botTop = h; // splash-pool level
      plat(0, zEdge - 3, 13, 6, botTop, 0x1f8fe0, { water: true });
      addSpinner((rand() - 0.5) * 3, zEdge - 3, botTop, 1.5 + rand() * 0.5);
      addBumperBall(-5.2, zEdge - 5.2, botTop); addBumperBall(5.2, zEdge - 0.8, botTop);
      zEdge -= 6;
      plat(0, zEdge - 1.7, 11.5, 3.4, botTop + 0.97, 0xffd23f);
      plat(0, zEdge - 5.1, 12, 3.4, botTop + 1.93, 0xff8c42);
      plat(0, zEdge - 9.3, 12.5, 5, 0, 0xf2f4f8);
      zEdge -= 11.8;
    },
    gauntlet() {
      // Extreme combo deck: spinner + rolling ball + hammer + bumpers all at once.
      entry();
      const cz2 = zEdge - 11;
      plat(0, cz2, 13.5, 22, 0);
      addSpinner((rand() - 0.5) * 3, cz2 + 5, 0, (2.0 + rand() * 0.8) * (rand() < 0.5 ? -1 : 1));
      addRollingBall(0, cz2 - 1, 0, 5, 1.5, 0.95);
      addHammer(0, cz2 - 6.5, 0, rand() * 6);
      addBumperBall(-5.6, cz2 - 9.5, 0); addBumperBall(5.6, cz2 + 9.5, 0);
      zEdge -= 22;
    },
    stairs() {
      entry();
      plat(0, zEdge - 1.8, 11, 3.6, 0.55);
      plat(0, zEdge - 5.2, 11, 3.2, 1.1);
      plat(0, zEdge - 8.6, 12, 3.6, 1.65);
      zEdge -= 10.2;
      // stepping stones back down
      plat(-3.4, zEdge - 3, 4.4, 2.8, 1.0);
      plat(3.2, zEdge - 7.5, 4.4, 2.8, 0.5);
      plat(0, zEdge - 13, 12.5, 5, 0);
      zEdge -= 15.5;
    },
  };

  const orderAll = C.sections.concat(C.extra || []);
  for (let i = orderAll.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = orderAll[i]; orderAll[i] = orderAll[j]; orderAll[j] = t; }
  for (const s of orderAll) { sections[s](); }

  // Finish runway + finish platform + arch
  plat(0, zEdge - 5, 14, 10, 0, 0xf2f4f8);
  checkpoints.push(new THREE.Vector3(0, 0, zEdge - 5));
  zEdge -= 10;
  const finishZ = zEdge - 6;
  const fplat = plat(0, zEdge - 8, 17, 16, 0, 0xffffff);
  const checkTex = checkerTexture('#22223a', '#ffffff', 8); checkTex.repeat.set(3, 3);
  const checkMat = new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.7 });
  const checkTop = new THREE.Mesh(boxGeo, checkMat);
  checkTop.scale.set(17, 0.12, 5); checkTop.position.set(0, 0.06, finishZ - 1);
  checkTop.receiveShadow = true; courseGroup.add(checkTop);
  void fplat;

  const arch = new THREE.Group();
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(boxGeo, mat(0xff5d73));
    pillar.scale.set(1.1, 6, 1.1); pillar.position.set(s * 7.6, 3, 0); pillar.castShadow = true; arch.add(pillar);
  }
  const bannerM = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ map: checkerTexture('#ffd23f', '#e8344b', 10), roughness: 0.6 }));
  bannerM.scale.set(16.5, 1.5, 0.7); bannerM.position.y = 5.6; arch.add(bannerM);
  arch.position.set(0, 0, finishZ - 3.5);
  courseGroup.add(arch);
  flagPair(zEdge - 2); flagPair(zEdge - 12);

  // Safe side rails visuals on start platform
  plat(0, 12, 0.001, 0.001, -60); plats.pop();
  courseGroup.remove(courseGroup.children[courseGroup.children.length - 1]);

  // Decorative balloon clusters bobbing at the start and finish
  function addBalloonCluster(x, z, baseY) {
    const gB = new THREE.Group();
    const cols = [0xff5d73, 0xffd23f, 0x2f9df4, 0x7bc82f];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(ballGeo, mat(cols[(colorI + i) % cols.length], { rough: 0.35 }));
      b.scale.set(0.85, 1.05, 0.85); b.position.set((i - 1) * 1.1, Math.abs(i - 1) * -0.3 + 0.6, 0); b.castShadow = true; gB.add(b);
    }
    const str = new THREE.Mesh(cylGeo, mat(0xffffff));
    str.scale.set(0.035, 1.6, 0.035); str.position.y = -0.7; gB.add(str);
    gB.position.set(x, baseY, z);
    courseGroup.add(gB);
    balloons.push({ mesh: gB, baseY, phase: rand() * 6 });
  }
  addBalloonCluster(-9.5, 13, 6.5); addBalloonCluster(9.5, 13, 7.2);
  addBalloonCluster(-9.5, finishZ - 3, 7.5); addBalloonCluster(9.5, finishZ - 3, 6.8);
  // Confetti cannons flanking the finish arch
  for (const s of [-1, 1]) {
    const cannon = new THREE.Mesh(cylGeo, mat(0xff8c42, { rough: 0.4 }));
    cannon.scale.set(0.32, 1.5, 0.32); cannon.position.set(s * 8.4, 0.75, finishZ - 2);
    cannon.rotation.z = s * -0.5; cannon.castShadow = true; courseGroup.add(cannon);
  }

  course = { plats, spinners, hammers, bumpers, fans, rolling, balloons, poles, finishZ, checkpoints, startZ: 12, diffMult, courseName: C.name, courseIdx, firstSlideZ };
  return course;
}

function platAt(x, z, expand = 0) {
  for (const p of course.plats) {
    if (Math.abs(x - p.x) <= p.w / 2 + expand && Math.abs(z - p.z) <= p.d / 2 + expand) return p;
  }
  return null;
}

/* ============================== Dust particles ============================== */
const dustTexture = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const dustPool = [];
for (let i = 0; i < 130; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTexture, transparent: true, opacity: 0, depthWrite: false }));
  sp.visible = false; scene.add(sp);
  dustPool.push({ sp, vel: new THREE.Vector3(), life: 0, maxLife: 1, size: 1 });
}
function spawnDust(pos, n = 3, spread = 1.6, up = 1.6, tint = 0xffffff, size = 0.7) {
  let spawned = 0;
  for (const d of dustPool) {
    if (d.life > 0) continue;
    d.life = d.maxLife = 0.35 + Math.random() * 0.35;
    d.size = size * (0.7 + Math.random() * 0.7);
    d.sp.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + Math.random() * 0.15, pos.z + (Math.random() - 0.5) * 0.5);
    d.sp.material.color.setHex(tint);
    d.vel.set((Math.random() - 0.5) * spread, Math.random() * up, (Math.random() - 0.5) * spread);
    d.sp.visible = true;
    if (++spawned >= n) break;
  }
}
function stepDust(dt) {
  for (const d of dustPool) {
    if (d.life <= 0) continue;
    d.life -= dt;
    if (d.life <= 0) { d.sp.visible = false; d.sp.material.opacity = 0; continue; }
    d.sp.position.addScaledVector(d.vel, dt);
    const r = 1 - d.life / d.maxLife;
    const s = d.size * (1 + r * 1.8);
    d.sp.scale.set(s, s, 1);
    d.sp.material.opacity = 0.38 * (1 - r);
  }
}

/* ============================== Physics ============================== */
const GRAV = 32;
// Height of a platform's walking surface at a given z (sloped platforms vary along z;
// `top` is the height at the near/entry edge, slopeTo the height at the far edge).
function topAtPlat(pl, z) {
  if (pl.slopeTo == null) return pl.top;
  const t = THREE.MathUtils.clamp(((pl.z + pl.d / 2) - z) / pl.d, 0, 1);
  return pl.top + (pl.slopeTo - pl.top) * t;
}
function stepPlayer(p, desired, speed, dt, wantJump, wantDive) {
  const pos = p.group.position;
  // Carry by moving platform we stood on last frame
  if (p.grounded && p.groundPlat && p.groundPlat.move) {
    pos.x += p.groundPlat.dx; pos.z += p.groundPlat.dz;
  }
  const prevY = pos.y;
  const prevGround = p.groundPlat;

  // Horizontal velocity approach (water slides are slippery and fast)
  const onWater = p.grounded && p.groundPlat && p.groundPlat.water;
  const accel = onWater ? 2.4 : (p.grounded ? 14 : 3.2);
  const spdMul = onWater ? 1.38 : 1;
  const k = Math.min(1, accel * dt);
  if (p.stun > 0) {
    // knocked: velocity decays, little control
    p.vel.x += (0 - p.vel.x) * Math.min(1, 2.2 * dt);
    p.vel.z += (0 - p.vel.z) * Math.min(1, 2.2 * dt);
  } else if (p.diveT > 0) {
    // diving: keep burst velocity, mild steering — on water you skim fast and far
    const diveMul = onWater ? 1.7 : 0.55;
    p.vel.x += (desired.x * speed * diveMul - p.vel.x) * Math.min(1, 3 * dt);
    p.vel.z += (desired.z * speed * diveMul - p.vel.z) * Math.min(1, 3 * dt);
  } else {
    p.vel.x += (desired.x * speed * spdMul - p.vel.x) * k;
    p.vel.z += (desired.z * speed * spdMul - p.vel.z) * k;
  }
  if (wantDive && p.diveT <= 0 && p.stun <= 0) {
    const dir = (desired.x || desired.z) ? desired.clone() : new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    dir.y = 0; dir.normalize();
    p.diveDir.copy(dir); p.diveT = 0.5;
    p.vel.x = dir.x * speed * 1.75; p.vel.z = dir.z * speed * 1.75;
    if (p.grounded) p.vel.y = Math.max(p.vel.y, 3.2); else p.vel.y = Math.max(p.vel.y, 1.0);
    if (p.isPlayer) sfx.dive();
  }
  if (wantJump && p.grounded && p.stun <= 0 && p.diveT <= 0) {
    p.vel.y = 12.5;
    if (p.isPlayer) sfx.jump();
  }
  p.diveT = Math.max(0, p.diveT - dt);
  // Sliding downhill on a sloped (water-slide) deck: gravity pulls you down-slope,
  // and a dive stays locked-in while you slide so you keep skimming faster.
  if (p.grounded && prevGround && prevGround.slopeTo != null) {
    const grad = (prevGround.top - prevGround.slopeTo) / prevGround.d; // >0 descends toward -z
    p.vel.z -= (30 * grad + (p.diveT > 0 ? 12 * grad : 0)) * dt;
  }
  if (p.grounded && prevGround && prevGround.water && p.diveT > 0) {
    p.diveT = Math.max(p.diveT, 0.3); // stay diving while sliding on water
  }

  // Fan zones push
  for (const f of course.fans) {
    if (Math.abs(pos.x - f.x) < f.w / 2 && Math.abs(pos.z - f.z) < f.d / 2 && pos.y < 3.2 && pos.y > -1) {
      p.vel.x += f.dirx * f.power * dt * 1.6;
      p.vel.z += f.dirz * f.power * dt * 1.6;
    }
  }

  p.vel.y -= GRAV * dt;
  if (p.vel.y < -34) p.vel.y = -34;
  pos.addScaledVector(p.vel, dt);

  // Ground / landing / side collision
  let landed = null, landedTop = -Infinity;
  const wasGroundedPrev = p.grounded;
  if (p.vel.y <= 0.5) {
    for (const pl of course.plats) {
      if (Math.abs(pos.x - pl.x) > pl.w / 2 + p.radius * 0.55) continue;
      if (Math.abs(pos.z - pl.z) > pl.d / 2 + p.radius * 0.55) continue;
      const top = topAtPlat(pl, pos.z);
      if (prevY >= top - 0.05 && pos.y <= top + 0.02) {
        if (top > landedTop) { landed = pl; landedTop = top; }
      } else if (pl.slopeTo != null && wasGroundedPrev && prevY >= top - 0.55 && pos.y <= top + 0.45) {
        // ground-snap while running down a slope so you hug the surface
        if (top > landedTop) { landed = pl; landedTop = top; }
      } else if (pos.y < top - 0.02 && pos.y > top - 0.62 && prevY >= top - 0.7) {
        // step-up assist (stairs)
        if (top > landedTop) { landed = pl; landedTop = top; }
      }
    }
  }
  const wasGrounded = p.grounded;
  p.grounded = false; p.groundPlat = null;
  if (landed) {
    const impact = -p.vel.y;
    pos.y = landedTop;
    if (impact > 13 && p.diveT <= 0) { p.stun = Math.max(p.stun, 0.45); if (p.isPlayer) sfx.hit(); }
    p.vel.y = 0; p.grounded = true; p.groundPlat = landed;
    if (!wasGrounded && impact > 4) {
      p.squash = Math.min(0.35, impact * 0.018);
      const nearMe = p.isPlayer || (me() && p.group.position.distanceTo(me().group.position) < 16);
      if (nearMe) spawnDust(pos, landed.water && impact > 7 ? 10 : impact > 10 ? 7 : 3, 2.4, landed.water ? 2.2 : 1.2, landed.water ? 0x9fd4ff : 0xffffff, 0.8);
      if (p.isPlayer && impact > 12) addShake(0.35);
    }
    if (landed.pad && p.padCd <= 0) {
      p.vel.y = 25; p.grounded = false; p.groundPlat = null; p.padCd = 0.7;
      if (p.isPlayer) sfx.boing();
    }
  }
  // Side blocking (only when deeply overlapping a block's side)
  if (!p.grounded) {
    for (const pl of course.plats) {
      const dx = pos.x - pl.x, dz = pos.z - pl.z;
      const ox = pl.w / 2 + p.radius - Math.abs(dx);
      const oz = pl.d / 2 + p.radius - Math.abs(dz);
      if (ox > 0 && oz > 0 && pos.y < topAtPlat(pl, pos.z) - 0.5 && pos.y + p.height > pl.bottom) {
        if (ox < oz) { pos.x += (dx >= 0 ? ox : -ox); p.vel.x = 0; }
        else { pos.z += (dz >= 0 ? oz : -oz); p.vel.z = 0; }
      }
    }
  } else if (prevGround && prevGround.move) {
    // keep position snapped when a ferry slides us sideways (already carried above)
  }
  p.padCd = Math.max(0, p.padCd - dt);
  p.spinCd = Math.max(0, p.spinCd - dt);
  p.bumpCd = Math.max(0, p.bumpCd - dt);
  p.shoveCd = Math.max(0, (p.shoveCd || 0) - dt);
  p.stun = Math.max(0, p.stun - dt);

  interactObstacles(p, dt);
}

function doShove(src) {
  src.punchT = 0.28;
  src.shoveCd = src.isPlayer ? 1.1 : 2.5 + Math.random() * 2;
  const sp = src.group.position;
  const fx = Math.sin(src.facing), fz = Math.cos(src.facing);
  let hitAny = false;
  for (const p of participants) {
    if (p === src || !p.active || p.finished) continue;
    const dx = p.group.position.x - sp.x, dz = p.group.position.z - sp.z;
    const d = Math.hypot(dx, dz);
    if (d < 2.1 && Math.abs(p.group.position.y - sp.y) < 2) {
      const ax = d > 0.05 ? dx / d : fx, az = d > 0.05 ? dz / d : fz;
      p.vel.x = ax * 9.5 + fx * 3; p.vel.z = az * 9.5 + fz * 3;
      p.vel.y = Math.max(p.vel.y, 4.5);
      p.stun = Math.max(p.stun, 0.35); p.grounded = false;
      hitAny = true;
      spawnDust(p.group.position, 4, 2, 1.5, 0xffffff, 0.7);
      if (p.isPlayer) { sfx.hit(); addShake(0.45); toast('💥 You got shoved!'); }
    }
  }
  if (src.isPlayer) { if (hitAny) sfx.bounce(); else tone(500, 300, 0.1, 'sine', 0.06); }
}

function interactObstacles(p, dt) {
  if (p.finished) return;
  const pos = p.group.position;
  // Spinners
  for (const s of course.spinners) {
    if (Math.abs(pos.z - s.z) > 5 || Math.abs(pos.x - s.x) > 5) continue;
    const dx = pos.x - s.x, dz = pos.z - s.z;
    const cosA = Math.cos(s.angle), sinA = Math.sin(s.angle);
    const along = dx * cosA - dz * sinA;
    const perp = dx * sinA + dz * cosA;
    if (Math.abs(along) < s.len / 2 + 0.3 && Math.abs(perp) < 0.62) {
      const feetToBar = s.y - pos.y;
      if (feetToBar > -0.4 && feetToBar < 1.25 && p.spinCd <= 0) {
        // Velocity of the bar at this point: omega x r. Bar dir is (cosA, -sinA) in xz,
        // so d/dt gives speed*along*(-sinA, -cosA); plus a base shove along the swing.
        const tx = -sinA * Math.sign(s.speed), tz = -cosA * Math.sign(s.speed);
        p.vel.x = -sinA * s.speed * along + tx * 4;
        p.vel.z = -cosA * s.speed * along + tz * 4;
        p.vel.y = Math.max(p.vel.y, 6);
        p.stun = Math.max(p.stun, 0.5); p.spinCd = 0.7; p.grounded = false;
        if (p.isPlayer) { sfx.hit(); addShake(0.5); toast('💥 Swept away!'); }
      }
    }
  }
  // Water-slide poles sweeping side to side — jump over them or get knocked back uphill
  for (const pole of (course.poles || [])) {
    if (Math.abs(pos.z - pole.z) > 0.6) continue;
    if (Math.abs(pos.x - pole.x) > 4.8) continue;
    if (pos.y < pole.y + 0.45 && pos.y > pole.y - 1.5 && p.bumpCd <= 0) {
      p.vel.z = Math.abs(p.vel.z) * 0.2 + 7;
      p.vel.x += pos.x >= pole.x ? 3 : -3;
      p.vel.y = Math.max(p.vel.y, 5);
      p.stun = Math.max(p.stun, 0.4); p.bumpCd = 0.7; p.grounded = false;
      spawnDust(pos, 6, 2.4, 2.2, 0x9fd4ff, 0.7);
      if (p.isPlayer) { sfx.hit(); addShake(0.4); toast('🚧 Clipped by a pole — jump over it!'); }
    }
  }
  // Hammers
  for (const h of course.hammers) {
    if (Math.abs(pos.z - h.z) > 2.4) continue;
    const dx = pos.x + 0 - h.headPos.x, dy = (pos.y + 0.8) - h.headPos.y, dz = pos.z - h.headPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1.35 && p.bumpCd <= 0) {
      const L = Math.max(0.2, Math.hypot(dx, dz));
      p.vel.x = (dx / L) * 11; p.vel.z = (dz / L) * 11 + 2;
      p.vel.y = 7; p.stun = Math.max(p.stun, 0.6); p.bumpCd = 0.8; p.grounded = false;
      if (p.isPlayer) { sfx.hit(); addShake(0.55); toast('🔨 Bonked by a hammer!'); }
    }
  }
  // Rolling giant balls sweeping across the track
  for (const b of (course.rolling || [])) {
    const dx = pos.x - b.x, dz = pos.z - b.z;
    const rr = b.r + p.radius + 0.15;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && pos.y < b.y + 0.9 && pos.y > b.y - 1.8 && p.bumpCd <= 0) {
      const d = Math.max(0.15, Math.sqrt(d2));
      p.vel.x = (dx / d) * 13; p.vel.z = (dz / d) * 13;
      p.vel.y = Math.max(p.vel.y, 7);
      p.stun = Math.max(p.stun, 0.5); p.bumpCd = 0.7; p.grounded = false;
      if (p.isPlayer) { sfx.bounce(); addShake(0.5); toast('🎳 Bowled over!'); }
    }
  }
  // Bumper balls
  for (const b of course.bumpers) {
    const dx = pos.x - b.x, dz = pos.z - b.z;
    const rr = b.r + p.radius + 0.1;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && pos.y < b.y + 0.7 && pos.y > b.y - 1.6 && p.bumpCd <= 0) {
      const d = Math.max(0.15, Math.sqrt(d2));
      p.vel.x = (dx / d) * 12; p.vel.z = (dz / d) * 12;
      p.vel.y = Math.max(p.vel.y, 5);
      p.stun = Math.max(p.stun, 0.35); p.bumpCd = 0.5; p.grounded = false;
      if (p.isPlayer) { sfx.bounce(); addShake(0.3); toast('🏀 Boing!'); }
    }
  }
}

/* ============================== Input ============================== */
const keys = {};
let jumpQueued = false, diveQueued = false, emoteQueued = false, shoveQueued = false;
const joyVec = { x: 0, y: 0 };
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space') jumpQueued = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') diveQueued = true;
  if (e.code === 'Digit1') emoteQueued = true;
  if (e.code === 'KeyF') shoveQueued = true;
  if ((e.code === 'Escape' || e.code === 'KeyP') && (state === 'racing' || state === 'countdown' || state === 'paused')) togglePause();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

let camYaw = 0, camPitch = 0.34, camDist = 9.5;
let camShake = 0;
function addShake(a) { camShake = Math.min(1, camShake + a); }
let dragging = false, lastPX = 0, lastPY = 0;
els.canvas.addEventListener('pointerdown', e => { dragging = true; lastPX = e.clientX; lastPY = e.clientY; els.canvas.setPointerCapture(e.pointerId); ac(); });
els.canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastPX) * 0.005;
  camPitch = Math.max(0.05, Math.min(1.15, camPitch + (e.clientY - lastPY) * 0.004));
  lastPX = e.clientX; lastPY = e.clientY;
});
els.canvas.addEventListener('pointerup', () => { dragging = false; });
els.canvas.addEventListener('pointercancel', () => { dragging = false; });

/* Touch joystick + buttons */
const joyEl = $('joy'), joyKnob = $('joy-knob');
let joyId = null;
function joyMove(e) {
  const r = joyEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  joyVec.x = dx; joyVec.y = dy;
  joyKnob.style.transform = `translate(calc(-50% + ${dx * 36}px), calc(-50% + ${dy * 36}px))`;
}
joyEl.addEventListener('pointerdown', e => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); ac(); });
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
function joyEnd(e) { if (e.pointerId === joyId) { joyId = null; joyVec.x = joyVec.y = 0; joyKnob.style.transform = 'translate(-50%,-50%)'; } }
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
$('btn-jump').addEventListener('pointerdown', e => { e.preventDefault(); jumpQueued = true; ac(); });
$('btn-dive').addEventListener('pointerdown', e => { e.preventDefault(); diveQueued = true; ac(); });
$('btn-emote').addEventListener('pointerdown', e => { e.preventDefault(); emoteQueued = true; });
$('btn-shove').addEventListener('pointerdown', e => { e.preventDefault(); shoveQueued = true; ac(); });
let touchUsed = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
window.addEventListener('touchstart', () => { touchUsed = true; if (state !== 'lobby') els.touch.hidden = false; }, { once: true });

function humanInput() {
  let ix = 0, iz = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  if (keys['KeyW'] || keys['ArrowUp']) iz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz -= 1;
  ix += joyVec.x; iz -= joyVec.y;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }
  // Camera-relative: forward = -(sin(camYaw), cos(camYaw)) in xz, right = (cos, -sin)
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  const dir = new THREE.Vector3(fx * iz + rx * ix, 0, fz * iz + rz * ix);
  if (dir.lengthSq() > 0.001) dir.normalize();
  return { dir, moveMag: Math.min(1, len) };
}

function botInput(p, dt) {
  const pos = p.group.position;
  p.laneTimer -= dt;
  p.aiJumpCd = Math.max(0, p.aiJumpCd - dt);
  if (p.laneTimer <= 0) {
    p.laneTimer = 1.5 + Math.random() * 2.5;
    const cand = (Math.random() - 0.5) * 11;
    // Prefer lanes with solid ground well ahead (snaps onto beams/stones)
    if ((platAt(cand, pos.z - 5, 0.2) && platAt(cand, pos.z - 10, 0.2)) || Math.random() < 0.1) p.lane = cand;
  }
  const wob = Math.sin(elapsed * 1.7 + p.wanderPhase) * (1.1 - p.skill * 0.6);
  const targetX = THREE.MathUtils.clamp(p.lane + wob, -6.4, 6.4);
  const toTarget = new THREE.Vector3(targetX - pos.x, 0, (pos.z - 7) - pos.z);
  const dir = toTarget.normalize();
  // Separation from neighbours
  for (const o of players) {
    if (o === p || !o.active || o.finished) continue;
    const dx = pos.x - o.group.position.x, dz = pos.z - o.group.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.1 && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      dir.x += (dx / d) * 0.55; dir.z += (dz / d) * 0.3;
    }
  }
  dir.normalize();
  let wantJump = false;
  if (p.grounded && p.aiJumpCd <= 0) {
    const aheadX = pos.x + dir.x * 1.4, aheadZ = pos.z - 2.0;
    const groundAhead = platAt(aheadX, aheadZ, 0.15);
    if (!groundAhead && Math.random() < 0.8 + p.skill * 0.2) wantJump = true;
    // Hop sweepers/balls sometimes
    for (const s of course.spinners) {
      if (Math.abs(s.z - (pos.z - 2.2)) < 1.4 && Math.abs(s.x - pos.x) < 4 && Math.random() < p.skill * 0.5) wantJump = true;
    }
    // Jump the water-slide poles instead of looping into them forever
    for (const pole of (course.poles || [])) {
      const dzp = pos.z - pole.z;
      if (dzp > 0 && dzp < 3.2 && Math.abs(pos.x - pole.x) < 5 && p.diveT <= 0 && Math.random() < 0.75 + p.skill * 0.25) wantJump = true;
    }
    if (wantJump) p.aiJumpCd = 0.5 + Math.random() * 0.5;
  }
  // Occasional dive on straights / after pads
  const wantDive = p.grounded && Math.random() < dt * 0.06 && platAt(pos.x, pos.z - 6, 0.3) !== null;
  // rubber-band tiny bit by progress vs player for close races
  const progDiff = (-pos.z) - (-me().group.position.z);
  const spd = p.speed * (progDiff < -25 ? 1.07 : progDiff > 25 ? 0.94 : 1);
  // Wait at the edge for a moving ferry to line up before boarding
  if (p.grounded && !(p.groundPlat && p.groundPlat.move) && !platAt(pos.x, pos.z - 4, 0.3)) {
    for (const mp of course.plats) {
      if (mp.move && pos.z > mp.z && pos.z - mp.z < 7.5 && Math.abs(mp.x - pos.x) > 1.35) {
        return { dir: new THREE.Vector3(0, 0, 0.2), speed: spd, wantJump: false, wantDive: false };
      }
    }
  }
  return { dir, speed: spd, wantJump, wantDive };
}

/* ============================== Race / tournament flow ============================== */
let state = 'lobby'; // lobby | countdown | racing | roundEnd | paused
let prevState = 'racing';
let roundIdx = 0;
let participants = [];
let finishCount = 0;
let raceTime = 0, countdownT = 0, elapsed = 0;
let pendingEnd = null; // {t, kind}
let ffActive = false; // fast-forward: once YOU finish, everyone else races at 3x to the line
let rewarded = false;
let finishers = []; // players in finish order this round
const confetti = [];

function progressOf(p) {
  if (p.finished) return 100000 - p.place * 100 - p.group.position.z * 0.01;
  return -p.group.position.z;
}
function rankList() {
  return participants.slice().sort((a, b) => progressOf(b) - progressOf(a));
}

function placeOnStart(list) {
  const cols = Math.min(8, list.length);
  list.forEach((p, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = (col - (cols - 1) / 2) * 1.9;
    const z = 12.5 - row * 1.9;
    p.group.position.set(x, 0, z);
    p.vel.set(0, 0, 0);
    p.facing = Math.PI; // face -Z (eyes toward +Z rotated) -> set below
    p.group.rotation.set(0, Math.PI, 0);
    p.cpIdx = 0; p.respawn.copy(course.checkpoints[0]);
    p.finished = false; p.place = 0; p.stun = 0; p.diveT = 0; p.spinCd = 0; p.bumpCd = 0; p.padCd = 0;
    p.grounded = true; p.groundPlat = course.plats[0];
    p.active = true; p.group.visible = true;
    p.lane = THREE.MathUtils.clamp(x, -6, 6);
  });
  for (const p of players) if (!list.includes(p)) { p.active = false; p.group.visible = false; }
}

function startRound(idx, courseIdx = 0) {
  roundIdx = idx;
  buildCourse(idx, courseIdx);
  placeOnStart(participants);
  finishCount = 0; finishers = []; raceTime = 0; pendingEnd = null; rewarded = false; ffActive = false;
  const R = ROUNDS[idx];
  els.round.textContent = `${R.name} · ${course.courseName}`;
  els.qual.textContent = `0/${R.qual}`;
  els.place.textContent = '—';
  els.bar.style.width = '0%';
  els.feed.innerHTML = '';
  els.lobby.hidden = true; els.result.hidden = true; els.pauseMenu.hidden = true; els.courseSelect.hidden = true;
  els.hud.hidden = false;
  els.touch.hidden = !touchUsed;
  camYaw = 0; camPitch = 0.34; camDist = 9.5;
  stopDanceMusic();
  state = 'countdown'; countdownT = 3.6;
  els.countdown.hidden = false; els.countdown.textContent = '3';
  sfx.count();
  updateHUD(0);
}

function startTournament() {
  participants = players.slice();
  for (const p of players) p.crown.visible = false;
  roundIdx = 0;
  showCourseSelect(0);
}

/* ============================== Course roulette ============================== */
// Real preview pictures: each course is built in the 3D scene, rendered once,
// and a downscaled screenshot is used as that course's picture on the roulette.
let COURSE_THUMBS = [];
function captureCourseThumbs() {
  const thumbs = [];
  const small = document.createElement('canvas'); small.width = 384; small.height = 216;
  const g = small.getContext('2d');
  const wasVisible = players.map(p => p.group.visible);
  players.forEach(p => { p.group.visible = false; });
  const oldFog = scene.fog; scene.fog = null; // fog would wash every picture the same pale colour
  sunSprite.visible = false; // the big glow sprite sits at the origin before the first frame
  sun.position.set(18, 30, 14); sun.target.position.set(0, 0, -25); sun.target.updateMatrixWorld();
  for (let i = 0; i < COURSES.length; i++) {
    buildCourse(0, i);
    camera.position.set(0, 6, 11);
    camera.lookAt(0, -0.5, -12);
    renderer.render(scene, camera);
    try {
      const src = renderer.domElement;
      const sAspect = src.width / src.height, tAspect = 384 / 216;
      let sw, sh, sx, sy;
      if (sAspect > tAspect) { sh = src.height; sw = sh * tAspect; sx = (src.width - sw) / 2; sy = 0; }
      else { sw = src.width; sh = sw / tAspect; sx = 0; sy = (src.height - sh) / 2; }
      g.drawImage(src, sx, sy, sw, sh, 0, 0, 384, 216);
      thumbs.push(small.toDataURL('image/jpeg', 0.72));
    } catch (e) { thumbs.push(null); }
  }
  players.forEach((p, i) => { p.group.visible = wasVisible[i]; });
  scene.fog = oldFog; sunSprite.visible = true;
  buildCourse(0, 0);
  return thumbs;
}

let courseCards = []; // index-aligned with COURSES
function renderCourseGrid() {
  els.courseGrid.innerHTML = '';
  courseCards = [];
  COURSES.forEach((c, i) => {
    const card = document.createElement('div');
    card.className = 'course-card';
    card.dataset.courseIdx = i;
    courseCards.push(card);
    const isWater = c.sections.includes('waterslide');
    const thumb = COURSE_THUMBS[i];
    card.innerHTML = `<span class="course-badge">${isWater ? '💦 WATER SLIDE' : '🏃 LAND'}</span>` +
      (thumb
        ? `<img class="course-thumb" src="${thumb}" alt="${escapeHtml(c.name)} course preview">`
        : `<span class="course-emoji">${c.emoji}</span>`) +
      `<span class="course-name">${escapeHtml(c.name)}</span>`;
    els.courseGrid.appendChild(card);
  });
}

let rouletteToken = 0;
let rouletteTimers = [];
let lastCourseIdx = -1;
let courseBag = [];
// Draw courses from a shuffled bag: all 16 courses appear once before any
// repeats, and the first draw after a reshuffle never equals the previous pick.
function drawCourse() {
  if (!courseBag.length) {
    courseBag = COURSES.map((_, i) => i);
    for (let i = courseBag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = courseBag[i]; courseBag[i] = courseBag[j]; courseBag[j] = t;
    }
    if (courseBag.length > 1 && courseBag[courseBag.length - 1] === lastCourseIdx) {
      const t = courseBag[courseBag.length - 1];
      courseBag[courseBag.length - 1] = courseBag[0];
      courseBag[0] = t;
    }
  }
  const pick = courseBag.pop();
  lastCourseIdx = pick;
  return pick;
}
function clearRoulette() { rouletteTimers.forEach(clearTimeout); rouletteTimers = []; }

function showCourseSelect(round) {
  const R = ROUNDS[round];
  els.courseRoundLabel.textContent = round === ROUNDS.length - 1 ? `${R.name} — FINAL COURSE ROULETTE!` : `${R.name} — COURSE ROULETTE!`;
  els.courseSubLabel.textContent = round === ROUNDS.length - 1
    ? `${participants.length} legends · winner takes the crown 👑`
    : `${participants.length} beans · top ${R.qual} qualify`;
  els.lobby.hidden = true; els.result.hidden = true; els.hud.hidden = true; els.pauseMenu.hidden = true;
  els.courseSelect.hidden = false;
  sfx.click();

  // Roulette: a highlight spins around all the course pictures, slows down,
  // and lands on a random course. The player doesn't choose.
  // The picture ORDER is reshuffled every spin and the spin direction is
  // random, so the winner can land anywhere — top row, middle, or bottom —
  // instead of the highlight always creeping through the same area.
  const token = ++rouletteToken;
  clearRoulette();
  const n = COURSES.length;
  const order = courseCards.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
  order.forEach(el => { el.classList.remove('roulette-hot', 'roulette-winner'); els.courseGrid.appendChild(el); });
  const targetCourse = drawCourse(); // shuffled bag — never the same course twice in a row
  const targetPos = order.findIndex(el => +el.dataset.courseIdx === targetCourse);
  const dir = Math.random() < 0.5 ? 1 : -1;
  let curPos = Math.floor(Math.random() * n);
  const delta = dir > 0 ? ((targetPos - curPos) % n + n) % n : ((curPos - targetPos) % n + n) % n;
  const totalSteps = n * 2 + delta; // final landed step must be the target position
  let step = 0;
  const tick = () => {
    if (token !== rouletteToken) return;
    order.forEach((c, i) => c.classList.toggle('roulette-hot', i === curPos));
    if (step % 3 === 0) tone(520 + step * 9, 520 + step * 9, 0.05, 'square', 0.045);
    step++;
    if (step > totalSteps) {
      order.forEach(c => c.classList.remove('roulette-hot'));
      order[targetPos].classList.add('roulette-winner');
      els.courseSubLabel.textContent = `🎲 ${COURSES[targetCourse].name} — get ready!`;
      sfx.qualify();
      rouletteTimers.push(setTimeout(() => { if (token === rouletteToken) chooseCourse(targetCourse); }, 1150));
      return;
    }
    curPos = (curPos + dir + n) % n;
    const prog = step / totalSteps;
    const delay = 55 + Math.pow(prog, 2.2) * 340; // spin fast, then decelerate
    rouletteTimers.push(setTimeout(tick, delay));
  };
  rouletteTimers.push(setTimeout(tick, 650));
}
function chooseCourse(i) {
  ac(); sfx.qualify();
  startRound(roundIdx, i);
}
$('btn-course-back').addEventListener('click', () => { sfx.click(); gotoLobby(); });

function onPlayerFinish(p) {
  // checkFinish() already recorded p in finishers[] and set p.place.
  p.place = finishCount;
  if (p.isPlayer) {
    burstConfetti(p.group.position.clone().add(new THREE.Vector3(0, 2, 0)));
    banner(p.place === 1 ? '👑 FIRST!' : `🏁 Qualified #${p.place}!`, 2200);
    sfx.qualify();
  }
}

function endRound(kind) {
  if (state === 'roundEnd') return;
  state = 'roundEnd';
  const R = ROUNDS[roundIdx];
  const ranked = rankList();
  const qualified = finishers.slice(0, R.qual);
  if (qualified.length < R.qual) {
    for (const p of ranked) {
      if (qualified.length >= R.qual) break;
      if (!qualified.includes(p)) qualified.push(p);
    }
  }
  const playerIn = qualified.includes(me());
  const isFinal = roundIdx === ROUNDS.length - 1;
  const champion = isFinal ? qualified[0] : null;
  const playerPlace = me().finished ? me().place : ranked.indexOf(me()) + 1;

  // Rewards (once)
  let rewardTxt = '';
  if (!rewarded) {
    rewarded = true;
    let coins = 10, gems = 0, trophies = 0;
    if (playerIn) coins += 40;
    if (isFinal && me() === champion) { coins += 200; gems += 10; trophies += 1; me().crown.visible = true; }
    else if (isFinal && playerIn) { gems += 3; }
    save.coins += coins; save.gems += gems; save.trophies += trophies; persist(); refreshCurrency();
    rewardTxt = `+${coins} 🪙` + (gems ? ` · +${gems} 💎` : '') +
      (trophies ? ` · 🏆 +${trophies} TROPH${trophies === 1 ? 'Y' : 'IES'}!` : ' · 🏆 0 trophies') +
      ` · Total 🏆 ${save.trophies}`;
    if (isFinal && me() === champion) sfx.win();
    else if (playerIn) sfx.qualify();
    else sfx.lose();
    burstConfettiDesktop();
  }

  // Boards: qualified beans go on the green board, everyone else on the red board.
  const fmtRow = p => {
    const medal = p.place === 1 ? '👑 ' : '';
    const cls = p.isPlayer ? ' class="me"' : '';
    return `<li${cls}>${medal}${escapeHtml(p.name)}${p.finished ? ` — #${p.place}` : ''}</li>`;
  };
  els.listQualified.innerHTML = qualified.map(fmtRow).join('');
  const eliminated = ranked.filter(p => !qualified.includes(p));
  els.listEliminated.innerHTML = eliminated.map(fmtRow).join('') || '<li>—</li>';
  els.boardRed.classList.remove('fallen');
  els.boardGreen.classList.remove('celebrate');
  const showNextBtn = !isFinal && playerIn;
  const showAgainBtn = isFinal || !playerIn;
  els.btnNext.hidden = true; els.btnAgain.hidden = true; // revealed once the red board falls

  if (isFinal) {
    if (me() === champion) {
      els.rEmoji.textContent = '👑';
      els.rTitle.textContent = 'YOU WIN!';
      els.rSub.textContent = `Crowned champion of Stumble Royale!`;
    } else {
      els.rEmoji.textContent = '🏁';
      els.rTitle.textContent = 'So close!';
      els.rSub.textContent = `${escapeHtml(champion.name)} took the crown. You placed #${playerPlace}.`;
    }
  } else if (playerIn) {
    els.rEmoji.textContent = me().finished && me().place <= 3 ? '🏆' : '✅';
    els.rTitle.textContent = 'Qualified!';
    els.rSub.textContent = `You placed #${playerPlace}. ${qualified.length - 1} other beans join you in Round ${roundIdx + 2}.`;
    els.btnNext.textContent = roundIdx === 1 ? 'TO THE FINAL ›' : 'NEXT RACE ›';
  } else {
    els.rEmoji.textContent = '😵';
    els.rTitle.textContent = 'Eliminated!';
    els.rSub.textContent = `Top ${R.qual} qualified — you were #${playerPlace}. Run it back!`;
  }
  els.rRewards.textContent = rewardTxt;
  pendingEnd = { qualified, champion };
  setTimeout(() => {
    if (state !== 'roundEnd') return;
    els.result.hidden = false;
    if (playerIn) {
      // Qualified beans do the victory dance to an original funk loop
      els.boardGreen.classList.add('celebrate');
      for (const p of qualified) if (p.active) { p.emoteType = 1; p.emoteT = 30; }
      startDanceMusic();
    }
    // The red board falls away, then you're promoted onward.
    setTimeout(() => {
      if (state !== 'roundEnd') return;
      els.boardRed.classList.add('fallen');
      setTimeout(() => {
        if (state !== 'roundEnd') return;
        els.btnNext.hidden = !showNextBtn;
        els.btnAgain.hidden = !showAgainBtn;
      }, 950);
    }, 1700);
  }, kind === 'timeout' ? 400 : 900);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function burstConfettiDesktop() {
  const p = me();
  burstConfetti(p.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)));
}
function burstConfetti(origin) {
  const colors = [0xff5d73, 0xffd23f, 0x2f9df4, 0x7bc82f, 0xff6ec7, 0xffffff];
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    m.scale.set(0.16, 0.05, 0.10);
    m.position.copy(origin);
    m.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 9, 5 + Math.random() * 7, (Math.random() - 0.5) * 9);
    m.userData.spin = new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8);
    m.userData.life = 2.2 + Math.random();
    scene.add(m); confetti.push(m);
  }
}
function stepConfetti(dt) {
  for (let i = confetti.length - 1; i >= 0; i--) {
    const m = confetti[i];
    m.userData.life -= dt;
    m.userData.vel.y -= 7 * dt;
    m.position.addScaledVector(m.userData.vel, dt);
    m.rotation.x += m.userData.spin.x * dt; m.rotation.y += m.userData.spin.y * dt; m.rotation.z += m.userData.spin.z * dt;
    if (m.userData.life <= 0 || m.position.y < -8) { scene.remove(m); confetti.splice(i, 1); }
  }
}

/* ============================== HUD ============================== */
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}
let hudTimerAcc = 0;
function updateHUD(dt) {
  hudTimerAcc -= dt;
  if (hudTimerAcc > 0 && state === 'racing') return;
  hudTimerAcc = 0.2;
  const R = ROUNDS[roundIdx];
  els.qual.textContent = `${Math.min(finishCount, R.qual)}/${R.qual}`;
  els.timer.textContent = fmtTime(raceTime);
  const ranked = rankList();
  const myRank = ranked.indexOf(me()) + 1;
  els.place.textContent = me().finished ? `#${me().place}` : `Pos ${myRank}/${participants.length}`;
  const totalLen = Math.max(1, -course.finishZ);
  const prog = THREE.MathUtils.clamp((-me().group.position.z) / totalLen, 0, 1);
  els.bar.style.width = (prog * 100).toFixed(1) + '%';
}

/* ============================== Pause / UI wiring ============================== */
function togglePause() {
  if (state === 'paused') {
    state = prevState; els.pauseMenu.hidden = true;
  } else if (state === 'racing' || state === 'countdown') {
    prevState = state; state = 'paused'; els.pauseMenu.hidden = false;
  }
}
$('btn-pause').addEventListener('click', () => { sfx.click(); togglePause(); });
$('btn-resume').addEventListener('click', () => { sfx.click(); togglePause(); });
$('btn-quit').addEventListener('click', () => { sfx.click(); gotoLobby(); });
$('btn-sound').addEventListener('click', e => {
  soundOn = !soundOn;
  e.currentTarget.textContent = soundOn ? '🔊' : '🔇';
  if (soundOn) sfx.click();
});
$('btn-play').addEventListener('click', () => { ac(); sfx.click(); save.name = ($('name-input').value.trim() || 'You').slice(0, 12); persist(); createPlayers(); startTournament(); });
$('btn-next').addEventListener('click', () => {
  sfx.click();
  let qualified = pendingEnd && pendingEnd.qualified ? pendingEnd.qualified.slice() : null;
  if (!qualified) {
    // Fallback: recompute qualifiers from finishers + current ranking
    const R = ROUNDS[roundIdx];
    qualified = finishers.slice(0, R.qual);
    for (const p of rankList()) {
      if (qualified.length >= R.qual) break;
      if (!qualified.includes(p)) qualified.push(p);
    }
  }
  if (!qualified.length) return;
  participants = qualified;
  roundIdx += 1;
  showCourseSelect(roundIdx);
});
$('btn-again').addEventListener('click', () => { sfx.click(); createPlayers(); startTournament(); });
$('btn-lobby').addEventListener('click', () => { sfx.click(); gotoLobby(); });
$('name-input').addEventListener('change', e => {
  save.name = (e.target.value.trim() || 'You').slice(0, 12); persist();
  // rename player sprite
  const p = me();
  if (p) {
    const sp = p.group.children.find(c => c.isSprite);
    if (sp) { p.group.remove(sp); p.group.add(nameSprite(save.name, true)); }
  }
});

function gotoLobby() {
  stopDanceMusic();
  rouletteToken++; clearRoulette();
  state = 'lobby';
  els.result.hidden = true; els.pauseMenu.hidden = true; els.hud.hidden = true; els.courseSelect.hidden = true;
  els.touch.hidden = true;
  els.lobby.hidden = false; els.countdown.hidden = true;
  participants = players.slice();
  buildCourse(0, 0);
  placeOnStart(participants);
  for (const p of players) p.crown.visible = false;
  refreshCurrency(); renderSkins();
}

/* Skins shop */
function renderSkins() {
  const grid = $('skin-grid');
  grid.innerHTML = '';
  SKINS.forEach((sk, i) => {
    const owned = save.owned.includes(i);
    const sel = save.skin === i;
    const btn = document.createElement('button');
    btn.className = 'skin-btn' + (sel ? ' selected' : '');
    const hex = n => '#' + n.toString(16).padStart(6, '0');
    btn.innerHTML = `<span class="costume-emoji">${sk.emoji || '🫘'}</span><span>${owned ? sk.name : `🪙${sk.price}`}</span>`;
    btn.title = sk.name + (owned ? '' : ` — 🪙${sk.price}`);
    btn.addEventListener('click', () => {
      ac();
      if (save.owned.includes(i)) {
        save.skin = i; persist(); applySkinToPlayer(); sfx.click();
      } else if (save.coins >= sk.price) {
        save.coins -= sk.price; save.owned.push(i); save.skin = i; persist(); applySkinToPlayer(); sfx.qualify(); toast(`Unlocked ${sk.name}!`);
      } else {
        toast(`Need ${sk.price} 🪙 for ${sk.name}. Win races to earn coins!`, 2600); sfx.lose();
      }
      refreshCurrency(); renderSkins();
    });
    grid.appendChild(btn);
  });
}
function applySkinToPlayer() {
  const sk = SKINS[save.skin]; const p = me(); if (!p) return;
  p.mats.body.color.setHex(sk.body); p.mats.belly.color.setHex(sk.belly); p.mats.pants.color.setHex(sk.pants);
  p.mats.body.metalness = sk.metal ?? 0; p.mats.body.roughness = sk.rough ?? 0.55;
  if (p.costumeG) p.inner.remove(p.costumeG);
  const costume = buildCostume(sk.look || 'classic', { body: sk.body, pants: sk.pants, belly: sk.belly });
  p.costumeG = costume.group; p.hatSpin = costume.spin; p.cape = costume.cape;
  p.inner.add(p.costumeG);
}

/* ============================== Per-frame updates ============================== */
function updateCourse(dt) {
  const t = elapsed;
  for (const tex of waterTextures) tex.offset.y = -(t * 0.55) % 1; // flowing water-slide surface
  for (const b of (course.balloons || [])) {
    b.mesh.position.y = b.baseY + Math.sin(t * 1.3 + b.phase) * 0.45;
    b.mesh.rotation.y = Math.sin(t * 0.6 + b.phase) * 0.15;
  }
  for (const p of course.plats) {
    if (!p.move) { p.dx = p.dz = 0; continue; }
    const m = p.move;
    const off = Math.sin(t * m.speed + m.phase) * m.amp;
    let nx = p.baseX, nz = p.baseZ;
    if (m.axis === 'x') nx = p.baseX + off; else nz = p.baseZ + off;
    p.dx = nx - p.x; p.dz = nz - p.z;
    p.x = nx; p.z = nz;
    p.mesh.position.x = nx; p.mesh.position.z = nz;
  }
  for (const s of course.spinners) {
    s.angle += s.speed * dt;
    s.barG.rotation.y = s.angle;
    s.group.rotation.y = 0;
  }
  for (const h of course.hammers) {
    const a = Math.sin(t * 1.9 * (course.diffMult || 1) + h.phase) * 0.95;
    h.armG.rotation.z = a;
    const L = 2.8;
    h.headPos.set(h.x + Math.sin(a) * L, h.pivotY - Math.cos(a) * L, h.z);
  }
  for (const b of course.bumpers) {
    b.mesh.rotation.x += dt * 0.6; b.mesh.rotation.y += dt * 0.4;
  }
  for (const b of (course.rolling || [])) {
    b.x = b.cx + Math.sin(t * b.speed + b.phase) * b.amp;
    b.mesh.position.x = b.x;
    b.mesh.rotation.z -= (b.x - b.prevX) / b.r;
    b.prevX = b.x;
  }
  for (const pole of (course.poles || [])) {
    pole.x = Math.sin(t * pole.speed + pole.phase) * pole.amp;
    pole.mesh.position.x = pole.x;
  }
}

function animateBean(p, dt, movingSpeed) {
  const pos = p.group.position;
  // Facing
  const hSpeed = Math.hypot(p.vel.x, p.vel.z);
  if (hSpeed > 0.6 && !p.finished) {
    const targetYaw = Math.atan2(p.vel.x, p.vel.z);
    let d = targetYaw - p.facing;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    p.facing += d * Math.min(1, dt * 12);
  }
  if (p.finished) p.facing += dt * 2.2; // victory spin
  // Model front (eyes) is +Z local; yaw = atan2(vx, vz) rotates +Z onto the move dir.
  p.group.rotation.y = p.facing;

  // Run cycle
  p.runPhase += dt * (2 + hSpeed * 1.35);
  const swing = p.diveT > 0 ? 0 : Math.sin(p.runPhase) * Math.min(1, hSpeed / 6) * 0.95;
  p.arms[0].rotation.x = swing;
  p.arms[1].rotation.x = -swing;
  p.arms[0].rotation.z = 0.25; p.arms[1].rotation.z = -0.25;
  if (p.hatSpin) p.hatSpin.rotation.y += dt * 16;
  if (p.cape) {
    const lift = p.diveT > 0 ? 0.85 : Math.min(0.5, hSpeed * 0.045);
    p.cape.rotation.x = 0.12 + lift + Math.sin(elapsed * 9 + p.runPhase) * 0.07;
  }
  if (p.punchT > 0) {
    p.punchT -= dt;
    p.arms[1].rotation.x = -1.9; p.arms[1].rotation.z = -0.1;
    p.arms[0].rotation.x = 0.5;
  }
  if (p.stun > 0) { p.arms[0].rotation.z = 2.4; p.arms[1].rotation.z = -2.4; }
  if (!p.grounded && p.diveT <= 0) { p.arms[0].rotation.z = 2.0; p.arms[1].rotation.z = -2.0; }

  // Emote
  if (p.emoteT > 0) {
    p.emoteT -= dt;
    const et = p.emoteType;
    if (et === 0) { // wave
      p.arms[1].rotation.z = -2.5 + Math.sin(elapsed * 11) * 0.45;
      p.arms[1].rotation.x = 0;
    } else if (et === 1) { // dance bounce
      p.inner.position.y = Math.abs(Math.sin(elapsed * 9)) * 0.22;
      p.arms[0].rotation.z = 1.8; p.arms[1].rotation.z = -1.8;
    } else { // spin
      p.group.rotation.y += dt * 14;
    }
  } else {
    p.inner.position.y = 0;
  }

  // Feet shuffle
  const fSwing = p.grounded && hSpeed > 0.5 ? Math.sin(p.runPhase) * 0.16 : 0;
  p.feet[0].position.z = 0.04 + fSwing;
  p.feet[1].position.z = 0.04 - fSwing;
  p.feet[0].position.y = 0.13 + (p.grounded && hSpeed > 0.5 ? Math.max(0, Math.sin(p.runPhase)) * 0.10 : 0);
  p.feet[1].position.y = 0.13 + (p.grounded && hSpeed > 0.5 ? Math.max(0, -Math.sin(p.runPhase)) * 0.10 : 0);

  // Dive tilt + land squash + idle bob
  const targetTilt = p.diveT > 0 ? 1.15 : (!p.grounded ? 0.18 : 0);
  p.inner.rotation.x += (targetTilt - p.inner.rotation.x) * Math.min(1, dt * 10);
  p.squash = Math.max(0, p.squash - dt * 1.4);
  const sq = 1 - p.squash;
  const stretch = p.grounded ? 1 : THREE.MathUtils.clamp(1 + p.vel.y * 0.007, 0.85, 1.18);
  p.inner.scale.set(1 + p.squash * 0.5 + (1 - stretch) * 0.4, sq * stretch, 1 + p.squash * 0.5 + (1 - stretch) * 0.4);
  if (state === 'lobby' && p.emoteT <= 0) {
    p.inner.position.y = Math.abs(Math.sin(elapsed * 2.2 + p.idlePhase)) * 0.06;
    p.arms[0].rotation.x = Math.sin(elapsed * 2.2 + p.idlePhase) * 0.25;
    p.arms[1].rotation.x = -Math.sin(elapsed * 2.2 + p.idlePhase) * 0.25;
  }
  if (p.stun > 0) p.inner.rotation.z = Math.sin(elapsed * 18) * 0.12;
  else p.inner.rotation.z = 0;
}

function checkFall(p) {
  const pos = p.group.position;
  if (pos.y < -7) {
    pos.copy(p.respawn);
    p.vel.set(0, 0, 0);
    p.stun = Math.max(p.stun, 0.35);
    // nudge toward facing of travel (-z is course direction)
    spawnDust(pos, 8, 3, 3, 0x9fd4ff, 0.8);
    if (p.isPlayer) { sfx.splash(); toast('💦 Back to the checkpoint!'); }
  }
}
function advanceCheckpoint(p) {
  while (p.cpIdx + 1 < course.checkpoints.length) {
    const next = course.checkpoints[p.cpIdx + 1];
    if (p.group.position.z < next.z + 1.5) { p.cpIdx++; p.respawn.copy(next); }
    else break;
  }
}
function checkFinish(p) {
  if (p.finished) return;
  if (p.group.position.z <= course.finishZ && p.group.position.y > -2) {
    p.finished = true;
    finishCount++;
    p.place = finishCount;
    finishers.push(p);
    if (p.isPlayer) onPlayerFinish(p);
    else if (Math.random() < 0.3) { p.emoteT = 1.6; p.emoteType = 1; }
    const qualN = ROUNDS[roundIdx].qual;
    if (p.place <= qualN) pushFeed(`🏁 ${p.name} qualified #${p.place} (${p.place}/${qualN})`, p.isPlayer);
  }
}

/* ============================== Main loop ============================== */
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, clock.getDelta());
  if (state !== 'paused') {
    elapsed += dt;
    updateCourse(dt);

    if (state === 'countdown') {
      countdownT -= dt;
      const n = Math.ceil(countdownT - 0.6);
      if (countdownT > 0.6) {
        const txt = String(Math.max(1, n));
        if (els.countdown.textContent !== txt) { els.countdown.textContent = txt; sfx.count(); }
      } else if (countdownT > 0) {
        if (els.countdown.textContent !== 'GO!') { els.countdown.textContent = 'GO!'; sfx.go(); }
      } else {
        state = 'racing'; els.countdown.hidden = true;
      }
      // idle beans bounce during countdown
      for (const p of participants) animateBean(p, dt, 0);
    } else if (state === 'racing' || (state === 'roundEnd' && pendingEnd)) {
      if (state === 'racing') {
        raceTime += dt;
        // Round-end conditions
        const R = ROUNDS[roundIdx];
        const isFinal = roundIdx === ROUNDS.length - 1;
        if (isFinal && finishCount >= 1 && !pendingEnd) pendingEnd = { t: 0.9 };
        else if (!isFinal && me().finished && me().place <= R.qual && !pendingEnd) pendingEnd = { t: 7 }; // backstop; fast-forward usually fills the spots first
        else if (!isFinal && finishCount >= R.qual && !me().finished && !pendingEnd) pendingEnd = { t: 0.5 };
        // You finished -> everybody else comes fast (3x) until the qualifying spots are filled
        if (!isFinal && me().finished && !ffActive) {
          ffActive = true;
          toast('⏩ Everyone else speeds up…', 1800);
        }
        if (ffActive && finishCount >= R.qual && pendingEnd) pendingEnd.t = Math.min(pendingEnd.t || 0, 0.05);
        if (raceTime >= R.limit && !pendingEnd) pendingEnd = { t: 0.1, timeout: true };
      }
      if (pendingEnd && state === 'racing') {
        pendingEnd.t -= dt;
        if (pendingEnd.t <= 0) {
          const wasTimeout = pendingEnd.timeout;
          pendingEnd = null; // clear BEFORE endRound, which stores {qualified, champion} for the Next Race button
          endRound(wasTimeout ? 'timeout' : 'finish');
        }
      }

      // Player input
      const hi = humanInput();
      const p = me();
      // Space = jump. Press Space again while airborne = dive (jump -> dive combo).
      // Shift also dives. Double-tapping Space on the ground therefore jumps then dives.
      let wantJump = false, wantDive = false;
      if (state === 'racing' && !p.finished) {
        if (diveQueued) wantDive = true;
        if (jumpQueued) { if (p.grounded) wantJump = true; else wantDive = true; }
      }
      jumpQueued = false; diveQueued = false;
      if (emoteQueued) { emoteQueued = false; if (state === 'racing') { p.emoteT = 1.6; p.emoteType = Math.floor(Math.random() * 3); sfx.click(); } }
      if (shoveQueued) { shoveQueued = false; if (state === 'racing' && !p.finished && (p.shoveCd || 0) <= 0) doShove(p); }

      for (const pl of participants) {
        if (!pl.active) continue;
        if (pl.isPlayer) {
          if (pl.finished) {
            // victory jog/shuffle in place at finish
            stepPlayer(pl, new THREE.Vector3(0, 0, 0), 0, dt, false, false);
          } else {
            stepPlayer(pl, hi.dir, pl.speed * (0.35 + 0.65 * hi.moveMag), dt, wantJump, wantDive);
            if (hi.moveMag > 0.1 && pl.diveT <= 0) pl.facing = Math.atan2(hi.dir.x, hi.dir.z);
          }
        } else {
          if (pl.finished) {
            stepPlayer(pl, new THREE.Vector3(0, 0, 0), 0, dt, false, false);
          } else {
            // Bots shove beans in front of them now and then
            if ((pl.shoveCd || 0) <= 0 && !pl.finished) {
              const fx2 = Math.sin(pl.facing), fz2 = Math.cos(pl.facing);
              for (const o of participants) {
                if (o === pl || !o.active || o.finished) continue;
                const dxo = o.group.position.x - pl.group.position.x, dzo = o.group.position.z - pl.group.position.z;
                const dist = Math.hypot(dxo, dzo);
                if (dist < 1.7 && dist > 0.01 && (dxo * fx2 + dzo * fz2) / dist > 0.55 && Math.random() < dt * 0.9) { doShove(pl); break; }
              }
            }
            if (ffActive) {
              // Fast-forward: everyone else's simulation runs 3 steps per frame
              // at NORMAL speeds — same jump arcs and trajectories as usual,
              // just 3x sooner. (Multiplying velocity broke leap-pad/gap arcs.)
              for (let s = 0; s < 3; s++) {
                const bi = botInput(pl, dt);
                stepPlayer(pl, bi.dir, bi.speed, dt, bi.wantJump, bi.wantDive);
                if (pl.finished) break;
              }
            } else {
              const bi = botInput(pl, dt);
              stepPlayer(pl, bi.dir, bi.speed, dt, bi.wantJump, bi.wantDive);
            }
            if (Math.random() < dt * 0.05) { pl.emoteT = 1.2; pl.emoteType = Math.floor(Math.random() * 3); }
          }
        }
        advanceCheckpoint(pl);
        checkFall(pl);
        if (state === 'racing') checkFinish(pl);
        // Dust puffs at the feet while running (player + nearby beans)
        pl.dustT = Math.max(0, (pl.dustT || 0) - dt);
        const hsp = Math.hypot(pl.vel.x, pl.vel.z);
        if (pl.grounded && hsp > 3 && pl.dustT <= 0 && (pl.isPlayer || pl.group.position.distanceTo(me().group.position) < 17)) {
          pl.dustT = 0.16;
          spawnDust(pl.group.position, 1, 1.2, 0.9, (pl.groundPlat && pl.groundPlat.water) ? 0x9fd4ff : 0xffffff, 0.55);
        }
        if (state === 'roundEnd' && pendingEnd && pendingEnd.qualified && pendingEnd.qualified.includes(pl)) {
          pl.emoteType = 1; pl.emoteT = Math.max(pl.emoteT, 0.6); // keep the victory dance going
        }
        animateBean(pl, dt, 0);
      }
      // Soft separation so beans don't overlap-stack
      for (let i = 0; i < participants.length; i++) {
        const a = participants[i]; if (!a.active) continue;
        for (let j = i + 1; j < participants.length; j++) {
          const b = participants[j]; if (!b.active) continue;
          const dx = b.group.position.x - a.group.position.x, dz = b.group.position.z - a.group.position.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < 0.55 && d2 > 0.00001) {
            const d = Math.sqrt(d2), push = (0.74 - d) / 2;
            const nx = dx / d, nz = dz / d;
            a.group.position.x -= nx * push; a.group.position.z -= nz * push;
            b.group.position.x += nx * push; b.group.position.z += nz * push;
          }
        }
      }
      if (state === 'racing') updateHUD(dt);
    } else if (state === 'lobby') {
      for (const p of participants) {
        if (p.active) animateBean(p, dt, 0);
      }
      // random lobby emotes
      if (Math.random() < dt * 0.7) {
        const p = participants[Math.floor(Math.random() * participants.length)];
        if (p && p.emoteT <= 0) { p.emoteT = 1.8; p.emoteType = Math.floor(Math.random() * 3); }
      }
    } else if (state === 'roundEnd') {
      // beans idle/dance behind the result panel
      for (const p of participants) {
        if (!p.active) continue;
        stepPlayer(p, new THREE.Vector3(0, 0, 0), 0, dt, false, false);
        if (p.finished && p.emoteT <= 0 && Math.random() < dt * 0.8) { p.emoteT = 1.6; p.emoteType = Math.floor(Math.random() * 3); }
        animateBean(p, dt, 0);
      }
    }
    stepConfetti(dt);
    stepDust(dt);
  }

  // Camera
  if (state === 'lobby') {
    const a = elapsed * 0.18;
    const cx = Math.sin(a) * 20, cz = 8 + Math.cos(a) * 16;
    camPos.set(cx, 10, cz);
    camera.position.lerp(camPos, Math.min(1, dt * 3));
    camera.lookAt(0, 1.0, 6);
    sun.position.set(camera.position.x + 18, 30, camera.position.z + 10);
    sun.target.position.set(0, 0, 8);
  } else {
    const p = me();
    const focus = (state === 'roundEnd' && pendingEnd && pendingEnd.champion && !me().finished)
      ? pendingEnd.champion : p;
    const fp = focus.group.position;
    // During countdown/race follow me; in roundEnd near finish keep me framed.
    const anchor = me().group.position;
    camTarget.set(anchor.x, anchor.y + 1.6, anchor.z);
    const off = new THREE.Vector3(
      Math.sin(camYaw) * Math.cos(camPitch),
      Math.sin(camPitch),
      Math.cos(camYaw) * Math.cos(camPitch)
    ).multiplyScalar(camDist);
    camPos.copy(camTarget).add(off);
    if (camPos.y < anchor.y + 0.7) camPos.y = anchor.y + 0.7;
    camera.position.lerp(camPos, Math.min(1, dt * 7));
    if (camShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * camShake * 0.5;
      camera.position.y += (Math.random() - 0.5) * camShake * 0.5;
      camShake = Math.max(0, camShake - dt * 2.4);
    }
    // FOV kick while diving / moving fast
    const mp = me();
    const targetFov = 58 + (mp && mp.diveT > 0 ? 9 : 0) + (mp && Math.hypot(mp.vel.x, mp.vel.z) > 12 ? 4 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.2) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
    camera.lookAt(camTarget.x, camTarget.y + 0.4, camTarget.z);
    sun.position.set(anchor.x + 16, anchor.y + 28, anchor.z + 8);
    sun.target.position.set(anchor.x, anchor.y, anchor.z);
  }

  sunSprite.position.set(camera.position.x - 60, camera.position.y + 45, camera.position.z - 120);

  renderer.render(scene, camera);
}

/* ============================== Init ============================== */
$('name-input').value = save.name || 'You';
createPlayers();
COURSE_THUMBS = captureCourseThumbs(); // builds each course once and captures a real preview picture; ends on course 0
renderCourseGrid();
participants = players.slice();
placeOnStart(participants);
refreshCurrency();
renderSkins();
window.__stumbleReady = true;
window.__stumbleDebug = () => ({
  state, roundIdx, raceTime: +raceTime.toFixed(1), finishCount, parts: participants.length, qual: ROUNDS[roundIdx].qual, ff: ffActive,
  me: me() ? { z: +me().group.position.z.toFixed(1), y: +me().group.position.y.toFixed(1), place: me().place, finished: me().finished, cp: me().cpIdx, diveT: +me().diveT.toFixed(2), grounded: me().grounded } : null,
  course: course ? course.courseName : null, lastCourseIdx, bagLeft: courseBag.length, slideZ: course ? course.firstSlideZ : null,
  speeds: participants.map(p => +p.speed.toFixed(2)).sort((a, b) => b - a),
  leader: participants.length ? (() => { const r = rankList(); return r[0] ? { name: r[0].name, z: +r[0].group.position.z.toFixed(1), place: r[0].place } : null; })() : null,
  finished: finishers.map(p => p.name),
  finishZ: course ? course.finishZ : null,
});
window.__stumblePlayCourse = idx => {
  createPlayers();
  participants = players.slice();
  roundIdx = 0;
  startRound(0, idx);
};
window.__stumbleTeleport = z2 => {
  const p = me(); if (!p) return;
  p.group.position.set(0, 0.5, z2);
  p.vel.set(0, 0, 0); p.diveT = 0; p.stun = 0;
  p.respawn.set(0, 0, Math.min(z2 + 6, 12));
};
frame();
