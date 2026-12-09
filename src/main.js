import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createClosedBook } from './book-closed.js';
import { createOpenBook } from './book-open.js';
import { createLeafAnimator } from './flip.js';
import { pageTexture, prefetchSpread, holdTextures, releaseTextures, clearHolds, PAGES, SPREADS } from './pages.js';
import { createPhysics, createColliderDebug, FLOOR_Y } from './physics.js';
import { makeWoodTexture, makeShadowTexture, makeGlowTexture } from './textures.js';
import * as Sfx from './audio.js';

/* ------------------------------------------------------------------ */
/*  renderer / scene                                                   */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: 'high-performance', alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090807);
scene.fog = new THREE.FogExp2(0x090807, 0.10);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.02, 40);
camera.position.set(0.34, 0.36, 0.50);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.enablePan = false;
controls.minDistance = 0.42;
controls.maxDistance = 2.4;
controls.minPolarAngle = 0.04;
controls.maxPolarAngle = Math.PI - 0.04;
controls.rotateSpeed = 0.82;
controls.zoomSpeed = 0.9;
controls.autoRotateSpeed = 0.42;
controls.target.set(0, 0.055, 0);
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE,
};
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

/* environment reflections */
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.18;

/* ------------------------------------------------------------------ */
/*  backdrop, lights, table                                            */
/* ------------------------------------------------------------------ */
function gradientTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#100c09');
  grad.addColorStop(0.42, '#0a0807');
  grad.addColorStop(0.62, '#0d0906');
  grad.addColorStop(0.78, '#080605');
  grad.addColorStop(1.0, '#050403');
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const backdrop = new THREE.Mesh(
  new THREE.SphereGeometry(9, 32, 24),
  new THREE.MeshBasicMaterial({ map: gradientTexture(), side: THREE.BackSide, depthWrite: false, fog: false }),
);
scene.add(backdrop);

const hemi = new THREE.HemisphereLight(0x5f7ba6, 0x120c08, 0.3);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffd8a8, 2.35);
key.position.set(1.15, 2.05, 0.95);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -1.15;
key.shadow.camera.right = 1.15;
key.shadow.camera.top = 1.15;
key.shadow.camera.bottom = -1.15;
key.shadow.camera.near = 0.2;
key.shadow.camera.far = 6;
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.012;
key.shadow.radius = 3;
scene.add(key);
scene.add(key.target);

const rim = new THREE.DirectionalLight(0x9aadd0, 0.55);
rim.position.set(-1.5, 1.15, -1.25);
scene.add(rim);

const fill = new THREE.DirectionalLight(0xffb98c, 0.32);
fill.position.set(-0.6, 0.55, 1.6);
scene.add(fill);

/* bounce off the table: keeps the underside readable from below */
const bounce = new THREE.DirectionalLight(0xff9d63, 0.42);
bounce.position.set(0.25, -1.5, 0.9);
scene.add(bounce);

/* table */
const woodTex = makeWoodTexture({
  base: '#241610', dark: '#100906', light: '#43291c', seed: 17, size: 1024, horizontal: false,
});
woodTex.repeat.set(2.4, 2.4);
woodTex.rotation = 0.0;
const woodEdge = new THREE.MeshStandardMaterial({ color: 0x1b1110, roughness: 0.72, metalness: 0.05 });
const woodTop = new THREE.MeshPhysicalMaterial({
  map: woodTex, roughness: 0.68, metalness: 0.0, clearcoat: 0.1, clearcoatRoughness: 0.7,
  envMapIntensity: 0.12,
});

function roundedRectShape(w, h, r) {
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

const tableW = 1.72;
const tableD = 1.06;
const tableGeo = new THREE.ExtrudeGeometry(roundedRectShape(tableW, tableD, 0.055), {
  depth: 0.07, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006,
  bevelSegments: 2, curveSegments: 8,
});
tableGeo.rotateX(-Math.PI / 2);
tableGeo.translate(0, -0.07, 0);
const table = new THREE.Mesh(tableGeo, [woodTop, woodEdge]);
table.receiveShadow = true;
table.castShadow = true;
scene.add(table);

/* table edge moulding */
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.019, 0.71, 16),
      woodTop,
    );
    leg.position.set(sx * (tableW / 2 - 0.1), -0.07 - 0.355, sz * (tableD / 2 - 0.09));
    leg.castShadow = true;
    leg.receiveShadow = true;
    scene.add(leg);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 16), woodEdge);
    collar.position.set(leg.position.x, -0.08, leg.position.z);
    scene.add(collar);
  }
}

/* floor */
const floorTex = makeWoodTexture({
  base: '#191110', dark: '#0b0807', light: '#2a1b15', seed: 91, size: 512, horizontal: true,
});
floorTex.repeat.set(6, 6);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.86, metalness: 0.04 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR_Y;
floor.receiveShadow = true;
scene.add(floor);

