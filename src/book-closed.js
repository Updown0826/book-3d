import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  makeLeatherTexture, makeLeatherBump, makeFoilTexture, makeSpineTexture, mulberry32,
} from './textures.js';

/* local axes: X = width (spine at -X), Y = thickness, Z = height */
export const CLOSED = {
  pageW: 0.250,
  pageH: 0.330,
  pageT: 0.052,
  coverT: 0.005,
  overhang: 0.008,
  spineR: 0.031,
  mass: 2.35,
  massNote: '2.35 kg',
};

const boardW = CLOSED.pageW + CLOSED.overhang + 0.004; // 0.262
const boardH = CLOSED.pageH + CLOSED.overhang * 2;      // 0.346
const boardX = (CLOSED.overhang + 0.004) / 2;           // board centre sits fore-edge-biased
const boardY = CLOSED.pageT / 2 + CLOSED.coverT / 2;

export function createClosedBook() {
  const group = new THREE.Group();
  group.name = 'closed-book';
  const rand = mulberry32(4242);

  /* ---------------- materials ---------------- */
  const leatherMap = makeLeatherTexture(1024, 5);
  const leatherBump = makeLeatherBump(512);

  const leatherTop = new THREE.MeshPhysicalMaterial({
    map: leatherMap,
    bumpMap: leatherBump,
    bumpScale: 0.02,
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.62,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xffb27a),
    sheenRoughness: 0.8,
  });
  const leatherEdge = new THREE.MeshStandardMaterial({
    color: 0x2c0d07, roughness: 0.72, metalness: 0.04,
  });
  const leatherSpine = new THREE.MeshPhysicalMaterial({
    map: makeSpineTexture(512, 1024),
    roughness: 0.6,
    metalness: 0.02,
    clearcoat: 0.2,
    clearcoatRoughness: 0.6,
  });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x36100a, roughness: 0.52, metalness: 0.05 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xe6c58c, metalness: 0.62, roughness: 0.34, envMapIntensity: 1.2,
    emissive: new THREE.Color(0x241705), emissiveIntensity: 1,
  });
  const silk = new THREE.MeshPhysicalMaterial({
    color: 0x5d1616, roughness: 0.5, metalness: 0.05, sheen: 0.9,
    sheenColor: new THREE.Color(0xff7d5a), sheenRoughness: 0.42, side: THREE.DoubleSide,
  });

  /* ---------------- cover boards ---------------- */
  const boardGeo = new THREE.BoxGeometry(boardW, CLOSED.coverT, boardH);
  const boardMats = [
    leatherEdge, leatherEdge, leatherTop, leatherTop, leatherEdge, leatherEdge,
  ];
  for (const sign of [1, -1]) {
    const board = new THREE.Mesh(boardGeo, boardMats);
    board.position.set(boardX, sign * boardY, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    board.name = sign > 0 ? 'front-board' : 'back-board';
    group.add(board);
  }

  /* gold foil tooling, floated a hair above the front board */
  const foil = new THREE.Mesh(
    new THREE.PlaneGeometry(boardW - 0.002, boardH - 0.002),
    new THREE.MeshStandardMaterial({
      map: makeFoilTexture(),
      transparent: true,
      alphaTest: 0.08,
      color: 0xf2d79b,
      metalness: 0.6,
      roughness: 0.32,
      envMapIntensity: 1.1,
      emissive: new THREE.Color(0x2a1b06),
      emissiveIntensity: 1,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  foil.rotation.x = -Math.PI / 2;
  foil.position.set(boardX, boardY + CLOSED.coverT / 2 + 0.00035, 0);
  foil.name = 'foil';
  group.add(foil);

  /* ---------------- page block: stacked gilt-edged leaves ---------------- */
  const N = 90;
  const leafT = CLOSED.pageT / N;
  const leafGeos = [];
  const colors = [];
  const cA = new THREE.Color('#dcc59a');
  const cB = new THREE.Color('#c8a874');
  const cC = new THREE.Color('#eed9b4');
  for (let i = 0; i < N; i++) {
    const g = new THREE.BoxGeometry(CLOSED.pageW, leafT * 0.94, CLOSED.pageH);
    /* irregular page block: each leaf sits a touch differently */
    g.translate(
      (rand() - 0.5) * 0.0008,
      -CLOSED.pageT / 2 + (i + 0.5) * leafT,
      (rand() - 0.5) * 0.0008,
    );
    leafGeos.push(g);
    const base = rand() > 0.86 ? cB : (rand() > 0.5 ? cA : cC);
    const tint = 0.92 + rand() * 0.13;
    for (let v = 0; v < g.attributes.position.count; v++) {
      colors.push(base.r * tint, base.g * tint, base.b * tint);
    }
  }
  const leaves = mergeGeometries(leafGeos, false);
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  leaves.computeVertexNormals();
  const leafMat = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.34, roughness: 0.42, envMapIntensity: 1.1,
  });
  const pages = new THREE.Mesh(leaves, leafMat);
  pages.name = 'page-block';
  pages.castShadow = true;
  pages.receiveShadow = true;
  group.add(pages);

  /* ---------------- rounded spine ---------------- */
  const spineGeo = new THREE.CylinderGeometry(
    CLOSED.spineR, CLOSED.spineR, boardH, 44, 1, true, Math.PI, Math.PI,
  );
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, leatherSpine);
  spine.position.x = -CLOSED.pageW / 2;
  spine.name = 'spine';
  spine.castShadow = true;
  spine.receiveShadow = true;
  group.add(spine);

  /* spine caps (turn-ins) */
  const capGeo = new THREE.CircleGeometry(CLOSED.spineR, 32, Math.PI / 2, Math.PI);
  for (const zSign of [1, -1]) {
    const cap = new THREE.Mesh(capGeo, leatherEdge);
    cap.position.set(-CLOSED.pageW / 2, 0, zSign * boardH / 2);
    if (zSign < 0) cap.rotation.y = Math.PI;
    group.add(cap);
  }

  /* raised bands */
  const bandGeo = new THREE.TorusGeometry(CLOSED.spineR + 0.0006, 0.0032, 8, 36, Math.PI);
  bandGeo.rotateZ(Math.PI / 2);
  for (const z of [-0.118, -0.059, 0, 0.059, 0.118]) {
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(-CLOSED.pageW / 2, 0, z);
    band.castShadow = true;
    band.receiveShadow = true;
    group.add(band);
  }

  /* two gilt hairlines flanking each band */
  const hairGeo = new THREE.TorusGeometry(CLOSED.spineR + 0.0012, 0.0009, 4, 36, Math.PI);
  hairGeo.rotateZ(Math.PI / 2);
  for (const z of [-0.118, -0.059, 0, 0.059, 0.118]) {
    for (const dz of [-0.0082, 0.0082]) {
      const hair = new THREE.Mesh(hairGeo, gold);
      hair.position.set(-CLOSED.pageW / 2, 0, z + dz);
      group.add(hair);
    }
  }

  /* headbands at head and tail */
  for (const zSign of [1, -1]) {
    const hb = new THREE.Mesh(
      new THREE.TorusGeometry(CLOSED.spineR - 0.004, 0.0022, 6, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x8a2f26, roughness: 0.7 }),
    );
    hb.rotation.z = Math.PI / 2;
    hb.position.set(-CLOSED.pageW / 2, 0, zSign * (boardH / 2 - 0.0035));
    group.add(hb);
  }

  /* ---------------- silk bookmark, hanging out of the fore-edge ---------------- */
  const ribbon = makeRibbon(silk);
  group.add(ribbon);

  /* ---------------- contact detail ---------------- */
  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  return {
    group,
    dims: CLOSED,
    parts: { foil, pages, spine },
    dispose() {
      group.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); });
      });
    },
  };
}

/* a flat silk ribbon following a short catenary out of the fore-edge */
function makeRibbon(material) {
  const pts = [
    new THREE.Vector3(0.122, 0.024, 0.072),
    new THREE.Vector3(0.134, 0.019, 0.074),
    new THREE.Vector3(0.144, 0.004, 0.077),
    new THREE.Vector3(0.154, -0.016, 0.081),
    new THREE.Vector3(0.171, -0.0295, 0.086),
    new THREE.Vector3(0.196, -0.0312, 0.091),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const N = 40;
  const width = 0.0145;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPoint(t);
    const w = width * (1 - 0.22 * Math.sin(t * Math.PI * 0.5));
    const ripple = 0.0009 * Math.sin(t * 9.0);
    pos.push(p.x, p.y + ripple, p.z - w / 2);
    pos.push(p.x, p.y + ripple, p.z + w / 2);
    uv.push(t, 0, t, 1);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'ribbon';
  mesh.castShadow = true;
  return mesh;
}
