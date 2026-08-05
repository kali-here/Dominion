import { clamp } from './utils.js';

// ---------- Renderer / scene / camera ----------
export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x120d0a, 0.026);

export const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 200);

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = false;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
document.getElementById('game-container').appendChild(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Player rig ----------
export const yawObject = new THREE.Object3D();
export const pitchObject = new THREE.Object3D();
pitchObject.add(camera);
yawObject.add(pitchObject);
scene.add(yawObject);
yawObject.position.set(0, 1.7, 6);

// view-model blade
const bladeGroup = new THREE.Group();
const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2a2119, metalness: 0.6, roughness: 0.35, emissive: 0x8b1a2b, emissiveIntensity: 0.15 });
export const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.6, 4), bladeMat);
blade.rotation.z = Math.PI;
blade.position.set(0.32, -0.28, -0.55);
bladeGroup.add(blade);
camera.add(bladeGroup);

// ---------- Lighting ----------
scene.add(new THREE.AmbientLight(0x4a3a30, 0.85));
scene.add(new THREE.HemisphereLight(0x4a2f28, 0x0a0806, 0.55));

const moodLight = new THREE.PointLight(0x8b1a2b, 2.2, 45, 1.8);
moodLight.position.set(0, 5, -30);
scene.add(moodLight);

const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb15c });
const bracketMat = new THREE.MeshStandardMaterial({ color: 0x1a140e, roughness: 0.8, metalness: 0.5 });
export const torches = [];
export const flames = [];
for (let z = 2; z > -42; z -= 6) {
  [-6.6, 6.6].forEach((x) => {
    const t = new THREE.PointLight(0xc8283f, 1.9, 15, 1.6);
    t.position.set(x, 2.6, z);
    scene.add(t);
    torches.push(t);

    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6), bracketMat);
    bracket.position.set(x, 2.3, z);
    scene.add(bracket);

    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flameMat);
    flame.position.set(x, 2.65, z);
    scene.add(flame);
    flames.push(flame);
  });
}

const playerLight = new THREE.PointLight(0xe8c04a, 0.55, 7, 2);
camera.add(playerLight);
playerLight.position.set(0, 0.2, 0.3);

// ---------- Dungeon geometry ----------
export const HALL_W = 14, HALL_LEN = 44, HALL_H = 6;
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x241c15, roughness: 0.95, metalness: 0.05 });
const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b1610, roughness: 1.0 });

const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, HALL_LEN), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, -HALL_LEN / 2 + 6);
scene.add(floor);

const ceiling = floor.clone();
ceiling.material = stoneMat;
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = HALL_H;
scene.add(ceiling);

[-1, 1].forEach((side) => {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(HALL_LEN, HALL_H), stoneMat);
  wall.position.set(side * HALL_W / 2, HALL_H / 2, -HALL_LEN / 2 + 6);
  wall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
  scene.add(wall);
});
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, HALL_H), stoneMat);
backWall.position.set(0, HALL_H / 2, -HALL_LEN + 6);
scene.add(backWall);

const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e1710, roughness: 0.9 });
for (let z = -6; z > -HALL_LEN + 10; z -= 8) {
  [-5.5, 5.5].forEach((x) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, HALL_H, 8), pillarMat);
    p.position.set(x, HALL_H / 2, z);
    scene.add(p);
  });
}

export const BOUND_X = HALL_W / 2 - 1.0;
export const BOUND_Z_MIN = -HALL_LEN + 9;
export const BOUND_Z_MAX = 8;

// ---------- Dungeon core crystal (inanimate, not a combatant) ----------
export function makeCrystal(color, scale) {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.4, transparent: true, opacity: 1 });
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 * scale, 0), coreMat);
  g.add(core);
  const shards = [], shardMats = [];
  for (let i = 0; i < 4; i++) {
    const shardMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.2, transparent: true, opacity: 1 });
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 * scale, 0), shardMat);
    g.add(s);
    shards.push(s);
    shardMats.push(shardMat);
  }
  g.userData.core = core;
  g.userData.shards = shards;
  g.userData.materials = [coreMat, ...shardMats];
  g.userData.baseY = 1.6;
  return g;
}

