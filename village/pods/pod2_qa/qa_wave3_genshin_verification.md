# Pod 2 — Iron Gate: Wave 3 Genshin Graphics & UI/UX Overhaul QA Certification

**Auditors:** Vex (Ruthless QA Lead) & Nora (Co-op Benchmark Analyst)  
**Target Build:** `/home/antigravity/sbang002/chibi-skybound` (`index.html` [1,119 LOC, 57,708 bytes], `game.js` [10,478 LOC, 535,827 bytes], `GDD.md` [51 LOC])  
**Directives Certified:** `[DIR-L001]` AAA Genshin Impact Visuals & Open-Sky Overhaul · `[DIR-L002]` AAA Teyvat UI/UX Polish  
**Static Integrity (`--strict`):** `node tests/static_integrity.mjs --strict` → **9 PASS | 0 WARN | 0 FAIL (Exit 0)**  
**Live Harness:** [`tests/qa_sprint01.py`](../../../tests/qa_sprint01.py) (Playwright Headless Chromium + ANGLE SwiftShader WebGL2, single uncontended run with `QA_SHOT_DIR` / `QA_RESULTS_PATH` isolation)  
**Machine Telemetry:** [`qa_results_wave3.json`](./qa_results_wave3.json) *(Wave 1 preserved at `qa_results_wave1.json`; Wave 2 at `qa_results.json`)*  
**Verified Visual Evidence:** [`screenshots_genshin/`](./screenshots_genshin/) → promoted to [`screenshots_wave2/`](./screenshots_wave2/) (`desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`, `mobile_gameplay.png`, `drawer_open.png`, `desktop_drawer_open.png`) · *Baseline directories `screenshots/` & `screenshots_wave1/` preserved untouched.*

**Overall Certification Verdict:** **CERTIFIED — 5 / 5 P0 LIVE GATES PASS (`p0_failures: []`, Exit 0) · 6 / 7 AUTOMATED GATES PASS**  
*(P1 Gate 6 `2p_local_split_gate` still fails honestly on SwiftShader software frame-throughput `frames: 1 < 2` due to unresolved `BUG-008` `1.14M` tris/frame + fullscreen `skyProg` FBM cloud overdraw; all functional 2P assertions PASS.)*

---

## 1. Static Integrity (`--strict`) Exact Output

```text
[PASS] [SYNTAX]        game.js parsed cleanly via vm.Script (10478 lines, 535,827 bytes)
[PASS] [DOM_IDS]       All 94 unique document.getElementById(...) targets in game.js exist in index.html (94 HTML IDs total)
[PASS] [DOM_ORPHANS]   No orphaned IDs in index.html
[PASS] [CSS_UTILITIES] All CSS utility classes used in index.html and game.js are defined
[PASS] [ASSETS]        Verified 20 manifest/binary/texture files across assets/meta.json & assets/world/world_meta.json
[PASS] [PREFABS]       All prefab references resolve to 94 defined PREFABS
[PASS] [SFX]           All SFX calls resolve to 60 defined procedural synthesizers
[PASS] [KEYBINDINGS]   Zero active-gameplay keybinding collisions across 37 bound key codes
[PASS] [GDD_DRIFT]     GDD.md matches live game.js parameters
Summary: 9 PASS | 0 WARN | 0 FAIL | Exit Status: 0 (PASSED)
```

---

## 2. Wave 1 → Wave 2 → Wave 3 Binary QA Gate Matrix

