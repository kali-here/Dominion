import { clamp } from './utils.js';
import {
  scene, camera, renderer, yawObject, pitchObject, blade,
  torches, flames, BOUND_X, BOUND_Z_MIN, BOUND_Z_MAX,
  updateDissolves,
} from './world.js';
import { generateMinion } from './content.js';
import { createCombatSystem } from './combat.js';

// ---------- Logging / HUD chrome ----------
const logList = document.getElementById('log-list');
function log(msg) {
  const li = document.createElement('li');
  li.textContent = msg;
  logList.appendChild(li);
  while (logList.children.length > 6) logList.removeChild(logList.firstChild);
  logList.parentElement.scrollTop = logList.parentElement.scrollHeight;
}
function flashHit() {
  const v = document.getElementById('vignette');
  v.classList.add('hit');
  setTimeout(() => v.classList.remove('hit'), 150);
}
function flashBanner(text) {
  const waveBanner = document.getElementById('wave-banner');
  waveBanner.textContent = text;
  waveBanner.classList.add('show');
  setTimeout(() => waveBanner.classList.remove('show'), 2200);
}
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

// ---------- Phase machine ----------
let phase = 'start'; // start -> floor1 -> recruit -> raidprep -> raid -> outcome
let combatStartTime = performance.now();
function gameActive() { return phase === 'floor1' || phase === 'raid'; }

// ---------- Combat system ----------
const combat = createCombatSystem({
  log, flashHit,
  onBossDefeated: () => onBossDefeated(),
  onRaidEnd: (victory, stats) => endRaid(victory, stats),
});
const { boss, core, player, coreCrystal } = combat;

// ---------- UI refs ----------
const targetPanel = document.getElementById('target-panel');
const targetName = document.getElementById('target-name');
const targetHpFill = document.getElementById('target-hp-fill');
const playerHpFill = document.getElementById('player-hp-fill');
const statCore = document.getElementById('stat-core');
const dodgeFill = document.getElementById('dodge-fill');
const minionPanel = document.getElementById('minion-panel');
const minionList = document.getElementById('minion-list');

function refreshUI() {
  playerHpFill.style.width = clamp(player.hp / player.maxHp, 0, 1) * 100 + '%';
  if (dodgeFill) dodgeFill.style.width = (1 - clamp(player.dodgeCd / 1.1, 0, 1)) * 100 + '%';
  if (phase === 'floor1' && boss.alive) {
    targetPanel.classList.add('show');
    targetName.textContent = boss.enraged ? `${boss.name} (ENRAGED)` : boss.name;
    targetHpFill.style.width = clamp(boss.hp / boss.maxHp, 0, 1) * 100 + '%';
    statCore.textContent = '—';
  } else if (phase === 'raid') {
    targetPanel.classList.remove('show');
    statCore.textContent = Math.round(clamp(core.hp / core.maxHp, 0, 1) * 100) + '%';
  } else {
    statCore.textContent = '—';
  }
}

// ---------- Input ----------
const keys = {};
document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space' && gameActive()) {
    e.preventDefault();
    const dir = movementDir();
    if (combat.tryDodge(dir)) log('You break away from the strike.');
  }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

