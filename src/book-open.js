import * as THREE from 'three';
import {
  makeLeatherTexture, makeLeatherBump, makeSpineTexture, makeEdgeTexture,
  mulberry32,
} from './textures.js';
import { PAGES, SPREADS, spreadTexture, prefetchSpread } from './pages.js';

/* local axes: gutter at x = 0, book lies in the XZ plane, Y up */
const PAGE_W = 0.205;   // one leaf, gutter to fore-edge
const PAGE_H = 0.300;   // head to tail
const COVER_M = 0.016;  // squares around the page block
const BLOCK_T = 0.050;  // page block thickness at the fore-edge
const BOARD_T = 0.0085;
const CENTER_Y = 0.028;

export const OPEN = {
  width: (PAGE_W + COVER_M) * 2,
  height: PAGE_H + COVER_M * 2,
  thickness: 0.072,
  mass: 2.9,
};

/* geometry of one leaf, for the page-flip rig */
export const PAGE = {
  w: PAGE_W,
  h: PAGE_H,
  surfaceY,
  pad: 0.0011,
  centerY: CENTER_Y,
};

const smoothstep = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* top surface of the page block: dips into the gutter, lifts and flares at the fore-edge */
function pageCurve(u) {
  return 0.0045 + 0.058 * Math.pow(u, 1.5) + 0.007 * smoothstep(u, 0.85, 1.0)
    - 0.0035 * Math.exp(-Math.pow(u / 0.2, 2));
}
function wrinkle(u, z) {
  return 0.0006 * Math.sin(z * 26 + u * 7.0) * smoothstep(u, 0.12, 0.75);
}
function surfaceY(u, z) { return pageCurve(u) + wrinkle(u, z); }

