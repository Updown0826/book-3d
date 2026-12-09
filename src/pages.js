/* Page + spread texture cache.
 *
 * The book has `PAGES` numbered pages, two per spread. Every page is drawn
 * procedurally (see textures.js) and is a little expensive, so canvases and
 * GPU textures live in small LRU caches and are shared between the resting
 * spread and the leaves that are mid-flight.
 */
import * as THREE from 'three';
import { makePageCanvas, composeSpread } from './textures.js';

export const PAGES = 48;                 /* even: 24 spreads, 24 leaves */
export const SPREADS = PAGES / 2;

const PAGE_MAX = 10;
const SPREAD_MAX = 5;
const TEX_MAX = 18;

const canvasCache = new Map();           /* pageNo -> canvas */
const texCache = new Map();              /* `${page}|${mirror}` -> texture */
const spreadCache = new Map();           /* spread -> texture */
const inUse = new Set();                 /* textures a flying leaf still holds */

/* a leaf keeps its two faces until it lands: eviction must not free them */
export function holdTextures(texes) {
  for (const t of texes) if (t) inUse.add(t);
}
export function releaseTextures(texes) {
  for (const t of texes) if (t) inUse.delete(t);
}
export function clearHolds() { inUse.clear(); }

function trimTextures(max) {
  while (texCache.size > max) {
    let evicted = false;
    for (const [key, tex] of texCache) {
      if (inUse.has(tex)) continue;
      texCache.delete(key);
      tex.dispose();
      evicted = true;
      break;
    }
    if (!evicted) break;
  }
}

function touch(map, key) {
  const v = map.get(key);
  if (v === undefined) return undefined;
  map.delete(key);
  map.set(key, v);
  return v;
}

function trim(map, max, disposeFn = null) {
  while (map.size > max) {
    const key = map.keys().next().value;
    const v = map.get(key);
    map.delete(key);
    if (disposeFn) disposeFn(v);
  }
}

export function pageCanvas(pageNo) {
  const hit = touch(canvasCache, pageNo);
  if (hit) return hit;
  const c = makePageCanvas(pageNo);
  canvasCache.set(pageNo, c);
  trim(canvasCache, PAGE_MAX);
  return c;
}

export function pageTexture(pageNo, mirrored = false) {
  const key = `${pageNo}|${mirrored ? 1 : 0}`;
  const hit = texCache.get(key);
  if (hit) return hit;

  const tex = new THREE.CanvasTexture(pageCanvas(pageNo));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  if (mirrored) {
    /* the far side of a leaf shows its map mirrored — pre-mirror it back */
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    tex.offset.x = 1;
  }
  tex.needsUpdate = true;
  texCache.set(key, tex);
  trimTextures(TEX_MAX);
  return tex;
}

export function spreadTexture(spread) {
  const hit = touch(spreadCache, spread);
  if (hit) return hit;

  const s = Math.max(0, Math.min(SPREADS - 1, spread));
  const canvas = composeSpread(pageCanvas(s * 2 + 1), pageCanvas(s * 2 + 2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  spreadCache.set(s, tex);
  trim(spreadCache, SPREAD_MAX, (t) => t.dispose());
  return tex;
}

/* warm the caches a beat ahead of the reader, so a turn never hitches */
export function prefetchSpread(spread) {
  if (spread < 0 || spread >= SPREADS) return;
  if (spreadCache.has(spread)) return;
  const run = () => {
    if (!spreadCache.has(spread)) spreadTexture(spread);
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 800 });
  else setTimeout(run, 40);
}

export function disposePageCache() {
  texCache.forEach((t) => t.dispose());
  spreadCache.forEach((t) => t.dispose());
  texCache.clear();
  spreadCache.clear();
  canvasCache.clear();
}