| # | QA Gate | Priority | Wave 1 | Wave 2 | Wave 3 | Exact Wave 3 Live Evidence (`qa_results_wave3.json`) |
|---|---|---|---:|---:|---:|---|
| 1 | **Load & Asset Gate** | P0 | PASS | PASS | **PASS** | WebGL2 active (`1280×720`, `glError: 0`); boot `5,363.4 ms`; `title_clipped: false` (`448×426.09 px` Desktop, `358×482.48 px` Mobile); `0` local 4xx/5xx; all 5 PNGs valid (`233 KB–855 KB`); static `--strict` `9/0/0`. |
| 2 | **Zero Console Error Gate** | P0 | PASS | PASS | **PASS** | **`0` console errors, `0` console warnings, `0` page errors, `0` failed local HTTP requests** across Desktop `1280×720`, 2P Split, and Mobile `390×844`. |
| 3 | **Desktop HUD Layout Gate** | P0 | FAIL | PASS | **PASS** | **`0` overlaps (`0.0 px²`)** across all 5 states (`cozy`, `boy_anchored`, `pip_open`, `drawer_open`, `arcade`). `#hud-top` (`bottom: 44 px`) clears `#coop-banner` (`top: 54 px`) by `10 px`; opening `#hud-drawer` (`410×265 px`) hides `#coop-banner`. |
| 4 | **Mobile HUD Layout Gate (`390×844`)** | P0 | FAIL | PASS | **PASS** | **`0` overlaps (`0.0 px²`)**, `0` clipped elements, `doc_overflow_x: false`. Top bars tightened to **`60 px` total** (`24 px` + `32 px`, down from `78 px` in Wave 2!), clearing `#coop-banner` (`top: 74 px`) by `8 px`; `#joy-base` exact **`88×88 px`** circle; `#critter-prompt-wrap` (`bottom: 696 px`) clears `.touch-zone` (`top: 720 px`) by `24 px`. |
| 5 | **Core Co-op Loop Gate** | P0 | FAIL | PASS | **PASS** | Title dismiss, Cozy/Arcade toggle, 4 chapters, Shuffle 360, `Tab` swap, `F` dash/anchor, `G` rescue/tug, `V` PiP open/close, `Esc` drawer open/close, `KeyE` zero conflict (`false`), `0` NaN HUD all PASS. **Shading toggle verified:** initial `"✦ Cel Lit"` (`active-sky: true`) → `KeyL` `"Unlit"` → `KeyL` `"✦ Cel Lit"` → `#btn-shading` click `"Unlit"` → click `"✦ Cel Lit"`. |
| 6 | **2P Local Split Gate** | P1 | FAIL | FAIL | **FAIL** | **All functional 2P assertions PASS:** `split_divider_visible: true`, `enter_jump_retriggered_menu: false`, **`0` HUD overlaps (`0.0 px²`)**, `has_nan_hud: false`. **Fails strictly on `perf.frames: 1 < 2`** in 1,000 ms SwiftShader window (`mean_ms: 3,780.3 ms`, `1,136,242` tris/frame — `BUG-008` + fullscreen `skyProg` FBM pass). |
| 7 | **Online 2P Resilience Gate** | P1 | FAIL | PASS | **PASS** | Phase 4A (`unpkg.com` blocked): jsDelivr fallback loaded `window.Peer` & opened room `VXSJ` (`single_cdn_spof: false`, `1` script tag). Phase 4B (both CDNs blocked): graceful error copy, `duplicate_peerjs_scripts_leaked: 0`, modal dismissible, `0` page errors. Wave 2 wire mismatches (`t: "win"` `stars`/`tm`/`ce` & `t: "ping"` `eid`/`sender`) & Smart Ping `null` bug verified fixed in `game.js:3940, 3980, 4345`. |
| 8 | **Visual Craft & Depth Audit** | P1 | FAIL | FAIL | **PARTIAL / WATCH** | **Visuals & UI/UX transformed** (open cerulean sky + clouds, cel-lit default, zero neon blobs, crisp Teyvat HUD & Title Screen). **Still watch/Sprint 02:** 2×–2.4× SwiftShader frame-time regression from fullscreen `skyProg` FBM (`BUG-008` open), hair angel-ring too bright/jagged, residual baked dark spots on sakura crowns, Ch4 `"Sunlit Sky"` still `endBiome: "desert"` (`BUG-013`), `game.js` now `10,478 LOC`. |

---

## 3. Exact Telemetry & Performance Comparison (Wave 1 → Wave 2 → Wave 3)

*(Clean, single-process headless Chromium + ANGLE SwiftShader WebGL2 measurements)*