/* soft ambient occlusion patch under the table */
const shadowTex = makeShadowTexture(256);
const tableShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.6, 1.9),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.88, depthWrite: false, color: 0x000000 }),
);
tableShadow.rotation.x = -Math.PI / 2;
tableShadow.position.y = FLOOR_Y + 0.002;
scene.add(tableShadow);

/* dust */
const dustTex = makeGlowTexture(64);
const dustCount = 240;
const dustPos = new Float32Array(dustCount * 3);
const dustSeed = [];
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 3.1;
  dustPos[i * 3 + 1] = Math.random() * 1.7 + 0.02;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
  dustSeed.push(Math.random() * 100);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  size: 0.009, map: dustTex, transparent: true, opacity: 0.5, depthWrite: false,
  blending: THREE.AdditiveBlending, color: 0xffd9a8, sizeAttenuation: true,
}));
scene.add(dust);

/* warm pool of light on the tabletop */
const pool = new THREE.Mesh(
  new THREE.PlaneGeometry(2.2, 1.5),
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(128), color: 0xffb877, transparent: true, opacity: 0.13,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }),
);
pool.rotation.x = -Math.PI / 2;
pool.position.set(0.02, 0.0016, 0.02);
scene.add(pool);

/* soft contact shadow that follows the book, so it still reads grounded mid-air */
const contact = new THREE.Mesh(
  new THREE.PlaneGeometry(0.66, 0.54),
  new THREE.MeshBasicMaterial({
    map: shadowTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false,
  }),
);
contact.rotation.x = -Math.PI / 2;
contact.position.y = 0.0013;
scene.add(contact);

/* ------------------------------------------------------------------ */
/*  books                                                              */
/* ------------------------------------------------------------------ */
const phys = createPhysics();
const assets = {
  closed: createClosedBook(),
  open: createOpenBook(),
};
const REST_Y = { closed: 0.0315, open: 0.0368 };

/* ------------------------------------------------------------------ */
/*  pages: which spread is lying open, and the leaves in flight         */
/* ------------------------------------------------------------------ */
const pages = {
  spread: 0,          /* spread resting on the block */
  cursor: 0,          /* spread the next leaf will leave from */
  queue: [],
  pending: null,      /* direction change waiting for the air to clear */
  timer: 0,
  total: PAGES,
  spreads: SPREADS,
};
const TURN_LIFE = 0.42;   /* seconds for one leaf to travel */
const TURN_GAP = 0.075;   /* seconds between two leaves in a riffle */

let flipper = null;

function makeFlipper() {
  flipper = createLeafAnimator({
    parent: assets.open.group,
    material: assets.open.parts.sheetMaterial,
    onLand: (dir, startTex, endTex) => {
      releaseTextures([startTex, endTex]);
      pages.spread = Math.max(0, Math.min(pages.spreads - 1, pages.spread + dir));
      applySpread();
      Sfx.pageFlip();
    },
  });
  return flipper;
}

function applySpread() {
  pages.spread = assets.open.setSpread(pages.spread);
  updateSpec();
}

/* the two page faces of the leaf that is about to leave the stack */
function leafTextures(dir) {
  const k = pages.cursor;
  if (dir > 0) {
    /* page 2k+2 is on top of the right stack; its back becomes page 2k+3 */
    return { start: pageTexture(2 * k + 2, false), end: pageTexture(2 * k + 3, true) };
  }
  /* going back: the leaf on the left stack carries 2k+1 / 2k */
  return { start: pageTexture(2 * k + 1, true), end: pageTexture(2 * k, false) };
}

function launchTurn(dir) {
  if (!flipper || state.kind !== 'open') return false;
  if (dir > 0 ? pages.cursor >= pages.spreads - 1 : pages.cursor <= 0) return false;
  const tex = leafTextures(dir);
  holdTextures([tex.start, tex.end]);
  if (!flipper.launch({ dir, startTex: tex.start, endTex: tex.end, life: TURN_LIFE })) {
    releaseTextures([tex.start, tex.end]);
    return false;
  }
  pages.cursor += dir;
  prefetchSpread(pages.cursor);
  return true;
}

/** put `count` leaves of one direction on the queue; returns how many fit */
function queueTurns(dir, count) {
  const room = dir > 0 ? pages.spreads - 1 - pages.cursor : pages.cursor;
  const n = Math.min(count, Math.max(0, room));
  if (n <= 0) {
    pages.timer = 0.25;
    toast(dir > 0 ? '已经翻到最后一页' : '已经翻回第一页');
    Sfx.click();
    return 0;
  }
  for (let i = 0; i < n; i++) pages.queue.push(dir);
  pages.timer = 0;
  return n;
}

