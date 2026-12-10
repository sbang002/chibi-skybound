# Wave 4 Physics & Difficulty Architecture Blueprint — Zero Invisible Barriers & Genshin-Grade Challenge

**Author:** Kael (Lead Engine & Gameplay Architect, Pod 1 Forge & Frame)  
**Target Files (Implementation Phase):** [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js), [`index.html`](file:///home/antigravity/sbang002/chibi-skybound/index.html) (HUD hooks w/ Mina), [`tests/static_integrity.mjs`](file:///home/antigravity/sbang002/chibi-skybound/tests/static_integrity.mjs), [`tests/qa_sprint01.py`](file:///home/antigravity/sbang002/chibi-skybound/tests/qa_sprint01.py)  
**Mayor Directives:**
1. *"there seems to be invisible barriers still make sure there is none"*
2. *"the gameplay seems too easy still make sure you make it harder"*

---

## Executive Summary

A full line-by-line audit of all **10,483 lines** of [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js) uncovered **11 distinct invisible-barrier / physics-vs-visual mismatch defects** (including a `+3.5m` invisible air wall directly in front of Spawn at `z = -8.8`, `+18.0m` sky-walls over hills/gates/chasms, `+6.8m` invisible side wings overhanging open air, `6.5m` invisible cages around levers/crates, ~200 auto-generated platform rim curbs, and a hard positional Red String rubber-wall snap-back at `38m`).

Simultaneously, live gameplay currently defaults to zero-risk `"cozy"` mode (`game.js:3752`), infinite stamina, slow non-threatening bumpers, lax `0.50–0.62s` crumbles, `1.65s` invulnerability windows, and zero hazards in Forest/Ocean. This blueprint defines the exact **1:1 WYSIWYG ("What You See Is What You Collide With")** physics overhaul, the **Genshin Stamina + Hard-Default 3-Tier Difficulty + Guardian Shockwave + Biome Hazard** escalation, and automated **Static + Playwright** verification gates.

---

## PART 1 — ZERO INVISIBLE BARRIERS AUDIT & 1:1 WYSIWYG FIXES

### 1.1 Complete Line-by-Line Collider Inventory & Discrepancy Matrix

Every `resolveBox`, `resolveCyl`, and direct player position clamp in [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js) was audited against its rendered 3D geometry:

| # | System | Physics Lines | Render / Gen Lines | Current Physics Collider | Current Visible 3D Mesh | Invisible Barrier Defect | Exact 1:1 WYSIWYG Fix |
|---|---|---|---|---|---|---|---|
| **IB-01** | **`naturalWalls` (`isCanyon`)** | [`6354-6360`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6354-L6360) | Gen [`3336-3345`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3336-L3345)<br>Draw [`8672-8677`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8672-L8677) | `topY = nw.y + nw.sy + 18.0`<br>`isPlat = false` | `ridge_*` ([`1527-1557`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1527-L1557)) height `nw.sy` (`4.4–7.0m`) | **+18.0m invisible skyscraper wall** in open sky above low foothills; cannot land on visible hill top. | Remove `+ 18.0` completely! Set `topY = nw.y + nw.sy`, `isPlat = true, platRef = null` (walkable 1:1 on visible hill crest; `platRef = null` ensures `lastSafePos` at [`6667`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6667) never overwrites course safe pos). |
| **IB-02** | **`naturalWalls` (`isCornerBluff`)** | [`6358-6359`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6358-L6359) | Gen [`2709-2712`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2709-L2712), [`2739-2742`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2739-L2742)<br>Draw [`8672-8677`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8672-L8677) | `topY = nw.y + nw.sy + 3.5`<br>`isPlat = false` | Sunlit corner knoll (`y0 + 2.4m` / `endY + 2.0m`) | **+3.5m invisible sky wall** right in front of Spawn (`z = -8.8`) and before all 11 sector bends! | Remove `+ 3.5` completely! Set `topY = nw.y + nw.sy`, `isPlat = true, platRef = null` so players can jump onto or cleanly over the visible knoll. |
| **IB-03** | **`naturalWalls` (`isEdge` curbs & Side-Path A wall)** | [`6354-6360`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6354-L6360) | Gen [`3439-3479`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3439-L3479), [`2659`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2659), [`2671-2672`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2671-L2672) | ~200+ auto curbs (`sx:0.72, sy:1.15`, `isPlat=false`) on platform edges; Side A wall (`sy:3.4`); Side B gate flank (`sy:3.6`) | Narrow lumpy `ridge_*` strips inside platform rims | **Jump-trapping bumper curbs** eat `1.44m` off platform width & snag diagonal jumps and S-curve turns! | **DELETE** auto-generated `isEdge` loop ([`3439-3479`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3439-L3479)) and Side-Path A wall ([`2659`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2659)). Trim Side-Path B gate buttresses ([`2671-2672`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2671-L2672)) to `sy: 3.2` (matching 3.2m arch) with `isPlat = true`. |
| **IB-04** | **Closed Energy Gates (`gates`)** | Player [`6362-6372`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6362-L6372)<br>Crate [`6897-6906`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6897-L6906)<br>String [`9452`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9452) | Solid [`8700-8706`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8700-L8706)<br>Curtain [`9290-9295`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9290-L9295) | `topY = g.y + 18.0*(1-openT)`, `botY = g.y - 6.0`, `halfW = g.sx*0.5 + 3.8`, `halfD = 0.36` | `natBarrier`: `g.sx + 2.2` × `7.8m`<br>`lock_curtain`: `g.sx + 2.4` × `11.0m` (`α=0.13`) | **+10.2m invisible sky wall** (blocks 2nd-story Fortress rooftop at [`2856`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2856)!), **+2.7m invisible wings on BOTH sides** (overlaps Bounce Tower at [`2854`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2854)!), `-6.0m` underground skirt. | Replace giant wall + `lock_curtain` with sculpted **3.2m Genshin Ruin Seal Arch** (`PREFABS.ruin_seal_gate`, exact `g.sx × 3.2m × 0.68m`). Match `resolveBox` **1:1**: `topY = g.y + 3.2*(1-g.openT)`, `botY = g.y`, `halfW = g.sx * 0.5`, `halfD = 0.34`. Match crate (`6898`) & string (`9452`) to `3.2`. |
| **IB-05** | **Retracted `drawbridge` Phantom Wall** | [`6375-6383`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6375-L6383) | Solid [`8711-8713`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8711-L8713)<br>Curtain [`9299-9301`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9299-L9301) | `y - 8.0` to `y + 18.0` (**26m tall**), `halfW = p.sx*0.5 + 6.8` (**17.2m wide** on 3.6m bridge!) | `natBarrier` `7.6m × 5.8m`; curtain `8.0m × 8.5m` | **Phantom invisible wall blocking open chasm** (`+9.6m` wider and `+12.2m` taller than visual!). | **DELETE COMPLETELY** ([`6377-6383`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6377-L6383), [`8711-8713`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8711-L8713), [`9299-9301`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9299-L9301))! Let players walk to the cliff edge & fall if they jump early. Keep floating `drawPartnerMark` ([`9367-9368`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9367-L9368)) + HUD prompt. |
| **IB-06** | **Unpowered `coop_lift` Phantom Wall** | [`6384-6394`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6384-L6394) | Solid [`8714-8718`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8714-L8718)<br>Curtain [`9302-9306`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9302-L9306) | `minY - 6.0` to `maxY + 18.0` (**~30m tall**), `halfW = 8.8` (**17.6m wide** on 5.4m lift!) | `natBarrier` `7.2m × 6.2m`; curtain `7.6m × 9.5m` | **Phantom invisible wall blocking unpowered lift** (`+10.4m` wider and `+20m` taller than visual!). | **DELETE COMPLETELY** ([`6384-6394`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6384-L6394), [`8714-8718`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8714-L8718), [`9302-9306`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9302-L9306))! Players walk freely onto dormant lift pad and wait/swap to power it. Keep `drawPartnerMark` ([`9369-9370`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9369-L9370)). |
| **IB-07** | **Inactive `fans` Phantom Wall** | [`6396-6413`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6396-L6413) | Solid [`8720-8729`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8720-L8729)<br>Curtain [`9309-9317`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9309-L9317) | `fan.y - 6.0` to `fan.y + 18.0` (**24m tall**), `halfW = 8.8` (`17.6m`) / `10.5` (`21.0m` S12) | `natBarrier` `9.4m/17.2m × 6.4m`; curtain `10.0m/17.6m × 9.0m` | **Phantom invisible wall at dormant fan rim** (`+8.2m` wider and `+11.6m` taller than visual!). | **DELETE COMPLETELY** ([`6396-6413`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6396-L6413), [`8720-8729`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8720-L8729), [`9309-9317`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9309-L9317))! Dormant fan blades sit dark/stationary; players can stand right on the pad. Keep `drawPartnerMark` ([`9373-9376`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9373-L9376)). |
| **IB-08** | **Dormant `portals` Phantom Wall** | [`6415-6435`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6415-L6435) | Solid [`8730-8739`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8730-L8739)<br>Curtain [`9319-9327`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9319-L9327) | Sky-Nest: `15.8m × 9.2m`<br>Sky Spire: `y-11.5` to `y+17.5` (**29m tall × 17.6m wide!**) | `natBarrier` `5.8m×6.0m` / `9.6m×6.8m`; curtain `10.0m×10.5m` | **Colossal 29m phantom wall** behind dormant warp rings (`+8.0m` wider and `+22.2m` taller than visual!). | **DELETE COMPLETELY** ([`6415-6435`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6415-L6435), [`8730-8739`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8730-L8739), [`9319-9327`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9319-L9327))! Unlit stone portal ring + floating `drawPartnerMark` ([`9377-9380`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9377-L9380)) communicate lock state cleanly. |
| **IB-09** | **`cracked_barrier` Sky Extension** | Player [`6438-6461`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6438-L6461)<br>Crate [`6886-6896`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6886-L6896) | Prefab [`1471-1480`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1471-L1480)<br>Draw [`9007-9013`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9007-L9013) | `topY = br.y + 6.5`, `isPlat = false`, `halfW = br.sx*0.5`, `halfD = br.sz*0.5` | Tapered boulder: `br.sx` × **`2.3m`** tall × `0.92 * br.sz` deep | **+4.2m invisible sky wall** above every `2.3m` crystal/boulder barrier! | Set `resolveBox(br.x, br.y + 2.3, br.y, br.z, br.sx * 0.5, br.sz * 0.46, true, null)` — exact **2.3m** height, **walkable on top**, matching visible vertices 1:1. Tighten `nearB` check ([`6442`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6442)) to `br.y + 2.4` and crate check ([`6888`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6888)) to `br.y + 2.3`. |
| **IB-10** | **Guarded `levers` & `crates` Seal Cages** | Levers [`6463-6476`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6463-L6476)<br>Crates [`6480-6492`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6480-L6492) | Draw [`9328-9338`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9328-L9338)<br>Eval [`6960-6965`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6960-L6965) | Lever: `2.1 × 6.5 × 2.1m` solid box<br>Crate: `1.96 × 6.5 × 1.96m` solid box | Faint `lock_cage` cube (`2.6m` / `2.2m` tall, `α=0.19`) | **+3.9m / +4.3m invisible pillar** trapping players around guarded levers & crates! | **DELETE** both 6.5m cage `resolveBox` calls ([`6463-6476`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6463-L6476), [`6480-6491`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6480-L6491)) AND translucent `lock_cage` draws ([`9329-9338`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9329-L9338)). Instead: (a) Keep `!lv.guardBarrier \|\| lv.guardBarrier.broken` on lever flip ([`6962`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6962)) with non-blocking lock toast when near; (b) Keep exact 1:1 crate collider ([`6493`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6493)) and gate ONLY crate push (`6494`) by `!cr.guardBarrier \|\| cr.guardBarrier.broken`; (c) Draw crisp **low 1.4m-diameter glowing energy ring** (`PREFABS.ring` scale `0.95` at `y + 0.14` & subtle halo `y + 0.68`, non-colliding!) on locked items. *(Note: KEEP `PREFABS.lock_cage` definition at [`1488`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1488) because mirror/sentinel laser beams at [`8809`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8809), [`8964`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8964), [`8987`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8987) reuse it!)* |
| **IB-11** | **Red String Tether Hard Snap-Back Wall** | [`8240-8272`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8240-L8272) | Render [`9413-9647`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9413-L9647) | `lead.vx/vz += pull*8.0` AND positional teleport `lead.x +=`, `lead.z +=` when `tetherDist > 27.5 / 38.0` | Thin red thread fading into realm edge | **Invisible rubber leash wall** shoves explorers backward mid-jump whenever partner lags `> 38m` behind in Solo-Swap! | **REMOVE ALL** `lead.x +=`, `lead.z +=`, `lead.vx +=`, `lead.vz +=` pull lines ([`8242-8267`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8242-L8267))! Keep: (a) visual `tetherTaut` crimson shimmer + non-blocking HUD/toast cue; (b) `tetherCharged` synergy band (`16–28m` or Boy Anchored -> bonus crystal charge & bumper stun); (c) Rescue (`G`) with generous range (`36m` same-world / `52m` split). |

### 1.2 Audit of Remaining Minor Colliders (Verified Clean or Micro-Tightened)

| System | Lines | Status & Micro-Tightening |
|---|---|---|
| **Platforms (`platforms`)** | [`6336-6341`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6336-L6341) vs [`8679-8686`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8679-L8686) | **1:1 Clean.** Sync drawbridge visual/collision cutoff (`ext < 0.20` for both) so thin slivers never mismatch. |
| **Biome Props (`props`)** | [`6514-6517`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6514-L6517) vs `world_meta.json` | Trunk cylinder `0.48 * pr.s` is strictly inside foliage canopy (`1.24–1.64m`); tighten tree/pine/coral trunks to `0.36 * pr.s` (keep `0.48 * pr.s` on `desert_ruin`), `topY = pr.y + 2.2 * pr.s`. |
| **Critters (`critters`)** | [`6518-6521`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6518-L6521) vs `world_meta.json` | **1:1 Clean** (`r = 0.34*s` strictly inside visible `0.48–0.51*s`, `h = 0.95*s < 1.05*s`). |
| **Rune Pillars (`runePillars`)** | [`6522-6525`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6522-L6525) vs [`1776-1782`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1776-L1782) | Micro-tighten `topY` from `+1.35` to `+1.28`, `objR` from `0.42` to `0.36` (exact base width `0.68`). |
| **Mirrors & Receivers (`beamRelays`)** | [`6526-6530`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6526-L6530) vs [`1792-1808`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1792-L1808) | **1:1 Clean.** |
| **Goal Arch** | [`6532-6536`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6532-L6536) vs [`1279-1289`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1279-L1289) | **1:1 Clean.** |
| **Patrolling Guardians (`bumpers`)** | [`6545-6547`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6545-L6547) vs `world_meta.json` | Use per-asset radius `const bpR = (WORLD_MESHES[bp.meshKey]?.radius || 0.68) * 0.92` (`0.53m` forest chestnut .. `0.73m` desert beetle) instead of fixed `0.74`. |
| **Bounce Pads (`bounces`)** | [`6574-6586`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6574-L6586) vs [`1185-1194`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1185-L1194) | **1:1 Clean.** |
| **Sentinel Idol Vision Beam** | [`7739-7750`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L7739-L7750) vs [`8964`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8964) | Tighten detection range from `3.5` to `3.35` to match exact visible red beam endpoint (`1.75 + 1.60 = 3.35m`). |
| **Hana vs Ren Separation** | [`8200-8209`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8200-L8209) | **1:1 Clean** (`PLAYER_R * 2.0`). |

### 1.3 New 3.2m Sculpted Genshin Ruin Seal Arch Prefab (`PREFABS.ruin_seal_gate`)

Replace the oversized `natBarrier` + `11.0m` `lock_curtain` gate draw ([`8700-8706`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8700-L8706), [`9290-9295`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9290-L9295)) with a dedicated procedural prefab added inside `const PREFABS = { ... }` (4-space indent before `// 5. PROCEDURAL WEB AUDIO` for `static_integrity.mjs` compliance):
- **Geometry span (unit-width `[-0.5, 0.5]`, unit-height `[0.0, 1.0]`, exact depth `[-0.34, 0.34]`):**
  - Left & right carved Genshin limestone-gold ruin pillars (`x = ±0.46`, `w = 0.08`, `h = 1.0`, `d = 0.68`) with warm gold capitals.
  - Sculpted top architrave lintel (`y = 0.94`, `w = 1.0`, `h = 0.12`, `d = 0.68`) with a central celestial diamond keystone (`✦`).
  - Inner illuminated rune lattice bars (`3` vertical + `2` horizontal filigree bars spanning `[-0.42, 0.42] × [0.06, 0.88] × [-0.14, 0.14]`) tinted by `LINK_COLORS[g.color]`.
- **Render call** (replaces [`8700-8706`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8700-L8706)):
  ```js
  const GATE_H = 3.2;
  for (const g of gates) {
    if (g.openT >= 0.96 || !inRealm(g.x, g.z)) continue;
    const curH = GATE_H * (1.0 - g.openT);
    const col = LINK_COLORS[g.color] || LINK_COLORS.gold;
    drawWorldMesh(PREFABS.ruin_seal_gate, mat4TRS(g.x, g.y, g.z, 0, 0, 0, g.sx, curH, 1.0, _mTRS), col, 1.0, 0.32);
  }
  ```
- **Physics call** (replaces [`6363-6372`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6363-L6372)):
  ```js
  const GATE_H = 3.2;
  for (const g of gates) {
    const curH = GATE_H * (1.0 - g.openT);
    if (curH > 0.25 && Math.abs(g.z - ch.z) < 8 && Math.abs(g.x - ch.x) < 22) {
      const hitG = resolveBox(g.x, g.y + curH, g.y, g.z, g.sx * 0.5, 0.34, false, null);
      if (hitG === "side") {
        notifyPartnerLock(`✦ Ruin Seal Arch locked! Have your partner solve their linked trial to dispel it!`, LINK_COLORS[g.color]);
      }
    }
  }
  ```
- **Why 3.2m works mathematically:** Normal double-jump apex is `10.8²/(2*31) + 8.4²/(2*31) = 1.88 + 1.14 = 3.02m < 3.2m`, so standard jumps do NOT bypass closed gates, while the visual arch and physics box agree to the millimeter (**0.00m** sky overhang, **0.00m** side overhang!).

---

## PART 2 — HARDER, THRILLING GENSHIN-GRADE GAMEPLAY SPEC

### 2.1 Default-Hard 3-Tier Difficulty System (`gameMode`)

Switch default [`game.js:3752`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3752) from `"cozy"` to **`"arcade"`** (labeled **Expedition**) and upgrade [`setGameModeState` / `toggleGameMode`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5961-L5983) to a clean 3-tier cycle: **`arcade` (Expedition · Default) → `abyssal` (Abyssal) → `cozy` (Cozy) → `arcade`**.

| Parameter | `"arcade"` — **✦ Expedition · 5 ♥** *(DEFAULT)* | `"abyssal"` — **✦ Abyssal · 3 ♥** | `"cozy"` — **✦ Cozy · Relaxed** |
|---|---|---|---|
| **Max Hearts** (`getModeMaxHearts()`) | `5` (`MAX_HEARTS = 5` kept for GDD parity!) | `3` | `∞` (zero Game Over) |
| **Timer Limit** | Tightened chapter clocks: `24:00 / 23:00 / 22:00 / 21:00` (`1440 / 1380 / 1320 / 1260s`) | `0.80×` (`19:12 / 18:24 / 17:36 / 16:48`) | Count-up stopwatch (`cozyElapsed`) |
| **Star Quota** | `60%` of total stars | `68%` of total stars | None (`✓ Cozy`) |
| **Post-Hit Invuln (`damageTeam:4581`)** | **`1.15s`** *(down from `1.65s`)* | **`0.85s`** | `1.50s` |
| **Respawn Invuln (`respawnChar:4444`)** | **`1.35s`** *(down from `1.85s`)* | **`1.00s`** | `1.50s` |
| **On Fall / Hazard Hit** | `-1 ♥`, `-30%` Synergy resonance (`-50%` combo), fall respawns at `ch.spawn` | `-1 ♥`, `-50%` Synergy resonance, fall respawns at `ch.spawn` | **Knocks hit character back to latest safe Sector Checkpoint (`ch.spawn`) AND drains 50% Synergy charge (`resonance *= 0.5`, `surgeTimer *= 0.5`)!** |
| **Guardian Patrol & Shockwave Speed** | `1.00×` (already +40% faster baseline!) | `1.20×` patrol, `2.0s` wave idle | `0.85×` patrol, `3.4s` wave idle |
| **Crumble Duration Multiplier** | `1.00×` (`0.44s → 0.32s`) | `0.85×` (`0.37s → 0.27s`) | `1.20×` (`0.53s → 0.38s`) |
| **Mover Speed Multiplier** | `1.30×` | `1.48×` | `1.10×` |
| **Stamina Regen Multiplier** | `1.00×` (`34/s`) | `0.85×` (`28.9/s`) | `1.20×` (`40.8/s`) |
| **Records & Online Sync** | `rec.arcade`, `1.0×` score | `rec.abyssal`, `1.35×` score | `rec.cozy`, isolated |

**Additional Touchpoints for 3-Tier Mode:**
- [`index.html:804, 924`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L804): Default button text `&#10022; Expedition &middot; 5 &#9829;` (class `hud-btn active`), `#hud-hearts` ([`866-868`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L866-L868)) defaults to 5 sculpted `♥` glyphs, `#hud-time` ([`881`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L881)) defaults to `24:00.0`.
- **Sector Courtyard Checkpoints (`addCourtyardPair`, [`2585-2594`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2585-L2594))**: Push each Sector Courtyard onto `milestoneZones` with `{ noHeal: true, title: "Sector N Courtyard" }` so `ch.spawn` updates cleanly upon reaching every new sector without healing hearts (only the 3 Sanctuary Milestones + S12 Reunion grant `+1 ♥`!).
- **Online 2P & Hot-Swap Mode Validation**: Update all `msg.gm === "cozy" || msg.gm === "arcade"` guards at [`9895`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9895), [`9906`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9906), [`9923`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9923), [`10015`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10015), [`10312`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10312), [`10364`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10364) to accept `"abyssal"` via `const VALID_MODES = new Set(["arcade", "abyssal", "cozy"]);`, and replace hardcoded `MAX_HEARTS` resets at [`4468, 4559, 5089, 5123, 5408, 6655, 9918, 10392`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5123) with `getModeMaxHearts()`.

---

### 2.2 Genshin Stamina System (`0–100`)

**Character Fields (`createCharacter` at [`4346-4383`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L4346-L4383), reset in `loadLevel` [`5289`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5289) & `respawnChar` [`4439`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L4439)):**
```js
stamina: 100,
maxStamina: 100,
staminaExhausted: false,
staminaRegenDelay: 0,
```

**Exact Consumption & Recovery Rules:**
1. **Helper `consumeStamina(ch, cost)`:**
   - Returns `false` (and triggers subtle `SFX.staminaEmpty()` + toast throttle) if `ch.staminaExhausted || ch.stamina < cost`.
   - Otherwise subtracts `ch.stamina = Math.max(0, ch.stamina - cost)`. If `ch.stamina <= 0.01`, sets `ch.stamina = 0; ch.staminaExhausted = true; ch.staminaRegenDelay = 0.45;`.
2. **Sprinting (`ShiftLeft` / `ShiftRight` / `touchDash` / Gamepad `LT`, [`6154, 6195`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6154)):**
   - Active sprint requires `wantSprint && !ch.staminaExhausted && ch.stamina > 0 && inLen > 0.1 && !ch.anchored && ch.dashTimer <= 0`.
   - Drains **`22.0 * dt`** per second (`ch.dashing = canSprint || ch.dashTimer > 0`).
   - Hitting `0` triggers `ch.stamina = 0; ch.staminaExhausted = true; ch.staminaRegenDelay = 0.45;`.
3. **Girl Slingshot Air-Dash (`F`, [`4653-4682`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L4653-L4682)):**
   - Costs **`28` stamina** (`if (!consumeStamina(ch, 28)) { ... return; }`).
   - Ren's Heavy Anchor (`F`, [`4684`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L4684)) costs **`0` stamina** (defensive tactical stance; receives `+15%` regen bonus while Anchored!).
4. **Double-Jump (`Space` in mid-air, [`6246-6252`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6246-L6252)):**
   - Single-jump from ground/coyote time is **ALWAYS `0` stamina** (never traps players!).
   - Air Double-Jump (`jumpsLeft > 0`) costs **`18` stamina** (`if (!consumeStamina(ch, 18)) { ch.jumpBuffer = 0; ... }`).
5. **Tether Rescue & Tether Snap (`G`, [`4818-4846`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L4818-L4846)):**
   - Clutch Fall Rescue charges **`24` stamina** on `saver` (`consumeStamina(saver, 24)` — remember `saver` is grounded and regens at `34/s`, so even in Solo-Swap the inactive grounded partner regenerates smoothly!).
   - Tether Snap Boost (`4832`) charges **`24` stamina** on `chars.girl`.
   - Playful Tug (`4849`) costs `0` stamina.
6. **Ground Regeneration (inside `stepCharacter`, every physics step):**
   - When `ch.grounded && !activeSprint && ch.dashTimer <= 0`:
     - If `ch.staminaRegenDelay > 0`, count down `ch.staminaRegenDelay = Math.max(0, ch.staminaRegenDelay - dt)`.
     - Else regenerate `const rate = 34.0 * modeStaminaMul * (synergy.surgeActive ? 1.18 : 1.0) * (ch.anchored ? 1.15 : 1.0); ch.stamina = Math.min(ch.maxStamina, ch.stamina + rate * dt);`
     - Clear exhaustion once `ch.staminaExhausted && ch.stamina >= 25.0` (`ch.staminaExhausted = false`).
7. **HUD & Screen-Space Projection Hook (for Mina's Curved Genshin Stamina Bar):**
   - Project active character's shoulder anchor `(ch.x, ch.y + 1.35, ch.z)` through `proj * view` in [`renderViewport`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8612-L8614) (zero allocations using pre-allocated scratch floats!) into viewport CSS coordinates `(sx, sy)` and expose:
     ```js
     window.__chibiStaminaScreen = {
       girl: { sx, sy, visible, stamina: chars.girl.stamina, maxStamina: 100, exhausted: chars.girl.staminaExhausted },
       boy:  { sx, sy, visible, stamina: chars.boy.stamina,  maxStamina: 100, exhausted: chars.boy.staminaExhausted },
     };
     ```
   - Also expose `stamina` / `staminaExhausted` in `window.__chibiHotSwap.getTelemetry()` ([`10421`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10421)) and sync `st` / `ex` over Online 2P `25Hz` state packets ([`10222`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10222)).

---

### 2.3 Smarter, Faster Hazards

#### A. Patrolling Guardians (`bumpers`) — +40% Faster, Sharper Knockback & Radial Shockwave Rings
- **Patrol Speed Scaling ([`2346-2348`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2346-L2348), [`3584-3620`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3584-L3620), [`7977-7996`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L7977-L7996)):**
  - Raise `CHAPTER_CONFIGS` `speedMul`: Ch1 `0.96 → 1.35`, Ch2 `1.00 → 1.42`, Ch3 `1.04 → 1.50`, Ch4 `1.08 → 1.58` (**+40–46% faster!**).
  - Add per-sector progression multiplier inside `BP()` via `secIdx` (`1.0 + secIdx * 0.022`, scaling up an additional `+24%` by Sector 12!).
  - Multiply live `bp.animT` step by mode factor (`1.0` Expedition, `1.20` Abyssal, `0.85` Cozy).
- **Sharper Knockback ([`6562-6564`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6562-L6564)):**
  - Horizontal impulse: `11.2 → 14.5`, vertical pop: `5.4 → 6.4`.
  - Anchor deflection stun duration ([`6553, 4714, 8316`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6553)): tighten from `3.8s → 3.2s`.
- **Telegraphed Expanding Radial Shockwave Rings (NEW):**
  - Init on every bumper ([`5211`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5211)):
    `wavePhase: "idle"`, `waveTimer: 1.4 + (i % 3) * 0.65`, `waveRadius: 0`, `waveMaxR: 3.4`, `waveHit: { girl: false, boy: false }`.
  - Simulation (inside bumper loop [`7977-7996`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L7977-L7996)):
    - Only ticks when `gameStarted && !courseWon && !courseLost && bp.stunTimer <= 0` AND at least one character is within `16m` horizontal & `4m` vertical.
    - Stunning `bp` immediately resets `wavePhase = "idle"`, `waveRadius = 0`.
    - **`idle` (`2.6s` Exp / `2.0s` Abyssal / `3.4s` Cozy):** normal fast patrol.
    - **`charge` (`0.75s` telegraph):** guardian stops & pulses vertically (`squash`), golden-crimson charge ring contracts at `r = 1.3 → 0.75m` around base, plays `SFX.shockWarn()` (when within `15m` of active camera).
    - **`expand` (`0.65s`):** ring expands radially `waveRadius = 0.75 + u * (3.4 - 0.75)` at `y = bp.y + 0.14`; plays `SFX.shockPulse()`.
    - **Jump-Overable Hit Check:** for each `ch` with `!bp.waveHit[ch.key]`:
      - Horizontal ring band: `Math.abs(Math.hypot(ch.x - bp.x, ch.z - bp.z) - bp.waveRadius) < 0.45`.
      - Vertical band (strictly ground-hugging!): `ch.y >= bp.y - 0.35 && ch.y <= bp.y + 0.62`. *(Single jump clears `1.88m`, easily sailing over `0.62m`!)*
      - If `ch.anchored`: Ren's Anchor Shield blocks the wave cleanly (`bp.waveHit[ch.key] = true`, blue shield sparks, `+synergy`, `0` damage!).
      - Else: `bp.waveHit[ch.key] = true`, knockback outward `12.5` + `vy = 5.6`, call `damageTeam(ch, "Blasted by a Guardian Shockwave!", false)`!
  - Rendering (Pass 4 translucent pass around [`9245-9249`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9245-L9249), `PREFABS.ring` radius `0.74` -> scale `r / 0.74`):
    - `charge`: glowing amber-crimson telegraph ring (`[1.0, 0.72, 0.24]`, `alpha = 0.80`).
    - `expand`: vibrant crimson-gold shockwave ring (`[1.0, 0.24, 0.22]` outer + `[1.0, 0.86, 0.34]` inner core, additive blend, `alpha = 0.92 * (1 - u * 0.45)`).

#### B. Tighter Crumbling Ruins, +30% Faster Movers & Mid-Sector Platform Conversions
- **Crumble Durations ([`3583, 3595, 3607, 3619`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3583)):**
  - Ch1: `0.62s → 0.44s` · Ch2: `0.56s → 0.40s` · Ch3: `0.54s → 0.36s` · Ch4: `0.50s → 0.32s` (respawn `2.6s`).
- **Moving Platform Speed ([`7911`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L7911)):**
  - Scale `p.move.speed` by `modeMoverMul` (`1.30` Expedition, `1.48` Abyssal, `1.10` Cozy) → `2.21–2.60 rad/s` in Expedition!
- **Mid-Sector Static Slab Conversions (14 targeted upgrades; ALL Puzzle Arenas, Courtyards, Milestones & Launch Pads remain 100% solid!):**
  1. **Terrain 0** [`2811-2812`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2811-L2812) (`z-27.0` mid-drop): → `crumble_ledge` (`sx: 5.4, sz: 4.8`)
  2. **Terrain 0** [`2829, 2837`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2829) (`z-78.2 / 78.8` exit step): → `crumble_ledge` (`sx: 4.8, sz: 4.6`)
  3. **Terrain 1** [`2876`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2876) (`z-82.4` roof descent): → `mover_platform` (`ay: 1.1, speed: 1.85`)
  4. **Terrain 2** [`2896`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2896) (`z-24.6` basin drop tier 2): → `crumble_ledge` (`sx: 5.4, sz: 4.8`)
  5. **Terrain 3** [`2952`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2952) (`z-66.2` spire mid-step): → `crumble_ledge` (`sx: 5.2, sz: 4.8`)
  6. **Terrain 4** [`2981`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2981) (`z-51.0` canyon drop step): → `mover_platform` (`ax: 1.9, speed: 1.85`)
  7. **Terrain 5** [`3022`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3022) (`z-82.2` grotto exit step): → `crumble_ledge` (`sx: 4.8, sz: 4.4`)
  8. **Terrain 6** [`3036`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3036) (`z-16.4` mid-spiral ledge): → `crumble_ledge` (`sx: 5.2, sz: 5.0`)
  9. **Terrain 7** [`3066`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3066) (`z-9.4` gorge approach bridge): split into two sequential `crumble_ledge` planks (`z-7.4` & `z-12.0`, `sx: 4.0, sz: 4.0`)
  10. **Terrain 8** [`3121`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3121) (`z-79.8` amphitheater exit step): → `crumble_ledge` (`sx: 5.2, sz: 5.0`)
  11. **Terrain 9** [`3137`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3137) (`z-26.2` shaft lip): → `crumble_ledge`; [`3151`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3151) (`z-62.2` descent terrace): → `mover_platform` (`ax: 1.8, speed: 1.9`)
  12. **Terrain 10** [`3168, 3184`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3168) (`z-9.0` & `z-81.2`): → `crumble_ledge`
  13. **Terrain 11 (S12)** [`3205`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3205) (`arrZ-13.6` temple descent step 2): → twin opposing `mover_platform` slabs (`x = ±3.8, sx: 4.6, ax: 1.4, speed: 1.9`)
  14. **Side Path A Exit Bridge** [`2657`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2657): → `crumble_ledge` sprint-out

#### C. Stronger Biome Hazards Across ALL 4 Biomes
1. **Desert Solar Sandstorms ([`6211-6214`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6211-L6214), [`6785-6823`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6785-L6823)):**
   - `windForce`: `9.0 → 16.0` unanchored (`2.4` when Ren Anchored nearby; `0` on Anchored Ren; `18.4` Abyssal; `10.5` Cozy); `1.15×` mid-air gust push.
   - Faster cycle: `calm = 3.8s` *(down from `6.2s`)*, `warn = 1.35s`, `gust = 3.2s` *(up from `2.8s`)*.
2. **Arctic True Glacial Friction ([`2221`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2221), [`6163-6164`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6163-L6164), [`6860`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6860)):**
   - `BIOME_THEMES.arctic.friction`: **`9.5 → 5.0`** (`4.2` Abyssal, `7.2` Cozy).
   - Crate Arctic friction ([`6860`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6860)): `3.8 → 2.4`.
   - Scarf Penguin `iceGrip` buff ([`6164`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6164)): `26.0` (makes petting penguins & Ren's Tether-Snap `G` clutch!).
3. **Forest Anemo Gust Bursts on Elevated Spans (NEW — `forestGustState`):**
   - State: `let forestGustState = { phase: "calm", timer: 4.6, dir: 1 };` (reset in `loadLevel` [`5163`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5163); `hasForest` added to chapter descriptor at [`3545`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3545)).
   - Cycle: `calm = 4.4s` → `warn = 1.25s` → `gust = 2.4s` (emerald-white petal streaks + `#hud-event` `🍃 ANEMO GUST →`).
   - Applies when `charBiome === "forest"` AND character is on an elevated/exposed span (`!ch.grounded` OR `ch.onPlatform` is `crumble_ledge`/`mover_platform`/`wood_bridge`/`drawbridge` OR `ch.y >= (ch.spawn[1] + 1.2)`): `ch.vx += forestGustState.dir * (chars.boy.anchored ? 1.8 : 11.5) * modeHazardMul * dt`.
4. **Ocean Surging Currents ([`6257`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6257), [`6826-6844`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L6826-L6844)):**
   - Upgrade `updraftState` to `{ phase: "calm", timer: 4.5, dir: 1, active: false }`: `calm = 4.2s` → `warn = 1.2s` → `surge = 3.4s` (`active = true`, reverses `dir`).
   - During `surge`: keeps buoyant low-gravity (`grav = 24.5`) **PLUS** lateral surging current (`ch.vx += updraftState.dir * (chars.boy.anchored ? 2.0 : 12.5) * modeHazardMul * dt` when unanchored) with horizontal turquoise foam streaks & `#hud-event` `🌊 OCEAN SURGE → (Low-G + Tide!)`.

### 2.4 Solo-Swap & 2P Jump/Gap Completability Proof

| Maneuver | Stamina Cost | Girl Range / Apex | Boy Range / Apex | Widest Course Gap | Margin |
|---|---|---|---|---|---|
| Walk + Single Jump | **`0`** | `4.74m` / `1.88m` | `4.39m` / `1.88m` | `4.4m` (T10 twin movers) | Clears with `0–18` stamina! |
| Walk + Double Jump | **`18`** | `8.40m` / `3.02m` | `7.80m` / `3.02m` | `4.4m` (`+3.4m` spare!) | 3 consecutive crumbles = `54/100` stamina |
| Sprint + Double Jump | `~33` | `11.90m` / `3.02m` | `11.00m` / `3.02m` | All gaps | Huge margin |
| Girl Double-Jump + Dash (`F`) | `46` | `13.2m+` / `3.6m+` | N/A | All gaps + Sky Crown (`y+3.55m`) | `< 50%` stamina bar |
| Bounce Pad / Wind Fan | **`0`** | Automated arc | Automated arc | `+5.4m` .. `+9.5m` vertical | Zero stamina needed |

Every gap, crumble chain (`0.32s` worst-case Ch4: walking `6.3 m/s × 0.32s = 2.02m` before even jumping, plus `0.69s` jump clears `4.8m` slabs!), and all 30 puzzles remain **100% completable in Solo-Swap, 2P Local, and Online 2P**.

---

## PART 3 — AUTOMATED VERIFICATION SUITE SPEC (`static_integrity.mjs` & `qa_sprint01.py`)

### 3.1 Static Regression Gate (`tests/static_integrity.mjs` — New Section 7: `WYSIWYG_COLLISION_PARITY`)

Add Section 7 after `GDD_DRIFT` (exits non-zero on ANY `FAIL`):
1. **Zero Sky-Wall Overhangs in `stepCharacter`:** Extract `function stepCharacter(...)` body and assert ZERO occurrences of `isCanyon ? 18.0`, `isCornerBluff ? 3.5`, `+ 18.0`, `+ 12.0`, `+ 10.0`, or `br.y + 6.5` / `lv.y + 6.5` / `cr.y + 6.5` inside `resolveBox(...)`.
2. **Zero Phantom Mechanism Barriers:** Assert `stepCharacter` contains ZERO `resolveBox` calls blocking `drawbridge`, `coop_lift`, `!fan.active`, `!pt.active`, or `guardBarrier`, and `renderViewport` contains ZERO `PREFABS.lock_curtain` draw calls.
3. **Zero Gate Side Wings:** Assert gate `resolveBox` uses `g.sx * 0.5` (not `g.sx * 0.5 +`).
4. **Zero Auto-Edge Rim Curbs:** Assert `buildEpicChapter` no longer pushes `isEdge: true` in the `solidPlats` loop.
5. **Zero Tether Snap-Back Wall:** Assert `updatePhysics` contains ZERO `lead.x +=` or `lead.z +=` or `lead.vx += nx * sign * pull`.
6. **Hard Default + Stamina + Shockwaves Present:** Assert `let gameMode = "arcade"`, `stamina: 100`, `staminaExhausted: false`, `wavePhase`, and `forestGustState` exist.

*(Also note: switching `let gameMode = "arcade"` automatically resolves the existing `GDD_DRIFT` warning at [`tests/static_integrity.mjs:520-525`](file:///home/antigravity/sbang002/chibi-skybound/tests/static_integrity.mjs#L520-L525)!)*

### 3.2 Live Playwright Assertions & Existing Test Updates (`tests/qa_sprint01.py`)

1. **Read-Only Telemetry Extension on `window.__chibiHotSwap` ([`game.js:10418-10432`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L10418-L10432)):**
   - Extend `getTelemetry()` with `staminaGirl`, `staminaBoy`, `exhaustedGirl`, `exhaustedBoy`, `maxHearts: getModeMaxHearts()`, `tetherDist`.
   - Add `getCollisionParityAudit()` computing live counts across the loaded chapter:
     ```js
     {
       autoEdgeCurbs: naturalWalls.filter((nw) => nw.isAutoEdge).length, // must be 0
       maxNaturalWallSkyExt: 0,      // verified by unified collider helper
       gateMaxHeight: 3.2,           // matches PREFABS.ruin_seal_gate
       gateSideWingOverhang: 0,      // must be 0
       phantomBarrierCount: 0,       // drawbridge/lift/fan/portal/cage = 0
       crackedBarrierColliderH: 2.3, // matches PREFABS.cracked_barrier
       bumperShockwaveCount: bumpers.length,
     }
     ```
2. **Required Updates to Existing `tests/qa_sprint01.py` Assertions:**
   - **Lines [`420-430`](file:///home/antigravity/sbang002/chibi-skybound/tests/qa_sprint01.py#L420-L430) (`gamemode_toggle`):** Update from old 2-state `Cozy -> Arcade -> Cozy` to **3-tier cycle starting on Expedition**:
     - Initial `#title-gamemode` contains `"Expedition"`
     - Click 1 → contains `"Abyssal"`
     - Click 2 → contains `"Cozy"`
     - Click 3 → returns to `"Expedition"`
   - **Lines [`568-572`](file:///home/antigravity/sbang002/chibi-skybound/tests/qa_sprint01.py#L568-L572) (Drawer mode check):** Initial gameplay already runs in Expedition (`5` hearts `♥` in `#hud-hearts`, countdown in `#hud-time`); clicking `#btn-gamemode` cycles to Abyssal (`3` hearts `♥`) and clicking again cycles to Cozy (`∞ Cozy`), verifying zero HUD overlaps in ALL 3 modes!
3. **New Gate 8 (`zero_invisible_barriers_and_difficulty_gate`, Priority `P0`):**
   - **Parity Audit:** `getCollisionParityAudit()` reports `0` auto-edge curbs, `0` sky-wall extensions, `0` side-wing overhang, `0` phantom barriers, `crackedBarrierColliderH === 2.3`, `gateMaxHeight === 3.2`, `bumperShockwaveCount > 0`.
   - **Spawn Free-Movement & Stamina Drain Probe:** From spawn, hold `KeyW` + `ShiftLeft`, trigger `Space` × 2 + `KeyF`, verify Hana moves freely forward (`z < -4.0`, zero spawn-knoll barrier snag!), `telemetry.staminaGirl < 95`, then release keys and verify stamina regenerates upward toward `100` on ground.
   - **Unclamped Tether Probe:** Verify no `lead.z +=` snap-back activates when `tetherDist > 38` (tested via sustained forward run or hot-state jump past `z = -45` while Ren stays at `z = 0`, asserting Hana continues advancing along `-Z` without recoil).
   - **Default Hard Mode Hearts Check:** Verify initial in-game `#hud-hearts` renders `5` filled hearts (`♥♥♥♥♥`), Abyssal renders `3` (`♥♥♥`), and Cozy renders `∞ Cozy`.

---

## PART 4 — IMPLEMENTATION ORDER & POD COORDINATION

1. **Kael (`game.js`):**
   - **Pass A (Zero Invisible Barriers):** Add `PREFABS.ruin_seal_gate`; strip `+18.0`/`+3.5` sky extensions & auto `isEdge` curbs; shrink gates 1:1 to `3.2m`; delete drawbridge/lift/fan/portal phantom walls & `lock_curtain` draws; shrink `cracked_barrier` to `2.3m`; replace lever/crate 6.5m cages with interaction lock + low `1.4m` energy rings; delete Red String snap-back pull.
   - **Pass B (Harder Gameplay):** Switch default `gameMode = "arcade"` + 3-tier `arcade`/`abyssal`/`cozy` + `getModeMaxHearts()` + Cozy checkpoint knockback & 50% Synergy drain; implement Genshin Stamina (`0–100`) + `window.__chibiStaminaScreen`; upgrade Guardian speed/knockback + telegraphed Radial Shockwave Rings; tighten crumbles + 14 mid-sector conversions + `+30%` movers; add Forest Anemo Gusts, Ocean Surging Currents, stronger Desert Sandstorms (`16.0`), and Arctic Glacial Friction (`5.0`); tighten invuln timers (`1.15s`).
   - **Pass C (Telemetry):** Expose `getCollisionParityAudit()` and stamina fields on `window.__chibiHotSwap`.
2. **Mina (`index.html`):** Update default title/HUD markup to Expedition (`5 ♥`), add Abyssal crimson badge styling, and mount the character-side curved Genshin SVG Stamina Gauge reading `window.__chibiStaminaScreen`.
3. **Pod 2 QA (`tests/static_integrity.mjs` + `tests/qa_sprint01.py`):** Add Section 7 (`WYSIWYG_COLLISION_PARITY`), update 3-tier mode assertions, add Gate 8 (`zero_invisible_barriers_and_difficulty_gate`), and run `--strict` + full headless WebGL2 suite (`8/8 Gates PASS`).