| Metric | Wave 1 | Wave 2 | Wave 3 | Wave 2 → 3 Delta | Verdict |
|---|---:|---:|---:|---:|---|
| Static Integrity (`--strict`) | FAIL pre-fix | 9 / 0 / 0 | **9 / 0 / 0** | Stable | PASS |
| Boot to `#loading-overlay` hidden | `5,439.8 ms` | `2,829.1 ms` | **`5,363.4 ms`** | **+89.6%** *(shader compile + sky/cel)* | WATCH |
| Console / Page / WebGL / HTTP Errors | `0 / 0 / 0 / 0` | `0 / 0 / 0 / 0` | **`0 / 0 / 0 / 0`** | Clean | PASS |
| Desktop HUD Overlaps (all 5 states) | `3` (`16,506 px²`) | `0` (`0 px²`) | **`0` (`0.0 px²`)** | Clean | PASS |
| 2P Split HUD Overlaps | `3` (`16,506 px²`) | `0` (`0 px²`) | **`0` (`0.0 px²`)** | Clean | PASS |
| Mobile `390×844` HUD Overlaps / Clipped | `4` (`31,306 px²`) | `0` / `0` | **`0` / `0`** | Clean | PASS |
| Mobile `#hud-top` Combined Height | `146 px` | `78 px` | **`60 px`** | **-23.1% tighter** | PASS |
| Mobile `#joy-base` Dimensions | `48 × 112 px` | `88 × 88 px` | **`88 × 88 px`** | Exact circle | PASS |
| Desktop `#coop-hint` Height | `52 px` (2-line box) | `52 px` (2-line box) | **`21.94 px`** (1-line ribbon) | **-57.8% slimmer** | PASS |
| `gl.getUniformLocation` / `getAttribLocation` per frame | `6–12 / 1–2` | `0 / 0` | **`0 / 0`** | Clean | PASS |
| `#hud-hearts` `innerHTML` Rebuilds | 100% of frames | `0` | **`0`** | Clean | PASS |
| HUD Mutations / Frame (1P / 2P / Mobile) | `15 / 15 / 16` | `1.0 / 1.0 / 1.0` | **`1.0 / 2.0 / 1.0`** | Clean (timer + cooldowns) | PASS |
| **Desktop 1P** Tris / Draw Calls / `bindBuffer` | `731,604` / `296` / `1,080` | `541,772` / `254` / `972` | **`528,978` / `259` / `996`** | **-2.4% tris** | PARTIAL |
| **2P Split** Tris / Draw Calls / `bindBuffer` | `1,582,614` / `566` / `2,040` | `1,181,774` / `518` / `1,980` | **`1,136,242` / `577` / `2,232`** | **-3.9% tris** | PARTIAL |
| **Mobile** Tris / Draw Calls / `bindBuffer` | `752,590` / `257` / `924` | `551,454` / `235` / `900` | **`529,509` / `246` / `952`** | **-4.0% tris** | PARTIAL |
| **SwiftShader `mean_ms`** (1P / 2P / Mobile) | `1,344 / 2,458 / 502 ms` | `655 / 1,575 / 801 ms` | **`1,341.5 / 3,780.3 / 701.0 ms`** | **+105% / +140% / -12.5%** | **REGRESSION (CPU)** |
| `game.js` / `index.html` LOC | `8,477 / 471` | `9,849 / 537` | **`10,478 / 1,119`** | `+629 / +582` | WATCH |

> **Root Cause of Desktop 1P/2P SwiftShader Regression (Actionable Fix):** `skyProg` (`game.js:120-216`) runs **3× 3-octave `cloudFbm()` = 36 `hash21()` evaluations per pixel** across the entire fullscreen quad (`921,600 px` in 1P, executed twice in 2P split) with `depthMask(false)` **before** opaque terrain — preventing early-Z rejection on every occluded pixel. Real GPUs handle this comfortably (<1 ms), but on software/low-end mobile GPUs it doubles frame time. **Quick win:** render `skyProg` *after* opaque geometry with `gl.depthFunc(gl.LEQUAL)` and `gl_Position.z = 0.9999` (instant ~60% fragment skip via early-Z) or replace `cloudFbm()` with a 128×128 tileable procedural noise `DataTexture`, alongside Sprint 02 mesh decimation + VAOs (`BUG-008`).

---

## 4. Ruthless Visual Inspection Audit (All 5 Wave 3 Screenshots Viewed via `view_file`)

