#!/usr/bin/env node
/**
 * Chibi Skybound Co-op — Static Integrity & Audit Verification Suite
 * Pod 1 (Forge & Frame) — Sprint 01 Wave 1
 *
 * Usage:
 *   node tests/static_integrity.mjs           # Fail on hard defects (syntax, missing DOM IDs, missing/corrupt assets, missing prefabs, active keybinding collisions)
 *   node tests/static_integrity.mjs --strict  # Also fail on warnings (orphaned HTML IDs, missing CSS utilities, modal overlaps, GDD drift)
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const STRICT = process.argv.includes("--strict");

const results = [];
let passCount = 0;
let warnCount = 0;
let failCount = 0;

function record(status, section, message, details = []) {
  results.push({ status, section, message, details });
  if (status === "PASS") passCount++;
  else if (status === "WARN") warnCount++;
  else if (status === "FAIL") failCount++;
}

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

const gameJs = readUtf8("game.js");
const indexHtml = readUtf8("index.html");
const gddMd = readUtf8("GDD.md");
const gameLines = gameJs.split("\n");
const gameLineCount = gameJs.endsWith("\n") ? gameLines.length - 1 : gameLines.length;

// ============================================================================
// 1. SYNTAX & PARSE CHECK (game.js)
// ============================================================================
try {
  new vm.Script(gameJs, { filename: "game.js" });
  record("PASS", "SYNTAX", `game.js parsed cleanly via vm.Script (${gameLineCount} lines, ${Buffer.byteLength(gameJs, "utf8").toLocaleString()} bytes)`);
} catch (err) {
  record("FAIL", "SYNTAX", `game.js failed to parse: ${err.message}`);
}

// ============================================================================
// 2. DOM ID INTEGRITY (game.js getElementById <-> index.html id="...") + CSS
// ============================================================================
{
  const htmlIds = new Map();
  for (const m of indexHtml.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    const line = lineNumberAt(indexHtml, m.index);
    if (!htmlIds.has(id)) htmlIds.set(id, []);
    htmlIds.get(id).push(line);
  }

  const duplicateHtmlIds = [...htmlIds.entries()].filter(([, lines]) => lines.length > 1);
  if (duplicateHtmlIds.length > 0) {
    record(
      "FAIL",
      "DOM_IDS",
      `Duplicate id attributes found in index.html (${duplicateHtmlIds.length})`,
      duplicateHtmlIds.map(([id, lines]) => `#${id} at index.html:${lines.join(", ")}`)
    );
  }

  const jsIds = new Map();
  for (const m of gameJs.matchAll(/document\.getElementById\(\s*["']([^"']+)["']\s*\)/g)) {
    const id = m[1];
    const line = lineNumberAt(gameJs, m.index);
    if (!jsIds.has(id)) jsIds.set(id, []);
    jsIds.get(id).push(line);
  }

  const missingInHtml = [];
  for (const [id, lines] of jsIds.entries()) {
    if (!htmlIds.has(id)) {
      missingInHtml.push(`#${id} referenced at game.js:${lines.join(", ")}`);
    }
  }

  if (missingInHtml.length === 0) {
    record("PASS", "DOM_IDS", `All ${jsIds.size} unique document.getElementById(...) targets in game.js exist in index.html (${htmlIds.size} HTML IDs total)`);
  } else {
    record("FAIL", "DOM_IDS", `${missingInHtml.length} getElementById target(s) missing from index.html`, missingInHtml);
  }

  // Detect orphaned HTML IDs (not referenced by JS getElementById)
  const cssReferencedOnly = [];
  const trulyOrphaned = [];
  const styleBlockMatch = indexHtml.match(/<style>([\s\S]*?)<\/style>/);
  const styleText = styleBlockMatch ? styleBlockMatch[1] : "";

  for (const [id, lines] of htmlIds.entries()) {
    if (jsIds.has(id)) continue;
    const inCss = new RegExp(`#${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-zA-Z0-9_-])`).test(styleText);
    const inJsQuery = new RegExp(`#${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-zA-Z0-9_-])`).test(gameJs);
    if (inCss || inJsQuery) {
      cssReferencedOnly.push(`#${id} (index.html:${lines[0]} — CSS/selector only)`);
    } else {
      trulyOrphaned.push(`#${id} (index.html:${lines[0]} — unreferenced by JS and CSS)`);
    }
  }

  if (trulyOrphaned.length > 0 || cssReferencedOnly.length > 0) {
    record(
      "WARN",
      "DOM_ORPHANS",
      `Orphaned HTML IDs not used by getElementById: ${trulyOrphaned.length} unreferenced, ${cssReferencedOnly.length} CSS-only`,
      [...trulyOrphaned, ...cssReferencedOnly]
    );
  } else {
    record("PASS", "DOM_ORPHANS", "No orphaned IDs in index.html");
  }

  // Bonus CSS utility class check (index.html replaces Tailwind CDN with inline utility rules)
  const definedClasses = new Set();
  for (const m of styleText.matchAll(/\.((?:\\[\/.\[\]]|[a-zA-Z0-9_-])+)/g)) {
    definedClasses.add(m[1].replace(/\\/g, ""));
  }
  const bodyText = indexHtml.slice(indexHtml.indexOf("<body>"));
  const usedClasses = new Map();
  for (const m of bodyText.matchAll(/class="([^"]+)"/g)) {
    const line = lineNumberAt(indexHtml, indexHtml.indexOf("<body>") + m.index);
    for (const cls of m[1].trim().split(/\s+/)) {
      if (!cls) continue;
      if (!usedClasses.has(cls)) usedClasses.set(cls, []);
      usedClasses.get(cls).push(`index.html:${line}`);
    }
  }
  for (const m of gameJs.matchAll(/class(?:Name)?\s*=\s*[`"']([^`"']+)[`"']/g)) {
    const line = lineNumberAt(gameJs, m.index);
    for (const cls of m[1].trim().split(/\s+/)) {
      if (!cls || cls.includes("$")) continue;
      if (!usedClasses.has(cls)) usedClasses.set(cls, []);
      usedClasses.get(cls).push(`game.js:${line}`);
    }
  }
  const missingCss = [];
  for (const [cls, locs] of usedClasses.entries()) {
    if (!definedClasses.has(cls)) {
      missingCss.push(`.${cls} (used at ${locs.slice(0, 4).join(", ")}${locs.length > 4 ? `, +${locs.length - 4} more` : ""})`);
    }
  }
  if (missingCss.length > 0) {
    record("WARN", "CSS_UTILITIES", `${missingCss.length} utility class(es) used in HTML/JS have no rule in index.html <style>`, missingCss);
  } else {
    record("PASS", "CSS_UTILITIES", "All CSS utility classes used in index.html and game.js are defined");
  }
}

// ============================================================================
// 3. ASSET MANIFEST & BINARY INTEGRITY (assets/meta.json & world_meta.json)
// ============================================================================
{
  const assetErrors = [];
  let verifiedFiles = 0;

  function checkFileNonEmpty(relPath) {
    const full = path.join(ROOT, relPath);
    if (!fs.existsSync(full)) {
      assetErrors.push(`MISSING: ${relPath}`);
      return null;
    }
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size === 0) {
      assetErrors.push(`EMPTY: ${relPath} (${stat.size} bytes)`);
      return null;
    }
    verifiedFiles++;
    return fs.readFileSync(full);
  }

  // Hero assets from assets/meta.json
  const metaPath = "assets/meta.json";
  const metaRaw = checkFileNonEmpty(metaPath);
  if (metaRaw) {
    const meta = JSON.parse(metaRaw.toString("utf8"));
    for (const [key, m] of Object.entries(meta)) {
      const binPath = `assets/${key}.bin.gz`;
      const animPath = `assets/${key}_anims.json.gz`;
      const texPath = `assets/${key}.webp`;

      const binGz = checkFileNonEmpty(binPath);
      if (binGz) {
        try {
          const raw = zlib.gunzipSync(binGz);
          // Layout in loadChibiStatic (game.js:398-404): posQ(6) + uvQ(4) + idx(2*iCount) + nrmQ(3) + jQ(4) + wQ(4) + owQ(1)
          const expectedBytes = m.vCount * 22 + m.iCount * 2;
          if (raw.length !== expectedBytes) {
            assetErrors.push(`SIZE MISMATCH: ${binPath} gunzipped=${raw.length}B, expected=${expectedBytes}B (vCount=${m.vCount}, iCount=${m.iCount})`);
          }
        } catch (err) {
          assetErrors.push(`CORRUPT GZIP: ${binPath} (${err.message})`);
        }
      }

      const animGz = checkFileNonEmpty(animPath);
      if (animGz) {
        try {
          const anims = JSON.parse(zlib.gunzipSync(animGz).toString("utf8"));
          const requiredClips = ["Idle", "Walk", "Run", "Jump", "Fall", "Action"];
          const missingClips = requiredClips.filter((c) => !anims[c]);
          if (missingClips.length > 0) {
            assetErrors.push(`MISSING CLIPS in ${animPath}: ${missingClips.join(", ")}`);
          }
        } catch (err) {
          assetErrors.push(`CORRUPT ANIM JSON: ${animPath} (${err.message})`);
        }
      }

      checkFileNonEmpty(texPath);
    }
  }

  // World assets from assets/world/world_meta.json
  const wMetaPath = "assets/world/world_meta.json";
  const wMetaRaw = checkFileNonEmpty(wMetaPath);
  const worldKeys = new Set();
  if (wMetaRaw) {
    const wMeta = JSON.parse(wMetaRaw.toString("utf8"));
    for (const [key, m] of Object.entries(wMeta)) {
      worldKeys.add(key);
      const binPath = `assets/world/${key}.bin.gz`;
      const binGz = checkFileNonEmpty(binPath);
      if (binGz) {
        try {
          const raw = zlib.gunzipSync(binGz);
          // Layout in loadWorldAsset (game.js:483-486): posQ(6) + idx(2*iCount) + nrmQ(3) + colQ(3)
          const expectedBytes = m.vCount * 12 + m.iCount * 2;
          if (raw.length !== expectedBytes) {
            assetErrors.push(`SIZE MISMATCH: ${binPath} gunzipped=${raw.length}B, expected=${expectedBytes}B (vCount=${m.vCount}, iCount=${m.iCount})`);
          }
        } catch (err) {
          assetErrors.push(`CORRUPT GZIP: ${binPath} (${err.message})`);
        }
      }
    }
  }

  // Cross-check BIOME_THEMES references against world_meta.json
  for (const m of gameJs.matchAll(/(?:envModel|critter|obstacle):\s*"([^"]+)"/g)) {
    const key = m[1];
    if (!worldKeys.has(key)) {
      assetErrors.push(`UNDECLARED WORLD ASSET: "${key}" at game.js:${lineNumberAt(gameJs, m.index)} not in assets/world/world_meta.json`);
    }
  }

  if (assetErrors.length === 0) {
    record("PASS", "ASSETS", `Verified ${verifiedFiles} manifest/binary/texture files across assets/meta.json & assets/world/world_meta.json (all non-empty, valid gzip, exact byte counts)`);
  } else {
    record("FAIL", "ASSETS", `${assetErrors.length} asset integrity failure(s)`, assetErrors);
  }
}

// ============================================================================
// 4. PREFAB & SFX REFERENCE INTEGRITY (game.js)
// ============================================================================
{
  const prefabStart = gameJs.indexOf("const PREFABS = {");
  const prefabEnd = gameJs.indexOf("// 5. PROCEDURAL WEB AUDIO");
  const prefabBlock = gameJs.slice(prefabStart, prefabEnd);
  const definedPrefabs = new Set(
    [...prefabBlock.matchAll(/^    ([a-z0-9_]+):\s*\(\(\)\s*=>/gm)].map((m) => m[1])
  );

  const missingPrefabs = [];
  for (const m of gameJs.matchAll(/\bPREFABS\.([a-z0-9_]+)/g)) {
    if (!definedPrefabs.has(m[1])) {
      missingPrefabs.push(`PREFABS.${m[1]} at game.js:${lineNumberAt(gameJs, m.index)}`);
    }
  }
  const missingLitMap = new Map();
  for (const m of gameJs.matchAll(/\bprefab:\s*"([^"]+)"/g)) {
    if (!definedPrefabs.has(m[1])) {
      const ln = lineNumberAt(gameJs, m.index);
      if (!missingLitMap.has(m[1])) missingLitMap.set(m[1], []);
      missingLitMap.get(m[1]).push(ln);
    }
  }
  for (const [name, lines] of missingLitMap.entries()) {
    missingPrefabs.push(`prefab: "${name}" not defined in PREFABS (falls back to grass_island) at game.js:${lines.join(", ")}`);
  }

  if (missingPrefabs.length === 0) {
    record("PASS", "PREFABS", `All prefab references resolve to ${definedPrefabs.size} defined PREFABS`);
  } else {
    record("FAIL", "PREFABS", `${missingPrefabs.length} missing PREFAB definition(s) referenced in game.js`, missingPrefabs);
  }

  // SFX completeness check
  const sfxStart = gameJs.indexOf("const SFX = {");
  const sfxEnd = gameJs.indexOf("const BIOME_SCALES");
  const sfxBlock = gameJs.slice(sfxStart, sfxEnd);
  const definedSfx = new Set([...sfxBlock.matchAll(/^    ([a-zA-Z0-9_]+):/gm)].map((m) => m[1]));
  const missingSfx = [];
  for (const m of gameJs.matchAll(/\bSFX\.([a-zA-Z0-9_]+)/g)) {
    if (!definedSfx.has(m[1])) {
      missingSfx.push(`SFX.${m[1]} at game.js:${lineNumberAt(gameJs, m.index)}`);
    }
  }
  for (const m of gameJs.matchAll(/trapSfx:\s*"([^"]+)"/g)) {
    if (!definedSfx.has(m[1])) {
      missingSfx.push(`trapSfx: "${m[1]}" at game.js:${lineNumberAt(gameJs, m.index)}`);
    }
  }
  if (missingSfx.length === 0) {
    record("PASS", "SFX", `All SFX calls resolve to ${definedSfx.size} defined procedural synthesizers`);
  } else {
    record("FAIL", "SFX", `${missingSfx.length} undefined SFX reference(s)`, missingSfx);
  }
}

// ============================================================================
// 5. KEYBINDING COLLISION & INPUT HAZARD SCAN (game.js)
// ============================================================================
{
  const keyBindings = new Map(); // code -> [{ line, kind, context, snippet }]

  function addBinding(code, line, kind, context, snippet) {
    if (!keyBindings.has(code)) keyBindings.set(code, []);
    keyBindings.get(code).push({ line, kind, context, snippet: snippet.trim() });
  }

  // Dynamically locate mutually exclusive keydown & held-key block spans (line-number independent!)
  function findBlockRange(startPattern, searchFrom = 0) {
    const startIdx = gameLines.findIndex((l, idx) => idx >= searchFrom && startPattern.test(l));
    if (startIdx < 0) return [-1, -1];
    let depth = 0;
    let opened = false;
    for (let j = startIdx; j < gameLines.length; j++) {
      for (const ch of gameLines[j]) {
        if (ch === "{") { depth++; opened = true; }
        else if (ch === "}" && opened) {
          depth--;
          if (depth <= 0) return [startIdx + 1, j + 1];
        }
      }
    }
    return [startIdx + 1, startIdx + 1];
  }

  const keydownStartIdx = gameLines.findIndex((l) => l.includes('window.addEventListener("keydown"'));
  const [titleStartLn, titleEndLn] = findBlockRange(/if\s*\(\s*!gameStarted\s*\)\s*\{/, Math.max(0, keydownStartIdx));
  const [winLoseStartLn, winLoseEndLn] = findBlockRange(/if\s*\(\s*courseWon\s*\|\|\s*courseLost\s*\)\s*\{/, Math.max(0, keydownStartIdx));
  const moveStartIdx = gameLines.findIndex((l) => l.includes('if (keys["KeyQ"]) camYaw'));
  const [move2pStartLn, move2pEndLn] = findBlockRange(/if\s*\(\s*coop2P\s*\)\s*\{/, Math.max(0, moveStartIdx));
  const [moveSoloStartLn, moveSoloEndLn] = move2pEndLn > 0
    ? findBlockRange(/\}\s*else\s*\{/, move2pEndLn - 1)
    : [-1, -1];

  for (let i = 0; i < gameLines.length; i++) {
    const ln = i + 1;
    const text = gameLines[i];

    // Skip preventDefault array/guard lines
    if (text.includes("e.preventDefault()")) continue;

    // 1. Edge-triggered keydown checks: k === "KeyX" or e.code === "Escape"
    for (const m of text.matchAll(/(?:\bk|e\.code)\s*===\s*["']([A-Za-z0-9]+)["']/g)) {
      const code = m[1];
      let context = "gameplay-keydown";
      if (titleStartLn > 0 && ln >= titleStartLn && ln <= titleEndLn) context = "title-screen";
      else if (winLoseStartLn > 0 && ln >= winLoseStartLn && ln <= winLoseEndLn) context = "win-lose-overlay";
      else if (code === "Escape") context = "global-drawer-listener";
      const nextLine = (gameLines[i + 1] || "").trim();
      addBinding(code, ln, "keydown-edge", context, `${text.trim()} -> ${nextLine}`);
    }

    // 2. Continuous held-key polling: keys["KeyX"] or keys.KeyX
    for (const m of text.matchAll(/\bkeys(?:\[["']([A-Za-z0-9]+)["']\]|\.([A-Za-z0-9]+))/g)) {
      const code = m[1] || m[2];
      let context = "gameplay-held";
      if (text.includes("camYaw")) context = "camera-orbit-held";
      else if (text.includes("showPip")) context = "pip-peek-held";
      else if (move2pStartLn > 0 && ln >= move2pStartLn && ln <= move2pEndLn) context = "2p-local-move";
      else if (moveSoloStartLn > 0 && ln >= moveSoloStartLn && ln <= moveSoloEndLn) context = "solo-move";
      addBinding(code, ln, "held-poll", context, text.trim());
    }
  }

  // Detect active-gameplay dual-binding collisions (same key triggers 2 distinct gameplay systems simultaneously)
  const hardCollisions = [];
  const contextWarnings = [];

  for (const [code, uses] of keyBindings.entries()) {
    const activeGameplayUses = uses.filter(
      (u) => u.context !== "title-screen" && u.context !== "win-lose-overlay"
    );
    if (activeGameplayUses.length > 1) {
      // Exclude mutually exclusive solo vs 2p-local movement branches (if (coop2P) ... else ...)
      const contexts = new Set(activeGameplayUses.map((u) => u.context));
      const onlySoloVs2pMove =
        contexts.size === 2 && contexts.has("2p-local-move") && contexts.has("solo-move");
      if (!onlySoloVs2pMove) {
        hardCollisions.push(
          `${code}: collides across [${[...contexts].join(" vs ")}]\n` +
            activeGameplayUses.map((u) => `      game.js:${u.line} (${u.kind} / ${u.context}): ${u.snippet}`).join("\n")
        );
      }
    }
  }

  // Check known input/modal edge hazards programmatically
  const keydownBlock = gameJs.slice(
    gameJs.indexOf('window.addEventListener("keydown"'),
    gameJs.indexOf('window.addEventListener("keyup"')
  );

  // Check if online-overlay / isModalOpen gates gameplay keys when gameStarted === true
  const onlineGuardCount = (keydownBlock.match(/online-overlay|onlineOpen|isModalOpen/g) || []).length;
  const keyRLine = gameLines.findIndex((l) => l.includes('k === "KeyR"')) + 1;
  const tabLine = gameLines.findIndex((l) => l.includes('k === "Tab"')) + 1;
  const escLine = gameLines.findIndex((l) => l.includes('e.code === "Escape"')) + 1;
  const hasBlurReset = /addEventListener\(\s*["']blur["']/.test(gameJs);
  const hasGamepad = /getGamepads/.test(gameJs);

  if (onlineGuardCount <= 1) {
    contextWarnings.push(
      `Modal leak: #online-overlay only gates Space/Enter on Title Screen; once gameStarted=true, KeyR (game.js:${keyRLine}), Space, Enter, WASD, F, G, H, T still fire behind the Online 2P modal`
    );
  }
  if (tabLine > 0 && !gameLines[tabLine - 1].includes("coop2P") && !(gameLines[tabLine] || "").includes("coop2P")) {
    contextWarnings.push(
      `2P mode overlap: Tab / KeyC calls switchActiveChar() even when coop2P=true (game.js:${tabLine}), mutating activeChar/HUD mid-2P run`
    );
  }
  if (escLine > 0) {
    contextWarnings.push(
      `Modal overlap: Escape uses a separate keydown listener (game.js:${escLine}) that ignores focused <input> and does not close #online-overlay`
    );
  }
  const keyEEntry = keyBindings.get("KeyE") || [];
  if (keyEEntry.some((u) => u.snippet.includes("coop2P ? chars.girl"))) {
    contextWarnings.push(
      `2P asymmetry: Boy has no Wave/Emote keybinding in 2P Local mode (KeyE at game.js:${keyEEntry[0].line} only triggers Girl when coop2P=true)`
    );
  }
  if (!hasBlurReset) {
    contextWarnings.push("Stuck-key hazard: no window 'blur' listener to clear keys{} map on Alt-Tab/focus loss");
  }
  if (!hasGamepad) {
    contextWarnings.push("Input gap: no Gamepad API (navigator.getGamepads) polling implemented yet");
  }

  if (hardCollisions.length > 0) {
    record(
      "FAIL",
      "KEYBINDINGS",
      `${hardCollisions.length} active-gameplay keybinding collision(s) detected (scanned ${keyBindings.size} bound key codes)`,
      hardCollisions
    );
  } else {
    record("PASS", "KEYBINDINGS", `Zero active-gameplay keybinding collisions across ${keyBindings.size} bound key codes`);
  }

  if (contextWarnings.length > 0) {
    record("WARN", "INPUT_HAZARDS", `${contextWarnings.length} input/modal/mode overlap hazard(s) found`, contextWarnings);
  }
}

// ============================================================================
// 6. GDD.md VS LIVE CODE DRIFT CHECK
// ============================================================================
{
  const drifts = [];

  // A. Hearts count
  const gddHeartsMatch = gddMd.match(/Lose all (\d+) shared hearts/i);
  const codeHeartsMatch = gameJs.match(/const MAX_HEARTS\s*=\s*(\d+)/);
  const gddHearts = gddHeartsMatch ? Number(gddHeartsMatch[1]) : null;
  const codeHearts = codeHeartsMatch ? Number(codeHeartsMatch[1]) : null;
  if (gddHearts !== null && codeHearts !== null && gddHearts !== codeHearts) {
    drifts.push(
      `Hearts: GDD.md specifies ${gddHearts} shared hearts vs game.js MAX_HEARTS = ${codeHearts} (game.js:${lineNumberAt(gameJs, codeHeartsMatch.index)})`
    );
  }

  // B. Chapter count, sector depth, time limits, and star quota
  const gddBiomeLines = [...gddMd.matchAll(/^\d+\.\s+\*\*([^*]+):\*\*.*?\(`(\d+:\d+)`,\s*`(\d+)★`\)/gm)];
  const chapterMatches = [...gameJs.matchAll(/id:\s*"(ch\d+)"[\s\S]*?timeLimit:\s*(\d+)/g)];
  const mechCount = [...gameJs.slice(gameJs.indexOf("const MECHANIC_SPECS = ["), gameJs.indexOf("const PUZZLE_CATALOG = []")).matchAll(/\{\s*key:\s*"/g)].length;
  const sectorLenMatch = gameJs.match(/sectorOrder:\s*\[([^\]]+)\]/);
  const codeSectors = sectorLenMatch ? sectorLenMatch[1].split(",").length : 0;

  if (gddBiomeLines.length !== chapterMatches.length) {
    drifts.push(`Chapters: GDD.md lists ${gddBiomeLines.length} biomes vs game.js CHAPTER_CONFIGS has ${chapterMatches.length}`);
  }
  if (gddBiomeLines.length > 0 && chapterMatches.length > 0) {
    const gddMaxMin = Math.max(...gddBiomeLines.map((m) => {
      const [mm, ss] = m[2].split(":").map(Number);
      return mm * 60 + ss;
    }));
    const codeMaxSec = Math.max(...chapterMatches.map((m) => Number(m[2])));
    if (Math.abs(codeMaxSec - gddMaxMin) > 60) {
      drifts.push(
        `Course Scope/Timer: GDD.md describes 4 short single-biome courses (1:35–1:50, 10–12 of 16★) vs game.js 4 Dual-Biome Convergence Chapters (${codeSectors} sectors, ${mechCount} mechanics/level, ${Math.min(...chapterMatches.map((m) => Number(m[2]))) / 60}–${codeMaxSec / 60} min)`
      );
    }
  }

  // C. Default Game Mode (Cozy vs Arcade)
  const codeModeMatch = gameJs.match(/let gameMode\s*=\s*"([^"]+)"/);
  if (codeModeMatch && codeModeMatch[1] === "cozy" && !/cozy/i.test(gddMd)) {
    drifts.push(
      `Game Mode: game.js defaults to gameMode = "cozy" (zero heart loss / stopwatch, game.js:${lineNumberAt(gameJs, codeModeMatch.index)}) — Cozy Mode is undocumented in GDD.md`
    );
  }

  // D. Controls drift
  const missingFromGdd = [];
  const liveControlsToCheck = [
    { label: "H / . (Wave/High-Five Emote)", codePat: /triggerEmote/, gddPat: /\bwave\b|\bemote\b/i },
    { label: "P / 1-4 (3D Co-op Ping)", codePat: /triggerPing/, gddPat: /3D Ping|`P`/i },
    { label: "Dual Gamepad API", codePat: /getGamepads/, gddPat: /Gamepad/i },
    { label: "T (Pet Animal / Rotate Mirror / Interact)", codePat: /k === "KeyT"/, gddPat: /`T`/ },
    { label: ", (2P Boy Interact)", codePat: /k === "Comma"/, gddPat: /`,`/ },
    { label: "V (Hold Partner Peek PiP)", codePat: /keys\.KeyV/, gddPat: /`V`|Partner Peek/i },
    { label: "Esc (HUD Settings Drawer)", codePat: /(?:\bk|e\.code)\s*===\s*"Escape"/, gddPat: /\bEsc\b|\bEscape\b|Drawer/i },
    { label: "L / O / M (Shading / Outline / Audio)", codePat: /k === "KeyL"/, gddPat: /`L`|`O`|`M`/ },
  ];
  for (const ctl of liveControlsToCheck) {
    if (ctl.codePat.test(gameJs) && !ctl.gddPat.test(gddMd)) {
      missingFromGdd.push(ctl.label);
    }
  }
  if (missingFromGdd.length > 0) {
    drifts.push(`Controls undocumented in GDD.md: ${missingFromGdd.join("; ")}`);
  }

  // E. Resonance Crystal Score mismatch (GDD + toast say +300, formula uses * 350)
  const gddCrystalScore = gddMd.match(/\+(\d+)`\s*score/i);
  const codeCrystalScore = gameJs.match(/crystalsActivated\s*\*\s*(\d+)/);
  const toastCrystalScore = gameJs.match(/bonusTime\}s Time & \+(\d+) Score/);
  if (codeCrystalScore && ((gddCrystalScore && gddCrystalScore[1] !== codeCrystalScore[1]) || (toastCrystalScore && toastCrystalScore[1] !== codeCrystalScore[1]))) {
    drifts.push(
      `Crystal Score: GDD.md (+${gddCrystalScore?.[1] ?? "?"}) and live toast (+${toastCrystalScore?.[1] ?? "?"}, game.js:${lineNumberAt(gameJs, toastCrystalScore.index)}) disagree with win formula crystalsActivated * ${codeCrystalScore[1]} (game.js:${lineNumberAt(gameJs, codeCrystalScore.index)})`
    );
  }

  if (drifts.length > 0) {
    record("WARN", "GDD_DRIFT", `${drifts.length} GDD.md vs live code drift item(s) detected`, drifts);
  } else {
    record("PASS", "GDD_DRIFT", "GDD.md matches live game.js parameters");
  }
}

// ============================================================================
// REPORT & EXIT CODE
// ============================================================================
console.log("========================================================================");
console.log(" Chibi Skybound Co-op — Static Integrity Verification Suite");
console.log(` Root: ${ROOT}${STRICT ? "  [STRICT MODE]" : ""}`);
console.log("========================================================================");

for (const r of results) {
  const tag = r.status === "PASS" ? "[PASS]" : r.status === "WARN" ? "[WARN]" : "[FAIL]";
  console.log(`${tag} [${r.section}] ${r.message}`);
  for (const d of r.details) {
    console.log(`    - ${d}`);
  }
}

console.log("------------------------------------------------------------------------");
console.log(`Summary: ${passCount} PASS | ${warnCount} WARN | ${failCount} FAIL`);
const failed = failCount > 0 || (STRICT && warnCount > 0);
console.log(`Exit Status: ${failed ? "1 (FAILED — fix defects above)" : "0 (PASSED)"}`);
console.log("========================================================================");

process.exit(failed ? 1 : 0);
