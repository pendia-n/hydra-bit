# Hydra-bit

Gameplay, economy, visual direction, architecture and maintenance reference.

**Source snapshot:** 11 December 2026, following the weapon/monster range and per-helper damage update.
**Live game:** <https://hydra-bit.balagan.live/>
**Hub:** <https://balagan.live/>
**Earning guide:** <https://balagan.live/earn>

This document describes the current implementation, including its limitations. The executable rules in `src/game/balance.mjs`, `src/game/combat-rules.mjs`, `src/game/rewards.mjs` and the Worker remain the source of truth. Update this document whenever those rules change. `BALANCE.md` contains earlier notes and subsequent updates; the consolidated rules below take precedence over its older paragraphs.

## 1. What the game is

Hydra-bit is a first-person rescue and monster-combat browser game. The player protects NPC travellers in a forest-and-lake basin while a moving safe zone contracts. The player can shoot, use a bow or magic, distribute healing and shields, and earn temporary myth allies.

The central challenge is rescuing NPCs, not simply keeping the player alive. Later solo rounds deliberately give the player much more health while increasing monster damage and speed, extending survival time, reducing the NPC population and allowing a smaller percentage of NPC deaths.

There are two modes:

| Mode | Entry | Structure | Pause | Token rewards |
| --- | --- | --- | --- | --- |
| Solo expedition | Free | One game contains up to 100 survival rounds | Allowed | 10 at round 35, 10 at 70, 15 at 100 |
| Human versus machine / HVM | 15 tokens per match | One 10-minute ranked match | Not allowed | First: 20; second and third: 15 each |

A **game/run** is a whole expedition or match. A solo **round** is one timed survival stage within that expedition. The 35-game solo capacity is a concurrency limit, not a 35-round limit.

## 2. Solo lifecycle and daily rules

1. Start a new expedition with a fresh run UUID.
2. The solo registry reserves one of 35 globally active slots. Signed-in players receive a zero-cost entry record in the shared wallet.
3. Begin round 1. Each round generates its travellers, monsters and pickups and restores the player's round-specific health and starting inventory.
4. Survive the round timer without player death or exceeding the NPC death allowance.
5. Advance to the next round. Existing active myth allies retain their remaining lifetime across the transition.
6. Clearing round 100 ends the expedition as a win. Player death or the NPC death threshold ends it as a loss.
7. Claim eligible rewards before releasing the session. Failed reward requests can be retried from the result screen.

### Rewards and completion limit

| Cleared milestone in one run | Additional reward | Cumulative reward |
| --- | --- | --- |
| 35 | 10 tokens | 10 |
| 70 | 10 tokens | 20 |
| 100 | 15 tokens | 35 |

- Sign in before starting to earn tokens. Anonymous solo play does not have a qualifying wallet entry.
- Failed attempts can restart. Their round counts do not carry into the next attempt.
- An account can complete one full 100-round expedition per hub day. After completion, another signed-in solo start is blocked until reset.
- Reset is **00:05 UTC+3**, using the same day calculation as the hub. This is a fixed offset, not the browser's local timezone.
- A failed 25-round attempt followed by a fresh successful 100-round attempt is allowed: 125 rounds played overall, with the final 100 completed in one run.
- This is a daily full-completion limit, not a 100-round total-attempt limit or a blanket 35-token daily cap across failed attempts.
- An account may not start another solo session while its existing session lease is active.
- Reward grants are idempotent by user, run and milestone. Repeating a claim does not pay twice.

Round duration increases linearly from 180 to 300 seconds. A full uninterrupted 100-round run therefore contains **400 minutes / 6 hours 40 minutes** of nominal round time, excluding pauses and transitions.

## 3. HVM lifecycle and standings

