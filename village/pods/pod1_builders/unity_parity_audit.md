# Unity 6 (`ChibiSkyboundUnity`) vs WebGL2 (`game.js`) Feature Parity Audit

**Authors:** Pod 1 — Forge & Frame (Sora [Audio/VFX/Unity Parity], Kael [Lead Engine], Mina [UI/UX & Feel])  
**Sprint:** 01 · Wave 1 (Read-Only Audit)  
**Unity Target:** Unity `6000.6.12f1` (Built-in Render Pipeline, [`Main.unity`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scenes/Main.unity))  
**Files Audited:** All 9 C# scripts in `ChibiSkyboundUnity/Assets/Scripts/`, both shaders in `ChibiSkyboundUnity/Assets/Shaders/`, `Assets/StreamingAssets/ChibiAssets/`, and `ProjectSettings/GraphicsSettings.asset`.

---

## 1. Executive Parity Matrix

| Subsystem | WebGL2 (`game.js`) | Unity (`ChibiSkyboundUnity`) | Parity Status |
|-----------|--------------------|------------------------------|---------------|
| **44-Bone Skeletal Rig & 6 Anim Clips** (`Idle`/`Walk`/`Run`/`Jump`/`Fall`/`Action` + crossfade) | Full GPU 44-bone skinning (`game.js:142-170`, `523-606`) + animated fingertip bones `31`/`24` (`8005-8014`) | **Missing** — `ChibiAssetLoader.LoadHero` (`88-167`) skips joint/weight/outline-weight bytes and ignores `meta.json:skin`; `*_anims.json.gz` absent from `StreamingAssets`; `ChibiCharacterController` (`246-253`) only does vertical sin-bob + spin | **Major Gap** |
| **Sculpted 3D Assets (2 Heroes + 12 World)** | 2 heroes + 12 world props/critters/obstacles unpacked via `fetchGunzip` (`384-520`) | 2 heroes (`girl/boy.bin.gz` + `.png`) + 12 world `.bin.gz` exist in `StreamingAssets/ChibiAssets/` and match manifests, **but** synchronous `File.OpenRead` fails on WebGL/Android (`ChibiAssetLoader.cs:98-185`) & raw RH winding isn't flipped | **Partial / Broken on WebGL** |
| **Shaders & Visual Style** | `skyProg` (gradient+sun, no clouds), `chibiProg` (`aOw` masked outline + Unlit/3-pt ACES Lit toggle `L`), `worldProg` (trig dapple/strata), `propProg` | `ChibiToonOutline.shader` (2-pass cel-toon + fBm painterly tri-planar + animated `_WaterMode` ripples) + `SkyboundSkybox.shader` (procedural fBm clouds!). **Missing:** `aOw` face mask, Unlit/Outline toggles (`L`/`O`), alpha blending for shadows, and **NOT in `AlwaysIncludedShaders`** | **Mixed (Unity ahead on sky/water; behind on hero mask/build)** |
| **Chapters & Sector Length** | 4 Dual-Biome Chapters × **12 sectors** (~1,071m), 4 Sanctuary Milestones, 7 Bonus Shrines (`game.js:1764-3095`) | 4 Dual-Biome Chapters × **6 sectors** (5 identical split arenas + simplified reunion terrace); `sectorOrder` array in `GameConfig.cs:120-147` is **never read** (`WindingLevelBuilder.cs:55-97`); no Milestones or Bonus Shrines | **Major Gap** |
| **30-Mechanic / 360-Puzzle Codex** | **30 distinct mechanics** per chapter + `Shuffle 360` seed (`1779-2078`, `5445-6353`) | **2 mechanics only** (`CrystalLever` for Girl, `MagneticOrb` for Boy — `WindingLevelBuilder.cs:193-209`). Missing 28 mechanics, crates, pressure plates, timed switches, cracked barriers, drawbridges, wind fans, crumbling ledges, resonance crystals | **Major Gap (2/30)** |
| **Biome Signature Mechanics** | Arctic low friction (`9.5`), Desert Solar Wind Gusts + Anchor Shield, Ocean Tidal Updrafts (low grav `23.0`), 4 distinct critter blessings | Hardcoded ground accel `16f` (`ChibiCharacterController.cs:194`); **no** Arctic slip, **no** Desert wind, **no** Ocean updrafts; `ApplyBiomeBlessing` (`108-113`) omits Wind Shield, Ice Grip, Heart Heal, and +Time | **Major Gap** |
| **Asymmetric Roles & Red String** | Girl Dash/Super Slingshot, Boy Anchor Slam/Deflect/Shield, 32-seg/16-seg anti-clipping Red String w/ edge fade, stretch limit (`27.5m`/`38m`), Crystal Slice, Charged Bumper Stun, Clutch Rescue, Snap, Tug | Girl Dash/Super Slingshot + Boy speedBuff synergy + Boy Anchor (`F`) + Tether Uplift (`ChibiCharacterController.cs:115-171`). `RedStringRenderer.cs` (`10-90`) draws plain 28-seg `LineRenderer` + pulse orb; **no** anti-clipping, **no** edge fade, **no** stretch limit, **no** Tether Snap, **no** Crystal Slice, **no** Charged Stun | **Partial** |
| **Co-op Modes & Input** | Solo Swap, **2P Local Split-Screen**, **Online 2P WebRTC**, Touch Controls, `Q`/`E` camera, `L`/`O`/`M` | **Solo Swap only** (`Tab`, `GameManager.cs:151`). Mouse orbit + scroll (`SpringArmCamera.cs:62-67`). No 2P Local, no Online multiplayer, no Touch, no Gamepad | **Major Gap** |
| **PiP Partner Peek (`Hold V`)** | Live secondary WebGL viewport with partner's own sky/fog & hidden-self culling (`8049-8071`) | Secondary `Camera` (`_pipCam`, `SpringArmCamera.cs:43-51, 117-128`), **but** clears with global `RenderSettings.skybox` (wrong biome sky!) | **Partial (Bugged)** |
| **Procedural Audio & Music** | **54 SFX** (multi-waveform, arpeggiated, biome footsteps) + pentatonic biome music + reunion 5th (`1562-1675`) | **8 SFX** (sine-only, simultaneous chords, no footsteps) + pentatonic music + reunion 5th (`ProceduralAudio.cs:18-81`), **leaks `AudioClip` memory on every tone!** | **Partial (Leaks)** |
| **UI, Progression & Stakes** | Title screen, Cozy/Arcade modes, Score/Rank (`S/A/B/C`), `localStorage` bests, Win/Lose/Checkpoint modals, Star Quota | Legacy IMGUI `OnGUI()` (`GameManager.cs:269-322`), Cozy/Arcade toggle in `Esc` menu, **no** Title/Win/Lose screens, **no** Star Quota check, **no** Timeout fail, **no** Score/Rank/Save | **Major Gap** |