/** queue `count` leaves in one direction; returns how many fit */
function turnPages(dir, count = 1) {
  Sfx.initAudio();
  if (state.kind !== 'open') {
    toast('先按 F 把书翻开');
    Sfx.click();
    return 0;
  }

  /* leaves already in the air: they must land before the book can go the
     other way, otherwise the page cursor and the resting spread disagree */
  const flyingDir = pages.queue.length
    ? pages.queue[0]
    : Math.sign(pages.cursor - pages.spread);
  if (flyingDir && flyingDir !== dir) {
    pages.queue.length = 0;
    pages.pending = { dir, count };
    return 0;
  }
  if (pages.pending) {
    if (pages.pending.dir === dir) pages.pending.count += count;
    else pages.pending = { dir, count };
    return 0;
  }

  const n = queueTurns(dir, count);
  if (n > 0) pages.timer = 0;
  return n;
}

function stepTurns(dt) {
  if (!pages.queue.length) {
    if (pages.pending && !(flipper && flipper.busy)) {
      const { dir, count } = pages.pending;
      pages.pending = null;
      pages.timer = 0;
      queueTurns(dir, count);
    }
    if (!pages.queue.length) return;
  }
  pages.timer -= dt;
  if (pages.timer > 0) return;
  if (launchTurn(pages.queue[0])) {
    pages.queue.shift();
    pages.timer = TURN_GAP;
  } else {
    pages.timer = 0.02;
  }
}

const state = {
  kind: 'open',
  group: null,
  body: null,
  debug: null,
  showColliders: false,
  autoRotate: false,
  follow: true,
  lastInput: performance.now(),
};

/* grab */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const grab = {
  active: false,
  frozen: false,
  body: null,
  relLocal: new THREE.Vector3(),
  plane: new THREE.Plane(),
  target: new THREE.Vector3(),
  history: [],
  lastThud: 0,
  pointerId: -1,
  pageSide: 0,
  downT: 0,
  downX: 0,
  downY: 0,
  freezeP: new CANNON.Vec3(),
  freezeP0: new CANNON.Vec3(),
  freezeQ: new CANNON.Quaternion(),
  pinTarget: new THREE.Vector3(),
  pinDrag: false,
};
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const camDir = new THREE.Vector3();

function bookMeshes() {
  return state.group ? [state.group] : [];
}

function onBookCollide(e) {
  const iv = Math.abs(e.contact.getImpactVelocityAlongNormal());
  const now = performance.now();
  if (window.__grabProbe) window.__collides = (window.__collides || 0) + 1;
  if (iv > 0.5 && now - grab.lastThud > 55) {
    grab.lastThud = now;
    const s = Math.min(1, iv / 4.2);
    Sfx.thud(s);
    if (state.kind === 'open' && s > 0.62) Sfx.pageFlip();
  }
}

function activate(kind, { drop = 0.0, yaw = -0.30, pos = null, silent = false } = {}) {
  /* a fresh body invalidates any hold / freeze */
  grab.active = false;
  grab.frozen = false;
  grab.pinDrag = false;
  grab.body = null;
  controls.enabled = true;
  document.body.classList.remove('grabbing');

  if (state.group) {
    scene.remove(state.group);
    phys.world.removeBody(state.body);
    if (state.debug) scene.remove(state.debug);
  }
  state.kind = kind;
  const asset = assets[kind];
  const group = asset.group;
  state.group = group;
  scene.add(group);

  const built = phys.createBody(kind);
  state.body = built.body;
  const body = built.body;
  phys.world.addBody(body);

  const rest = REST_Y[kind];
  body.position.set(
    pos ? pos.x : 0,
    Math.max(rest + drop, rest) + (pos ? pos.y : 0),
    pos ? pos.z : 0,
  );
  body.quaternion.setFromEuler(0, yaw, 0);
  body.velocity.set(
    (Math.random() - 0.5) * 0.25,
    0,
    (Math.random() - 0.5) * 0.25,
  );
  body.angularVelocity.set(0, 0, 0);
  body.wakeUp();

  group.position.copy(body.position);
  group.quaternion.copy(body.quaternion);

  state.debug = createColliderDebug(built);
  state.debug.visible = state.showColliders;
  scene.add(state.debug);

  body.addEventListener('collide', onBookCollide);

  /* leaves only exist on the open book */
  if (flipper) { flipper.dispose(); flipper = null; }
  clearHolds();
  pages.queue.length = 0;
  pages.pending = null;
  if (kind === 'open') {
    makeFlipper();
    pages.cursor = pages.spread;     /* keep the reader's place */
    applySpread();
  }

  /* expose for the harness */
  window.__book = { body, group, kind };

  updateSpec();
  if (!silent) Sfx.pageFlip();
}

