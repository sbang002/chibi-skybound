# Chibi Skybound Co-op — AAA Genshin Impact ("Teyvat") UI/UX Blueprint

**Authors:** Mina (Pod 1 UI/UX Lead) & Vex (Pod 2 QA Advisor)  
**Directives:** `[DIR-L001 @all]` ("top priority is making the game UI UX AAA ready") · `[DIR-L002 @all]` ("use Genshin Impact as a reference for how the graphics in the game should look: character models + environment + UI")  
**Targets:** [`index.html`](file:///home/antigravity/sbang002/chibi-skybound/index.html) (Mina) & HUD formatting hooks in [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js) (Kael / Sora)  
**Verification Gates:** `node tests/static_integrity.mjs --strict` (9 PASS / 0 WARN / 0 FAIL) + `tests/qa_sprint01.py` (7/7 Gates PASS, `0 px²` overlap on Desktop 1280×720, 2P Split, and Mobile 390×844)

---

## 0. Current Visual Audit (Wave 2 Screenshot Diagnosis)

Reviewing `screenshots_wave2/desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`, and `mobile_gameplay.png` exposes five high-impact gaps separating the current Tailwind-utility prototype HUD from AAA Genshin Impact polish:

| Screen | Wave 2 Visual Defect | AAA Genshin Target Fix |
|---|---|---|
| **Title (`desktop_title.png`)** | Heavy full-screen `backdrop-blur-md bg-slate-950/40` turns the live 3D world into muddy blurred blobs; generic dark slate card packed with 4 stacked emoji rule pills. | Crystal-clear sunlit window + delicate edge vignette (zero full-screen blur!) so live cel-shaded 3D islands & characters shine behind a compact floating Teyvat Expedition Card. Remove the 4 emoji pills. |
| **Desktop Gameplay (`desktop_gameplay.png` & `2p_split.png`)** | Massive 3-to-4-slab dark stack in center (`#coop-hint` 2-line dark slab + `#story-pill` dark slab + `#hud-blessing` + `#toast-banner`) blocks ~30% of the horizon; verbose dual-character text (`#007 🐾... \| ⚡... — Girl: ... · Boy: ...`). | Whisper-light 1-line translucent Quest Objective ribbon (active character's concise goal), borderless Genshin dialogue subtitle ribbon, tapered champagne-gold Domain Notification toast. |
| **Top HUD (`#hud-top`)** | Generic dark slate pills with flat white borders and emoji clutter (`🌲\|🏜`, `⚡`, `🔗`, `⚙ Menu`); on mobile 390×844 `#btn-hud-drawer` wraps onto a 2nd row inside the top-right bar (`44px` tall). | Translucent obsidian-celeste glass (`rgba(20, 25, 38, 0.74)`), champagne-gold hairlines (`#e3c687`), 4-point celestial star (`✦`) accents, Genshin PC `<kbd>` skill chips (`[F]`, `[G]`), circular gold-rimmed Paimon-style `⚙` trigger. Single-row top-right bar on mobile! |
| **Bottom Bar & Prompts** | Plain text inside a flat dark pill (`WASD Move Space 2x Jump...`); verbose critter prompt pill. | Floating translucent keycap bar with square gold-bordered `<kbd>` badges + Genshin `[T]` pickup/interact pill with golden diamond crest. |
| **Mobile Touch (`mobile_gameplay.png`)** | Flat matte neon solid circles (solid pink/cyan/green/amber) clash with painterly 3D art. | Translucent obsidian-glass circular medallions with glowing champagne-gold & character-elemental rings, preserving the exact `88×88px` `#joy-base` QA invariant. |

---

## 1. Genshin Impact "Teyvat" Visual Language & Design Tokens

**Zero External Dependencies Invariant:** No Google Fonts, no external icon libraries, no CDN SVGs/PNGs. Every color, gradient, hairline ornament, and 4-point star (`✦` / pure CSS) is 100% inline in `index.html` `<style>` so offline bundles remain self-contained, zero external HTTP requests fire, and load stays `< 2.8s`.

### 1.1 Color Palette & Surface Materials (`:root` Tokens)

```css
:root {
  /* Obsidian-Celeste Translucent Glass Surfaces */
  --t-glass:         rgba(20, 25, 38, 0.74);   /* Primary cards, modals, drawers */
  --t-glass-hud:     rgba(20, 25, 38, 0.68);   /* Corner HUD ribbons, keycap bar */
  --t-glass-deep:    rgba(14, 18, 29, 0.84);   /* Recessed plaques, drawer sections */
  --t-glass-veil:    rgba(16, 21, 34, 0.60);   /* Tapered center ribbons & subtitles */

  /* Warm Champagne-Gold Filigree & Borders */
  --t-gold:          #e3c687;                  /* Primary border & ornament metal */
  --t-gold-bright:   #f6d58e;                  /* Luminous highlights, stars, active crests */
  --t-gold-border:   rgba(227, 198, 135, 0.48);/* Standard 1px panel hairline */
  --t-gold-hairline: rgba(227, 198, 135, 0.24);/* Subtle internal dividers */
  --t-gold-tint:     rgba(227, 198, 135, 0.16);/* Selected card / hover wash */
  --t-gold-cta-top:  #f7e2ad;                  /* Primary CTA gradient start */
  --t-gold-cta-bot:  #ddb563;                  /* Primary CTA gradient end */
  --t-ink-dark:      #1c160e;                  /* Crisp warm-obsidian text on gold CTAs */

  /* Warm Ivory Typography */
  --t-ivory:         #f6f1e5;                  /* Primary text (replaces cold #ffffff) */
  --t-ivory-soft:    #ded6c5;                  /* Secondary copy & labels */
  --t-ivory-muted:   #b4ab99;                  /* Captions, cooldowns, hints */

  /* Character & Gameplay Elemental Accents */
  --t-hana:          #f9a8c4;                  /* Hana Sakura-Rose */
  --t-hana-tint:     rgba(249, 168, 196, 0.20);
  --t-hana-border:   rgba(249, 168, 196, 0.54);
  --t-ren-anemo:     #7de2d1;                  /* Ren Anemo-Teal */
  --t-ren-sky:       #8bd5ff;                  /* Ren Celestial-Sky */
  --t-ren-tint:      rgba(125, 226, 209, 0.18);
  --t-ren-border:    rgba(139, 213, 255, 0.52);
  --t-string:        #ff7a96;                  /* Red String Silk */
  --t-cozy:          #86e3b0;                  /* Cozy / Dendro Sage */
  --t-danger:        #fb7185;                  /* Arcade low heart / danger */

  /* Typography Stacks (100% System / Zero Network) */
  --t-font-display:  "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Times New Roman", serif;
  --t-font-ui:       "Segoe UI", "SF Pro Display", system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  --t-font-mono:     ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
}
```

### 1.2 Pure-CSS Celestial Ornaments & Material Primitives

| Component Class | Purpose | Pure-CSS Recipe |
|---|---|---|
| `.glass-pill` | Upgraded Teyvat obsidian-celeste glass base | `background: var(--t-glass); border: 1px solid var(--t-gold-border); color: var(--t-ivory); box-shadow: inset 0 1px 0 rgba(255, 248, 228, 0.14), inset 0 0 0 1px rgba(227, 198, 135, 0.10), 0 10px 28px rgba(8, 12, 22, 0.42); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);` |
| `.t-panel` | Elevated modal / Title Expedition Card double-frame | Extends `.glass-pill` with `border-color: rgba(227, 198, 135, 0.58); box-shadow: inset 0 0 0 1px rgba(246, 213, 142, 0.18), inset 0 1px 0 rgba(255, 250, 236, 0.22), 0 18px 46px rgba(6, 10, 20, 0.52);` |
| `.t-crest` | Eyebrow section title with flanking gold diamonds | Uses `::before` & `::after` with `content: "✦"; color: var(--t-gold-bright); font-size: 9px; margin: 0 7px; opacity: 0.9;` |
| `.t-divider` | Tapered Genshin horizontal gold filigree divider | `height: 1px; width: 100%; background: linear-gradient(90deg, transparent 0%, rgba(227,198,135,0.48) 22%, rgba(246,213,142,0.88) 50%, rgba(227,198,135,0.48) 78%, transparent 100%); position: relative;` with centered `::after` 4-point CSS diamond (`width: 6px; height: 6px; background: var(--t-gold-bright); transform: translate(-50%, -50%) rotate(45deg);`). |
| `.t-kbd` | Square Genshin PC keycap chip | `display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 17px; padding: 0 5px; border-radius: 4px; font-family: var(--t-font-ui); font-size: 10px; font-weight: 800; line-height: 1; background: rgba(246, 241, 229, 0.12); border: 1px solid rgba(227, 198, 135, 0.48); color: #f6e7c1; box-shadow: 0 1px 0 rgba(227, 198, 135, 0.28);` |
| `.t-kbd-gold` | Highlighted golden `[T]` interact keycap | `background: linear-gradient(180deg, #f7e2ad, #ddb563); color: #1c160e; border-color: #fff2cc; box-shadow: 0 0 8px rgba(246, 213, 142, 0.45);` |
| `.t-cta-gold` | Primary Teyvat champagne-gold CTA button | `background: linear-gradient(180deg, var(--t-gold-cta-top) 0%, var(--t-gold-cta-bot) 100%); color: var(--t-ink-dark); border: 1px solid rgba(255, 248, 224, 0.72); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 6px 20px rgba(227, 198, 135, 0.32);` Hover lifts brightness + `box-shadow: 0 8px 24px rgba(246, 213, 142, 0.46)`. |
| `.t-star` | Luminous 4-point celestial star glyph | `color: var(--t-gold-bright); text-shadow: 0 0 8px rgba(246, 213, 142, 0.55);` (renders `&#10022;` / `✦`). |

### 1.3 Typography Hierarchy

| Role | Font Family | Size (Desktop / Mobile) | Weight & Tracking | Color |
|---|---|---|---|---|
| **Game Title (`#title-overlay h1`)** | `--t-font-display` | `30px` / `24px` | `700`, `0.02em`, `line-height: 1.1` | `#f6f1e5` + soft gold glow `0 2px 14px rgba(246,213,142,0.22)` |
| **Modal Titles (`h2`)** | `--t-font-display` | `23px` / `20px` | `700`, `0.02em` | `#f6f1e5` |
| **Eyebrow Crests (`.t-crest`)** | `--t-font-ui` | `10.5px` / `10px` | `700`, `0.16em`, `uppercase` | `#f6d58e` |
| **HUD Telemetry Labels** | `--t-font-ui` | `11.5px` / `10px` | `600–700`, `0.01em` | `#f6f1e5` / accent |
| **Counters, Timers, Codes** | `--t-font-mono` | `12px` / `10px` | `700`, `tabular-nums` | `#f6f1e5` / `#f6d58e` |
| **Quest Hint / Story Subtitles** | `--t-font-ui` | `11.5px` / `10px` | `500–600`, `line-height: 1.32` | `#f6f1e5` + subtle readability shadow |

---

## 2. Screen-by-Screen AAA Redesign & Geometry Budgets

### 2.1 Title Screen (`#title-overlay`)

**Goal:** Showcase the live cel-shaded 3D Teyvat world and chibi protagonists clearly behind an uncrowded, museum-grade floating Teyvat Expedition Card.

1. **Clear Sunlit Backdrop (CRITICAL CHANGE):**
   - **Remove** `bg-slate-950/40 backdrop-blur-md` from `#title-overlay`!
   - Apply a gentle framing vignette directly on `#title-overlay` (NO extra sibling `<div>`, preserving `#title-overlay > div` selector for Playwright!):
     ```css
     #title-overlay {
       background: radial-gradient(ellipse at 50% 44%,
         rgba(18, 26, 44, 0.04) 24%,
         rgba(12, 16, 28, 0.42) 100%);
     }
     ```
   - Apply `backdrop-filter: blur(14px)` **only** on the floating card (`#title-overlay > div`).
2. **Floating Teyvat Expedition Card (`#title-overlay > div`):**
   - Width: `max-width: 448px; width: 100%;` · Padding: `20px 22px` (desktop), `16px 14px` (mobile `<= 640px`), `12px 14px` (`max-height: 580px`).
   - **Header Block:**
     - Eyebrow crest: `<div class="t-crest">Teyvat Co-op Expedition</div>` (or `Tethered 3D Co-op Platformer`)
     - Display Title (`h1`): `Chibi Skybound Co-op` (warm serif, ivory-gold sheen)
     - Compact 2-line premise (`p`): `Guide Hana & Ren across two unseen realms bound by a Red String — weave 12 Sectors until their worlds converge at the Sky-Loom Summit.`
     - Gold filigree divider (`<div class="t-divider"></div>`)
   - **REMOVE the 4 cramped emoji feature pills** (`index.html:240-246`)! That single removal saves ~96px vertically and eliminates visual clutter immediately.
   - **Mode Segmented Control + Cozy/Arcade Selector:**
     - Clean dark-glass segmented tray (`background: rgba(10, 14, 24, 0.56); border: 1px solid var(--t-gold-hairline); border-radius: 999px; padding: 3px;`) grouping `#title-mode-solo`, `#title-mode-2p`, `#title-mode-online` cleanly with active gold/anemo pill fills, paired with `#title-gamemode` (`✦ Cozy Co-op` / `✦ Arcade Mode`) right beside it.
   - **2×2 Biome Chapter Grid (`#title-biomes`):**
     - Each `.biome-card` uses translucent deep glass (`rgba(14, 18, 30, 0.62)`), `border: 1px solid rgba(227, 198, 135, 0.24)`, `border-radius: 12px`, `padding: 9px 11px`, subtle 3px left elemental accent bar via `data-title-level`:
       - `0` (Forest ⇄ Desert): Emerald-Amber gradient accent
       - `1` (Arctic ⇄ Ocean): Sky-Teal gradient accent
       - `2` (Desert ⇄ Arctic): Gold-Frost gradient accent
       - `3` (Forest ⇄ Ocean): Sakura-Sky gradient accent
     - Selected `.biome-card.active`: `background: linear-gradient(135deg, rgba(227, 198, 135, 0.20), rgba(20, 25, 38, 0.78)); border-color: var(--t-gold-bright); box-shadow: inset 0 0 0 1px rgba(246, 213, 142, 0.32), 0 4px 16px rgba(227, 198, 135, 0.16);`
     - Rank badge (`[data-rank-badge]`): Circular gold-rimmed mini medallion (`min-width: 24px; height: 22px; border: 1px solid rgba(227, 198, 135, 0.35);`).
   - **Codex Micro-Line (`#title-puzzle-seed`):** `11px`, `#cfc7b5` with `✦` prefix (`✦ 360-Puzzle Codex · 30 Mechanics per Level · Deal #1/30`).
   - **CTA Row:**
     - `#btn-start-game`: `.t-cta-gold` full-flex luminous champagne-gold button (`✦ Start Expedition →`), `padding: 11px 16px; border-radius: 14px; font-weight: 800; letter-spacing: 0.02em;`.
     - `#btn-shuffle-puzzles`: Obsidian-glass gold-bordered secondary button (`❖ Shuffle 360`).
3. **Geometry Budget Verification:**
   - Desktop `1280×720`: Card ~`448 × 468px` -> `126px` clear sunlit 3D world top/bottom, `416px` left/right! `title_clipped = false`.
   - Mobile `390×844`: Card ~`366 × 520px` -> `162px` vertical margin! `title_clipped = false`.

---

### 2.2 In-Game Top HUD (`#hud-top`)

**Structural Invariant:** `#hud-top` MUST keep **exactly 2 direct child `<div>`s** (`#hud-top > div:first-child` = Left Vitals Ribbon; `#hud-top > div:last-child` = Right Telemetry + Drawer Wrapper) so all Playwright overlap pairs evaluate accurately.

#### A. Top-Left — Teyvat Compass & Vitals Ribbon (`#hud-top > div:first-child`)
- Surface: `.glass-pill` (`background: var(--t-glass-hud); border-radius: 999px` on desktop, `12px` on mobile; `padding: 5px 13px; min-height: 32px; gap: 8px;`).
- Internal Hairlines: `.t-sep` (`width: 1px; height: 13px; background: rgba(227, 198, 135, 0.28);`).
- Slot Order (all existing IDs intact):
  1. `#hud-sector`: `✦ S1/12 · 0%` (gold star + ivory sector/progress; switches to warm glowing `✦ REUNITED · S12/12` on convergence).
  2. `#hud-hearts`: Cozy crest (`∞ Cozy` in `#86e3b0` with subtle emerald glow) OR 5 sculpted Arcade hearts (`♥` in `#fb7185` with `text-shadow: 0 0 6px rgba(251, 113, 133, 0.45)`, depleted `♡` at `opacity: 0.26`).
  3. Star Counter: `<span class="t-star">✦</span>` + `#hud-stars` (`0 / 253` tabular mono `#f6f1e5`) + `#hud-star-req` (`✓ Cozy` / `✓ Open` / `149 req`).
  4. Critter Counter: Subtle warm emblem (`❖` or `🐾` tinted soft rose-gold) + `#hud-friends` (`0` tabular mono `#f9a8c4`).
  5. `#hud-time`: Crisp tabular mono timer (`0:00.0`, sage-emerald in Cozy, ivory in Arcade, warm amber `<= 30s`, pulsing crimson `<= 10s`).

#### B. Top-Right — Red String Resonance, Genshin Skill Chips & Paimon Menu Trigger (`#hud-top > div:last-child`)
- Top Bar (`#hud-top > div:last-child > div:first-child`):
  - Surface: `.glass-pill` (`border-radius: 999px` desktop, `12px` mobile; `padding: 4px 6px 4px 12px; min-height: 32px; gap: 7px;`).
  - Contents:
    1. `#hud-tether`: Red String telemetry (`Red String 12.0m · Parallel` on desktop; concise `12.0m · Parallel` on mobile `<= 640px` or sleek `✦ 12.0m · Parallel`) styled in rose-silk `#ff9ab0` (turns luminous gold `#f6d58e` on `CHARGED`/`SURGE`, pulsing crimson on `TAUT!`).
    2. `.t-sep` gold hairline.
    3. `#hud-ability`: Genshin-style Skill Chip — renders `<kbd class="t-kbd">F</kbd> Dash` (or `1.4s` / `SUPER!` / `Anchor` / `ANCHORED`). Crisp, compact, zero emoji spam!
    4. `#hud-rescue`: Genshin-style Rescue Chip — renders `<kbd class="t-kbd">G</kbd> Rescue` (or `Snap` / `RESCUE!` / `1.5s`).
    5. `#btn-hud-drawer`: Circular gold-rimmed Paimon-style Menu Trigger!
       - Desktop: Sleek pill-crest (`⚙ Menu` with `border: 1px solid rgba(227, 198, 135, 0.55); background: rgba(227, 198, 135, 0.12); color: #f6e7c1; border-radius: 999px; padding: 3px 10px;`).
       - Mobile (`max-width: 640px`): Circular `24×24px` gold-rimmed icon medallion (`⚙` with `overflow: hidden` / concise label via responsive `span.t-hide-sm` inside `#btn-hud-drawer`!) so the entire top-right bar fits on **ONE clean 26px row** with ZERO button wrapping!

#### C. Collapsible Teyvat Menu Drawer (`#hud-drawer`)
- Surface: `.glass-pill.t-panel` (`border-radius: 16px; padding: 12px 14px; width: min(410px, 92vw);`).
- Clean 3-Section Architecture with gold micro-labels (`.t-drawer-hdr`, class-only — zero new IDs!) and `.t-divider` separators:
  1. **Expedition Chapters** — 2×2 grid of `[data-level="0..3"]` (`1. Forest ⇄ Desert`, `2. Arctic ⇄ Ocean`, `3. Desert ⇄ Arctic`, `4. Forest ⇄ Ocean`).
  2. **Party & Co-op** — `#btn-char-girl` (`✦ Hana`), `#btn-char-boy` (`✦ Ren`), `#btn-coop` (`Solo Swap` / `2P Co-op`), `#btn-online` (`Online 2P`).
  3. **Graphics & Audio** — `#btn-gamemode` (`✦ Cozy Co-op` / `✦ Arcade Mode`), `#btn-shading` (`Cel Lit` / `Unlit`), `#btn-outline` (`Ink`), `#btn-sound` (`SFX`), `#btn-reset` (`Restart`), `#btn-title` (`Title`).
- **Overlap Guarantee:** Keep `#hud-drawer { position: relative; z-index: 35; }` and `#game-wrap.drawer-open #coop-banner { display: none !important; }` -> `0 px²` overlap with `#coop-banner`.

---

### 2.3 Uncluttered Center Banner (`#coop-banner`) — Eliminating the 3-Slab Dark Stack

In Wave 2 (`desktop_gameplay.png`, `2p_split.png`, `mobile_gameplay.png`), `#coop-hint`, `#story-pill`, and `#toast-banner` all inherited the heavy opaque `.glass-pill` box, stacking 3–4 thick dark slabs across the center viewport.

**AAA Genshin Redesign for `#coop-banner`:**
- Container: `top` dynamically set by `syncHudLayout()` (`>= hudTop.bottom + 8px`), `width: min(640px, 92vw); gap: 4px;`.
- **1. `#coop-hint` — Slim Translucent Quest Objective Line:**
  - **DO NOT** use heavy `.glass-pill` box styling! Replace with dedicated `.t-quest-line`:
    ```css
    .t-quest-line {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 3px 16px; border-radius: 999px; max-width: 100%;
      background: linear-gradient(90deg, transparent 0%, rgba(16, 21, 34, 0.56) 10%, rgba(16, 21, 34, 0.56) 90%, transparent 100%);
      border-bottom: 1px solid rgba(227, 198, 135, 0.28);
      color: #f6f1e5; font-size: 11.5px; font-weight: 600; line-height: 1.3;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    }
    .t-quest-line::before {
      content: "✦"; color: var(--t-gold-bright); font-size: 10px; flex-shrink: 0;
      text-shadow: 0 0 8px rgba(246, 213, 142, 0.65);
    }
    ```
  - **Height Budget:** `22–24px` single slim line on desktop (down from `44px` heavy slab!), max `2` concise lines (`<= 34px`) on 390px mobile (down from `62px` 4-line wall!).
  - Paired with `game.js` concise objective formatting (Section 4.1 below) so Solo/Online displays ONLY the active character's crisp objective rather than a 150-character dual-character paragraph.
- **2. `#story-pill` — Genshin Dialogue Subtitle Ribbon:**
  - Remove heavy `.glass-pill` box! Use `.story-pill` with tapered translucent gradient backdrop and zero boxy border:
    ```css
    .story-pill {
      display: flex; align-items: center; gap: 9px;
      padding: 4px 18px; border-radius: 8px;
      max-width: min(580px, 100%);
      background: linear-gradient(90deg, transparent 0%, rgba(14, 18, 30, 0.72) 10%, rgba(14, 18, 30, 0.72) 90%, transparent 100%);
      border-top: 1px solid rgba(227, 198, 135, 0.16);
      border-bottom: 1px solid rgba(227, 198, 135, 0.26);
      font-size: 11.5px; line-height: 1.35; color: #f6f1e5;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
      transition: opacity 260ms ease, transform 260ms ease;
    }
    .story-speaker {
      font-family: var(--t-font-display); font-weight: 700; letter-spacing: 0.03em;
      white-space: nowrap; flex-shrink: 0; padding: 1px 8px; border-radius: 999px;
      border: 1px solid transparent;
    }
    .story-speaker-girl     { background: rgba(249, 168, 196, 0.16); color: #ffd0e2; border-color: rgba(249, 168, 196, 0.42); }
    .story-speaker-boy      { background: rgba(139, 213, 255, 0.16); color: #cdeeff; border-color: rgba(139, 213, 255, 0.42); }
    .story-speaker-narrator { background: rgba(227, 198, 135, 0.18); color: #f6d58e; border-color: rgba(227, 198, 135, 0.45); }
    ```
- **3. Status Micro-Chips (`#hud-combo`, `#hud-blessing`, `#hud-event`):**
  - Slim floating chips (`padding: 2px 10px; font-size: 10.5px; border-radius: 999px; background: rgba(20, 25, 38, 0.72); border: 1px solid rgba(227, 198, 135, 0.42);`).
- **4. `#toast-banner` & `#toast-text` — Genshin Domain Notification Banner:**
  - Replace pill box with tapered horizontal gold hairlines + translucent central fade:
    ```css
    .t-domain-toast {
      position: relative; padding: 4px 26px;
      background: linear-gradient(90deg, transparent 0%, rgba(16, 21, 34, 0.78) 18%, rgba(16, 21, 34, 0.78) 82%, transparent 100%);
      color: var(--t-gold-bright); font-size: 11.5px; font-weight: 700;
      letter-spacing: 0.03em; text-align: center;
      text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
    }
    .t-domain-toast::before, .t-domain-toast::after {
      content: ""; position: absolute; left: 8%; right: 8%; height: 1px;
      background: linear-gradient(90deg, transparent, rgba(227, 198, 135, 0.72), transparent);
    }
    .t-domain-toast::before { top: 0; }
    .t-domain-toast::after  { bottom: 0; }
    ```
- **Total Vertical Footprint Reduction:** On `1280×720`, stacked height drops from `~138px` of heavy opaque boxes to `~74px` of whisper-light translucent ribbons; on `390×844`, `#coop-hint` drops from `62px` to `<= 32px`!

---

### 2.4 Bottom Keycap Bar (`#controls-hint`), Critter Prompt (`#critter-prompt-wrap`) & PiP (`#pip-frame`)

1. **`#controls-hint` (`#controls-hint-text`):**
   - Anchored `bottom: 12px; left: 50%; transform: translateX(-50%);` (hidden under `@media (pointer: coarse)`).
   - Surface: Translucent obsidian-gold ribbon (`background: rgba(18, 23, 36, 0.64); border: 1px solid rgba(227, 198, 135, 0.30); border-radius: 999px; padding: 4px 14px; height: 28px; gap: 10px;`).
   - Each control uses a square gold-bordered `<kbd class="t-kbd">` keycap + muted-ivory label:
     `[WASD] Move · [Space] 2x Jump · [Tab] Swap · [F] Dash/Anchor · [G] Rescue · [H] Wave · [P/1-4] Ping · [T] Interact · [Q/E] Cam · [V] Peek`.
   - Height stays strictly `<= 30px` (`top >= 678px` on `720p`), guaranteeing `>= 12px` clearance below both `#pip-frame` (`bottom: 54px`, `y = 666px`) and `#critter-prompt-wrap` (`bottom: 56px`, `y = 664px`).
2. **`#critter-prompt-wrap` & `#btn-critter-interact` — Genshin `[T]` Pickup/Interact Prompt:**
   - Desktop: `bottom: 56px; max-width: min(440px, calc(100vw - 24px));` — centered at `640px`, right edge `<= 860px` (`74px` clear of `#pip-frame`'s left edge `934px` on 1280p!).
   - Mobile (`@media (pointer: coarse)`): `bottom: 148px !important; max-width: calc(100vw - 24px);` (`24px` clear above `.touch-zone`!).
   - Button visual: Obsidian-glass plaque (`rgba(20, 25, 38, 0.84)`), bright champagne-gold border (`rgba(227, 198, 135, 0.72)`), subtle gold glow (`0 4px 18px rgba(8, 12, 22, 0.45), 0 0 12px rgba(246, 213, 142, 0.16)`), luminous golden diamond `✦` + `[T]` keycap (`<kbd class="t-kbd t-kbd-gold">T</kbd>`) + warm ivory action copy (`Pet Forest Fox · Nimble +10s`).
3. **`#pip-frame` & `#pip-label`:**
   - Keep exact WebGL-synced position (`right: 14px; bottom: 54px;` desktop; `bottom: 148px !important; right: 10px !important;` mobile).
   - Upgrade border from raw pink to champagne-gold filigree (`border: 1.5px solid rgba(227, 198, 135, 0.82); box-shadow: 0 10px 28px rgba(8, 12, 22, 0.55), 0 0 0 1px rgba(249, 168, 196, 0.32);`).
   - `#pip-label`: Subtle dark-to-transparent scrim (`linear-gradient(180deg, rgba(14, 18, 30, 0.82), transparent)`) with warm ivory text (`✦ Hana's Realm · Hold V`).
4. **`#split-divider`:**
   - Upgrade to `2px` luminous sakura-gold-anemo gradient (`linear-gradient(180deg, rgba(249,168,196,0.72), rgba(246,213,142,0.95), rgba(125,226,209,0.72))`).

---

### 2.5 Mobile 390×844 Layout & Genshin Touch Controls

**Hard QA Gate 4 Invariants (Zero Regression):**
- `#joy-base`: `width: 88px !important; height: 88px !important; min-width: 88px; min-height: 88px;` (never squashed; `abs(w - h) <= 8`).
- `#joy-knob`: `width: 36px !important; height: 36px !important;` (travel `±22px` in `game.js:5562` stays inside the 88px ring!).
- `.touch-zone`: `bottom: 14px !important; left: 12px !important; right: 12px !important;` (`y = 720..830` on `844px`).
- `doc_overflow_x = false`, `clipped_elements = []`, `0 px²` overlap across all 9 mobile pairs.

**Mobile Top Bar Fix (`@media (max-width: 640px)`):**
- Top-Left bar (`#hud-top > div:first-child`): `padding: 3px 8px; gap: 4px; min-height: 24px; border-radius: 10px;` — single row (`y = 6..30`).
- Top-Right bar (`#hud-top > div:last-child > div:first-child`): `padding: 3px 6px 3px 8px; gap: 5px; min-height: 26px; border-radius: 10px; flex-wrap: nowrap; justify-content: space-between;` — single row (`y = 34..60`, saving `18px` vs Wave 2's wrapped `44px` bar!).
  - Hide `"Menu"` text span inside `#btn-hud-drawer` under `@media (max-width: 640px)` so it renders as a crisp `22×22px` circular champagne-gold `⚙` crest!
  - Hide `"Red String "` prefix or render concise `12.0m · Parallel` under narrow mobile widths (via `isCoarsePointer` / `innerWidth <= 640` in `updateHud`), keeping total right-bar content `< 340px` inside the `378px` container!

**Genshin Radial Touch Controls Styling:**
- Remove flat inline `background: rgba(251,113,133,0.84)` / `rgba(56,189,248,0.84)` / `rgba(52,211,153,0.84)` / `rgba(245,158,11,0.90)` styles from HTML buttons and drive them via clean classes in `<style>`:
  - `#joy-base`: `background: radial-gradient(circle, rgba(20, 25, 38, 0.28) 0%, rgba(16, 21, 34, 0.64) 100%); border: 1.5px solid rgba(227, 198, 135, 0.56); box-shadow: inset 0 0 0 6px rgba(227, 198, 135, 0.08), 0 6px 18px rgba(8, 12, 22, 0.42);`
  - `#joy-knob`: `background: radial-gradient(circle at 35% 32%, #fffdf8 0%, #e7d3a7 100%); border: 1.5px solid rgba(246, 213, 142, 0.90); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.36), 0 0 12px rgba(246, 213, 142, 0.30);`
  - `.touch-btn`: Translucent obsidian glass (`rgba(20, 25, 38, 0.72)`), `border: 1.5px solid rgba(227, 198, 135, 0.55)`, crisp uppercase `10px` weight `700` tracking `0.04em`, subtle inner highlight, `backdrop-filter: blur(8px)`.
    - `.touch-btn-swap` (`46×46px`): border `rgba(249, 168, 196, 0.72)`, text `#ffd4e4`, radial sakura tint.
    - `.touch-btn-act` (`46×46px`): border `rgba(139, 213, 255, 0.75)`, text `#d6f1ff`, radial sky tint.
    - `.touch-btn-pull` (`46×46px`): border `rgba(125, 226, 209, 0.75)`, text `#d0fbf2`, radial anemo tint.
    - `.touch-btn-run` (`48×48px`): border `rgba(227, 198, 135, 0.62)`, text `#f6f1e5`.
    - `.touch-btn-jump` (`58×58px`): Luminous gold-ringed hero medallion (`background: radial-gradient(circle at 35% 30%, rgba(246, 213, 142, 0.32), rgba(20, 25, 38, 0.80)); border: 2px solid #e3c687; color: #fff5d6; box-shadow: 0 0 16px rgba(246, 213, 142, 0.25);`).

---

### 2.6 Modals (`#loading-overlay`, `#online-overlay`, `#lose-overlay`, `#win-overlay`)

All four overlays adopt one unified **Teyvat Domain Modal** language:
- Backdrop: Soft warm-obsidian veil (`rgba(10, 14, 24, 0.52)` + `backdrop-filter: blur(8px)` on modals — never on Title Screen!).
- Card: `.glass-pill.t-panel.animate-pop` with top eyebrow `.t-crest`, serif display title, `.t-divider` gold filigree rule, recessed stat plaques (`background: rgba(10, 14, 24, 0.52); border: 1px solid rgba(227, 198, 135, 0.22); border-radius: 12px;`).

| Overlay | Signature Teyvat Polish Details |
|---|---|
| **`#loading-overlay`** | Deep celestial night gradient (`radial-gradient(circle at 50% 44%, #1d2740 0%, #0f1524 100%)`), obsidian-gold card with CSS-animated 4-point celestial star (`@keyframes tStarPulse`) + slim gold shimmer bar (pure CSS, zero JS DOM mutations). |
| **`#online-overlay`** | Eyebrow `✦ Celestial Co-op Domain ✦`, serif title `Online 2-Player Room`, recessed `#online-room-box` plaque with wide-tracked champagne-gold `#online-code-display`, gold `.t-cta-gold` `#btn-host-room`, gold-bordered `#join-code-input` with luminous gold focus ring. |
| **`#lose-overlay`** | Subtle crimson-gold double border (`rgba(251, 113, 133, 0.50)`), eyebrow `✦ Expedition Paused ✦`, serif `#lose-title`, 3 recessed stat plaques (`Stars`, `Time Left`, `Hearts`), luminous gold primary CTA `#btn-lose-checkpoint`, subtle crimson-glass `#btn-lose-retry`. |
| **`#win-overlay`** | Eyebrow `✦ Domain Cleared ✦`, **Glowing Circular Teyvat Rank Medallion** on `#win-rank` (`width: 66px; height: 66px; margin: 0 auto; border-radius: 9999px; border: 2px solid #e3c687; background: radial-gradient(circle at 35% 30%, rgba(246, 213, 142, 0.28), rgba(14, 18, 30, 0.88)); box-shadow: 0 0 24px rgba(246, 213, 142, 0.34), inset 0 0 0 3px rgba(227, 198, 135, 0.16); display: inline-flex; align-items: center; justify-content: center; font-family: var(--t-font-display);`) — styled via `#win-rank` ID selector so `game.js:3987` overwriting `DOM.winRank.className` **never strips** the medallion frame! Followed by serif `#win-title`, recessed score plaque (`#win-score`, `#win-best`, `#win-splits`), 3 recessed stat plaques, and luminous gold `#btn-next-course`. |

---

## 3. Exact Compatibility Contract (Zero-Regression Guarantee)

### 3.1 All 94 Required DOM IDs (`tests/static_integrity.mjs --strict`)

`static_integrity.mjs` enforces a **strict 1-to-1 bijection** between `id="..."` in `index.html` and `document.getElementById("...")` in `game.js`:
- **Rule 1 (`[DOM_IDS]`):** Every one of the 94 IDs below MUST remain present in `index.html` with zero duplicates.
- **Rule 2 (`[DOM_ORPHANS]`):** **DO NOT add ANY new `id="..."` attribute** to `index.html` unless `game.js` also calls `document.getElementById(...)` on it! Even CSS-only IDs emit `[WARN] [DOM_ORPHANS]` and FAIL `--strict`. Use classes (`.t-...`) for all new visual elements!

| Group | Exact Required IDs (94 total) | Count |
|---|---|---:|
| **Shell & Canvas** | `game-wrap`, `glcanvas`, `split-divider`, `damage-flash` | 4 |
| **Loading Overlay** | `loading-overlay`, `loading-sub` | 2 |
| **Title Screen** | `title-overlay`, `title-mode-solo`, `title-mode-2p`, `title-mode-online`, `title-gamemode`, `title-biomes`, `title-puzzle-seed`, `btn-start-game`, `btn-shuffle-puzzles` | 9 |
| **Top HUD & Drawer** | `hud-top`, `hud-sector`, `hud-hearts`, `hud-stars`, `hud-star-req`, `hud-friends`, `hud-time`, `hud-tether`, `hud-ability`, `hud-rescue`, `btn-hud-drawer`, `hud-drawer`, `btn-char-girl`, `btn-char-boy`, `btn-coop`, `btn-online`, `btn-gamemode`, `btn-shading`, `btn-outline`, `btn-sound`, `btn-reset`, `btn-title` | 22 |
| **PiP & Center Banner** | `pip-frame`, `pip-label`, `coop-banner`, `coop-hint`, `story-pill`, `story-speaker`, `story-text`, `hud-combo`, `hud-blessing`, `hud-event`, `toast-banner`, `toast-text` | 12 |
| **Online 2P Modal** | `online-overlay`, `online-status`, `online-room-box`, `online-code-display`, `btn-copy-link`, `online-actions`, `btn-host-room`, `join-code-input`, `btn-join-room`, `btn-leave-room`, `btn-close-online` | 11 |
| **Lose Modal** | `lose-overlay`, `lose-title`, `lose-reason`, `lose-stars`, `lose-time`, `lose-hearts`, `btn-lose-checkpoint`, `btn-lose-title`, `btn-lose-retry` | 9 |
| **Win Modal** | `win-overlay`, `win-rank`, `win-title`, `win-score`, `win-best`, `win-splits`, `win-stars`, `win-time-label`, `win-time`, `win-hearts-label`, `win-hearts`, `btn-win-title`, `btn-replay`, `btn-next-course` | 14 |
| **Prompts & Touch** | `critter-prompt-wrap`, `btn-critter-interact`, `controls-hint`, `controls-hint-text`, `joy-base`, `joy-knob`, `touch-swap`, `touch-action`, `touch-rescue`, `touch-dash`, `touch-jump` | 11 |
| **TOTAL** | **All 94 unique IDs verified against `game.js`** | **94** |

### 3.2 CSS Utility & Dynamic Class Contract (`[CSS_UTILITIES]` in `static_integrity.mjs`)

`static_integrity.mjs` (lines 134–166) parses `<style>` via `/\.((?:\\[\/.\[\]]|[a-zA-Z0-9_-])+)/g` and verifies that **every class** appearing in `index.html` `<body>` `class="..."` AND every literal class string in `game.js` (`class="..."` or `className = "..."`) has a matching `.classname` rule in `index.html` `<style>`.

**Required classes dynamically assigned by `game.js` (MUST remain defined in `<style>`):**
- **State toggles (`classList.*`):** `.hidden`, `.active`, `.active-sky`, `.active-pink`, `.active-emerald`, `.danger-pulse`, `.drawer-open`, `.on-title`
- **Dynamic components:** `.glass-pill`, `.hud-btn`, `.biome-card`, `.rank-badge`, `.rank-Splus`, `.rank-S`, `.rank-A`, `.rank-B`, `.rank-C`, `.story-pill`, `.story-speaker`, `.story-speaker-girl`, `.story-speaker-boy`, `.story-speaker-narrator`, `.t-kbd`, `.t-kbd-gold`, `.t-quest-line`, `.t-domain-toast`
- **Utility classes written by `game.js` `updateHud` / `completeCourseVictory` / `syncCharButtons`:**
  - Colors (re-mapped to warm Teyvat palette inside `<style>` so existing JS strings immediately adopt Genshin hues!):
    - `.text-white` (`#f6f1e5`), `.text-slate-100` (`#f6f1e5`), `.text-slate-200` (`#e5dfd1`), `.text-slate-300` (`#cfc7b5`), `.text-slate-400` (`#a9a08e`), `.text-slate-950` (`#1c160e`)
    - `.text-amber-300` (`#f6d58e`), `.text-amber-400` (`#e3c687`)
    - `.text-pink-300` (`#f9a8c4`), `.text-sky-300` (`#8bd5ff`), `.text-emerald-300` (`#86e3b0`), `.text-rose-300` (`#fda4af`), `.text-rose-400` (`#fb7185`)
  - Layout / Type utilities used in `game.js` strings:
    - `.text-[11px]` (escaped as `.text-\[11px\]`), `.text-xs`, `.text-4xl`, `.font-mono`, `.font-bold`, `.font-extrabold`, `.font-black`, `.tabular-nums`, `.tracking-tight`, `.whitespace-nowrap`, `.px-1`, `.px-3`, `.py-1`, `.rounded-full`

> **QA Pro-Tip:** Re-mapping `.text-amber-300`, `.text-slate-100`, `.text-pink-300`, `.text-sky-300`, `.text-emerald-300` to Teyvat palette values in `index.html` guarantees that EVERY dynamic `className` assignment in `game.js` automatically speaks the exact Genshin Impact palette with zero risk of broken utility classes!

### 3.3 Playwright Live QA Contract (`tests/qa_sprint01.py` Gates 1–7)

| Gate | Exact Playwright Selector / Structural / Text Invariants |
|---|---|
| **Gate 1: Load & Asset (P0)** | `#loading-overlay` transitions to `.hidden`; `#glcanvas` WebGL2 non-zero & `glError === 0`; `#title-overlay > div` (FIRST direct child `<div>` of `#title-overlay`!) has `clippedViewport === false`; zero HTTP `>= 400` failures; all 4 screenshots `> 5KB`. |
| **Gate 2: Zero Console Error (P0)** | Zero `console.error`, zero `pageerror`, zero failed/aborted local requests across Desktop & Mobile. |
| **Gate 3: Desktop HUD Layout (P0)** | `0 px²` overlap across ALL 11 pairs in all 5 states (`cozy`, `boy_anchored`, `pip_open`, `drawer_open`, `arcade`): `#hud-top`, `#hud-top > div:first-child`, `#hud-top > div:last-child`, `#hud-drawer`, `#coop-banner`, `#coop-hint`, `#controls-hint`, `#pip-frame`, `#critter-prompt-wrap`. **Keep exact child hierarchy inside `#hud-top`!** |
| **Gate 4: Mobile HUD Layout (P0)** | At `390×844` (`pointer: coarse`): `0 px²` overlap across all 9 pairs; `clipped_elements.length === 0`; `docOverflowX === false`; `#joy-base` visible and `abs(width - height) <= 8` (keep `88×88px`!); `.touch-zone > div:last-child` must remain `.touch-cluster`. |
| **Gate 5: Core Co-op Loop (P0)** | Clicking `#title-mode-2p` adds `active-emerald`; `#title-mode-solo` adds `active`; `#title-mode-online` reveals `#online-overlay` and `#btn-close-online` hides it; `#title-gamemode` `innerText` MUST contain `"Cozy"` initially, `"Arcade"` after 1st click, `"Cozy"` after 2nd click; `[data-title-level="0..3"]` each toggle `active`; `#btn-shuffle-puzzles` mutates `#title-puzzle-seed`; `#btn-start-game` hides `#title-overlay`; `V` toggles `#pip-frame`; `Escape` toggles `#hud-drawer`; `KeyE` never writes `"waved"`/`"cheered"` into `#toast-text`; zero `NaN`/`undefined`/`Infinity` in `document.body.innerText`. |
| **Gate 6: 2P Local Split (P1)** | `#btn-hud-drawer` -> `#btn-coop` -> `#btn-hud-drawer` shows `#split-divider`; pressing `Enter` does NOT reopen `#hud-drawer` (keep all `<button>` elements inside `#game-wrap` for blur handler); `0 px²` overlaps. |
| **Gate 7: Online Resilience (P1)** | `#online-status` contains `"PeerJS"` or `"Error"` on full CDN block; `#btn-close-online` hides `#online-overlay`; zero `pageerror`. |
| **DOM Churn Telemetry** | `MutationObserver` watches `#hud-top` (`subtree: true`). All HUD writes in `updateHud()` MUST stay strictly dirty-checked via `prevHud` (`hud_hearts_innerhtml_resets === 0` on idle frames!). |

---

## 4. Coordinated `game.js` Text-Formatting Refinements (Kael / Sora Sync)

To ensure Mina's `index.html` Teyvat redesign and Kael/Sora's `game.js` stay 100% synchronized, apply these **7 small, surgical, dirty-checked** formatting updates in [`game.js`](file:///home/antigravity/sbang002/chibi-skybound/game.js):

### 4.1 Concise Quest Objective Line (`#coop-hint`, `game.js:2500-2510` & `5210-5225`)
Currently `sectorMarks` concatenates both players' full instructions into a 140–180 char paragraph (`#007 🐾Animal Paw-Totem | ⚡Speed-Gate Relay — Girl: ... · Boy: ...`).
- Store per-character short fields on each `sectorMarks` entry:
  ```js
  gName: mG.name, gHint: mG.hint,
  bName: mB.name, bHint: mB.hint,
  ```
- In `updateHud()` (`game.js:5210-5225`):
  - **Converged / Shared mechanic (`gMech === bMech` or `sec.converged`):** `${sec.gName} — ${sec.gHint}`
  - **Solo-Swap / Online 2P (active character focused):** Show ONLY the active character's objective (e.g. when controlling Hana: `Hana · ${sec.gName}: ${sec.gHint}` — or if active char already solved their side: `Hana ✓ · Swap [Tab] → Ren: ${sec.bName}`).
  - **2P Local (`coop2P`):** Compact dual readout `Hana: ${sec.gName} · Ren: ${sec.bName}` (with `✓` ticks as each solves).
  - **Both solved:** `S${sec.sec} Paths Open (Hana ✓ · Ren ✓) — Ascend to Next Sector!`
- Result: Always 1 slim line on desktop (`<= 75` chars) and `<= 2` short lines on mobile 390px!

### 4.2 Genshin Skill Keycaps & Compact Telemetry (`updateHud`, `game.js:5082-5209`)
Keep all dirty-checking (`prevHud.*`) so idle DOM mutations stay **0**:
1. **`#hud-sector` (`5197-5209`):**
   - Replace raw emojis `🌲|🏜` with sleek celestial formatting:
     - Reunited: `✦ REUNITED · S${sec.sec}/${sec.total} (${sec.pct}%)`
     - Split: `✦ S${sec.sec}/${sec.total} · ${sec.pct}%`
2. **`#hud-tether` (`5145-5157`):**
   - Desktop: `Red String ${tetherDist.toFixed(1)}m · ${stateLabel}` (strip emoji suffixes from `stateLabel`: `"TAUT!"`, `"SURGE ✦"`, `"ANCHORED"`, `"CHARGED ✦"`, `relLbl`).
   - Narrow mobile (`isCoarsePointer || window.innerWidth <= 640`): `✦ ${tetherDist.toFixed(1)}m · ${stateLabel}` (saves ~68px so mobile top-right bar stays strictly 1 row!).
3. **`#hud-ability` (`5160-5173`):**
   - Use dirty-checked `innerHTML` with `<kbd class="t-kbd">F</kbd>`:
     - Ren (Solo): `<kbd class="t-kbd">F</kbd> ${chars.boy.anchored ? "ANCHORED" : "Anchor"}`
     - Hana: `<kbd class="t-kbd">F</kbd> ${cd > 0 ? cd.toFixed(1) + "s" : (sup ? "SUPER!" : "Dash")}`
   - Notice: Removing `(F/Space)` when Ren is anchored prevents sudden HUD width spikes in the `boy_anchored` QA state!
4. **`#hud-rescue` (`5176-5193`):**
   - Use dirty-checked `innerHTML` with `<kbd class="t-kbd">G</kbd>`:
     - `<kbd class="t-kbd">G</kbd> ${rescueCooldown > 0 ? rescueCooldown.toFixed(1) + "s" : (partnerDanger ? "RESCUE!" : (chars.boy.anchored ? "Snap" : "Rescue"))}`

### 4.3 Bottom Keycap Bar (`syncCharButtons`, `game.js:5039-5047`)
Wrap each key label in `<kbd class="t-kbd">` inside `DOM.controlsHintText.innerHTML` (and update initial static HTML in `index.html:507-518` to match):
- Solo: `<span><kbd class="t-kbd">WASD</kbd> Move</span><span><kbd class="t-kbd">Space</kbd> 2x Jump</span><span><kbd class="t-kbd">Tab</kbd> Swap</span><span><kbd class="t-kbd">F</kbd> Skill</span><span><kbd class="t-kbd">G</kbd> Rescue</span><span><kbd class="t-kbd">H</kbd> Wave</span><span><kbd class="t-kbd">P</kbd> Ping</span><span><kbd class="t-kbd">T</kbd> Interact</span><span><kbd class="t-kbd">Q/E</kbd> Cam</span><span><kbd class="t-kbd">V</kbd> Peek</span>`
- 2P Local & Online Host/Guest follow the exact same `<kbd class="t-kbd">` pattern.

### 4.4 Genshin `[T]` Interaction Prompt (`#btn-critter-interact`, `game.js:5298-5364`)
- Render dirty-checked `innerHTML` with golden keycap on desktop and clean `✦ Tap` on mobile:
  - Desktop prefix: `<kbd class="t-kbd t-kbd-gold">${keyLbl}</kbd>`
  - Touch prefix: `<span class="t-star">✦</span> Tap:`
- Tighten prompt strings so width stays `<= 360px` on desktop (`>= 100px` clear of `#pip-frame`):
  - Critter: `${prefix} Pet ${bt.animalName} · ${bt.animalPower}` (or `Play with ${bt.animalName}`)
  - Mirror / Dial / Stage / Totem: concise 4–6 word action (`Rotate Crystal Mirror`, `Cycle Prism Dial (${DIAL_NAMES[ex.ep.targetCol]})`, `Cheer on Dance Stage`, `Call Companion to Totem`).

### 4.5 Clean Story Speaker Crests (`showStoryBeat`, `game.js:3800-3811`)
- Replace emoji speaker prefixes (`🎀 Hana`, `⚓ Ren`, `🏮 Sky-Loom`) with refined Teyvat crests:
  ```js
  const badge = speaker === "girl" ? "✦ Hana" : (speaker === "boy" ? "✦ Ren" : "✦ Sky-Loom");
  ```
- Keep exact classes `story-speaker story-speaker-girl` / `story-speaker-boy` / `story-speaker-narrator`.

### 4.6 Cel Lit / Unlit Button Label Sync (`btn-shading`, `game.js:3417, 5581-5586, 9892-9899`)
- Synchronize with Kael/Sora's Wave 3 Genshin Cel-Lit renderer default:
  - Button text: `shadingMode === "lit" ? "✦ Cel Lit" : "Unlit"`
  - Active class: `b.classList.toggle("active-sky", shadingMode === "lit")` (highlights gold/celeste when Genshin Cel Lit is active!).
  - Match initial button markup in `index.html:365` (`<button id="btn-shading" class="hud-btn active-sky" type="button" title="Toggle Genshin Cel Lit vs Flat Unlit (L)">✦ Cel Lit</button>` once Kael flips default `shadingMode = "lit"`, or `"Unlit"` until flipped — keep initial HTML & `shadingMode` default identical!).

### 4.7 Game Mode Toggle Copy (`setGameModeState`, `game.js:5631-5639`)
- Use `isCozy ? "✦ Cozy Co-op" : "✦ Arcade Mode"` (replaces `🌿` / `⏱` emojis while strictly preserving `"Cozy"` and `"Arcade"` substrings required by QA Gate 5!).

---

## 5. Implementation Handoff Order & Verification Checklist

1. **Mina (`index.html`):** Implement the `:root` Teyvat palette tokens, pure-CSS ornaments (`.t-panel`, `.t-crest`, `.t-divider`, `.t-kbd`, `.t-kbd-gold`, `.t-cta-gold`, `.t-quest-line`, `.t-domain-toast`), upgraded `#title-overlay` (clear sunlit backdrop, compact floating Expedition Card), upgraded `#hud-top` + 3-section `#hud-drawer`, uncluttered `#coop-banner`, Genshin keycap bar, `#critter-prompt-wrap`, `#pip-frame`, Genshin radial mobile touch controls, and all 4 cohesive Teyvat modals (`#loading-overlay`, `#online-overlay`, `#lose-overlay`, `#win-overlay` with glowing `#win-rank` medallion). Preserve all **94 DOM IDs**, exact child hierarchy, and all required utility classes.
2. **Kael / Sora (`game.js`):** Apply the 7 surgical formatting refinements in Section 4 (`sectorMarks` short fields + `#coop-hint`, `<kbd class="t-kbd">` skill/rescue/controls/critter chips, compact mobile Red String telemetry, `✦` speaker crests, `Cel Lit`/`Unlit` toggle sync, `✦ Cozy Co-op`/`✦ Arcade Mode`).
3. **Vex (Pod 2 Verification):**
   - Run `node tests/static_integrity.mjs --strict` -> assert `9 PASS | 0 WARN | 0 FAIL` (zero orphan IDs, zero missing CSS utilities!).
   - Run `python3 tests/qa_sprint01.py` -> assert **7/7 Gates PASS**, `0 px²` overlaps across all 5 desktop states + 2P Split + Mobile 390×844, `#joy-base` `88×88px`, `hud_hearts_innerhtml_resets === 0`, load `< 2.8s`.
   - Visually inspect regenerated `desktop_title.png`, `desktop_gameplay.png`, `2p_split.png`, and `mobile_gameplay.png` side-by-side against Wave 2 screenshots to confirm AAA Genshin visual fidelity!
