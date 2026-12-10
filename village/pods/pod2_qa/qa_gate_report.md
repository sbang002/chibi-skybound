# Pod 2 — Iron Gate QA Report (Sprint 01, Wave 1)

**Auditors:** Vex (Ruthless QA Lead) & Bram (Architecture & Performance Skeptic)  
**Target Build:** `/home/antigravity/sbang002/chibi-skybound` (`index.html`, `game.js` [8,477 LOC], `GDD.md`, `assets/`)  
**Live Harness:** [`tests/qa_sprint01.py`](../../../tests/qa_sprint01.py) (Playwright Chromium + ANGLE SwiftShader WebGL2, ephemeral local HTTP server, zero source edits)  
**Machine Telemetry:** [`qa_results.json`](./qa_results.json) | **Bug Backlog:** [`bug_tickets.json`](./bug_tickets.json) (**20 OPEN:** 6 P0, 10 P1, 4 P2)  
**Overall Release Verdict:** **FAIL (BLOCKED — 3 P0 Live Automated Gates Failed, 6 P0 Tickets Open)**

---

## 1. Binary QA Gate Matrix

| # | QA Gate | Priority | Verdict | Key Live & Static Evidence | Blocking Tickets |
|---|---|---|---|---|---|
| 1 | **Load & Asset Gate** | P0 | **PASS** | Local HTTP server returned zero 4xx/5xx errors; WebGL2 initialized (`glError: 0`, `1280×720`); `#loading-overlay` dismissed in `5,439.8 ms`; title card fit cleanly (`460×561.56px`, zero clipping). *Note:* WebP character textures still load async without `await` (`BUG-010`). | — (watch `BUG-010`) |
| 2 | **Zero Console Error Gate** | P0 | **PASS** | Zero `console.error`, zero `pageerror`, and zero failed local network requests across Desktop (`1280×720`), 2P Split, and Mobile (`390×844`) sessions. | — |
| 3 | **Desktop HUD Layout Gate** | P0 | **FAIL** | Zero overlaps during idle Cozy, Boy-Anchored, Arcade, or PiP (`V`) states, **but opening `#hud-drawer` (`Esc` / `⚙ Menu`) collides directly with `#coop-banner`** by `182 × 90.69 px` (**16,505.58 px²**, container overlap `17,233.58 px²`), occluding Chapter 1/2 and `Girl ⚡` buttons ([`2p_split.png`](./screenshots/2p_split.png)). | `BUG-007`, `BUG-019` |
| 4 | **Mobile HUD Layout Gate** | P0 | **FAIL** | **Catastrophic layout failure at `390×844` (`pointer: coarse`):** (1) `#hud-top` wraps to `102 px` tall (`bottom: 114 px`), colliding with `#coop-banner` (`top: 54 px`) by `358.8 × 60 px` (**21,528 px²**), burying `⚙ Menu`, Stars, and Timer; (2) `#joy-base` (`w-28 h-28`) is crushed horizontally to **`48×112 px`** by the 5-button row (`310 px` wide); (3) `#critter-prompt-wrap` (`bottom: 52 px`) sits buried behind `.touch-zone` (`349.22 × 28 px` = **9,778 px²**) and prompts touch users `"Press T"` ([`mobile_gameplay.png`](./screenshots/mobile_gameplay.png)). | `BUG-001`, `BUG-014` |
| 5 | **Core Co-op Loop Gate** | P0 | **FAIL** | Title flows, 4 chapters, Shuffle 360, WASD/Jump/Dash/Anchor/Swap/Tug/PiP (`V` show & hide verified)/`Esc` drawer execute without NaN or crashes, **but fails on live `KeyE` dual-binding collision**: holding `E` to orbit camera right (`game.js:6671`) simultaneously triggers `triggerEmote` (`game.js:4508`) and an **involuntary jump** (`ch.vy = 5.4`, `game.js:3399`). Also blocked by Arcade one-way Sector 11→12 softlock (`BUG-006`) and Cozy Mode corrupting Arcade S-Rank records (`BUG-016`). | `BUG-002`, `BUG-006`, `BUG-016`, `BUG-017`, `BUG-018` |
| 6 | **2P Local Split Gate** | P1 | **FAIL** | `#split-divider` renders dual viewports cleanly, **but fails live on `Enter` focus-retrigger bug**: `"Enter"` is missing from `e.preventDefault()` (`game.js:4473`), so after toggling `2P Co-op` and closing `⚙ Menu`, **every Boy Jump (`Enter`) re-clicks `#btn-hud-drawer`**, popping the Settings Drawer back open over `#coop-banner` (`enter_jump_retriggered_menu: true`, [`2p_split.png`](./screenshots/2p_split.png)). Also renders **1.58M triangles/frame** with **zero gamepad support**. | `BUG-003`, `BUG-007`, `BUG-008`, `BUG-014` |
| 7 | **Online 2P Resilience Gate** | P1 | **FAIL** | Blocking `unpkg.com` gracefully prints `"Error: Could not load PeerJS signaling library."` without uncaught exceptions, **but fails on:** (1) single external CDN SPOF (`game.js:8092`) with duplicate `<script>` tag leak on retry (`duplicate_peerjs_scripts_leaked: 2`); (2) **P0 `btn-lose-checkpoint` bug** passing `MouseEvent` as truthy `fromRemote` (`game.js:4614` → `3430`), skipping `netRunEpoch++` and `"resume"` RPC; (3) **P0 crate authority bug** where Host overwrites Guest's Boy-realm crates every 40ms (`game.js:8292-8300`); (4) unsynced `gameMode`, `courseWon`, `syncPads`, and stale `disconnectOnline()` HUD. | `BUG-004`, `BUG-005`, `BUG-012` |
| 8 | **Gameplay Depth & Anti-Hype Audit** | P1 | **FAIL** | Marketing/UI claims (`"360-Puzzle Codex"`, `"30 Mechanics per Level"`, `"It Takes Two"` energy, `"Converge → Sunlit Sky"`) fail scrutiny under code and play inspection. 29/30 mechanics are solo proximity/touch micro-widgets decoupled from terrain; 92% of the game disables core Red-String Tether gameplay; Chapter 4 reuses `desert`; `GDD.md` is radically out of date; zero story arc or character names; major visual regressions (hot-pink spawn flash, cliff-clipped trees, floating ruins, overexposed white sand, missing `crumble_ledge` prefab). | `BUG-008`, `BUG-009`, `BUG-010`, `BUG-011`, `BUG-013`, `BUG-015`, `BUG-020` |

