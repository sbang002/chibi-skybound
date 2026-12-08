# Chibi Skybound Co-op — Unity Project

A complete, zero-external-plugin **Unity 2022.3 LTS / Unity 6** port of **Chibi Skybound Co-op**, featuring:

- **14 Custom Sculpted Chibi 3D Assets** (`Assets/StreamingAssets/ChibiAssets/`) decoded natively into Unity `Mesh` + `Texture2D` via [`ChibiAssetLoader.cs`](Assets/Scripts/ChibiAssetLoader.cs) with our custom 2-pass **Cel-Toon + Inverted-Hull Ink Outline & Painterly Terrain** shader ([`ChibiToonOutline.shader`](Assets/Shaders/ChibiToonOutline.shader)).
- ***It Takes Two*-Style Winding S-Curve Stages** ([`WindingLevelBuilder.cs`](Assets/Scripts/WindingLevelBuilder.cs)): 4 unique dual-biome chapters (`Forest <-> Desert`, `Arctic <-> Ocean`, `Desert <-> Arctic`, `Forest <-> Ocean`) with blind corner bends, towering sightline-blocking cliffs, Left/Right branching side paths, impassable biome walls/trees, and floating **3D Teammate-Help Medallions** (`Pink = Girl`, `Blue = Boy`, `Gold = Sync`).
- **Cozy Co-op Mode (Default) & Arcade Mode** ([`GameManager.cs`](Assets/Scripts/GameManager.cs)), **Live Picture-in-Picture (PiP) "Partner Peek" Secondary Camera** (`Hold V` + auto-pop on partner unlocks), **Auto-Cycling Co-op Lifts**, **Red String of Fate** with diegetic telemetry pulses, **Wave/High-Five Emotes (`E`)**, **Playful Red String Tug (`G`)**, **Pettable Biome Animals (`T`)**, and **Procedural Biome Music** ([`ProceduralAudio.cs`](Assets/Scripts/ProceduralAudio.cs)).

## How to Open & Play in Unity

1. Open **Unity Hub** → click **Add** → select this folder (`ChibiSkyboundUnity`).
2. Open the project in **Unity 2022.3 LTS** (or **Unity 6** — Built-in Render Pipeline).
3. Open `Assets/Scenes/Main.unity` and press **Play** (everything self-bootstraps cleanly with zero missing references!).

## Controls
- **`WASD`** Move · **`Shift`** Sprint · **`Space`** Double-Jump
- **`Mouse Drag`** Orbit Camera · **`Scroll`** Zoom
- **`Tab`** Swap Girl / Boy · **`F`** Slingshot Dash (Girl) / Heavy Anchor (Boy)
- **`G`** Clutch Rescue / Playful Red String Tug · **`E`** Wave / Reunion High-Five
- **`T`** Pet Biome Animal · **`Hold V`** Live Partner Peek (PiP) · **`Esc`** Menu
