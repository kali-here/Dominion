# DOMINION — dev notes

## How to run
No build step. Just open `index.html` in a browser (double-click, or `npx serve .`
if your browser blocks module scripts from `file://` — Chrome/Edge usually need
a local server for `type="module"`; easiest is:

```
cd dominion-game
python3 -m http.server 8080
```
then visit `http://localhost:8080`.

## How to deploy to itch.io
Zip the whole `dominion-game` folder (keep `index.html` at the zip root) and
upload as an HTML game on itch.io. Nothing else needed — no server, no build.

## What changed in this pass (combat feel)
- **Boss telegraphs.** The guardian now visibly winds up before every strike —
  a short flare for a fast jab, a longer one for a heavy blow. You can dodge
  through it, or back out of range and make it whiff.
- **Player dodge (Space).** Short dash + brief invulnerability, ~1.1s cooldown,
  shown as a meter on the HUD. This is the main counterplay to the telegraph.
- **Boss enrage phase** at 50% HP — faster, meaner attack mix.
- **Minion combat archetypes.** The trait pair rolled when you bind a guardian
  now decides its job in a fight: **Brute** (tanks, taunts nearby raiders off
  the core), **Blade** (fast, finishes weak targets), **Warden** (periodically
  wards the core, reducing damage briefly). This is data-driven in
  `src/content.js` — new archetypes or minions plug in without touching the
  fight logic.
- Codebase is now split into modules (`world`, `content`, `combat`, `main`)
  instead of one script, so we can keep adding systems without it collapsing.

## Project structure
```
index.html          entry point, HUD/modal markup + CSS
src/utils.js         random/clamp/pick helpers
src/world.js          scene, lighting, dungeon geometry, construct/crystal builders
src/content.js        data: minion archetypes, name/trait tables, minion generator
src/combat.js          boss AI, player attack/dodge, raid AI — all fight logic
src/main.js            phase manager, input, HUD wiring, render loop
```

## Roadmap (proposed — tell me if priorities should shift)
- **M0 — Foundation** ✅ this pass: modular codebase, boss telegraphs, dodge,
  minion archetypes.
- **M1 — Combat depth**: player abilities beyond one melee swing (a block/
  parry, or a second ability tied to the Core), more boss attack patterns,
  hit-stop/camera-shake juice, sound hooks.
- **M2 — Dungeon core loop**: multiple floors with their own guardian and
  layout, a real "creation ritual" screen for turning a defeated guardian
  into a minion (costs, choices — not just one button), save/load via
  localStorage.
- **M3 — Base/empire layer**: manage your roster between raids, assign
  minions to posts, spend resources to expand the dungeon.
- **M4 — Overworld & identity**: leave the dungeon, walk a town in disguise,
  first NPCs and dialogue.
- **M5 — Kingdom manipulation**: faction reputation, information you can
  plant or steal, consequences that show up back in the dungeon.
- **M6 — Content + polish pass**: real art (see below), audio, UI/UX pass,
  itch.io packaging.

## Free/CC0 asset sources (when we're ready to move off primitive geometry)
- **Kenney.nl** — CC0 props, UI icon packs, some character/dungeon kits.
- **Mixamo** — free humanoid animations (rig + retarget to a glTF character).
- **Poly Haven** — CC0 PBR textures and HDRIs.
- **Freesound.org / Kenney audio packs** — CC0/CC-BY SFX.
- Three.js loads glTF natively (`GLTFLoader`), so swapping the primitive
  constructs for real models later is additive, not a rewrite.

## Review pass (fixes to what you sent)

I actually loaded and traced through your real files this time (previous
message's src/ upload came through empty — 0 bytes — so an earlier reply in
this thread was working from a guess at the README spec, not your code).
Syntax-checked all five modules and cross-checked every `getElementById`
call in `main.js` against `index.html` — no wiring gaps. Found and fixed:

- **Idle dodge dashed toward the boss, not away.** `tryDodge`'s fallback
  direction (used when you press Space without a movement key) was a fixed
  world axis `(0,0,1)` rather than the camera's actual facing. Because the
  hall runs along -Z with the boss at the far end, that fallback happened to
  point straight at the boss — an idle dodge lunged *into* danger instead of
  backing out of range. Fixed to compute a proper yaw-aware backward vector.
- **Archetype selection silently ignored the second trait.** The comment in
  `content.js` says the job is decided by "whichever of the two rolled
  traits has a stronger pull," but the code only read `traits[0]` — the
  second trait affected flavor text but never the actual archetype. Now it's
  a real vote across both traits, tie-broken by the first, matching what the
  comment (and recruit-modal copy) already promises the player.
- **Player-death-mid-raid reported fake zeros.** `combat.js` tracks real
  kill counts internally but never exposed them, so `main.js` had to
  hardcode `{botsDefeatedByPlayer: 0, ...}` when you died mid-raid rather
  than when the core breached — undercounting a fight you might have been
  winning. `stats()` is now exposed on the combat API and used in both
  paths.
- **Orphaned `boss.vehicle` kept simulating after recruit.** Once bound, the
  minion is stationary and nothing reads `boss.vehicle` again, but it was
  never removed from Yuka's `entityManager` — harmless, but it was getting
  stepped every raid frame for no reason. Removed in `bindBoss()`.
- **Boss defeat skipped the death-dissolve raid bots get.** `killConstruct`
  existed and was already used for raid bots, but the guardian just froze
  mid-pose on defeat until the recruit modal was dismissed. Wired the same
  dissolve in for the boss, with a `cancelDissolve` safety valve in
  `bindBoss()` in case someone clicks through the recruit modal fast enough
  to interrupt the animation mid-flight (re-adding a mesh whose opacity/scale
  a leftover dissolve tick would otherwise keep fighting against).

**One thing I didn't touch, flagging instead:** each construct
(`makeConstruct`) spawns its own real-time `THREE.PointLight` for the glow
effect. With the boss/minion plus up to 6 raid bots alive simultaneously,
that's up to 7 dynamic point lights *on top of* the ~14 torch lights already
in the scene — 20+ simultaneous point lights is a lot for WebGL's forward
renderer and could hurt frame rate on weaker GPUs during a raid. It might be
totally fine on your machine; wanted to surface it rather than silently
"fix" tuning you may have deliberately chosen. Say the word if you want it
trimmed (e.g. glow lights only on the boss/minion, raid bots rely on
emissive material alone).