function toggleKind() {
  const next = state.kind === 'open' ? 'closed' : 'open';
  const b = state.body;
  const e = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
    'YXZ',
  );
  const yaw = e.y;
  const pos = { x: b.position.x * 0.9, y: 0.10, z: b.position.z * 0.9 };
  activate(next, { drop: 0.0, yaw, pos, silent: true });
  Sfx.pageFlip();
  Sfx.whoosh(0.35);
  toast(next === 'open' ? '翻开 · 复合碰撞体 4 件' : '合上 · 复合碰撞体 4 件');
}

/* ------------------------------------------------------------------ */
/*  grabbing                                                           */
/* ------------------------------------------------------------------ */
function pointerToNdc(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  return ndc;
}

function pickBook(clientX, clientY) {
  pointerToNdc(clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(state.group, true);
  return hits.length ? hits[0] : null;
}

function beginGrab(clientX, clientY) {
  const hit = pickBook(clientX, clientY);
  if (!hit) return false;
  if (grab.active && !grab.frozen) return false;

  const body = state.body;
  const wasFrozen = grab.frozen && grab.body === body;

  grab.active = true;
  grab.body = body;
  grab.pointerId = -1;
  grab.history.length = 0;
  grab.downT = performance.now();
  grab.downX = clientX;
  grab.downY = clientY;

  /* world -> body local */
  const invQ = body.quaternion.inverse();
  const rel = invQ.vmult(new CANNON.Vec3(hit.point.x, hit.point.y, hit.point.z).vsub(body.position));
  grab.relLocal.set(rel.x, rel.y, rel.z);

  /* which page face did we land on? judge by the hit point, not the mesh
     name — the leaf stack and the bump map sheets sit above the page mesh */
  grab.pageSide = 0;
  if (state.kind === 'open' && Math.abs(rel.x) > 0.02 && rel.y > -0.03) {
    grab.pageSide = rel.x > 0 ? 1 : -1;
  }

  camera.getWorldDirection(camDir);
  grab.plane.setFromNormalAndCoplanarPoint(camDir, hit.point);
  grab.target.copy(hit.point);

  if (wasFrozen) {
    /* stays pinned, but this drag slides the pin around */
    grab.frozen = true;
    grab.pinDrag = true;
    grab.freezeP0.copy(body.position);
    grab.pinTarget.copy(hit.point);
  } else {
    grab.frozen = false;
    grab.pinDrag = false;
    body.angularDamping = 0.88;
    body.wakeUp();
  }

  controls.enabled = false;
  controls.autoRotate = false;
  Sfx.initAudio();
  document.body.classList.add('grabbing');
  if (wasFrozen) toast('拖动挪位置 · 松手继续定格');
  else { Sfx.click(); toast('抓住 · 拖动移动 · 松手抛出'); }
  return true;
}

function moveGrab(clientX, clientY) {
  if (!grab.active) return;
  pointerToNdc(clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(grab.plane, hit)) {
    if (hit.distanceTo(camera.position) < 0.26) {
      hit.sub(camera.position).setLength(0.26).add(camera.position);
    }
    grab.target.copy(hit);
    grab.history.push({ p: hit.clone(), t: performance.now() });
    if (grab.history.length > 8) grab.history.shift();
  }
}

function pointerVelocity() {
  const h = grab.history;
  if (h.length < 2) return new THREE.Vector3();
  const now = h[h.length - 1];
  let old = h[0];
  for (let i = h.length - 1; i >= 0; i--) {
    if (now.t - h[i].t > 130) { old = h[i]; break; }
  }
  const dt = Math.max(0.016, (now.t - old.t) / 1000);
  return now.p.clone().sub(old.p).divideScalar(dt);
}

/* let go of the book without throwing it (a tap on a page) */
function cancelGrab() {
  if (!grab.active) return;
  const body = grab.body;
  grab.active = false;
  grab.frozen = false;
  grab.pinDrag = false;
  grab.pageSide = 0;
  if (body) {
    body.angularDamping = 0.06;
    body.wakeUp();
  }
  controls.enabled = true;
  document.body.classList.remove('grabbing');
}

function endGrab() {
  if (!grab.active) return;
  const body = grab.body;
  grab.active = false;
  grab.frozen = false;

  const v = pointerVelocity();
  body.angularDamping = 0.06;
  const relWorld = new CANNON.Vec3();
  body.quaternion.vmult(new CANNON.Vec3(grab.relLocal.x, grab.relLocal.y, grab.relLocal.z), relWorld);

  const speed = v.length();
  if (speed > 0.18) {
    const kick = new CANNON.Vec3(v.x, v.y, v.z);
    kick.scale(body.mass * 0.78, kick);
    body.applyImpulse(kick, relWorld);
    body.angularVelocity.scale(0.55, body.angularVelocity);
    Sfx.whoosh(Math.min(1, speed / 3.2));
    toast(speed > 2.2 ? '甩出去了' : '抛出');
    /* a real fling leaves the table; without this cannon's friction eats it */
    if (speed > 0.7) {
      body.velocity.y = Math.max(body.velocity.y, 0) + Math.min(1.6, 0.25 + speed * 0.3);
      body.position.y += 0.01;
    }
  } else {
    toast('已松开');
  }

  if (body.velocity.length() > 9) body.velocity.scale(9 / body.velocity.length(), body.velocity);
  body.wakeUp();
  controls.enabled = true;
  document.body.classList.remove('grabbing');
  updateSpec();
  window.setTimeout(() => {
    if (!grab.active && performance.now() - state.lastInput > 9000) controls.autoRotate = state.autoRotate;
  }, 1000);
}

/* single click anywhere on the canvas = freeze the book where it is */
function freezeBook() {
  const body = grab.body || state.body;
  if (!body) return;

  if (!grab.active) {
    grab.active = true;
    grab.body = body;
    grab.relLocal.set(0, 0, 0);
    grab.pointerId = -1;
    grab.history.length = 0;
    camera.getWorldDirection(camDir);
    grab.plane.setFromNormalAndCoplanarPoint(camDir, body.position);
  }
  grab.frozen = true;
  grab.pinDrag = false;
  grab.freezeP0.copy(body.position);
  grab.freezeP.copy(body.position);
  grab.freezeQ.copy(body.quaternion);
  grab.target.set(body.position.x, body.position.y, body.position.z);
  grab.pinTarget.copy(grab.target);
  body.velocity.setZero();
  body.angularVelocity.setZero();
  body.angularDamping = 0.4;
  controls.enabled = true;          /* frozen book, free camera */
  document.body.classList.remove('grabbing');
  Sfx.initAudio();
  Sfx.click();
  toast('定格 · 拖动挪位置 · Q 扔出去 · 再点一下解除');
  updateSpec();
}

function unfreezeBook() {
  if (!grab.frozen) return;
  const body = grab.body || state.body;
  grab.frozen = false;
  grab.pinDrag = false;
  grab.active = false;
  grab.body = null;
  if (body) {
    body.angularDamping = 0.06;
    body.wakeUp();
  }
  controls.enabled = true;
  document.body.classList.remove('grabbing');
  Sfx.click();
  toast('解除定格');
  updateSpec();
}

/* P / Shift+P — riffle through a stack of leaves, both ways */
function rifflePages(dir = 1) {
  Sfx.initAudio();
  if (state.kind !== 'open') {
    const b = state.body;
    const e = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
      'YXZ',
    );
    activate('open', { drop: 0.0, yaw: e.y, pos: { x: b.position.x * 0.9, y: 0.10, z: b.position.z * 0.9 }, silent: true });
  }
  if (!flipper) makeFlipper();
  const n = turnPages(dir, 24);
  if (n > 0) {
    Sfx.pageFlip();
    toast(dir > 0 ? `快速翻页 · ${n} 页` : `往回翻 · ${n} 页`);
  }
  state.lastInput = performance.now();
}

