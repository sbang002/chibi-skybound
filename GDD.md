# One-Page Game Design Document: Chibi Skybound Co-op (Tethered Edition)

**GAME TITLE:**
Chibi Skybound Co-op

**ONE-SENTENCE CONCEPT:**
Guide **Hana** (Spark Mover) and **Ren** (Heavy Anchor)—bound across unseen parallel realms by a live 3D Red String Energy Tether—through 4 Dual-Biome Convergence Chapters (12 sectors & 30 co-op mechanics per chapter) to reunite at the Grand Convergence Temple and ignite the Sky-Loom Summit.

**CORE LOOP:**
Explore & ping (`P` / `1–4`) → Coordinate cross-realm switches & Anchor Slingshots → Chain Harmony Combos (`1.0x–3.0x`) & Harmonic Surges → Slice Resonance Crystals, befriend biome animals & reunite at Sector 12.

**GAME MODES, WIN, AND LOSE CONDITIONS:**
- **🌿 Cozy Co-op Mode (Default):** Zero timer pressure (live stopwatch) and zero heart loss—falls or bumper hits trigger an instant, playful Cozy Respawn so partners can focus on exploration, puzzles, and story beats. Cozy records are tracked separately from Arcade ranks.
- **⏱ Arcade Mode:** Full `28:00–30:00` countdown clock, `5` shared hearts, and Arcade Star Quota (`55%` of chapter stars, with bidirectional Sector 11 ⇄ 12 Convergence Portals + Sector 12 bonus star clusters).
- **Goal:** Traverse asymmetric parallel biomes across 12 escalating sectors, solve 30 distinct interactive co-op mechanics per chapter (`360-Puzzle Codex`), unlock the Grand Convergence Portals, and reunite both partners on the Summit Goal Pads.
- **Win:** Stand both Hana and Ren on their Summit Goal Pads (meeting the Star Quota in Arcade Mode) to earn `S+ / S / A / B / C` Rank, Sector Split PBs, and isolated Cozy/Arcade Best Scores.
- **Lose (Arcade Mode):** Lose all 5 shared hearts (void falls or bumper slams not saved by Tether Rescue) **or** let the countdown hit `0:00.0` (with optional `-45s` Sector Checkpoint Resume).

**ASYMMETRIC ROLES, RED STRING TETHER & HARMONY SYNERGY:**
- **🎀 Hana (Spark / Mover):** Agile traversal + `F` **Slingshot Air-Dash** (becomes a **Super Slingshot** whenever Ren is Anchored, sending a Spark Surge speed buff down the Red String).
- **⚓ Ren (Anchor / Guardian):** `F` / `/` **Heavy Anchor Stance** (locks against ice/wind/bumpers, overcharges the tether, doubles Crystal charge speed, shields Hana from Desert gusts, and emits an **Anchor Slam Shockwave** shattering cracked boulders & stunning bumpers).
- **Live 3D Red String Energy Tether (`G` / `'` Rescue & Tug):**
  - **Beam Slice:** Stretch the tether across floating **Resonance Crystals** (`+15–20s` bonus time & `+350` score; Sector 12 crystals also award `+3★`) or **stun patrolling bumpers** for `3.8s` when Charged!
  - **Clutch Rescue (`G` / `'`):** Reel a falling partner back to their last safe ledge mid-air (`6s` cooldown) to save a Heart, trigger an Ice Tether-Snap when Ren is Anchored, or playfully tug the string.
  - **Harmony Combo (`1.0x–3.0x`) & Harmonic Surge:** Chaining co-op synergies (Super Slingshot, Clutch Rescue, Synchronized High-Five, Crystal Slice, Bumper Stun, Animal Blessing, Bonus Shrines) fills the Resonance meter (`8s` decay) and triggers **Harmonic Surge 3.0x** (`7.5s` speed, jump, dash-CD, and crystal-charge boost + golden tether aura).
  - **3D Co-op Pings & Sync Countdown (`P` / `1–4` / Middle-Click / Gamepad `RB`):** Drop glowing 3D world beacons (`1` Look Here, `2` Anchor Now, `3` Sync 3-2-1 Countdown, `4` Need Help) with distinct chimes, auto-PiP peek, and WebRTC sync.
  - **Non-Blocking Story Beats (`#story-pill`):** Chapter prologues, key sector arrivals (Sectors 1, 4, 6, 9, 12), Summit epilogues, and reactive co-op banter between Hana, Ren, and the Sky-Loom.