export function animateCrystal(g, t) {
  const bob = Math.sin(t * 1.4) * 0.15;
  g.userData.core.rotation.y = t * 0.4;
  g.userData.core.rotation.x = Math.sin(t * 0.5) * 0.2;
  g.userData.shards.forEach((s, i) => {
    const a = t * 0.9 + i * (Math.PI / 2);
    const r = 1.5;
    s.position.set(Math.cos(a) * r, Math.sin(t * 1.2 + i) * 0.3, Math.sin(a) * r);
  });
  const scaleMul = g.userData.dissolveScale !== undefined ? g.userData.dissolveScale : 1;
  g.scale.setScalar(scaleMul);
  g.position.y = g.userData.baseY + bob;
}

// ---------- Humanoid construct (guardian / minion / raid bot visual) ----------
export function makeConstruct(color, scale) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.5, transparent: true, opacity: 1 });
  const accentMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.95, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 1 });
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x0e0b09, roughness: 0.9, metalness: 0.1, transparent: true, opacity: 1 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 1 });

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * scale, 0.52 * scale, 1.1 * scale, 6), bodyMat);
  core.position.y = 0.2 * scale;
  g.add(core);

  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.78 * scale, 1.5 * scale, 7, 1, true), cloakMat);
  cloak.position.y = -0.55 * scale;
  cloak.rotation.y = Math.PI / 7;
  g.add(cloak);

  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.27 * scale, 0), bodyMat);
  head.position.y = 1.0 * scale;
  g.add(head);
  const eyeGeo = new THREE.SphereGeometry(0.045 * scale, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.09 * scale, 0.98 * scale, 0.18 * scale);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.09 * scale, 0.98 * scale, 0.18 * scale);
  g.add(eyeL, eyeR);

  const arms = [];
  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 * scale, 0), accentMat);
    shoulder.position.set(side * 0.5 * scale, 0.6 * scale, 0);
    g.add(shoulder);

    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.5 * scale, 0.5 * scale, 0);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.1 * scale, 0.55 * scale, 5), bodyMat);
    upperArm.position.y = -0.28 * scale;
    armPivot.add(upperArm);
    const hand = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * scale, 0), accentMat);
    hand.position.y = -0.58 * scale;
    armPivot.add(hand);
    g.add(armPivot);
    arms.push(armPivot);
  });

  const shards = [], shardMats = [];
  for (let i = 0; i < 2; i++) {
    const shardMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.2, transparent: true, opacity: 1 });
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * scale, 0), shardMat);
    g.add(s);
    shards.push(s);
    shardMats.push(shardMat);
  }

  const glow = new THREE.PointLight(color, 0.9, 6, 2);
  glow.position.y = 0.5 * scale;
  g.add(glow);

  g.userData.core = core;
  g.userData.head = head;
  g.userData.arms = arms;
  g.userData.shards = shards;
  g.userData.accentMat = accentMat;
  g.userData.eyeMat = eyeMat;
  g.userData.materials = [bodyMat, accentMat, cloakMat, eyeMat, ...shardMats];
  g.userData.baseY = 1.5;
  g.userData.lunge = 0;
  g.userData.lungeDir = new THREE.Vector3();
  g.userData.hitPulse = 0;
  g.userData.telegraphGlow = 0; // 0..1, driven by combat.js during a wind-up
  return g;
}