let isLocked = false;
document.addEventListener('pointerlockchange', () => {
  isLocked = document.pointerLockElement === renderer.domElement;
  updateReengageHint();
});
renderer.domElement.addEventListener('click', () => {
  if (gameActive() && !isLocked) renderer.domElement.requestPointerLock();
});
document.addEventListener('mousemove', (e) => {
  if (!isLocked) return;
  yawObject.rotation.y -= e.movementX * 0.0022;
  pitchObject.rotation.x -= e.movementY * 0.0022;
  pitchObject.rotation.x = clamp(pitchObject.rotation.x, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
});
function updateReengageHint() {
  document.getElementById('reengage-hint').classList.toggle('show', gameActive() && !isLocked);
}

let bladeSwing = 0;
document.addEventListener('mousedown', () => {
  if (!isLocked || !gameActive()) return;
  const killed = combat.performAttack(phase, combat.raidBots);
  bladeSwing = 1;
  if (killed) combat.removeBot(killed, 'player');
});

// ---------- Movement ----------
function movementDir() {
  const sin = Math.sin(yawObject.rotation.y), cos = Math.cos(yawObject.rotation.y);
  let dx = 0, dz = 0;
  if (keys['KeyW']) { dx -= sin; dz -= cos; }
  if (keys['KeyS']) { dx += sin; dz += cos; }
  if (keys['KeyA']) { dx -= cos; dz += sin; }
  if (keys['KeyD']) { dx += cos; dz -= sin; }
  return new THREE.Vector3(dx, 0, dz);
}
function updateMovement(dt) {
  if (!gameActive()) return;
  const speed = 5.2 * dt;
  const dir = movementDir();
  let dx = dir.x * speed, dz = dir.z * speed;
  dx += player.dashImpulse.x * dt;
  dz += player.dashImpulse.z * dt;
  yawObject.position.x = clamp(yawObject.position.x + dx, -BOUND_X, BOUND_X);
  yawObject.position.z = clamp(yawObject.position.z + dz, BOUND_Z_MIN, BOUND_Z_MAX);
}

// ---------- Boss defeat -> recruit ----------
function onBossDefeated() {
  phase = 'recruit';
  document.exitPointerLock();
  const elapsed = (performance.now() - combatStartTime) / 1000;
  const score = clamp((player.hp / player.maxHp) * 0.6 + (1 - clamp(elapsed / 90, 0, 1)) * 0.4, 0, 1);
  const minion = generateMinion(score);
  combat.setMinion(minion);
  showRecruitModal(minion);
}

function showRecruitModal(m) {
  document.getElementById('recruit-name').textContent = `${m.name} ${m.title}`;
  document.getElementById('recruit-flavor').innerHTML =
    `The construct's crimson light dims to a low ember and bends toward you. It is marked <span class="accent">${m.traits[0]}</span> and <span class="accent">${m.traits[1]}</span> — traits forged in this fight, not chosen by you. In your service it will fight as a <span class="accent">${m.archetype.label}</span>: ${m.archetype.desc}`;
  const traitBox = document.getElementById('recruit-traits');
  traitBox.innerHTML = '';
  [...m.traits, m.archetype.label].forEach((t) => { const el = document.createElement('div'); el.className = 'trait-tag'; el.textContent = t; traitBox.appendChild(el); });
  document.getElementById('recruit-power').textContent = m.power;
  document.getElementById('recruit-defense').textContent = m.defense;
  document.getElementById('recruit-loyalty').textContent = m.loyalty + '%';
  openModal('modal-recruit');
}

document.getElementById('btn-recruit').addEventListener('click', () => {
  closeModal('modal-recruit');
  combat.bindBoss();
  player.hp = Math.round(player.maxHp * 0.75);
  const minion = combat.minion;
  log(`${minion.name} kneels. Your wounds knit as the dungeon answers its new master.`);

  minionPanel.classList.add('show');
  minionList.innerHTML = `
    <div class="minion-card">
      <div class="minion-sigil"></div>
      <div class="minion-meta">
        <div class="name">${minion.name}</div>
        <div class="title">${minion.title} · ${minion.archetype.label}</div>
      </div>
    </div>`;

  phase = 'raidprep';
  openModal('modal-raidprep');
});

document.getElementById('btn-raid').addEventListener('click', () => {
  closeModal('modal-raidprep');
  phase = 'raid';
  combatStartTime = performance.now();
  renderer.domElement.requestPointerLock();
  flashBanner('THE RAID BEGINS');
  combat.startRaid(6);
});

function endRaid(victory, stats) {
  if (phase !== 'raid') return;
  phase = 'outcome';
  document.exitPointerLock();
  const minion = combat.minion;
  const verdict = document.getElementById('outcome-verdict');
  verdict.textContent = victory ? 'THE DOMINION HOLDS' : 'THE CORE HAS FALLEN';
  verdict.className = victory ? 'victory' : 'defeat';
  document.getElementById('outcome-text').textContent = victory
    ? `${minion.name} ${minion.title} stands over the last of them. Word of this will travel — the next raid will come better prepared.`
    : `${minion.name} fought until the light went out of it. Your dominion did not survive its first test.`;
  document.getElementById('out-player').textContent = stats.botsDefeatedByPlayer;
  document.getElementById('out-minion').textContent = Math.max(0, stats.botsDefeatedByMinion);
  document.getElementById('out-core').textContent = stats.corePct + '%';
  openModal('modal-outcome');
}

document.getElementById('btn-restart').addEventListener('click', () => location.reload());
document.getElementById('btn-start').addEventListener('click', () => {
  closeModal('modal-start');
  phase = 'floor1';
  combatStartTime = performance.now();
  renderer.domElement.requestPointerLock();
  log('You step into the dark. Something ahead is already awake.');
});

// ---------- Main loop ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  torches.forEach((tr, i) => {
    const flick = Math.sin(t * 3 + i) * 0.35 + Math.sin(t * 11 + i * 3) * 0.12;
    tr.intensity = 1.9 + flick;
    const f = flames[i];
    if (f) {
      const s = 1 + flick * 0.35;
      f.scale.set(s, s * 1.3, s);
      f.rotation.y = t * 2 + i;
    }
  });

  updateMovement(dt);
  combat.updateDodgeTimers(dt);
  combat.updateAttackCooldown(dt);

  if (bladeSwing > 0) {
    bladeSwing = Math.max(0, bladeSwing - dt * 4);
    blade.position.z = -0.55 - bladeSwing * 0.25;
    blade.rotation.x = bladeSwing * 0.8;
  }

  if (phase === 'floor1') combat.updateBoss(dt, t);
  if (phase === 'raid') combat.updateRaid(dt, t);
  updateDissolves(dt);

  if (player.hp <= 0 && (phase === 'floor1' || phase === 'raid')) {
    player.hp = 0;
    if (phase === 'floor1') {
      phase = 'outcome';
      document.exitPointerLock();
      const verdict = document.getElementById('outcome-verdict');
      verdict.textContent = 'YOU HAVE FALLEN';
      verdict.className = 'defeat';
      document.getElementById('outcome-text').textContent = 'The guardian was stronger than you reckoned. The dungeon claims another challenger.';
      document.getElementById('out-player').textContent = 0;
      document.getElementById('out-minion').textContent = 0;
      document.getElementById('out-core').textContent = '—';
      openModal('modal-outcome');
    } else if (phase === 'raid') {
      endRaid(false, { botsDefeatedByPlayer: 0, botsDefeatedByMinion: 0, corePct: 0 });
    }
  }

  updateReengageHint();
  refreshUI();
  renderer.render(scene, camera);
}
animate();