---

## 2. Critical Unity Bugs Discovered (Exact File & Line Citations)

### U-01 [P0 — Gameplay Soft-Lock]: Solid `TrapFloor` Blocks Fall-Respawn Trigger
- **Files:** [`WindingLevelBuilder.cs:87-88, 595-604`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/WindingLevelBuilder.cs#L595-L604) + [`ChibiCharacterController.cs:255-259`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/ChibiCharacterController.cs#L255-L259)
- **Root Cause:** `AddTrapFloor` creates a `PrimitiveType.Cube` at `yStart - 6.2f` (`y = -4.7f` in Sector 1) **without removing its `BoxCollider` or triggering `OnPlayerFall` on contact**. Meanwhile `ChibiCharacterController.Step` only calls `OnPlayerFall` when `transform.position.y < spawnPoint.y - 11.5f` (`y = -11.3f`), AND `spawnPoint` never updates as players climb to higher sectors! Falling off any island lands the player safely on top of the trap floor at `-4.7f` with no way back up — permanent soft-lock.
- **Concrete Fix:** Add a `TrapFloorHazard` component (or detect `hitTrap && IsGrounded` in `ChibiCharacterController.cs:233-234`) that immediately triggers `GameManager.Instance.OnPlayerFall(this)`, and update `spawnPoint` at each sector courtyard / milestone.

### U-02 [P0 — Build Failure]: Custom Shaders Stripped in Standalone & WebGL Builds
- **Files:** [`GraphicsSettings.asset:29-34`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/ProjectSettings/GraphicsSettings.asset#L29-L34), [`Main.unity:29`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scenes/Main.unity#L29), [`ChibiAssetLoader.cs:30, 70`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/ChibiAssetLoader.cs#L30)
- **Root Cause:** Neither `ChibiSkybound/ChibiToonOutline` nor `ChibiSkybound/SkyboundSkybox` is referenced in `Main.unity`, `Resources/`, or `m_AlwaysIncludedShaders`. Unity strips both shaders during player builds, causing `Shader.Find(...)` to return `null` at runtime (losing all toon/outline/water/skybox rendering).
- **Concrete Fix:** Add both shader GUIDs to `GraphicsSettings.asset` `m_AlwaysIncludedShaders` (or place reference materials in `Assets/Resources/ShaderPreload/` and load via `Resources.Load<Shader>`).

### U-03 [P0 — WebGL/Android Asset Failure & Coordinate Winding]: Synchronous `System.IO.File` in `StreamingAssets`
- **File:** [`ChibiAssetLoader.cs:93-105, 157-160, 174-185, 245-254`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/ChibiAssetLoader.cs#L93-L105)
- **Root Cause:** `ChibiSkyboundUnity/Assets/Settings/Build Profiles/WebGL.asset` targets WebGL, yet `ChibiAssetLoader` reads `StreamingAssets` using synchronous `File.Exists` / `File.OpenRead`, which ALWAYS fails on WebGL (HTTP) and Android (APK JAR), degrading every sculpted chibi character, animal, tree, and guardian to primitive Unity capsules/spheres. Additionally, decoded positions/triangles come from a right-handed glTF/WebGL binary without X-flip or triangle winding swap (`tris[t+1] <-> tris[t+2]`), risking mirrored/inside-out culling depending on export convention.
- **Concrete Fix:** Provide an async `IEnumerator` / `async Task` loader using `UnityWebRequest` when `Application.streamingAssetsPath.Contains("://")`, preload before `BuildChapter`, and validate/convert coordinate handedness cleanly against a known reference mesh.

### U-04 [P0 — Native Memory Leak]: `ProceduralAudio.PlayTone` Leaks Every `AudioClip` Permanently
- **File:** [`ProceduralAudio.cs:63-81`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/ProceduralAudio.cs#L63-L81)
- **Root Cause:** Every SFX and every `0.68–0.92s` background music note calls `AudioClip.Create("Tone", ...)` and passes it to `_sfxSource.PlayOneShot(clip)` without ever calling `Destroy(clip, duration + 0.1f)`. Native Unity `AudioClip` buffers are NOT garbage-collected by C#, leaking ~700–1,000 audio buffers every 10 minutes until OOM crash.
- **Concrete Fix:** Either cache/pool pre-baked pitch-shifted unit clips (`AudioSource.pitch`), synthesize directly in `OnAudioFilterRead(float[] data, int channels)` (zero allocations, supports triangle/saw/square + low-pass filter + stereo), or `Destroy(clip, duration + 0.1f)`.

### U-05 [P1 — Major Performance / GC Bugs]: Per-Frame `FindObjectsOfType`, Array Allocator Property & `OnGUI` Style Alloc
- **Files:**
  - [`GameManager.cs:16`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/GameManager.cs#L16): `Characters => new[] { Girl, Boy };` allocates a fresh array on every `Update()` of every `CollectibleStar`, `CrystalLever`, `MagneticOrb`, `BouncePad`, `HazardBumper`, and `WarpPortal` (50–100+ allocations/frame).
  - [`GameManager.cs:203, 250, 258`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/GameManager.cs#L250-L258): `UpdateContextPrompt` calls `FindObjectsOfType<InteractiveCritter>()` and `FindObjectsOfType<CoopGate>()` **every single frame**!
  - [`GameManager.cs:271`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/GameManager.cs#L271): Allocates `new GUIStyle(GUI.skin.box)` on every `OnGUI` Layout + Repaint event.
  - [`WindingLevelBuilder.cs:591, 680, 707, 721, 728, 743, 756, 769`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/WindingLevelBuilder.cs#L591): Uncached `new Material(...)` leaked on every chapter reload; [`SpringArmCamera.cs:101`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/SpringArmCamera.cs#L101) leaks `_skyMat` on every biome swap.
- **Concrete Fix:** Cache a persistent `private readonly ChibiCharacterController[] _chars = new ChibiCharacterController[2];`, register spawned critters/gates/bumpers in lists inside `WindingLevelBuilder`, cache `GUIStyle` (or migrate to uGUI Canvas), route all spawned materials through `GetCachedMat`, and `Destroy(_skyMat)` before creating a new skybox material.

### U-06 [P1 — Broken Gameplay Rules in Arcade Mode & Anchor Combat]
- **Files:** [`GameManager.cs:140, 183, 185-191`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/GameManager.cs#L140) & [`CoopMechanics.cs:274-280`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/CoopMechanics.cs#L274-L280)
- **Root Cause:**
  1. `OnPlayerHit` clamps `Hearts = Mathf.Max(1, Hearts - 1)` (`140`), so guardian hits can never reduce hearts to `0`.
  2. `_timeLeft` hitting `0f` (`183`) never triggers a Time's Up failure.
  3. Win condition (`185-191`) never checks Star Quota in Arcade Mode.
  4. `HazardBumper.Update` (`CoopMechanics.cs:276-278`) damages Boy even when `ch.isAnchored == true` (instead of deflecting & stunning the bumper for `3.8s` like `game.js:5085-5092`).
- **Concrete Fix:** Unify damage via `Hearts = Mathf.Max(0, Hearts - 1)` + checkpoint/lose handler, trigger lose on `_timeLeft <= 0f`, enforce `StarsCollected >= StarQuota` in Arcade Mode, and add `if (ch.isAnchored) { stunTimer = 3.8f; ... continue; }` in `HazardBumper`.

### U-07 [P1 — Visual / Shader Bugs]: Opaque Drop Shadows, Wrong PiP Skybox, Unmasked Hero Outlines & Static Particle Box
- **Files:**
  - [`ChibiToonOutline.shader:17, 58, 244`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Shaders/ChibiToonOutline.shader#L17): Shader is `RenderType=Opaque` with no `Blend`, so `DropShadow` (`ChibiCharacterController.cs:80, 241`) ignores alpha `0.45/0.85` and renders as a solid opaque cylinder! Also `if (_OutlineWidth <= 0.0001) discard;` wastes a full geometry pass on every terrain block, and hero meshes lack `aOw` outline-weight masking (causing dark outlines over chibi eyes/mouth).
  - [`SpringArmCamera.cs:45, 117-128`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/SpringArmCamera.cs#L117-L128): `_pipCam` uses `CameraClearFlags.Skybox`, which always renders the active player's global `RenderSettings.skybox` instead of `partnerTheme`'s skybox (`_pipCam.backgroundColor` at line `126` is ignored!).
  - [`WindingLevelBuilder.cs:128-129, 552-583`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/WindingLevelBuilder.cs#L552-L583): `SpawnBiomeAtmosphere` places a single fixed `48×14×95m` particle box at `z = -35f`, so Sectors 2–6 (`z = -85` to `-400m`) have ZERO atmospheric particles.
- **Concrete Fix:** Add a dedicated `Transparent` shader/material for `DropShadow` & `RedString`; store `aOw` in `mesh.uv2.x` and mask `OUTLINE` pass displacement; attach a `Skybox` component to `_pipCam` set to `partnerTheme`'s cached sky material; parent or follow-track the atmosphere `ParticleSystem` to the active camera target.

---

## 3. Bi-Directional Ideas Unity Already Does Better (Backport Candidates for WebGL2 Wave 2)

While WebGL2 (`game.js`) is far ahead in gameplay depth (12 sectors, 30 mechanics, 44-bone animation, 2P split-screen, Online WebRTC, 54 SFX), Unity has **3 visual upgrades worth porting back to WebGL2**:
1. **Animated Procedural Sky Clouds** ([`SkyboundSkybox.shader:104-117`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Shaders/SkyboundSkybox.shader#L104-L117)): Adds soft high-altitude fBm drifting clouds to `skyProg` (`game.js:115-135`).
2. **Distant Parallax Floating Islands + Low Cloud Sea** ([`WindingLevelBuilder.cs:476-550`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Scripts/WindingLevelBuilder.cs#L476-L550)): WebGL2 already builds `PREFABS.cloud` (`game.js:885-893`) without ever drawing it — instantiating a low cloud sea below `trapY` immediately elevates depth perception.
3. **Animated Water/Swamp/Quicksand Ripples** ([`ChibiToonOutline.shader:169-181`](file:///home/antigravity/sbang002/chibi-skybound/ChibiSkyboundUnity/Assets/Shaders/ChibiToonOutline.shader#L169-L181)): Adding a lightweight `uTime` surface shimmer in `worldProg` for `hazardZones` makes trap floors feel alive without extra geometry.

---

## 4. Prioritized Unity Parity Roadmap (Post-WebGL2 Wave 2)

1. **P0 Correctness & Stability:** Fix `TrapFloor` soft-lock (U-01), add shaders to `AlwaysIncludedShaders` (U-02), fix `ProceduralAudio` `AudioClip` leak via `OnAudioFilterRead` or clip pooling (U-04), fix `StreamingAssets` WebGL `UnityWebRequest` loader + handedness check (U-03).
2. **P1 Rigging & Core Mechanics:** Copy `girl_anims.json.gz` & `boy_anims.json.gz` into `StreamingAssets/ChibiAssets/`, decode `jQ`/`wQ`/`owQ` into `Mesh.boneWeights` + `Mesh.bindposes` + `SkinnedMeshRenderer` (44 bones + animated fingertip transform), wire `aOw` into `uv2`, fix PiP `Skybox` component, fix Arcade hearts/timeout/quota/Anchor deflect, eliminate per-frame `FindObjectsOfType` & `Characters` array allocs.
3. **P2 Full Content Parity:** Port `sectorOrder` dispatch + remaining 10 terrain topologies (12 sectors), port remaining 28 puzzle mechanics + biome weather/friction (Arctic ice, Desert wind, Ocean updrafts), add 2P Local Split-Screen (`Camera.rect`) + uGUI Title/Win/Lose/Score overlays.