### What Shipped & Verified Clean
1. **Open-Sky Teyvat Vistas (`desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`, `drawer_open.png`, `mobile_gameplay.png`):** **MASSIVE WIN.** The giant mud-brown (Forest) and burnt-orange (Desert) canyon slab walls that consumed ~60% of every Wave 2 frame are **100% gone**. Every viewport now opens onto sweeping cerulean sky, puffy cumulus clouds, soft volumetric sunbeams, layered sunlit emerald/sandstone terraces, and warm atmospheric horizon haze.
2. **Crystal-Clear Teyvat Title Screen (`desktop_title.png`):** **10/10 upgrade over Wave 2.** Zero muddy full-screen backdrop blur; live sunlit 3D valley, sakura trees, stars, and Hana shine clearly behind an obsidian-celeste gold-filigree expedition card (`448×426.09 px`), Palatino display title, diamond gold divider, clean segmented mode tray (`Solo Swap | 2P Local | Online 2P` + `✦ Cozy Co-op`), 2×2 elemental left-accent chapter cards, and zero emoji-pill clutter.
3. **Particles (`NaN` Fix) & Neon-Hexagon Removal (`desktop_gameplay.png`, `2p_split.png`, `drawer_open.png`):** **CONFIRMED.** Wave 2's chunky neon-pink/yellow hexagon puddles under Hana are **100% gone**. Crisp tiny ivory/cream sparkle-motes scatter cleanly around Hana's drop shadow in `desktop_gameplay.png`, glowing sakura petals + motes drift in `2p_split.png` (left), and golden sand motes sparkle around Ren in `2p_split.png` (right) & `drawer_open.png`.
4. **Slim Center HUD, Fixed `#story-speaker`, 3-Section Drawer & Mobile Touch HUD:**
   - **Desktop (`desktop_gameplay.png`):** Single-line translucent quest ribbon (`21.94 px` tall, `✦ Hana · Animal Paw-Totem...`), fixed rounded gold Teyvat `#story-speaker` badge (`✦ Sky-Loom` — Wave 2 bare white box bug completely gone!), sleek domain toast, golden `[T] Pet Forest Fox` pill, and crisp bottom keycap ribbon (`0.0 px²` overlap).
   - **Drawer (`drawer_open.png`):** Clean 3-section Teyvat `#hud-drawer` (**EXPEDITION CHAPTERS**, **PARTY & CO-OP**, **GRAPHICS & AUDIO**) with `✦ Cel Lit`, `Ink`, `SFX`, `✦ Cozy Co-op` active, `#coop-banner` hidden, `0.0 px²` overlap.
   - **2P Split (`2p_split.png`):** Gold-gradient split divider, clean dual-pane sky vistas, single-line `"Hana: Animal Paw-Totem · Ren: Speed-Gate Relay"` ribbon, clean keycap legend, `0.0 px²` overlap.
   - **Mobile `390×844` (`mobile_gameplay.png`):** Tight single-row top bars (`60 px` combined), crisp `88×88 px` radial gold-ring joystick, obsidian-gold elemental touch cluster (`SWAP/ACT/PULL` over `RUN/JUMP`), and `"✦ Tap: Pet Forest Fox..."` floating `24 px` clear (`0.0 px²` overlap).

### Honest Visual & Minor Functional Flaws Still Worth Fixing
1. **[P2 · Character Shader] Over-Bright Jagged Hair Angel-Ring Specular (`mobile_gameplay.png`, `2p_split.png`, `drawer_open.png`, `desktop_gameplay.png`):** Both Hana's and Ren's cel-lit hair angel-ring highlights push dark brown hair all the way to bright chalky silver-white — forming a stark jagged sawtooth stripe across the back of Hana's hair (`mobile_gameplay.png`) and a frosted/salt-and-pepper look on Ren's crown (`drawer_open.png`, `2p_split.png`). **Fix:** Cut hair halo specular amplitude ~45% and tint it warm chestnut/golden-cream rather than near-white.
2. **[P2 · Environment Asset] Residual Dark Blotches on Cherry Blossom Upper Crowns (`desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`):** While ~75% of Wave 2's harsh black cross-hatched outline stippling is gone (outlines are now delicate warm plum-rose hairlines), small blackish-charcoal/dark-indigo patches remain visible on top crevices of foreground sakura canopies. These appear baked into the `chibi_tree_pink` WebP albedo texture rather than the outline pass. **Fix:** Brighten/lift dark luma values in the `chibi_tree_pink` albedo texture (or add a gentle foliage shadow-floor clamp in `propProg`).
3. **[P2 · Performance] Fullscreen `skyProg` FBM Cost on Software/Low-End GPUs (`game.js:120-216`):** Moves 1P SwiftShader `mean_ms` from `655 → 1,341.5 ms` and 2P from `1,575 → 3,780.3 ms` (keeping P1 Gate 6 FAIL alongside `BUG-008`). **Fix:** Render `skyProg` after opaque geometry with `LEQUAL` early-Z or sample a baked 128×128 noise texture.
4. **[P3 · UI Polish] Minor Visual Rough Edges Spotted in Screenshots:**
   - **`drawer_open.png`:** In `GRAPHICS & AUDIO`, the 6th button (`Title`) wraps alone onto a lonely orphan 2nd row under `✦ Cozy Co-op`. Making those 6 buttons a tight 3×2 grid or slightly reducing horizontal padding would balance the card.
   - **`mobile_gameplay.png`:** Top-right mobile bar still shows desktop keyboard keycaps `[F] Dash` / `[G] Rescue` on a touch phone, and the 2-line mobile quest text sits over bright pink sakura blossoms with slightly light scrim contrast.
   - **`2p_split.png`:** `#hud-blessing` still uses raw emoji `🦊 Speed 3s` (breaking the otherwise cohesive `✦`/`❖` Teyvat iconography), and the gold domain toast (`Land on solid ground...`) fades slightly over bright desert sand at its left/right edges.
   - **Title & Text Parity:** Clicking `Shuffle 360` drops the leading `✦` glyph in `#title-puzzle-seed` (`"✦ 360-Puzzle Codex..."` → `"360-Puzzle Codex..."`); `game.js:2290` & `2785` still contain 2 legacy `"Girl:" / "Boy:"` strings; Chapter 4 still advertises `"Converge → Sunlit Sky"` while `endBiome: "desert"` (`game.js:3620`, `BUG-013`).
   - **`desktop_title.png` / `desktop_gameplay.png`:** Tall vertical wooden/hedge slat wall from Sector 2/3 pokes awkwardly into the upper-center skyline behind the Title card and HUD.

