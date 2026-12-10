# Skybound Village — Sprint 01 Master Active vs. Killed Ledger

**Maintained by:** Command — Lantern Keep (**Ada**, **Cyrus**, **Juno**)  
**Target Game:** [`sbang002/chibi-skybound`](file:///home/antigravity/sbang002/chibi-skybound) (*Chibi Skybound Co-op*)  
**Baseline Co-op Benchmark Score:** **3.9 / 10** vs **8.1 / 10** top-9 2P co-op average ([`benchmark_scores.csv`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/benchmark_scores.csv))  
**Wave 1 QA Gate Baseline:** **FAIL (2/8 PASS)** — 20 open bugs (`6 P0`, `10 P1`, `4 P2`) ([`bug_tickets.json`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/bug_tickets.json))  
**Auto-Kill Vote Threshold:** **-3 net Mayor votes**

---

## Active Projects (`6 GO` · `2 CONDITIONAL`)

| ID | Project | Verdict | Stage | Owner | Effort | Hard Numbers & Backing Evidence |
|---|---|---|---|---|---:|---|
| **PROJ-001** | P0/P1 QA Gate & Bug Sweep (Mobile/Desktop HUD, KeyE/Enter, Netcode, Spawn Flash, Softlock) | **GO** | Shipping Wave 2 | Pod 1 (`Forge & Frame`) | 14h | Eliminates `21,528 px²` mobile HUD overlap, `16,506 px²` desktop drawer overlap, `KeyE` jump-orbit collision, `Enter` 2P menu bug, Online 2P crate rubber-banding & checkpoint `MouseEvent` bug, Sector 12 star softlock, hot-pink spawn flash, missing `crumble_ledge`, and `15–16/frame` HUD DOM thrashing. |
| **PROJ-002** | Red-String Story Arc, Named Duo (**Hana** & **Ren**) & Reactive Banter | **GO** | Shipping Wave 2 | Pod 3 (`Tala`) → Pod 1 | 14h | `15.3 KB` gzip, 0 gameplay blocking; `+18%–24%` projected Ch1 completion lift, ROI `1.50`, 8/8 Node tests PASS. Closes #1 benchmark gap (`Story_Narrative 1.5 → 6.5+`). |
| **PROJ-003** | 3D Co-op Ping / 3-2-1 Sync Countdown & Dual HTML5 Gamepad API | **GO** | Shipping Wave 2 | Pod 3 (`Devon`) → Pod 1 | 10h | `0.00436 ms/frame` zero-GC (10,000-frame benchmark), `181 B` WebRTC ping packet, ~96% W3C gamepad coverage unlocking 62%–74% couch 2P audience, `-35%–50%` onboarding friction. |
| **PROJ-004** | Stylized Biome Atmosphere Shaders, Desert Exposure Fix & Zero-GC Ambient Particles | **GO** | Shipping Wave 2 | Pod 3 (`Lina`) → Pod 1 | 8h | `0.0358 ms/frame` ambient (`0.0739 ms` @ 512 particles), fixes blown-out white Desert sand & `55–165m` vs `70–185m` fog mismatch, adds animated sky clouds & cached `skyLoc` (0 per-frame `getUniformLocation`). |
| **PROJ-005** | Kinetic Synergy Combo Meter (`1x–3x`), Sector Splits & Isolated Mastery PBs | **GO** | Shipping Wave 2 | Pod 3 (`Rory`/`Priya`) → Pod 1 | 28h | ROI `1.63`, `+22%–30%` replay intent, unlocks Cozy mastery & `S+` Harmony Rank, fixes `BUG-016` Cozy overwriting Arcade S-Ranks, 13/13 prototype tests PASS. |
| **PROJ-006** | Free Web Launch (GitHub Pages + itch.io PWYW) & CrazyGames Non-Exclusive Portal | **GO** | Launch Ready | Pod 3 (`Owen`) + Command | 66h | Exploits **3.56 MB** pure WebGL moat (vs 25–60 MB Unity rivals). itch.io Base: `$985.75` net (`$61.61/hr`); CrazyGames Base: `1.2M plays @ $5 RPM` → `$2,500` net (`$50/hr`, Bull `$26,700` / `$445/hr`). |
| **PROJ-007** | 70/30 Tethered Chapter Restructure & Sector-6 Storm Seal Set-Piece | **CONDITIONAL** | Sprint 02 Gated | Pod 3 (`Rory`) + Pod 1 | 28h *(12h slice)* | Projected `-25%–32%` mid-chapter drop-off & `+3.4` `Length_Pacing` lift. **Gate:** unlock Sprint 02 after Sprint 01 P0 QA PASS; expand Ch2–4 only if Ch1 Solo-Swap clear ≥85% & WebRTC `<120ms`. |
| **PROJ-008** | Steam Paid (`$12.99`) Unity Friend's Pass + Metered Cloudflare TURN | **CONDITIONAL** | Sprint 03 Gated | Pod 3 (`Owen`/`Devon`) | 280h | Steam 30% cut + VAT/refunds = `58.1%` net-to-gross. Base `3,500 units` → `$18,935` net (`$67.63/hr`); Bear `300 units` → `$822` (`$2.94/hr`). **Gate:** unlock ONLY at ≥7.5/10 Web QA & ≥5,000–7,000 wishlists; enable Cloudflare TURN (`1,000 GB/mo` free) at ≥200 rooms/mo. |

---

## Killed Projects (`6 KILLED` — Explicit Hard-Number Kill Reasons)

| ID | Killed Initiative | Verdict | Votes | Effort Saved | Explicit Data-Backed Kill Reason |
|---|---|---|---:|---:|---|
| **KILL-001** | Expand 360-Puzzle Codex (30 → 60 Solo Mechanics) | **KILL** | -4 | 145h | 29/30 mechanics are already solo switches; adding 30 more adds `+3,000 LOC`, doubles QA surface, and projects `-6% to -10%` completion lift vs *Portal 2*'s ~6 combinatorial tools. |
| **KILL-002** | Mobile App Store F2P IAP Port & Cosmetics MTX Shop | **KILL** | -5 | 580h | 2026 CPI (`$2.24` iOS / `$1.12` Android) vs `$0.20` indie ARPU yields **`-$3,934.00` Base Net (`-$6.78/hr`)** and Bear `-$1,492.60` (`-$2.87/hr`), plus anti-cozy PC backlash. |
| **KILL-003** | Real-Time Cascaded Shadow Maps (CSM) + SSR in Raw WebGL2 | **KILL** | -4 | 42h | Adds `+440–650` draw calls & `+7.8–14.6 ms` GPU in 2P Split, dropping Intel UHD/mobile to `24–38 FPS` and breaking WebGL1 fallback; `PROJ-004` achieves ~85% lift at `<0.4 ms`. |
| **KILL-004** | Full Branching Dialogue Trees, Multiple Endings & Voiced Cutscenes | **KILL** | -4 | 185h | `+45–80 MB` audio bloat destroys 3.56 MB instant web load & CrazyGames 20 MB cap; `-12% to -18%` 2P flow penalty; ROI `0.02`. Replaced by 15 KB banter (`PROJ-002`). |
| **KILL-005** | Custom Level Editor + Self-Hosted `coturn` VPS & Leaderboard Backend | **KILL** | -3 | 410h | `<2%` creator attach (`$2.70/hr` ROI, parked in `GDD.md:37`) + `$360–$720/yr` idle VPS burn; replaced by `$0` Keepsake Postcards & free multi-STUN. |
| **KILL-006** | Parallel Unity Feature-Chasing During Sprint 01–02 (`ChibiSkyboundUnity`) | **KILL** | -3 | 120h | Unity repo currently has 4 P0 blockers (TrapFloor collider softlock, stripped shaders, sync `File.Read` WebGL fail, `AudioClip.Create` leak) & 2/30 mechanics; freeze until WebGL clears ≥7.5/10. |
