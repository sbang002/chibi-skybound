# One-Page Game Design Document: Chibi Skybound Co-op

**GAME TITLE:**
Chibi Skybound Co-op

**ONE-SENTENCE CONCEPT:**
Guide Girl and Boy across parallel sky-island courses to collect stars and activate co-op unlocks before time runs out while surviving hazards with 3 shared hearts.

**CORE LOOP:**
Jump, unlock, collect, survive, repeat.

**GOAL, WIN, AND LOSE CONDITIONS:**
- **Goal:** Navigate both characters along their separate sky-island lanes, unlock each other's bridges/gates/lifts, gather the biome's Star Quota, and reunite at the Summit Plaza.
- **Win:** Collect at least the biome's required stars (10–12 of 16) and stand both Girl and Boy on their Summit Goal Pads before the countdown reaches `0:00.0`.
- **Lose:** Lose all 3 shared team hearts (from void falls or sweeping hazard bumpers) **or** let the countdown timer reach `0:00.0`.

**CONTROLS:**
- **Solo Swap:** `WASD` move, `Space` jump / double-jump, `Shift` sprint, `Tab` / `C` switch Girl/Boy, `Drag` or `Q`/`E` orbit camera, `R` restart biome, `F` emote.
- **2P Local:** Girl (`WASD` + `Space` + `LShift`), Boy (`Arrows` + `Enter` + `RShift`).
- **Online 2P:** Host as Girl (`?room=XXXX` link), Partner joins as Boy via WebRTC.
- **Touch:** Virtual joystick + `JUMP`, `RUN`, `SWAP` buttons.

**MUST-HAVES (MVP):**
- Title screen with clear rules, mode picker, and biome selection.
- Tight 3D platforming with anti-cheese physics (cannot skip locked gates, lifts, or retracted drawbridges).
- 4 interlocking co-op unlocks per biome (levers, pressure plates, drawbridges, lifts, energy gates).
- Active stakes: 3 shared hearts, damaging sweeping bumpers with knockback & i-frames, fast crumbling ledges, Star Quota summit lock, and countdown timer.
- Clear Win screen (Score, S/A/B/C Rank, local Best) and Lose screen (cause of failure + instant Retry).
- Procedural Web Audio SFX (jump, bounce, crumble, hurt, low-time tick, unlock, win, lose).

**SHOULD-HAVES & COULD-HAVES:**
- Persistent per-biome Best Rank & Score in `localStorage`.
- Screen shake, red hazard flash, and low-time HUD pulse for instant feedback.
- Unlit / 3-Point Lit toggle (`L`) and Inverted-Hull Ink Outline toggle (`O`).
- Online 2P WebRTC co-op sync for hearts, timer, and fail/win states.

**WON'T HAVE THIS TIME (SCOPE PARKING LOT):**
- Story cutscenes, dialogue trees, or lore codex.
- Extra playable characters, cosmetics shop, or upgrade skill trees.
- Custom level editor or procedural infinite mode.
- Backend database / global online leaderboards or user accounts.
- Boss fights or combat/weapon systems.

**LOOK AND SOUND:**
Bright chibi anime style (unlit flat-shaded albedo with crisp black ink outlines) set against four distinct sky palettes (Forest Canopy, Sunlit Desert, Arctic Glacier, Tropical Ocean), paired with snappy procedural Web Audio chiptune/synth SFX.

**INSPIRATION:**
*Fireboy & Watergirl* (parallel co-op unlocks), *Super Mario 3D World* (tight 3D sky-platforming & star goals), *Fall Guys* (readable sweeping bumpers and crumbling tiles).

**TARGET AUDIENCE (WHO IT'S FOR):**
Solo arcade-platformer players and casual 2-player co-op partners looking for a tense, replayable 2-minute skill challenge right in the browser.

**"DONE" MEANS (FINISH LINE CHECKLIST):**
- [x] Title screen
- [x] Functional core gameplay loop (with tuned challenge across all 4 biomes)
- [x] Clear win and lose states/screens
- [x] Basic sound effects (including damage, crumble, countdown warning, and game over)
- [x] Score, rank, and progress tracking mechanism (hearts, timer, star quota, local Best)
- [x] Shareable, playable build live on GitHub Pages

**MILESTONES:**
- **M1 (Shipped):** Core 44-bone WebGL2 renderer, 4 biomes, 20 prefabs, Online 2P, live GitHub Pages deployment.
- **M2 (Current Upgrade):** One-Page GDD pass — Title screen, 3 Shared Hearts, Countdown Timer, Star Quota lock, Lose screen, Score/Rank tracking, and anti-cheese physics/hazard tuning.
- **M3 (Playtest & Tune):** Gather real player completion rates & timings across Biomes 1–4 and calibrate par timers/quotas.