export function animateConstruct(g, t, dt) {
  const bob = Math.sin(t * 1.4) * 0.12;
  g.userData.core.rotation.y = Math.sin(t * 0.6) * 0.15;
  g.userData.head.rotation.y = Math.sin(t * 0.6) * 0.15;

  g.userData.arms.forEach((arm, i) => {
    if (!g.userData.suppressIdleArms) arm.rotation.x = Math.sin(t * 1.6 + i * Math.PI) * 0.12;
  });

  g.userData.shards.forEach((s, i) => {
    const side = i === 0 ? -1 : 1;
    s.position.set(side * 0.55, 0.55 + Math.sin(t * 1.8 + i) * 0.08, -0.25 + Math.cos(t * 1.3 + i) * 0.1);
  });

  // telegraph: a rising glow + slow backward coil before a strike lands,
  // driven externally (see combat.js) via g.userData.telegraphGlow (0..1)
  const tg = g.userData.telegraphGlow || 0;
  if (tg > 0) {
    g.userData.suppressIdleArms = true;
    g.userData.arms.forEach((arm) => { arm.rotation.x = -0.5 - tg * 0.9; });
    g.userData.core.rotation.x = -tg * 0.3;
    g.userData.accentMat.emissiveIntensity = 0.95 + tg * 1.4;
    g.userData.eyeMat.color.setHex(tg > 0.6 ? 0xff5b5b : 0xfff4d6);
  } else {
    g.userData.suppressIdleArms = false;
    g.userData.accentMat.emissiveIntensity = Math.max(0.95, g.userData.accentMat.emissiveIntensity - dt * 3);
    g.userData.eyeMat.color.setHex(0xfff4d6);
  }

  let lungeOffset = new THREE.Vector3();
  if (g.userData.lunge > 0 && dt !== undefined) {
    g.userData.lunge = Math.max(0, g.userData.lunge - dt * 2.6);
    const p = g.userData.lunge;
    const ease = Math.sin(p * Math.PI);
    lungeOffset.copy(g.userData.lungeDir).multiplyScalar(ease * 0.55);
    if (tg <= 0) g.userData.arms.forEach((arm) => { arm.rotation.x = -ease * 1.3; });
    g.userData.core.rotation.x = ease * 0.25;
  } else if (tg <= 0) {
    g.userData.core.rotation.x = Math.sin(t * 0.5) * 0.06;
  }

  let scaleMul = 1;
  if (g.userData.hitPulse > 0 && dt !== undefined) {
    g.userData.hitPulse = Math.max(0, g.userData.hitPulse - dt * 5);
    scaleMul = 1 + Math.sin(g.userData.hitPulse * Math.PI) * 0.18;
  }
  g.scale.setScalar((g.userData.dissolveScale !== undefined ? g.userData.dissolveScale : 1) * scaleMul);

  g.position.y = g.userData.baseY + bob + lungeOffset.y;
  g.position.x += lungeOffset.x - (g.userData._lastLunge ? g.userData._lastLunge.x : 0);
  g.position.z += lungeOffset.z - (g.userData._lastLunge ? g.userData._lastLunge.z : 0);
  g.userData._lastLunge = lungeOffset;
}

export function triggerLunge(g, towardVec3) {
  g.userData.lunge = 1;
  g.userData.lungeDir.copy(towardVec3).setY(0).normalize();
}

export function triggerHitPulse(g) {
  g.userData.hitPulse = 1;
}

// ---------- Death dissolve ----------
const dissolving = [];
export function killConstruct(g, onDone) {
  dissolving.push({ g, t: 0, duration: 0.45, onDone });
}
export function cancelDissolve(g) {
  for (let i = dissolving.length - 1; i >= 0; i--) {
    if (dissolving[i].g === g) dissolving.splice(i, 1);
  }
}
export function updateDissolves(dt) {
  for (let i = dissolving.length - 1; i >= 0; i--) {
    const d = dissolving[i];
    d.t += dt;
    const k = clamp(1 - d.t / d.duration, 0, 1);
    d.g.userData.dissolveScale = k;
    d.g.scale.setScalar(k);
    d.g.userData.materials.forEach((m) => (m.opacity = k));
    if (d.t >= d.duration) {
      scene.remove(d.g);
      dissolving.splice(i, 1);
      if (d.onDone) d.onDone();
    }
  }
}

// ---------- Yuka steering helper ----------
export const entityManager = new YUKA.EntityManager();
export function makeVehicle(pos, maxSpeed) {
  const v = new YUKA.Vehicle();
  v.position.set(pos.x, pos.y, pos.z);
  v.maxSpeed = maxSpeed;
  entityManager.add(v);
  return v;
}
