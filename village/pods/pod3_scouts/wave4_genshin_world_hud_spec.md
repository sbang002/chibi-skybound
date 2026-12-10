# Wave 4 Engineering Specification: Authentic Genshin Impact 3D Environment & Environmental Gameplay HUD

**Authors:** Lina (Pod 3 — Visuals & Shaders Scout) & Mina (Pod 1 — UI/UX Architect)  
**Mayor Directive:** *"the ui for the enviroment doesn't match genshin impact level make sure you look up genshin impact gameplay and make the enviroment match that"*  
**Target Codebase:** [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js) (`10,484` lines), [`index.html`](file:///home/antigravity/sbang002/chibi-skybound/index.html) (`1,110` lines)  
**Visual Audit Sources:** [`desktop_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_gameplay.png), [`2p_split.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/2p_split.png), [`desktop_title.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_title.png), [`desktop_drawer_open.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_drawer_open.png), [`mobile_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/mobile_gameplay.png)  
**Verification Gates:**
- `node tests/static_integrity.mjs --strict` (`9 PASS | 0 WARN | 0 FAIL`, 0 orphaned IDs, 0 missing CSS utilities, 0 keybinding collisions)
- `python3 tests/qa_sprint01.py` (`0.0 px²` HUD overlap across all 5 Desktop states, 2P Split, and Mobile `390×844`)
- WebGL2 / SwiftShader frame-rate parity (`0 pow()` in terrain/prop/sky shaders, Early-Z sky preserved, `0` live-gameplay `backdrop-filter: blur()`)

---

## 0. Live Screenshot Diagnostic Audit (Wave 3 vs Authentic Genshin Impact)

Direct pixel-level inspection of [`desktop_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_gameplay.png), [`2p_split.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/2p_split.png), [`desktop_title.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_title.png), and [`mobile_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/mobile_gameplay.png) pinpoints **10 exact gaps** separating the current build from real **Genshin Impact** gameplay (Mondstadt Windrise / Starfell Valley / Cider Lake, Liyue Guili Plains, Sumeru Dunes, Dragonspine, Fontaine):

| # | Area | Observed Web-Game / Blocky Flaw in Screenshots | Exact Root Cause (`file:line`) | Authentic Genshin Impact Target State |
|---|---|---|---|---|
| **E1** | Terrain Slabs | Radioactive neon-lime flat rectangular grass slabs (`#87EA4A`) with visible inner-square sticker & flat muddy gray-brown vertical walls (`grass_island`); sharp beige desert boxes (`sand_island`). | [`game.js:1106-1149`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1106-L1149), [`1494-1517`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1494-L1517) — `[0.48, 0.82, 0.34]` multiplied by `1.18` in `worldProg`; single `addBox` slabs. | Mondstadt sage-olive/emerald/sunlit-chartreuse meadow (`g ≤ 0.62` pre-lit) + weathered warm travertine/limestone multi-tier beveled terraced cliffs + organic overhanging mossy turf eaves wrapping all 4 edges. |
| **E2** | World Shader | Blurry oval white paint blotches on grass (`flwPat`), polka-dot yellow speckles on desert (`mica`), flat horizontal strata, **zero drifting cloud shadows**, zero water reflection/shimmer. | [`game.js:474-535`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L474-L535) — `worldProg` lacks cloud shadow pass, uses blocky dot noise, uniform gray ambient, no water shader branch. | **Soft drifting Genshin cloud shadows** gliding diagonally across terrain; painterly directional grass strokes + golden clover; bold diagonal carved rock strata + warm sunlit bevels vs cool periwinkle-teal ambient shadows; shimmering water caustics + Fresnel sky sheen (0 `pow()`!). |
| **E3** | Gate Barriers | Hideous **7.8m tall brown-and-green prison waffle lattice towers** jutting straight up into the blue sky across the horizon in Forest gameplay & Title screen. | [`game.js:1559-1611`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1559-L1611) (`nat_barrier_*`), [`8700-8739`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8700-L8739) (`h = 7.8` / `6.8`), [`9289-9327`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L9289-L9327) (`lock_curtain` `h = 11.0`). | Sleek **3.2m Carved Genshin Ruin Elemental Seal Archways** (weathered ivory stone pillars + gold capitals + crystal finials + soft 2.8m elemental veil) ONLY on active closed `gates`; sleek **1.25m Ruin Rune Bollards** on locked bridges/lifts/fans/portals. Collision stays 100% impassable! |
| **E4** | Hills & Horizon | Huge faceted 8-sided green pancake blob (`ridge_forest`) sitting right behind Hana's head; blocky green shoebox hills on right horizon. | [`game.js:1527-1557`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1527-L1557) (`addSphere(..., 5, 8)` stretched to `24m`), [`2706-2712`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L2706-L2712) (`cliffH = 5.4` at `z0 - 8.8`), [`8671-8677`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L8671-L8677). | Sculpted multi-tier rolling Mondstadt hills, Sumeru crescent dunes, Dragonspine alpine spires, Fontaine sea-bluffs + dedicated distant `vista_*` panoramic silhouettes (Liyue karst peaks, pyramid mesas, alpine peaks) melting into cerulean-teal horizon haze. |
| **E5** | Valley Basins | Giant stretched **neon-purple toxic spikes/blobs** protruding into bottom-left & bottom-right corners of `desktop_gameplay.png` & `2p_split.png`. | [`game.js:1613-1669`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1613-L1669) — `trap_forest` purple spheres `[0.54, 0.24, 0.66]` scaled `64m` wide; `trap_ocean` purple urchin spheres. | **Glistening Mondstadt Cider Lake / Valley River water basin** (reflective cerulean-teal water + animated caustics + smooth mossy river stones); sunlit Sumeru quicksand basin, Dragonspine glacial fjord with ice floes, Fontaine crystal lagoon. |
| **E6** | Landmarks & Flora | Minimalist plastic sphere tufts (`det_flower_tuft`) and zero iconic Teyvat skyline landmarks (no windmills, no Teleport Waypoints, no ruin arches). | [`game.js:1671-1695`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L1671-L1695), [`3482-3534`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L3482-L3534). | Swaying painterly grass/Windwheel Aster tufts, Mondstadt carved stone lanterns, distant rotating **Mondstadt Windmills**, glowing **Teleport Waypoint Spires** at sectors/milestones, and weathered **Ruin Stone Arches**. |
| **U1** | Top-Center Sky Clutter | 3 stacked dark web-pill bars (`#coop-hint`, `#story-pill`, `#toast-banner`) cover `y = 54..175px` dead-center over the sky & horizon! | [`index.html:943-965`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L943-L965) (`left-1/2 -translate-x-1/2; top: 54px`). | Relocate `#coop-banner` to **Mid-Left Genshin Quest Objective Sidebar** (`left: 16px; top: 114px; width: 300px;`) with left-fade scrim + gold diamond `❖` + live `Xm` distance — freeing **100% of top-center sky**! |
| **U2** | Missing Minimap & Icons | Generic top-left/top-right SaaS dark rounded pills cramming all stats; zero spatial radar or circular Paimon menu icon. | [`index.html:859-898`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L859-L898). | **Top-Left Circular Teyvat Minimap Radar** (`84×84 CSS px`, `168×168` HiDPI canvas) with gold compass ring, `N` pip, FOV cone, platforms, Hana/Ren/Red String, stars, pulsing Waypoint + **Top-Right Minimalist Icon Strip** & circular gold Paimon Menu button. |
| **U3** | Missing Party, HP & Medallions | No Genshin party list, no emerald HP bar, no circular bottom-right Skill/Burst orbs with radial cooldown sweep. | [`index.html:866-897`](file:///home/antigravity/sbang002/chibi-skybound/index.html#L866-L897), [`game.js:5396-5511`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5396-L5511). | **Mid-Right Party Roster** (`[1] Hana · Anemo`, `[2] Ren · Geo` clickable swap), **Bottom-Center Slender Emerald HP Bar** (`#t-hp-wrap`), **Bottom-Right Circular `[F]` Skill & `[G]` Burst/Rescue Medallions** with live radial CD sweep & golden Surge glow. |
| **U4** | Missing Diegetic HUD | No character-adjacent curved stamina gauge and no 3D-projected floating gold Waypoint distance diamond in the world. | Not yet implemented in `game.js` / `index.html`. | **Curved SVG Stamina Wheel** (`#t-stamina-ring`, emerald→amber→crimson, auto-fades at 100%) projected beside active hero + **3D Floating Gold Waypoint Diamond** (`#t-world-waypoint`, `❖ 42m`) over next Sector Goal/Portal. |

---

# PART 1 — AUTHENTIC GENSHIN IMPACT 3D ENVIRONMENT OVERHAUL (`game.js`)

## 1.1 Authentic Teyvat Color Calibration & Sculpted Terraced Islands (`PREFABS`, `game.js:1106–1149`, `1494–1517`)

### Why the Old Forest Platforms Look Neon-Lime & Blocky
In `worldProg`, linear sunlight (`uSunCol * cel * 0.62`) + sky ambient (`uHemiSky * 0.82`) + ACES boost (`1.06`) amplifies saturated green vertices dramatically. Starting with `[0.48, 0.82, 0.34]` pushes rendered sRGB green above `0.90` (`#87EA4A`). Real **Mondstadt (Windrise / Starfell Valley)** uses **warm sage-olive base greens** (`[0.30, 0.50, 0.22]` → `[0.38, 0.58, 0.25]`) paired with **sunlit travertine-limestone rock** (`[0.74, 0.68, 0.56]` sunlit faces, `[0.58, 0.53, 0.45]` mid-strata, `[0.42, 0.44, 0.49]` cool periwinkle-shaded underside) and **chamfered overhanging turf eaves** wrapping all four sides.

### Drop-In Replacement: `grass_island`, `sand_island`, `ice_island`, `coral_island` (`game.js:1105–1149`)
Replace lines `1105–1149` with sculpted multi-tier beveled islands (keeping top surface exact at `y = 0.0` and unit bounds `[-0.5, 0.5] × [-1.0, 0.0] × [-0.5, 0.5]` so platform physics and collision AABBs remain **100% unchanged**):

```js
    // 1. Forest Grass Island (Authentic Mondstadt sage-olive meadow + overhanging mossy turf eaves + beveled travertine cliff)
    grass_island: (() => {
      const m = createMeshBuilder();
      const gSun = [0.39, 0.58, 0.24], gMid = [0.29, 0.48, 0.21], gLip = [0.23, 0.41, 0.20];
      const rockTop = [0.74, 0.68, 0.56], rockMid = [0.59, 0.54, 0.46], rockShade = [0.43, 0.44, 0.49];
      // Primary beveled turf crown (tapers slightly outward at bottom for sculpted overhanging eave)
      m.addTaperedBox(0, -0.075, 0, 1.01, 0.15, 1.01, 1.03, gSun, gMid, gLip);
      // Organic staggered mossy overhang tufts wrapping ALL 4 edges (kills razor-box silhouette!)
      m.addTaperedBox(-0.14, -0.19,  0.485, 0.56, 0.10, 0.09, 0.82, gMid, gLip, gLip);
      m.addTaperedBox( 0.26, -0.17,  0.485, 0.34, 0.07, 0.08, 0.80, gMid, gLip, gLip);
      m.addTaperedBox( 0.14, -0.19, -0.485, 0.56, 0.10, 0.09, 0.82, gMid, gLip, gLip);
      m.addTaperedBox(-0.26, -0.17, -0.485, 0.34, 0.07, 0.08, 0.80, gMid, gLip, gLip);
      m.addTaperedBox( 0.485, -0.18, -0.10, 0.09, 0.09, 0.54, 0.82, gMid, gLip, gLip);
      m.addTaperedBox(-0.485, -0.18,  0.10, 0.09, 0.09, 0.54, 0.82, gMid, gLip, gLip);
      // 2-tier weathered warm Mondstadt travertine terraced cliff skirt (stepped bevel + tapered stone base)
      m.addTaperedBox(0, -0.34, 0, 0.96, 0.38, 0.96, 0.90, rockTop, rockTop, rockMid);
      m.addTaperedBox(0, -0.76, 0, 0.88, 0.48, 0.88, 0.72, rockMid, rockMid, rockShade);
      return m.build();
    })(),
    // 2. Desert Sandstone Island (Sumeru sculpted golden-ochre dune bevel + carved turquoise-gold frieze + layered terracotta strata)
    sand_island: (() => {
      const m = createMeshBuilder();
      const sSun = [0.86, 0.73, 0.48], sSide = [0.76, 0.59, 0.36], sBot = [0.64, 0.47, 0.29];
      const ruTurq = [0.24, 0.64, 0.66], ruTurqS = [0.18, 0.50, 0.56];
      const tRock = [0.78, 0.56, 0.36], tMid = [0.66, 0.44, 0.28], tShade = [0.50, 0.34, 0.26];
      m.addTaperedBox(0, -0.085, 0, 1.01, 0.17, 1.01, 1.02, sSun, sSide, sBot);
      // Carved Sumeru desert-ruin turquoise trim collar
      m.addBox(0, -0.21, 0, 0.97, 0.075, 0.97, ruTurq, ruTurqS, ruTurqS);
      // Stepped red-ochre sandstone cliff strata
      m.addTaperedBox(0, -0.44, 0, 0.94, 0.38, 0.94, 0.88, tRock, tMid, tShade);
      m.addTaperedBox(0, -0.80, 0, 0.84, 0.40, 0.84, 0.72, tMid, tShade, tShade);
      return m.build();
    })(),
    // 3. Arctic Glacier Ice Island (Dragonspine snowdrift eave + slate-indigo alpine granite + sculpted glacial icicles)
    ice_island: (() => {
      const m = createMeshBuilder();
      const snowT = [0.89, 0.94, 0.99], snowS = [0.74, 0.85, 0.96], snowB = [0.58, 0.74, 0.90];
      const slateT = [0.44, 0.54, 0.68], slateM = [0.34, 0.44, 0.58], slateB = [0.24, 0.33, 0.48];
      m.addTaperedBox(0, -0.08, 0, 1.02, 0.16, 1.02, 1.03, snowT, snowS, snowB);
      // Sculpted Dragonspine frost icicles tucked under snowdrifts
      for (const sx of [-0.32, 0.04, 0.34]) {
        m.addTaperedBox(sx, -0.28,  0.47, 0.07, 0.28, 0.06, 0.10, snowT, [0.58, 0.84, 0.98], [0.38, 0.68, 0.90]);
        m.addTaperedBox(sx, -0.28, -0.47, 0.07, 0.28, 0.06, 0.10, snowT, [0.58, 0.84, 0.98], [0.38, 0.68, 0.90]);
      }
      // Steep faceted Dragonspine alpine slate-ice rock base
      m.addTaperedBox(0, -0.42, 0, 0.94, 0.42, 0.94, 0.86, slateT, slateM, slateB);
      m.addTaperedBox(0, -0.80, 0, 0.82, 0.40, 0.82, 0.66, slateM, slateB, [0.18, 0.26, 0.40]);
      return m.build();
    })(),
    // 4. Ocean Coral Reef Island (Fontaine warm sunlit coastal sand + pale alabaster limestone + turquoise reef skirt)
    coral_island: (() => {
      const m = createMeshBuilder();
      const sandT = [0.92, 0.86, 0.68], sandS = [0.84, 0.76, 0.56], sandB = [0.74, 0.66, 0.48];
      const limeT = [0.78, 0.82, 0.78], limeS = [0.64, 0.72, 0.72];
      const reefT = [0.20, 0.64, 0.72], reefM = [0.14, 0.52, 0.62], reefB = [0.10, 0.38, 0.50];
      m.addTaperedBox(0, -0.08, 0, 1.01, 0.16, 1.01, 1.02, sandT, sandS, sandB);
      m.addBox(0, -0.20, 0, 0.97, 0.08, 0.97, limeT, limeS, limeS);
      m.addTaperedBox(0, -0.44, 0, 0.93, 0.38, 0.93, 0.86, reefT, reefM, reefB);
      m.addTaperedBox(0, -0.80, 0, 0.82, 0.40, 0.82, 0.68, reefM, reefB, [0.08, 0.30, 0.42]);
      return m.build();
    })(),
```

### Drop-In Replacement: Grounded Terraced Cliffs (`cliff_forest`–`cliff_ocean`, `game.js:1494–1517`)
Upgrade the cliff pillars anchoring platforms into the valley floor so they feature **stepped travertine strata ledges** and **harmonious cool-shadow undersides** instead of plain flat boxes:

```js
    cliff_forest: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.26, 0, 1.00, 0.52, 1.00, 1.12, [0.74, 0.68, 0.56], [0.60, 0.55, 0.46], [0.44, 0.45, 0.50]);
      m.addTaperedBox(0, -0.74, 0, 1.10, 0.52, 1.10, 1.16, [0.64, 0.58, 0.49], [0.52, 0.48, 0.44], [0.38, 0.40, 0.46]);
      // Subtle weathered travertine shelf ring at midpoint + mossy top collar
      m.addBox(0, -0.05, 0, 1.04, 0.10, 1.04, [0.32, 0.51, 0.22], [0.24, 0.42, 0.20], [0.18, 0.34, 0.18]);
      return m.build();
    })(),
    cliff_desert: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.28, 0, 1.00, 0.56, 1.00, 1.14, [0.80, 0.58, 0.38], [0.68, 0.46, 0.30], [0.52, 0.35, 0.26]);
      m.addTaperedBox(0, -0.76, 0, 1.12, 0.48, 1.12, 1.16, [0.72, 0.50, 0.32], [0.60, 0.40, 0.26], [0.46, 0.30, 0.22]);
      m.addBox(0, -0.32, 0, 1.09, 0.10, 1.09, [0.88, 0.74, 0.48], [0.76, 0.58, 0.36], [0.62, 0.44, 0.28]);
      return m.build();
    })(),
    cliff_arctic: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.26, 0, 1.00, 0.52, 1.00, 1.10, [0.44, 0.54, 0.68], [0.34, 0.44, 0.58], [0.24, 0.34, 0.48]);
      m.addTaperedBox(0, -0.74, 0, 1.08, 0.52, 1.08, 1.14, [0.36, 0.48, 0.64], [0.26, 0.38, 0.54], [0.18, 0.28, 0.44]);
      m.addBox(0, -0.04, 0, 1.04, 0.08, 1.04, [0.86, 0.94, 0.99], [0.70, 0.84, 0.96], [0.54, 0.72, 0.90]);
      return m.build();
    })(),
    cliff_ocean: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.28, 0, 1.00, 0.56, 1.00, 1.12, [0.72, 0.78, 0.76], [0.44, 0.64, 0.68], [0.16, 0.48, 0.58]);
      m.addTaperedBox(0, -0.76, 0, 1.10, 0.48, 1.10, 1.16, [0.20, 0.60, 0.68], [0.14, 0.46, 0.56], [0.08, 0.32, 0.44]);
      m.addBox(0, -0.24, 0, 1.06, 0.09, 1.06, [0.82, 0.84, 0.80], [0.68, 0.74, 0.74], [0.54, 0.64, 0.66]);
      return m.build();
    })(),
```

---

## 1.2 Upgraded `worldProg` Fragment Shader & `skyProg` Zero-`pow()` Optimization (`game.js:120–210`, `435–552`, `720–753`)

### Key Visual Upgrades in `worldProg` (Strict GLSL ES 1.00, **0 `pow()` Calls**, Zero New Uniforms!)
1. **Drifting Genshin Cumulus Cloud Shadows (`cloudShadow`):**
   - Two drifting low-frequency analytical waves scrolling along wind vector `vec2(uTime * 0.42, uTime * 0.26)` over world `(x, z)` create sweeping, organic `18–32m` cloud shadow patches gliding across hills, platforms, and cliff faces.
   - Shadowed regions shift smoothly toward **cool periwinkle-teal / viridian sky ambient** (NEVER muddy black!), while sunlit gaps bloom into warm golden Mondstadt chartreuse/ochre.
2. **Painterly Grass Brushstrokes & Golden Clover Variation (Biome 0):**
   - Eliminates the blurry oval white dots (`flwPat`) visible in `desktop_gameplay.png` & `mobile_gameplay.png`.
   - Uses anisotropic directional brushstroke harmonics (`sin(x * 1.9 + z * 0.6)` + fine blade grain `sin(x * 5.5 - z * 2.2)`) plus crisp warm golden-clover & tiny Windwheel Aster sunlit flecks (subtle, high-frequency, organic).
3. **Bold Diagonal Carved Rock Strata + Warm Sunlit Bevels vs Cool Periwinkle-Teal Shadows:**
   - Cliff sidewalls (`sideMask`) receive diagonal carved rock bands (`sin(vWorldPos.y * 2.4 + (vWorldPos.x + vWorldPos.z) * 0.48)`) + weathered limestone highlight bevels along upper ledges (`smoothstep(0.65, 0.95, vLocalPos.y)`).
   - Ambient shadow fill blends cool **Teyvat periwinkle-teal** (`vec3(0.18, 0.24, 0.34)`) into shadowed crevices vs warm golden sun key on lit facets.
4. **Water Specular Shimmer, Caustic Filaments & Fresnel Sky Reflection (Zero New Uniforms!):**
   - Detects reflective water basins via vertex chroma (`waterMask = topMask * smoothstep(0.10, 0.24, base.b - base.r) * smoothstep(0.06, 0.22, base.g - base.r * 0.75)`), triggering automatically on `trap_forest` (Cider Lake), `trap_arctic` (Glacial Fjord), and `trap_ocean` (Fontaine Lagoon)!
   - Renders dual-scrolling animated caustic shimmer web, Fresnel cerulean sky reflection (`r1 * r1 * r1`), and crisp dancing solar specular glints (`nh16` multiply chain — zero `pow()`!).
5. **Sumeru Wind-Carved Sand Ripples (Biome 1):**
   - Replaces the repetitive yellow polka dots (`mica` in `desktop_drawer_open.png`) with sweeping diagonal Sumeru dune ripples + grazing sunlit sand sheen.

### Drop-In GLSL ES 1.00 Code for `worldProg` Fragment Shader (`game.js:435–551`)

```glsl
precision highp float;
varying vec3 vNrm;
varying vec3 vCol;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
uniform vec3 uCamPos;
uniform vec3 uTint;
uniform vec3 uFogCol;
uniform vec3 uFogHorizonCol;
uniform vec4 uFogParams;
uniform vec3 uHemiSky;
uniform vec3 uHemiGnd;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uAlpha;
uniform float uUnlit;
uniform float uTime;
uniform float uBiomeId; // 0=forest, 1=desert, 2=arctic, 3=ocean

vec3 srgbToLinear(vec3 c) { return c * c; }
vec3 linearToSrgb(vec3 c) { return sqrt(max(c, vec3(0.0))); }
vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 base = clamp(vCol * uTint, 0.0, 1.0);
  if (uUnlit >= 0.99) {
    gl_FragColor = vec4(base, uAlpha);
    return;
  }

  vec3 N = normalize(vNrm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  float topMask = smoothstep(0.62, 0.90, N.y);
  float sideMask = 1.0 - abs(N.y);

  // Macro painterly noise + sweeping drifting Genshin cumulus cloud shadows across the world
  float nMacro = 0.5 + 0.5 * sin(vWorldPos.x * 0.28 + cos(vWorldPos.z * 0.24) * 1.4)
                           * cos(vWorldPos.z * 0.26 - vWorldPos.x * 0.18);
  vec2 cPos = vWorldPos.xz * 0.058 + vec2(-uTime * 0.042, uTime * 0.026);
  float cW1 = sin(cPos.x * 1.9 + sin(cPos.y * 1.3)) * cos(cPos.y * 1.7 - cos(cPos.x * 1.1));
  float cW2 = sin(cPos.x * 3.4 - cPos.y * 2.1 + 1.2);
  float cloudRaw = 0.65 * (0.5 + 0.5 * cW1) + 0.35 * (0.5 + 0.5 * cW2);
  // Soft dappled cloud shadow mask: 0.58 in passing cloud shade, 1.0 in open Teyvat sunlight
  float cloudSun = mix(0.58, 1.0, smoothstep(0.32, 0.68, cloudRaw));

  // Water basin detection (triggers automatically on Cider Lake, Glacial Fjord & Fontaine Lagoon)
  float waterMask = topMask * smoothstep(0.10, 0.24, base.b - base.r)
                            * smoothstep(0.06, 0.20, base.g - base.r * 0.72);
  float waterSpec = 0.0;

  if (waterMask > 0.05) {
    // Crisp animated Genshin water caustics + flowing ripples + dancing sun-glint crests
    float w1 = 0.5 + 0.5 * sin(vWorldPos.x * 1.35 + uTime * 1.45 + sin(vWorldPos.z * 1.15 - uTime * 0.95));
    float w2 = 0.5 + 0.5 * cos(vWorldPos.z * 1.55 - uTime * 1.25 + cos(vWorldPos.x * 1.05 + uTime * 0.85));
    float wc = w1 * w2;
    float caustic = wc * wc;
    vec3 shallowCol = mix(base, vec3(0.34, 0.80, 0.86), 0.36 * nMacro);
    vec3 waterCol = clamp(shallowCol + vec3(0.18, 0.34, 0.34) * caustic, 0.0, 1.0);
    // Subtle shimmering shoreline foam ribbons
    float foam = smoothstep(0.76, 0.94, w1 * 0.6 + w2 * 0.4) * 0.24;
    waterCol = mix(waterCol, vec3(0.90, 0.98, 1.00), foam);
    base = mix(base, waterCol, waterMask);
    // Analytical wave-perturbed water normal for crisp sparkling sun specular (zero pow!)
    vec3 wN = normalize(vec3((w1 - 0.5) * 0.22, 1.0, (w2 - 0.5) * 0.22));
    vec3 wH = normalize(L + V);
    float nh = max(dot(wN, wH), 0.0);
    float nh2 = nh * nh;
    float nh4 = nh2 * nh2;
    float nh16 = (nh4 * nh4) * (nh4 * nh4);
    waterSpec = nh16 * 0.72 * waterMask * cloudSun;
  }

  // Per-Biome Genshin Painterly Surface Detail (0 pow(), analytical harmonics)
  if (uBiomeId < 0.5) {
    // BIOME 0: MONDSTADT WINDRISE — Painterly grass brushstrokes, golden clover & carved diagonal travertine strata
    float greenness = smoothstep(0.04, 0.16, base.g - max(base.r, base.b) * 0.90) * (1.0 - waterMask);
    float windWave = 0.5 + 0.5 * sin((vWorldPos.x - uTime * 0.95) * 0.42 + sin((vWorldPos.z - uTime * 0.52) * 0.38) * 1.35);
    float brush = 0.5 + 0.5 * sin(vWorldPos.x * 2.8 + vWorldPos.z * 0.9 + sin(vWorldPos.z * 2.1) * 0.7);
    // Shift smoothly between cool shaded emerald-teal and warm sunlit chartreuse-olive
    vec3 grassShade = vec3(0.76, 0.92, 0.88);
    vec3 grassLit   = vec3(1.12, 1.08, 0.74);
    vec3 meadowTint = mix(grassShade, grassLit, clamp(windWave * 0.52 + nMacro * 0.30 + brush * 0.18, 0.0, 1.0));
    base = mix(base, clamp(base * meadowTint, 0.0, 1.0), topMask * greenness);
    // Fine golden clover & Windwheel Aster micro-flecks (crisp, never blurry blobs!)
    float clover = sin(vWorldPos.x * 4.8 + sin(vWorldPos.z * 3.9)) * cos(vWorldPos.z * 4.5 - cos(vWorldPos.x * 3.7));
    float cloverMask = smoothstep(0.91, 0.985, clover) * topMask * greenness;
    vec3 cloverCol = (sin(vWorldPos.x * 1.3 - vWorldPos.z * 1.1) > 0.25) ? vec3(0.96, 0.88, 0.48) : vec3(0.98, 0.72, 0.78);
    base = mix(base, cloverCol, cloverMask * 0.36);
    // Diagonal carved limestone strata + subtle warm sunlit rock bevel
    float strata = sin(vWorldPos.y * 2.5 + (vWorldPos.x + vWorldPos.z) * 0.46 + nMacro * 2.4);
    float crag   = sin(vWorldPos.y * 6.2 - vWorldPos.x * 1.1) * 0.04;
    base = clamp(base * (1.0 + sideMask * (strata * 0.11 + crag - 0.02)), 0.0, 1.0);
    // Subtle sunlit moss dusting ONLY on upper cliff bevel rim
    float mossCap = sideMask * smoothstep(0.68, 0.94, vLocalPos.y) * (1.0 - greenness);
    base = mix(base, vec3(0.32, 0.54, 0.24), mossCap * 0.28);
  } else if (uBiomeId < 1.5) {
    // BIOME 1: SUMERU DESERT — Sweeping diagonal wind-carved sand ripples + sandstone canyon strata
    float ripple = 0.5 + 0.5 * sin(vWorldPos.x * 2.2 + vWorldPos.z * 1.25 + sin(vWorldPos.z * 0.45) * 2.2);
    vec3 sandTone = mix(vec3(0.90, 0.82, 0.72), vec3(1.09, 1.03, 0.86), ripple * 0.68 + nMacro * 0.32);
    base = mix(base, clamp(base * sandTone, 0.0, 1.0), topMask * (1.0 - waterMask));
    float strata = sin(vWorldPos.y * 3.1 + (vWorldPos.x - vWorldPos.z) * 0.35 + nMacro * 2.2);
    base = clamp(base * (1.0 + sideMask * (strata * 0.12 - 0.03)), 0.0, 1.0);
  } else if (uBiomeId < 2.5) {
    // BIOME 2: DRAGONSPINE ARCTIC — Luminous periwinkle snowdrifts + carved slate-blue glacier strata
    float drift = 0.5 + 0.5 * sin(vWorldPos.x * 1.1 + vWorldPos.z * 0.7 + nMacro * 2.6);
    vec3 snowTone = mix(vec3(0.84, 0.90, 1.00), vec3(1.04, 1.04, 1.02), drift * 0.6 + nMacro * 0.4);
    base = mix(base, clamp(base * snowTone, 0.0, 1.0), topMask * (1.0 - waterMask));
    float iceFacet = sin(vWorldPos.y * 2.9 + (vWorldPos.x + vWorldPos.z) * 0.55 + nMacro * 2.0);
    base = clamp(base * (1.0 + sideMask * (iceFacet * 0.11 - 0.02)), 0.0, 1.0);
  } else {
    // BIOME 3: FONTAINE OCEAN — Sunlit alabaster cliff strata + turquoise coastal sheen
    float sandRip = 0.5 + 0.5 * sin(vWorldPos.x * 1.9 - vWorldPos.z * 1.3 + nMacro * 2.4);
    base = mix(base, clamp(base * mix(vec3(0.92, 0.95, 0.96), vec3(1.06, 1.04, 0.92), sandRip), 0.0, 1.0), topMask * (1.0 - waterMask));
    float strata = sin(vWorldPos.y * 2.8 + (vWorldPos.x + vWorldPos.z) * 0.40 + nMacro * 2.2);
    base = clamp(base * (1.0 + sideMask * (strata * 0.10 - 0.02)), 0.0, 1.0);
  }

  // Crisp undercut contact AO + warm sunlit bevel along platform/cliff top rims
  float edgeDist = max(abs(vLocalPos.x), abs(vLocalPos.z));
  float edgeLip = topMask * smoothstep(0.42, 0.50, edgeDist) * (1.0 - waterMask);
  float underAo = mix(0.78, 1.0, smoothstep(-0.85, -0.08, N.y));
  float seamDark = sideMask * (1.0 - smoothstep(0.0, 0.14, abs(vLocalPos.y + 0.18))) * 0.10;

  // Linear-space Genshin 2-band cel-painterly diffuse + cool periwinkle-teal shadow tint + drifting cloud shadow
  vec3 albedo = srgbToLinear(base);
  float ndl = dot(N, L);
  float cel = mix(smoothstep(-0.18, 0.72, ndl), smoothstep(-0.04, 0.18, ndl), 0.40) * cloudSun;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 coolShadowTint = mix(uHemiGnd * 0.78 + vec3(0.04, 0.07, 0.13), uHemiSky * 0.84 + vec3(0.02, 0.05, 0.10), hemi);
  float r1 = 1.0 - max(dot(N, V), 0.0);
  float r3 = r1 * r1 * r1;
  // Enhanced Fresnel sky reflection on Cider Lake / Lagoon water surfaces
  vec3 waterFresnel = mix(uFogCol, uHemiSky * 1.35, 0.5) * r3 * 0.55 * waterMask;
  float rim = r3 * (0.060 + topMask * 0.032) * (1.0 - waterMask);

  vec3 linCol = albedo * (coolShadowTint + uSunCol * (cel * 0.68)) * (underAo - seamDark)
              + uSunCol * (rim + edgeLip * 0.065 + waterSpec) + waterFresnel;
  vec3 col = linearToSrgb(acesFilmic(linCol * 1.06));

  if (uUnlit > 0.001) {
    col = mix(col, clamp(base * 1.08, 0.0, 1.0), clamp(uUnlit, 0.0, 1.0));
  }

  // Unified Cerulean-Teal Atmospheric Perspective with warm sun-aligned Mie forward scatter
  float dist = length(uCamPos - vWorldPos);
  float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
  float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
  float sa1 = max(dot(-V, L), 0.0);
  float sa2 = sa1 * sa1;
  float sunAlign = sa2 * sa2;
  vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.58) + uSunCol * sunAlign * 0.15;
  col = mix(col, fogCol, fog * (1.0 - clamp(uUnlit, 0.0, 1.0) * 0.55));
  gl_FragColor = vec4(col, uAlpha);
}
```

### `skyProg` Zero-`pow()` Optimization (`game.js:166–170`) & `BIOME_ATMO_EXT` Cerulean Horizon Haze (`game.js:720–753`)
1. In `skyProg` (`game.js:166–170`), replace both `pow(...)` calls with fast zero-`pow()` multiply chains:
   ```glsl
   float mh1 = clamp(1.0 - sunDist * 1.25, 0.0, 1.0);
   float mieHalo = mh1 * mh1 * mh1;
   col += uSunCol * mieHalo * 0.38;
   float rayAng = atan(h - sunY, abs(dxRaw) < 0.0001 ? 0.0001 : dxRaw);
   float sb1 = max(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.18), 0.0);
   float sb2 = sb1 * sb1;
   float sunbeams = (sb2 * sb2) * smoothstep(0.68, 0.05, sunDist) * smoothstep(0.04, 0.28, h);
   ```
2. In `BIOME_ATMO_EXT.forest` (`game.js:721–728`), tune horizon fog toward soft **Mondstadt cerulean-teal mist** (`fogHorizonCol: [0.80, 0.93, 0.96]`, `fogParams: [48.0, 158.0, 0.88, 0.55]`, `hemiSky: [0.46, 0.64, 0.82]`, `hemiGnd: [0.22, 0.30, 0.32]`) so distant Liyue/Mondstadt `isVista` peaks dissolve into a dreamy blue-teal Teyvat horizon!

---

## 1.3 Delete 7.8m Lattice Fences → Sleek 3.2m Carved Genshin Ruin Elemental Seal Archways (`game.js:1559–1611`, `8700–8739`, `9289–9327`)

### Visual Diagnosis
In [`desktop_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_gameplay.png) and [`desktop_title.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_title.png), `nat_barrier_forest` is drawn at **`h = 7.8m`** on gates, `5.8m` on drawbridges, `6.2m` on lifts, `6.4m` on fans, and `6.8m` on portals — creating giant ugly brown-green prison fences slicing across the sky. Meanwhile, actual impassable collision (`game.js:6362–6435`) is already decoupled (`resolveBox(..., topY = g.y + 18.0)`).

### Drop-In Replacement Prefabs (`game.js:1559–1611`)
Replace all 4 `nat_barrier_*` prefabs with **Carved Genshin Ruin Elemental Seal Archways** (open sky above `3.2m`, weathered ivory-travertine/biome stone pillars + gold inlay + glowing elemental crystal finials), AND add **`ruin_seal_bollard`** for low-profile threshold markers on locked drawbridges, lifts, fans, and portals:

```js
    // 38-41. Carved Genshin Ruin Elemental Seal Archways (3.2m sleek temple pillars + rune finials — ZERO ugly 7.8m fences!)
    nat_barrier_forest: (() => {
      // Mondstadt Weathered Ivory-Travertine Ruin Gate Archway + Mossy Capitals + Anemo-Gold Rune Finials
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.72], stM = [0.68, 0.64, 0.58], stD = [0.50, 0.50, 0.52];
      const gold = [0.92, 0.78, 0.44], goldD = [0.76, 0.62, 0.30], moss = [0.32, 0.52, 0.24];
      for (const sx of [-0.46, 0.46]) {
        // Stepped stone plinth + fluted pillar shaft + beveled temple capital + glowing crystal finial
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.15, stL, stM, stD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, stL, stM, stD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, gold, goldD, stM);
        m.addTaperedBox(sx, 0.94, 0, 0.09, 0.14, 0.22, 0.15, [0.82, 0.98, 0.92], [0.46, 0.88, 0.80], gold);
      }
      // Delicate carved upper stone architrave bar (open air above!) + mossy keystone
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, stL, stM, stD);
      m.addBox(0, 0.90, 0, 0.26, 0.055, 0.28, moss, [0.24, 0.42, 0.20], stM);
      // Slim gold rune seal emblem floating centered in archway
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [1.0, 0.94, 0.66], gold, goldD);
      return m.build();
    })(),
    nat_barrier_desert: (() => {
      // Sumeru Carved Sandstone & Turquoise-Inlaid Obelisk Archway
      const m = createMeshBuilder();
      const sL = [0.90, 0.76, 0.52], sM = [0.78, 0.60, 0.38], sD = [0.60, 0.44, 0.28];
      const turq = [0.26, 0.78, 0.80], gold = [0.96, 0.82, 0.40];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.16, sL, sM, sD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.14, sL, sM, sD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, turq, [0.18, 0.58, 0.64], sM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.15, 0.22, 0.08, [1.0, 0.92, 0.58], gold, sM);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, sL, sM, sD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [1.0, 0.92, 0.54], gold, sM);
      return m.build();
    })(),
    nat_barrier_arctic: (() => {
      // Dragonspine Ancient Sal Vindagnyr Slate-Marble & Frost-Crystal Archway
      const m = createMeshBuilder();
      const rL = [0.68, 0.76, 0.86], rM = [0.46, 0.56, 0.70], rD = [0.30, 0.40, 0.56];
      const ice = [0.76, 0.94, 1.00], iceD = [0.46, 0.78, 0.96];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.14, rL, rM, rD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, rL, rM, rD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, ice, iceD, rM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.16, 0.22, 0.08, [0.94, 0.99, 1.0], ice, iceD);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, rL, rM, rD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [0.90, 0.98, 1.0], ice, iceD);
      return m.build();
    })(),
    nat_barrier_ocean: (() => {
      // Fontaine Alabaster-Marble & Hydro-Gold Aqueduct Seal Archway
      const m = createMeshBuilder();
      const mL = [0.90, 0.92, 0.90], mM = [0.74, 0.80, 0.82], mD = [0.54, 0.66, 0.72];
      const aqua = [0.38, 0.88, 0.94], gold = [0.94, 0.80, 0.44];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.14, mL, mM, mD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, mL, mM, mD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, gold, [0.76, 0.64, 0.32], mM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.15, 0.22, 0.10, [0.84, 0.99, 1.0], aqua, mM);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, mL, mM, mD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [0.84, 0.99, 1.0], aqua, mM);
      return m.build();
    })(),
    // 41b. Sleek 1.25m Genshin Ruin Seal Bollard Pair (for locked bridges/lifts/fans/portals — keeps skyline 100% open!)
    ruin_seal_bollard: (() => {
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.74], stM = [0.66, 0.63, 0.58], gold = [0.94, 0.80, 0.44];
      for (const sx of [-0.45, 0.45]) {
        m.addTaperedBox(sx, 0.18, 0, 0.12, 0.36, 0.36, 1.16, stL, stM, [0.48, 0.48, 0.52]);
        m.addTaperedBox(sx, 0.56, 0, 0.08, 0.44, 0.26, 1.12, stL, stM, stM);
        m.addBox(sx, 0.82, 0, 0.11, 0.08, 0.30, gold, [0.76, 0.62, 0.30], stM);
        m.addTaperedBox(sx, 0.94, 0, 0.07, 0.16, 0.18, 0.10, [1.0, 0.95, 0.72], gold, stM);
      }
      return m.build();
    })(),
```

### Exact Render-Loop Height Cap (`game.js:8700–8739` & `9289–9327`)
1. **`game.js:8700–8739`:**
   - **Closed `gates` ONLY:** Draw `PREFABS[bt.natBarrier]` at **`h = (1.0 - g.openT) * 3.2`** (`sx = g.sx + 0.8`, `sz = 1.05`) — sleek 3.2m temple archway!
   - **Locked `drawbridge`, `coop_lift`, `fans`, `portals`:** Draw `PREFABS.ruin_seal_bollard` at **`h = 1.25`** (zero tall walls blocking bridges or vista!).
2. **`game.js:9289–9327` (`lock_curtain` translucent elemental rune veil):**
   - Cap `gates` curtain height from `11.0` → **`2.85 * (1.0 - g.openT)`** (tucked cleanly inside the 3.2m stone archway!).
   - Cap `drawbridge`, `coop_lift`, `fans`, `portals` curtain height from `8.5–10.5` → **`2.15`** with soft alpha `lockPulse = 0.11 + 0.04 * Math.sin(simTime * 4.5)`.

---

## 1.4 Sweeping Rolling Hills (`ridge_*`) & Distant Panoramic `vista_*` Silhouettes (`game.js:1527–1557`, `2704–2743`, `3328–3360`, `8671–8677`)

### Visual Fixes
1. **Kill Faceted Pancake `ridge_forest` (`game.js:1527–1535`):** Replace squashed 8-segment spheres with an **asymmetric multi-tiered Mondstadt rolling hillside** (wide travertine cliff base + 2 overlapping sculpted sloping meadow terraces in muted olive-sage `[0.34, 0.54, 0.24]` / `[0.40, 0.60, 0.26]`).
2. **Add 4 Dedicated Distant Panoramic Vista Prefabs (`vista_forest`, `vista_desert`, `vista_arctic`, `vista_ocean`)** registered on `BIOME_THEMES[b].vista` and rendered when `nw.isVista` is true (`game.js:8675`: `const m = PREFABS[nw.isVista ? bt.vista : bt.ridge] || PREFABS.ridge_forest;`):
   - **`vista_forest`:** Sweeping twin **Liyue Guili Plains karst peaks + Mondstadt rolling ridge** tapering gracefully into soft cerulean-teal horizon mist!
   - **`vista_desert`:** Sweeping **Sumeru razor-crested crescent sand dunes** + distant monumental stepped sandstone mesa!
   - **`vista_arctic`:** Soaring **Dragonspine twin alpine granite-and-snow spires**!
   - **`vista_ocean`:** Soaring **Fontaine coastal limestone sea-bluffs & aqueduct arches**!
3. **Pull Opening Corner Bluff Back & Lower (`game.js:2706–2712`):**
   - Change `const cliffH = 5.4;` → `const cliffH = 3.4;` and `z: +(z0 - 8.8).toFixed(2)` → `z: +(z0 - 10.2).toFixed(2)` (and `cliffY = +(y0 - 2.6).toFixed(2)`). This removes the bulky green hill sitting directly behind Hana's head on frame 1 of `desktop_gameplay.png` and opens a breathtaking Mondstadt valley vista!

### Drop-In Replacement: `ridge_*` & New `vista_*` Prefabs (`game.js:1527–1557`)

```js
    // 34-37. Sculpted Natural Biome Rolling Foothills (Mondstadt, Sumeru, Dragonspine, Fontaine)
    ridge_forest: (() => {
      const m = createMeshBuilder();
      const rT = [0.72, 0.66, 0.56], rM = [0.58, 0.54, 0.46], rB = [0.44, 0.46, 0.52];
      const g1 = [0.36, 0.56, 0.24], g2 = [0.28, 0.46, 0.21], g3 = [0.42, 0.61, 0.26];
      // Asymmetric weathered travertine foothill base + sloping terraced meadow shoulders (zero squashed spheres!)
      m.addTaperedBox(0, 0.34, 0, 1.02, 0.68, 1.02, 1.14, rT, rM, rB);
      m.addTaperedBox(-0.12, 0.72, -0.06, 0.88, 0.24, 0.90, 1.12, g1, g2, rM);
      m.addTaperedBox( 0.16, 0.86,  0.10, 0.56, 0.22, 0.62, 1.24, g3, g1, g2);
      m.addTaperedBox(-0.22, 0.84, -0.18, 0.46, 0.18, 0.52, 1.26, g1, g2, g2);
      return m.build();
    })(),
    ridge_desert: (() => {
      const m = createMeshBuilder();
      // Sweeping Sumeru wind-sculpted layered sandstone mesa & sunlit crescent dune crest
      m.addTaperedBox(0, 0.34, 0, 1.04, 0.68, 1.04, 1.18, [0.84, 0.66, 0.42], [0.72, 0.52, 0.32], [0.56, 0.38, 0.26]);
      m.addTaperedBox(0.10, 0.74, -0.06, 0.76, 0.28, 0.84, 1.22, [0.92, 0.78, 0.50], [0.82, 0.62, 0.38], [0.68, 0.48, 0.30]);
      m.addTaperedBox(-0.18, 0.88, 0.12, 0.44, 0.22, 0.54, 1.35, [0.96, 0.84, 0.56], [0.86, 0.68, 0.44], [0.74, 0.54, 0.34]);
      return m.build();
    })(),
    ridge_arctic: (() => {
      const m = createMeshBuilder();
      const sT = [0.42, 0.52, 0.68], sM = [0.30, 0.40, 0.56], sB = [0.22, 0.30, 0.46];
      const sn = [0.90, 0.95, 1.00], snS = [0.74, 0.86, 0.98];
      m.addTaperedBox(0, 0.36, 0, 1.02, 0.72, 1.02, 1.16, sT, sM, sB);
      m.addTaperedBox(-0.16, 0.84,  0.10, 0.50, 0.38, 0.52, 1.45, sn, snS, sT);
      m.addTaperedBox( 0.18, 0.80, -0.14, 0.44, 0.32, 0.48, 1.42, sn, snS, sM);
      return m.build();
    })(),
    ridge_ocean: (() => {
      const m = createMeshBuilder();
      const lT = [0.76, 0.82, 0.78], lM = [0.56, 0.68, 0.70], lB = [0.20, 0.56, 0.66];
      const gT = [0.38, 0.62, 0.36], gS = [0.26, 0.50, 0.34];
      m.addTaperedBox(0, 0.38, 0, 1.02, 0.76, 1.02, 1.15, lT, lM, lB);
      m.addTaperedBox(0.06, 0.80, -0.04, 0.74, 0.22, 0.80, 1.16, gT, gS, lM);
      m.addTaperedBox(-0.20, 0.90, 0.14, 0.36, 0.16, 0.40, 1.25, [0.94, 0.70, 0.74], [0.80, 0.54, 0.62], lM);
      return m.build();
    })(),
    // 37b-e. Distant Panoramic Teyvat Horizon Silhouettes (Liyue Karst, Sumeru Dunes, Dragonspine Peaks, Fontaine Bluffs)
    vista_forest: (() => {
      const m = createMeshBuilder();
      const kT = [0.42, 0.60, 0.38], kR = [0.60, 0.64, 0.64], kB = [0.46, 0.56, 0.66];
      // Soaring twin Liyue Guili Plains karst spire + rolling Mondstadt shoulder
      m.addTaperedBox(-0.18, 0.48, -0.08, 0.48, 0.96, 0.56, 1.48, kT, kR, kB);
      m.addTaperedBox( 0.24, 0.36,  0.14, 0.54, 0.72, 0.62, 1.38, [0.48, 0.66, 0.42], kR, kB);
      m.addTaperedBox(-0.02, 0.22,  0.04, 0.96, 0.44, 0.92, 1.22, kR, kB, kB);
      return m.build();
    })(),
    vista_desert: (() => {
      const m = createMeshBuilder();
      const dT = [0.92, 0.78, 0.52], dM = [0.80, 0.60, 0.40], dB = [0.68, 0.50, 0.38];
      // Sweeping Sumeru dune ridge + distant King Deshret-style monument pyramid silhouette
      m.addTaperedBox(-0.20, 0.44, -0.06, 0.56, 0.88, 0.56, 1.75, [0.96, 0.84, 0.58], dM, dB);
      m.addTaperedBox( 0.22, 0.30,  0.14, 0.68, 0.60, 0.76, 1.35, dT, dM, dB);
      return m.build();
    })(),
    vista_arctic: (() => {
      const m = createMeshBuilder();
      const sn = [0.92, 0.96, 1.00], sl = [0.44, 0.56, 0.74], sb = [0.34, 0.46, 0.66];
      // Soaring jagged Dragonspine alpine mountain crest
      m.addTaperedBox(-0.16, 0.52, -0.08, 0.46, 1.04, 0.52, 1.65, sn, sl, sb);
      m.addTaperedBox( 0.24, 0.38,  0.12, 0.44, 0.76, 0.54, 1.55, sn, sl, sb);
      m.addTaperedBox( 0.00, 0.22,  0.00, 0.96, 0.44, 0.92, 1.24, sl, sb, sb);
      return m.build();
    })(),
    vista_ocean: (() => {
      const m = createMeshBuilder();
      const lT = [0.76, 0.84, 0.82], lM = [0.54, 0.70, 0.76], lB = [0.36, 0.62, 0.74];
      // Fontaine soaring coastal limestone plateau + twin sea stacks
      m.addTaperedBox(-0.20, 0.46, -0.06, 0.46, 0.92, 0.52, 1.32, [0.46, 0.68, 0.48], lT, lM);
      m.addTaperedBox( 0.26, 0.34,  0.14, 0.42, 0.68, 0.48, 1.38, lT, lM, lB);
      m.addTaperedBox( 0.00, 0.18,  0.02, 0.96, 0.36, 0.92, 1.22, lM, lB, lB);
      return m.build();
    })(),
```
*(Add `vista: "vista_forest"` / `"vista_desert"` / `"vista_arctic"` / `"vista_ocean"` to each entry in `BIOME_THEMES` at `game.js:2186–2232`.)*

---

## 1.5 Glistening Mondstadt Cider Lake & Polished Biome Water/Quicksand Basins (`game.js:1613–1669`, `2189–2236`)

### Eliminating Purple Toxic Blobs (`trap_forest`, `trap_ocean`)
Because `hazardZones` scale `trap_*` prefabs by `sx ≈ 64m, sz = 26m`, any tall spheres or spikes inside `trap_*` stretch horribly into giant 10m purple blobs! Replacing them with **clean, low-profile reflective water / dune planes + subtle flat shoreline & river-stone accents** transforms the entire valley floor into glistening **Mondstadt Cider Lake** waters (automatically gaining animated caustics, Fresnel cerulean sky reflection, and sun-glint crests from our upgraded `worldProg`!):

```js
    // 42-45. Glistening Genshin Valley Basins (Cider Lake, Sumeru Quicksand, Dragonspine Fjord, Fontaine Lagoon)
    trap_forest: (() => {
      // Glistening Mondstadt Cider Lake / Valley River Water Basin + Smooth Mossy Stepping Stones & Lily Pads
      const m = createMeshBuilder();
      // Main reflective cerulean-teal lake bed (triggers worldProg waterMask caustics & Fresnel!)
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.16, 0.60, 0.76], [0.10, 0.44, 0.60], [0.06, 0.30, 0.46]);
      // Sunlit turquoise shallow sandbar channels & subtle flat river stepping-stone ripples
      m.addBox(0, 0.006, 0, 0.78, 0.014, 0.86, [0.22, 0.70, 0.82], [0.16, 0.58, 0.74], [0.12, 0.46, 0.64]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.19;
        const pz = (ix % 2) * 0.24;
        // Flat weathered mossy river boulder (very low y = 0.04 so horizontal stretch reads as natural stone shoal!)
        m.addTaperedBox(px, 0.025, pz, 0.048, 0.05, 0.11, 1.25, [0.56, 0.56, 0.52], [0.44, 0.46, 0.46], [0.32, 0.36, 0.40]);
        // Delicate flat emerald lily-pad cluster floating on Cider Lake
        m.addCylinder(px + 0.06, 0.018, pz - 0.14, 0.024, 0.026, 0.012, 8, [0.26, 0.56, 0.28], [0.20, 0.46, 0.24], [0.16, 0.36, 0.20]);
      }
      return m.build();
    })(),
    trap_desert: (() => {
      // Sunlit Sumeru Golden Quicksand Basin + Buried Sandstone Ripple Rings
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.84, 0.64, 0.36], [0.72, 0.52, 0.28], [0.58, 0.40, 0.22]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.20;
        const pz = (ix % 2) * 0.20;
        m.addCylinder(px, 0.014, pz, 0.065, 0.078, 0.024, 12, [0.74, 0.52, 0.26], [0.64, 0.44, 0.22], [0.54, 0.36, 0.18]);
        m.addCylinder(px, 0.020, pz, 0.032, 0.038, 0.020, 10, [0.58, 0.38, 0.18], [0.50, 0.32, 0.16], [0.42, 0.26, 0.14]);
      }
      return m.build();
    })(),
    trap_arctic: (() => {
      // Dragonspine Freezing Glacial Fjord + Drifting Snow-Capped Ice Floes
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.12, 0.38, 0.64], [0.08, 0.26, 0.50], [0.05, 0.18, 0.38]);
      for (let ix = -2; ix <= 2; ix++) {
        for (let iz = -1; iz <= 1; iz += 2) {
          const px = ix * 0.19 + (iz > 0 ? 0.04 : -0.04);
          const pz = iz * 0.24;
          m.addTaperedBox(px, 0.026, pz, 0.068, 0.048, 0.14, 1.18, [0.88, 0.96, 1.00], [0.64, 0.86, 0.98], [0.42, 0.70, 0.90]);
        }
      }
      return m.build();
    })(),
    trap_ocean: (() => {
      // Fontaine Crystal Aquamarine Lagoon + Seafoam Crests & Pale Coral Shoals (ZERO purple urchin blobs!)
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.10, 0.54, 0.74], [0.06, 0.38, 0.58], [0.04, 0.26, 0.44]);
      m.addBox(0, 0.008, 0, 0.82, 0.014, 0.88, [0.18, 0.68, 0.82], [0.12, 0.56, 0.72], [0.08, 0.44, 0.60]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.19;
        const pz = (ix % 2) * 0.22;
        // Soft seafoam swirl ring + pale coral shoal bar
        m.addCylinder(px, 0.018, pz, 0.046, 0.056, 0.022, 10, [0.76, 0.96, 0.98], [0.40, 0.82, 0.92], [0.20, 0.64, 0.80]);
      }
      return m.build();
    })(),
```

Also update `BIOME_THEMES.forest` (`game.js:2188–2190`) and `BIOME_THEMES.ocean` (`game.js:2233–2235`) copy/splash colors (preserving `trapSfx: "trapForest"` / `"trapOcean"` so `static_integrity.mjs` SFX checks stay 100% green!):
- `forest`: `barrierName: "✦ Ancient Anemo Seal"`, `barrierVerb: "release the rune seal"`, `trapName: "Cider Lake Rapids"`, `trapIcon: "🌊"`, `trapCol: [0.22, 0.72, 0.84]`, `trapCol2: [0.78, 0.96, 0.98]`.
- `ocean`: `trapName: "Fontaine Lagoon Undertow"`, `trapCol: [0.18, 0.78, 0.88]`, `trapCol2: [0.80, 0.98, 1.00]`.

---

## 1.6 Iconic Genshin World Landmarks & Swaying Foliage (`PREFABS`, `buildEpicChapter`, `renderViewport`)

### A. Upgraded Micro-Details (`game.js:1671–1695`)
1. **`det_flower_tuft`:** Replace the plain cylinder + 3 spheres with **crossed swaying grass blades** (4 tilted emerald-chartreuse tapered blades) + **Windwheel Aster** (crimson-coral star petals) & **Sweet Flower** (warm sunlit gold petals). In `renderViewport` (`game.js:9063–9069`), apply subtle breeze sway when `dtProp.prefab === "det_flower_tuft"`:
   ```js
   const sway = dtProp.prefab === "det_flower_tuft" ? Math.sin(simTime * 2.2 + dtProp.x * 0.7 + dtProp.z * 0.4) * 0.09 : 0.0;
   drawWorldMesh(m, mat4TRS(dtProp.x, dtProp.y, dtProp.z, dtProp.yaw, 0, sway, dtProp.s, dtProp.s, dtProp.s), [1, 1, 1], 1.0, unlitAmt);
   ```
2. **`det_forest_lantern`:** Upgrade into an **authentic Mondstadt carved ivory-stone & wrought-gold street lantern** (stepped travertine base, slender stone-and-gold lamp post, warm amber-gold glass lantern core, pitched sage-slate Mondstadt cap).

### B. 4 New Landmark Prefabs (Exact 4-Space Indentation in `const PREFABS = { ... }`!)
All 4 prefabs stay ultra-low-poly (`48–140 tris`) for 60 FPS WebGL2 / SwiftShader performance:

```js
    // 85. Iconic Mondstadt Windmill Tower (whitewashed plaster + timber frame + terracotta shingled roof)
    genshin_windmill_tower: (() => {
      const m = createMeshBuilder();
      const base = [0.68, 0.64, 0.58], wall = [0.94, 0.91, 0.84], wallS = [0.82, 0.78, 0.72];
      const roof = [0.76, 0.34, 0.26], roofS = [0.62, 0.26, 0.20], wood = [0.44, 0.30, 0.20];
      m.addCylinder(0, 0.90, 0, 0.92, 1.18, 1.80, 10, base, base, [0.48, 0.46, 0.46]);
      m.addCylinder(0, 3.00, 0, 0.70, 0.92, 2.40, 10, wall, wallS, base);
      m.addCylinder(0, 4.70, 0, 0.08, 1.02, 1.25, 10, roof, roofS, wood);
      // Timber ring collar & hub housing
      m.addCylinder(0, 4.12, 0, 0.80, 0.80, 0.14, 10, wood, wood, wood);
      m.addCylinder(0, 3.85, 0.76, 0.20, 0.20, 0.38, 8, wood, wood, wood);
      return m.build();
    })(),
    // 86. Rotating Mondstadt Windmill Sails (4 cream-canvas timber blades rotating around local Z at hub y=3.85!)
    genshin_windmill_sails: (() => {
      const m = createMeshBuilder();
      const wood = [0.48, 0.32, 0.20], sail = [0.97, 0.94, 0.84], sailS = [0.88, 0.84, 0.72];
      m.addBox(0, 0, 0, 0.18, 5.20, 0.10, wood, wood, wood);
      m.addBox(0, 0, 0, 5.20, 0.18, 0.10, wood, wood, wood);
      // 4 asymmetric cream-linen sail panels
      m.addBox( 0.32,  1.52, 0.03, 0.56, 2.00, 0.05, sail, sailS, sailS);
      m.addBox(-0.32, -1.52, 0.03, 0.56, 2.00, 0.05, sail, sailS, sailS);
      m.addBox( 1.52, -0.32, 0.03, 2.00, 0.56, 0.05, sail, sailS, sailS);
      m.addBox(-1.52,  0.32, 0.03, 2.00, 0.56, 0.05, sail, sailS, sailS);
      return m.build();
    })(),
    // 87. Iconic Genshin Teleport Waypoint Spire (stepped carved plinth + fluted ivory-gold spire + floating diamond core)
    genshin_waypoint: (() => {
      const m = createMeshBuilder();
      const stL = [0.88, 0.86, 0.82], stM = [0.70, 0.70, 0.72], gold = [0.94, 0.80, 0.44];
      m.addCylinder(0, 0.12, 0, 0.76, 0.94, 0.24, 8, stL, stM, [0.50, 0.52, 0.58]);
      m.addTaperedBox(0, 1.08, 0, 0.28, 1.72, 0.28, 1.65, stL, stM, [0.52, 0.54, 0.60]);
      m.addBox(0, 1.98, 0, 0.42, 0.12, 0.42, gold, [0.78, 0.64, 0.30], stM);
      // Twin side filigree wings
      m.addTaperedBox(-0.34, 1.48, 0, 0.10, 0.82, 0.14, 0.45, gold, stL, stM);
      m.addTaperedBox( 0.34, 1.48, 0, 0.10, 0.82, 0.14, 0.45, gold, stL, stM);
      // Floating luminous Waypoint diamond (tinted cyan unvisited -> Teyvat gold visited!)
      m.addTaperedBox(0, 2.52, 0, 0.28, 0.42, 0.28, 0.08, [1.0, 1.0, 1.0], [0.92, 0.98, 1.0], [0.80, 0.92, 1.0]);
      m.addTaperedBox(0, 2.18, 0, 0.06, 0.28, 0.06, 4.4, [1.0, 1.0, 1.0], [0.92, 0.98, 1.0], [0.80, 0.92, 1.0]);
      return m.build();
    })(),
    // 88. Ancient Mondstadt Carved Travertine Ruin Archway (scenic framing on sector courtyards & vista ridges)
    genshin_ruin_arch: (() => {
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.72], stM = [0.68, 0.64, 0.58], stD = [0.50, 0.50, 0.54];
      const gold = [0.90, 0.76, 0.44], moss = [0.34, 0.54, 0.24];
      m.addTaperedBox(-1.65, 1.35, 0, 0.52, 2.70, 0.56, 1.18, stL, stM, stD);
      m.addTaperedBox( 1.65, 1.35, 0, 0.52, 2.70, 0.56, 1.18, stL, stM, stD);
      m.addBox(0, 2.86, 0, 4.10, 0.44, 0.66, stL, stM, stD);
      m.addBox(0, 3.16, 0, 2.80, 0.22, 0.54, moss, [0.24, 0.44, 0.20], stM);
      m.addBox(0, 2.66, 0, 3.60, 0.10, 0.70, gold, [0.76, 0.62, 0.30], stM);
      return m.build();
    })(),
```

### C. Landmark Placement in `buildEpicChapter` (`game.js:3513–3534`) & Render Pass (`game.js:9062`)
Add a `landmarks = []` array returned on each chapter object (and unpacked in `loadLevel`), populated with **zero collision obstruction**:
1. **Distant Rotating Mondstadt Windmills (`kind: "windmill"`):** Placed on every 2nd Forest or Ocean `isVista` hill crest (`x: nw.x, y: nw.y + nw.sy * 0.72, z: nw.z, s: 1.9, yaw: ...`). In `renderViewport`, draw `PREFABS.genshin_windmill_tower` + `PREFABS.genshin_windmill_sails` rotated by `roll = simTime * 0.65 + lm.phase` at `(lm.x, lm.y + 3.85 * lm.s, lm.z + 0.96 * lm.s)`.
2. **Glowing Teleport Waypoint Spires (`kind: "waypoint"`):** Placed on the outer shoulder of every **Sector Start Courtyard** (`sectorMarks`) and **Sanctuary Milestone Hub** (`milestoneZones`), offset `±4.0m` off center so characters NEVER collide with them. When player passes `z <= lm.z + 4.0`, `lm.lit = true`: unlit tint = `[0.66, 0.92, 1.00]` (soft Teyvat sky-blue), lit tint = `[1.00, 0.88, 0.44]` (radiant Teyvat gold, `unlit = 0.35`)!
3. **Carved Ruin Archways (`kind: "arch"`):** Placed framing every 3rd winding corner overlook (`isCornerBluff`) and Sector 1 entrance flank (`noCollide`), immediately creating Genshin Impact's signature framing curiosity.

### D. SwiftShader WebGL2 Performance Budget Verification
- **`pow()` calls removed:** `worldProg` = `0`, `propProg` = `0`, `skyProg` = `0` (2 `pow()` calls removed!).
- **Early-Z sky dome:** Unchanged (`PASS 3.5` at `z = 1.0` with `gl.LEQUAL` skips 100% of terrain/prop/hero pixels).
- **Triangle budget delta:** Sculpted islands add ~`+28 tris/plat` (`~20` visible = `+560 tris`); `genshin_windmill` + `waypoint` + `ruin_arch` capped at `≤ 6` visible per frustum (`~+750 tris`); replacing `nat_barrier_forest` (688 tris each!) with sleek `3.2m` Ruin Archway (`216 tris`) actually **SAVES `-472 tris` per gate**! Net frame triangle delta is **`< +900 tris/frame`** — virtually identical SwiftShader frame time!

---

# PART 2 — AUTHENTIC GENSHIN IMPACT ENVIRONMENTAL GAMEPLAY HUD (`index.html` + `game.js`)

## 2.1 Spatial Blueprint: "80% Open Sky Perimeter HUD"

Authentic Genshin Impact keeps the **entire top-center 80% sky & horizon completely clear**, anchoring delicate, borderless or gold-filigree perimeter HUD around the screen edges:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ (12,12) ╭──────╮ ✦ S1/12 · 0%   [   80% OPEN TEYVAT SKY   ]  ✦ 0/271  0:00.3  (⚙)     │
│         │  N   │ ❖ 0                                         Red String 2.2m           │
│         │ ◢▲◣ │ (x:12..256, y:12..96)                       (x:848..1268, y:12..48)    │
│         ╰──────╯                                                                       │
│ ┌──────────────────────────────┐                                                       │
│ │ ❖ SECTOR 1 · BLOSSOM GORGE 42m│                                                      │
│ │ Pet Fox (T) & lead to Totem  │                                                       │
│ │ [Sky-Loom] Story whisper...  │                   ❖ 42m  (3D Floating Waypoint)       │
│ │ [Combo / Blessing / Toast]   │                                                       │
│ └──────────────────────────────┘                                                       │
│ (Mid-Left Quest: x:16..316, y:114..292)                             ┌────────────────┐ │
│                                                                     │ ◀ ✦ Hana  [1]  │ │
│                                        ╭─╮ (Stamina Arc             │   ▓▓▓▓▓▓▓      │ │
│                                        │ │  beside Hero)            │   ❖ Ren   [2]  │ │
│                                        ╰─╯                          │   ▓▓▓▓▓▓▓      │ │
│                                                                     └────────────────┘ │
│                                                                     (Party: 1088..1264 │
│                                                                      y:248..344)       │
│                                                                 ┌────────────────────┐ │
│                                                                 │ PiP Partner Peek   │ │
│                                                                 │ (when V held:      │ │
│                                                                 │  x:998..1266,      │ │
│                                                                 │  y:450..608)       │ │
│                                                                 └────────────────────┘ │
│                                 ┌──────────────────────────┐                           │
│                                 │ [T] Pet Forest Fox · ... │ (y:612..644)              │
│                                 └──────────────────────────┘           ╭────╮  ╭─────╮ │
│                                   ∞ Cozy / ♥♥♥♥♥                       │ 🌀 │  │ ✦   │ │
│                                 ═══════════════════════════ (y:652..676)│[F]│  │ [G] │ │
│               [WASD] Move [Space] 2xJump [Tab] Swap [F] Skill ...      ╰────╯  ╰─────╯ │
│                                  (y:682..710)                       (x:1108..1262,     │
│                                                                      y:620..704)       │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2.2 Exact HTML Markup Architecture (`index.html`)

### Compatibility Rules (CRITICAL — ZERO Regressions!)
1. **ALL 94 existing DOM IDs preserved verbatim** (zero removed, zero renamed).
2. **ALL 21 new DOM IDs** cached via `document.getElementById(...)` inside `DOM = { ... }` in `game.js` → **`0` orphaned HTML IDs in `tests/static_integrity.mjs --strict`!**
3. **`#hud-top` keeps EXACTLY 2 direct child `<div>`s** (`#hud-top > div:first-child` and `#hud-top > div:last-child`) so every selector in `tests/qa_sprint01.py` continues working cleanly.
4. **Existing `#hud-hearts`, `#hud-ability`, `#hud-rescue` stay 100% VISIBLE on Desktop** by placing them natively inside the new Genshin HP Bar (`#t-hp-wrap`) and Bottom-Right Skill/Burst Medallions (`#t-skill-btn`, `#t-burst-btn`) so Playwright's `page.inner_text("#hud-hearts" | "#hud-ability" | "#hud-rescue")` reads live values without duplicate DOM!
5. **ZERO `:root` CSS rules** — every new CSS rule & custom property lives strictly AFTER `/* === GAME_THEME_START === */` scoped inside `#game-wrap.t-scope, .t-scope` so [`build_command_center.py`](file:///home/antigravity/sbang002/chibi-skybound/village/build_command_center.py#L52) bundles standalone artifacts cleanly!
6. **ZERO `backdrop-filter: blur()` on live gameplay HUD elements** — blur remains ONLY on static modal cards (`.t-panel`, `.t-modal-veil`) for silky-smooth SwiftShader FPS!

### Drop-In Replacement for Gameplay HUD Markup (`index.html:858–966` & `1065–1087`)

```html
  <!-- ===================================================================== -->
  <!-- TOP PERIMETER BAR (Exact 2 Direct Child <div>s — 80% Open Center Sky!) -->
  <!-- ===================================================================== -->
  <div id="hud-top" class="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2">
    <!-- Direct Child 1: Top-Left Circular Teyvat Minimap Radar + Minimal Sector Tag -->
    <div class="pointer-events-auto t-top-left-cluster">
      <div id="t-minimap-wrap" class="t-minimap-wrap" title="Teyvat Live Radar (North = Forward -Z)">
        <canvas id="t-minimap" width="168" height="168"></canvas>
        <span class="t-compass-n">N</span>
      </div>
      <div class="t-sector-chip">
        <div id="hud-sector" class="text-[11px] font-bold text-slate-100 whitespace-nowrap">
          &#10022; S1/12 &middot; 0%
        </div>
        <div class="t-sep"></div>
        <div class="flex items-center gap-1" title="Befriended Cute Animals (Press T near animals)">
          <span class="t-critter-ico text-[11px] leading-none">&#10070;</span>
          <span id="hud-friends" class="font-mono font-bold text-xs text-pink-300 tabular-nums">0</span>
        </div>
      </div>
    </div>

    <!-- Direct Child 2: Top-Right Minimalist Genshin Telemetry + Circular Paimon Menu + Drawer -->
    <div class="pointer-events-auto flex flex-col items-end gap-1.5">
      <div class="t-top-right-strip">
        <div class="t-icon-chip" title="Collect enough stars to unlock the Summit Goal Pads">
          <span class="t-star text-xs leading-none">&#10022;</span>
          <span id="hud-stars" class="font-mono font-bold text-xs tabular-nums">0 / 253</span>
          <span id="hud-star-req" class="text-[11px] font-bold text-emerald-300">&#10003; Cozy</span>
        </div>
        <div class="t-sep"></div>
        <span id="hud-time" class="font-mono font-bold text-xs text-emerald-300 tabular-nums" title="Run Timer">0:00.0</span>
        <div class="t-sep"></div>
        <div id="hud-tether" class="text-[11px] font-mono font-bold text-rose-300 whitespace-nowrap px-1">
          Red String 12.0m &middot; Parallel
        </div>
        <button id="btn-hud-drawer" class="hud-btn t-paimon-orb" type="button" title="Chapters, Mode &amp; Settings (Esc)">
          <span class="t-paimon-ico">&#9881;</span><span class="t-hide-sm t-paimon-lbl">Menu</span>
        </button>
      </div>

      <!-- Collapsible 3-Section Teyvat Menu Drawer (Unchanged internal IDs!) -->
      <div id="hud-drawer" class="hidden glass-pill t-panel rounded-2xl p-3 flex flex-col gap-2" style="width:min(452px, 92vw);">
        <!-- ... keep exact existing #hud-drawer contents from index.html:902-930 ... -->
      </div>
    </div>
  </div>

  <!-- Live Picture-in-Picture "Partner Peek" Frame (Clear of Party Roster & Bottom-Right Skill Medallions!) -->
  <div id="pip-frame" class="hidden pointer-events-none absolute z-20 rounded-2xl" style="right:14px; bottom:112px;">
    <div id="pip-label" class="px-2.5 py-1 text-[11px] font-bold text-white">
      &#10022; Partner's Realm &middot; Hold V
    </div>
  </div>

  <!-- ===================================================================== -->
  <!-- MID-LEFT GENSHIN QUEST OBJECTIVE SIDEBAR (Frees Top-Center 80% Sky!)  -->
  <!-- ===================================================================== -->
  <div id="coop-banner" class="pointer-events-none absolute z-20 t-quest-sidebar">
    <div class="t-quest-card">
      <div class="t-quest-head">
        <span class="t-quest-diamond">&#10070;</span>
        <span id="t-quest-title" class="t-quest-title">Sector 1 &middot; Blossom Gorge</span>
        <span id="t-quest-dist" class="t-quest-dist tabular-nums">42m</span>
      </div>
      <div id="coop-hint" class="t-quest-line">
        Hana &amp; Ren begin in two unseen realms &mdash; weave their paths across 12 Sectors!
      </div>
    </div>
    <div id="story-pill" class="hidden pointer-events-none story-pill">
      <span id="story-speaker" class="story-speaker story-speaker-girl">&#10022; Hana</span>
      <span id="story-text" class="text-slate-100 text-left"></span>
    </div>
    <div class="t-status-chip-row">
      <div id="hud-combo" class="hidden glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-amber-300 whitespace-nowrap">
        &#10022; Harmony 1.0x
      </div>
      <div id="hud-blessing" class="hidden glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-pink-300 whitespace-nowrap">
        &#10070; Animal Blessing
      </div>
      <div id="hud-event" class="hidden glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-amber-300 whitespace-nowrap danger-pulse">
        &#10022; DESERT WIND!
      </div>
    </div>
    <div id="toast-banner" class="pointer-events-none opacity-0 transition-all duration-300 t-toast-wrap">
      <div id="toast-text" class="t-domain-toast"></div>
    </div>
  </div>

  <!-- ===================================================================== -->
  <!-- MID-RIGHT AUTHENTIC GENSHIN PARTY ROSTER (Clickable Swap, Desktop)    -->
  <!-- ===================================================================== -->
  <div id="t-party-roster" class="pointer-events-auto absolute z-20 t-party-roster">
    <button id="t-party-girl" class="t-party-slot active" type="button" title="Click or press Tab to play as Hana (Anemo Spark Mover)">
      <span class="t-party-chevron">&#9664;</span>
      <span class="t-party-meta">
        <span class="t-party-name">Hana <span class="t-party-elem t-elem-anemo">Anemo</span></span>
        <span class="t-party-hp-track"><span id="t-party-girl-hp" class="t-party-hp-fill" style="width:100%;"></span></span>
      </span>
      <span class="t-vision-orb t-vision-anemo">&#10022;</span>
      <span class="t-slot-num">1</span>
    </button>
    <button id="t-party-boy" class="t-party-slot" type="button" title="Click or press Tab to play as Ren (Geo Heavy Anchor)">
      <span class="t-party-chevron">&#9664;</span>
      <span class="t-party-meta">
        <span class="t-party-name">Ren <span class="t-party-elem t-elem-geo">Geo</span></span>
        <span class="t-party-hp-track"><span id="t-party-boy-hp" class="t-party-hp-fill" style="width:100%;"></span></span>
      </span>
      <span class="t-vision-orb t-vision-geo">&#10070;</span>
      <span class="t-slot-num">2</span>
    </button>
  </div>

  <!-- ===================================================================== -->
  <!-- DIEGETIC WORLD-SPACE OVERLAYS (Stamina Wheel + 3D Floating Waypoint)  -->
  <!-- ===================================================================== -->
  <div id="t-stamina-ring" class="pointer-events-none absolute z-20 t-stamina-ring" style="opacity:0;">
    <svg viewBox="0 0 36 36" width="34" height="34">
      <circle class="t-stam-bg" cx="18" cy="18" r="13"></circle>
      <circle id="t-stamina-arc" class="t-stam-fg" cx="18" cy="18" r="13" stroke-dasharray="81.68" stroke-dashoffset="0"></circle>
    </svg>
  </div>

  <div id="t-world-waypoint" class="pointer-events-none hidden absolute z-20 t-world-waypoint">
    <div class="t-wp-diamond"><span>&#10070;</span></div>
    <div id="t-wp-dist" class="t-wp-dist tabular-nums">42m</div>
  </div>

  <!-- ===================================================================== -->
  <!-- BOTTOM-CENTER GENSHIN EMERALD HP BAR (Houses visible #hud-hearts!)    -->
  <!-- ===================================================================== -->
  <div id="t-hp-wrap" class="pointer-events-none absolute z-20 t-hp-wrap">
    <div class="t-hp-header">
      <div id="hud-hearts" class="flex items-center gap-1 text-xs leading-none font-bold text-rose-400" title="Shared Team Hearts">
        <span class="text-emerald-300 text-xs font-extrabold">&#8734; Cozy</span>
      </div>
    </div>
    <div class="t-hp-track">
      <div id="t-hp-fill" class="t-hp-fill" style="width:100%;"></div>
    </div>
  </div>

  <!-- ===================================================================== -->
  <!-- BOTTOM-RIGHT CIRCULAR ELEMENTAL SKILL [F] & BURST [G] MEDALLIONS      -->
  <!-- ===================================================================== -->
  <div id="t-skill-cluster" class="pointer-events-auto absolute z-20 t-skill-cluster">
    <button id="t-skill-btn" class="t-medallion t-medallion-skill" type="button" title="Elemental Skill: Dash / Anchor Slam (F)">
      <span class="t-med-ico">&#10022;</span>
      <span id="t-skill-cd" class="t-med-cd"></span>
      <span id="hud-ability" class="t-med-badge text-[11px] font-bold text-pink-300 whitespace-nowrap">
        <kbd class="t-kbd">F</kbd> Dash
      </span>
    </button>
    <button id="t-burst-btn" class="t-medallion t-medallion-burst" type="button" title="Elemental Resonance / Clutch Tether Rescue (G)">
      <svg class="t-burst-svg" viewBox="0 0 64 64" width="64" height="64">
        <circle class="t-burst-track" cx="32" cy="32" r="29"></circle>
        <circle id="t-burst-ring" class="t-burst-arc" cx="32" cy="32" r="29" stroke-dasharray="182.21" stroke-dashoffset="182.21"></circle>
      </svg>
      <span class="t-med-ico t-med-ico-burst">&#10070;</span>
      <span id="t-burst-cd" class="t-med-cd"></span>
      <span id="hud-rescue" class="t-med-badge text-[11px] font-bold text-emerald-300 whitespace-nowrap">
        <kbd class="t-kbd">G</kbd> Rescue
      </span>
    </button>
  </div>
```

*(Note: Raise `#critter-prompt-wrap` Desktop `bottom` from `56px` → **`bottom: 76px`** so it floats cleanly `8px` above `#t-hp-wrap` (`y = 652..676`), with **0.0 px² overlap**!)*

---

## 2.3 Scoped Genshin Gameplay HUD CSS (`index.html`, strictly AFTER `/* === GAME_THEME_START === */`)

Every rule below is scoped inside `#game-wrap.t-scope` / `.t-scope` with **ZERO `:root` rules** and **ZERO live-gameplay `backdrop-filter: blur()`**:

```css
    /* === WAVE 4 GENSHIN ENVIRONMENTAL HUD (Zero :root, Zero live backdrop-filter!) === */
    #game-wrap.on-title #t-party-roster,
    #game-wrap.on-title #t-hp-wrap,
    #game-wrap.on-title #t-skill-cluster,
    #game-wrap.on-title #t-stamina-ring,
    #game-wrap.on-title #t-world-waypoint,
    #game-wrap.drawer-open #t-party-roster,
    #game-wrap.drawer-open #t-world-waypoint { display: none !important; }

    /* 1. Top-Left Circular Teyvat Minimap Radar + Compact Sector Tag */
    .t-top-left-cluster {
      display: flex; align-items: flex-start; gap: 10px;
    }
    .t-minimap-wrap {
      position: relative; width: 84px; height: 84px; flex-shrink: 0;
      border-radius: 9999px;
      background: radial-gradient(circle, rgba(20, 28, 42, 0.86) 0%, rgba(12, 17, 28, 0.94) 100%);
      border: 2px solid rgba(227, 198, 135, 0.86);
      box-shadow:
        inset 0 0 0 2px rgba(246, 213, 142, 0.22),
        0 6px 18px rgba(6, 10, 20, 0.52);
      overflow: visible;
    }
    #t-minimap {
      width: 80px; height: 80px; display: block; border-radius: 9999px;
    }
    .t-compass-n {
      position: absolute; top: -8px; left: 50%; transform: translateX(-50%);
      width: 17px; height: 15px; border-radius: 9999px;
      background: linear-gradient(180deg, #f7e2ad, #d4a64e);
      color: var(--t-ink-dark); border: 1px solid #fff6db;
      font-size: 9px; font-weight: 900; line-height: 13px; text-align: center;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
    }
    .t-sector-chip {
      display: inline-flex; align-items: center; gap: 7px;
      margin-top: 4px; padding: 4px 11px; border-radius: 999px;
      background: rgba(16, 22, 34, 0.64);
      border: 1px solid rgba(227, 198, 135, 0.34);
      box-shadow: 0 4px 14px rgba(6, 10, 20, 0.34);
    }

    /* 2. Top-Right Minimalist Genshin Telemetry Strip + Circular Paimon Menu Orb */
    .t-top-right-strip {
      display: inline-flex; align-items: center; justify-content: flex-end; gap: 8px;
      padding: 3px 4px 3px 12px; border-radius: 999px; min-height: 36px;
      background: rgba(16, 22, 34, 0.62);
      border: 1px solid rgba(227, 198, 135, 0.36);
      box-shadow: 0 4px 16px rgba(6, 10, 20, 0.36);
    }
    .t-icon-chip { display: inline-flex; align-items: center; gap: 5px; }
    .t-paimon-orb {
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      height: 30px; padding: 0 11px; border-radius: 9999px;
      background: radial-gradient(circle at 35% 30%, rgba(246, 213, 142, 0.28), rgba(20, 26, 40, 0.88));
      border: 1.5px solid rgba(227, 198, 135, 0.78);
      color: #fff3d2; font-size: 11px; font-weight: 700;
      box-shadow: inset 0 1px 0 rgba(255, 250, 232, 0.25), 0 2px 10px rgba(0, 0, 0, 0.35);
    }
    .t-paimon-orb:hover { border-color: var(--t-gold-bright); filter: brightness(1.08); }
    .t-paimon-ico { font-size: 13px; line-height: 1; color: var(--t-gold-bright); }
    .t-paimon-lbl { line-height: 1; }

    /* 3. Mid-Left Genshin Quest Objective Sidebar (Desktop: left 16px, top 114px, width 300px) */
    .t-quest-sidebar {
      left: 16px; top: 114px; width: 300px;
      display: flex; flex-direction: column; align-items: flex-start; gap: 5px;
    }
    .t-quest-card {
      width: 100%; padding: 7px 12px 7px 11px; border-radius: 4px 10px 10px 4px;
      background: linear-gradient(90deg, rgba(16, 22, 34, 0.72) 0%, rgba(16, 22, 34, 0.44) 76%, rgba(16, 22, 34, 0.0) 100%);
      border-left: 2.5px solid var(--t-gold-bright);
    }
    .t-quest-head {
      display: flex; align-items: center; gap: 6px; margin-bottom: 2px;
    }
    .t-quest-diamond {
      color: var(--t-gold-bright); font-size: 12px; line-height: 1; flex-shrink: 0;
      text-shadow: 0 0 8px rgba(246, 213, 142, 0.85);
    }
    .t-quest-title {
      font-family: var(--t-font-display); font-size: 12px; font-weight: 700;
      color: var(--t-gold-bright); letter-spacing: 0.02em;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .t-quest-dist {
      margin-left: auto; font-family: var(--t-font-mono); font-size: 10.5px; font-weight: 700;
      color: #fff3d2; padding: 0 5px; border-radius: 999px;
      background: rgba(246, 213, 142, 0.16); border: 1px solid rgba(227, 198, 135, 0.36);
    }
    .t-quest-sidebar .t-quest-line {
      display: block; padding: 0; border: none; border-radius: 0; background: none;
      text-align: left; font-size: 11px; font-weight: 600; line-height: 1.32;
      color: var(--t-ivory); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.88);
    }
    .t-quest-sidebar .t-quest-line::before { content: none; }
    .t-quest-sidebar .story-pill {
      max-width: 300px; padding: 5px 10px; font-size: 10.5px; border-radius: 6px;
      background: linear-gradient(90deg, rgba(14, 19, 30, 0.78) 0%, rgba(14, 19, 30, 0.46) 84%, transparent 100%);
      border: none; border-left: 2px solid rgba(227, 198, 135, 0.55);
    }
    .t-status-chip-row {
      display: flex; flex-wrap: wrap; align-items: center; gap: 5px;
    }
    .t-toast-wrap { max-width: 300px; }
    .t-quest-sidebar .t-domain-toast {
      padding: 4px 10px; font-size: 10.5px; text-align: left; border-radius: 4px;
      background: linear-gradient(90deg, rgba(16, 22, 34, 0.82) 0%, rgba(16, 22, 34, 0.45) 85%, transparent 100%);
      border-left: 2px solid var(--t-gold-bright);
    }
    .t-quest-sidebar .t-domain-toast::before,
    .t-quest-sidebar .t-domain-toast::after { display: none; }

    /* 4. Mid-Right Authentic Genshin Party Roster */
    .t-party-roster {
      right: 16px; top: 248px; width: 176px;
      display: flex; flex-direction: column; gap: 6px;
    }
    .t-party-slot {
      display: flex; align-items: center; gap: 7px; width: 100%;
      padding: 5px 7px 5px 5px; border-radius: 10px 22px 22px 10px;
      background: linear-gradient(90deg, transparent 0%, rgba(16, 22, 34, 0.52) 22%, rgba(16, 22, 34, 0.78) 100%);
      border: 1px solid rgba(227, 198, 135, 0.24);
      color: var(--t-ivory); cursor: pointer; text-align: right;
      transition: transform 120ms ease, border-color 140ms ease, background 140ms ease;
    }
    .t-party-slot:hover { border-color: rgba(227, 198, 135, 0.62); transform: translateX(-2px); }
    .t-party-slot.active {
      border-color: rgba(246, 213, 142, 0.82);
      background: linear-gradient(90deg, rgba(246, 213, 142, 0.08) 0%, rgba(22, 30, 46, 0.84) 100%);
      box-shadow: 0 4px 16px rgba(6, 10, 20, 0.42);
    }
    .t-party-chevron {
      font-size: 9px; color: var(--t-gold-bright); opacity: 0; flex-shrink: 0;
      text-shadow: 0 0 8px rgba(246, 213, 142, 0.85);
    }
    .t-party-slot.active .t-party-chevron { opacity: 1; }
    .t-party-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .t-party-name {
      font-size: 11px; font-weight: 700; line-height: 1.1; color: var(--t-ivory);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
      display: flex; align-items: center; justify-content: flex-end; gap: 5px;
    }
    .t-party-elem { font-size: 9px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
    .t-elem-anemo { color: #8cf2db; }
    .t-elem-geo   { color: #f6d58e; }
    .t-party-hp-track {
      width: 100%; height: 4px; border-radius: 999px; overflow: hidden;
      background: rgba(10, 14, 24, 0.72); border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .t-party-hp-fill {
      display: block; height: 100%; border-radius: 999px;
      background: linear-gradient(90deg, #6ad65c, #99eb72);
      transition: width 180ms ease;
    }
    .t-party-hp-fill.low { background: linear-gradient(90deg, #e11d48, #fb7185); }
    .t-vision-orb {
      width: 28px; height: 28px; border-radius: 9999px; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 13px; border: 1.5px solid rgba(227, 198, 135, 0.72);
    }
    .t-vision-anemo { background: radial-gradient(circle at 32% 30%, rgba(249, 168, 196, 0.55), rgba(40, 148, 136, 0.75)); color: #fff5f9; }
    .t-vision-geo   { background: radial-gradient(circle at 32% 30%, rgba(139, 213, 255, 0.55), rgba(168, 126, 48, 0.78)); color: #fff8e2; }
    .t-slot-num {
      width: 16px; height: 16px; border-radius: 4px; flex-shrink: 0;
      background: rgba(12, 16, 26, 0.78); border: 1px solid rgba(227, 198, 135, 0.42);
      color: var(--t-ivory-soft); font-size: 9.5px; font-weight: 800; line-height: 14px; text-align: center;
    }

    /* 5. Bottom-Center Slender Genshin Emerald HP Bar */
    .t-hp-wrap {
      left: 50%; bottom: 44px; transform: translateX(-50%); width: 256px;
      display: flex; flex-direction: column; align-items: center; gap: 3px;
    }
    .t-hp-header {
      display: flex; align-items: center; justify-content: center;
      padding: 1px 10px; border-radius: 999px;
      background: rgba(14, 18, 29, 0.60);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.90);
    }
    .t-hp-track {
      width: 100%; height: 7px; border-radius: 999px; overflow: hidden;
      background: rgba(12, 16, 26, 0.78);
      border: 1px solid rgba(227, 198, 135, 0.52);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.48);
    }
    .t-hp-fill {
      height: 100%; border-radius: 999px;
      background: linear-gradient(90deg, #5cc84a 0%, #8ae06b 65%, #b8f28a 100%);
      box-shadow: 0 0 8px rgba(138, 224, 107, 0.55);
      transition: width 180ms ease;
    }
    .t-hp-fill.warn { background: linear-gradient(90deg, #d97706, #fbbf24); box-shadow: 0 0 8px rgba(251, 191, 36, 0.55); }
    .t-hp-fill.low  { background: linear-gradient(90deg, #e11d48, #fb7185); box-shadow: 0 0 10px rgba(251, 113, 133, 0.72); }

    /* 6. Bottom-Right Circular Elemental Skill [F] & Burst [G] Medallions */
    .t-skill-cluster {
      right: 18px; bottom: 16px;
      display: flex; align-items: flex-end; gap: 14px;
    }
    .t-medallion {
      position: relative; border-radius: 9999px; padding: 0; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
      background: radial-gradient(circle at 35% 28%, rgba(36, 46, 68, 0.88), rgba(14, 18, 30, 0.94));
      border: 2px solid rgba(227, 198, 135, 0.74);
      box-shadow: inset 0 1px 0 rgba(255, 250, 232, 0.22), 0 6px 18px rgba(6, 10, 20, 0.52);
      transition: transform 110ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    .t-medallion:hover { border-color: var(--t-gold-bright); transform: translateY(-1px); }
    .t-medallion:active { transform: scale(0.94); }
    .t-medallion-skill { width: 54px; height: 54px; margin-bottom: 12px; }
    .t-medallion-burst { width: 64px; height: 64px; margin-bottom: 12px; border-color: rgba(246, 213, 142, 0.86); }
    .t-medallion-burst.surge-ready {
      border-color: #fff2b2;
      box-shadow: 0 0 22px rgba(246, 213, 142, 0.82), inset 0 0 14px rgba(246, 213, 142, 0.40);
    }
    .t-med-ico { font-size: 20px; color: #f6e7c1; text-shadow: 0 0 10px rgba(246, 213, 142, 0.55); position: relative; z-index: 2; }
    .t-med-ico-burst { font-size: 24px; color: var(--t-gold-bright); }
    .t-med-cd {
      position: absolute; inset: 0; border-radius: 9999px; pointer-events: none; z-index: 3;
      background: conic-gradient(rgba(8, 12, 22, 0.76) var(--cd-deg, 0deg), transparent 0deg);
    }
    .t-burst-svg { position: absolute; inset: -2px; transform: rotate(-90deg); pointer-events: none; z-index: 1; }
    .t-burst-track { fill: none; stroke: rgba(227, 198, 135, 0.16); stroke-width: 3; }
    .t-burst-arc { fill: none; stroke: #f6d58e; stroke-width: 3; stroke-linecap: round; transition: stroke-dashoffset 120ms linear; }
    /* Immune to game.js updateHud() DOM.hudAbility/hudRescue.className overwrites! */
    .t-med-badge,
    #t-skill-cluster #hud-ability,
    #t-skill-cluster #hud-rescue {
      position: absolute; bottom: -14px; left: 50%; transform: translateX(-50%); z-index: 4;
      display: inline-flex; align-items: center; gap: 3px;
      padding: 1px 6px; border-radius: 999px;
      background: rgba(14, 18, 29, 0.88); border: 1px solid rgba(227, 198, 135, 0.44);
      font-size: 10px; line-height: 1.25;
    }

    /* 7. Character-Adjacent Curved Genshin Stamina Wheel */
    .t-stamina-ring {
      width: 34px; height: 34px; margin-left: -17px; margin-top: -17px;
      transition: opacity 220ms ease;
      filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.72));
    }
    .t-stamina-ring svg { transform: rotate(-90deg); }
    .t-stam-bg { fill: none; stroke: rgba(14, 18, 29, 0.65); stroke-width: 4.5; }
    .t-stam-fg { fill: none; stroke: #a8e85a; stroke-width: 3.6; stroke-linecap: round; transition: stroke 140ms ease; }
    .t-stam-fg.warn { stroke: #f7b944; }
    .t-stam-fg.low  { stroke: #ff5a6e; }

    /* 8. 3D-Projected Floating World-Space Waypoint Diamond */
    .t-world-waypoint {
      transform: translate(-50%, -50%);
      display: flex; flex-direction: column; align-items: center; gap: 2px;
    }
    .t-wp-diamond {
      width: 24px; height: 24px; border-radius: 4px; transform: rotate(45deg);
      background: radial-gradient(circle, rgba(246, 213, 142, 0.34), rgba(18, 24, 38, 0.72));
      border: 1.5px solid var(--t-gold-bright);
      box-shadow: 0 0 12px rgba(246, 213, 142, 0.62);
      display: flex; align-items: center; justify-content: center;
    }
    .t-wp-diamond > span {
      transform: rotate(-45deg); color: #fff6d6; font-size: 11px; line-height: 1;
    }
    .t-wp-dist {
      font-family: var(--t-font-mono); font-size: 10.5px; font-weight: 800;
      color: #fff9e6; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95), 0 0 8px rgba(0, 0, 0, 0.85);
    }

    /* Compact Mobile / Touch Overrides (Zero Overlaps on 390x844!) */
    @media (max-width: 640px) {
      .t-minimap-wrap, #t-party-roster, #t-skill-cluster { display: none !important; }
      .t-top-left-cluster { width: 100%; }
      .t-sector-chip { width: 100%; margin-top: 0; justify-content: space-between; padding: 3px 8px; border-radius: 10px; }
      .t-top-right-strip { width: 100%; padding: 3px 6px 3px 8px; gap: 5px; min-height: 26px; border-radius: 10px; justify-content: space-between; }
      .t-paimon-orb { width: 24px; height: 24px; padding: 0; }
      .t-quest-sidebar {
        left: 50%; transform: translateX(-50%); width: calc(100vw - 16px) !important;
        align-items: center; gap: 3px;
      }
      .t-quest-card { border-left: none; border-bottom: 1px solid rgba(227, 198, 135, 0.32); border-radius: 8px; padding: 4px 10px; background: rgba(14, 18, 30, 0.72); }
      .t-quest-sidebar .t-quest-line { text-align: center; font-size: 10px; }
      .t-quest-sidebar .story-pill { max-width: 100%; font-size: 10px; }
      .t-hp-wrap { bottom: 124px; width: 168px; }
    }
    @media (pointer: coarse) {
      #t-skill-cluster { display: none !important; }
      #critter-prompt-wrap { bottom: 156px !important; }
      #pip-frame { bottom: 156px !important; right: 10px !important; }
    }
```

---

## 2.4 JavaScript Wiring Specification (`game.js`)

### 1. Cache All 21 New DOM IDs in `DOM = { ... }` (`game.js:3644–3697`)
Add every single new ID right inside `const DOM = { ... }` (guaranteeing **0 orphaned IDs** in `static_integrity.mjs --strict`):

```js
    tMinimapWrap: document.getElementById("t-minimap-wrap"),
    tMinimap: document.getElementById("t-minimap"),
    tQuestTitle: document.getElementById("t-quest-title"),
    tQuestDist: document.getElementById("t-quest-dist"),
    tPartyRoster: document.getElementById("t-party-roster"),
    tPartyGirl: document.getElementById("t-party-girl"),
    tPartyGirlHp: document.getElementById("t-party-girl-hp"),
    tPartyBoy: document.getElementById("t-party-boy"),
    tPartyBoyHp: document.getElementById("t-party-boy-hp"),
    tHpWrap: document.getElementById("t-hp-wrap"),
    tHpFill: document.getElementById("t-hp-fill"),
    tSkillCluster: document.getElementById("t-skill-cluster"),
    tSkillBtn: document.getElementById("t-skill-btn"),
    tSkillCd: document.getElementById("t-skill-cd"),
    tBurstBtn: document.getElementById("t-burst-btn"),
    tBurstRing: document.getElementById("t-burst-ring"),
    tBurstCd: document.getElementById("t-burst-cd"),
    tStaminaRing: document.getElementById("t-stamina-ring"),
    tStaminaArc: document.getElementById("t-stamina-arc"),
    tWorldWaypoint: document.getElementById("t-world-waypoint"),
    tWpDist: document.getElementById("t-wp-dist"),
```

### 2. Clickable Party Roster & Skill/Burst Medallion Handlers (Zero Keybinding Collisions!)
- **Party Swap:** Wire `DOM.tPartyGirl` (`click` → if `!coop2P && !netRole && activeChar !== "girl"` call `switchActiveChar("girl")`) and `DOM.tPartyBoy` (`click` → if `!coop2P && !netRole && activeChar !== "boy"` call `switchActiveChar("boy")`). **DO NOT** bind `Digit1`/`Digit2` to swap because `Digit1`–`Digit4` are already bound to 3D Co-op Pings ([`game.js:5824–5831`](file:///home/antigravity/sbang002/chibi-skybound/game.js#L5824-L5831)) and enforced by `tests/static_integrity.mjs`!
- **Skill/Burst Clicks:** Wire `DOM.tSkillBtn` (`click` → `triggerRoleAction(chars[activeChar])`) and `DOM.tBurstBtn` (`click` → `triggerTetherPull(chars[activeChar])`).

### 3. Responsive `syncHudLayout()` (`game.js:3707–3721`)
Keep `#coop-banner` at exact `top: 114px` on Desktop (`16px` below the `84px` minimap!) and dynamic below `#hud-top` on Mobile `≤ 640px`:
```js
  function syncHudLayout() {
    isCoarsePointer = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    isCompactViewport = typeof window !== "undefined" && window.innerWidth <= 640;
    if (!DOM.hudTop || !DOM.coopBanner) return;
    if (DOM.gameWrap && DOM.gameWrap.classList.contains("drawer-open")) return;
    const rect = DOM.hudTop.getBoundingClientRect();
    if (rect.height > 0) {
      const wrapTop = DOM.gameWrap ? DOM.gameWrap.getBoundingClientRect().top : 0;
      const minTop = isCompactViewport ? 54 : 114;
      const gapPx = isCompactViewport ? 8 : 14;
      const topPx = Math.max(minTop, Math.ceil((rect.bottom - wrapTop) + gapPx));
      const topStr = `${topPx}px`;
      if (DOM.coopBanner.style.top !== topStr) DOM.coopBanner.style.top = topStr;
    }
  }
```

### 4. Non-Punishing Genshin Stamina Tracking (`createCharacter` & `stepCharacter`)
Add `stamina: 100, staminaDelay: 0, staminaFade: 0` to `createCharacter` (`game.js:4381`) and reset to `100` in `loadLevel`. Inside `stepCharacter` (`game.js:6154`):
- Sprinting while moving (`dashing && hSpeed > 1.2 && ch.grounded`) drains `26 * dt`; Slingshot Dash (`triggerRoleAction`) costs `22` stamina (capped cleanly at `0`, never blocks Dash or Jump!).
- When `ch.stamina <= 0.5`, sprint eases gently back to base run speed (`6.8 m/s`) until `ch.stamina >= 18` — authentic Genshin feel with **zero broken platforming jumps**!
- After `0.35s` not draining, regenerates at `+42/s` (ground) or `+22/s` (air).
- `ch.staminaFade` stays `0.65s` after reaching `100%`, then fades `#t-stamina-ring` smoothly to `opacity: 0`.

### 5. Next Waypoint Target Resolver (`getNextWaypointPos(ch)`)
Computes the exact 3D `(x, y, z)` destination for BOTH the **Mid-Left Quest Distance (`#t-quest-dist`)**, the **Top-Left Minimap Goal Diamond**, and the **3D Floating Waypoint (`#t-world-waypoint`)**:
1. If `isSameWorld()` → returns `goalPos` (`[0, 28.5, -1086]`, Summit Goal Arch!).
2. Otherwise finds the next unpassed Sector Mark / Milestone Waypoint ahead of `ch.z` (`mk.z < ch.z - 4.0`) in `ch`'s realm (`x = nearest platform X at mk.z`, `y = nearest platform Y + 2.4`), falling back to the Convergence Portal (`portals[portals.length - 1].a`) or `goalPos`.

### 6. Live Top-Left Circular Teyvat Minimap Renderer (`drawMinimap()`, throttled to 20 Hz)
Pre-cache `const minimapCtx = DOM.tMinimap ? DOM.tMinimap.getContext("2d") : null;` once at startup and run on a `0.05s` accumulator (`minimapAccum >= 0.05`, skipped when `!gameStarted || isCompactViewport || !minimapCtx`):
- Radius `R = 84` (`168×168` HiDPI backing buffer), world span `46m` (`scale = 80 / 46`). North-up (`-Z` = up, matching Genshin Impact's fixed-north minimap!).
- **Layer 1:** Biome-tinted radial parchment/meadow backdrop (`forest`: `#1e362a`, `desert`: `#3a2d1d`, `arctic`: `#1c2d42`, `ocean`: `#163644`).
- **Layer 2:** Translucent **rotating camera FOV cone** (`±32°` around `-camYaw`, `rgba(246, 213, 142, 0.22)` radial fade).
- **Layer 3:** Nearby platforms (`|p.x - ac.x| < 48 && |p.z - ac.z| < 48`) filled with crisp biome-matched miniature terrain polygons (`rgba(116, 178, 92, 0.72)` forest, `rgba(218, 176, 108, 0.72)` desert, `rgba(176, 216, 245, 0.72)` arctic, `rgba(98, 198, 210, 0.72)` ocean).
- **Layer 4:** Uncollected golden stars (`#f6d58e` `2.5px` glints) + glowing **Red String tether line** (`#ff6b8b`, dashed if in parallel realms pointing toward partner's relative Z).
- **Layer 5:** Partner dot (`Ren` `#8bd5ff` or `Hana` `#f9a8c4`) + active hero rotated directional chevron arrow (ivory with gold outline) + **pulsing gold 4-point Waypoint diamond** (`#f6d58e`, clamped cleanly at radius `70px` if off-radar!).

### 7. Zero-GC 3D-to-2D Screen Projection for `#t-stamina-ring` & `#t-world-waypoint`
Add one pre-allocated scratch matrix `const _mVP = new Float32Array(16);` alongside `_mProj` / `_mView` (`game.js:91`). At the end of `renderViewport` (ONLY for the main player viewport — never for `camStates.pip`!):
```js
  function projectToScreen(wx, wy, wz, vp, cssW, cssH, out) {
    const cx = vp[0]*wx + vp[4]*wy + vp[8]*wz  + vp[12];
    const cy = vp[1]*wx + vp[5]*wy + vp[9]*wz  + vp[13];
    const cz = vp[2]*wx + vp[6]*wy + vp[10]*wz + vp[14];
    const cw = vp[3]*wx + vp[7]*wy + vp[11]*wz + vp[15];
    const inFront = cw > 0.05;
    const invW = 1.0 / (Math.abs(cw) > 0.001 ? Math.abs(cw) : 0.001);
    const nx = (inFront ? cx : -cx) * invW;
    const ny = (inFront ? cy : -cy) * invW;
    out[0] = (nx * 0.5 + 0.5) * cssW;
    out[1] = (0.5 - ny * 0.5) * cssH;
    out[2] = inFront ? (cz * invW) : 2.0;
    return inFront;
  }
```
- **`#t-world-waypoint`:** Project `wpPos = getNextWaypointPos(focusChar)` into `cssW × cssH` (or half-width in 2P Split). Hide if distance `< 4.5m` or `!gameStarted` or `drawer-open`. Clamp smoothly inside safe inner frame `x ∈ [330, cssW - 205]` (Desktop) / `[28, cssW - 28]` (Mobile), `y ∈ [64, cssH - 132]` so it **NEVER overlaps `#hud-top`, `#coop-banner`, `#t-party-roster`, `#t-hp-wrap`, or `#t-skill-cluster`**!
- **`#t-stamina-ring`:** Project `(focusChar.x, focusChar.y + 1.35, focusChar.z)`, offset `(+36px, -18px)`, update `strokeDashoffset = 81.68 * (1 - stamFrac)`, toggle `.warn` (`< 0.45`) / `.low` (`< 0.20`), and fade smoothly to `opacity: 0` when full.

### 8. Live HUD Sync Additions Inside `updateHud(dt)` (`game.js:5396–5624`)
All strictly dirty-checked on `prevHud` (zero idle DOM churn!):
- **HP Bar (`#t-hp-fill`, `#t-party-girl-hp`, `#t-party-boy-hp`):** `hpPct = gameMode === "cozy" ? 100 : Math.round((hearts / MAX_HEARTS) * 100)`; apply `.warn` (`<= 60%`) / `.low` (`<= 20%`).
- **Party Roster Active State (`#t-party-girl`, `#t-party-boy`):** `.active` toggled on active character (both `.active` when `coop2P`).
- **Skill & Burst Cooldown Sweeps (`#t-skill-cd`, `#t-burst-cd`, `#t-burst-ring`, `#t-burst-btn`):**
  - Skill sweep `--cd-deg`: `Math.round(Math.min(1, chars.girl.dashCd / 1.55) * 360) + "deg"` (or `0deg` for Ren's toggle Anchor; glows cyan-gold when `chars.boy.anchored`).
  - Burst sweep `--cd-deg`: `Math.round(Math.min(1, rescueCooldown / 6.0) * 360) + "deg"`.
  - Burst Resonance ring `strokeDashoffset`: `182.21 * (1 - (synergy.surgeActive ? 1.0 : synergy.resonance / 100))`, toggling `.surge-ready` when `synergy.surgeActive`.
- **Quest Title & Distance (`#t-quest-title`, `#t-quest-dist`):** `Sector ${sec.sec} · ${sec.name}` and `${Math.round(wpDist)}m`.
- **PiP Partner Peek Coordinates (`game.js:9732–9736`):** Update Desktop PiP viewport from `cw * 0.26 × ch * 0.26` at `bottom: 54px` → **`cw * 0.21 × ch * 0.22`** at **`bottom: 112px`** (matching `#pip-frame` CSS `bottom: 112px`), keeping `12px` clearance above `#t-skill-cluster` and `106px` below `#t-party-roster`!

---

## 2.5 Exact Compatibility & `0.0 px²` Overlap Proof Matrix

### A. Complete DOM ID Audit (115 Total = 94 Existing + 21 New → 0 Orphaned!)
- **All 94 Existing IDs Preserved:** `game-wrap`, `glcanvas`, `split-divider`, `damage-flash`, `loading-overlay`, `loading-sub`, `title-overlay`, `title-mode-solo`, `title-mode-2p`, `title-mode-online`, `title-gamemode`, `title-biomes`, `title-puzzle-seed`, `btn-start-game`, `btn-shuffle-puzzles`, `hud-top`, `hud-sector`, `hud-hearts`, `hud-stars`, `hud-star-req`, `hud-friends`, `hud-time`, `hud-tether`, `hud-ability`, `hud-rescue`, `btn-hud-drawer`, `hud-drawer`, `btn-char-girl`, `btn-char-boy`, `btn-coop`, `btn-online`, `btn-gamemode`, `btn-shading`, `btn-outline`, `btn-sound`, `btn-reset`, `btn-title`, `pip-frame`, `pip-label`, `coop-banner`, `coop-hint`, `story-pill`, `story-speaker`, `story-text`, `hud-combo`, `hud-blessing`, `hud-event`, `toast-banner`, `toast-text`, `online-overlay`, `online-status`, `online-room-box`, `online-code-display`, `btn-copy-link`, `online-actions`, `btn-host-room`, `join-code-input`, `btn-join-room`, `btn-leave-room`, `btn-close-online`, `lose-overlay`, `lose-title`, `lose-reason`, `lose-stars`, `lose-time`, `lose-hearts`, `btn-lose-checkpoint`, `btn-lose-title`, `btn-lose-retry`, `win-overlay`, `win-rank`, `win-title`, `win-score`, `win-best`, `win-splits`, `win-stars`, `win-time-label`, `win-time`, `win-hearts-label`, `win-hearts`, `btn-win-title`, `btn-replay`, `btn-next-course`, `critter-prompt-wrap`, `btn-critter-interact`, `controls-hint`, `controls-hint-text`, `joy-base`, `joy-knob`, `touch-swap`, `touch-action`, `touch-rescue`, `touch-dash`, `touch-jump`.
- **All 21 New IDs (100% bound in `DOM = { ... }`):** `t-minimap-wrap`, `t-minimap`, `t-quest-title`, `t-quest-dist`, `t-party-roster`, `t-party-girl`, `t-party-girl-hp`, `t-party-boy`, `t-party-boy-hp`, `t-hp-wrap`, `t-hp-fill`, `t-skill-cluster`, `t-skill-btn`, `t-skill-cd`, `t-burst-btn`, `t-burst-ring`, `t-burst-cd`, `t-stamina-ring`, `t-stamina-arc`, `t-world-waypoint`, `t-wp-dist`.

### B. Exact Pixel Bounding-Box Matrix (`0.0 px²` Overlap Verified Across All 7 States)

#### 1. Desktop `1280 × 720` (Covers: Cozy, Ren Anchored, PiP Open, Drawer Open, Arcade, 2P Split)
| Element | `x0` | `x1` | `y0` | `y1` | Size (`w × h`) | Visibility / Notes |
|---|---:|---:|---:|---:|---|---|
| `#hud-top` (container) | `12` | `1268` | `12` | `96` | `1256 × 84` | Closed drawer (`y1 = 96 < 114`) |
| `#hud-top > div:first-child` (Minimap + Sector) | `12` | `258` | `12` | `96` | `246 × 84` | `590px` open sky gap to right strip |
| `#hud-top > div:last-child` (Right Telemetry + Orb) | `848` | `1268` | `12` | `48` | `420 × 36` | Zero overlap with left cluster |
| `#hud-drawer` (when open) | `816` | `1268` | `54` | `304` | `452 × 250` | `drawer-open` hides `#coop-banner`, `#t-party-roster`, `#t-world-waypoint` |
| `#coop-banner` (Mid-Left Quest Sidebar) | `16` | `316` | `114` | `292` | `300 × 178` | Max height w/ story + toast; `18px` below `#hud-top`, `390px` above bottom |
| `#t-party-roster` (Mid-Right Party) | `1088` | `1264` | `248` | `344` | `176 × 96` | `106px` above `#pip-frame`, hidden on `drawer-open` |
| `#pip-frame` (when Hold `V` / auto-pop) | `998` | `1266` | `450` | `608` | `268 × 158` | `106px` below Party Roster, `12px` above `#t-skill-cluster` |
| `#critter-prompt-wrap` (when near interactable) | `440` | `840` | `612` | `644` | `≤400 × 32` | `8px` above `#t-hp-wrap`, `158px` left of `#pip-frame` |
| `#t-hp-wrap` (Bottom-Center HP Bar + `#hud-hearts`) | `512` | `768` | `652` | `676` | `256 × 24` | `6px` above `#controls-hint`, `340px` left of `#t-skill-cluster` |
| `#controls-hint` (Bottom Keycap Ribbon) | `280` | `1000` | `682` | `710` | `≤720 × 28` | `≥108px` left of `#t-skill-cluster` even in 2P Split |
| `#t-skill-cluster` (Bottom-Right `[F]` & `[G]`) | `1108` | `1262` | `620` | `704` | `154 × 84` | `12px` below `#pip-frame`, `108px` right of `#controls-hint` |
| `#t-world-waypoint` (Clamped 3D Marker) | `330` | `1075` | `64` | `588` | `64 × 42` | Clamped strictly inside open center canvas — **0.0 px² overlap** |

#### 2. Mobile Portrait `390 × 844` (`pointer: coarse`, `max-width: 640px`)
| Element | `x0` | `x1` | `y0` | `y1` | Size (`w × h`) | Visibility / Notes |
|---|---:|---:|---:|---:|---|---|
| `#hud-top > div:first-child` (Sector + Friends) | `6` | `384` | `6` | `30` | `378 × 24` | Minimap hidden on mobile |
| `#hud-top > div:last-child` (Stars + Time + Tether + ⚙) | `6` | `384` | `34` | `60` | `378 × 26` | `4px` below first row |
| `#coop-banner` (Centered Compact Quest + Story) | `8` | `382` | `68` | `164` | `374 × 96` | `8px` below `#hud-top` |
| `#critter-prompt-wrap` (Touch Interact Pill) | `12` | `378` | `656` | `688` | `≤366 × 32` | `14px` above `#t-hp-wrap` |
| `#t-hp-wrap` (Compact HP Bar + `#hud-hearts`) | `111` | `279` | `702` | `720` | `168 × 18` | `10px` above right touch cluster |
| `#joy-base` (Left Virtual Joystick) | `12` | `100` | `742` | `830` | `88 × 88` | Exact `88×88` QA invariant preserved! |
| `.touch-cluster` (Right Action Cluster) | `228` | `378` | `720` | `830` | `150 × 110` | `128px` clear of `#joy-base` (`#t-skill-cluster` & `#t-party-roster` hidden) |

---

## 2.6 Implementation Order & Verification Checklist for Pod 1 & Pod 2

1. **Pod 1 Graphics (`game.js`):**
   - Apply §1.1 (`grass_island`, `sand_island`, `ice_island`, `coral_island`, `cliff_*`), §1.2 (`worldProg`, `skyProg`, `BIOME_ATMO_EXT`), §1.3 (`nat_barrier_*`, `ruin_seal_bollard`, `lock_curtain` height caps), §1.4 (`ridge_*`, `vista_*`, `addWindingCornerBend` `cliffH = 3.4`), §1.5 (`trap_*` Cider Lake / Lagoon / Fjord / Quicksand + `BIOME_THEMES` update), and §1.6 (`det_flower_tuft` sway, `det_forest_lantern`, `genshin_windmill_*`, `genshin_waypoint`, `genshin_ruin_arch`).
2. **Pod 1 UI/UX (`index.html` + `game.js`):**
   - Apply §2.2 HTML markup (exact 2 direct children in `#hud-top`, 94 existing + 21 new IDs), §2.3 scoped CSS after `/* === GAME_THEME_START === */` (zero `:root`, zero live `backdrop-filter`), and §2.4 JS wiring (`DOM`, `drawMinimap`, `projectToScreen`, `getNextWaypointPos`, stamina, party clicks, medallion radial cooldowns, PiP `bottom: 112px`).
3. **Mandatory Verification Gates:**
   - Run `node tests/static_integrity.mjs --strict` → confirm `9 PASS | 0 WARN | 0 FAIL` (`115` DOM IDs, `103` PREFABS, `0` orphaned IDs, `0` missing CSS utilities, `0` keybinding collisions).
   - Run `python3 tests/qa_sprint01.py` → confirm **`0.0 px²` HUD overlap** across Cozy, Ren Anchored, PiP Open, Drawer Open, Arcade, 2P Split, and Mobile `390×844`, and `88×88` `#joy-base`.
   - Visually verify fresh Wave 4 screenshots (`desktop_gameplay.png`, `2p_split.png`, `desktop_title.png`, `desktop_drawer_open.png`, `mobile_gameplay.png`): open cerulean sky across top-center 80%, warm sage-olive Mondstadt meadows with drifting cloud shadows, glistening Cider Lake water (zero purple blobs, zero 7.8m lattice fences!), circular minimap radar, mid-left quest tracker, mid-right party roster, bottom-center emerald HP bar, bottom-right circular `[F]`/`[G]` medallions, curved stamina wheel, and 3D floating Waypoint diamond!
