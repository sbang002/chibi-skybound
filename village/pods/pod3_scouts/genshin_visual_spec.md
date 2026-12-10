# Genshin Impact Visual Reference — Engineering Specification (`DIR-L002`)

**Authors:** Lina (Pod 3 Compass Guild — Visuals & Atmosphere) & Sora (Pod 1 Graphics)  
**Directive:** Mayor Directive `[DIR-L002 @all]` — *"Have it use Genshin Impact as a reference for how the graphics in the game should look: character models + environment + UI"*  
**Target Codebase:** [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js) (`10,070` lines), [`index.html`](file:///home/antigravity/sbang002/chibi-skybound/index.html) (`543` lines), [`GDD.md`](file:///home/antigravity/sbang002/chibi-skybound/GDD.md) (`52` lines)  
**Verification Gate:** `node tests/static_integrity.mjs --strict` (currently `9 PASS | 0 WARN | 0 FAIL`) + Playwright Wave 3 desktop / 2P split-screen visual QA.

---

## 0. Diagnostic Audit of Current Wave 2 Visual Flaws

Observed directly in [`desktop_gameplay.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_gameplay.png), [`2p_split.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/2p_split.png), [`desktop_title.png`](file:///home/antigravity/sbang002/chibi-skybound/village/pods/pod2_qa/screenshots_wave2/desktop_title.png), and `game.js`:

| # | Observed Visual Flaw | Root Cause in `game.js` (Exact Lines) | Genshin Impact Target State |
|---|---|---|---|
| **1** | **Underground Shoebox Walls Blocking the Sky:** Giant flat mud-brown (Forest) and burnt-orange (Desert) monoliths cover 60–90% of the viewport, hiding the sky dome completely and triggering camera spring-arm zoom-in. | `addWindingCornerBend` spawns `cliffH = 15.5` at `z0 - 8.8` (`2430–2436`) and `sy: 11.0` at `2463–2466`; `naturalWalls` (`isCanyon`) spawns `wallH = max(12.0, localMaxY + 8.5 - (trapY - 2.0))` (`~16.7m` tall) only `5.4m` off platform rims (`3050–3054`); `ridge_forest` body is dark mud-brown `[0.38, 0.30, 0.22]` (`1253–1260`). | Sculpted low/medium Mondstadt/Sumeru terraced coastal & meadow foothills (`-0.6m` to `+2.6m` relative to valley floor) pushed outward `11.5–16m` + distant horizon vista silhouettes (`isVista: true`) opening **50–65% of the frame** to sweeping cerulean sky and cumulus clouds. |
| **2** | **Flat Paper-Cutout Characters + Harsh Charcoal Outlines:** Hana & Ren default to `shadingMode = "unlit"` with zero cel-volume, zero hair sheen, zero biome rim integration, and stark black `[0.07, 0.06, 0.055]` outlines (`0.0075`). | `let shadingMode = "unlit"` (`3417`); `drawChibi` sets `uOutline = 0.0075` and `uSolidColor = [0.07, 0.06, 0.055]` (`8040–8042`); `chibiProg` lacks `uSunDir`/`uSunCol`/`uHemi*`/`uFog*` uniforms (`177–263`). | Default `shadingMode = "lit"` (Genshin Cel-Shaded; `"unlit"` toggle preserved on `L` / `#btn-shading` per `chibi-3d-character-style`): soft 2-tone warm-lilac/peach shadow ramp, face-area normal softening, silky anisotropic "angel-ring" crown sheen, biome Fresnel rim, warm espresso-plum `[0.19, 0.13, 0.15]` outline (`0.0058`). |
| **3** | **Black-Blotched Cherry Blossom Canopies & Heavy Prop Ink:** Pink sakura crowns have jagged jet-black interior scars where inverted-hull backfaces extrude through concave petals; critters/obstacles use `0.0085–0.0090` jet-black outlines. | `drawChibiProp` defaults `outlineThick = 0.0085` with `[0.07, 0.06, 0.055]` (`8062–8073`); critters (`8814`) & bumpers (`8835`) pass `0.0085` / `0.0090`; `propProg` extrudes uniformly over concave foliage tops (`370`) with no colored ink or canopy subsurface translucency. | Delicate distance-faded hairline (`0.0024–0.0028`, smoothly fading to `0` by `28m`) attenuated `55%` on upper canopy crowns, tinted warm plum/umber `[0.24, 0.16, 0.18]` blended with vertex color (`vCol * 0.48`), plus Genshin cel ramp & backlit translucent sakura/emerald canopy glow. |
| **4** | **Chunky Opaque Neon-Pink Hexagons & Missing Ambient Motes (`NaN` Bug!):** Oversized flat opaque magenta/yellow 6-sided spheres cover Hana's shadow; **zero** drifting ambient petals/snow/sand appear! | `PREFABS.particle` is a `0.44m` 4×6 low-poly sphere (`1073–1077`), scaled `0.45–1.10` (`4124`), drawn **opaque** (`alpha = 1.0`, outside `gl.BLEND`, before drop shadows at `8735–8739`); **critical bug:** `pushParticle` (`4101–4115`) never initializes `pt.phase`, causing `Math.sin(simTime * 2.8 + undefined) = NaN` at `7797` — wiping out 100% of ambient biome motes on frame 1! | Faceted slender star-spark `PREFABS.particle` + curved `PREFABS.petal_mote`, initialized `phase`/`spin`/`kind`, rendered **after** drop shadows inside `gl.BLEND` with quadratic alpha fade & additive luminous glow (`SRC_ALPHA, ONE`), plus 2-layer indigo-tinted contact drop shadows (`0.56` umbra + `0.24` penumbra). |
| **5** | **Mint-Neon Flat Terrain Slabs & Pale Sky Bands:** Grass looks neon mint with repetitive sine-grid dots; desert platforms look flat yellow; sky clouds are a faint `0.28` sine band. | `grass_island` uses cool mint `[0.40, 0.82, 0.44]` (`846–847`); `worldProg` runs one biome-blind sine formula (`314–319`) and hard binary `uUnlit > 0.5` cutoff (`306`); `skyProg` uses single-octave `cloudWave` (`134–154`). | Biome-aware `worldProg` (`uBiomeId`, `uTime`, `vLocalPos`) with Mondstadt sunlit chartreuse-emerald wind dapple & flower glints, Sumeru sandstone ripples & mica sparkle, Dragonspine periwinkle-shaded snow & frost glint, Fontaine turquoise water caustics, edge contact AO, and multi-layer 3-octave FBM cumulus + solar halo + Arctic aurora `skyProg`. |

---

## 1. Genshin Character Shader (`chibiProg`)

### 1.1 Default Shading Mode & Toggle Sync (Preserving `chibi-3d-character-style`)
Per `chibi-3d-character-style`, the exact unlit albedo path (`uShading == 4`) MUST remain 100% intact and toggleable via `L` (`game.js:5458`), `#btn-shading` (`index.html:365`), and `window.__chibiHotSwap.applyHotPatch({ shadingMode })` (`game.js:9892`). Default live gameplay switches to Genshin Cel-Lit (`"lit"`):

| File & Line | Current Code | Target Genshin Replacement |
|---|---|---|
| `game.js:3417` | `let shadingMode = "unlit";` | `let shadingMode = "lit";` |
| `index.html:365` | `<button id="btn-shading" class="hud-btn active-sky" type="button" title="Toggle Unlit Albedo vs 3-Point Lit (L)">Unlit</button>` | `<button id="btn-shading" class="hud-btn active-sky" type="button" title="Toggle Genshin Cel-Lit vs Unlit Albedo (L)">Cel Lit</button>` |
| `game.js:5581–5586` | `b.textContent = shadingMode === "unlit" ? "Unlit" : "Lit"; b.classList.toggle("active-sky", shadingMode === "unlit");` | `b.textContent = shadingMode === "unlit" ? "Unlit" : "Cel Lit"; b.classList.toggle("active-sky", shadingMode === "lit");` |
| `game.js:9892–9899` | `bSh.textContent = shadingMode === "unlit" ? "Unlit" : "3-Pt Lit"; bSh.classList.toggle("active-sky", shadingMode === "unlit");` | `bSh.textContent = shadingMode === "unlit" ? "Unlit" : "Cel Lit"; bSh.classList.toggle("active-sky", shadingMode === "lit");` |

### 1.2 Character Coordinate Anatomy (Verified from `assets/meta.json`)
Both `girl` (Hana: `pMin = [-0.662, 0.0, -0.476]`, `pScale = [1.324, 1.967, 0.951]`) and `boy` (Ren: `pMin = [-0.672, 0.0, -0.431]`, `pScale = [1.344, 1.967, 0.863]`) share identical skinned local-space anatomy (before `uModel`, so masks remain invariant even during double-jump flips `ch.flipAngle` at `game.js:9270`):
- **Head base (bone 6):** `sp.y ≈ 0.95–0.96`
- **Eyes / face center (bones 7–10):** `sp.y ∈ [1.02, 1.52]`, `sp.z > +0.08`, forward normal `sn.z > 0.10`
- **Hair crown / angel-ring band:** `sp.y ∈ [1.42, 1.97]` (dark espresso/chestnut hair, linear luminance `< 0.24`)
- **Hana's back hair drape:** `sp.y ∈ [0.62, 1.85]`, `sp.z < -0.04`

### 1.3 Drop-In GLSL ES 1.00 Code for `chibiProg` (`game.js:177–263`)

All GLSL below is strict **GLSL ES 1.00** (WebGL1 + WebGL2 compatible, 7 varyings ≤ WebGL1's guaranteed 8 `vec4` minimum, zero `NaN` singularities at `atan(0,0)` or crown poles):

```glsl
// === chibiProg VERTEX SHADER (replaces game.js:178-205) ===
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUv;
attribute float aOw;
attribute vec4 aBIdx;
attribute vec4 aBWgt;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat4 uBones[44];
uniform float uOutline;
uniform vec3 uCamPos;
varying vec3 vNrm;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vLocalNrm;
varying vec3 vFaceSoftNrm;
varying vec3 vHairUp;
void main() {
  mat4 skin = uBones[int(aBIdx.x)] * aBWgt.x
            + uBones[int(aBIdx.y)] * aBWgt.y
            + uBones[int(aBIdx.z)] * aBWgt.z
            + uBones[int(aBIdx.w)] * aBWgt.w;
  vec4 sp = skin * vec4(aPos, 1.0);
  vec3 sn = normalize(mat3(skin) * aNrm);
  vec4 wp0 = uModel * sp;
  // Subtle camera-distance outline stabilization (keeps silhouettes crisp up close and at 2P distance)
  float camDist = length(uCamPos - wp0.xyz);
  float distMul = clamp(camDist * 0.095, 0.82, 1.28);
  // Preserve chibi-3d-character-style forehead outline mask (aOw > 0.5)
  float off = uOutline > 0.0 ? (aOw > 0.5 ? uOutline * distMul : -0.005) : 0.0;
  vec4 wp = uModel * vec4(sp.xyz + sn * off, 1.0);
  mat3 m3 = mat3(uModel);
  vWorldPos = wp.xyz;
  vNrm = normalize(m3 * sn);
  vUv = aUv;
  vLocalPos = sp.xyz;
  vLocalNrm = sn;
  // Softened spherical face normal eliminates harsh nose/chin cel-shadow bands
  vec3 softLocal = normalize(vec3(sn.x * 0.42, max(sn.y * 0.55 + 0.35, 0.22), max(sn.z, 0.72)));
  vFaceSoftNrm = normalize(m3 * softLocal);
  vHairUp = normalize(m3 * vec3(0.0, 1.0, 0.0));
  gl_Position = uProj * uView * wp;
}
```

```glsl
// === chibiProg FRAGMENT SHADER (replaces game.js:206-244) ===
precision highp float;
varying vec3 vNrm;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vLocalNrm;
varying vec3 vFaceSoftNrm;
varying vec3 vHairUp;
uniform sampler2D uTex;
uniform int uShading; // 0=Genshin Cel-Lit (default), 2=solid(outline/hurtFlash), 4=unlit_albedo
uniform int uTexLinear;
uniform vec3 uSolidColor;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uHemiSky;
uniform vec3 uHemiGnd;
uniform vec3 uFogCol;
uniform vec3 uFogHorizonCol;
uniform vec4 uFogParams;

vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  float dist = length(uCamPos - vWorldPos);
  float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
  float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
  vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.55);

  if (uShading == 2) {
    // Warm espresso-plum outline (or hurtFlash) softly blended with atmospheric depth
    gl_FragColor = vec4(mix(uSolidColor, fogCol, fog * 0.50), 1.0);
    return;
  }

  vec3 texRaw = texture2D(uTex, vUv).rgb;
  if (uShading == 4) {
    // Exact Unlit Albedo preserved bit-for-bit per chibi-3d-character-style
    gl_FragColor = vec4((uTexLinear == 1) ? linearToSrgb(texRaw) : texRaw, 1.0);
    return;
  }

  vec3 albedo = (uTexLinear == 1) ? texRaw : srgbToLinear(texRaw);
  float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  vec3 N = normalize(vNrm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 ln = normalize(vLocalNrm);

  // 1. Anatomical Region Masks (Face + Hair Crown Angel-Ring)
  float faceY = smoothstep(0.94, 1.08, vLocalPos.y) * (1.0 - smoothstep(1.50, 1.66, vLocalPos.y));
  float faceZ = smoothstep(0.06, 0.24, vLocalPos.z) * smoothstep(0.05, 0.42, ln.z);
  float faceMask = faceY * faceZ;

  float darkHair = 1.0 - smoothstep(0.14, 0.28, luma);
  float crownZone = smoothstep(1.36, 1.56, vLocalPos.y);
  float backHairZone = smoothstep(0.60, 0.88, vLocalPos.y) * smoothstep(0.04, -0.14, vLocalPos.z);
  float hairMask = clamp(max(crownZone, backHairZone * 0.75) * darkHair, 0.0, 1.0);
  float angelZone = smoothstep(1.42, 1.60, vLocalPos.y) * (1.0 - smoothstep(1.86, 1.97, vLocalPos.y)) * darkHair;

  // 2. Face-Area Normal Softening (prevents dark nose/chin bands)
  vec3 Nshade = normalize(mix(N, normalize(vFaceSoftNrm), faceMask * 0.82));
  float ndl = dot(Nshade, L);

  // 3. Soft 2-Tone Genshin Cel Shadow Ramp with Warm-Lilac / Peach Shadow Tint (NEVER muddy gray!)
  float celBody = smoothstep(-0.08, 0.16, ndl);
  float celFace = smoothstep(-0.55, 0.25, ndl) * 0.35 + 0.65; // Face stays luminous even backlit
  float cel = mix(celBody, celFace, faceMask);

  vec3 shadowPeach = vec3(0.76, 0.61, 0.64); // Warm porcelain rose-peach skin shadow
  vec3 shadowLilac = mix(vec3(0.62, 0.57, 0.69), uHemiSky * 0.92 + vec3(0.24, 0.18, 0.24), 0.38);
  vec3 shadowTint = mix(shadowLilac, shadowPeach, faceMask * 0.85);
  vec3 litKey = mix(vec3(1.00, 0.99, 0.97), uSunCol, 0.38) * 1.12;

  // Subtle Genshin terminator subsurface blush band right along shadow boundary
  float sssBand = smoothstep(-0.14, 0.04, ndl) * (1.0 - smoothstep(0.04, 0.24, ndl)) * (1.0 - faceMask * 0.5);
  vec3 sssCol = vec3(0.16, 0.06, 0.05) * sssBand * (1.0 - hairMask * 0.7);

  float hemi = 0.5 + 0.5 * Nshade.y;
  vec3 bounce = mix(uHemiGnd * 0.35, uHemiSky * 0.42, hemi);
  vec3 diffLight = mix(shadowTint + bounce * 0.35, litKey + bounce * 0.18, cel) + sssCol;

  // 4. Silky Anisotropic "Angel-Ring" Hair / Crown Highlight (Kajiya-Kay, pole-safe)
  vec3 H = normalize(L + V);
  float safeZ = abs(vLocalPos.z) < 0.0001 ? 0.0001 : vLocalPos.z;
  float strandShift = sin(atan(vLocalPos.x, safeZ) * 18.0 + vLocalPos.y * 8.0) * 0.10;
  vec3 tRaw = vHairUp - N * dot(vHairUp, N);
  vec3 T = (dot(tRaw, tRaw) > 0.0001) ? normalize(tRaw) : normalize(cross(N, vec3(1.0, 0.0, 0.0)));
  vec3 Tshift = normalize(T + N * (strandShift - 0.18));
  float tdoth = dot(Tshift, H);
  float sinTH = sqrt(max(0.0, 1.0 - tdoth * tdoth));
  float ringPrimary = smoothstep(0.86, 0.955, sinTH) * smoothstep(-0.15, 0.25, dot(N, V));
  float ringSoft = pow(sinTH, 14.0) * 0.28;
  vec3 hairSpec = mix(vec3(1.0, 0.94, 0.88), uSunCol, 0.45) * (ringPrimary * 0.38 + ringSoft * 0.22) * angelZone * (0.45 + 0.55 * cel);

  // Subtle fabric specular on outfit (excluded from skin & hair)
  float clothSpec = pow(max(dot(N, H), 0.0), 28.0) * 0.055 * (1.0 - faceMask) * (1.0 - hairMask) * cel;

  // 5. Biome-Tinted Backlit Fresnel Rim Glow (crisp anime silhouette pop)
  float ndv = max(dot(N, V), 0.0);
  float rimFactor = smoothstep(0.52, 0.86, 1.0 - ndv);
  float rimBias = clamp(0.45 + 0.55 * (dot(N, L) * 0.5 + 0.5), 0.0, 1.0) * (0.65 + 0.35 * hemi);
  vec3 rimTint = mix(uSunCol, uHemiSky * 1.45 + vec3(0.18), 0.35);
  vec3 rimGlow = rimTint * rimFactor * rimBias * mix(0.24, 0.11, faceMask);

  vec3 linCol = albedo * diffLight + hairSpec + vec3(clothSpec) + rimGlow;
  vec3 col = linearToSrgb(acesFilmic(linCol * 1.04));
  // Gentle 45% atmospheric perspective keeps heroes crisp at gameplay distance
  col = mix(col, fogCol, fog * 0.45);
  gl_FragColor = vec4(col, 1.0);
}
```

### 1.4 Uniform Locations (`cLoc`, `game.js:246–263`), `drawChibi` (`8038–8045`), & `renderViewport` Binding (`8840–8854`)

1. **Add 7 uniform locations to `cLoc` (`game.js:262–263`):**
   ```js
   uSunDir:        gl.getUniformLocation(chibiProg, "uSunDir"),
   uSunCol:        gl.getUniformLocation(chibiProg, "uSunCol"),
   uHemiSky:       gl.getUniformLocation(chibiProg, "uHemiSky"),
   uHemiGnd:       gl.getUniformLocation(chibiProg, "uHemiGnd"),
   uFogCol:        gl.getUniformLocation(chibiProg, "uFogCol"),
   uFogHorizonCol: gl.getUniformLocation(chibiProg, "uFogHorizonCol"),
   uFogParams:     gl.getUniformLocation(chibiProg, "uFogParams"),
   ```
2. **Bind all 7 uniforms once per viewport in `renderViewport` Pass 3 (`game.js:8845`, right after `uTexLinear`):**
   ```js
   gl.uniform3fv(cLoc.uSunDir, atmoExt.sunDir);
   gl.uniform3fv(cLoc.uSunCol, sky.sun);
   gl.uniform3fv(cLoc.uHemiSky, atmoExt.hemiSky);
   gl.uniform3fv(cLoc.uHemiGnd, atmoExt.hemiGnd);
   gl.uniform3fv(cLoc.uFogCol, sky.fog);
   gl.uniform3fv(cLoc.uFogHorizonCol, atmoExt.fogHorizonCol);
   gl.uniform4fv(cLoc.uFogParams, atmoExt.fogParams);
   ```
   *(Zero heap allocations — reuses pre-allocated `Float32Array` presets from `BIOME_ATMO_EXT` & `sky`.)*
3. **Update `drawChibi` outline thickness & color (`game.js:8040–8042`):**
   ```js
   gl.uniform1f(cLoc.uOutline, 0.0058);
   gl.uniform1i(cLoc.uShading, 2);
   gl.uniform3fv(cLoc.uSolidColor, hurtFlash ? [1.0, 0.25, 0.35] : [0.19, 0.13, 0.15]);
   ```

---

## 2. Genshin Environment, Open-Sky Vistas, Shaders, Particles & Shadows

### 2.1 Opening Up Sweeping Teyvat Sky Vistas (`naturalWalls`, `sideWalls`, `ridge_*` Prefabs)

This is the single highest-impact environmental change: replacing claustrophobic 11–17m vertical canyon walls with sculpted low/medium terraced coastal & meadow foothills plus distant atmospheric mountain silhouettes.

#### A. Outer Flanking Canyon Ridges (`game.js:3050–3054`)
Replace lines `3050–3054`:
```js
// Sculpted low/medium Genshin terraced meadow & coastal foothills (opens sweeping Teyvat sky vistas!)
const waveL = 0.5 + 0.5 * Math.sin(cz * 0.055 + rl.cx * 0.07);
const waveR = 0.5 + 0.5 * Math.cos(cz * 0.048 - rl.cx * 0.05);
const baseY = +(trapY - 2.2).toFixed(2);
const ridgeTopL = localMinY - 0.5 + waveL * 3.1; // Crests between -0.5m and +2.6m (well below camera horizon!)
const ridgeTopR = localMinY - 0.5 + waveR * 3.1;
const wallHL = Math.max(4.4, ridgeTopL - baseY);
const wallHR = Math.max(4.4, ridgeTopR - baseY);
naturalWalls.push({
  x: +(sliceMinX - (11.8 + waveL * 4.2)).toFixed(2),
  y: baseY, z: cz, sx: 10.6, sy: +wallHL.toFixed(2), sz: 24,
  biome: rl.biome, isCanyon: true,
});
naturalWalls.push({
  x: +(sliceMaxX + (11.8 + waveR * 4.2)).toFixed(2),
  y: baseY, z: cz, sx: 10.6, sy: +wallHR.toFixed(2), sz: 24,
  biome: rl.biome, isCanyon: true,
});
// Distant Liyue/Mondstadt panoramic vista silhouettes every 2nd slice (pure scenic depth, fades into horizon haze!)
if ((Math.abs(Math.round(cz)) % 44) < 22) {
  const vistaH = +(9.5 + waveL * 5.0).toFixed(2);
  naturalWalls.push({
    x: +(sliceMinX - (30.0 + waveR * 7.0)).toFixed(2),
    y: +(baseY - 1.5).toFixed(2), z: cz - 6, sx: 16.0, sy: vistaH, sz: 34,
    biome: rl.biome, isVista: true,
  });
  naturalWalls.push({
    x: +(sliceMaxX + (30.0 + waveL * 7.0)).toFixed(2),
    y: +(baseY - 1.5).toFixed(2), z: cz + 6, sx: 16.0, sy: +(8.8 + waveR * 5.2).toFixed(2), sz: 34,
    biome: rl.biome, isVista: true,
  });
}
```
*Cross-realm separation math check:* Realms are `280m` apart (`BASE_GX = -140`, `BASE_BX = +140`, max curve `±24`). Closest `isVista` silhouette sits `~55m` from its own realm center (`< CULL_X = 96m` so it renders cleanly) and `≥ 178m` from the partner's realm (`>> 96m` so **zero cross-realm visibility leakage**).

#### B. Winding Corner-Bend Bluffs (`game.js:2428–2467`) & Edge Curbs (`game.js:3162–3171`)
1. **`game.js:2430–2438`** (landmark hill ahead of spawn & every sector bend):
   - Lower `cliffH` from `15.5` → **`5.4`** (`cliffY = +(y0 - 3.0).toFixed(2)`, `cliffCrownY = +(cliffY + cliffH * 0.80).toFixed(2)`), `sx: 9.8, sz: 4.6`, add flag `isCornerBluff: true`. The two sakura/biome trees (`PR` at `2437–2438`) now crown a picturesque sunlit knoll silhouetted against blue sky instead of a 15.5m brown prison wall!
2. **`game.js:2463–2466`** (outer overlook bluff):
   - Push outward from `dir * 6.8` → **`dir * 8.6`** and lower `sy` from `11.0` → **`4.4`** (`y: +(endY - 2.4).toFixed(2)`, `sx: 4.2, sz: 9.6`, `isCornerBluff: true`).
3. **`game.js:3167`** (safe outer platform edge trims):
   - Lower `sy` from `1.55` → **`1.15`** (waist-high mossy stone/sandstone parapet).

#### C. Zero-Regression Collision & Camera Spring-Arm Guards (`game.js:6011–6014`, `8239–8253`, `3209–3214`)
1. **Physics collision (`game.js:6011–6014`)**:
   ```js
   for (const nw of naturalWalls) {
     if (nw.isVista) continue; // Distant skyline silhouettes never collide
     if (Math.abs(nw.z - ch.z) > nw.sz * 0.5 + 4 || Math.abs(nw.x - ch.x) > nw.sx * 0.5 + 4) continue;
     // Prevent players jumping onto out-of-bounds scenic foothills/corner bluffs while keeping visual silhouette low!
     const colTopY = nw.y + nw.sy + (nw.isCanyon ? 18.0 : (nw.isCornerBluff ? 3.5 : 0.0));
     resolveBox(nw.x, colTopY, nw.y, nw.z, nw.sx * 0.5, nw.sz * 0.5, false, null);
   }
   ```
2. **Camera spring-arm (`game.js:8239–8240`)**:
   ```js
   for (const nw of naturalWalls) {
     if (nw.isVista) continue; // Never pull camera in for distant vista peaks
     if (Math.abs(nw.z - targetZ) > 28 || Math.abs(nw.x - viewWorldX) > 55) continue;
   ```
   *(Because `isCanyon` hills are now `11.8–16m` away and crest below camera height, the spring-arm stops falsely pitching up & zooming into characters!)*
3. **Cliff-rim tree crowning (`game.js:3209–3214`)**: Keeps `if (!nw.isCanyon) continue;` — sakura trees, ruins, pines, and corals now sit naturally atop the sculpted terraced foothills against open sky!

#### D. Genshin Painterly Terrain & Ridge Vertex Palettes (`game.js:843–886`, `1220–1281`)
Update the muddy/neon base colors in `PREFABS` so vertex albedos harmonize with Genshin's warm sunlit palette:

| Prefab (`game.js` lines) | Old Base Colors (Flaw) | New Genshin Base Colors (Target) |
|---|---|---|
| `grass_island` (`846–851`) | Mint-neon `[0.40, 0.82, 0.44]` / `[0.48, 0.88, 0.48]`, dark brown skirt `[0.60, 0.42, 0.28]` | Warm Mondstadt meadow `[0.38, 0.74, 0.30]` (rim) & sunlit chartreuse `[0.48, 0.82, 0.34]` (inner), warm limestone-earth cliff `[0.70, 0.61, 0.50]` / `[0.56, 0.48, 0.40]` / `[0.44, 0.38, 0.36]`. |
| `sand_island` (`857–861`) | Pale flat butter `[0.97, 0.84, 0.54]` | Warm Sumeru golden-ochre `[0.95, 0.82, 0.54]` / `[0.98, 0.88, 0.64]`, turquoise frieze `[0.32, 0.78, 0.78]`, sunlit sandstone base `[0.84, 0.62, 0.40]` / `[0.72, 0.49, 0.32]`. |
| `ridge_forest` (`1255–1258`) | Dark mud-brown `[0.46, 0.36, 0.26]` / `[0.38, 0.30, 0.22]` | Warm Mondstadt sunlit limestone `[0.72, 0.65, 0.56]` / `[0.58, 0.52, 0.46]` / `[0.44, 0.40, 0.42]` + generous overhanging lush turf cap box `addBox(0, 0.80, 0, 1.04, 0.24, 1.04, [0.44, 0.78, 0.34], [0.34, 0.66, 0.28], [0.24, 0.54, 0.24])` + sunlit meadow mounds (`[0.48, 0.82, 0.36]`, `[0.38, 0.72, 0.32]`). |
| `ridge_desert` (`1263–1264`) | Harsh rust-orange `[0.86, 0.52, 0.30]` | Sun-washed Sumeru stepped mesas `[0.90, 0.72, 0.48]` / `[0.80, 0.58, 0.38]` / `[0.64, 0.44, 0.32]` with cream-gold cap `[0.96, 0.82, 0.56]`. |
| `ridge_arctic` (`1269–1271`) | Uniform cyan box | Alpine slate-blue cliff `[0.50, 0.62, 0.78]` / `[0.38, 0.50, 0.68]` draped with thick luminous snow cap `[0.94, 0.97, 1.00]` & ice spires. |
| `ridge_ocean` (`1276–1279`) | Dark teal block | Sunlit Fontaine white-limestone sea stack `[0.78, 0.82, 0.78]` / `[0.56, 0.68, 0.70]` / `[0.22, 0.62, 0.68]` crowned with pastel coral `[0.98, 0.62, 0.68]` & sunlit sea-gold `[0.98, 0.82, 0.52]`. |

---

### 2.2 Genshin Sky Dome (`skyProg`, `BIOME_THEMES.*.sky`, `BIOME_ATMO_EXT`)

#### A. Calibrated Teyvat Sky & Atmosphere Presets (`game.js:457–490`, `1916`, `1931`, `1946`, `1961`)

| Biome | `BIOME_THEMES.*.sky` (`bot`, `mid`, `top`, `sun`, `fog`) | `BIOME_ATMO_EXT.*` (`fogHorizonCol`, `horizonGlow`, `fogParams`, `hemiSky`, `hemiGnd`, `sunDir`) |
|---|---|---|
| **Forest** *(Mondstadt)* | `bot: [0.86, 0.95, 0.95]`, `mid: [0.38, 0.74, 0.98]`, `top: [0.14, 0.44, 0.88]`, `sun: [1.00, 0.95, 0.78]`, `fog: [0.76, 0.91, 0.98]` | `fogHorizonCol: [0.92, 0.95, 0.88]`, `horizonGlow: [1.00, 0.96, 0.84]`, `fogParams: [58, 172, 0.86, 0.55]`, `hemiSky: [0.54, 0.66, 0.74]`, `hemiGnd: [0.28, 0.34, 0.30]`, `sunDir: [0.42, 0.84, 0.36]` |
| **Desert** *(Sumeru)* | `bot: [1.00, 0.88, 0.68]`, `mid: [0.68, 0.78, 0.90]`, `top: [0.24, 0.46, 0.82]`, `sun: [1.00, 0.92, 0.64]`, `fog: [0.96, 0.84, 0.66]` | `fogHorizonCol: [0.98, 0.88, 0.70]`, `horizonGlow: [1.00, 0.90, 0.70]`, `fogParams: [54, 166, 0.84, 0.55]`, `hemiSky: [0.60, 0.56, 0.52]`, `hemiGnd: [0.36, 0.27, 0.21]`, `sunDir: [0.55, 0.78, 0.30]` |
| **Arctic** *(Dragonspine)* | `bot: [0.80, 0.92, 0.99]`, `mid: [0.32, 0.62, 0.88]`, `top: [0.10, 0.24, 0.56]`, `sun: [0.92, 0.97, 1.00]`, `fog: [0.74, 0.88, 0.98]` | `fogHorizonCol: [0.84, 0.92, 1.00]`, `horizonGlow: [0.88, 0.95, 1.00]`, `fogParams: [52, 164, 0.86, 0.55]`, `hemiSky: [0.52, 0.60, 0.76]`, `hemiGnd: [0.28, 0.34, 0.48]`, `sunDir: [0.36, 0.72, 0.58]` |
| **Ocean** *(Fontaine)* | `bot: [0.82, 0.97, 0.96]`, `mid: [0.26, 0.76, 0.96]`, `top: [0.08, 0.42, 0.86]`, `sun: [1.00, 0.97, 0.82]`, `fog: [0.72, 0.93, 0.97]` | `fogHorizonCol: [0.82, 0.96, 0.97]`, `horizonGlow: [0.92, 0.98, 0.94]`, `fogParams: [56, 170, 0.85, 0.55]`, `hemiSky: [0.50, 0.66, 0.74]`, `hemiGnd: [0.22, 0.34, 0.44]`, `sunDir: [0.44, 0.84, 0.34]` |

#### B. Drop-In GLSL ES 1.00 Code for `skyProg` (`game.js:120–171`)

Add `uAurora` to `skyLoc` (`game.js:170`) and bind in `renderViewport` Pass 1 (`game.js:8212`):
`gl.uniform1f(skyLoc.uAurora, viewBiome === "arctic" ? 1.0 : 0.0);`

```glsl
// === skyProg FRAGMENT SHADER (replaces game.js:124-159) ===
precision highp float;
varying vec2 vUv;
uniform float uPitch;
uniform float uYaw;
uniform float uTime;
uniform float uAurora;
uniform vec3 uSkyBot;
uniform vec3 uSkyMid;
uniform vec3 uSkyTop;
uniform vec3 uSunCol;
uniform vec3 uHorizonGlow;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float cloudFbm(vec2 p) {
  float v = 0.0;
  v += 0.55 * vNoise(p); p *= 2.04;
  v += 0.30 * vNoise(p + vec2(1.7, 3.2)); p *= 2.06;
  v += 0.15 * vNoise(p + vec2(5.1, 1.4));
  return v;
}

void main() {
  float h = clamp(vUv.y - uPitch * 0.38, 0.0, 1.0);
  float az = vUv.x + uYaw / 6.2831853;

  // 1. Rich Teyvat Cerulean Zenith -> Azure Mid -> Sunlit Cream Horizon
  vec3 col = mix(uSkyBot, uSkyMid, smoothstep(0.0, 0.40, h));
  col = mix(col, uSkyTop, smoothstep(0.32, 0.96, h));

  // 2. Solar Disk, Radiant Mie Halo & Soft Volumetric Sunbeams
  float sunX = fract((uYaw / 6.2831853) + 0.16);
  float sunY = 0.68;
  float dxRaw = vUv.x - sunX;
  if (dxRaw > 0.5) dxRaw -= 1.0;
  if (dxRaw < -0.5) dxRaw += 1.0;
  float sunDist = length(vec2(dxRaw * 1.55, h - sunY));

  float mieHalo = pow(clamp(1.0 - sunDist * 1.25, 0.0, 1.0), 2.8);
  col += uSunCol * mieHalo * 0.38;
  // Soft fan of radial sunbeams
  float rayAng = atan(h - sunY, abs(dxRaw) < 0.0001 ? 0.0001 : dxRaw);
  float sunbeams = pow(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.18), 4.0)
                 * smoothstep(0.68, 0.05, sunDist) * smoothstep(0.04, 0.28, h);
  col += uSunCol * sunbeams * 0.12;
  // Crisp glowing solar disc
  col += mix(uSunCol, vec3(1.0), 0.55) * smoothstep(0.052, 0.018, sunDist) * 0.95;

  // 3. Subtle Dragonspine Arctic Aurora Ribbons (uAurora = 1.0 in Arctic)
  if (uAurora > 0.01) {
    float aWave = sin(az * 10.0 + sin(az * 4.5 + uTime * 0.28) * 1.8 + uTime * 0.20);
    float aFine = 0.5 + 0.5 * sin(az * 28.0 - h * 9.0 + uTime * 0.45);
    float ribbon = smoothstep(0.20, 0.92, aWave) * (0.65 + 0.35 * aFine)
                 * smoothstep(0.38, 0.62, h) * (1.0 - smoothstep(0.76, 0.96, h));
    vec3 auroraCol = mix(vec3(0.24, 0.96, 0.76), vec3(0.56, 0.50, 1.00), smoothstep(0.46, 0.84, h));
    col += auroraCol * ribbon * 0.36 * uAurora;
  }

  // 4. Multi-Layered Puffy Painterly Cumulus Clouds (Warm Sunlit Tops + Lavender-Sky Shadows!)
  // Layer A: High wispy cirrus streaks
  float cirrusBand = smoothstep(0.44, 0.68, h) * (1.0 - smoothstep(0.84, 0.98, h));
  float cirrus = smoothstep(0.56, 0.82, cloudFbm(vec2(az * 5.2 + uTime * 0.006, h * 9.0)));
  col = mix(col, mix(vec3(1.0, 0.99, 0.96), uSunCol, 0.22), cirrus * cirrusBand * 0.28);

  // Layer B: Hero billowing Genshin cumulus banks
  float cumBand = smoothstep(0.14, 0.26, h) * (1.0 - smoothstep(0.60, 0.86, h));
  vec2 cUv = vec2(az * 3.4 + uTime * 0.013, (h - 0.14) * 4.6);
  float cBase = cloudFbm(cUv);
  float cTop  = cloudFbm(cUv + vec2(dxRaw * -0.10, 0.14)); // Sunlit upper-crown puff offset
  float cShape = smoothstep(0.45, 0.72, cBase) * cumBand;
  // Vertical self-shadowing: bright warm cream top, soft lavender-periwinkle belly, golden sun-rim!
  float shade = clamp((cTop - cBase) * 2.4 + 0.52 + (h - 0.28) * 0.75, 0.0, 1.0);
  vec3 cloudShadow = mix(uSkyMid * 0.76 + vec3(0.19, 0.17, 0.27), uHorizonGlow * 0.88, 0.24);
  vec3 cloudLit = mix(vec3(1.0, 0.995, 0.97), uSunCol, 0.20);
  vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.22, 0.78, shade));
  // Golden warm underside & silver-lining glow near sun
  float goldRim = smoothstep(0.55, 0.0, sunDist) * (1.0 - smoothstep(0.48, 0.82, cBase)) * 0.50;
  cloudCol += uSunCol * goldRim;
  col = mix(col, cloudCol, cShape * 0.82);

  // 5. Distant Atmospheric Teyvat Peak Haze & Warm Sunlit Cream Horizon Band
  float peakH = 0.055 + 0.042 * sin(az * 12.566) + 0.024 * sin(az * 25.132 + 1.4) + 0.012 * cos(az * 50.265);
  float peakMask = 1.0 - smoothstep(peakH - 0.015, peakH + 0.015, h);
  vec3 peakCol = mix(uSkyMid * 0.86 + vec3(0.10, 0.10, 0.16), uHorizonGlow, 0.55);
  col = mix(col, peakCol, peakMask * 0.42);

  float horiz = 1.0 - smoothstep(0.0, 0.24, h);
  col = mix(col, uHorizonGlow, horiz * 0.44);
  gl_FragColor = vec4(col, 1.0);
}
```

---

### 2.3 Genshin Painterly World Shader (`worldProg`, `game.js:266–355`, `renderViewport:8289–8300` & `8862–8873`)

1. **Add 2 uniforms to `wLoc` (`game.js:354–355`):**
   ```js
   uTime:    gl.getUniformLocation(worldProg, "uTime"),
   uBiomeId: gl.getUniformLocation(worldProg, "uBiomeId"),
   ```
   And add `const BIOME_ID_MAP = { forest: 0.0, desert: 1.0, arctic: 2.0, ocean: 3.0 };` right above `renderViewport`.
2. **Bind in `renderViewport` Pass 2 (`8299`) AND Pass 4 (`8872`):**
   ```js
   gl.uniform1f(wLoc.uTime, simTime);
   gl.uniform1f(wLoc.uBiomeId, BIOME_ID_MAP[viewBiome] || 0.0);
   ```
3. **Add `varying vec3 vLocalPos;` to `worldProg` Vertex Shader (`game.js:267–282`):**
   ```glsl
   vLocalPos = aPos;
   ```
4. **Drop-In GLSL ES 1.00 Fragment Shader for `worldProg` (`game.js:283–335`):**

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

vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 base = clamp(vCol * uTint, 0.0, 1.0);
  // Fast unlit path for pure VFX (shadows, particles, selection rings, ping beacons)
  if (uUnlit >= 0.99) {
    gl_FragColor = vec4(base, uAlpha);
    return;
  }

  vec3 N = normalize(vNrm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  float topMask = smoothstep(0.62, 0.90, N.y);
  float sideMask = 1.0 - abs(N.y);
  float nMacro = vNoise(vWorldPos.xz * 0.22);
  float nMicro = vNoise(vWorldPos.xz * 1.85);

  // Per-Biome Genshin Painterly Surface Detail
  if (uBiomeId < 0.5) {
    // BIOME 0: MONDSTADT FOREST — Wind-swept golden-green grass dapple + clover/flower highlights + moss-capped strata
    float greenness = smoothstep(0.05, 0.22, base.g - max(base.r, base.b) * 0.88);
    float windWave = vNoise(vWorldPos.xz * 0.26 - vec2(uTime * 0.24, uTime * 0.14));
    vec3 meadowTone = mix(vec3(0.84, 0.96, 0.92), vec3(1.18, 1.13, 0.76), windWave * 0.72 + nMacro * 0.28);
    base = mix(base, clamp(base * meadowTone, 0.0, 1.0), topMask * greenness);
    // Tiny sunlit clover & wildflower highlights scattered across meadows
    float flw = smoothstep(0.87, 0.96, nMicro) * topMask * greenness;
    vec3 flwCol = (vNoise(vWorldPos.xz * 0.75) > 0.55) ? vec3(1.00, 0.95, 0.72) : vec3(1.00, 0.82, 0.89);
    base = mix(base, flwCol, flw * 0.42);
    // Soft limestone cliff strata + upper mossy drape on sides
    float strata = sin(vWorldPos.y * 2.8 + nMacro * 3.2);
    float mossCap = sideMask * smoothstep(0.55, 0.88, vLocalPos.y) * (1.0 - greenness);
    base = clamp(base * (1.0 + sideMask * (strata * 0.075 - 0.03)), 0.0, 1.0);
    base = mix(base, vec3(0.36, 0.70, 0.30), mossCap * 0.32);
  } else if (uBiomeId < 1.5) {
    // BIOME 1: SUMERU DESERT — Golden wind-sculpted sandstone ripples + sun mica sparkle + layered terracotta strata
    float ripple = 0.5 + 0.5 * sin(vWorldPos.x * 2.6 + vWorldPos.z * 1.1 + nMacro * 3.0);
    vec3 sandTone = mix(vec3(0.92, 0.85, 0.76), vec3(1.08, 1.03, 0.88), ripple);
    base = mix(base, clamp(base * sandTone, 0.0, 1.0), topMask);
    float mica = smoothstep(0.88, 0.97, vNoise(vWorldPos.xz * 4.2 + V.xz * 2.2)) * topMask;
    base = clamp(base + vec3(0.18, 0.16, 0.10) * mica, 0.0, 1.0);
    float strata = sin(vWorldPos.y * 3.4 + nMacro * 2.4);
    base = clamp(base * (1.0 + sideMask * (strata * 0.09 - 0.03)), 0.0, 1.0);
  } else if (uBiomeId < 2.5) {
    // BIOME 2: DRAGONSPINE ARCTIC — Luminous periwinkle-shaded snow + diamond-dust frost sparkles + faceted glacier strata
    float drift = vNoise(vWorldPos.xz * 0.30 + vec2(0.0, 3.1));
    vec3 snowTone = mix(vec3(0.86, 0.91, 1.00), vec3(1.04, 1.04, 1.02), drift);
    base = mix(base, clamp(base * snowTone, 0.0, 1.0), topMask);
    float glint = smoothstep(0.89, 0.98, vNoise(vWorldPos.xz * 5.0 + V.xz * 3.0)) * topMask;
    base = clamp(base + vec3(0.28, 0.32, 0.38) * glint, 0.0, 1.0);
    float iceFacet = sin((vWorldPos.y * 3.2 + vWorldPos.x * 0.9) + nMacro * 2.0);
    base = clamp(base * (1.0 + sideMask * (iceFacet * 0.08 - 0.02)), 0.0, 1.0);
  } else {
    // BIOME 3: FONTAINE OCEAN — Sunlit turquoise caustic shimmer across sand, coral cliffs & reef waters
    float c1 = 0.5 + 0.5 * sin(vWorldPos.x * 1.7 + uTime * 1.55 + sin(vWorldPos.z * 1.4 - uTime * 1.15));
    float c2 = 0.5 + 0.5 * cos(vWorldPos.z * 2.0 - uTime * 1.35 + cos(vWorldPos.x * 1.3 + uTime * 0.95));
    float caustic = pow(c1 * c2, 2.2);
    base = clamp(base + vec3(0.10, 0.24, 0.26) * caustic * (0.45 + topMask * 0.55), 0.0, 1.0);
    float strata = sin(vWorldPos.y * 3.0 + nMacro * 2.5);
    base = clamp(base * (1.0 + sideMask * (strata * 0.07 - 0.02)), 0.0, 1.0);
  }

  // Crisp contact-shadow undercut AO + delicate sunlit bevel along platform top rims
  float edgeDist = max(abs(vLocalPos.x), abs(vLocalPos.z));
  float edgeLip = topMask * smoothstep(0.43, 0.50, edgeDist);
  float underAo = mix(0.80, 1.0, smoothstep(-0.85, -0.08, N.y));
  float seamDark = sideMask * (1.0 - smoothstep(0.0, 0.14, abs(vLocalPos.y + 0.18))) * 0.10;

  // Linear-space Genshin 2-band cel-painterly diffuse + chromatic sky shadows + ACES rolloff
  vec3 albedo = srgbToLinear(base);
  float ndl = dot(N, L);
  float cel = mix(smoothstep(-0.18, 0.72, ndl), smoothstep(-0.04, 0.18, ndl), 0.38);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(uHemiGnd * 0.88 + vec3(0.05, 0.05, 0.09), uHemiSky * 0.82, hemi);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.4) * (0.065 + topMask * 0.030);

  vec3 linCol = albedo * (amb + uSunCol * (cel * 0.62)) * (underAo - seamDark)
              + uSunCol * (rim + edgeLip * 0.055);
  vec3 col = linearToSrgb(acesFilmic(linCol * 1.06));

  // Smooth emissive blend for glowing lanterns, crystals, puzzle runes & Red String (0 < uUnlit < 0.99)
  if (uUnlit > 0.001) {
    col = mix(col, clamp(base * 1.06, 0.0, 1.0), clamp(uUnlit, 0.0, 1.0));
  }

  // Unified Atmospheric Perspective with warm sun-aligned Mie forward scatter
  float dist = length(uCamPos - vWorldPos);
  float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
  float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
  float sunAlign = pow(max(dot(-V, L), 0.0), 4.0);
  vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.60) + uSunCol * sunAlign * 0.14;
  col = mix(col, fogCol, fog * (1.0 - clamp(uUnlit, 0.0, 1.0) * 0.55));
  gl_FragColor = vec4(col, uAlpha);
}
```

---

### 2.4 Genshin Props, Sakura Foliage & Critters (`propProg`, `game.js:358–454`, `drawChibiProp:8062–8089`, `renderViewport:8775–8838`)

#### Root Fix for Black-Blotched Cherry Blossom Trees
1. **Colored Warm Plum/Umber Hairline Outline + Distance Fade to `0` at `28m`:**
   - Default `outlineThick` in `drawChibiProp` (`game.js:8062`) reduced from `0.0085` → **`0.0028`**.
   - Default outline `uSolidColor` (`game.js:8073`) changed from jet-black `[0.07, 0.06, 0.055]` → warm plum-umber **`[0.24, 0.16, 0.18]`**.
   - Inside `propProg` VS, scale outline thickness by `(1.0 - smoothstep(14.0, 28.0, dist))` AND attenuate `55%` on upper foliage canopies (`aPos.y > 0.42` when `uIsFoliage > 0.5`).
   - Inside `propProg` FS (`uShading == 2` & `vIsOutline > 0.5`), blend `uSolidColor` with darkened vertex color (`vCol * 0.48`) by `62%` on foliage (`35%` on critters/ruins) so pink cherry blossoms get delicate **deep rose-plum hairlines** and green pines get **deep forest-teal hairlines** — completely eliminating black interior soot scars!
2. **Add `uIsFoliage` uniform (`pLoc.uIsFoliage = gl.getUniformLocation(propProg, "uIsFoliage")`, `game.js:453`)** and add optional parameter `isFoliage = 0.0` to `drawChibiProp`:
   - `props` loop (`game.js:8797–8800`):
     ```js
     const dProp = Math.hypot(pr.x - camX, pr.z - camZ);
     const isFoliage = (pr.meshKey === "forest_tree" || pr.meshKey === "arctic_pine" || pr.meshKey === "ocean_coral") ? 1.0 : 0.0;
     const oThick = dProp >= 28.0 ? 0.0 : (isFoliage > 0.5 ? 0.0024 : 0.0036);
     drawChibiProp(m, mat4TRS(pr.x, pr.y - 0.03, pr.z, pr.yaw || 0, 0, sway, sc, sc, sc, _mTRS), _v3One, oThick, null, isFoliage);
     ```
   - `critters` loop (`game.js:8814`): change `dCr > 38.0 ? 0.0 : 0.0085` → **`dCr >= 30.0 ? 0.0 : 0.0044`** (pass `isFoliage = 0.0`).
   - `bumpers` loop (`game.js:8835`): change `dBp > 38.0 ? 0.0 : 0.0090` → **`dBp >= 30.0 ? 0.0 : 0.0050`** (pass `isFoliage = 0.0`).
3. **Drop-In GLSL ES 1.00 Code for `propProg` (`game.js:358–434`):**

```glsl
// === propProg VERTEX SHADER (replaces game.js:359-376) ===
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec3 aCol;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform float uOutline;
uniform vec3 uCamPos;
uniform float uIsFoliage;
varying vec3 vNrm;
varying vec3 vCol;
varying vec3 vWorldPos;
varying float vLocalY;
varying float vIsOutline;
void main() {
  vec4 wp0 = uModel * vec4(aPos, 1.0);
  float dist = length(uCamPos - wp0.xyz);
  // Smoothly fade prop outlines to 0 by 28m & keep foliage canopy tops airy (zero black blotches!)
  float distFade = 1.0 - smoothstep(14.0, 28.0, dist);
  float canopyAtten = 1.0 - uIsFoliage * smoothstep(0.40, 0.74, aPos.y) * 0.55;
  float effOutline = uOutline * distFade * canopyAtten;
  vec4 wp = uModel * vec4(aPos + aNrm * effOutline, 1.0);
  vWorldPos = wp.xyz;
  vNrm = normalize(mat3(uModel) * aNrm);
  vCol = aCol;
  vLocalY = aPos.y;
  vIsOutline = uOutline > 0.0 ? 1.0 : 0.0;
  gl_Position = uProj * uView * wp;
}
```

```glsl
// === propProg FRAGMENT SHADER (replaces game.js:377-433) ===
precision highp float;
varying vec3 vNrm;
varying vec3 vCol;
varying vec3 vWorldPos;
varying float vLocalY;
varying float vIsOutline;
uniform vec3 uCamPos;
uniform vec3 uTint;
uniform vec3 uFogCol;
uniform vec3 uFogHorizonCol;
uniform vec4 uFogParams;
uniform vec3 uHemiSky;
uniform vec3 uHemiGnd;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSolidColor;
uniform int uShading;     // 0=Genshin Cel + Canopy SSS, 2=colored ink outline/flash, 4=unlit chibi albedo
uniform float uIsFoliage; // 1.0 for trees/pines/corals, 0.0 for ruins/critters/bumpers

vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
vec3 acesFilmic(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L1 = normalize(uSunDir);
  float dist = length(uCamPos - vWorldPos);
  float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
  float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
  float sunAlign = pow(max(dot(-V, L1), 0.0), 4.0);
  vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.60) + uSunCol * sunAlign * 0.14;

  if (uShading == 2) {
    // Colored Genshin ink outlines (warm plum-rose on sakura, umber on bark) vs pure flashCol when vIsOutline == 0
    vec3 inkCol = vIsOutline > 0.5
      ? mix(uSolidColor, vCol * 0.48, uIsFoliage > 0.5 ? 0.62 : 0.35)
      : uSolidColor;
    gl_FragColor = vec4(mix(inkCol, fogCol, fog), 1.0);
    return;
  }

  vec3 base = vCol * uTint;
  vec3 N = normalize(vNrm);
  if (uShading == 4) {
    float bounce = (0.5 + 0.5 * N.y) * 0.08;
    vec3 styled = mix(base, base * (0.94 + uHemiSky * 0.22), bounce);
    gl_FragColor = vec4(mix(styled, fogCol, fog), 1.0);
    return;
  }

  vec3 albedo = srgbToLinear(base);
  float ndl = dot(N, L1);
  float hemi = 0.5 + 0.5 * N.y;

  // 1. Soft 2-Tone Genshin Cel Ramp with Chromatic Lavender-Sky Shadow Tint
  float cel = smoothstep(-0.14, 0.24, ndl);
  vec3 shadowCol = mix(uHemiGnd * 0.76 + vec3(0.08, 0.06, 0.12), uHemiSky * 0.88, hemi);
  vec3 litKey = mix(vec3(1.0, 0.99, 0.96), uSunCol, 0.42) * 1.10;
  vec3 diffLight = mix(shadowCol, litKey + uHemiSky * 0.18, cel);

  // 2. Warm Sunlit Canopy Subsurface Translucency Glow (backlit luminous pink blossoms & emerald leaves!)
  float canopyMask = uIsFoliage * smoothstep(0.35, 0.65, vLocalY);
  float backTrans = pow(clamp(dot(V, -L1), 0.0, 1.0), 2.6) * 0.62 + smoothstep(-0.25, 0.65, ndl) * 0.38;
  float canopyRim = pow(1.0 - max(dot(N, V), 0.0), 2.3);
  vec3 sssTint = mix(albedo * vec3(1.42, 1.14, 1.20), uSunCol * albedo * 1.55, 0.45);
  vec3 canopyGlow = sssTint * (backTrans * 0.36 + canopyRim * 0.22) * canopyMask;

  // 3. Soft Sunlit Specular & Biome Rim
  vec3 H1 = normalize(L1 + V);
  float spec = pow(max(dot(N, H1), 0.0), 24.0) * 0.045 * (1.0 - canopyMask * 0.8) * cel;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2) * (0.085 + canopyMask * 0.04);

  vec3 linCol = albedo * diffLight + canopyGlow + uSunCol * (spec + fres);
  vec3 col = linearToSrgb(acesFilmic(linCol * 1.05));
  gl_FragColor = vec4(mix(col, fogCol, fog), 1.0);
}
```

---

### 2.5 Genshin Particles & Crisp Grounded Drop Shadows

#### A. Critical Bug Fix + Refined Prefabs (`game.js:1050–1077`, `4101–4127`)
1. **Fix `pt.phase = undefined` (`NaN` Ambient Particle Wipeout) at `game.js:4101–4115`:**
   ```js
   function pushParticle(x, y, z, vx, vy, vz, life, scale, col, grav = 9.8, sway = 0, kind = "spark") {
     const phase = Math.random() * 6.283185;
     const spin = (Math.random() - 0.5) * (kind === "petal" ? 3.2 : 5.6);
     if (particles.length >= MAX_PARTICLES) {
       const p = particles[0];
       p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
       p.life = life; p.maxLife = life; p.scale = scale; p.col = col;
       p.grav = grav; p.sway = sway; p.phase = phase; p.spin = spin; p.kind = kind;
       return;
     }
     particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, scale, col, grav, sway, phase, spin, kind });
   }
   ```
   *(Previously `pt.phase` was missing, making `Math.sin(simTime * 2.8 + undefined) = NaN` at `game.js:7797` and destroying every swaying ambient petal/mote immediately!)*
2. **Refine `spawnParticles` (`game.js:4117–4127`):**
   - Shrink scale from `0.45 + Math.random() * 0.65` → **`0.24 + Math.random() * 0.30`**, reduce gravity from `9.8` → **`5.4`** so bursts float like delicate elemental wisps instead of chunky balls.
3. **Replace chunky `PREFABS.particle` (`game.js:1073–1077`) & add `PREFABS.petal_mote` (strict 4-space indent for `static_integrity.mjs`!):**
   ```js
       particle: (() => {
         const m = createMeshBuilder();
         // Delicate 4-point Genshin elemental diamond-star mote (replaces chunky 0.44m hexagon!)
         m.addTaperedBox(0,  0.075, 0, 0.13, 0.15, 0.13, 0.05, [1.0, 1.0, 1.0], [1.0, 0.99, 0.96], [0.95, 0.96, 1.0]);
         m.addTaperedBox(0, -0.075, 0, 0.01, 0.15, 0.01, 13.0, [1.0, 0.99, 0.96], [0.95, 0.96, 1.0], [0.90, 0.92, 1.0]);
         return m.build();
       })(),
       petal_mote: (() => {
         const m = createMeshBuilder();
         // Gently curved sakura petal / dandelion seed / snow flake silhouette
         m.pushTri([0, 0.02, 0.11], [-0.075, 0.0, 0.0], [0.075, 0.0, 0.0], [1.0, 1.0, 1.0]);
         m.pushTri([0, -0.01, -0.10], [0.075, 0.0, 0.0], [-0.075, 0.0, 0.0], [0.96, 0.94, 0.98]);
         m.pushTri([0, 0.02, 0.11], [0.075, 0.0, 0.0], [-0.075, 0.0, 0.0], [1.0, 1.0, 1.0]);
         m.pushTri([0, -0.01, -0.10], [-0.075, 0.0, 0.0], [0.075, 0.0, 0.0], [0.96, 0.94, 0.98]);
         return m.build();
       })(),
   ```
4. **Upgrade Character Trail & Ambient Biome Emitter Palette (`game.js:5844–5910`, `7743–7766`):**
   - `game.js:5845` (Hana dash trail): replace neon `LINK_COLORS.pink` with luminous sakura-champagne / gold wisps (`pushParticle(..., life=0.42, scale=0.26, col = chars.boy.anchored ? [1.0, 0.92, 0.62] : [1.0, 0.80, 0.89], grav=1.2, sway=0.35, kind="wisp")`).
   - `game.js:5852` (Wind fan trail): Anemo celeste wisps `[0.66, 0.98, 0.92]`, `kind = "wisp"`.
   - `game.js:5864` (Speed buff / Surge): delicate sakura petals / gold sparkles `[1.0, 0.85, 0.92]` / `[1.0, 0.93, 0.66]`, `scale = 0.22`, `kind = "petal"`.
   - `game.js:5908` (Double jump): luminous celeste-gold Anemo burst `[0.84, 0.98, 0.94]` (6 sparks) + `[1.0, 0.93, 0.66]` (4 sparks).
   - `game.js:7744–7766` (Ambient biome motes): pass `kind = "petal"`, raise `scale` to `0.38–0.56` (on slender `PREFABS.petal_mote`), and when `coop2P && !isSameWorld()`, alternate `fch` between `chars.girl` and `chars.boy` so **both 2P split-screen viewports** drift with living biome petals/sand/snow/bubbles!

#### B. Reordered Blended Pass: Crisp 2-Layer Grounded Drop Shadows + Soft Luminous Particles (`game.js:8735–8774`)
**Delete** the opaque particle loop at `8735–8739` and replace `8741–8774` with:
1. **Crisp 2-Layer Grounded Contact Drop Shadows (`SRC_ALPHA, ONE_MINUS_SRC_ALPHA`, `depthMask(false)`):**
   - Update `PREFABS.shadow` (`game.js:1054`) vertex color to `[0.07, 0.08, 0.16]` (cool Teyvat indigo-slate shadow instead of flat charcoal).
   - For each visible character (`8745–8757`), draw **outer soft penumbra** (`rad * 1.06`, `y = ch.shadowY + 0.022`, `alpha = Math.max(0.10, 0.26 - h * 0.015)`) followed by **crisp dark-tinted inner contact umbra** (`rad * 0.58`, `y = ch.shadowY + 0.026`, `alpha = Math.max(0.22, 0.56 - h * 0.030)`). Keep `ch.overTrap` red-warning tint & pulse ring intact!
   - For critters (`8766`) & bumpers (`8770`), draw outer penumbra (`0.22`) + inner contact umbra (`0.44` at `0.58 * rad`, `y + 0.024`).
2. **Soft-Faded Luminous Particles (drawn AFTER shadows & active ring, BEFORE `depthMask(true)`):**
   - **Pass A — Ambient Biome Petals / Flakes (`pt.kind === "petal"`):** `SRC_ALPHA, ONE_MINUS_SRC_ALPHA`, `PREFABS.petal_mote`, tumbling `(yaw = pt.phase + simTime * pt.spin, pitch = pt.phase * 0.7 + simTime * pt.spin * 0.6)`, quadratic fade `alpha = Math.min(1, (1 - lifeT) * 5.0) * lifeT * 0.82`.
   - **Pass B — Luminous Elemental Sparks & Dash Wisps (`pt.kind !== "petal"`):** switch to **additive glow** `gl.blendFunc(gl.SRC_ALPHA, gl.ONE)`, `PREFABS.particle`, tumbling spin + subtle vertical stretch `(sc * 0.85, sc * 1.25, sc * 0.85)` for `kind === "wisp"`, smooth fade `alpha = Math.min(1, (1 - lifeT) * 6.0) * (lifeT * lifeT) * 0.76`.
   - Restore `gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.disable(gl.BLEND);`.

---

## 3. Zero-Regression Guardrails (`tests/static_integrity.mjs --strict` & Runtime Compatibility)

Every item below was verified against [`tests/static_integrity.mjs`](file:///home/antigravity/sbang002/chibi-skybound/tests/static_integrity.mjs) (`lines 1–588`) and `game.js`:

| Guardrail Category | Exact Constraint in `static_integrity.mjs` / Engine | Builder Compliance Rule |
|---|---|---|
| **1. `DOM_IDS` & `DOM_ORPHANS`** (`65–131`) | `94` unique `getElementById` calls in `game.js` MUST match `94` `id="..."` attributes in `index.html` 1:1 (`0` orphans, `0` duplicates). | Do **not** add, rename, or remove any HTML `id` without matching `getElementById`. Keep `#btn-shading` (`index.html:365`) and `#btn-outline` (`index.html:366`) untouched. |
| **2. `CSS_UTILITIES`** (`134–166`) | Every class in `index.html <body>` and `game.js` `className = "..."` must have a matching `.class` rule in `index.html <style>`. | Reuse existing classes (`glass-pill`, `hud-btn`, `active-sky`, `active-pink`, `active-emerald`). If styling UI for Genshin, edit existing CSS rules rather than inventing unstyled classes. |
| **3. `PREFABS`** (`277–306`) | Regex `^    ([a-z0-9_]+):\s*\(\(\)\s*=>` between `const PREFABS = {` and `// 5. PROCEDURAL WEB AUDIO`. | New `petal_mote` MUST use **exact 4-space indentation** inside `const PREFABS = { ... }`. Never delete `particle`, `shadow`, `ridge_*`, `cliff_*`, or `*_island`. |
| **4. `ASSETS` & `SFX`** (`172–271`, `309–328`) | All 20 binary/manifest files & `BIOME_THEMES.*.envModel/critter/obstacle/trapSfx` cross-checked. | Do **not** alter `envModel`, `critter`, `obstacle`, `trapSfx`, or binary unpackers (`loadChibiStatic` / `loadWorldAsset`). |
| **5. `KEYBINDINGS`** (`334–477`) | Zero active-gameplay dual bindings across `37` bound key codes. | Keep `KeyL` (`game.js:5458`, `toggleShading`) and `KeyO` (`game.js:5460`, `toggleOutline`) strictly in place. |
| **6. `GDD_DRIFT`** (`482–563`) | Validates `MAX_HEARTS = 5`, `4` chapters (`timeLimit`), `gameMode = "cozy"`, controls (`KeyL` → `` `L` `` in `GDD.md`), and `crystalsActivated * 350`. | Do **not** touch `MAX_HEARTS`, `CHAPTER_CONFIGS`, `gameMode`, or crystal score. Optionally update `GDD.md:40` label to `` `L` Shading (`Cel Lit`/`Unlit`) `` (matches regex ``/`L`|`O`|`M`/``). |
| **7. `__chibiHotSwap` & `btn-shading`** (`5581–5586`, `9890–9944`, `10011–10025`) | `applyHotPatch({ shadingMode, showOutline, biomeAtmo })` live-patches state without reload. | Keep `shadingMode` domain strictly `"lit" \| "unlit"`; unify both `toggleShading` (`5584–5585`) and `applyHotPatch` (`9896–9897`) to `"Cel Lit"` / `"Unlit"` + `active-sky` when `"lit"`. Preserve `BIOME_ATMO_EXT` property names (`fogHorizonCol`, `horizonGlow`, `fogParams`, `hemiSky`, `hemiGnd`, `sunDir`) so `patch.biomeAtmo` continues hot-patching live! |
| **8. WebGL1/WebGL2 & 60 FPS Budget** (`game.js:3–4`, `8856–8859`) | Pure GLSL ES 1.00; zero per-frame TypedArray allocs; clean vertex attrib teardown after `chibiProg`. | No GLSL ES 3.00 syntax; zero `new Float32Array` inside `renderViewport`; preserve `disableVertexAttribArray` (`8856–8859`). Projected GPU delta: `+0.5–0.7 ms` (comfortably `< 16.67 ms` even in 2P Split-Screen). |

