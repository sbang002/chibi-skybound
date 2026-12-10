# Pod 2 — Iron Gate: Sprint 01 Wave 2 Independent QA Re-Verification

**Auditors:** Vex (Ruthless QA Lead) & Bram (Architecture & Performance Skeptic)  
**Target Build:** `/home/antigravity/sbang002/chibi-skybound` (`index.html` [537 LOC], `game.js` [9,849 LOC, 503,539 bytes], `GDD.md` [52 LOC])  
**Static Integrity (`--strict`):** `node tests/static_integrity.mjs --strict` → **9 PASS | 0 WARN | 0 FAIL (Exit 0)**  
**Live Harness:** [`tests/qa_sprint01.py`](../../../tests/qa_sprint01.py) + targeted Wave 2 feature probe (Playwright Chromium + ANGLE SwiftShader WebGL2, clean uncontended single-process benchmark)  
**Machine Telemetry:** [`qa_results.json`](./qa_results.json) (Wave 1 baseline preserved at [`qa_results_wave1.json`](./qa_results_wave1.json)) | **Backlog:** [`bug_tickets.json`](./bug_tickets.json)  
**Fresh Visual Evidence:** [`screenshots_wave2/`](./screenshots_wave2/) (`desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`, `mobile_gameplay.png`, `desktop_ping_story.png`, `desktop_drawer_open.png`)

**Overall Release Verdict:** **P0 GATE PASS — CONDITIONAL SPRINT 01 EXIT (5/5 P0 Live Gates PASS · 6/6 P0 Tickets `VERIFIED_FIXED` · 2 P1 Gates Still FAIL: Gate 6 Software 2P Frame-Throughput Floor & Gate 8 Anti-Hype/Depth Audit)**

---

## 1. Test Harness Note (Transparency & Integrity)