/* Q — hurl the book away from the camera, with spin */
function throwBook() {
  const body = state.body;
  if (!body) return;

  camera.getWorldDirection(camDir);
  const dir = new CANNON.Vec3(camDir.x, camDir.y + 0.42, camDir.z);
  dir.normalize();

  const speed = 5.6;
  const lift = 2.0;

  grab.active = false;
  grab.frozen = false;
  grab.pinDrag = false;
  grab.body = null;
  body.angularDamping = 0.06;
  body.wakeUp();
  /* lift off the surface first: cannon's friction clamps at μ·g·m per substep,
     so a throw that stays in contact is eaten instantly */
  body.position.y += 0.02;
  body.velocity.set(dir.x * speed, dir.y * speed + lift, dir.z * speed);
  body.angularVelocity.set(
    (Math.random() - 0.5) * 7,
    (Math.random() - 0.5) * 5,
    (Math.random() - 0.5) * 7,
  );

  controls.enabled = true;
  document.body.classList.remove('grabbing');
  Sfx.whoosh(1);
  Sfx.click();
  toast('扔出去了');
  updateSpec();
  state.lastInput = performance.now();
}

/* physics spring while held */
function updateGrabForces(dt) {
  if (!grab.active) return;
  const body = grab.body;

  /* frozen: pin the body in mid-air, kill any drift.
     while the pointer holds it, the pin rides along with the drag target */
  if (grab.frozen) {
    if (grab.pinDrag) {
      grab.freezeP.set(
        grab.freezeP0.x + (grab.target.x - grab.pinTarget.x),
        grab.freezeP0.y + (grab.target.y - grab.pinTarget.y),
        grab.freezeP0.z + (grab.target.z - grab.pinTarget.z),
      );
    }
    body.position.copy(grab.freezeP);
    body.quaternion.copy(grab.freezeQ);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    return;
  }
  const relLocal = new CANNON.Vec3(grab.relLocal.x, grab.relLocal.y, grab.relLocal.z);
  const relWorld = new CANNON.Vec3();
  body.quaternion.vmult(relLocal, relWorld);
  const wp = body.position.vadd(relWorld);

  const diff = new CANNON.Vec3(
    grab.target.x - wp.x, grab.target.y - wp.y, grab.target.z - wp.z,
  );
  const len = diff.length();
  if (len > 0.5) diff.scale(0.5 / len, diff);

  const av = body.angularVelocity;
  const vp = new CANNON.Vec3(
    body.velocity.x + (av.y * relWorld.z - av.z * relWorld.y),
    body.velocity.y + (av.z * relWorld.x - av.x * relWorld.z),
    body.velocity.z + (av.x * relWorld.y - av.y * relWorld.x),
  );

  const m = body.mass;
  const K = 95 * m;
  const D = 12 * m;
  const f = new CANNON.Vec3(
    diff.x * K - vp.x * D,
    diff.y * K - vp.y * D + m * 9.82 * 0.92,
    diff.z * K - vp.z * D,
  );
  const maxF = m * 220;
  const fl = f.length();
  if (fl > maxF) f.scale(maxF / fl, f);

  body.applyForce(f, relWorld);
  if (window.__grabProbe) {
    window.__grabFx = {
      calls: (window.__grabFx?.calls ?? 0) + 1,
      force: +fl.toFixed(1),
      diff: +len.toFixed(3),
      y: +body.position.y.toFixed(3),
      wy: +wp.y.toFixed(3),
      ty: +grab.target.y.toFixed(3),
      mass: body.mass,
    };
  }
  const damp = Math.pow(0.15, dt);
  body.angularVelocity.scale(damp, body.angularVelocity);
}