---

## 4. UI Palette Alignment Reference (`index.html` — Optional Harmonization under `DIR-L002`)

To align HUD chrome with the sunlit Teyvat 3D palette without adding any DOM IDs or CSS utility warnings:
- **Teyvat Obsidian-Ivory Glass (`.glass-pill`, `index.html:77–82`):** shift cold slate `rgba(13, 20, 34, 0.88)` → warm Teyvat charcoal-indigo `rgba(26, 28, 38, 0.84)` with subtle **champagne-gold filigree hairline** `border: 1px solid rgba(232, 204, 146, 0.34)` and warm cream text `#f7f1e3`.
- **Elemental Active Pill Accents (`.hud-btn.active*`, `index.html:89–92`):**
  - Gold Primary (`.active`): warm Primogem/Geo gold `linear-gradient(135deg, #f6d58a, #d8a74e)` (`#1f1a12` text).
  - Anemo/Hydro Accent (`.active-sky`, `.active-emerald`): crisp celeste-teal `#64d2c6` / `#7dd3fc` with soft glow.
  - Sakura/Pyro Accent (`.active-pink`): soft blossom-rose `#f47296` with champagne highlight border.
- **Title Card (`#title-overlay > div`):** subtle golden corner border (`rgba(232, 204, 146, 0.32)`) over the newly opened sunlit Mondstadt vista backdrop — letting sweeping cerulean sky and sunlit sakura foothills frame the title card cleanly!