1. **First run (100% unmodified `tests/qa_sprint01.py`):** Completed Phases 1–3 cleanly (0 crashes, all 4 Wave 2 screenshots captured) and timed out at Phase 4 line `773` (`opage.click("#btn-host-room")`) **because Wave 2 fixed the single-CDN SPOF**: blocking only `https://unpkg.com/**` triggered `loadPeerJS()`'s new `cdn.jsdelivr.net` fallback, which succeeded, opened a live WebRTC host room, and legitimately hid `#online-actions` (`#btn-host-room`)!
2. **Surgical Phase 4 update (`tests/qa_sprint01.py:748-804`):** Split Phase 4 into **4A (Single-CDN Failover: block `unpkg.com` only)** to measure `single_cdn_spof` dynamically (instead of Wave 1's hardcoded `True`) and **4B (Full External CDN Outage: block `unpkg.com` AND `cdn.jsdelivr.net`)** to verify graceful error text, `duplicate_peerjs_scripts_leaked` cleanup, modal dismissal, and zero `pageerror`s. **Zero assertions in Gates 1–6 (overlaps, console errors, joystick dimensions, `KeyE` conflict, `Enter` focus-trap, RAF frame count) were weakened or altered.**

---

## 2. Before (Wave 1) vs After (Wave 2) Binary QA Gate Matrix

| # | QA Gate | Priority | Wave 1 | Wave 2 | Delta & Exact Live Evidence | Remaining Tickets |
|---|---|---|---:|---:|---|---|
| 1 | **Load & Asset Gate** | P0 | **PASS** | **PASS** | Clean boot in **`2,829.1 ms`** (down **48.0%** from `5,439.8 ms`) even while awaiting WebP `img.decode()`; WebGL2 `glError: 0`; `0` local 4xx/5xx errors; title card `460×590.56px` unclipped; `static_integrity.mjs --strict` = **9 PASS / 0 WARN / 0 FAIL**. | — |
| 2 | **Zero Console Error Gate** | P0 | **PASS** | **PASS** | **`0` console errors, `0` page errors, `0` failed local requests** across Desktop, 2P Split, Mobile `390×844`, and Wave 2 feature probe (Pings, Story Pill, `KeyH`, Drawer). | — |
| 3 | **Desktop HUD Layout Gate** | P0 | **FAIL** | **PASS** | **`3` overlaps (`16,505.58 px²` drawer-vs-banner; `66,283 px²` container) → `0` overlaps (`0 px²`)** across all 5 states (`cozy`, `boy_anchored`, `pip_open`, `drawer_open`, `arcade`). Opening `#hud-drawer` cleanly hides `#coop-banner`. | — (`BUG-007`, `BUG-019` fixed) |
| 4 | **Mobile HUD Layout Gate (`390×844`)** | P0 | **FAIL** | **PASS** | **`4` overlaps (`31,306 px²` total) → `0` overlaps (`0 px²`)**; `#hud-top` (`bottom: 78px`) clears `#coop-banner` (`top: 86px`) by `8 px`; `#joy-base` **`48×112 px` → `88×88 px`** circular thumbstick; `#critter-prompt-wrap` (`bottom: 696px`) clears `.touch-zone` (`top: 720px`) by `24 px` with `"Tap to Pet"` copy; `0` clipped elements; `doc_overflow_x: false`. | `BUG-014` (mobile Ping/Wave/Peek btns) |
| 5 | **Core Co-op Loop Gate** | P0 | **FAIL** | **PASS** | **`key_e_conflict`: `true` → `false`** (`KeyE` pure camera orbit, `KeyH` Hana wave); bidirectional Sector 11 ⇄ 12 Convergence Portals + `55%` quota (`149/271`) eliminate Arcade softlock (`BUG-006`); Cozy vs Arcade records isolated (`v3`, `BUG-016`); Solo-Swap tether no longer drags lagging partner (`BUG-018`); PiP `V` toggle, 4 chapters, Shuffle, `Esc` drawer all PASS with `0` NaN. | `BUG-017` (star denom), Wave 2 `KeyP` `null` bug |
| 6 | **2P Local Split Gate** | P1 | **FAIL** | **FAIL** | **Functional 2P blockers FIXED:** `enter_jump_retriggered_menu`: `true` → **`false`** (`BUG-003`), `hud_overlaps`: `3` → **`0`** (`BUG-007`), `split_divider_visible: true`, Dual Gamepad API added. **Still FAILS honestly on `perf.frames: 1 < 2`** in 1,000 ms SwiftShader window (`mean_ms: 1,575.2 ms`, **`1,181,774` tris/frame**, zero LOD/VAOs/instancing — `BUG-008`). | `BUG-008` |
| 7 | **Online 2P Resilience Gate** | P1 | **FAIL** | **PASS** | **Phase 4A (`unpkg.com` blocked):** jsDelivr fallback loaded `window.Peer` and opened room `WBY5` (`single_cdn_spof`: `true` → **`false`**). **Phase 4B (both CDNs blocked):** graceful error text, `duplicate_peerjs_scripts_leaked`: `2` → **`0`**, modal dismissible, `0` page errors. P0 `BUG-004` (`MouseEvent` checkpoint bug) & `BUG-005` (crate overwrite) verified fixed in code. *(Note: still no local `vendor/peerjs.min.js`, `syncPads` sync, or TURN — `BUG-012` stays `PARTIALLY_FIXED`.)* | `BUG-012` (partial) |
| 8 | **Gameplay Depth & Anti-Hype Audit** | P1 | **FAIL** | **FAIL** | Real Wave 2 upgrades shipped: named duo **Hana & Ren**, `#story-pill` beats/banter, Harmony Combo `1.0x–3.0x` + Surge, 3D Pings + `3-2-1` Sync Countdown, `GDD.md` parity, Dual Gamepads, ACES Desert shader, grounded props, `crumble_ledge`. **Still FAILS Anti-Hype & Architecture:** `"360-Puzzle Codex"` remains 29 solo arena micro-widgets; Sectors 1–11 (92%) still disable tether slicing/stun; Ch4 `"Sunlit Sky"` still uses `endBiome: "desert"`; Shuffle mod-29 bug unfixed; `game.js` grew to `9,849 LOC`; canopy stippling & `#story-speaker` CSS defect visible. | `BUG-008`, `BUG-011`, `BUG-013`, `BUG-014`, `BUG-015`, `BUG-017`, `BUG-020` |

**Automated Live Gate Summary:**
- **P0 Gates:** Wave 1 **`2 / 5 PASS`** → Wave 2 **`5 / 5 PASS`** (`p0_failures: []`, `overall_verdict: "PASS"`)
- **All 7 Live Automated Gates:** Wave 1 **`2 / 7 PASS`** → Wave 2 **`6 / 7 PASS`** (Gate 6 fails strictly on `BUG-008` `1.18M` tris/frame software render throughput)
- **All 8 QA Gates (incl. Manual Depth/Anti-Hype Gate 8):** Wave 1 **`2 / 8 PASS`** → Wave 2 **`6 / 8 PASS`**

---

## 3. Exact Before (Wave 1) vs After (Wave 2) Telemetry Comparison

*(Clean, uncontended single-process headless Chromium + ANGLE SwiftShader WebGL2 measurements)*

| Metric | Wave 1 (Before) | Wave 2 (After) | Change | Verdict |
|---|---:|---:|---:|---|
| Static Integrity (`--strict`) | Not run / FAIL pre-fix | **9 PASS / 0 WARN / 0 FAIL** | Clean | PASS |
| Boot to `#loading-overlay` hidden | `5,439.8 ms` | **`2,829.1 ms`** | **-48.0%** | PASS |
| Console / Page / Local HTTP Errors | `0 / 0 / 0` | **`0 / 0 / 0`** | Clean | PASS |
| Desktop HUD Overlaps (all 5 states) | `3` (`16,505.58 px²` drawer; `66,283 px²` wrap) | **`0` (`0 px²`)** | **-100%** | PASS |
| 2P Split HUD Overlaps | `3` (`16,505.58 px²`) | **`0` (`0 px²`)** | **-100%** | PASS |
| Mobile `390×844` HUD Overlaps | `4` (`31,306.16 px²` combined) | **`0` (`0 px²`)** | **-100%** | PASS |
| Mobile `#joy-base` Dimensions | `48 × 112 px` (squashed!) | **`88 × 88 px`** (circle) | Fixed | PASS |
| `KeyE` Camera/Emote Conflict | `true` (involuntary jump) | **`false`** (`KeyH` wave) | Fixed | PASS |
| 2P `Enter` Jump Re-Opens Menu | `true` | **`false`** | Fixed | PASS |
| Online 2P `single_cdn_spof` | `true` | **`false`** (jsDelivr failover) | Fixed | PASS |
| Online 2P Leaked `<script>` Tags (2x retry) | `2` | **`0`** | **-100%** | PASS |
| **Desktop 1P** `HUD mutations / frame` | `15.0` (`30` / 2f) | **`1.0`** (`2` / 2f, timer only) | **-93.3%** | PASS |
| **2P Split** `HUD mutations / frame` | `15.0` (`15` / 1f) | **`1.0`** (`1` / 1f, timer only) | **-93.3%** | PASS |
| **Mobile** `HUD mutations / frame` | `16.0` (`48` / 3f) | **`1.0`** (`2` / 2f, timer only) | **-93.8%** | PASS |
| `#hud-hearts` `innerHTML` Rebuilds | **100% of frames** (`6/6`) | **`0` (`0%` of frames)** | **-100%** | PASS |
| `gl.getUniformLocation` / frame (1P / 2P / Mob) | `6 / 12 / 6` | **`0 / 0 / 0`** | **-100%** | PASS |
| `gl.getAttribLocation` / frame (1P / 2P / Mob) | `1 / 2 / 1` | **`0 / 0 / 0`** | **-100%** | PASS |
| **Desktop 1P** Tris / Draw Calls / `bindBuffer` | `731,604` / `296` / `1,080` | **`541,772` / `254` / `972`** | **-25.9%** tris | PARTIAL |
| **2P Split** Tris / Draw Calls / `bindBuffer` | `1,582,614` / `566` / `2,040` | **`1,181,774` / `518` / `1,980`** | **-25.3%** tris | PARTIAL |
| **Mobile** Tris / Draw Calls / `bindBuffer` | `752,590` / `257` / `924` | **`551,454` / `235` / `900`** | **-26.7%** tris | PARTIAL |
| SwiftShader Frame Time `mean_ms` (1P / 2P / Mob) | `1,344 / 2,458 / 502 ms` | **`655 / 1,575 / 801 ms`** | **-51% / -36% / +60%*** | WATCH |
| `game.js` Monolith Size | `8,477 LOC` | **`9,849 LOC`** | **+1,372 LOC** | OPEN |

*\*Bram's Note on Mobile SwiftShader `mean_ms` (`502 → 801 ms`):* Even though Mobile triangles dropped 26.7%, `worldProg`'s new linear ACES Filmic `pow()` conversions and painterly `sin/cos` world-space dapple/strata run per-fragment on CPU software rasterization. Real GPUs handle ACES trivially, but decimation + VAOs + instancing (`BUG-008`) remain critical for bringing 1P under `150K` tris and 2P under `300K` tris.

---

## 4. Wave 2 Feature Live Verification & Visual Inspection Notes

### Live Wave 2 Feature Probe Results (`0` Console Errors, `0` Page Errors)
- **Named Duo Hana & Ren + `#story-pill`:** Title screen cleanly hides HUD behind backdrop (`opacity: 0` on `#hud-top`, `#coop-banner`, `#controls-hint`). On start, `#story-pill` displays `"🏮 Sky-Loom: A shattered Sky-Loom splits Blossom Gorge from Sunstone Dunes — only Hana & Ren's Red String still bridges both worlds."` with **`0.0 px²` overlap** against `#hud-top`, `#coop-hint`, and `#controls-hint` on both Desktop and Mobile. Drawer buttons show `Hana ⚡` and `Ren ⚓`.
- **3D Ping System (`KeyP`, `Digit2`, `Digit3`, `Digit4`):** All keys fire beacons, chimes, and auto-PiP peek without errors. **`Digit3` SYNC 3-2-1 Countdown** executed the full sequence live: `"⏱ 🎀 Hana: SYNC COUNTDOWN — 3..."` → `"⏱ SYNC COUNTDOWN — 2..."` → `"✨ GO!! JUMP / ACT TOGETHER!"`. `Digit2` fired `"⚓ 🎀 Hana: Anchor Now!"`, `Digit4` fired `"🆘 🎀 Hana: Need Help!"`.
- **`KeyE` vs `KeyH`:** Holding `KeyE` triggered **0** toast changes, **0** emotes, and **0** jumps; pressing `KeyH` fired `"🎀 Hana waved & cheered! (H: Wave · P / 1-4: 3D Ping · V: Peek)"`.

### Visual Screenshot Audit (`village/pods/pod2_qa/screenshots_wave2/`)
- **[`desktop_title.png`](./screenshots_wave2/desktop_title.png):** Crisp title modal over clean blurred cherry-blossom backdrop (`BUG-019` HUD bleed completely eliminated). Still advertises `Converge → Sunlit Sky` on Chapter 4 (`BUG-013`).
- **[`desktop_gameplay.png`](./screenshots_wave2/desktop_gameplay.png):** **Hana** renders with full crisp WebP textures mid-flip (zero hot-pink spawn strobing — `BUG-010` fixed!), Forest Fox sits sharply beside her, cherry blossom tree is grounded cleanly on the left terrace (no longer sliced into the canyon cliff — `BUG-011`). **Two visible nitpicks remain:** (1) interior black outline stippling blotches inside close-up pink blossom canopies (`BUG-011`); (2) sharp bare white 1px rectangle around `🏮 Sky-Loom` in `#story-pill` (see Wave 2 Defects below).
- **[`2p_split.png`](./screenshots_wave2/2p_split.png):** Both **Hana** (left) and **Ren** (right) render fully textured (zero hot-pink flash); `#hud-drawer` did NOT reopen on `Enter` jump (`BUG-003` fixed); right-pane Desert sand is balanced warm golden-ochre/cream with subtle dapple (no blinding white blowout!) and desert ruin arch sits firmly grounded on the right terrace (`BUG-011`); bottom 2P hint cleanly names `Hana:` and `Ren:` with `0` overlap against `"Press , to Pet Desert Fennec"`.
- **[`mobile_gameplay.png`](./screenshots_wave2/mobile_gameplay.png):** Dramatic night-and-day turnaround (`BUG-001` fixed!): compact 2-row `#hud-top`, `#coop-banner` + `#story-pill` stacked cleanly underneath with `8 px` margin, perfect `88×88 px` circular `#joy-base`, ergonomic 2-row right action cluster (`SWAP/ACT/PULL` over `RUN/JUMP`), and `"🦊 Tap to Pet Forest Fox"` floating `24 px` clear above touch controls.
- **[`desktop_ping_story.png`](./screenshots_wave2/desktop_ping_story.png) & [`desktop_drawer_open.png`](./screenshots_wave2/desktop_drawer_open.png):** 3D cyan (`Sync 3-2-1`) and pink (`Need Help`) diamond Ping Beacons render cleanly in-world alongside auto-popped bottom-right PiP Partner Peek; pressing `Esc` displays `#hud-drawer` cleanly with `#coop-banner` hidden (`0 px²` overlap).

### Newly Discovered Wave 2 Defects (For Pod 1 Quick Cleanup)
1. **[P2 · Controls] Smart Ping `null` Default-Parameter Bug (`game.js:3598, 5466, 5500, 5761`):** `KeyP`, Middle-Click, and Gamepad `RB` call `triggerPing(ch, null)`. Because JavaScript default parameters (`calloutId = "SMART"`) only fire on `undefined` (not `null`), `resolvedId === "SMART"` is ALWAYS `false` — Smart Ping silently falls back to `LOOK_HERE` every time instead of resolving `HELP` / `ANCHOR_NOW`! *(Fix: pass `"SMART"` or `undefined`, or check `if (!resolvedId || resolvedId === "SMART")`.)*
2. **[P2 · UI] `#story-speaker` Undefined CSS Utility Classes (`game.js:3776-3781`):** Assigns `bg-pink-500/30 text-pink-200 border-pink-300/30` (and `sky`/`amber` equivalents) which do not exist in `index.html` `<style>` (evading `static_integrity.mjs` because assigned via a local variable `badgeBg`). Computed style resolves to `background: rgba(0,0,0,0)` and a bare sharp white `1px solid` rectangle around speaker badges. Also `MECHANIC_SPECS` hints in `#coop-hint` (`game.js:1969-1998`) still display legacy `"Girl:"` / `"Boy:"` copy directly above `#story-pill`.
3. **[P2 · Netcode] Minor Wave 2 Wire Field Mismatches (`game.js:3642, 4007`):** `t: "win"` sender omits `stars`/`tm`/`ce` fields expected by receiver (`game.js:9503-9505`), and `t: "ping"` sender sends `charKey` without `eid` while receiver (`game.js:9566-9570`) inspects `msg.eid` & `msg.sender`.

---

## 5. Bug Ticket Status Tally (`BUG-001`..`BUG-020`)

- **P0 Tickets (6):** **6 `VERIFIED_FIXED`** (`BUG-001`, `BUG-002`, `BUG-003`, `BUG-004`, `BUG-005`, `BUG-006`) · **0 `PARTIALLY_FIXED`** · **0 `OPEN`**
- **P1 Tickets (10):** **4 `VERIFIED_FIXED`** (`BUG-007`, `BUG-009`, `BUG-010`, `BUG-016`) · **6 `PARTIALLY_FIXED`** (`BUG-008`, `BUG-011`, `BUG-012`, `BUG-013`, `BUG-014`, `BUG-015`) · **0 `OPEN`**
- **P2 Tickets (4):** **2 `VERIFIED_FIXED`** (`BUG-018`, `BUG-019`) · **2 `PARTIALLY_FIXED`** (`BUG-017`, `BUG-020`) · **0 `OPEN`**
- **Total:** **`12 VERIFIED_FIXED` | `8 PARTIALLY_FIXED` | `0 OPEN`** *(plus 3 minor Wave 2 follow-up defects logged above)*

---

## 6. Updated Sprint 01 Exit Score Estimate (vs 9-Game Co-op Benchmark)

| Pillar | Wave 1 Score | Wave 2 Score | Delta | Target Bar (S1–S3) | Honest Wave 2 Rationale |
|---|---:|---:|---:|---:|---|
| **Graphics** | 4.8 | **5.8** | +1.0 | 7.5 | Spawn hot-pink bug fixed, WebP decode awaited, ACES golden-ochre sand, grounded props, `crumble_ledge`; still lacks shadows, water shader, & canopy stippling fix. |
| **UI / UX** | 4.2 | **6.8** | +2.6 | 7.8 | Zero overlaps on Desktop & Mobile `390×844`, `88×88` joystick, `KeyE`/`Enter` fixed, Dual Gamepads, clean title screen; still needs volume sliders, mobile Ping/Peek, & `#story-speaker` CSS fix. |
| **Environment** | 4.5 | **5.2** | +0.7 | 7.5 | Grounded corner landmarks, dappled sandstone/grass shaders, audio compressor; still recycles 12 terrain functions, Ch4 Sky = `desert`, single-oscillator BGM. |
| **Story & Narrative** | 1.5 | **4.5** | +3.0 | 7.2 | Named duo **Hana & Ren**, `#story-pill`, 4-chapter prologues/milestones/epilogues, 7 banter pools; still text-only with `#story-speaker` CSS bug & legacy `"Girl/Boy"` hints. |
| **Gameplay Feel** | 4.8 | **6.0** | +1.2 | 8.2 | Harmony Combo (`1.0x–3.0x`) + Surge, 3D Pings + 3-2-1 Sync, softlock fixed, Cozy/Arcade split, Solo tether fixed; still 29 solo arena widgets & 92% separation. |
| **Length & Pacing** | 3.4 | **3.9** | +0.5 | 7.8 | Bidirectional S11⇄S12 portals + `55%` quota + Sector Split PBs help Arcade pacing; 12-sector (~25m) corridor bloat & Ch1 mechanic dump remain for Sprint 02. |
| **Depth & Replayability** | 3.6 | **4.8** | +1.2 | 7.4 | Isolated Cozy/Arcade `S+`–`C` records (`v3`), split PBs, Harmony Surge chase; Shuffle mod-29 bug, star denominator overflow, and Ch4 Sky remain. |
| **Co-op Comms & Netcode** | 4.4 | **6.8** | +2.4 | 8.4 | Checkpoint `MouseEvent` & crate authority fixed, multi-CDN failover + 0 script leaks, mode/win sync, 3D Pings + auto-PiP; still needs local PeerJS vendor, `syncPads` sync, TURN, RTT pill, & `KeyP` `null` fix. |
| **Overall Average** | **3.9 / 10** | **5.5 / 10** | **+1.6** | **7.7 / 10** | **Strong, earned Sprint 01 stabilization (+1.6 pts) with all 6 P0s closed; Sprint 02 must attack `BUG-008` (LOD/VAOs/modularize) & `BUG-013` (true shared-world co-op depth & Ch4 Sky) to break 7.0+.** |