- Sign-in and a successful 15-token wallet entry are required.
- The server chooses one integer difficulty level uniformly from solo levels **50–100** for the match. Health, armour, damage, movement and NPC survival thresholds derive from that single profile.
- The match lasts 600 seconds. It cannot be paused.
- The player is eliminated by zero HP or reaching the profile's NPC death threshold.
- Standings sort non-eliminated entries before eliminated entries, then by surviving NPC count, then kills.
- The displayed score is `surviving NPCs * 1000 + kills`.
- The player's authenticated username appears in the standings. `Guest` is the fallback where an authenticated name is unavailable.
- There is no configured daily HVM match limit and no solo-style 35-session cap on HVM.
- First place receives 20 tokens; second and third receive 15 each. These are gross payouts: net of entry, first is +5, second/third break even, and other placements lose the 15-token entry.

**Current machine-opponent implementation:** the server compares the player's simulated result against six named machine entries with preset saved-NPC and kill values. Those rivals are not six independently simulated rescue agents or other human players. Do not describe the current mode as networked human multiplayer or a full multi-agent tournament simulation.

## 4. Controls and presentation

### Desktop

| Input | Action |
| --- | --- |
| W / A / S / D | Move forward / left / backward / right |
| Arrow keys | Alternate movement controls |
| Mouse movement | Look while pointer lock is active |
| Click the canvas | Request pointer lock; canvas click also fires the selected weapon |
| I / K / J | Gun / bow / magic; holding the key repeats fire subject to cooldown and ammunition |
| 1 / 2 / 3 | Select gun / bow / magic |
| Q | Turn 180 degrees |
| E | Fall back / backward burst |
| R | Dash |
| F | Jump |
| Z | Toggle auto-run |
| M | Summon a random earned myth helper |
| P | Give a potion to a nearby injured NPC |
| O | Give the oldest carried shield to a nearby unprotected NPC |
| Escape | Pause solo; does not pause HVM |

Use the active bindings in `src/game/reliable-controls.js` rather than older keyboard descriptions in base methods or translated copy.

### Mobile / touch

- The left movement wheel controls direction; drag on the right side to look.
- Movement actions include dash, fall back, jump and 180-degree turn.
- Gun, bow, magic, myth, potion and shield have visible buttons. Gun, bow and magic support press-and-hold fire.
- A separate **AUTO-RUN ON/OFF** toggle remains visible above the movement area; desktop has the dedicated toggle and Z shortcut.
- Auto-run supplies forward movement when no manual movement input is active. Manual movement temporarily overrides it without switching the toggle off.
- Layout selection supports automatic detection, Desktop and Touch overrides.
- Mobile play requests fullscreen and landscape orientation when supported. Browsers can refuse orientation locking; a portrait prompt allows the user to continue in portrait.

### HUD and settings

The HUD shows current/max player HP, round, remaining time, surviving/dead NPCs, kills, ammunition, healing, shield queue, summon availability and active helper names/lifetimes. The minimap marks the player and facing direction, healthy NPCs, injured NPCs, monsters and safe-zone boundary.

Settings include language, music volume, music pause and scene brightness. Available locale choices are English, Chinese, Japanese, Modern Greek, German, French, Norwegian, Spanish and Arabic. Arabic uses right-to-left page direction. Some gameplay notices remain English; locale availability does not mean every string has been fully translated.

The bundled looping soundtrack is `public/Crown_of_the_Fallen_Titan.mp3`. When music is enabled, playback accelerates to 1.75× if player HP is at or below 15% of maximum or NPC losses approach the death threshold. Brightness ranges from 0.65 to 1.25. The application has explicit navigation back to Balagan.

## 5. Arena and safe zone

- Terrain is **720 × 720 world units**. Player horizontal movement is bounded to approximately ±340 on each axis.
- The initial safe radius is **240** in both modes.
- The radius contracts linearly with round/match progress to **32** in solo and **35** in HVM.
- Its centre drifts with bounded sine/cosine motion as contraction progresses.
- A terrain-following cyan boundary and ground storm shading show the usable area shrinking.
- The terrain mesh itself does not scale or collapse. Its safe, usable region contracts, preserving terrain height and actor coordinates.
- Forests, grass, lake, cabins, bonfire and outer mountains provide the environment. The outer mountain ring sits farther away than the original compact arena.
- Leaving the safe zone damages the player by 18 HP per 10 accumulated seconds outside. NPCs lose 5 HP per approximately 20 accumulated seconds outside. Re-entry resets these exposure counters.

