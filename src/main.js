// main.js — Language_of_Love
// A rose made of 22,186 "I love you"s in 117 languages.
// Timeline: sentences stream in → bud forms → stem grows → bloom → quote.

import * as THREE from "../vendor/three.module.js";
import {
  LANGUAGES,
  CLOUD_PHRASES,
  TOTAL_SENTENCES,
  LANGUAGE_COUNT,
} from "./languageData.js";
import { buildRoseParticles, ATLAS_GRID } from "./petalCoordinates.js";
import {
  createPhraseAtlas,
  createPhraseTexture,
  roseVertexShader,
  roseFragmentShader,
} from "./wordShaders.js";

// ------------------------------------------------------------------ config
const FOV = 32;
const BASE_DIST = 11.5;
const DURATION = 26.0;
const GROW_END = 4.1;     // sentences finished streaming into the bud
const BLOOM_START = 4.35; // petals begin to open
const BLOOM_END = 6.2;    // fully bloomed
const QUOTE_START = 21.6;
const QUOTE_END = 23.0;

// Camera keys: orbit angle, zoom (× BASE_DIST), height, look-at height.
const CAMERA_KEYS = [
  { t: 0.0,  ang: 0.00, zoom: 0.98, y: 1.05, ly: 0.86, lx: 0.0 },
  { t: 2.6,  ang: 0.10, zoom: 0.80, y: 0.95, ly: 0.92, lx: 0.0 },
  { t: 4.3,  ang: 0.16, zoom: 0.74, y: 0.95, ly: 0.95, lx: 0.0 },
  { t: 6.2,  ang: 0.18, zoom: 0.52, y: 1.38, ly: 0.92, lx: 0.0 },
  { t: 8.0,  ang: 0.45, zoom: 0.40, y: 1.15, ly: 0.85, lx: 0.0 },
  { t: 10.0, ang: 0.95, zoom: 0.34, y: 1.00, ly: 0.80, lx: 0.05 },
  { t: 12.0, ang: 1.55, zoom: 0.31, y: 0.95, ly: 0.78, lx: 0.10 },
  { t: 14.0, ang: 2.10, zoom: 0.36, y: 1.10, ly: 0.80, lx: 0.05 },
  { t: 17.0, ang: 2.85, zoom: 0.44, y: 1.55, ly: 0.86, lx: 0.0 },
  { t: 19.5, ang: 3.35, zoom: 0.60, y: 1.25, ly: 0.60, lx: 0.0 },
  { t: 22.0, ang: 3.55, zoom: 0.84, y: 0.62, ly: 0.02, lx: 0.0 },
  { t: 24.2, ang: 3.62, zoom: 0.96, y: 0.45, ly: -0.19, lx: 0.0 },
  { t: 26.0, ang: 3.64, zoom: 0.98, y: 0.42, ly: -0.21, lx: 0.0 },
];

const PHASES = [
  { name: "bud", until: 2.4 },
  { name: "stem", until: 4.6 },
  { name: "bloom", until: 21.2 },
  { name: "quote", until: DURATION },
];

// ------------------------------------------------------------------ helpers
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
function ss(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function smoother(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
let frozenT = params.has("t") ? Math.max(0, parseFloat(params.get("t")) || 0) : null;
const autoLoop = params.has("loop");
const hideUi = params.get("ui") === "0";
if (hideUi) document.body.classList.add("no-ui");
if (params.get("quote") === "0") document.body.classList.add("no-quote");

// ------------------------------------------------------------------ renderer
const canvasHost = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
const compactScreen =
  window.matchMedia("(max-width: 600px)").matches ||
  window.matchMedia("(pointer: coarse)").matches;
renderer.setPixelRatio(
  Math.min(window.devicePixelRatio || 1, compactScreen ? 1.3 : 1.6)
);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x030207, 1);
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030207);
const camera = new THREE.PerspectiveCamera(
  FOV,
  window.innerWidth / window.innerHeight,
  0.1,
  300
);

// ------------------------------------------------------------------ rose
const roseData = buildRoseParticles();
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(roseData.aBud, 3));
geometry.setAttribute("aStart", new THREE.BufferAttribute(roseData.aStart, 3));
geometry.setAttribute("aBud", new THREE.BufferAttribute(roseData.aBud, 3));
geometry.setAttribute("aTarget", new THREE.BufferAttribute(roseData.aTarget, 3));
geometry.setAttribute("aColor", new THREE.BufferAttribute(roseData.aColor, 3));
geometry.setAttribute("aMeta", new THREE.BufferAttribute(roseData.aMeta, 4));
geometry.setAttribute("aCell", new THREE.BufferAttribute(roseData.aCell, 1));
geometry.setAttribute("aSize", new THREE.BufferAttribute(roseData.aSize, 1));
geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 20);

const atlas = createPhraseAtlas(CLOUD_PHRASES);
const roseUniforms = {
  uGrow: { value: 0 },
  uBloom: { value: 0 },
  uTime: { value: 0 },
  uAtlas: { value: atlas },
  uGrid: { value: ATLAS_GRID },
  uPixelScale: { value: 1200 },
  uMaxPoint: { value: 150 },
};

