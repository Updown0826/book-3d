import * as CANNON from 'cannon-es';
import * as THREE from 'three';

export const TABLE_TOP = 0;
export const FLOOR_Y = -0.78;

/* ------------------------------------------------------------------ */
/*  world                                                              */
/* ------------------------------------------------------------------ */
export function createPhysics() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0),
    allowSleep: true,
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 18;
  world.solver.tolerance = 0.001;
  world.defaultContactMaterial.friction = 0.38;
  world.defaultContactMaterial.restitution = 0.06;

  const bookMat = new CANNON.Material('book');
  const tableMat = new CANNON.Material('table');

  world.addContactMaterial(new CANNON.ContactMaterial(bookMat, tableMat, {
    friction: 0.18, restitution: 0.03,
    contactEquationStiffness: 1e7, contactEquationRelaxation: 3,
    frictionEquationStiffness: 1e7, frictionEquationRelaxation: 3,
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(bookMat, bookMat, {
    friction: 0.4, restitution: 0.12,
  }));

  const table = new CANNON.Body({ mass: 0, material: tableMat, type: CANNON.Body.STATIC });
  table.addShape(new CANNON.Box(new CANNON.Vec3(0.85, 0.035, 0.525)), new CANNON.Vec3(0, -0.035, 0));
  table.name = 'table';
  world.addBody(table);

  const floor = new CANNON.Body({ mass: 0, material: tableMat, type: CANNON.Body.STATIC });
  floor.addShape(new CANNON.Plane());
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floor.position.set(0, FLOOR_Y, 0);
  floor.name = 'floor';
  world.addBody(floor);

  /* invisible cage: keeps a hard throw inside the studio */
  const R = 2.6;
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const wall = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    wall.addShape(new CANNON.Plane());
    wall.quaternion.setFromEuler(0, Math.atan2(nx, nz), 0);
    wall.position.set(-nx * R, 0, -nz * R);
    world.addBody(wall);
  }

  return {
    world, bookMat, tableMat, table, floor,
    createBody: (kind) => makeBookBody(kind, bookMat),
    step(dt) {
      world.step(1 / 120, Math.min(dt, 0.05), 5);
    },
  };
}

/* ------------------------------------------------------------------ */
/*  book bodies                                                        */
/* ------------------------------------------------------------------ */
function makeBookBody(kind, material) {
  const isOpen = kind === 'open';

  /* dimensions copied from the mesh builders */
  const pageW = isOpen ? 0.205 : 0.250;
  const pageH = isOpen ? 0.300 : 0.330;
  const pageT = isOpen ? 0.050 : 0.052;
  const coverT = isOpen ? 0.0085 : 0.005;
  const coverM = isOpen ? 0.016 : 0.008;
  const centerY = isOpen ? 0.028 : 0;

  const body = new CANNON.Body({
    mass: isOpen ? 2.9 : 2.35,
    material,
    allowSleep: true,
    sleepSpeedLimit: 0.09,
    sleepTimeLimit: 0.7,
    linearDamping: 0.015,
    angularDamping: 0.06,
  });
  body.name = kind;
  const shapes = [];

  const add = (shape, offset, quat) => {
    body.addShape(shape, offset, quat);
    shapes.push({ shape, offset, quat });
  };

  if (!isOpen) {
    const boardW = pageW + coverM + 0.004;
    const boardH = pageH + coverM * 2;
    const boardX = (coverM + 0.004) / 2;

    /* page block */
    add(new CANNON.Box(new CANNON.Vec3(pageW / 2, pageT / 2, pageH / 2)),
      new CANNON.Vec3(0, 0, 0));
    /* two boards */
    for (const s of [1, -1]) {
      add(new CANNON.Box(new CANNON.Vec3(boardW / 2, coverT / 2, boardH / 2)),
        new CANNON.Vec3(boardX, s * (pageT / 2 + coverT / 2), 0));
    }
    /* rounded spine, axis along Z */
    const spineR = pageT / 2 + coverT;
    const q = new CANNON.Quaternion();
    q.setFromEuler(Math.PI / 2, 0, 0);
    add(new CANNON.Cylinder(spineR, spineR, boardH, 14),
      new CANNON.Vec3(-pageW / 2, 0, 0), q);
  } else {
    const bw = pageW + coverM * 2;
    const bh = pageH + coverM * 2;
    const y = (v) => v - centerY;

    /* boards slab */
    add(new CANNON.Box(new CANNON.Vec3(bw, coverT / 2, bh / 2)),
      new CANNON.Vec3(0, y(-0.0042), 0));
    /* two fanned page wedges */
    for (const s of [1, -1]) {
      add(new CANNON.Box(new CANNON.Vec3(pageW / 2 + 0.004, pageT / 2, pageH / 2)),
        new CANNON.Vec3(s * (pageW / 2 + 0.002), y(pageT / 2 + 0.004), 0));
    }
    /* the raised gutter */
    add(new CANNON.Box(new CANNON.Vec3(0.014, (pageT + 0.02) / 2, pageH / 2)),
      new CANNON.Vec3(0, y((pageT + 0.02) / 2), 0));
  }

  body.updateMassProperties();
  body.sleep();
  return { body, shapes, kind };
}

/* ------------------------------------------------------------------ */
/*  collider wireframes                                                */
/* ------------------------------------------------------------------ */
export function createColliderDebug(bookBody) {
  const group = new THREE.Group();
  group.name = 'collider-debug';
  const mat = new THREE.LineBasicMaterial({ color: 0x7dffc4, transparent: true, opacity: 0.85 });

  for (const { shape, offset, quat } of bookBody.shapes) {
    let geo;
    if (shape instanceof CANNON.Box) {
      const e = shape.halfExtents;
      geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(e.x * 2, e.y * 2, e.z * 2));
    } else if (shape instanceof CANNON.Cylinder) {
      const g = new THREE.CylinderGeometry(shape.radiusTop, shape.radiusBottom, shape.height, 14, 1, true);
      geo = new THREE.EdgesGeometry(g);
    } else {
      continue;
    }
    const line = new THREE.LineSegments(geo, mat);
    line.position.copy(offset);
    if (quat) line.quaternion.copy(quat);
    group.add(line);
  }
  return group;
}