---

## 5. Pod 1 Builder Implementation Order & Verification Checklist

1. **Shaders & Uniforms (`game.js:120–490`):** Apply `skyProg` (+ `uAurora`), `chibiProg` (+ 7 lighting/fog uniforms & Genshin cel/face/angel-ring/rim math), `worldProg` (+ `uTime`, `uBiomeId`, `vLocalPos`), `propProg` (+ `uIsFoliage`, distance-faded colored hairline, canopy SSS glow), and updated `BIOME_ATMO_EXT` + `BIOME_THEMES.*.sky` (`1916, 1931, 1946, 1961`).
2. **Open-Sky Vistas & Terrain Palettes (`game.js:843–886`, `1253–1281`, `2430–2466`, `3050–3054`, `3167`, `6011–6014`, `8239–8240`):** Lower & widen `isCanyon` + corner bluffs, add `isVista` silhouettes, update `grass_island`/`sand_island`/`ridge_*` vertex colors, and add `isVista`/`colTopY` collision & spring-arm guards.
3. **Particles, Drop Shadows & Render Binding (`game.js:1050–1077`, `4101–4127`, `5844–5910`, `7744–7766`, `8040–8089`, `8212`, `8299`, `8735–8872`):** Fix `pt.phase` `NaN` bug, refine `PREFABS.particle` + add `PREFABS.petal_mote`, reorder translucent shadow + petal/additive-spark passes, bind new uniforms in `renderViewport`, and set `shadingMode = "lit"` default (`3417`, `5581–5586`, `9892–9899`, `index.html:365`).
4. **Verify Gates:**
   - Run `node tests/static_integrity.mjs --strict` → MUST exit `0` (`9 PASS | 0 WARN | 0 FAIL`).
   - Capture fresh Playwright Wave 3 screenshots (`desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`) and confirm: (a) ≥50% open cerulean sky & puffy cumulus clouds, (b) luminous cel-shaded Hana & Ren with hair angel-ring & clean face lighting, (c) zero black blotches on sakura crowns, (d) drifting biome petals + delicate glowing wisps + crisp grounded drop shadows, and (e) `L` key cleanly toggles `Cel Lit` ⇄ `Unlit`.