/* Cannon clears body forces after every fixed substep, so the hold spring must
   be re-applied per substep — once per rendered frame it is ~5× too weak and
   the book never leaves the table. */
phys.world.addEventListener('preStep', () => {
  if (grab.active) updateGrabForces(1 / 120);
});

/* ------------------------------------------------------------------ */
/*  input                                                              */
/* ------------------------------------------------------------------ */
let canvasClick = null;   /* press that started on the canvas */

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  if (e.button !== 0) { state.lastInput = performance.now(); return; }
  if (e.pointerType === 'touch' && e.isPrimary === false) return;
  canvasClick = { x: e.clientX, y: e.clientY, t: performance.now() };
  const grabbed = beginGrab(e.clientX, e.clientY);
  if (grabbed) {
    grab.pointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    e.stopPropagation();
    e.preventDefault();
  }
  state.lastInput = performance.now();
}, true);

window.addEventListener('pointermove', (e) => {
  state.lastInput = performance.now();
  if (grab.active && (!grab.frozen || grab.pinDrag)) {
    if (grab.pointerId !== -1 && e.pointerId !== grab.pointerId) return;
    moveGrab(e.clientX, e.clientY);
    e.stopPropagation();
  } else if (e.target === canvas) {
    const hover = grab.frozen || pickBook(e.clientX, e.clientY);
    canvas.style.cursor = hover ? 'grab' : 'default';
  }
}, true);

window.addEventListener('pointerup', (e) => {
  const press = canvasClick;
  canvasClick = null;
  if (!press) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  const isClick = moved < 8 && performance.now() - press.t < 450;
  state.lastInput = performance.now();

  /* a tap on a page turns it: right page forward, left page back */
  if (isClick && !grab.frozen && grab.pageSide) {
    const dir = grab.pageSide;
    cancelGrab();
    turnPages(dir, 1);
    e.stopPropagation();
    return;
  }

  /* frozen: a click releases it, a drag just re-places the pin */
  if (grab.frozen) {
    if (isClick) unfreezeBook();
    else { grab.pinDrag = false; grab.pointerId = -1; grab.history.length = 0; }
    return;
  }
  /* nothing held: any click on the canvas freezes the book */
  if (!grab.active) {
    if (isClick) freezeBook();
    return;
  }
  if (isClick) freezeBook();
  else endGrab();
  e.stopPropagation();
}, true);

window.addEventListener('pointercancel', () => {
  canvasClick = null;
  if (grab.active && !grab.frozen) endGrab();
}, true);
window.addEventListener('blur', () => {
  canvasClick = null;
  if (grab.active && !grab.frozen) endGrab();
});

canvas.addEventListener('dblclick', () => resetBook());
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'f') { toggleKind(); e.preventDefault(); }
  if (k === 'c') { toggleColliders(); e.preventDefault(); }
  if (k === 'r') { resetBook(); e.preventDefault(); }
  if (k === 'q') { throwBook(); e.preventDefault(); }
  if (k === 'p') { rifflePages(e.shiftKey ? -1 : 1); e.preventDefault(); }
  if (k === 'arrowright') { turnPages(1, 1); e.preventDefault(); }
  if (k === 'arrowleft') { turnPages(-1, 1); e.preventDefault(); }
  if (k === 'escape') {
    if (grab.frozen) unfreezeBook();
    else if (grab.active) endGrab();
  }
  if (k === ' ') { toggleAuto(); e.preventDefault(); }
});

