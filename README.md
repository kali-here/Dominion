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

## Known limitation of this pass
I don't have network/browser access in this environment, so I could only
syntax-check the code — I haven't been able to click through it myself.
Please open it and play the boss fight + raid, and tell me anything that
feels off (timing, damage numbers, dodge window, camera) and I'll tune it.