---

## 5. Updated 8-Pillar Co-op Benchmark Scores (Wave 1 → Wave 2 → Wave 3)

| Pillar | Wave 1 | Wave 2 | Wave 3 | W2→W3 Delta | Target Bar (S1–S3) | Honest Wave 3 Benchmark Rationale (Nora) |
|---|---:|---:|---:|---:|---:|---|
| **Graphics** | 4.8 | 5.8 | **7.3** | **+1.5** | 7.5 | Open cerulean sky dome + cumulus clouds + volumetric sunrays, `✦ Cel Lit` default + warm outlines + exact `Unlit` toggle, ambient petal/mote `NaN` fix & neon blobs eliminated; held just shy of `7.5` by over-bright hair angel-ring, residual baked sakura crown blotches, no real-time shadows, and SwiftShader `skyProg`/`BUG-008` cost. |
| **UI / UX** | 4.2 | 6.8 | **7.9** | **+1.1** | **7.8** | **Breaks S1–S3 Target Bar!** Cohesive AAA Teyvat glass/gold design system, clear sunlit Title Screen, slim 1-line quest ribbon, fixed `#story-speaker`, 3-section drawer, `60 px` compact Mobile header + gold radial touch cluster + `88×88` joystick, `0 px²` overlap everywhere; still needs volume/accessibility sliders & mobile Ping/Peek (`BUG-014`). |
| **Environment** | 4.5 | 5.2 | **6.6** | **+1.4** | 7.5 | Deleting giant mud-brown/orange canyon walls opens dramatic layered Forest & Desert sky vistas across 1P & 2P Split; still recycles 12 terrain functions, Ch4 Sky = `desert` (`BUG-013`), skyline wooden slat poke, and thin synth BGM. |
| **Story & Narrative** | 1.5 | 4.5 | **4.8** | **+0.3** | 7.2 | Polished Teyvat `#story-speaker` badges (`✦ Sky-Loom`/`Hana`/`Ren`) and active quest lines elevate presentation; narrative scope itself unchanged (2 legacy `"Girl/Boy"` strings remain at `game.js:2290, 2785`). |
| **Gameplay Feel** | 4.8 | 6.0 | **6.2** | **+0.2** | 8.2 | Crisp petal/sparkle jump-dash VFX, clean grounded shadows, and Smart Ping `null` fix sharpen moment-to-moment readability; Sprint 02 core rebuild (shared-world co-op physics in S1–S11 & pruning solo micro-widgets) still pending. |
| **Length & Pacing** | 3.4 | 3.9 | **3.9** | `0.0` | 7.8 | Unchanged in Wave 3 (visual/UI overhaul only; 12-sector pacing & Ch1 mechanic dump slated for Sprint 02). |
| **Depth & Replayability** | 3.6 | 4.8 | **4.8** | `0.0` | 7.4 | Unchanged in Wave 3 (Shuffle mod-29, star denominator, Ch4 Sky slated for Sprint 02). |
| **Co-op Comms & Netcode** | 4.4 | 6.8 | **7.1** | **+0.3** | 8.4 | All 3 Wave 2 wire/ping bugs closed (`triggerPing` `null` fix, `t: "ping"` `eid`/`sender`, `t: "win"` `stars`/`tm`/`ce`), multi-CDN failover verified (`0` leaked scripts); local PeerJS vendor, `syncPads` sync & TURN remain Sprint 02 (`BUG-012`). |
| **Overall Average** | **3.9 / 10** | **5.5 / 10** | **6.1 / 10** | **+0.6** *(+2.2 total)* | **7.7 / 10** | **UI/UX (`7.9`) now beats the Sprint 01–03 bar and Graphics (`7.3`) + Environment (`6.6`) leap into recognizable Genshin territory with 5/5 P0 gates PASS. Next quick-polish pass: tone down hair angel-ring, lift sakura crown dark spots, early-Z `skyProg` — then Sprint 02 tackles `BUG-008` & true shared-world co-op depth.** |