---

## 2. Live Telemetry & Visual Evidence

### Captured Screenshots (`village/pods/pod2_qa/screenshots/`)
- **[`desktop_title.png`](./screenshots/desktop_title.png)** (`391 KB`) — Title modal fits cleanly on `1280×720`, but live HUD (`#hud-top`, `#coop-banner`, `#controls-hint`) visibly bleeds blurred behind the modal (`BUG-019`).
- **[`desktop_gameplay.png`](./screenshots/desktop_gameplay.png)** (`653 KB`) — Exposes **solid hot-pink `hurtFlash` on initial spawn** (`BUG-010`), a **giant cherry blossom tree sliced in half inside the brown canyon cliff** (`BUG-011`), noisy black canopy outline stippling (`BUG-011`), and idle HUD clearance (`0` overlaps when drawer closed).
- **[`2p_split.png`](./screenshots/2p_split.png)** (`550 KB`) — Captures the **live `Enter`-jump re-opening `#hud-drawer` right on top of `#coop-banner`** (`BUG-003`, `BUG-007`), both Girl and Boy strobing solid hot-pink (`BUG-010`), **floating desert ruin columns**, and **washed-out blinding-white desert sand** (`BUG-011`).
- **[`mobile_gameplay.png`](./screenshots/mobile_gameplay.png)** (`150 KB`) — Visual proof of `BUG-001`: `#coop-banner` obliterating the Menu button and vitals (`21,528 px²` overlap), `#joy-base` squashed into a **`48×112 px` vertical pill**, and `"Press T to Pet Forest Fox"` trapped directly behind the touch buttons (`9,778 px²` overlap).

### Live WebGL2 & DOM Churn Telemetry (SwiftShader Software Vulkan)

