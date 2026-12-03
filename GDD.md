# One-Page Game Design Document: Chibi Skybound Co-op (Tethered Edition)

**GAME TITLE:**
Chibi Skybound Co-op

**ONE-SENTENCE CONCEPT:**
Guide Girl (Mover) and Boy (Anchor)—bound by a live 3D Energy Tether—across asymmetric sky-island biomes to slice Resonance Crystals, stun hazards, collect the Star Quota, and reunite at the Summit before time runs out.

**CORE LOOP:**
Read & coordinate → Anchor & slingshot → Slice crystals / stun hazards → Rescue & advance.

**GOAL, WIN, AND LOSE CONDITIONS:**
- **Goal:** Use asymmetric partner roles and the live Energy Tether to traverse parallel lanes, unlock co-op bridges/gates/lifts, hit the biome's Star Quota, and reunite at the Summit Plaza.
- **Win:** Collect the biome's Star Quota (10–12 of 16) and stand both Girl and Boy on their Summit Goal Pads before `0:00.0`.
- **Lose:** Lose all 3 shared hearts (void falls or bumper slams not saved by Tether Rescue) **or** let the countdown hit `0:00.0`.

**ASYMMETRIC ROLES & ENERGY TETHER:**
- **Girl (Spark / Mover):** Agile movement + `F` **Slingshot Air-Dash** (becomes a **Super Slingshot** whenever Boy is Anchored).
- **Boy (Anchor / Guardian):** `F` **Heavy Anchor Stance** (locks against ice/wind/bumpers, overcharges the tether, doubles Crystal charge speed, shields Girl from Desert gusts).
- **Live Energy Tether (`G` Rescue / Beam Slice):**
  - **Beam Slice:** Align across the chasm so the tether slices floating **Resonance Crystals** (`+8–10s` bonus time & `+300` score) or **stuns sweeping bumpers** for `3.8s` when Charged!
  - **Clutch Rescue (`G`):** Reel a falling partner back to their last safe ledge mid-air (`6s` cooldown) to save a Heart.
  - **Elastic Stretch Limit (`27.5m`):** Soft elastic pull-back warns players to advance together rather than abandoning each other.

**BIOME SIGNATURE MECHANICS ("USE IT, MASTER IT, TOSS IT"):**
1. **Forest Canopy:** Safe onboarding Resonance Crystal + Slingshot/Anchor mastery (`1:50`, `10★`).
2. **Sunlit Desert:** Periodic **Solar Wind Gusts**—Boy's Anchor shields both partners via the tether (`1:45`, `11★`).
3. **Arctic Glacier:** Slippery glacier ice—Boy's Anchor brakes instantly and lets Girl Tether-Snap (`G`) out of slides (`1:40`, `11★`).
4. **Tropical Ocean:** **Tidal Updrafts** + dual counter-phased Summit Sweepers (stunnable via Charged Tether) (`1:35`, `12★`).

**CONTROLS:**
- **Solo Swap:** `WASD` move, `Space` 2x jump, `Shift` run, `Tab`/`C` switch, `F` Role Ability (Dash/Anchor), `G` Tether Rescue, `Q`/`E` or Drag camera, `R` restart.
- **2P Local:** Girl (`WASD`, `Space`, `LShift`, `F` Dash, `G` Rescue); Boy (`Arrows`, `Enter`, `RShift`, `/` Anchor, `'` Rescue).
- **Online 2P:** Host as Girl (`?room=XXXX`), Partner joins as Boy via WebRTC (`WASD` + `Space` + `F` + `G`).

**WON'T HAVE THIS TIME (SCOPE PARKING LOT):**
- Story cutscenes, dialogue trees, character shops, custom level editor, or backend accounts/leaderboards.

**"DONE" MEANS (FINISH LINE CHECKLIST):**
- [x] Title screen with mode & biome mechanic preview
- [x] Live 3D Energy Tether, Asymmetric Roles (Spark/Anchor), Resonance Crystals & Bumper Stun
- [x] Biome-unique twists across all 4 biomes + safe onboarding crystal
- [x] Clear Win (Score/Rank/Best) and Lose screens + Clutch Tether Rescue
- [x] Procedural Web Audio SFX for tether, anchor, dash, stun, wind, win, and lose
- [x] Shareable live build on GitHub Pages + live Preview panel