## 6. NPC rescue and hostile targeting

### NPC priorities

1. Outside or near the boundary, move inward toward safety.
2. If a monster blocks that inward route, add a lateral avoidance component while maintaining inward progress. Do not circle away from the safe zone just to flee.
3. Inside the safe area, evade nearby threats while avoiding a predicted move back outside.
4. Local separation lets crowded NPCs scatter rather than remain one tightly packed group.

NPC escape movement starts at 4.2 units/second; calm wandering starts at 1.4. Both are multiplied by the round's NPC speed factor, which reaches 1.35 at round 100.

### Monster priorities

- An unprovoked monster chooses a living NPC and retains that target until it dies.
- A monster does not choose the avatar merely because the avatar is nearby.
- Player damage provokes that monster to chase and attack the player instead.
- Each monster has one active target at a time; multiple monsters can choose the same NPC.
- Strikes can also damage other living NPCs within 1.5 units of the primary NPC victim. Staying packed together is therefore dangerous.
- Body-separation rules keep the main actor bodies apart. These are approximate collision radii, not exact collision meshes for every head, wing, tail or weapon.

## 7. Progression and damage

For solo round `r`, interpolation uses:

```text
p = clamp((r - 1) / 99, 0, 1)
value = round1Value + (round100Value - round1Value) * p
```

Individual quantities such as HP and NPC population are rounded where specified in code. The helpers clamp stats at the round-100 profile; solo gameplay itself ends after clearing round 100.

### Player and rescue population

| Quantity | Round 1 | Round 100 |
| --- | --- | --- |
| Player max HP | 1,000 | 100,000 |
| NPC max HP | 2,000 | 3,300 |
| Total NPCs | 50 | 15 |
| Allowed death percentage | 95% | 50% |
| Maximum deaths before loss | 47 | 7 |
| Death that causes loss | 48th | 8th |
| Solo round duration | 180 seconds | 300 seconds |
| NPC movement multiplier | 1× | 1.35× |
| Monster movement multiplier | 1× | 1.5× |

The loss threshold is `ceil(NPC count * casualty percentage)`; loss occurs when deaths reach that threshold. Health, NPCs and ordinary inventory reset for each solo round. Kills shown in the current solo result are the final round's counter, not a stored cumulative total across all 100 rounds.

### Hostile creatures

| Creature | HP: round 1 → 100 | Armour: round 1 → 100 | Base movement speed |
| --- | --- | --- | --- |
| Winged dinosaur, internal type `Godzilla` | 700 → 7,000 | 80 → 800 | 3.3 |
| Eight-headed Hydra | 440 → 4,400 | 100 → 1,000 | 4.0 |
| Cyclops | 300 → 3,000 | 50 → 500 | 3.7 |
| Chimera | 210 → 2,100 | 35 → 350 | 4.8 |
| Three-headed lion | 130 → 1,300 | 15 → 150 | 5.5 |

The dinosaur is an original winged reptilian creature; the legacy internal key is retained for compatibility. The improved Hydra and three-headed lion constructions remain separate from the newer helper model factory.

| Hostile attack | Raw damage: round 1 → 100 | Maximum design range |
| --- | --- | --- |
| Dinosaur tail | 110 → 1,000 | 100 reference px / 10 units |
| Dinosaur beam | 230 → 2,300 | 450 reference px / 45 units |
| Hydra bite | 110 → 1,000 | 150 reference px / 15 units |
| Cyclops hammer | 80 → 800 | 110 reference px / 11 units |
| Chimera fire | 60 → 600 | 100 reference px / 10 units |
| Lion claws | 30 → 300 | 50 reference px / 5 units |