function topSurface(sign) {
  const N = 72, M = 44;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    for (let j = 0; j <= M; j++) {
      const z = -PAGE_H / 2 + (j / M) * PAGE_H;
      pos.push(sign * u * PAGE_W, surfaceY(u, z), z);
      uv.push(sign > 0 ? 0.5 + 0.5 * u : 0.5 - 0.5 * u, 0.5 - z / PAGE_H);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j;
      const b = a + 1;
      const c = a + (M + 1);
      const d = c + 1;
      if (sign > 0) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function foreEdgeWall(sign) {
  const M = 40;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= M; j++) {
    const z = -PAGE_H / 2 + (j / M) * PAGE_H;
    const top = surfaceY(1, z);
    pos.push(sign * PAGE_W, 0, z);
    uv.push((j / M) * 5, 0);
    pos.push(sign * PAGE_W, top, z);
    uv.push((j / M) * 5, 1);
  }
  for (let j = 0; j < M; j++) {
    const a = j * 2, b = a + 1, c = a + 2, d = a + 3;
    if (sign > 0) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function endWall(sign, zSign) {
  const N = 72;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const top = surfaceY(u, zSign * PAGE_H / 2);
    pos.push(sign * u * PAGE_W, 0, zSign * PAGE_H / 2);
    uv.push(u * 5, 0);
    pos.push(sign * u * PAGE_W, top, zSign * PAGE_H / 2);
    uv.push(u * 5, 1);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    if ((sign > 0) === (zSign > 0)) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createOpenBook() {
  const outer = new THREE.Group();
  outer.name = 'open-book';
  const group = new THREE.Group();
  group.position.y = -CENTER_Y;
  outer.add(group);

  const leatherMap = makeLeatherTexture(1024, 5);
  const leatherBump = makeLeatherBump(512);
  const leather = new THREE.MeshPhysicalMaterial({
    color: 0xa4654f, map: leatherMap, bumpMap: leatherBump, bumpScale: 0.02,
    roughness: 0.62, metalness: 0.02, clearcoat: 0.14, clearcoatRoughness: 0.62,
    sheen: 0.16, sheenColor: new THREE.Color(0xff9a68), sheenRoughness: 0.82,
  });
  const leatherEdge = new THREE.MeshStandardMaterial({ color: 0x2c0d07, roughness: 0.7, metalness: 0.04 });
  const paperMat = new THREE.MeshStandardMaterial({
    map: spreadTexture(0), roughness: 0.93, metalness: 0.02, side: THREE.FrontSide,
  });
  const paperBackMat = new THREE.MeshStandardMaterial({
    color: 0xe7d9b8, roughness: 0.96, metalness: 0.0, side: THREE.BackSide,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    map: makeEdgeTexture(), roughness: 0.44, metalness: 0.4, side: THREE.DoubleSide,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xc49b4c, metalness: 0.32, roughness: 0.48, envMapIntensity: 0.7,
  });
  const paperSheet = new THREE.MeshStandardMaterial({
    map: paperMat.map, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide,
  });

  /* page block */
  for (const sign of [1, -1]) {
    const top = new THREE.Mesh(topSurface(sign), paperMat);
    top.name = sign > 0 ? 'page-right' : 'page-left';
    top.receiveShadow = true;
    top.castShadow = true;
    group.add(top);

    const back = new THREE.Mesh(topSurface(sign), paperBackMat);
    group.add(back);

    const fore = new THREE.Mesh(foreEdgeWall(sign), edgeMat);
    fore.receiveShadow = true;
    group.add(fore);

    for (const zSign of [1, -1]) {
      const wall = new THREE.Mesh(endWall(sign, zSign), edgeMat);
      wall.receiveShadow = true;
      group.add(wall);
    }
  }

  /* the dark seam in the gutter */
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.0016, PAGE_H - 0.002),
    new THREE.MeshStandardMaterial({ color: 0x2a110b, roughness: 0.85 }),
  );
  seam.position.set(0, 0.0009, 0);
  group.add(seam);

  /* boards: rounded leather slabs with a soft tooled edge */
  const bw = PAGE_W + COVER_M * 2;
  const bh = PAGE_H + COVER_M * 2;

  function roundedRect(w, h, r) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2);
    s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r);
    s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r);
    s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
  }

  const boardGeo = new THREE.ExtrudeGeometry(roundedRect(bw, bh, 0.005), {
    depth: BOARD_T, bevelEnabled: true, bevelSize: 0.0011, bevelThickness: 0.0011,
    bevelSegments: 2, curveSegments: 6,
  });
  boardGeo.rotateX(-Math.PI / 2);
  for (const sign of [1, -1]) {
    const board = new THREE.Mesh(boardGeo, [leather, leatherEdge]);
    board.position.set(sign * bw / 2, -BOARD_T + 0.0004, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    board.name = sign > 0 ? 'board-right' : 'board-left';
    group.add(board);
  }

  /* double gold fillet on the leather margin (dentelle) */
  const fy = 0.00135;
  const fillets = [0.0052, 0.0104];
  for (const sign of [1, -1]) {
    fillets.forEach((ins, k) => {
      const w = k === 0 ? 0.0011 : 0.0006;
      const xOuter = sign * (bw / 2 - ins);
      const xInner = sign * ins;
      const zEdge = bh / 2 - ins;
      const runZ = new THREE.BoxGeometry(w, 0.00035, zEdge * 2);
      for (const x of [xOuter, xInner]) {
        const bar = new THREE.Mesh(runZ, gold);
        bar.position.set(x, fy, 0);
        group.add(bar);
      }
      const runX = new THREE.BoxGeometry(bw / 2 - ins * 2, 0.00035, w);
      for (const zs of [1, -1]) {
        const bar = new THREE.Mesh(runX, gold);
        bar.position.set(sign * bw / 4, fy, zs * zEdge);
        group.add(bar);
      }
    });
  }

  /* gilt line along the fore-edge lip */
  for (const sign of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const z = -PAGE_H / 2 + (i / 60) * PAGE_H;
      pts.push(new THREE.Vector3(sign * (PAGE_W + 0.0006), surfaceY(1, z) + 0.0003, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const gild = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.0007, 4, false), gold);
    gild.name = 'gilt-edge';
    group.add(gild);
  }

  /* loose leaf tips lifting off the fore-edge — the fanned look */
  function leafTip(sign, z0, lift, width) {
    const N = 22, M = 3;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const u = 0.52 + t * 0.48;
      const prof = Math.pow(t, 1.5) * (1.0 - 0.35 * smoothstep(t, 0.88, 1.0));
      for (let j = 0; j <= M; j++) {
        const z = z0 + (j / M - 0.5) * width;
        pos.push(sign * u * PAGE_W, surfaceY(u, z) + lift * prof + 0.0007, z);
        uv.push(sign > 0 ? 0.5 + 0.5 * u : 0.5 - 0.5 * u, 0.5 - z / PAGE_H);
      }
    }
    const row = M + 1;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
        if (sign > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const tips = [
    [-0.108, 0.0026, 0.07], [-0.03, 0.0011, 0.055],
    [0.042, 0.0032, 0.065], [0.108, 0.0007, 0.05],
  ];
  for (const sign of [1, -1]) {
    for (const [z0, lift, width] of tips) {
      const tip = new THREE.Mesh(leafTip(sign, z0, lift, width), paperSheet);
      tip.castShadow = true;
      tip.receiveShadow = true;
      group.add(tip);
    }
  }

  outer.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  return {
    group: outer,
    dims: OPEN,
    centerY: CENTER_Y,
    pages: { total: PAGES, spreads: SPREADS },
    parts: { sheetMaterial: paperSheet },
    /* which spread of pages is lying on the block right now */
    setSpread(k) {
      const s = Math.max(0, Math.min(SPREADS - 1, Math.round(k)));
      const tex = spreadTexture(s);
      if (paperMat.map !== tex) {
        paperMat.map = tex;
        paperMat.needsUpdate = true;
      }
      prefetchSpread(s + 1);
      prefetchSpread(s - 1);
      return s;
    },
    dispose() {
      outer.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); });
      });
    },
  };
}
