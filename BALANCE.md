# Hydra progression

Solo stats interpolate linearly from round 1 to 100 and clamp after 100. All specified health, armour, attack and shield endpoints are in `src/game/balance.mjs`, shared with ranked authority.

Design ranges: 10 reference pixels = 1 world metre, independent of screen size or zoom. Monster ranges are measured from their collision surface to the target collision surface. Gun and arrows stop travelling at their range; magic checks its range before damage. Ranked uses the same range scale. These are maximum attack ranges: melee actors still approach physical striking distance before starting their attack animation; flame and beam attacks begin at range.

Armour uses `attack * 500 / (500 + armour)` so armour never makes a creature immune. Shields absorb flat damage for 25 gold / 19 silver / 12 copper successful attacks, including the final charge. Misses do not consume charges. FIFO inventory is preserved; broken equipment disappears.

Player HP 1,000 to 100,000; NPC HP 2,000 to 3,300. NPC population 50 to 15. Loss occurs at ceil(population * percentage), 95% to 50% (48th / 8th deaths at the endpoints).

Implementation defaults for unspecified endpoints: solo duration 180 to 300 seconds; monster speed 1 to 1.5 times its species speed; NPC speed 1 to 1.35 times its base movement. HVM remains 10 minutes and chooses one shared difficulty profile uniformly from levels 50 through 100. Healing restores 50% NPC max HP / 30% player max HP, capped at max. Myth helper damage scales with level; its 72-second lifetime is unchanged.

Economy unchanged: solo free, 10 tokens per 35 cleared rounds, maximum 35 active solo games; HVM entry 15, first 20, second/third 15. Reward elapsed-time checks account for the longer solo rounds.

## Rescue and rewards update
NPC retreat always prioritizes entering the safe zone; only blocker avoidance adds a lateral detour outside it. Inside, threat repulsion and local separation disperse crowds. Monsters retain one living NPC target until provoked by the player. Nearby NPCs within 1.5 metres share a strike.

Solo starts with 24 bullet caches, 20 arrow caches and 24 shields, plus healing. Each bullet cache gives 30 rounds, each arrow cache 14 arrows. Three supplies replenish every five seconds near the player inside the safe boundary, capped at 110 live pickups. Ranked starts with 90 supplies and uses the same replenishment.

Rewards: +10 at 35 cleared rounds, +10 at 70, +15 at 100. A full solo run earns 35 tokens. Failed attempts can restart, but an account can complete only one 100-round run per hub day (00:05 UTC+3 reset). Rewards bind to the account that started the run and existing wallet entry; retries are idempotent. Authenticated usernames appear in results.

## Myth helpers and arena
The three allies are shown as dragon (blue wingless Chinese dragon; ice rain and wind), daemon (winged human-faced sphinx; rears and strikes with both forelimbs), and giant (molten humanoid; flaming sword sweep). They remain allies without enemy HP and last 72 active seconds. Models share geometry/materials and use instancing for scales, feathers and flames. Expiration releases per-instance resources.

Solo spends quota only after model construction succeeds. Ranked commands remain pending until authority acknowledges them; a summon received just before quota becomes ready is deferred rather than discarded. Ranked helper positions, lifetimes and strike events follow the authoritative state.

Auto-run has a dedicated visible toggle in desktop and touch layouts plus Z. The terrain is 720 by 720 world units and the initial safe radius is 240, shrinking to 32 in solo / 35 in ranked. Outer ground is shaded as storm territory as the boundary contracts. Heartbeat retries retain the original session ID and provide reconnect feedback; transient network closures can still occur outside the application.

## Revised combat ranges and helper damage
Authoritative world-unit ranges: gun 23, arrow 12, magic 81; dinosaur tail 10, dinosaur beam 45, Hydra bite 15, chimera fire 10, lion claws 5, cyclops hammer 11. Body-surface offsets remain part of monster reach. A queued or splash attack cannot damage an out-of-range victim at impact. Player projectile travel includes the muzzle offset.

Raw per-helper attacks now interpolate independently from round 1 to 100: daemon 190–730, giant 240–960, dragon 700–1,240. Monster armour still applies. These replace the old common 45–450 value.

Helpers have no shooting-distance cap. They pursue their locked monster to body contact, attack until it dies, then pursue the next monster. Catch-up speed is at least 14 units/second or the monster speed plus 7. Physical contact is required at impact; 72 active seconds is unchanged.

Gun and arrow now reach 50.6 and 26.4 world units (2.2 times the preceding ranges); magic stays at 81. Pursuit is 10% faster; attack cooldowns are 3s beam, 2.5s fire/tail, 1.9s other. Shared solid scenery blocks every actor in both modes.