Melee creatures approach physical striking distance before initiating their animation; these ranges are ceilings, not mandatory attack-start distances. Fire and beam attacks can start at range. Common hostile attacks use a 1.1-second animation with impact at 0.52 seconds; fire also has a delayed hit. Player hit invulnerability lasts approximately 0.7 seconds after a successful hostile hit.

Solo initially spawns `6 + min(6, floor(round * 0.5))` enemies. Further spawns are checked roughly every 4.5–7.5 seconds, with a round-dependent live-enemy cap. Ranked starts with the five hostile species and checks replenishment every six simulated seconds, capped at 16 living enemies.

### Range convention

**World units are authoritative.** The legacy illustration conversion is 10 reference pixels = 1 world unit; reference pixels are not the current screen's physical pixels. Zoom, device resolution and camera perspective must not change combat range.

Monster range checks account for the attacker's body radius and the target's radius. Gun and arrow projectiles stop after their permitted travel distance, including their muzzle offset. Magic checks radial target distance before applying damage. Delayed fire, helper strikes and each secondary NPC splash victim also recheck reach at impact; being in range at windup does not guarantee damage after escaping. The ranked server uses the same range constants, with a simpler horizontal targeting model.

### Player weapons

| Weapon | Raw damage: round 1 → 100 | Range | Fire cooldown |
| --- | --- | --- | --- |
| Gun | 160 → 700 | 506 reference px / 50.6 units | 0.15 seconds |
| Arrow | 100 → 380 | 264 reference px / 26.4 units | 0.28 seconds |
| Magic | 210 → 670 | 810 reference px / 81 units | 0.85 seconds |

Gun and bow use distinct projectile visuals; arrows have an arc. Magic uses an aimed target and storm effects. The current implementation does not add a separate bow armour-penetration bonus or magic multi-target damage mechanic merely because those were discussed as possible designs.

Monster armour reduces incoming damage using:

```text
damage received = raw attack * 500 / (500 + armour)
```

For example, a 700-damage shot against 1,000 armour deals approximately 233.3 damage. Armour is not flat subtraction, so it cannot make a creature completely immune to the listed weapons.

## 8. Supplies, healing and shields

### Starting ammunition

- Solo: gun `22 + round`, arrows `6 + floor(round / 2)`, magic `1 + floor(round / 3)`.
- HVM: 30 gun rounds, 10 arrows and 2 magic charges.
- Every fifth monster kill adds one magic charge.

### Pickups

Solo places 84 pickups at the start of each round:

| Type | Count | Effect |
| --- | --- | --- |
| Bullet cache | 24 | +30 gun rounds |
| Arrow cache | 20 | +14 arrows |
| Copper shield | 10 | Append copper to the FIFO queue |
| Silver shield | 8 | Append silver to the FIFO queue |
| Gold shield | 6 | Append gold to the FIFO queue |
| Potion | 7 | Carry one NPC healing potion |
| Bandage | 9 | Restore 30% player max HP, capped at maximum |

HVM starts with 90 pickups drawn from the shared supply-type sequence. Both modes add three nearby supplies every five seconds, placed around the player and projected inside the current safe boundary. Replenishment caps live pickups at 110 and retires older ones when needed.

A carried potion restores 50% of an injured NPC's maximum HP, capped at maximum. Potion/shield gifting requires an eligible NPC within roughly 3.4 units. A healthy NPC does not consume a potion.

### Shield mechanics

| Metal | Successful attacks protected | Absorption per hit: round 1 → 100 |
| --- | --- | --- |
| Gold | 25 | 100 → 1,000 |
| Silver | 19 | 50 → 500 |
| Copper | 12 | 20 → 200 |

- Shields reduce damage by a flat amount, never below zero.
- A successful hit consumes one charge, including a fully absorbed hit. Misses do not consume charges.
- The final charge still protects against its hit, then the shield breaks and its visible torso equipment is removed.
- An NPC with an active shield is not eligible for another shield gift.
- The inventory is FIFO, not sorted by metal. Solo starts with one copper shield; HVM starts with two. Those starting shields precede subsequently collected shields if still carried.
- After those are used, collecting gold, gold, silver, copper gives that exact gift order.

