// wordShaders.js
// Text atlas + GLSL for the 22,186 glowing "I love you" particles.

import * as THREE from "../vendor/three.module.js";
import { ATLAS_GRID, ATLAS_CELLS } from "./petalCoordinates.js";

export const FONT_STACK =
  '"Nirmala UI", "Segoe UI", "Noto Sans", "Microsoft YaHei", "Malgun Gothic", "Arial Unicode MS", "Arial", sans-serif';

function fitFont(ctx, text, startPx, maxWidth, maxHeight) {
  let fs = startPx;
  let m = ctx.measureText(text);
  while (fs > 14) {
    ctx.font = `700 ${fs}px ${FONT_STACK}`;
    m = ctx.measureText(text);
    const asc = m.actualBoundingBoxAscent ?? fs * 0.8;
    const desc = m.actualBoundingBoxDescent ?? fs * 0.2;
    if (m.width <= maxWidth && asc + desc <= maxHeight) break;
    fs -= 2;
  }
  return { fs, m };
}

function drawWord(ctx, text, cx, cy, fs, m) {
  const asc = m.actualBoundingBoxAscent ?? fs * 0.8;
  const desc = m.actualBoundingBoxDescent ?? fs * 0.2;
  ctx.save();
  ctx.font = `700 ${fs}px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(255,255,255,0.85)";
  ctx.shadowBlur = Math.max(4, fs * 0.14);
  ctx.fillText(text, cx, cy + (asc - desc) / 2);
  ctx.fillText(text, cx, cy + (asc - desc) / 2); // double pass = brighter core
  ctx.restore();
}

/** 6×6 atlas of phrases. One texture feeds all 22,186 particles. */
export function createPhraseAtlas(phrases) {
  const cell = 256;
  const canvas = document.createElement("canvas");
  canvas.width = cell * ATLAS_GRID;
  canvas.height = cell * ATLAS_GRID;
  const ctx = canvas.getContext("2d");

  for (let i = 0; i < Math.min(phrases.length, ATLAS_CELLS); i++) {
    const cx = (i % ATLAS_GRID) * cell + cell / 2;
    const cy = Math.floor(i / ATLAS_GRID) * cell + cell / 2;
    const { fs, m } = fitFont(ctx, phrases[i], 56, 222, 88);
    drawWord(ctx, phrases[i], cx, cy, fs, m);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false; // gl_PointCoord.y = 0 is the top of the sprite in WebGL
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Tight single-phrase texture for the floating billboard words. */
export function createPhraseTexture(text) {
  const H = 112;
  const probe = document.createElement("canvas").getContext("2d");
  const { fs, m } = fitFont(probe, text, 66, 900, 86);
  const w = Math.max(96, Math.ceil(m.width) + 56);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  drawWord(ctx, text, w / 2, H / 2, fs, m);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { texture: tex, aspect: w / H };
}

export const roseVertexShader = /* glsl */ `
  uniform float uGrow;       // 0 → 1 : sentences stream in and build the bud
  uniform float uBloom;      // 0 → 1 : bud opens into the full rose
  uniform float uTime;
  uniform float uPixelScale; // drawing-buffer height / (2 * tan(fov/2))
  uniform float uMaxPoint;

  attribute vec3 aStart;
  attribute vec3 aBud;
  attribute vec3 aTarget;
  attribute vec3 aColor;
  attribute vec4 aMeta;      // x:type, y:appearDelay, z:bloomDelay, w:seed
  attribute float aCell;
  attribute float aSize;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vCell;

  void main() {
    // staggered arrival — every word has its own start time
    float appearStart = aMeta.y * 0.80 - 0.12;
    float appear = smoothstep(appearStart, appearStart + 0.16, uGrow);

    // staggered opening — outer petals first, heart last
    float bStart = aMeta.z * 0.38;
    float bloom = smoothstep(bStart, bStart + 0.62, uBloom);

    vec3 pos = mix(aStart, aBud, appear);
    pos = mix(pos, aTarget, bloom);

    // spiral inward while flying
    float flight = 1.0 - appear;
    float spiral = flight * flight * 1.7 * (0.35 + aMeta.w);
    float cs = cos(spiral);
    float sn = sin(spiral);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += flight * sin(aMeta.w * 31.0) * 0.45;

    // subtle breathing once settled
    float sway = 0.010 * appear;
    pos.x += sin(uTime * 0.8 + aMeta.w * 40.0 + pos.y * 1.6) * sway;
    pos.z += cos(uTime * 0.6 + aMeta.w * 33.0 + pos.x * 1.3) * sway;
    pos.y += sin(uTime * 1.1 + aMeta.w * 51.0) * sway * 0.5;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.86 + 0.14 * sin(uTime * 2.0 + aMeta.w * 47.0);
    float sizeWorld = aSize * (0.55 + 0.45 * appear);
    float px = sizeWorld * uPixelScale / max(-mv.z, 0.1);
    gl_PointSize = clamp(px, 1.5, uMaxPoint);

    vColor = aColor;
    vAlpha = appear * twinkle;
    vCell = aCell;
  }
`;

export const roseFragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uGrid;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vCell;

  void main() {
    vec2 pc = gl_PointCoord;
    vec2 cell = vec2(mod(vCell, uGrid), floor(vCell / uGrid));
    vec2 uv = (cell + pc) / uGrid;
    vec4 tex = texture2D(uAtlas, uv);
    float a = tex.a;
    if (a < 0.02) discard;

    float core = smoothstep(0.05, 0.55, a);
    gl_FragColor = vec4(vColor * (0.55 + 0.35 * core), a * vAlpha * 0.70);
  }
`;
