# Chibi Skybound Co-op — Ruthless 2-Player Co-op Market & Design Benchmark Dossier

**Author:** Nora — Pod 2 (Iron Gate, Co-op Benchmark Analyst & Standards Enforcer)  
**Sprint / Wave:** Sprint 01 — Wave 1  
**Audit Date:** December 2026  
**Audited Codebase:** `/home/antigravity/sbang002/chibi-skybound` (`game.js` 8,476 LOC, `index.html` 469 LOC, `GDD.md` 46 LOC, `assets/`, `ChibiSkyboundUnity/`)  
**Quantitative Companion Matrix:** [`benchmark_scores.csv`](/home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/benchmark_scores.csv)

---

## Executive Verdict

**Current Overall Score: `3.9 / 10`** (vs. **`8.1 / 10`** 9-game market benchmark average; **`9.3 / 10`** Top-3 flagship average; **`7.7 / 10`** Sprint 01–03 target bar — **`-3.8` gap to ship**).

*Chibi Skybound Co-op* has **three genuinely strong, defensible assets**:
1. **Zero-install browser WebRTC `?room=XXXX` Friend's Pass** — removes the single biggest conversion killer in 2P co-op (launcher/purchase friction that crippled *Unravel Two*).
2. **Expressive custom sculpted 44-bone chibi heroes** (`38.8K` / `37.0K` verts with GPU skinning and inverted-hull ink outlines) plus a **high-concept visual hook** (*Red String of Fate* uniting two worlds).
3. **Solid core platforming & asymmetric role bones** (coyote time, jump buffer, hitstop, FOV kick, Girl Slingshot Dash + Boy Heavy Anchor Slam, Cozy Co-op default).

**However, the game is currently sabotaging its own premise.** By stuffing **all 30 mostly-solo mechanics** into **12-sector (~1,100m) marathon corridors** that keep players **separated for 92% of each chapter (11 of 12 sectors)** with **zero story**, **zero gamepad support**, **zero 3D ping/countdown tools**, and **4 verified Online 2P netcode desync bugs**, the game delivers an exhausting parallel single-player errand loop instead of a joyful 2-player co-op adventure.

If shipped in its current structure, *Chibi Skybound* would suffer the exact retention collapse seen in mediocre co-op clones (high early bounce, sharp late-game repetition complaints, broken online trust). Below is the verified market evidence, code-grounded tear-down, and binary **GO / CONDITIONAL / KILL** directive.

---

## 1. Verified 2-Player Co-op Market Benchmark Table

All figures verified via live Steam Store pages, SteamDB charts, HowLongToBeat, publisher press releases, and market trackers (accessed December 2026).