## 9. Myth helpers

**Dragon, daemon and giant are allies. They are never hostile objectives and have no enemy HP bar.**

Earn summon availability by achieving seven monster kills within a rolling 60-second kill window. Solo currently timestamps that window with `performance.now()`; HVM uses simulated match time. Solo allows one summon per round; HVM allows three per match. A summon chooses one of the three helpers randomly.

| Display name | Internal kind | Appearance | Attack |
| --- | --- | --- | --- |
| `dragon` | `storm` | Blue, wingless Chinese serpent dragon; antlers, whiskers, scales and four small clawed limbs | Falling ice cubes and wind |
| `daemon` | `slap` | Winged, human-faced sphinx with feline body, long hair and gold details | Normally quadrupedal; rears and strikes with both forelimbs |
| `giant` | `burn` | Muscular molten humanoid, fiery hair/beard and flaming sword | Forward sword sweep |

- Lifetime is **72 active simulation seconds**.
- A helper selects the nearest living hostile creature, retains it until it dies, then chooses the next nearest living hostile.
- It catches up at at least 14 units/second, or the target species’ current speed plus 7 when faster, and attempts attacks on a 1.2-second cooldown. Impact is delayed to match the visible strike.
- Raw attack damage interpolates linearly over rounds 1–100, then passes through monster armour reduction: **daemon 190 → 730**, **giant 240 → 960**, **dragon 700 → 1,240**. HVM uses its selected solo difficulty profile.
- Queued helper strikes require an active helper in physical body contact at impact; this is not a shooting-distance cap. If contact breaks, pursuit continues against the same target, steering around other creature bodies instead of getting stuck pushing a blocker. Expired helpers cause no damage. These values replace the earlier shared 45 → 450 helper attack.
- All three helpers have no shooting cap. They speed up toward their locked target, approach physical body contact, attack until it dies, then pursue the next nearest living monster. Dragon uses ice and wind at close contact too.
- Active helpers preserve remaining lifetime across solo round transitions.
- An unused solo quota carries into the adjacent next round under the current carry rule. It is not a permanent account inventory or an accumulating stack of summons.
- Solo consumes quota only after model construction returns a valid object. A construction failure retains quota for retry.
- Ranked summon requests remain pending until authority acknowledges them. A request received just before quota is ready is deferred instead of permanently discarded. Duplicate action IDs cannot summon twice.
- Ranked helper positions, targets, lifetime and attack events come from authoritative match state.

Geometry/material sharing and instancing reduce the cost of scales, feathers and flames. Per-instance resources are released on retirement. The models are generated in code from the visual references; they are not photographic models or externally generated image assets.

## 10. Application and Worker architecture

The client is Vue 3 with Three.js, built by Vite. The backend is a Cloudflare Worker using SQLite-backed Durable Objects. The central Balagan account and wallet remain separate Workers.

```mermaid
flowchart LR
    Browser[Vue UI and Three.js world] --> Hydra[Hydra Worker: auth and APIs]
    Hydra --> Accounts[Balagan account Worker]
    Hydra --> Solo[SoloSessionRegistry]
    Hydra --> Ranked[VersusMatchRegistry]
    Hydra --> Wallet[Balagan game-wallet Worker]
    Ranked --> State[Stored simulation and result]
    Solo --> Leases[Session leases and daily completion records]
    Wallet --> Grants[Shared wallet entries and token grants]
```

### Client module map