/* ------------------------------------------------------------------ */
/*  UI                                                                 */
/* ------------------------------------------------------------------ */
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(msg, ms = 1600) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), ms);
}

const specEls = {
  size: document.querySelector('[data-spec="size"]'),
  mass: document.querySelector('[data-spec="mass"]'),
  bodies: document.querySelector('[data-spec="bodies"]'),
  state: document.querySelector('[data-spec="state"]'),
  page: document.querySelector('[data-spec="page"]'),
  fps: document.querySelector('[data-spec="fps"]'),
};

function updateSpec() {
  const open = state.kind === 'open';
  if (specEls.size) {
    specEls.size.textContent = open ? '442 × 332 × 72 mm' : '262 × 346 × 62 mm';
  }
  if (specEls.mass) specEls.mass.textContent = open ? '2.90 kg' : '2.35 kg';
  if (specEls.bodies) specEls.bodies.textContent = '复合 · 4 件';
  if (specEls.page) {
    specEls.page.textContent = open
      ? `${pages.spread * 2 + 1}–${pages.spread * 2 + 2} / ${pages.total}`
      : '—';
  }
  if (specEls.state) {
    specEls.state.textContent = grab.active
      ? (grab.frozen ? '定格 · 悬停' : '握持 · 拖动')
      : (open ? '张开 · 静置' : '合上 · 静置');
  }
}

function toggleColliders() {
  state.showColliders = !state.showColliders;
  if (state.debug) state.debug.visible = state.showColliders;
  document.getElementById('btn-collider')?.classList.toggle('is-on', state.showColliders);
  toast(state.showColliders ? '显示物理碰撞体' : '隐藏物理碰撞体');
  Sfx.click();
}

function toggleAuto() {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  document.getElementById('btn-orbit')?.classList.toggle('is-on', state.autoRotate);
  toast(state.autoRotate ? '自动环视 · 开' : '自动环视 · 关');
  Sfx.click();
}

function resetBook() {
  activate(state.kind, { drop: 0.30, yaw: -0.30, pos: { x: 0, y: 0, z: 0 }, silent: true });
  Sfx.whoosh(0.5);
  toast('重新摆放');
}

document.getElementById('btn-flip')?.addEventListener('click', toggleKind);
document.getElementById('btn-collider')?.addEventListener('click', toggleColliders);
document.getElementById('btn-reset')?.addEventListener('click', resetBook);
document.getElementById('btn-throw')?.addEventListener('click', throwBook);
document.getElementById('btn-riffle')?.addEventListener('click', () => rifflePages(1));
document.getElementById('btn-prev')?.addEventListener('click', () => turnPages(-1, 1));
document.getElementById('btn-next')?.addEventListener('click', () => turnPages(1, 1));
document.getElementById('btn-orbit')?.addEventListener('click', toggleAuto);

/* ------------------------------------------------------------------ */
/*  loop                                                               */
/* ------------------------------------------------------------------ */
const clock = { last: performance.now() };
let frameCount = 0;
let fpsTimer = 0;
let followY = 0.055;
const followTarget = new THREE.Vector3(0, 0.055, 0);

/* intro camera ease */
let introT = 0;
const introFrom = new THREE.Vector3(0.92, 1.02, 1.38);
const introTo = new THREE.Vector3(0.46, 0.44, 0.64);

function syncBook() {
  const b = state.body;
  state.group.position.set(b.position.x, b.position.y, b.position.z);
  state.group.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
  if (state.debug) {
    state.debug.position.copy(state.group.position);
    state.debug.quaternion.copy(state.group.quaternion);
  }
  /* grounding shadow: spread and fade with height */
  const h = Math.max(0, b.position.y - (state.kind === 'open' ? 0.0368 : 0.0315));
  contact.position.set(b.position.x, 0.0013, b.position.z);
  contact.scale.setScalar(1 + h * 1.4);
  contact.material.opacity = 0.8 * Math.max(0, 1 - h * 1.5);
}