| Viewport / Mode | Draw Calls / Frame | Triangles / Frame | `bindBuffer` / Frame | Uncached `getUniformLocation` / Frame | HUD DOM Mutations / Frame | `#hud-hearts` `innerHTML` Rebuilds | Measured Software FPS (`mean_ms`) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Desktop 1P (`1280×720`) | 296 | **731,604** | 1,080 | 6 | 15.0 (900/s @ 60Hz) | 100% of frames | 0.7 FPS (`1,344 ms`) |
| 2P Split (`1280×720`) | 566 | **1,582,614** | 2,040 | 12 | 15.0 (900/s @ 60Hz) | 100% of frames | 0.4 FPS (`2,458 ms`) |
| Mobile (`390×844`, dpr=1) | 257 | **752,590** | 924 | 6 | 16.0 (960/s @ 60Hz) | 100% of frames | 2.0 FPS (`502 ms`) |

---

## 3. Bram's Ruthless Anti-Hype & Architecture Teardown

> *"If you slap 30 micro-buttons onto 12 flat boxes and call it a '360-Puzzle Codex' while pushing 1.58 million uninstanced triangles per frame through an 8,477-line IIFE, you haven't built It Takes Two — you've built a benchmark stress test for garbage collectors."* — **Bram**

### Hype Claim #1: *"360-Puzzle Codex · 30 Mechanics per Level · Shuffle 360"*
- **Reality (`game.js:1812-1831`, `1873-2078`):** `PUZZLE_CATALOG` is literally `12 TERRAIN_SPECS × 30 MECHANIC_SPECS = 360` array entries. `placeInteractivePuzzle()` stamps each mechanic onto the center of a flat `12×12` arena platform with zero mechanical coupling to terrain topology. Calling `Terraced Valley + Color Dial` and `Two-Story Fortress + Color Dial` two "unique puzzles" is pure combinatorial inflation.
- **29 of 30 mechanics are single-player busywork:** Only `mechIdx === 3` (`sync_stomp`) involves both players at once — and in Solo Swap (`game.js:5608-5610`), standing on Pad A refreshes `sp.timer = 5.5` *every frame indefinitely*, so you can park Girl forever, swap to Boy, take 5 minutes to walk over, and auto-solve it.
- **Mechanic enforcement is paper-thin:**
  - `target_crystals` (`#13`, `game.js:1793`) advertises *"Shatter with Dash F, Anchor Slam F, or Jump-Strike"* — yet `game.js:5913` shatters them if you merely **walk within `1.55 m`**.
  - `tether_anchor_pad` (`#23`, `game.js:1803`) advertises *"Girl: Slingshot-Dash (F) · Boy: Anchor-Hold (F)"* — yet `game.js:6216` lets either character charge it by **standing idle for 2.6 s**.
  - High redundancy: `ordered_runes` ≈ `music_chimes` (touch 3 glowing rings in order); `mirror_beam` ≈ `color_prism_dial` ≈ `laser_mirror_duo` (mod-4 touch/T cyclers); `dash_rings` ≈ `target_crystals` ≈ `sprint_checkpoints` ≈ `sky_crown` ≈ `star_catcher` ≈ `halo_circle` (walk through glowing spheres); `crate_plate` ≈ `dual_crates` ≈ `crate_bridge_gap`.
- **`Shuffle 360` math bug (`game.js:2123, 3101`):** `puzzleSeed` cycles mod `30` (`Deal #1/30`..`#30/30`), while `singlePool.length` is `29` (`permStart = (chIdx * 7 + pSeed * 5) % 29`). Thus **Deal #1 (`pSeed=0`) and Deal #30 (`pSeed=29`) generate the exact same puzzle layout**.

### Hype Claim #2: *"Tethered 3D Co-op Puzzle Platformer" / `GDD.md` Live Energy Tether*
- **Reality (`game.js:1847-1848`, `6773`, `6803`):** For **Sectors 1–11 (11 of 12 sectors, ~92% of a 20–30 minute chapter)**, Girl (`x = -140`) and Boy (`x = +140`) are isolated **280 meters apart**. The signature Red String does not connect them — it simply fades out 6 meters from their fingertip. Resonance Crystal **Beam-Slicing** is bypassed into trivial proximity touch (`cr.echo || !sameW`), and **Charged Tether Bumper Stun** is gated behind `if (sameW && tetherCharged)`.
- **`GDD.md` is a completely different game:** `GDD.md` specifies 3 shared hearts, 10–12 of 16 stars, `1:35–1:50` courses, and parallel lanes visible across a shared chasm. The live build ships Cozy default (infinite hearts, no star quota, no timer), Arcade 5 hearts / 253 stars (151 req!) / 28:00–30:00 timer, and separated realms.