| File | Responsibility |
| --- | --- |
| `src/App.vue` | Menus, HUD, settings, responsive controls, identity, network loops, results and reward requests |
| `src/game/HydraWorld.js` | Base scene, renderer, terrain, player and original creature constructions |
| `src/game/gameplay.js` | Effective solo round lifecycle, shooting, pickups, AI, helpers and actor updates |
| `src/game/balance.mjs` | Shared numerical progression, ranges, damage and shield formulas |
| `src/game/combat-rules.mjs` | Safe zone, targeting, NPC steering, strike timing and body separation |
| `src/game/creatures.js` | Chimera, cyclops and dinosaur construction; older helper constructions are overridden |
| `src/game/helper-models.js` | Active reference-based ally models, exact names, poses and resource retirement |
| `src/game/scenery.js` | Forest detail and obstacle registration |
| `src/game/controls.js` | Touch input and first-person weapon presentation |
| `src/game/reliable-controls.js` | Active keyboard/command mapping, auto-run, boundary rendering and storm shading |
| `src/game/authoritative-versus.js` | Apply ranked snapshots, acknowledge inputs and synchronize helpers |
| `src/game/combat-visuals.js` | Main actor contact resolution, visible shields and hostile strike poses |
| `src/game/supplies.mjs` | Shared supply sequence, amounts and safe placement |
| `src/game/rewards.mjs` | Solo milestones, payout amounts and hub-day calculation |
| `src/session-request.mjs` | Idempotent heartbeat retry with a fresh timeout per attempt |

**Override order matters.** `HydraWorld.js` installs gameplay, creatures, helper models, scenery, controls, reliable controls, authoritative-versus and combat visuals in that order. Several original class methods remain in the file but are replaced by later installers. Inspect the final prototype method, not just the first matching function name.

### Backend and bindings

`server/index.js` exports the Worker and both Durable Object classes:

| Binding | Target | Role |
| --- | --- | --- |
| `SOLO_SESSIONS` | `SoloSessionRegistry` | Global 35-active-game capacity, run ownership, reward timing and daily completion |
| `VERSUS_MATCHES` | `VersusMatchRegistry` | One persistent ranked simulation per run UUID |
| `BALAGAN` | Worker `balagan` | Account handoff and session verification |
| `BALAGAN_WALLET` | Worker `balagan-game-wallet` | Entry spending and token grants |

The solo registry uses `active_solo` and `solo_completed_days`. Ranked matches use `versus_v2`, storing owner, sequence, timestamps, simulation JSON and final result. Preserve exported Durable Object class names and migration history when deploying; renaming or removing a class requires a deliberate migration.

### Authentication

`/auth/start` creates a state/verifier handoff and redirects to Balagan's authorization endpoint. `/auth/callback` verifies the pending state, exchanges the code/proof through the account Worker and sets an HttpOnly, Secure, SameSite=Lax session cookie. Identity is verified against Balagan; start responses also return the authenticated username for the UI.

Never place account tokens, handoff codes, secret values or private cookies in documentation or logs.

## 11. API inventory

| Method and route | Purpose |
| --- | --- |
| `GET /auth/start` | Begin account handoff; optional safe local `next` path |
| `GET /auth/callback` | Complete the state/code exchange |
| `GET /api/me` | Return public current identity or null |
| `POST /api/solo-sessions/start` | Reserve/reuse a run UUID, enforce capacity and daily start restrictions |
| `POST /api/solo-sessions/heartbeat` | Renew the existing solo lease |
| `POST /api/solo-sessions/end` | Release the solo session |
| `POST /api/economy/reward` | Claim an authenticated, eligible solo milestone |
| `POST /api/economy/entry` | Wallet entry bridge; normal HVM start performs its own entry step |
| `POST /api/versus/start` | Charge entry and create/reuse an owner-bound ranked match |
| `POST /api/versus/step` | Submit movement, aim, weapon, unique shot/action IDs and sequence |
| `POST /api/versus/finish` | Retrieve the derived final standings and request eligible wallet payout |

The wallet integration uses `/entry`, `/hydra-solo-owner`, `/hydra-reward` and `/hydra-versus-reward`. Its implementation lives outside this repository at `../balagan-hub/balagan/game-worker/game-wallet.mjs`. Updating only the Hydra frontend does not deploy changed wallet rules.