function tick() {
  const nowMs = performance.now();
  const dt = Math.min((nowMs - clock.last) / 1000, 0.05);
  clock.last = nowMs;
  const now = nowMs;

  phys.step(dt);
  syncBook();
  stepTurns(dt);
  if (flipper) flipper.update(dt);

  /* intro: ease the camera in, then hand it to the orbit controls */
  if (introT < 1) {
    introT = Math.min(1, introT + dt / 1.5);
    const e = 1 - Math.pow(1 - introT, 3);
    camera.position.lerpVectors(introFrom, introTo, e);
  }

  /* keep the camera framing the book (also while it hangs frozen) */
  if (!grab.active || grab.frozen) {
    const b = state.body.position;
    followTarget.set(b.x, Math.max(b.y, FLOOR_Y + 0.1) + 0.015, b.z);
    const k = 1 - Math.exp(-2.6 * dt);
    controls.target.lerp(followTarget, k);
  }

  if (!grab.active && !state.autoRotate && now - state.lastInput > 9000) {
    controls.autoRotate = true;
  }
  if (now - state.lastInput < 250 && !state.autoRotate) controls.autoRotate = false;
  controls.update();

  /* dust drift */
  const pos = dust.geometry.attributes.position;
  for (let i = 0; i < dustCount; i++) {
    let y = pos.getY(i) + dt * (0.012 + (i % 7) * 0.004);
    if (y > 1.75) y = 0.02;
    pos.setY(i, y);
    pos.setX(i, pos.getX(i) + Math.sin(now * 0.00013 + dustSeed[i]) * dt * 0.008);
  }
  pos.needsUpdate = true;

  renderer.render(scene, camera);

  frameCount++;
  fpsTimer += dt;
  if (fpsTimer > 0.5) {
    if (specEls.fps) specEls.fps.textContent = `${Math.round(frameCount / fpsTimer)} FPS`;
    frameCount = 0;
    fpsTimer = 0;
    if (specEls.state) {
      const b = state.body;
      const open = state.kind === 'open';
      const moving = b.velocity.length() > 0.08 || b.angularVelocity.length() > 0.12;
      const airborne = b.position.y > REST_Y[state.kind] + 0.06;
      specEls.state.textContent = grab.active
        ? (grab.frozen ? '定格 · 悬停' : '握持 · 拖动')
        : airborne ? '空中' : moving ? '翻滚' : (open ? '张开 · 静置' : '合上 · 静置');
    }
  }

  requestAnimationFrame(tick);
}

/* impact sounds + safety net */

/* resize */
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}
window.addEventListener('resize', onResize);

/* ------------------------------------------------------------------ */
/*  boot                                                               */
/* ------------------------------------------------------------------ */
activate('open', { drop: 0.16, yaw: -0.32, silent: true });
updateSpec();
camera.position.copy(introFrom);

setTimeout(() => {
  document.getElementById('loader')?.classList.add('is-hidden');
  document.body.classList.add('is-ready');
}, 900);

requestAnimationFrame(tick);

/* test hooks for the screenshot harness */
window.__book3d = {
  state,
  phys,
  grab,
  camera,
  controls,
  grabAt(x, y) { return beginGrab(x, y); },
  moveTo(x, y) { moveGrab(x, y); },
  release() { endGrab(); },
  toggleColliders,
  resetBook,
  throwBook,
  riffle(dir = 1, n = 24) { return turnPages(dir, n); },
  turn(dir = 1, n = 1) { return turnPages(dir, n); },
  /* jump to a spread without animating (harness only) */
  setSpread(k) {
    if (state.kind !== 'open') return -1;
    pages.queue.length = 0;
    pages.pending = null;
    pages.spread = Math.max(0, Math.min(pages.spreads - 1, k | 0));
    pages.cursor = pages.spread;
    applySpread();
    return pages.spread;
  },
  pageState() {
    return {
      spread: pages.spread,
      cursor: pages.cursor,
      queue: pages.queue.length,
      pending: pages.pending ? pages.pending.dir * pages.pending.count : 0,
      busy: !!(flipper && flipper.busy),
      spreads: pages.spreads,
      pages: pages.total,
      label: specEls.page ? specEls.page.textContent : '',
    };
  },
  flipperState() {
    const g = assets.open.group;
    const leaves = g.children.filter((o) => o.name?.startsWith('flip-leaf-'));
    return {
      leaves: leaves.length,
      visible: leaves.filter((o) => o.visible).length,
      y: leaves.filter((o) => o.visible).map((o) => +o.geometry.boundingSphere?.center.y.toFixed(3) || 0),
    };
  },
  freeze() { freezeBook(); },
  unfreeze() { unfreezeBook(); },
  screenPoint() {
    const p = state.body ? state.body.position : { x: 0, y: 0, z: 0 };
    const v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + (v.x * 0.5 + 0.5) * r.width,
      y: r.top + (-v.y * 0.5 + 0.5) * r.height,
    };
  },
  isFrozen() { return grab.frozen; },
  setKind(k) { activate(k, { drop: 0.12, yaw: -0.3, silent: true }); },
  settle() {
    const b = state.body;
    if (!b) return;
    b.position.set(0.01, state.kind === 'open' ? 0.0366 : 0.0342, -0.01);
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.quaternion.setFromEuler(0, -0.32, 0);
    state.follow = true;
    b.wakeUp();
    syncBook();
    updateSpec();
  },
};
window.__debug = { scene, camera, renderer, controls, grab, phys, Sfx };
window.__READY__ = true;