const roseMaterial = new THREE.ShaderMaterial({
  uniforms: roseUniforms,
  vertexShader: roseVertexShader,
  fragmentShader: roseFragmentShader,
  transparent: true,
  depthWrite: false, // additive accumulation keeps the petals lush and glowing
  depthTest: true,
  blending: THREE.AdditiveBlending,
});

const roseGroup = new THREE.Group();
const rosePoints = new THREE.Points(geometry, roseMaterial);
rosePoints.frustumCulled = false;
roseGroup.add(rosePoints);
// slightly taller / narrower silhouette — closer to a real long-stemmed rose
roseGroup.scale.set(0.86, 1.20, 0.86);
scene.add(roseGroup);

// ------------------------------------------------------------------ stars
{
  const srng = mulberry32(0x57a25);
  const count = 800;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = srng() * 2 - 1;
    const phi = srng() * Math.PI * 2;
    const r = 24 + srng() * 44;
    const s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(phi) * s * r;
    pos[i * 3 + 1] = u * r * 0.8;
    pos[i * 3 + 2] = Math.sin(phi) * s * r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({
    color: 0xffdfee,
    size: 0.05,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(g, m);
  stars.frustumCulled = false;
  scene.add(stars);
}

// ------------------------------------------------------------------ floating words
const cloudSprites = [];
{
  const crng = mulberry32(0xc10d5);
  const phraseTextures = CLOUD_PHRASES.map((p) => createPhraseTexture(p));

  function addSprite(x, y, z, h, group, op) {
    const pt = phraseTextures[Math.floor(crng() * phraseTextures.length)];
    const green = crng() < 0.34;
    const color = green
      ? new THREE.Color(0.32, 0.92, 0.58)
      : crng() < 0.4
      ? new THREE.Color(0.95, 0.34, 0.56)
      : new THREE.Color(0.95, 0.52, 0.70);

    const mat = new THREE.SpriteMaterial({
      map: pt.texture,
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(h * pt.aspect, h, 1);
    sp.position.set(x, y, z);
    scene.add(sp);

    cloudSprites.push({
      sp,
      base: new THREE.Vector3(x, y, z),
      h,
      group, // 0 = opening cloud, 1 = fly-through swarm
      phase: crng() * Math.PI * 2,
      baseRot: (crng() - 0.5) * 0.07,
      op,
    });
  }

  // A · opening cloud — words orbiting the bud
  for (let i = 0; i < 44; i++) {
    const ang = crng() * Math.PI * 2;
    const r = 1.7 + crng() * 3.2;
    addSprite(
      Math.cos(ang) * r,
      -1.4 + crng() * 4.2,
      Math.sin(ang) * r,
      0.20 + crng() * 0.34,
      0,
      0.42 + crng() * 0.25
    );
  }
  // A · near-camera words for the opening shot
  for (let i = 0; i < 11; i++) {
    addSprite(
      (crng() * 2 - 1) * 6.0,
      -2.4 + crng() * 6.6,
      6.2 + crng() * 4.4,
      0.36 + crng() * 0.38,
      0,
      0.34 + crng() * 0.22
    );
  }
  // B · fly-through swarm — the camera dives straight through these
  for (let i = 0; i < 56; i++) {
    const ang = crng() * Math.PI * 2;
    const r = 2.4 + crng() * 2.9;
    addSprite(
      Math.cos(ang) * r,
      -1.5 + crng() * 4.6,
      Math.sin(ang) * r,
      0.20 + crng() * 0.34,
      1,
      0.40 + crng() * 0.28
    );
  }
}

// ------------------------------------------------------------------ HUD refs
const elSent = document.getElementById("sent");
const elLang = document.getElementById("lang");
const elTimer = document.getElementById("timer");
const elProgressFill = document.getElementById("progressFill");
const elQuote = document.getElementById("quote");
const elPhases = [...document.querySelectorAll(".phase")];
const elReplay = document.getElementById("replay");

let shownSent = -1;
let shownLang = -1;
let shownSec = -1;
let shownPhase = -1;

function updateHud(t) {
  const p = 1 - Math.pow(1 - clamp01(t / 7.0), 2.6);
  const sent = Math.floor(TOTAL_SENTENCES * p);
  if (sent !== shownSent) {
    shownSent = sent;
    elSent.textContent = sent.toLocaleString("en-US");
  }
  const lp = clamp01(t / 2.2);
  const lang = Math.round(LANGUAGE_COUNT * (1 - Math.pow(1 - lp, 2)));
  if (lang !== shownLang) {
    shownLang = lang;
    elLang.textContent = String(lang);
  }
  const sec = Math.min(25, Math.floor(t));
  if (sec !== shownSec) {
    shownSec = sec;
    elTimer.textContent = "00:" + String(sec).padStart(2, "0");
  }
  elProgressFill.style.transform = `scaleX(${clamp01(t / DURATION)})`;

  let phase = 0;
  for (let i = 0; i < PHASES.length; i++) {
    if (t < PHASES[i].until) {
      phase = i;
      break;
    }
    phase = i;
  }
  if (phase !== shownPhase) {
    shownPhase = phase;
    elPhases.forEach((el, i) => {
      el.classList.toggle("active", i === phase);
      el.classList.toggle("done", i < phase);
    });
  }

  const q = ss(QUOTE_START, QUOTE_END, t);
  elQuote.style.opacity = q.toFixed(3);
  elQuote.style.transform = `translate(-50%, ${(1 - q) * 12}px)`;
}

// ------------------------------------------------------------------ camera
function sampleCamera(t) {
  const k = CAMERA_KEYS;
  if (t <= k[0].t) return k[0];
  if (t >= k[k.length - 1].t) return k[k.length - 1];
  let i = 0;
  while (i < k.length - 2 && t > k[i + 1].t) i++;
  const a = k[i];
  const b = k[i + 1];
  const p = smoother(clamp01((t - a.t) / (b.t - a.t)));
  return {
    ang: lerp(a.ang, b.ang, p),
    zoom: lerp(a.zoom, b.zoom, p),
    y: lerp(a.y, b.y, p),
    ly: lerp(a.ly, b.ly, p),
    lx: lerp(a.lx, b.lx, p),
  };
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pixelScale =
    renderer.domElement.height * 0.5 / Math.tan((FOV * Math.PI) / 360);
  roseUniforms.uPixelScale.value = pixelScale;
  roseUniforms.uMaxPoint.value = 150 * renderer.getPixelRatio();
}
window.addEventListener("resize", resize);
resize();

// ------------------------------------------------------------------ loop
let startTime = performance.now();

function applyTime(t) {
  const grow = clamp01(0.04 + t / GROW_END);
  const bloom = clamp01((t - BLOOM_START) / (BLOOM_END - BLOOM_START));
  roseUniforms.uGrow.value = grow;
  roseUniforms.uBloom.value = bloom;
  roseUniforms.uTime.value = t;

  // camera
  const fit = Math.max(1, 0.73 / camera.aspect);
  const k = sampleCamera(t);
  const d = BASE_DIST * k.zoom * fit;
  camera.position.set(
    Math.sin(k.ang) * d + k.lx,
    k.y,
    Math.cos(k.ang) * d
  );
  let lookY = k.ly;
  // In landscape, nudge the final composition up so the quote clears the stem.
  const wide = ss(1.15, 1.6, camera.aspect);
  if (wide > 0) lookY -= 0.35 * wide * ss(19.5, 23.5, t);
  camera.lookAt(k.lx, lookY, 0);
  camera.updateProjectionMatrix();

  // floating words — two waves: opening cloud, then the fly-through swarm
  const cloudOpening = ss(0.0, 0.7, t) * (1 - ss(4.4, 6.0, t));
  const cloudSwarm = ss(8.4, 9.8, t) * (1 - ss(12.9, 14.6, t));
  for (let i = 0; i < cloudSprites.length; i++) {
    const s = cloudSprites[i];
    const sp = s.sp;
    const wave = s.group === 0 ? cloudOpening : cloudSwarm;
    const dist = sp.position.distanceTo(camera.position);
    const nearFade = ss(0.7, 1.8, dist);
    const op = wave * s.op * nearFade;
    sp.visible = op > 0.004;
    if (!sp.visible) continue;
    sp.material.opacity = op;
    sp.position.x = s.base.x + Math.sin(t * 0.22 + s.phase) * 0.16;
    sp.position.y =
      s.base.y +
      Math.sin(t * 0.31 + s.phase * 1.7) * 0.12 +
      Math.sin(t * 0.07 + s.phase) * 0.22;
    sp.position.z = s.base.z + Math.cos(t * 0.19 + s.phase) * 0.12;
    sp.material.rotation = s.baseRot + Math.sin(t * 0.24 + s.phase) * 0.04;
  }

  updateHud(t);
}

function frame(now) {
  let t;
  if (frozenT !== null) {
    t = Math.min(frozenT, DURATION);
  } else {
    t = (now - startTime) / 1000;
    if (autoLoop && t > DURATION + 2.0) {
      startTime = now;
      t = 0;
    }
    t = Math.min(t, DURATION);
  }
  applyTime(t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ replay
function replay() {
  frozenT = null;
  startTime = performance.now();
  if (history.replaceState && params.has("t")) {
    params.delete("t");
    history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params.toString() : ""));
  }
}
elReplay.addEventListener("click", replay);
window.addEventListener("keydown", (e) => {
  if (e.key === "r" || e.key === "R") replay();
});

// expose a tiny debug hook (used by the README / for screenshots)
window.__love = {
  renderAt: (t) => {
    frozenT = t;
  },
  info: () => ({
    particles: roseData.count,
    languages: LANGUAGES.length,
    phrases: CLOUD_PHRASES.length,
  }),
};