| Game (Studio / Year) | Steam Reviews (All-Lang / English) | Copies Sold / Players & Steam All-Time Peak (SteamDB) | HowLongToBeat (Main / Main+ / 100% / Co-op) | US Price & Co-op Model | Metacritic | Core Success Pillars & Verified Player Criticism |
|---|---|---|---|---|---|---|
| **It Takes Two** (Hazelight / EA, 2021) | **95% Overwhelmingly Positive** (277,507 total; 224,042 Steam purchasers; 95% of 48,958 EN) [1] | **30M+ copies sold** (Apr 2026) [2][3]; **71,039** Steam peak (Dec 2024) [4] | **13h** / **14h** / **16.5h** (**14.5h** Co-op avg; **2.7%** retirement) [5] | **$39.99** + Free **Friend's Pass** (1 copy = 2P), Forced Split-Screen (Couch + Online) [1] | **89** [1] | **Wins:** Zero-repetition mechanic cadence, constant split-screen awareness, heartfelt relationship arc, 25 hidden 1v1 minigames, zero fail-state stress. **Critique:** Low replayability beyond role-swap; minor EA App friction; motion-sickness section (kaleidoscope) lacks skip [1][6]. |
| **Split Fiction** (Hazelight / EA, 2025) | **97% Overwhelmingly Positive** (~80.4K–130.1K total; 96% of 24,424 EN; 95.51% SteamDB) [7][8][9] | **7M+ copies sold** (Apr 2026; 1M in 48h, 2M in 1wk) [2][10]; **259,003** Steam peak (Mar 2025) [10] | **13.5h** / **15h** / **16h** (**1.4%** retirement — lowest in genre) [11] | **$49.99** + Free **Cross-Platform Friend's Pass** (PC/PS5/Xbox/Switch 2), Couch + Online Split-Screen [7][10] | **91** [12] | **Wins:** Best of Steam 2025 *Controller: Platinum* [8]; wild sci-fi/fantasy genre shifts every 20 min; seamless crossplay Friend's Pass; optional Side Stories. **Critique:** Plot/characters slightly more formulaic than *It Takes Two*; linear replayability [12][13]. |
| **Portal 2** (Valve, 2011) | **98% Overwhelmingly Positive** (470,938 total; 393,929 Steam purchasers; **#1 highest-rated Steam game** at 97.75%) [14][15] | **4M+ confirmed** (2012; 10M+ lifetime est.) [16][17]; **98,460** Steam peak (Apr 2011) [18] | **8.5h** SP / **14h** Main+ / **23h** 100%; **11h** Co-op avg (**8h** median; ~6h base + infinite Workshop; **2.0%** retirement) [19] | **$9.99**, Couch Split-Screen + Online + **Steam Workshop** map editor [14] | **95** [14] | **Wins:** Dedicated Calibration tutorial; **3D surface Ping + 3-2-1 Sync Countdown + Partner PiP** [20]; 6 deeply combinatorial tools; iconic GLaDOS writing delivered *between* puzzles [21]; infinite UGC. **Critique:** No Friend's Pass; loading screens between chambers; public matchmaking retired Dec 2026 [14]. |
| **Unravel Two** (Coldwood / EA, 2018) | **78% Mostly Positive** (9,440 total; 7,709 Steam purchasers; **74% of 2,934 EN**) [22] | **~144K+ Steam est.** (2018 console/Origin, 2020 Steam) [23]; **951** Steam peak (Nov 2022) [24] | **5h** / **7.5h** / **13.5h** (**3.2%** retirement) [25] | **$19.99**, Local Couch Co-op + Steam Remote Play Together (**NO native online co-op**) [22] | **76** [22] | **Wins:** Stunning Scandinavian lighting/music; tactile physical yarn pendulum/belaying/bridge puzzles; seamless solo/2P swap; 20 hard bonus challenges. **Critique (WARNING FOR US):** Destroyed in Steam reviews by **EA App/Origin launch failures**, **no native online co-op** (Remote Play breaks into single-character control), and blurry background story [22]. |
| **Overcooked! 2** (Ghost Town / Team17, 2018) | **90% Very Positive** (85,882 total; 63,062 Steam purchasers; 93% of 14,768 EN) [26] | **~9.8M cross-platform est.** (franchise hit **100M chefs** Aug 2026) [26][27]; **17,356** Steam peak (Dec 2025) [28] | **7h** / **12h** / **26h** (**13.5h** Co-op avg; **5.8%** retirement) [29] | **$24.99**, 1–4P Couch + Online + PvP + Steam Deck Verified [26] | **81** [26] | **Wins:** Zero-text visual clarity (recipe cards); throw mechanic sparks constant cross-kitchen synergy; punchy 3–4 min rounds; deep 4-star/DLC/Kevin replayability. **Critique:** Unfriendly solo; chaotic difficulty spikes on dynamic water/shifting kitchens; occasional online lag [26]. |
| **We Were Here Forever** (Total Mayhem Games, 2022) | **90% Very Positive** (19,327 total; 16,548 Steam purchasers; 93% of 5,965 EN) [30] | **~888K Steam est.** [31]; **We Were Here series >25M players** worldwide (Oct 2026) [32]; **8,390** Steam peak (May 2022) [33] | **10.5–11.5h** Co-op (**10h 41m** PC Main / **14h 20m** 100%; **1.6%** retirement) [34] | **$17.99**, Mandatory 2P Online + Crossplay + Mic (series uses free *We Were Here* entry funnel = 10M downloads) [30][32] | **76** [30] | **Wins:** Gold standard for **separated unseen-realm co-op** — Player A holds clues/maps that Player B must act on via diegetic walkie-talkies; rich Castle Rock lore; role-swap replayability. **Critique:** In-game VOIP glitches drive players to Discord; late-game puzzle opacity causes frustration spikes [30]. |
| **Biped** (NEXT Studios, 2020) | **85% Very Positive** (11,804 total; 9,223 Steam purchasers; 89% of 1,784 EN) [35] | **~184K–505K Steam est.** (~349K median) [36]; **4,961** Steam peak (Oct 2025) [37] | **3h** / **5h** / **10.5h** (**5h** Co-op avg; **2.7%** retirement) [38] | **$14.99**, 1–2P Couch + Online + Crossplay + **Steam Workshop** + Cosmetics [35] | **74** [35] | **Wins:** Immediate comedic physicality (2-stick leg control); bright clean biomes; collectible hat shop & Workshop editor; mouse-only accessibility. **Critique:** Very short main run (3h); **second half turns repetitive**; poorly tuned boat physics universally hated [35]. |
| **Bread & Fred** (SandCastles / Apogee, 2023) | **77% Mostly Positive** (5,277 total; 78% of 2,087 EN; **Recent Mixed 46%**) [39][40] | **500K+ copies sold** cross-platform (Jul 2026) [41]; **916** Steam peak (Jul 2023; Demo peaked **1,632**) [42] | **4.5h** / **5.5h** / **8h** (**5.3%** retirement) [43] | **$14.99** + Free Demo, 2P Local/Online + Assist Checkpoints [39] | **80** [41] | **Wins:** Viral Twitch/clip-friendly **tethered rope pendulum & anchor-belay** loop; tight 2D precision feel; built-in **3-2-1 jump countdown**; free demo drove wishlist funnel. **Critique:** Late-game level design **recycles earlier mechanics**; unforgiving falls alienate casual duos unless assist checkpoints are toggled [39]. |
| **Chained Together** (Anegar Games / Secret Mode, 2024) | **90% Very Positive** (65,910 total; 55,990 Steam purchasers; 90% of 20,858 EN) [44] | **10M+ copies sold on Steam** (Jun 2026; Gamalytic est. 11.7M) [45][46]; **94,480** Steam peak (Jun 2024) [47] | **5h** / **7.5h** / **10h** (**8.9%** retirement) [48] | **$4.99**, 1–4P Local/Online + **Beginner/Normal/Lava** + **2v2 Race** + Leaderboards [44] | **N/A** | **Wins:** Impulse **$4.99** price; **100% live simulated chain physics** wrapping around geometry every second; Beginner checkpoints vs. hardcore Lava + leaderboards; massive streamer/YouTube virality. **Critique:** Asset-pack UE5 visuals, floaty jumps, high-ping jitter, Steam Deck unsupported [44]. |

### Five Hard Market Laws Extracted from the Data
1. **The Friction Tax Kills Great Games (*Unravel Two* vs. Hazelight):** *Unravel Two* has 9/10 visuals and charming tethered co-op, yet peaked at **951 players** with **74% English reviews** because of launcher friction and missing native online co-op [22][24]. Hazelight's **Friend's Pass** drove **37M+ combined sales** across *It Takes Two* (30M) and *Split Fiction* (7M) [2]. *Chibi Skybound*'s browser `?room=XXXX` URL is a massive unfair advantage — **if netcode is bulletproof**.
2. **Tether Physics Must Be LIVE Every Second (*Chained Together* = 10M+ sold, *Bread & Fred* = 500K+ sold):** Players buy tethered platformers for **real-time physical interdependence** (pendulum swings, belaying, catching falls, wrapping around pillars) [41][45]. Hiding the tether for 92% of each chapter destroys our genre's highest-ROI viral hook.
3. **Separated Realms Require Information Asymmetry (*We Were Here Forever* = 25M+ series players):** When two players cannot see each other, puzzles MUST split *knowledge* and *action* (Player A sees the symbol/path, Player B executes it) [30][32]. Running two independent solo puzzles in separate rooms is not co-op; it is parallel homework.
4. **Deep Combinatorial Toybox > Bloated Checklist (*Portal 2* = 98% / #1 Steam vs. *Biped* / *Bread & Fred* late-game fatigue):** *Portal 2* achieves eternal acclaim with **~6 core interactive mechanics** that combine deeply plus a **3D surface Ping + 3-2-1 Countdown** [14][20]. *Biped* and *Bread & Fred* lose player sentiment specifically when levels start recycling mechanics [35][39].
5. **Controller Support Is Non-Negotiable:** *Split Fiction* won **Best of Steam 2025: Controller: Platinum** [8]; *It Takes Two*, *Overcooked! 2*, *Unravel Two*, and *Biped* are predominantly played on dual controllers. Keyboard-only 2P co-op locks out the majority of couples, siblings, and couch-co-op duos.

---

## 2. Quantitative Pillar Comparison Summary (0–10 Scale)

*(Full 9-game × 8-pillar CSV stored in [`benchmark_scores.csv`](/home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/benchmark_scores.csv).)*

| Pillar | 9-Game Bench Avg | Top-3 Leaders Avg | **Chibi Skybound Current** | **Sprint 01–03 Target** | Gap vs. Bench | Gap vs. Target | Priority Tier |
|---|---:|---:|---:|---:|---:|---:|---|
| **Story_Narrative** | 6.6 | 8.8 | **1.5** | 7.2 | **-5.1** | **-5.7** | **P0_CRITICAL** |
| **Length_Pacing** | 8.2 | 9.4 | **3.4** | 7.8 | **-4.8** | **-4.4** | **P0_CRITICAL** |
| **Coop_Communication_Netcode** | 8.4 | 9.6 | **4.4** | 8.4 | **-4.0** | **-4.0** | **P0_CRITICAL** |
| **UI_UX** | 8.2 | 9.3 | **4.2** | 7.8 | **-4.0** | **-3.6** | **P0_CRITICAL** |
| **Gameplay_Feel** | 8.7 | 9.7 | **4.8** | 8.2 | **-3.9** | **-3.4** | **P0_CRITICAL** |
| **Depth_Replayability** | 8.1 | 9.2 | **3.6** | 7.4 | **-4.5** | **-3.8** | **P1_HIGH** |
| **Environment** | 8.4 | 9.5 | **4.5** | 7.5 | **-3.9** | **-3.0** | **P1_HIGH** |
| **Graphics** | 8.0 | 9.3 | **4.8** | 7.5 | **-3.2** | **-2.7** | **P1_HIGH** |
| **OVERALL AVERAGE** | **8.1** | **9.3** | **3.9** | **7.7** | **-4.2** | **-3.8** | **P0_CRITICAL** |

---

## 3. Code-Grounded Pillar-by-Pillar Tear-Down of `chibi-skybound`

### Pillar 1: Graphics — **4.8 / 10** *(Bench Avg: 8.0 | Target: 7.5 | Gap: -2.7 | P1_HIGH)*
* **What Actually Works:**
  * Zero-dependency custom WebGL2 pipeline with 4 dedicated GLSL shaders (`skyProg`, `chibiProg`, `worldProg`, `propProg`, `game.js:111-379`).
  * Impressive sculpted hero characters (`assets/meta.json`: Girl `38,796` verts / `195,819` indices; Boy `36,951` verts / `180,948` indices) with 44-bone GPU skinning, quaternion cross-fading (`blendDur: 0.14`, `game.js:561`), mipmapped anisotropic WebP textures (`141KB` each), ACES filmic tonemapping (`game.js:182-185`), and inverted-hull ink outlines (`game.js:164, 6903-6910`).
  * 12 sculpted chibi world assets (`assets/world/world_meta.json`: ~5K–6K verts each across 4 landmarks, 4 animals, 4 obstacles) and world-space painterly dappling/strata in `worldProg` (`game.js:267-279`).
* **Where It Falls Drastically Below Standard:**
  * **Flat unlit default (`game.js:3113`):** `let shadingMode = "unlit"` strips out 3-point lighting, specular, Fresnel, and ACES tonemapping on launch unless players manually press `L` or open the menu!
  * **Zero real-time shadows / AO / post-processing:** Only flat unlit circular blob shadows (`PREFABS.shadow`) under characters, critters, and bumpers (`game.js:7650+`). Zero directional shadow maps from cliffs, trees, or 2nd-story overhangs; zero bloom on emissive crystals, lasers, portals, or the Red String; zero animated water shader in Ocean biome (flat vertex-colored `trap_ocean` box).
  * **Art-style clash:** **91 procedural primitive prefabs** (`game.js:611-1560`) built from raw `addBox`/`addTaperedBox`/`addCylinder`/`addSphere` with flat vertex colors sit directly next to 38k-vert textured chibi heroes, making the world look like an untextured greybox prototype.
  * **Starved character animation library:** `assets/girl_anims.json.gz` and `boy_anims.json.gz` contain only **6 clips** (`Idle`, `Walk`, `Run`, `Jump`, `Fall`, `Action`). There are no dedicated animations for Slingshot Dash, Heavy Anchor plant, Crate Pushing, Petting, High-Five, or Tether Pulling — everything relies on `squashY`/`squashXZ` scaling and `flipAngle` flips (`game.js:7993-8004`).

### Pillar 2: UI / UX — **4.2 / 10** *(Bench Avg: 8.2 | Target: 7.8 | Gap: -3.6 | P0_CRITICAL)*
* **What Actually Works:**
  * Zero-dependency inline CSS (`index.html:8-154`), responsive mobile touch joystick + 5 buttons (`index.html:452-463`), collapsible `Esc` drawer (`#hud-drawer`), Cozy Co-op default toggle, and live PiP Partner Peek (`Hold V` + auto-pop on partner unlock/emote/fall, `game.js:8050-8070`).
  * Context-aware clickable prompt pill (`#critter-prompt-wrap`, `game.js:4397-4462`).
* **Where It Falls Drastically Below Standard:**
  * **ZERO Gamepad / Controller Support:** A full-repo audit confirms `navigator.getGamepads` is completely absent in `game.js` (and Unity scripts). This is a fatal UX failure in a genre where *Split Fiction* earned Steam's Controller Platinum award [8] and *It Takes Two* / *Overcooked! 2* are overwhelmingly controller-driven.
  * **Broken/Cramped 2P Local Keyboard UX:** 2P local shares one keyboard (`WASD + Space + LShift + F + G + E + T` vs. `Arrows + Enter + RShift + / + ' + ,`, `game.js:4491-4515`), prone to keyboard ghosting, and **Boy has NO `Emote / Wave / High-Five` keybinding in 2P Local** (`KeyE` only calls `triggerEmote(chars.girl)` at `game.js:4507-4508`!).
  * **Text & HUD Overload:** Simultaneously renders top-left 6-stat bar (`Sector`, `Hearts`, `Stars`, `Star Req`, `Friends`, `Timer`), top-right 4-item bar (`Red String m + State`, `F`, `G`, `Menu`), top-center 4-layer `#coop-banner` (`#coop-hint` + `#hud-blessing` + `#hud-event` + `#toast-banner`), AND bottom `#critter-prompt-wrap` + 7-bind `#controls-hint` (`index.html:249-449`). Every action spams text toasts instead of clean diegetic feedback.
  * **Zero Onboarding / Zero Accessibility / Stale GDD:** Drops players from a dense title card ("360-Puzzle Codex · Deal #1/30 · 12 Sectors") straight into live play with no interactive calibration room. Zero key rebinding, zero colorblind patterns/shapes for Pink/Blue/Gold gates (core to co-op readability!), zero volume sliders, zero camera sensitivity or screen-shake toggles. `GDD.md` is severely outdated (describes 1:50 sprints, 3 hearts, 10–12 of 16 stars vs. shipping 30:00 chapters, 5 hearts, ~100 stars).

### Pillar 3: Environment — **4.5 / 10** *(Bench Avg: 8.4 | Target: 7.5 | Gap: -3.0 | P1_HIGH)*
* **What Actually Works:**
  * Strong dual-biome contrast concept (4 chapter pairs: `Forest⇄Desert`, `Arctic⇄Ocean`, `Desert⇄Arctic`, `Forest⇄Ocean`, `game.js:3046-3095`) culminating in a shared Sector 12 temple.
  * 12 distinct vertical terrain profiles (`TERRAIN_SPECS`, `game.js:1764-1777`, e.g., Two-Story Fortress `+5.4m` rooftops, Deep Basin `-6.5m` drops, Sky Spire `+11m` warps), blind S-curve corner bends (`addWindingCornerBend`, `game.js:2216-2257`), grounded cliff pillars, canyon walls, and biome-unique hazards (Desert wind gusts, Arctic ice friction `9.5`, Ocean low-gravity updrafts).
* **Where It Falls Drastically Below Standard:**
  * **4-Chapter Terrain Recycling:** `CHAPTER_CONFIGS` (`game.js:3046-3095`) reuses the **exact same 12 terrain generator branches** (`tIdx = 0..11`) across all 4 chapters, merely permuting `sectorOrder` and swapping color/biome themes.
  * **Mirrored Dual-Lane Geometry:** Inside almost every terrain branch (`game.js:2378, 2406, 2445, 2478, 2516, 2546, 2577, 2613, 2645, 2679`), `for (const [CX, bm] of [[GX, gB], [BX, bB]])` stamps identical mirrored geometry for Girl and Boy.
  * **Asset Sparsity & Thin Audio Atmosphere:** Only 1 landmark mesh, 1 critter mesh, and 1 obstacle mesh exist per biome (`assets/world/world_meta.json`), repeated hundreds of times across ~1,100m with **zero unique architectural hero set-pieces**. Audio (`game.js:1576-1675`) uses raw single Web Audio oscillators (`playTone` sine/triangle/sawtooth) with **no ambient biome foley** (wind bed, birds, surf, ice creaks), no reverb, and a bare 1-note-per-second pentatonic plink (`updateBiomeMusic`).

### Pillar 4: Story & Narrative — **1.5 / 10** *(Bench Avg: 6.6 | Top-3 Leaders: 8.8 | Target: 7.2 | Gap: -5.7 | P0_CRITICAL)*
* **What Actually Works:**
  * The **Red String of Fate across Fractured Realms** is an instantly legible, emotionally resonant anime/indie premise (evoking *Your Name* meets *Unravel Two*).
  * Cute micro-charm: 3 rotating one-line `animalChats` per biome animal (`game.js:1702, 1717, 1732, 1747`).
* **Where It Falls Drastically Below Standard:**
  * **Zero narrative implementation:** `GDD.md:37` explicitly parked story out of scope, and `game.js` contains **zero character names** ("Girl" and "Boy"), **zero opening inciting incident** (why are they separated? what broke the sky?), **zero antagonist or emotional stakes**, **zero chapter story beats or dialogue banter**, and **zero ending/reunion payoff** — entering Sector 12 merely flashes `showToast("✨ WORLDS REUNITED!...")` (`game.js:6737`) and standing on the Summit pads opens a score box (`game.js:6843-6854`).
  * Even *Portal 2* Co-op (two mute robots) and *Unravel Two* (silent yarn dolls) weave unforgettable emotional identity through environmental storytelling, inter-puzzle banter, and a climax payoff [19][21][22]. Leaving this premise silent throws away our strongest differentiator vs. generic obstacle-course games.

### Pillar 5: Gameplay Feel — **4.8 / 10** *(Bench Avg: 8.7 | Target: 8.2 | Gap: -3.4 | P0_CRITICAL)*
* **What Actually Works:**
  * Tight baseline movement feel: double-jump, `0.09s` coyote time, `0.14s` jump buffer (`game.js:4773-4780`), `0.048s` smash hitstop, `4.8–7.0°` FOV dash kick (`game.js:3535, 3628`), spring-arm camera pitch-lift (`game.js:7039-7070`), and clean 3-axis anti-clipping collision with stair auto-step-up.
  * Smart asymmetric abilities: Girl's `F` Slingshot Dash (boosted to Super Slingshot when Boy is Anchored + sending `speedBuff` back to Boy, `game.js:3524-3545`), Boy's `F` Heavy Anchor Slam (locks vs. wind/ice, shatters boulders, stuns bumpers, boosts Girl's jump, `game.js:3551-3632`), `G` Clutch Rescue / Ice-Snap / Playful Tug, and `E` Reunion High-Five.
* **Where It Falls Drastically Below Standard:**
  * **The Fatal Co-op Paradox — 29 of 30 Mechanics Are Solo Mini-Games:** Inspecting `placeInteractivePuzzle` (`game.js:1873-2078`) proves that **29 of 30 mechanics** (`crystal_lever`, `crate_plate`, `ordered_runes`, `mirror_beam`, `dash_rings`, `animal_totem`, `dual_crates`, `timed_relay`, `music_chimes`, `lantern_braziers`, `flip_tiles`, `magnet_orb`, `target_crystals`, `charge_shrine`, `ground_stomp_gems`, `color_prism_dial`, `sprint_checkpoints`, `wind_vane_spinner`, `echo_bell_duo`, `rolling_boulder_bowl`, `memory_pair_tiles`, `double_jump_crown`, `tether_anchor_pad`, `stealth_lantern_eye`, `falling_star_catcher`, `crate_bridge_gap`, `laser_mirror_duo`, `harmonic_pillar_circle`, `critter_cheer_stage`) are **completed entirely solo** in an isolated `12m × 12m` arena and merely flip a boolean `linkId` to open the other player's gate/fan/lift! Only **1 mechanic** (`sync_stomp`, `mechIdx === 3`) requires synchronized cross-realm timing.
  * **Red String Physics Are Disabled for 92% of Every Chapter:** Because Girl (`x = -140`) and Boy (`x = +140`) are separated by 280m for Sectors 1–11, **Beam-Slice Resonance Crystals** and **Charged Tether Bumper Stun** ONLY function in Sector 12 (`game.js:6773-6782, 6803`). There is **zero physical rope swing, pendulum launch, belay catch, or taut-line tightrope** — the exact mechanics that drove *Unravel Two*, *Bread & Fred*, and *Chained Together* (10M+ copies) [45].
  * **Clone Bloat & Zero Set-Pieces/Bosses:** 8+ of the 30 mechanics are thin variations of "touch/stomp 3–4 glowing objects in a square" (`ordered_runes`, `music_chimes`, `dash_rings`, `target_crystals`, `ground_stomp_gems`, `sprint_checkpoints`, `falling_star_catcher`, `harmonic_pillar_circle`). Zero boss fights, zero chase/escape sequences, zero dynamic genre shifts.

### Pillar 6: Length & Pacing — **3.4 / 10** *(Bench Avg: 8.2 | Target: 7.8 | Gap: -4.4 | P0_CRITICAL)*
* **What Actually Works:**
  * Cozy Co-op mode removes punitive Game Over loops (`game.js:3470-3475`), directly honoring *It Takes Two*'s zero-stress pacing philosophy.
* **Where It Falls Drastically Below Standard:**
  * **Immediate Mechanic Exhaustion + Zero Sequel Novelty:** `buildEpicChapter` (`game.js:2114-2130`) forces **ALL 30 mechanics into Chapter 1** (`levelMechSet` size = 30). That creates chaotic sensory overload in Chapter 1 and guarantees **0% brand-new mechanics across Chapters 2, 3, and 4** — turning ~75% of the game's advertised runtime into shuffled reruns.
  * **Inverted Separation Ratio (92% Apart / 8% Together):** Separating co-op partners for **11 consecutive sectors (~1,000 meters, ~20+ minutes)** before letting them stand in the same room for 1 finale sector starves the social joy of co-op. Compare to *It Takes Two* / *Split Fiction* / *Portal 2*, where partners share the playspace ~80%+ of the time and brief separations feel thrilling rather than lonely [6][20].
  * **Corridor Marathon Bloat:** 12 sectors × ~90–105m (`goalPos[2] ≈ -1086`, `game.js:3199`) with a 30-minute timer (`timeLimit: 1800`, `game.js:3055`) repeats the identical rhythm (*bend → drop/climb → 12×12 solo puzzle → gate/fan/lift → bumpers → courtyard*) **11 times in a row** per chapter.

### Pillar 7: Depth & Replayability — **3.6 / 10** *(Bench Avg: 8.1 | Target: 7.4 | Gap: -3.8 | P1_HIGH)*
* **What Actually Works:**
  * Cozy vs. Arcade mode toggle, local `S/A/B/C` rank persistence (`localStorage` key `chibi_skybound_records_v2`, `game.js:3110, 3236-3260`), Left/Right branching Side Paths A & B (`game.js:2139-2203`), and 7 Bonus Star Shrines per chapter.
* **Where It Falls Drastically Below Standard:**
  * **"360-Puzzle Codex" Is Combinatorial Mirage:** Swapping `flip_tiles` from `Terraced Valley` to `Spiral Canyon Well` via `Shuffle 360` (`game.js:4664-4675`) does not create a novel puzzle — the arena interaction is 100% identical.
  * **Weak Role-Swap Replay Value:** Because Girl and Boy play mirrored terrain and solo puzzles, replaying as the other character offers minimal novelty compared to *We Were Here Forever* (totally different puzzle rooms/perspectives) or *It Takes Two* / *Split Fiction* (unique weapons/powers per character per chapter) [6][30].
  * **Zero Long-Tail Hooks:** No cosmetic unlocks (*Biped* hats, *Chained Together* skins/chains), no hidden 2P competitive minigames (*It Takes Two*), no speedrun ghosts/global leaderboards or Lava challenge modifier (*Chained Together*), no community level editor (*Portal 2* / *Biped*), and Stars have zero spending sink in Cozy mode (`game.js:6821`).

### Pillar 8: Co-op Communication & Netcode — **4.4 / 10** *(Bench Avg: 8.4 | Target: 8.4 | Gap: -4.0 | P0_CRITICAL)*
* **What Actually Works:**
  * **Best-in-class onboarding moat:** Zero-download, zero-account browser P2P WebRTC co-op via `?room=XXXX` invite link (`game.js:8332-8466`) rivals Hazelight's Friend's Pass in accessibility.
  * Solid netcode scaffolding: monotonic `netRunEpoch` preventing stale-packet zombie states (`game.js:8145-8180`), deduplicated `eid` RPCs for damage/bonus stars (`game.js:8183-8212`), 25Hz interpolation, `E` wave + `G` playful tug RPCs, diegetic Red String pulse (`stringPulseT`), and auto-popping PiP Partner Peek (`triggerPipPeek`).
* **Where It Falls Drastically Below Standard:**
  * **ZERO 3D Spatial Ping / Marker / 3-2-1 Sync Countdown:** *Portal 2*'s developers famously documented that tagging 3D surfaces with directional pings + synchronized 3-2-1 countdowns outperforms voice chat alone [20], and *Bread & Fred* includes a built-in jump countdown for tethered timing. *Chibi Skybound* has **none**, making `sync_stomp`, `timed_relay`, Side Vault requests, and non-voice online play needlessly blind.
  * **ZERO Quick-Chat / Icon Emote Wheel / Optional Split-Screen Online:** Only one generic `E` Wave exists (compare *Overcooked! 2*'s expressive callout wheel or *Portal 2*'s ping/gesture wheel). Online 2P cannot toggle Hazelight-style side-by-side split-screen (locked to `coop2P = false` at `game.js:8125, 8388`).
  * **4 Verified Online 2P Netcode Bugs Directly in `game.js`:**
    1. **Host Unilaterally Overwrites Guest Crates (`game.js:8292-8300`):** `if (msg.crates && netRole === "guest")` snaps Guest's crates to Host's positions while Host ignores Guest's `msg.crates`. Whenever Boy (Guest) pushes a Rune Crate in his unseen realm (`x = +140`), Host overwrites/rubber-bands it!
    2. **`gameMode` (`cozy` vs. `arcade`) Never Synced (`game.js:8140, 8414-8436`):** Host can run in Cozy while Guest runs in Arcade, losing hearts and triggering `msg.lost = true` to fail the Host's Cozy session.
    3. **`courseWon` Never Synced (`game.js:6827-6855, 8414-8436`):** Victory is evaluated locally on each peer; latency jitter on the Summit Goal Pads can trigger Win for one player while leaving the partner stranded.
    4. **Fragile Signaling & Zero Reconnect (`game.js:8326-8374`):** Relies on public default `PeerJS` cloud with no custom ICE/TURN fallback (fails on symmetric NAT/corporate/mobile networks) and `conn.on("close")` immediately disconnects with zero reconnection or session recovery.

---

## 4. Data-Backed GO / CONDITIONAL / KILL Ledger

Aligned with [`CHARTER.md`](/home/antigravity/sbang002/chibi-skybound/village/CHARTER.md) governance rules — every verdict maps directly to market benchmark evidence and Sprint 01–03 ROI.

### KILL (Immediate Cuts — Stop Wasting Dev Hours & Bleeding Retention)

| # | Initiative / Feature to KILL | Verdict | Market & Code Evidence | Impact of Cutting |
|---|---|---|---|---|
| **K1** | **"All 30 Mechanics in Every Chapter" / "360-Puzzle Codex" Bloat** | **KILL** | *Portal 2* (98% Steam) uses ~6 deep combinatorial mechanics [14]; *Biped* & *Bread & Fred* lose reviews over mechanic recycling [35][39]. `game.js:2114-2130` dumps 30 shallow solo tasks into Ch 1 (8+ are "touch 3 nodes" clones), leaving 0% novelty for Ch 2–4. | Frees ~60% of maintenance surface; restores real novelty curve across Chapters 1–4. |
| **K2** | **11-of-12-Sector Mandatory Separation (92% Unseen Solo Corridors)** | **KILL** | *Chained Together* (10M+ sold) & *Unravel Two* prove live physical tether is the core viral toy [22][45]; *It Takes Two* / *Split Fiction* keep duos together & visible ~80%+ [6]. Keeping partners 280m apart for 11 sectors disables tether beam-slice/stun for 92% of play (`game.js:6773, 6803`). | Flips ratio to **~70% Tethered Together / ~30% Dramatic Info-Asymmetric Split**, unlocking instant co-op joy in Minute 1. |
| **K3** | **12-Sector Marathon Length (~1,100m / 30:00) & Mandatory 60% Star Quota Gate** | **KILL** | Top benchmarks earn playtime via *variety*, not corridor length; HLTB shows *It Takes Two* (2.7% retired) & *Split Fiction* (1.4% retired) pivot set-pieces every ~15–20 min [5][11]. Current 12-sector loop repeats identical structure 11×; Arcade's 60-star lock (`game.js:3022`) forces tedious backtracking. | Tightens each chapter to **4–5 crisp handcrafted acts (12–15 min/chapter)** with zero filler and optional mastery stars. |
| **K4** | **Default `shadingMode = "unlit"` & Obsolete `GDD.md`** | **KILL** | `game.js:3113` ships flat unlit characters by default despite having a built 3-point ACES shader; `GDD.md` describes a completely different 1:50/3-heart/16-star game. | Immediate visual lift on Frame 1 + unified studio source of truth. |
| **K5** | **Parallel Unity Port Feature-Chasing During Sprint 01–02 (`ChibiSkyboundUnity`)** | **KILL (Sprint 01–02)** | Splitting a small team across WebGL2 JS + Unity C# (`ChibiSkyboundUnity`) doubles rework during core loop redesign. Unity port currently lacks online co-op and gamepad parity anyway. | Focuses 100% of Pod 1 velocity on proving a 7.7+/10 WebGL flagship first; revisit Unity ONLY under Conditional C4. |

### GO (Must-Build P0/P1 Deliverables for Sprint 01–03)

| # | Must-Build Initiative | Priority | Target Pillars & Lift | Benchmark Basis & Concrete Spec |
|---|---|---|---|---|
| **G1** | **3D Spatial Ping + Synchronized 3-2-1 Countdown + 4-Icon Quick Callout Wheel** | **GO (P0)** | `Coop_Comm` (+2.2), `UI_UX` (+1.0) | Modeled directly on *Portal 2* [20] & *Bread & Fred*: `Q`/Middle-Click/RB drops a glowing 3D beacon (visible through walls & across PiP!) with 4 icons (*Look Here / Anchor Here / Dash Here / Ready?*) plus a synced **3-2-1** countdown HUD/audio pulse. |
| **G2** | **Full Gamepad API Support + Dual-Controller Couch Co-op + Rebindable Controls + Boy Emote Fix** | **GO (P0)** | `UI_UX` (+1.8), `Gameplay_Feel` (+0.8) | Modeled on *Split Fiction* (Steam Controller Platinum) [8] & *It Takes Two*: poll `navigator.getGamepads()` for Pad 1 (Girl) & Pad 2 (Boy) with deadzone, stick camera orbit, rumble on Anchor Slam/Rescue, fix missing Boy emote key in 2P Local (`game.js:4507`), and add optional **Online Split-Screen** mode. |
| **G3** | **Online 2P Netcode Hardening (Zero-Desync Browser Friend's Pass)** | **GO (P0)** | `Coop_Comm` (+1.8) | Protect our #1 moat (*Unravel Two* cautionary tale [22]): fix per-realm crate authority (`game.js:8292`), sync `gameMode` & `courseWon` & explicit `syncPads` lock state, add STUN/TURN config + graceful 10s auto-reconnect banner, and add automated 2-browser Playwright netcode QA gate. |
| **G4** | **True Interdependent Tether Toybox & Chapter-Unique Mechanics + 4 Signature Climax Set-Pieces** | **GO (P0)** | `Gameplay_Feel` (+2.6), `Length_Pacing` (+3.4) | Replace 30 solo micro-tasks with **6–8 deep co-op toys per chapter**: (1) **Live Tether Pendulum/Swing & Catapult** (*Unravel Two* / *Chained Together* [45]), (2) **Asymmetric Info-Sharing Split Puzzles** (*We Were Here Forever* — Player A reads symbols/map, Player B executes [30]), (3) **Dual-Role Boss / Escape Climax** at the end of every chapter (e.g., *Bramble Titan*, *Sandstorm Colossus*, *Glacier Collapse Escape*, *Ocean Whirlpool Leviathan*). |
| **G5** | **Lightweight Emotional Story Arc & Character Identity** | **GO (P0)** | `Story_Narrative` (+5.7), `Length_Pacing` (+1.0) | Modeled on *Portal 2* (bite-sized inter-puzzle beats [21]) & *It Takes Two* [6]: give Girl & Boy real names and contrasting personalities, add a **45-second playable intro hook** showing why the sky fractured and bound them by the Red String, 3–4 short illustrated speech-bubble banter moments *between* puzzles per chapter (never blocking gameplay), and a **playable Reunion + Ending Epilogue**. |
| **G6** | **2-Minute Zero-Text Interactive Calibration Courtyard + Accessibility Essentials** | **GO (P1)** | `UI_UX` (+1.0), `Gameplay_Feel` (+0.4) | Modeled on *Portal 2* Calibration Course [20]: teach Move, Jump, Anchor+Slingshot combo, Tether Rescue, and 3D Ping interactively in 120s while decluttering `#hud-top` / `#coop-banner` by ~50%. Add colorblind symbols (Star/Diamond/Anchor icons on Pink/Blue/Gold gates), volume sliders, and screen-shake toggle. |
| **G7** | **Visual & Audio Polish Pass (Shadows, Bloom, Stylized Surfaces, Layered Soundscape)** | **GO (P1)** | `Graphics` (+2.7), `Environment` (+2.2) | Switch default to 3-point Cel-Lit; add soft directional shadow map (or shadow-projection pass), lightweight emissive bloom on Red String/crystals/portals, animated Ocean water shader, stylized textured/trimmed platform surfaces, 1 hero landmark per chapter, 4 new hero anims (Dash/Anchor/Push/High-Five), and ambient biome audio beds + multi-voice adaptive music. |

### CONDITIONAL (Hold Until P0 Retention & Quality Gates Pass)

| # | Candidate Initiative | Verdict | Gate Condition to Unlock | Market Benchmark Reference |
|---|---|---|---|---|
| **C1** | **Star-Shop Cosmetics (Chibi Hats, Scarves, Red String Auras)** | **CONDITIONAL** | Unlock in Sprint 03 ONLY after G4 (tight chapters) passes Playwright + duo playtest (>75% Ch 1 completion). | *Biped* hat shop [35] & *Chained Together* Supporter Skins/Chains [44] give collectibles real meaning in Cozy mode. |
| **C2** | **Hardcore "Sky-Rise / Lava" Modifier + Speedrun Ghost & Global Leaderboard** | **CONDITIONAL** | Unlock post-Sprint 02 ONLY after G3 (bulletproof netcode) & G4 (live tether physics) pass zero-P0 QA. | *Chained Together*'s Beginner/Normal/Lava + Leaderboards drove 94.5K peak & massive creator replayability [44][47]. |
| **C3** | **4 Hidden 2P Competitive Mini-Games (Tether Tug-of-War, Star Dash, etc.)** | **CONDITIONAL** | Unlock in Sprint 03 ONLY if G4/G5 finish ahead of schedule. | *It Takes Two*'s 25 hidden minigames provide high-delight pacing breathers [5]. |
| **C4** | **Steam Commercial Launch via `ChibiSkyboundUnity` ($9.99–$14.99 + Free Friend's Pass, or $4.99 Viral Tier)** | **CONDITIONAL** | Unlock post-Sprint 03 ONLY if WebGL vertical slice hits **>=7.5/10** internal QA bar and strong organic duo completion/share telemetry. Requires Steamworks P2P, Steam Input, and Steam Deck Verified. | *Split Fiction* ($49.99 Friend's Pass, 7M) [2], *Biped* ($14.99, ~349K) [36], *Chained Together* ($4.99, 10M+) [45]. |

---

## 5. Citations & Verified Sources

1. Steam Store — *It Takes Two* (AppID 1426210, accessed Dec 2026): https://store.steampowered.com/app/1426210/It_Takes_Two/
2. Game Developer — *Split Fiction dev Hazelight Studios accrues 50M total sales* (Apr 9, 2026 — *It Takes Two* 30M, *A Way Out* 13M, *Split Fiction* 7M): https://www.gamedeveloper.com/business/split-fiction-dev-hazelight-studios-accrues-50m-total-sales
3. 80.lv — *Hazelight Studios Has Sold Over 50 Million Copies Across Its Games* (Apr 9, 2026): https://80.lv/articles/hazelight-studios-reaches-a-milestone-with-over-50-million-copies-sold
4. SteamDB — *It Takes Two* Charts (71,039 all-time peak, Dec 21, 2024): https://steamdb.info/app/1426210/charts/
5. HowLongToBeat — *It Takes Two* (13h Main / 14h Main+ / 16.5h 100% / 14.5h Co-op / 2.7% retired): https://howlongtobeat.com/game/80199
6. Plarium — *It Takes Two Co-op Design Pillars & Critique Analysis* (Apr 29, 2026): https://plarium.com/en/blog/8-games-like-it-takes-two/
7. Steam Store — *Split Fiction* (AppID 2001120, $49.99, Crossplay Friend's Pass, 96% of 24,424 EN): https://store.steampowered.com/app/2001120/Split_Fiction/
8. Markan Games — *Split Fiction Steam Stats & Best of Steam 2025 Controller Platinum* (80,386–130K reviews, 97% positive): https://markan.games/games/2001120-split-fiction/
9. SteamDB & Gamalytic — *Split Fiction* Charts & Review Stats (95.51% SteamDB / 97% across 130.1K reviews): https://steamdb.info/app/2001120/charts/ | https://gamalytic.com/game/2001120
10. Eurogamer — *Split Fiction passes major sales milestone in just 48 hours* (Mar 13, 2025 — 1M in 48h, 259,003 Steam peak, crossplay Friend's Pass): https://www.eurogamer.net/split-fiction-passes-major-sales-milestone-in-just-48-hours
11. HowLongToBeat — *Split Fiction* (13.5h Main / 15h Main+ / 16h 100% / 1.4% retired): https://howlongtobeat.com/game/160592
12. TechWiser / IG News — *Split Fiction* Metacritic 91 / OpenCritic 90 & Narrative/Gameplay Consensus (Mar 2025): https://techwiser.com/split-fiction-dominates-2025-why-this-co-op-adventure-got-the-highest-score-on-metacritic/ | https://news.instant-gaming.com/en/articles/11097-split-fiction-is-already-one-of-the-best-games-of-the-year
13. Game Oracle — *Split Fiction Deep Dive* (Nov 2026): https://www.game-oracle.com/blog/deep-dive-march-2025
14. Steam Store — *Portal 2* (AppID 620, 470,938 total reviews, 98% EN, $9.99, Metacritic 95, Dec 6, 2026 update): https://store.steampowered.com/app/620/Portal_2/
15. SteamDB — *Top Rated Steam Releases of All Time* (#1 *Portal 2*, 97.75%): https://steamdb.info/stats/gameratings/
16. GamesIndustry.biz — *Portal 2 sells 4 million copies* (May 8, 2012): https://www.gamesindustry.biz/portal-2-sells-4-million-copies
17. Wikipedia — *List of Valve Games* (*Portal 2* 10M+ lifetime): https://en.wikipedia.org/wiki/List_of_Valve_games
18. SteamDB — *Portal 2* Charts (98,460 all-time peak, Apr 19, 2011): https://steamdb.info/app/620/charts/
19. HowLongToBeat — *Portal 2* (8.5h Main / 14h Main+ / 23h 100% / 11h Co-op avg / 8h Co-op median / 2.0% retired): https://howlongtobeat.com/game/7231
20. Wikipedia & ArXiv Portal Dialogue Corpus (Dec 2025) — *Portal 2* Co-op Design: Calibration chamber, 3D surface ping, 3-2-1 countdown, mutual sightlines: https://en.wikipedia.org/wiki/Portal_2 | https://arxiv.org/html/2512.03381v1
21. GameSpot — *Portal 2* Pacing & Comedy Interstitial Design Analysis: https://www.gamespot.com/page/200/?post_type=articles&p=1872675
22. Steam Store — *Unravel Two* (AppID 1225570, 9,440 total reviews, 74% of 2,934 EN, $19.99, Metacritic 76, EA App & Remote Play complaints): https://store.steampowered.com/app/1225570/Unravel_Two/
23. Raijin.gg — *Unravel Two* Steam Stats (~144.2K Steam sales est., 78% review score): https://raijin.gg/app/1225570/Unravel_Two
24. SteamDB — *Unravel Two* Charts (951 all-time peak, Nov 27, 2022): https://steamdb.info/app/1225570/charts/
25. HowLongToBeat — *Unravel Two* (5h Main / 7.5h Main+ / 13.5h 100% / 3.2% retired): https://howlongtobeat.com/game/57358
26. Steam Store — *Overcooked! 2* (AppID 728880, 85,882 total reviews, 93% of 14,768 EN, $24.99, Metacritic 81, 100M Chefs 10th Anniversary Aug 5, 2026): https://store.steampowered.com/app/728880/Overcooked_2/
27. Markan Games — *Overcooked! 2* Steam Sales Estimate (1.8M–9.0M Steam; ~9.8M cross-platform est.): https://markan.games/games/728880-overcooked-2/
28. SteamDB — *Overcooked! 2* Charts (17,356 all-time peak, Dec 27, 2025): https://steamdb.info/app/728880/charts/
29. HowLongToBeat — *Overcooked! 2* (7h Main / 12h Main+ / 26h 100% / 13.5h Co-op avg / 5.8% retired): https://howlongtobeat.com/game/57518
30. Steam Store — *We Were Here Forever* (AppID 1341290, 19,327 total reviews, 93% of 5,965 EN, $17.99, Metacritic 76): https://store.steampowered.com/app/1341290/We_Were_Here_Forever/
31. Markan Games — *We Were Here* Series Sales Estimates (~888K *Forever* Steam est.): https://markan.games/games/2315050-we-were-here-tomorrow/
32. Games Press — *We Were Here Tomorrow Launch Press Release* (Oct 20, 2026 — >25M players across series; free entry ~10M downloads): https://www.gamespress.com/We-Were-Here-Tomorrow-Is-Out-Now-on-Steam-PlayStation-5-and-Xbox-Serie
33. SteamDB — *We Were Here Forever* Charts (8,390 all-time peak, May 14, 2022): https://steamdb.info/app/1341290/charts/
34. HowLongToBeat — *We Were Here Forever* (11.5h Co-op / 10h 41m PC Main / 14h 20m 100% / 1.6% retired): https://howlongtobeat.com/game/91902
35. Steam Store — *Biped* (AppID 1071870, 11,804 total reviews, 89% of 1,784 EN, $14.99, Metacritic 74, Workshop + Cosmetics): https://store.steampowered.com/app/1071870/Biped/
36. Markan Games — *Biped* Steam Sales Estimate (184K–505K copies, median ~349K): https://markan.games/games/1071870-biped/
37. SteamDB — *Biped* Charts (4,961 all-time peak, Oct 5, 2025): https://steamdb.info/app/1071870/charts/
38. HowLongToBeat — *Biped* (3h Main / 5h Main+ / 10.5h 100% / 5h Co-op avg / 2.7% retired): https://howlongtobeat.com/game/76246
39. Steam Store — *Bread & Fred* (AppID 1607680, 78% of 2,087 EN, Recent Mixed 46%, $14.99, Free Demo): https://store.steampowered.com/app/1607680/Bread_Fred/
40. Steambase / Raijin.gg — *Bread & Fred* All-Language Review Count (5,277 reviews, 77%): https://steambase.io/app/1607680 | https://raijin.gg/app/1607680/Bread_Fred
41. Eneba Hub — *Bread & Fred* Overview (Jul 17, 2026 — 80 Metacritic, 500K+ copies sold): https://www.eneba.com/hub/free-games/how-to-get-bread-and-fred-free/
42. SteamDB — *Bread & Fred* Charts (916 all-time peak, Jul 1, 2023; Demo 1,632 peak): https://steamdb.info/app/1607680/charts/ | https://steamdb.info/app/1763200/charts/
43. HowLongToBeat — *Bread & Fred* (4.5h Main / 5.5h Main+ / 8h 100% / 5.3% retired): https://howlongtobeat.com/game/126715
44. Steam Store — *Chained Together* (AppID 2567870, 65,910 total reviews, 90% of 20,858 EN, $4.99, Beginner/Normal/Lava + 2v2 Race + Leaderboards): https://store.steampowered.com/app/2567870/Chained_Together/
45. IndieGame.com — *Chained Together Two Years On: Cleared 10 Million Steam Sales* (Jun 4, 2026): https://indiegame.com/en/archives/28817
46. Gamalytic — *Chained Together* Steam Stats (11.7M copies est.): https://gamalytic.com/game/2567870
47. SteamDB — *Chained Together* Charts (94,480 all-time peak, Jun 26, 2024): https://steamdb.info/app/2567870/charts/
48. HowLongToBeat — *Chained Together* (5h Main / 7.5h Main+ / 10h 100% / 8.9% retired): https://howlongtobeat.com/game/151698
