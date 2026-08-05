import { rand, randInt, clamp } from './utils.js';
import {
  scene, camera, yawObject,
  makeConstruct, animateConstruct, triggerLunge, triggerHitPulse,
  makeCrystal, animateCrystal, killConstruct, cancelDissolve,
  entityManager, makeVehicle,
} from './world.js';

// Boss attack definitions — the whole point is that each one *reads*
// differently before it lands, so a player who's paying attention can react.
const ATTACKS = {
  light: { telegraph: 0.35, recover: 0.5, dmg: [7, 12], range: 4.0 },
  heavy: { telegraph: 0.95, recover: 0.9, dmg: [18, 28], range: 4.4 },
};

export function createCombatSystem({ log, flashHit, onBossDefeated, onRaidEnd, onCoreHit }) {
  const raycaster = new THREE.Raycaster();

  // ---------- Boss ----------
  const boss = {
    mesh: makeConstruct(0x8b1a2b, 1.5),
    hp: 140, maxHp: 140,
    alive: true,
    state: 'pursue', // pursue -> telegraph -> strike(instant) -> recover -> pursue
    stateTimer: 0,
    attackType: 'light',
    enraged: false,
    name: 'FLOOR GUARDIAN',
  };
  boss.mesh.position.set(0, 1.6, -34);
  scene.add(boss.mesh);
  boss.vehicle = makeVehicle(boss.mesh.position, 2.1);
  boss.seek = new YUKA.SeekBehavior();
  boss.seek.active = false;
  boss.vehicle.steering.add(boss.seek);

  const coreCrystal = makeCrystal(0xe8c04a, 1.1);
  coreCrystal.position.set(0, 1.8, -34);
  coreCrystal.visible = false;
  scene.add(coreCrystal);

  const core = { hp: 100, maxHp: 100, wardUntil: 0 };

  const player = { hp: 100, maxHp: 100, dodgeCd: 0, invulnUntil: 0, dashImpulse: new THREE.Vector3() };

  let minion = null; // set via setMinion() once recruited
  function setMinion(m) { minion = m; }

  // ---------- Player attack ----------
  let attackCooldown = 0;
  function updateAttackCooldown(dt) {
    if (attackCooldown > 0) attackCooldown = Math.max(0, attackCooldown - dt);
  }
  function performAttack(phase, raidBots) {
    if (attackCooldown > 0) return;
    attackCooldown = 0.35;
    raycaster.setFromCamera({ x: 0, y: 0 }, camera);

    if (phase === 'floor1' && boss.alive) {
      const hits = raycaster.intersectObject(boss.mesh, true);
      if (hits.length && hits[0].distance < 5.5) {
        const dmg = randInt(14, 24);
        boss.hp = Math.max(0, boss.hp - dmg);
        boss.mesh.userData.core.material.emissiveIntensity = 1.2;
        triggerHitPulse(boss.mesh);
        log(`You strike the guardian for ${dmg}.`);
        if (boss.hp <= 0) { boss.alive = false; killConstruct(boss.mesh); onBossDefeated(); }
      }
    } else if (phase === 'raid') {
      let nearest = null, nearestD = Infinity;
      for (const b of raidBots) {
        const hits = raycaster.intersectObject(b.mesh, true);
        if (hits.length && hits[0].distance < nearestD && hits[0].distance < 5.5) {
          nearest = b; nearestD = hits[0].distance;
        }
      }
      if (nearest) {
        const dmg = randInt(18, 30);
        nearest.hp -= dmg;
        triggerHitPulse(nearest.mesh);
        log(`You cut down an outsider's guard (${dmg} dmg).`);
        if (nearest.hp <= 0) return nearest; // caller removes it (needs 'player' credit)
      }
    }
    return null;
  }

  // ---------- Player dodge ----------
  // Space triggers a short dash + brief invulnerability. This is the primary
  // counterplay to a telegraphed boss attack, so it needs to feel instant.
  function tryDodge(moveDir) {
    if (player.dodgeCd > 0) return false;
    // Fallback (no movement key held) must be yaw-aware — a fixed world axis
    // happens to point straight down the hall toward the boss, which made an
    // idle dodge lunge INTO danger instead of away from it.
    const facing = new THREE.Vector3(-Math.sin(yawObject.rotation.y), 0, -Math.cos(yawObject.rotation.y));
    const dir = moveDir.lengthSq() > 0.001 ? moveDir.clone().normalize() : facing;
    player.dashImpulse.copy(dir).multiplyScalar(-3.4); // dash away from facing/movement
    player.dodgeCd = 1.1;
    player.invulnUntil = performance.now() + 250;
    return true;
  }
  function updateDodgeTimers(dt) {
    if (player.dodgeCd > 0) player.dodgeCd = Math.max(0, player.dodgeCd - dt);
    player.dashImpulse.multiplyScalar(Math.max(0, 1 - dt * 8));
  }
  function isInvulnerable() { return performance.now() < player.invulnUntil; }

  // ---------- Boss AI ----------
  function updateBoss(dt, t) {
    if (!boss.alive) return;
    animateConstruct(boss.mesh, t, dt);
    boss.mesh.userData.core.material.emissiveIntensity = Math.max(0.5, boss.mesh.userData.core.material.emissiveIntensity - dt * 2);

    if (!boss.enraged && boss.hp <= boss.maxHp * 0.5) {
      boss.enraged = true;
      boss.mesh.userData.core.material.color.setHex(0xff2f45);
      log('The guardian abandons restraint. It is enraged.');
    }

    const p = yawObject.position;
    const d = boss.mesh.position.distanceTo(new THREE.Vector3(p.x, boss.mesh.position.y, p.z));

    if (boss.state === 'pursue') {
      if (d > 3.6) {
        boss.seek.active = true;
        boss.seek.target.set(p.x, boss.vehicle.position.y, p.z);
        entityManager.update(dt);
        boss.mesh.position.x = boss.vehicle.position.x;
        boss.mesh.position.z = boss.vehicle.position.z;
      } else {
        boss.seek.active = false;
        boss.vehicle.velocity.set(0, 0, 0);
        boss.attackType = boss.enraged ? (Math.random() < 0.6 ? 'heavy' : 'light') : (Math.random() < 0.35 ? 'heavy' : 'light');
        boss.stateTimer = ATTACKS[boss.attackType].telegraph * (boss.enraged ? 0.75 : 1);
        boss.state = 'telegraph';
      }
    } else if (boss.state === 'telegraph') {
      boss.seek.active = false;
      boss.vehicle.velocity.set(0, 0, 0);
      const def = ATTACKS[boss.attackType];
      const total = def.telegraph * (boss.enraged ? 0.75 : 1);
      boss.stateTimer -= dt;
      boss.mesh.userData.telegraphGlow = clamp(1 - boss.stateTimer / total, 0, 1);

      // player backed off far enough to make the boss whiff — real counterplay
      if (d > def.range + 1.2) {
        boss.state = 'pursue';
        boss.mesh.userData.telegraphGlow = 0;
        return;
      }

      if (boss.stateTimer <= 0) {
        boss.mesh.userData.telegraphGlow = 0;
        if (d <= def.range && !isInvulnerable()) {
          const dmg = randInt(def.dmg[0], def.dmg[1]);
          player.hp = Math.max(0, player.hp - dmg);
          flashHit();
          log(boss.attackType === 'heavy' ? `The guardian's heavy strike slams into you for ${dmg}.` : `The guardian strikes you for ${dmg}.`);
        } else if (d <= def.range) {
          log('You dodge through the guardian\'s strike unscathed.');
        }
        const towardPlayer = new THREE.Vector3(p.x - boss.mesh.position.x, 0, p.z - boss.mesh.position.z);
        triggerLunge(boss.mesh, towardPlayer);
        boss.stateTimer = ATTACKS[boss.attackType].recover * (boss.enraged ? 0.8 : 1);
        boss.state = 'recover';
      }
    } else if (boss.state === 'recover') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) boss.state = 'pursue';
    }
  }

  function bindBoss() {
    // called once the fallen guardian is recruited: revives visually as minion
    entityManager.remove(boss.vehicle); // it's stationary from here on — stop simulating it
    cancelDissolve(boss.mesh); // in case this is clicked before the death dissolve finishes
    boss.mesh.scale.setScalar(1);
    boss.mesh.userData.dissolveScale = 1;
    boss.mesh.userData.materials.forEach((m) => (m.opacity = 1));
    boss.mesh.userData.core.material.color.setHex(0xe8c04a);
    boss.mesh.userData.core.material.emissive.setHex(0xe8c04a);
    boss.mesh.userData.accentMat.color.setHex(0xe8c04a);
    boss.mesh.userData.accentMat.emissive.setHex(0xe8c04a);
    boss.mesh.userData.shards.forEach((s) => { s.material.color.setHex(0xe8c04a); s.material.emissive.setHex(0xe8c04a); });
    boss.mesh.position.set(1.6, 1.6, -33);
    boss.mesh.visible = true;
    scene.add(boss.mesh);
    coreCrystal.visible = true;
  }

  // ---------- Raid ----------
  let raidBots = [];
  let botsDefeatedByPlayer = 0, botsDefeatedByMinion = 0, spawnedCount = 0, totalWaveBots = 6;
  let minionAttackCd = 0, wardTimer = 0;

  function resetRaidCounters(waveSize) {
    raidBots = []; botsDefeatedByPlayer = 0; botsDefeatedByMinion = 0; spawnedCount = 0;
    totalWaveBots = waveSize; minionAttackCd = 0;
    wardTimer = minion?.archetype?.wardCd || 0;
  }

  function spawnBot() {
    const mesh = makeConstruct(0x5b4a9c, 0.85);
    const x = rand(-5, 5);
    mesh.position.set(x, 1.4, 5);
    scene.add(mesh);

    const vehicle = makeVehicle(mesh.position, rand(1.6, 2.3));
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 2.6;
    const seek = new YUKA.SeekBehavior(new YUKA.Vector3(coreCrystal.position.x, 1.4, coreCrystal.position.z));
    const separation = new YUKA.SeparationBehavior();
    separation.weight = 2.2;
    vehicle.steering.add(seek);
    vehicle.steering.add(separation);

    raidBots.push({ mesh, vehicle, seek, hp: 45, maxHp: 45 });
    spawnedCount++;
  }

  function removeBot(bot, by) {
    entityManager.remove(bot.vehicle);
    raidBots = raidBots.filter((b) => b !== bot);
    killConstruct(bot.mesh);
    if (by === 'player') botsDefeatedByPlayer++;
    else if (by === 'minion') botsDefeatedByMinion++;
    if (by !== 'core') log(by === 'player' ? "An outsider falls to your blade." : `${minion.name} crushes an outsider.`);
    checkRaidEnd();
  }

  function checkRaidEnd() {
    if (spawnedCount >= totalWaveBots && raidBots.length === 0) onRaidEnd(true, stats());
  }
  function stats() {
    return { botsDefeatedByPlayer, botsDefeatedByMinion, corePct: Math.round(clamp(core.hp / core.maxHp, 0, 1) * 100) };
  }

  function updateRaid(dt, t) {
    animateConstruct(boss.mesh, t, dt); // boss.mesh doubles as the minion's visual once bound
    animateCrystal(coreCrystal, t * 0.6);

    const arche = minion?.archetype;

    // Warden: periodic core ward
    if (arche?.id === 'WARDEN') {
      wardTimer -= dt;
      if (wardTimer <= 0) {
        wardTimer = arche.wardCd;
        core.wardUntil = performance.now() + arche.wardDuration * 1000;
        log(`${minion.name} wards the core.`);
      }
    }

    // Brute: taunts nearby bots off the core toward itself
    raidBots.forEach((b) => {
      const seekTarget = (arche?.id === 'BRUTE' && b.mesh.position.distanceTo(boss.mesh.position) < arche.tauntRadius)
        ? boss.mesh.position
        : coreCrystal.position;
      b.seek.target.set(seekTarget.x, 1.4, seekTarget.z);
    });

    // Minion attacks
    minionAttackCd -= dt;
    if (minionAttackCd <= 0 && raidBots.length) {
      let target = null, bestScore = Infinity;
      raidBots.forEach((b) => {
        const d = b.mesh.position.distanceTo(boss.mesh.position);
        if (d > 7) return;
        // Blade finishes the weakest nearby target; others take the nearest
        const score = arche?.id === 'BLADE' ? b.hp : d;
        if (score < bestScore) { bestScore = score; target = b; }
      });
      if (target) {
        const [lo, hi] = [minion.power * 0.5, minion.power * 0.95];
        const dmg = rand(lo, hi) * (arche?.atkMul ?? 1);
        target.hp -= dmg;
        triggerHitPulse(target.mesh);
        const toward = new THREE.Vector3().subVectors(target.mesh.position, boss.mesh.position);
        triggerLunge(boss.mesh, toward);
        minionAttackCd = (1.3 - clamp(minion.power / 140, 0, 0.6)) * (arche?.cdMul ?? 1);
        if (target.hp <= 0) removeBot(target, 'minion');
      } else {
        minionAttackCd = 0.4;
      }
    }

    entityManager.update(dt);

    raidBots.forEach((b) => {
      b.mesh.position.x = b.vehicle.position.x;
      b.mesh.position.z = b.vehicle.position.z;
      animateConstruct(b.mesh, t * 1.3 + b.mesh.id, dt);
      const dist = b.mesh.position.distanceTo(coreCrystal.position);
      if (dist < 1.6) {
        const warded = performance.now() < core.wardUntil;
        const dmg = warded ? 14 * (1 - (arche?.wardMitigation ?? 0)) : 14;
        core.hp = Math.max(0, core.hp - dmg);
        flashHit();
        log(warded ? 'The ward absorbs part of the blow. Integrity falling.' : 'The core is struck! Integrity falling.');
        removeBot(b, 'core');
      }
    });

    if (core.hp <= 0) onRaidEnd(false, stats());
  }

  function startRaid(waveSize = 6) {
    resetRaidCounters(waveSize);
    for (let i = 0; i < totalWaveBots; i++) setTimeout(() => spawnBot(), i * 900);
  }

  return {
    boss, core, player, coreCrystal,
    setMinion, get minion() { return minion; },
    performAttack, updateAttackCooldown, tryDodge, updateDodgeTimers, isInvulnerable,
    updateBoss, bindBoss,
    startRaid, updateRaid, removeBot, stats,
    get raidBots() { return raidBots; },
  };
}