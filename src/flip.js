import * as THREE from 'three';
import { PAGE } from './book-open.js';

/* ------------------------------------------------------------------ *
 *  Leaf animator
 *
 *  A leaf starts flat on one stack, swings over the gutter while its
 *  free edge trails behind (the outer corner leads a little more than
 *  the inner one) and settles flat on the other stack.  Everything
 *  lives in the book's own local space, so leaves keep turning while
 *  the book is dragged, thrown or frozen.
 *
 *  `dir = 1` turns right -> left (reading forward),
 *  `dir = -1` turns left -> right (reading back).
 * ------------------------------------------------------------------ */

const SEG_U = 18;         /* along the leaf, gutter -> fore-edge */
const SEG_Z = 4;          /* across the leaf, head -> tail */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (x, a, b) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function buildGeometry() {
  const count = (SEG_U + 1) * (SEG_Z + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));

  const uv = new Float32Array(count * 2);
  let k = 0;
  for (let i = 0; i <= SEG_U; i++) {
    const u = i / SEG_U;
    for (let j = 0; j <= SEG_Z; j++) {
      const z = -PAGE.h / 2 + (j / SEG_Z) * PAGE.h;
      uv[k++] = u;                     /* one page fills the whole leaf */
      uv[k++] = 0.5 - z / PAGE.h;
    }
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const idx = [];
  const row = SEG_Z + 1;
  for (let i = 0; i < SEG_U; i++) {
    for (let j = 0; j < SEG_Z; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const paths = [];   /* reused per-frame leaf cross sections */

function deform(geo, t, dir) {
  const theta = Math.PI * t;
  const breathe = Math.sin(Math.PI * t);
  const lag = Math.min(1.35 * breathe, theta * 0.95);  /* free edge trails, never dips */
  const twist = 0.4 * breathe;       /* one corner flips a hair earlier */
  const bow = 0.0035 * breathe;      /* paper never stays perfectly flat */
  const wOut = smooth(t, 0, 0.18);   /* leave the starting stack */
  const wIn = smooth(t, 0.82, 1.0);  /* settle onto the landing stack */
  const step = PAGE.w / SEG_U;

  /* one integrated path per row (the twist depends on z) */
  for (let j = 0; j <= SEG_Z; j++) {
    const z = -PAGE.h / 2 + (j / SEG_Z) * PAGE.h;
    const zt = z / (PAGE.h * 0.5);
    let p = paths[j];
    if (!p) p = paths[j] = { xs: new Float32Array(SEG_U + 1), ys: new Float32Array(SEG_U + 1), z };
    let x = 0;
    let y = PAGE.surfaceY(0, z) + PAGE.pad;
    p.xs[0] = x;
    p.ys[0] = y;
    for (let i = 1; i <= SEG_U; i++) {
      const u = (i - 0.5) / SEG_U;
      const phi = theta - lag * Math.pow(u, 1.6) + twist * zt * u;
      x += Math.cos(phi) * step;
      y += Math.sin(phi) * step;
      p.xs[i] = x;
      p.ys[i] = y;
    }
  }

  const pos = geo.attributes.position.array;
  let k = 0;
  for (let i = 0; i <= SEG_U; i++) {
    const u = i / SEG_U;
    for (let j = 0; j <= SEG_Z; j++) {
      const p = paths[j];
      const z = p.z;
      const restY = PAGE.surfaceY(u, z) + PAGE.pad;
      const x = (u * PAGE.w) * (1 - wOut) + p.xs[i] * wOut;
      const y = restY * (1 - wOut) + p.ys[i] * wOut;
      const xf = x * (1 - wIn) + (-u * PAGE.w) * wIn;
      let yf = y * (1 - wIn) + restY * wIn;
      yf += bow * Math.cos((z / (PAGE.h * 0.5)) * Math.PI * 0.5) * u * (1 - wIn);
      pos[k] = xf * dir;
      pos[k + 1] = yf;
      pos[k + 2] = z;
      k += 3;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  geo.attributes.normal.needsUpdate = true;
  geo.computeBoundingSphere();
}

export function createLeafAnimator({ parent, material, pool = 5, onLand = null }) {
  const sheets = [];
  for (let i = 0; i < pool; i++) {
    const geo = buildGeometry();
    const mat = material.clone();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = `flip-leaf-${i}`;
    parent.add(mesh);
    sheets.push({ mesh, mat, geo, t: 0, life: 0.42, dir: 1, active: false });
  }

  let count = 0;

  return {
    /** start one leaf; returns false when every sheet is busy */
    launch({ dir = 1, startTex = null, endTex = null, life = 0.42 } = {}) {
      const sheet = sheets.find((s) => !s.active);
      if (!sheet) return false;
      sheet.active = true;
      sheet.t = 0.004;
      sheet.life = life;
      sheet.dir = dir;
      sheet.startTex = startTex;
      sheet.endTex = endTex;
      if (startTex) sheet.mat.map = startTex;
      sheet.mat.needsUpdate = true;
      sheet.mesh.visible = true;
      count += 1;
      deform(sheet.geo, 0.004, dir);
      return true;
    },
    get busy() { return count > 0; },
    get activeCount() { return count; },
    update(dt) {
      const step = Math.min(dt, 0.05);
      for (const s of sheets) {
        if (!s.active) continue;
        s.t += step / s.life;
        if (s.t >= 1) {
          s.active = false;
          count -= 1;
          s.mesh.visible = false;
          onLand?.(s.dir, s.startTex, s.endTex);
          continue;
        }
        /* once the leaf passes edge-on we are looking at its other face */
        if (s.endTex && s.t >= 0.5 && s.mat.map !== s.endTex) {
          s.mat.map = s.endTex;
          s.mat.needsUpdate = true;
        }
        deform(s.geo, s.t, s.dir);
      }
    },
    dispose() {
      for (const s of sheets) {
        parent.remove(s.mesh);
        s.geo.dispose();
        s.mat.dispose();
      }
      sheets.length = 0;
      count = 0;
    },
  };
}