## 12. Session reliability and authority boundaries

### Solo reliability

- The client sends a heartbeat approximately every 30 seconds.
- Each request can retry up to three total attempts, with fresh 8-second timeouts and 500/1,000 ms backoff.
- Retries use the same session UUID; they do not silently create a new run or reset progress.
- The Worker retries a thrown Durable Object transport call once and returns retryable JSON with HTTP 503 if it still fails.
- The UI displays reconnect feedback and clears it after recovery. Network or browser connection closures can still occur outside application control.
- Capacity considers leases touched within two minutes active. Older run records are retained for up to 24 hours for reconnection/reward timing; an expired lease can only reclaim a slot if capacity allows.
- There is no complete browser-refresh save/resume system for the local solo simulation. Retaining a server lease is not the same as restoring player position, ammo, NPCs and round state after refresh.

### Reward and ranked authority

Solo verifies authenticated wallet ownership, run timing, eligible milestone, duplicate claim flags and daily completion. Its reward timing guard sums the configured durations through the claimed round. **It does not replay authoritative solo combat or independently prove every client-reported round clear.** Paused wall time and simulated gameplay time are not the same signal.

HVM runs movement, damage, rescue state, kills, helpers, ending and rank in the Durable Object. Clients send controls and unique IDs, not an accepted score or requested rank. The current server simulation is horizontal/2D and simpler than the rendered scene: bow trajectories, vertical jumping and detailed environment/appendage collision are not fully identical to client visuals. Long request gaps cap simulation advancement per step while the server also advances the match deadline against wall time.

These are current implementation boundaries, not claims that all possible cheating, network or collision cases have been eliminated.

## 13. Assets and visual maintenance

- In-app logo and web artwork: `public/hydra.svg`.
- Favicon: `public/favicon.ico`.
- Music: `public/Crown_of_the_Fallen_Titan.mp3`, served as a bundled public asset. This repository does not require an R2 music upload path.
- Terrain, trees, rocks, buildings, water, weapons, pickups, hostile creatures and helpers are procedurally constructed in Three.js.
- Keep helper factory registration separate from hostile factory registration. Never add helpers to the hostile list, enemy HP bars or required kills.
- Preserve the existing eight-headed Hydra and three-headed lion models when altering helpers or other hostiles.
- Tie poses/effects to actual impact timing. A visually swinging weapon alone is not proof that authoritative damage occurred.
- Keep desktop/touch control placement distinct, labels readable, view dimensions bounded and temporary effects/resources retired.
- Changing terrain size also requires checking safe-zone radius, minimap scale, world movement bounds, fog, mountains, spawn distribution and supply placement.

## 14. Development, checks and deployment

Use the versions pinned by `pnpm-lock.yaml`. `package.json` lists Vue 3, Three.js 0.187, Vite 8, the Cloudflare Vite plugin and Wrangler. Supported Node versions are declared in `package.json`; Node 24 was used for the SQLite-backed tests.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run the focused automated suite and production build:

```sh
node --test tests/*.test.mjs
pnpm run build
```

| Test file | Coverage |
| --- | --- |
| `tests/balance.test.mjs` | Stat endpoints, range conventions, armour, shield charges and ranked profile |
| `tests/combat.test.mjs` | Targeting, NPC safety, impact timing, gift behaviour, helper lifetime, FIFO and actor contacts |
| `tests/rescue-rewards.test.mjs` | Rescue priorities, replenishment, usernames, daily completion and duplicate claims |
| `tests/helper-models.test.mjs` | Helper roles/models/poses, large arena and heartbeat transport recovery |
| `tests/summon-reliability.test.mjs` | Retained quota after construction failure and deferred ranked summon acknowledgement |

Gameplay checks include strict range boundaries, escaped delayed-hit targets, individual helper damage, shields, rescue behaviour and session/reward handling. Helper silhouettes and attack poses have also been visually inspected. The deployed public bundle was checked. This is not a completed real-account test of every six-hour solo run, all mobile browsers or every paid HVM payout.