### Hype Claim #3: *"4 Dual-Biome Convergence Chapters → Sunlit Sky"*
- **Reality (`index.html:228`, `game.js:3084-3090`):** Chapter 4 promises **`Converge → Sunlit Sky`**, but `CHAPTER_CONFIGS[3].endBiome` is hardcoded to **`"desert"`**. There is no Sky biome. And `crumble_ledge` (`game.js:2384` et al.) does not exist in `PREFABS`, silently substituting `grass_island` in Arctic, Desert, and Ocean sectors.

### Hype Claim #4: *"Clean Corner-Anchored Top HUD Bar (Zero Overlap!)" & "60 FPS"*
- **Reality:**
  - `index.html:248` literally comments `<!-- Clean Corner-Anchored Top HUD Bar (Zero Overlap!) -->` right above a layout that **overlaps by `16,506 px²` on Desktop (`#hud-drawer` vs `#coop-banner`) and `31,306 px²` combined on Mobile (`#hud-top` vs `#coop-banner` + `#critter-prompt-wrap` vs `.touch-zone`)** while crushing the joystick to `48×112 px`.
  - **Polygon & Draw-Call Crisis:** Hero models are **65.3k & 60.3k triangles** drawn twice for ink outlines (`~251k tris`), and every single sculpted tree, fox, penguin, and beetle is **10k–12k triangles drawn twice** with zero LOD, zero instancing, and zero VAOs — pushing **731K tris/frame** in 1P and **1.58M tris/frame** in 2P Split.
  - **CPU/GC Crisis:** `renderViewport` calls `gl.getUniformLocation` 6–12× per frame (`game.js:7027-7035`), `computeSkinMatrices` + `mat4TRS` allocate hundreds of `Float32Array`s per frame, and `updateHud()` destroys and reparses `#hud-hearts` via `innerHTML` **every single animation frame** (`15 DOM mutations/frame`).
  - **Netcode Illusions:** Despite a celebratory comment at `game.js:8179` claiming *"permanently eliminates the 0-heart zombie loop!"*, `game.js:4614` wires `btn-lose-checkpoint` directly to `retryFromCheckpoint`, passing `MouseEvent` as `fromRemote=true`, which **silently skips `netRunEpoch++` and the `"resume"` RPC** — breaking the exact fix it brags about. Meanwhile, Host's 25Hz state packet overwrites Boy's crates on Guest (`game.js:8292-8300`), rendering Boy's crate puzzles broken in Online 2P.

---

## 4. Prioritized Fix Order for Pod 1 (Builders)

1. **Immediate P0 Blockers (Must pass before Wave 2 QA re-verification):**
   - `BUG-001` — Fix Mobile `390×844` HUD stacking, `flex-shrink: 0` on `#joy-base`, ergonomic 2-row touch buttons, and lift `#critter-prompt-wrap` above `.touch-zone`.
   - `BUG-002` — Decouple `KeyE` camera orbit from Wave Emote + stop forcing involuntary jump on camera key.
   - `BUG-003` — Add `"Enter"` to `e.preventDefault()` and blur HUD buttons on click so Boy Jump never re-opens `#hud-drawer`.
   - `BUG-004` & `BUG-005` — Fix `retryFromCheckpoint` click wrapper (`() => retryFromCheckpoint(false)`) and per-realm crate authority in Online 2P.
   - `BUG-006` — Prevent Arcade Mode softlock at Sector 11→12 one-way portals when below `starQuota`.
2. **High-Impact P1 Polish & Performance:**
   - `BUG-007` (Desktop `#hud-drawer` overlap), `BUG-009` (`updateHud` dirty-check caching), `BUG-010` (remove spawn `hurtFlash` + await WebP decode), `BUG-011` (fix corner-bend clipped trees/floating ruins, Desert tonemapping, add `crumble_ledge`), `BUG-008` (LOD/instancing/VAO + cache `skyProg` uniforms + matrix scratch pool), `BUG-012` (bundle PeerJS + sync `gameMode`/`win`/`syncPads`), `BUG-016` (separate Cozy vs Arcade records), `BUG-013`/`BUG-014`/`BUG-015` (real co-op tether depth, Gamepad API, narrative beats & character names).