**4 DUAL-BIOME CONVERGENCE CHAPTERS (12 SECTORS · 30 MECHANICS EACH):**
1. **Forest ⇄ Desert → Oasis:** Hana climbs Blossom Gorge while Ren braves Sunstone Solar Wind Gusts before uniting at the Oasis Temple (`30:00`, `110★`).
2. **Arctic ⇄ Ocean → Reef:** Hana masters slippery Glacier ledges while Ren rides Coral Tidal Updrafts toward the Reef Convergence Temple (`30:00`, `110★`).
3. **Desert ⇄ Arctic → Frost:** Hana races Desert Wind Gales while Ren anchors frozen spires to converge inside the Frost Sanctuary (`29:00`, `110★`).
4. **Forest ⇄ Ocean → Sky:** Hana weaves through Emerald Canopy while Ren vaults Coral Updrafts for the final Desert Sky-Loom Ascent (`28:00`, `110★`).

**CONTROLS (KEYBOARD, TOUCH & DUAL GAMEPAD):**
- **Solo Swap:** `WASD` move, `Space` 2x jump, `Shift` run, `Tab`/`C` switch Hana/Ren, `F` Role Ability (Dash/Anchor), `G` Tether Rescue/Snap, `T` Interact/Pet Animal/Rotate Mirror, `H` Wave/High-Five Emote, `P` / `1–4` / Middle-Click 3D Ping, `V` Hold Partner Peek (PiP), `Q`/`E` or Drag camera, `R` restart.
- **2P Local:** Hana (`WASD`, `Space`, `LShift`, `F` Dash, `G` Rescue, `T` Interact, `H` Wave, `P`/`1–4` Ping); Ren (`Arrows`, `Enter`/`Numpad0` Jump, `RShift` Run, `/` Anchor, `'` Rescue, `,` Interact, `.` Wave).
- **Online 2P (WebRTC PeerJS):** Host as Hana (`?room=XXXX`), Partner joins as Ren (`WASD` + `Space` + `F` + `G` + `T` + `H` + `P`/`1–4` + `V`), with realm-partitioned crate authority, ping/emote/win/mode sync, and multi-STUN ICE fallback.
- **Dual HTML5 Gamepads:** Pad 0 controls Active/Hana, Pad 1 controls Ren (L-Stick move, R-Stick camera, `A` Jump, `X`/`RT` Dash/Anchor, `Y`/`LB` Rescue, `B` Wave/Interact, `RB` 3D Ping, `Select` Partner Peek, `Start` Menu).
- **Global HUD & Display Toggles:** `Esc` HUD Settings Drawer (closes Online modal first), `L` Shading (`Cel Lit`/`Unlit`), `O` Ink Outlines, `M` Audio Mute.

**WON'T HAVE THIS TIME (SCOPE PARKING LOT):**
- Full cinematic cutscenes, branching dialogue trees, cosmetic shops, custom level editor, or backend user accounts/global leaderboards.

**"DONE" MEANS (FINISH LINE CHECKLIST):**
- [x] Title screen with Cozy/Arcade toggle, isolated mode rank badges (`S+`–`C`), and Dual-Biome Chapter selector
- [x] Live 3D Red String Energy Tether, Asymmetric Roles (Hana Spark / Ren Anchor), 30 Co-op Mechanics/Chapter, & Harmony Synergy Surge
- [x] 3D Co-op Pings (`1–4` + 3-2-1 Sync Countdown), Dual HTML5 Gamepad support, & non-blocking Hana/Ren Story Beats
- [x] Zero-overlap desktop/mobile HUD, grounded sculpted props, ACES-balanced desert/biome shaders, & zero-GC WebGL skinning
- [x] Procedural Web Audio SFX + master compressor + pentatonic biome music bed
- [x] Shareable live build on GitHub Pages + independent static integrity & Playwright QA gates