For deployment using the already-authorized global Wrangler installation:

```sh
wrangler whoami
pnpm run build
wrangler deploy
```

Vite generates `dist/hydra_bit/wrangler.json` for the Worker and `dist/client` for client assets. Wrangler follows `.wrangler/deploy/config.json`; verify its reported Worker name and bindings before treating the operation as successful. The custom domain is configured in `wrangler.jsonc`; `/auth/*` and `/api/*` run the Worker before SPA asset fallback.

If wallet or earning-guide rules also change, build/deploy those separately from `../balagan-hub/balagan`; the wallet uses `wrangler.game-wallet.json`. Do not assume deploying this game publishes the central wallet or `/earn` page.

After deployment, verify the live page serves the expected asset version. Commit only intended files, use a meaningful message and follow the user's requested push policy. Do not include generated dependency stores, build outputs or secrets in commits. Honor explicit dependency-cleanup instructions after work is complete.

## 15. Change checklist

When changing gameplay, check the relevant client and ranked-server paths together:

- Balance, ranges and shield charges: shared rules, rendered health bars, injured markers, healing, music thresholds and server combat.
- Supplies: shared sequence, pickup amounts, server snapshots, client object retirement and live-pickup cap.
- Helpers: construction, exact names, quota timing, pending acknowledgements, active lifetime, target locking, animation impact and retirement.
- Economy: client milestones, registry timing/day rules, wallet ownership/grants, result retry handling and hub earning copy.
- Arena: geometry, boundaries, spawn radius, safe-zone shading, map bounds, forest/mountain placement and camera visibility.
- Controls: effective installer order, touch/desktop visibility, hold-fire release, auto-run override and HVM no-pause behaviour.

Keep these invariants intact: helpers are allies; unprovoked monsters target NPCs; NPC safety has priority; shield gifts remain FIFO; a lost connection must not silently replace the run UUID; and a client-supplied rank must never be accepted as the ranked result.

## Population, pursuit and solid scenery update — 11 December 2026

- Gun range: **50.6 units**; arrow range: **26.4 units**. Magic remains **81 units**. Out-of-range impacts still do no damage.
- NPC population interpolates from **50** at round 1 to **15** at round 100. The loss threshold is `ceil(NPC count × casualty rate)`, with casualty rate decreasing from **95%** to **50%**. Thus round 1 loses at **48 deaths** and round 100 at **8 deaths**. A round with fewer deaths may finish successfully.
- Hostile pursuit speed is 10% higher. Attack recovery is 3 seconds for beam, 2.5 for fire/tail, 1.9 for other attacks. HP, damage and defence endpoints remain unchanged.
- Mountains, tree trunks and cabins have shared solid footprints in solo and ranked simulation. Avatar, NPCs, hostiles and summoned helpers are constrained outside them; AI steers around the scenery.

Pursuit correction: hostile speed has a 5.8-unit starting floor; chasing continues during attack recovery and most of the wind-up, pausing only around impact. This prevents fleeing NPCs permanently outrunning melee attacks. Weapon fire now emits separate synthesized gunshot, bow release and thunder effects.

## Automatic Balagan sign-in restoration

The Worker supports `/auth/restore`, a proof-bound silent hub authorization check. Existing local sessions bypass another handoff. On first entry per tab, an existing Balagan session signs the game in without a password form. A true guest returns without a forced login. A per-tab marker prevents redirect loops; it contains no credentials. Menus refresh identity after mobile visibility or back/forward restoration. Active games never trigger an automatic navigation. Cookies stay host-scoped, Secure, HttpOnly and SameSite=Lax. Token and gameplay rules are unchanged.

Regression tests cover existing-session bypass, silent guest restoration and explicit proof-bound sign-in. Production checks exercise anonymous redirect chains; authenticated behavior is covered with isolated fixtures rather than real account credentials.
