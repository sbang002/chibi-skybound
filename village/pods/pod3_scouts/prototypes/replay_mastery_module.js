#!/usr/bin/env node
/**
 * Chibi Skybound Co-op — High-ROI Replayability & Mastery Module Prototype
 * Pod 3 (Compass Guild: Priya & Owen) — Focus E Deliverable
 *
 * Drop-in, zero-dependency JS module designed for integration into game.js
 * without mutating game.js directly during prototyping. Implements:
 *   1. Sector Split Timer & Gold/Silver/Bronze Medal Mastery (live delta vs PB,
 *      Sum-of-Best tracking, Cozy vs Arcade PB isolation — fixing game.js:6835)
 *   2. Co-op Challenge Modifiers / Mutators (Standard, Speedrun Relay,
 *      No-Rescue Ironman, Tether-Master 2x Synergy)
 *   3. Co-op Completion Codex (30 Mechanics, 360-Puzzle Codex IDs, 4 Biome Animals,
 *      28 Memory/Bonus Shrines, Best Synergy Streak) & Shareable Keepsake Postcard
 *
 * Run self-verification suite:
 *   node village/pods/pod3_scouts/prototypes/replay_mastery_module.js
 */
"use strict";

// ============================================================================
// 1. CANONICAL GAME CATALOG METADATA (Mirrors game.js Lines 1695-3095)
// ============================================================================

const STORAGE_KEYS = Object.freeze({
  SPLITS: "chibi_skybound_mastery_splits_v3",
  CODEX: "chibi_skybound_mastery_codex_v3",
  POSTCARDS: "chibi_skybound_keepsakes_v3",
});

const CHAPTERS = Object.freeze([
  { id: "ch1", idx: 0, name: "1. Forest <-> Desert -> Oasis",   girlBiome: "forest", boyBiome: "desert", endBiome: "forest", timeLimitSec: 1800, sectorCount: 12, shrineCount: 7 },
  { id: "ch2", idx: 1, name: "2. Arctic <-> Ocean -> Reef",    girlBiome: "arctic", boyBiome: "ocean",  endBiome: "ocean",  timeLimitSec: 1800, sectorCount: 12, shrineCount: 7 },
  { id: "ch3", idx: 2, name: "3. Desert <-> Arctic -> Frost",  girlBiome: "desert", boyBiome: "arctic", endBiome: "arctic", timeLimitSec: 1740, sectorCount: 12, shrineCount: 7 },
  { id: "ch4", idx: 3, name: "4. Forest <-> Ocean -> Sky",     girlBiome: "forest", boyBiome: "ocean",  endBiome: "desert", timeLimitSec: 1680, sectorCount: 12, shrineCount: 7 },
]);

const BIOME_ANIMALS = Object.freeze({
  forest_fox:     { key: "forest_fox",     biome: "forest", name: "Forest Fox",    icon: "🦊", power: "Nimble Speed +10s Time" },
  desert_fennec:  { key: "desert_fennec",  biome: "desert", name: "Desert Fennec", icon: "🦊", power: "Bonus Star + Wind Shield" },
  arctic_penguin: { key: "arctic_penguin", biome: "arctic", name: "Scarf Penguin", icon: "🐧", power: "Anti-Slip Ice Grip" },
  ocean_otter:    { key: "ocean_otter",    biome: "ocean",  name: "Pearl Otter",   icon: "🦦", power: "Pearl Heal + Buoyant Jump" },
});

const MECHANIC_KEYS = Object.freeze([
  "crystal_lever", "crate_plate", "ordered_runes", "sync_stomp", "mirror_beam",
  "dash_rings", "animal_totem", "dual_crates", "timed_relay", "music_chimes",
  "lantern_braziers", "flip_tiles", "magnet_orb", "target_crystals", "charge_shrine",
  "ground_stomp_gems", "color_prism_dial", "sprint_checkpoints", "wind_vane_spinner", "echo_bell_duo",
  "rolling_boulder_bowl", "memory_pair_tiles", "double_jump_crown", "tether_anchor_pad", "stealth_lantern_eye",
  "falling_star_catcher", "crate_bridge_gap", "laser_mirror_duo", "harmonic_pillar_circle", "critter_cheer_stage",
]);

const TOTAL_PUZZLE_CODEX = 12 * MECHANIC_KEYS.length; // 360 unique puzzles (#001-#360)
const TOTAL_BONUS_SHRINES = CHAPTERS.reduce((acc, c) => acc + c.shrineCount, 0); // 28 shrines

// Calibrated 12-sector par times (in seconds) per chapter for Gold / Silver / Bronze mastery
// Sector 1-11 are split-realm sectors (~48-68s Gold par each); Sector 12 is Convergence Temple (~82s Gold par).
const DEFAULT_SECTOR_GOLD_PARS = Object.freeze([
  52, 56, 60, 58, 62, 58, 60, 56, 64, 62, 60, 82, // Total Gold Par = 730s (12m 10s)
]);

const MEDAL_MULTIPLIERS = Object.freeze({
  GOLD: 1.0,    // <= 1.00x Gold Par (e.g. <= 12:10 for Chapter 1)
  SILVER: 1.30, // <= 1.30x Gold Par (e.g. <= 15:49)
  BRONZE: 1.75, // <= 1.75x Gold Par (e.g. <= 21:17)
});

// ============================================================================
// 2. SAFE STORAGE ADAPTER (Browser localStorage OR Node In-Memory Fallback)
// ============================================================================

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    _dump() { return Object.fromEntries(store.entries()); },
  };
}

function resolveStorage(explicitStorage) {
  if (explicitStorage) return explicitStorage;
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return createMemoryStorage();
}

function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 3. CO-OP CHALLENGE MODIFIERS / MUTATORS
// ============================================================================

const CHALLENGE_MODIFIERS = Object.freeze({
  standard: {
    id: "standard",
    code: "STD",
    name: "Standard Expedition",
    badge: "🧭 Standard",
    description: "Baseline Chibi Skybound rules in either Cozy Co-op or Arcade Mode.",
    scoreMultiplier: 1.0,
    synergyMultiplier: 1.0,
    forceArcade: false,
    allowRescue: true,
    allowCheckpointResume: true,
    maxHearts: 5,
    timeLimitScale: 1.0,
    dashCooldownScale: 1.0,
    checkpointTimePenaltySec: 45,
    crystalBonusTimeSec: 8,
    stretchLimitSameWorld: 27.5,
    stretchLimitUnseen: 38.0,
    showLiveSplitHud: true,
  },
  speedrun_relay: {
    id: "speedrun_relay",
    code: "SPD",
    name: "Speedrun Relay",
    badge: "⏱ Speedrun Relay",
    description: "Tight 60% clock, -30% Dash cooldown, live split pace HUD & heavy checkpoint penalty.",
    scoreMultiplier: 1.35,
    synergyMultiplier: 1.25,
    forceArcade: true,
    allowRescue: true,
    allowCheckpointResume: true,
    maxHearts: 5,
    timeLimitScale: 0.60, // 18:00 on 30:00 chapters
    dashCooldownScale: 0.70,
    checkpointTimePenaltySec: 90,
    crystalBonusTimeSec: 10,
    stretchLimitSameWorld: 27.5,
    stretchLimitUnseen: 38.0,
    showLiveSplitHud: true,
  },
  no_rescue_ironman: {
    id: "no_rescue_ironman",
    code: "IRN",
    name: "No-Rescue Ironman",
    badge: "🛡 No-Rescue Ironman",
    description: "Clutch Rescue (G) disabled, 3 shared hearts, zero checkpoint resumes. High-prestige Crown stamp!",
    scoreMultiplier: 1.60,
    synergyMultiplier: 1.25,
    forceArcade: true,
    allowRescue: false,
    allowCheckpointResume: false,
    maxHearts: 3,
    timeLimitScale: 0.85,
    dashCooldownScale: 1.0,
    checkpointTimePenaltySec: 0,
    crystalBonusTimeSec: 8,
    stretchLimitSameWorld: 27.5,
    stretchLimitUnseen: 38.0,
    showLiveSplitHud: true,
  },
  tether_master: {
    id: "tether_master",
    code: "TM2X",
    name: "Tether-Master 2x Synergy",
    badge: "🔗 Tether-Master 2x",
    description: "2x Synergy Streak & Spark Surge score/buffs, tighter Red String leash (20m/26m) demanding tight duo sync!",
    scoreMultiplier: 1.50,
    synergyMultiplier: 2.0,
    forceArcade: false, // Works in both Cozy & Arcade!
    allowRescue: true,
    allowCheckpointResume: true,
    maxHearts: 4,
    timeLimitScale: 0.90,
    dashCooldownScale: 0.85,
    checkpointTimePenaltySec: 60,
    crystalBonusTimeSec: 10,
    stretchLimitSameWorld: 20.0,
    stretchLimitUnseen: 26.0,
    showLiveSplitHud: true,
  },
});

function applyModifierRules(chapterId, requestedGameMode = "cozy", modifierId = "standard") {
  const chapter = CHAPTERS.find((c) => c.id === chapterId) || CHAPTERS[0];
  const mod = CHALLENGE_MODIFIERS[modifierId] || CHALLENGE_MODIFIERS.standard;
  const effectiveGameMode = mod.forceArcade ? "arcade" : (requestedGameMode === "arcade" ? "arcade" : "cozy");
  const modeWasOverridden = effectiveGameMode !== requestedGameMode;

  return {
    chapterId: chapter.id,
    chapterName: chapter.name,
    requestedGameMode,
    effectiveGameMode,
    modeWasOverridden,
    modifierId: mod.id,
    modifierCode: mod.code,
    modifierName: mod.name,
    badge: mod.badge,
    maxHearts: effectiveGameMode === "cozy" ? Infinity : mod.maxHearts,
    timeLimitSec: Math.round(chapter.timeLimitSec * mod.timeLimitScale),
    dashCooldownSec: Math.round(155 * mod.dashCooldownScale) / 100, // base game.js:3534 is 1.55s
    allowRescue: mod.allowRescue,
    allowCheckpointResume: effectiveGameMode === "cozy" ? true : mod.allowCheckpointResume,
    checkpointTimePenaltySec: mod.checkpointTimePenaltySec,
    crystalBonusTimeSec: mod.crystalBonusTimeSec,
    stretchLimitSameWorld: mod.stretchLimitSameWorld,
    stretchLimitUnseen: mod.stretchLimitUnseen,
    scoreMultiplier: mod.scoreMultiplier,
    synergyMultiplier: mod.synergyMultiplier,
    showLiveSplitHud: mod.showLiveSplitHud,
  };
}

// ============================================================================
// 4. SECTOR SPLIT TIMER & GOLD/SILVER/BRONZE MEDAL MASTERY
// ============================================================================

function formatSplitDelta(deltaSec) {
  if (deltaSec === null || deltaSec === undefined || Number.isNaN(deltaSec)) return "--";
  const rounded = Math.round(deltaSec * 10) / 10;
  if (Object.is(rounded, -0) || rounded === 0) return "0.0s";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}s`;
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem < 10 ? "0" : ""}${rem.toFixed(1)}`;
}

function evaluateMedal(elapsedSec, goldParSec) {
  if (elapsedSec <= goldParSec * MEDAL_MULTIPLIERS.GOLD) return "GOLD";
  if (elapsedSec <= goldParSec * MEDAL_MULTIPLIERS.SILVER) return "SILVER";
  if (elapsedSec <= goldParSec * MEDAL_MULTIPLIERS.BRONZE) return "BRONZE";
  return "CLEAR";
}

class SplitTimerEngine {
  /**
   * @param {Object} opts
   * @param {Storage} [opts.storage] - Browser localStorage or custom shim
   * @param {number[]} [opts.sectorGoldPars] - 12 sector Gold par durations in seconds
   */
  constructor(opts = {}) {
    this.storage = resolveStorage(opts.storage);
    this.sectorGoldPars = opts.sectorGoldPars || DEFAULT_SECTOR_GOLD_PARS;
    this.activeRun = null;
  }

  /**
   * Bucket key cleanly isolates PB history by (chapter, effectiveGameMode, modifier)
   * so a Cozy run can NEVER overwrite an Arcade S-Rank/PB (fixes game.js:6835-6850).
   */
  static makeBucketKey(chapterId, gameMode, modifierId) {
    return `${chapterId}::${gameMode}::${modifierId}`;
  }

  _loadAllRecords() {
    return readJSON(this.storage, STORAGE_KEYS.SPLITS, {});
  }

  _saveAllRecords(data) {
    return writeJSON(this.storage, STORAGE_KEYS.SPLITS, data);
  }

  getBucketRecord(chapterId, gameMode, modifierId) {
    const all = this._loadAllRecords();
    return all[SplitTimerEngine.makeBucketKey(chapterId, gameMode, modifierId)] || null;
  }

  startRun(chapterId, gameMode = "arcade", modifierId = "standard", puzzleSeed = 0) {
    const rules = applyModifierRules(chapterId, gameMode, modifierId);
    const bucketKey = SplitTimerEngine.makeBucketKey(rules.chapterId, rules.effectiveGameMode, rules.modifierId);
    const existingPB = this._loadAllRecords()[bucketKey] || null;

    this.activeRun = {
      chapterId: rules.chapterId,
      gameMode: rules.effectiveGameMode,
      modifierId: rules.modifierId,
      bucketKey,
      puzzleSeed,
      rules,
      startedAt: Date.now(),
      sectorStartCumulativeSec: 0,
      lastCumulativeSec: 0,
      splits: [], // Array of { sector, segmentSec, cumulativeSec, deltaVsPbSec, segDeltaVsBestSec, isGoldSplit, medal }
      existingPB,
      finished: false,
      summary: null,
    };
    return this.activeRun;
  }

  /**
   * Call whenever Girl & Boy clear Sector `sectorNum` (1..12) at cumulative run clock `cumulativeSec`.
   * Returns live HUD split payload (delta like "-2.4s", medal, gold-split flag).
   */
  recordSectorSplit(sectorNum, cumulativeSec) {
    if (!this.activeRun || this.activeRun.finished) {
      throw new Error("No active run in SplitTimerEngine. Call startRun() first.");
    }
    if (sectorNum < 1 || sectorNum > this.sectorGoldPars.length) {
      throw new Error(`Invalid sector number: ${sectorNum}`);
    }
    const cleanCum = Math.max(this.activeRun.lastCumulativeSec, Number(cumulativeSec));
    const segmentSec = Number((cleanCum - this.activeRun.sectorStartCumulativeSec).toFixed(2));
    const goldPar = this.sectorGoldPars[sectorNum - 1];
    const sectorMedal = evaluateMedal(segmentSec, goldPar);

    const pb = this.activeRun.existingPB;
    const pbCum = pb && pb.pbCumulativeSplits ? pb.pbCumulativeSplits[sectorNum - 1] : null;
    const bestSeg = pb && pb.bestSegments ? pb.bestSegments[sectorNum - 1] : null;

    const deltaVsPbSec = pbCum !== null && pbCum !== undefined
      ? Number((cleanCum - pbCum).toFixed(2))
      : null;

    const segDeltaVsBestSec = bestSeg !== null && bestSeg !== undefined
      ? Number((segmentSec - bestSeg).toFixed(2))
      : null;

    const isGoldSplit = bestSeg !== null && bestSeg !== undefined
      ? segmentSec < bestSeg
      : sectorMedal === "GOLD";

    const splitRecord = {
      sector: sectorNum,
      segmentSec,
      cumulativeSec: Number(cleanCum.toFixed(2)),
      goldParSec: goldPar,
      deltaVsPbSec,
      deltaFormatted: formatSplitDelta(deltaVsPbSec),
      segDeltaVsBestSec,
      isGoldSplit,
      medal: sectorMedal,
      paceStatus: deltaVsPbSec === null
        ? "FIRST_RUN"
        : (isGoldSplit ? "GOLD_SPLIT" : (deltaVsPbSec <= 0 ? "AHEAD" : "BEHIND")),
    };

    this.activeRun.splits.push(splitRecord);
    this.activeRun.sectorStartCumulativeSec = cleanCum;
    this.activeRun.lastCumulativeSec = cleanCum;

    return splitRecord;
  }

  /**
   * Finalizes the run at the Summit Goal Pads, persists PB splits & Sum-of-Best to localStorage,
   * and returns the complete mastery verdict.
   */
  finishRun(finalScore = 0) {
    if (!this.activeRun || this.activeRun.finished) {
      throw new Error("No active run to finish.");
    }
    const run = this.activeRun;
    run.finished = true;

    const totalElapsedSec = run.lastCumulativeSec;
    const chapterGoldPar = this.sectorGoldPars.reduce((a, b) => a + b, 0);
    const chapterMedal = evaluateMedal(totalElapsedSec, chapterGoldPar);
    const adjustedScore = Math.round(finalScore * run.rules.scoreMultiplier);

    const all = this._loadAllRecords();
    const prev = all[run.bucketKey] || {
      chapterId: run.chapterId,
      gameMode: run.gameMode,
      modifierId: run.modifierId,
      runsCompleted: 0,
      pbTimeSec: null,
      pbScore: 0,
      bestMedal: "CLEAR",
      pbCumulativeSplits: null,
      bestSegments: new Array(this.sectorGoldPars.length).fill(null),
      sumOfBestSec: null,
      updatedAt: null,
    };

    const isNewBestTime = prev.pbTimeSec === null || totalElapsedSec < prev.pbTimeSec;
    const isNewBestScore = adjustedScore > prev.pbScore;
    const totalDeltaVsPbSec = prev.pbTimeSec !== null
      ? Number((totalElapsedSec - prev.pbTimeSec).toFixed(2))
      : null;

    // Update Best Segments (for Sum-of-Best theoretical speedrun pace)
    const nextBestSegments = [...prev.bestSegments];
    for (const sp of run.splits) {
      const i = sp.sector - 1;
      if (nextBestSegments[i] === null || sp.segmentSec < nextBestSegments[i]) {
        nextBestSegments[i] = sp.segmentSec;
      }
    }
    const allSegsRecorded = nextBestSegments.every((v) => v !== null);
    const sumOfBestSec = allSegsRecorded
      ? Number(nextBestSegments.reduce((a, b) => a + b, 0).toFixed(2))
      : null;

    const medalRank = { CLEAR: 0, BRONZE: 1, SILVER: 2, GOLD: 3 };
    const bestMedal = medalRank[chapterMedal] > medalRank[prev.bestMedal || "CLEAR"]
      ? chapterMedal
      : (prev.bestMedal || chapterMedal);

    const updatedRecord = {
      ...prev,
      runsCompleted: prev.runsCompleted + 1,
      pbTimeSec: isNewBestTime ? Number(totalElapsedSec.toFixed(2)) : prev.pbTimeSec,
      pbScore: isNewBestScore ? adjustedScore : prev.pbScore,
      bestMedal,
      pbCumulativeSplits: isNewBestTime
        ? run.splits.map((s) => s.cumulativeSec)
        : prev.pbCumulativeSplits,
      bestSegments: nextBestSegments,
      sumOfBestSec,
      updatedAt: new Date().toISOString(),
    };

    all[run.bucketKey] = updatedRecord;
    this._saveAllRecords(all);

    const goldSplitsCount = run.splits.filter((s) => s.isGoldSplit).length;
    run.summary = {
      chapterId: run.chapterId,
      gameMode: run.gameMode,
      modifierId: run.modifierId,
      totalElapsedSec: Number(totalElapsedSec.toFixed(2)),
      totalElapsedFormatted: formatClock(totalElapsedSec),
      chapterGoldParSec: chapterGoldPar,
      chapterMedal,
      totalDeltaVsPbSec,
      totalDeltaFormatted: formatSplitDelta(totalDeltaVsPbSec),
      isNewBestTime,
      isNewBestScore,
      adjustedScore,
      goldSplitsCount,
      sumOfBestSec,
      sumOfBestFormatted: sumOfBestSec !== null ? formatClock(sumOfBestSec) : "--",
      splits: run.splits,
      persistedRecord: updatedRecord,
    };
    return run.summary;
  }
}

// ============================================================================
// 5. COMPLETION CODEX & CO-OP SYNERGY STREAK TRACKER
// ============================================================================

const SYNERGY_WINDOW_SEC = 12.0;

class CompletionCodex {
  constructor(opts = {}) {
    this.storage = resolveStorage(opts.storage);
    this.state = this._load();
    // Live run-scoped synergy tracker
    this.currentStreak = 0;
    this.runBestStreak = 0;
    this.lastSynergyTimeSec = -999;
    this.runMechanics = new Set();
    this.runAnimals = new Set();
    this.runShrines = new Set();
  }

  _defaultState() {
    return {
      version: 3,
      mechanicsSolved: [],       // Subset of 30 MECHANIC_KEYS
      puzzlesSolvedIds: [],      // Subset of 360 IDs ("#001" .. "#360")
      animalsBefriended: {},     // { forest_fox: { count, firstSeen } }
      memoryShrinesFound: [],    // e.g. "ch1_shrine_0" .. "ch4_shrine_6" (28 total)
      chaptersCleared: [],       // ["ch1", ...]
      modifiersCleared: {},      // { no_rescue_ironman: ["ch1"], ... }
      bestSynergyStreak: 0,
      totalSynergyEvents: 0,
      totalRunsCompleted: 0,
    };
  }

  _load() {
    const raw = readJSON(this.storage, STORAGE_KEYS.CODEX, null);
    return raw ? { ...this._defaultState(), ...raw } : this._defaultState();
  }

  _save() {
    writeJSON(this.storage, STORAGE_KEYS.CODEX, this.state);
  }

  resetRunCounters() {
    this.currentStreak = 0;
    this.runBestStreak = 0;
    this.lastSynergyTimeSec = -999;
    this.runMechanics.clear();
    this.runAnimals.clear();
    this.runShrines.clear();
  }

  recordMechanicSolved(mechKey, puzzleId = null) {
    let newlyDiscovered = false;
    if (MECHANIC_KEYS.includes(mechKey)) {
      this.runMechanics.add(mechKey);
      if (!this.state.mechanicsSolved.includes(mechKey)) {
        this.state.mechanicsSolved.push(mechKey);
        newlyDiscovered = true;
      }
    }
    if (puzzleId && !this.state.puzzlesSolvedIds.includes(puzzleId)) {
      this.state.puzzlesSolvedIds.push(puzzleId);
    }
    this._save();
    return { newlyDiscovered, totalMechanics: this.state.mechanicsSolved.length, totalPuzzles: this.state.puzzlesSolvedIds.length };
  }

  recordAnimalBefriended(animalKey) {
    if (!BIOME_ANIMALS[animalKey]) {
      throw new Error(`Unknown animal key: ${animalKey}`);
    }
    this.runAnimals.add(animalKey);
    const prev = this.state.animalsBefriended[animalKey];
    const newlyBefriended = !prev;
    this.state.animalsBefriended[animalKey] = {
      count: (prev ? prev.count : 0) + 1,
      firstSeen: prev ? prev.firstSeen : new Date().toISOString(),
    };
    this._save();
    return { newlyBefriended, uniqueAnimals: Object.keys(this.state.animalsBefriended).length };
  }

  recordMemoryShrineFound(chapterId, shrineIdx) {
    const shrineKey = `${chapterId}_shrine_${shrineIdx}`;
    this.runShrines.add(shrineKey);
    const newlyFound = !this.state.memoryShrinesFound.includes(shrineKey);
    if (newlyFound) {
      this.state.memoryShrinesFound.push(shrineKey);
      this._save();
    }
    return { newlyFound, shrineKey, totalShrinesFound: this.state.memoryShrinesFound.length };
  }

  /**
   * Records a live co-op synergy action (Super Slingshot, Spark Surge, Charged Bumper Stun,
   * Clutch Rescue, Dual Sync Stomp, Partner Link Unlock).
   * Respects modifier's `synergyMultiplier` (e.g. 2.0x under Tether-Master).
   */
  recordSynergyEvent(eventType, simTimeSec, synergyMultiplier = 1.0) {
    const withinWindow = (simTimeSec - this.lastSynergyTimeSec) <= SYNERGY_WINDOW_SEC;
    const step = Math.max(1, Math.round(1 * synergyMultiplier));
    this.currentStreak = withinWindow ? (this.currentStreak + step) : step;
    this.lastSynergyTimeSec = simTimeSec;

    if (this.currentStreak > this.runBestStreak) {
      this.runBestStreak = this.currentStreak;
    }
    if (this.currentStreak > this.state.bestSynergyStreak) {
      this.state.bestSynergyStreak = this.currentStreak;
    }
    this.state.totalSynergyEvents += 1;
    this._save();

    return {
      eventType,
      currentStreak: this.currentStreak,
      runBestStreak: this.runBestStreak,
      allTimeBestStreak: this.state.bestSynergyStreak,
      bonusPoints: 75 * this.currentStreak,
    };
  }

  recordChapterClear(chapterId, modifierId = "standard") {
    if (!this.state.chaptersCleared.includes(chapterId)) {
      this.state.chaptersCleared.push(chapterId);
    }
    if (!this.state.modifiersCleared[modifierId]) {
      this.state.modifiersCleared[modifierId] = [];
    }
    if (!this.state.modifiersCleared[modifierId].includes(chapterId)) {
      this.state.modifiersCleared[modifierId].push(chapterId);
    }
    this.state.totalRunsCompleted += 1;
    this._save();
  }

  getCompletionReport() {
    const mechPct = this.state.mechanicsSolved.length / MECHANIC_KEYS.length;
    const animalPct = Object.keys(this.state.animalsBefriended).length / Object.keys(BIOME_ANIMALS).length;
    const shrinePct = this.state.memoryShrinesFound.length / TOTAL_BONUS_SHRINES;
    const chapterPct = this.state.chaptersCleared.length / CHAPTERS.length;
    const puzzlePct = this.state.puzzlesSolvedIds.length / TOTAL_PUZZLE_CODEX;

    // Weighted overall Codex Mastery %
    const overallPct = Math.round(
      (mechPct * 35 + shrinePct * 25 + chapterPct * 20 + animalPct * 10 + puzzlePct * 10) * 10
    ) / 10;

    return {
      mechanicsSolved: `${this.state.mechanicsSolved.length}/${MECHANIC_KEYS.length}`,
      puzzlesCodex: `${this.state.puzzlesSolvedIds.length}/${TOTAL_PUZZLE_CODEX}`,
      animalsBefriended: `${Object.keys(this.state.animalsBefriended).length}/${Object.keys(BIOME_ANIMALS).length}`,
      memoryShrinesFound: `${this.state.memoryShrinesFound.length}/${TOTAL_BONUS_SHRINES}`,
      chaptersCleared: `${this.state.chaptersCleared.length}/${CHAPTERS.length}`,
      bestSynergyStreak: this.state.bestSynergyStreak,
      totalSynergyEvents: this.state.totalSynergyEvents,
      overallCompletionPct: overallPct,
    };
  }
}

// ============================================================================
// 6. CO-OP PHOTO / KEEPSAKE POSTCARD GENERATOR
// ============================================================================

class KeepsakePostcardAlbum {
  constructor(opts = {}) {
    this.storage = resolveStorage(opts.storage);
    this.maxCards = opts.maxCards || 24;
  }

  _loadAlbum() {
    return readJSON(this.storage, STORAGE_KEYS.POSTCARDS, []);
  }

  _saveAlbum(cards) {
    writeJSON(this.storage, STORAGE_KEYS.POSTCARDS, cards.slice(0, this.maxCards));
  }

  static makeShareCode(chapterId, modifierCode, medal, elapsedSec) {
    const timeInt = String(Math.round(elapsedSec)).padStart(4, "0");
    return `CSB-${chapterId.toUpperCase()}-${modifierCode}-${medal}-${timeInt}`;
  }

  createPostcard({
    duoNames = ["Girl (Spark)", "Boy (Anchor)"],
    runSummary,
    codexSnapshot,
    runAnimals = [],
    runShrinesCount = 0,
    runBestSynergy = 0,
    rank = "S",
  }) {
    const chapter = CHAPTERS.find((c) => c.id === runSummary.chapterId) || CHAPTERS[0];
    const mod = CHALLENGE_MODIFIERS[runSummary.modifierId] || CHALLENGE_MODIFIERS.standard;
    const shareCode = KeepsakePostcardAlbum.makeShareCode(
      chapter.id, mod.code, runSummary.chapterMedal, runSummary.totalElapsedSec
    );

    const card = {
      id: shareCode,
      createdAt: new Date().toISOString(),
      duoNames,
      chapterId: chapter.id,
      chapterName: chapter.name,
      gameMode: runSummary.gameMode,
      modifierId: mod.id,
      modifierBadge: mod.badge,
      rank,
      medal: runSummary.chapterMedal,
      clearTime: runSummary.totalElapsedFormatted,
      pbDelta: runSummary.totalDeltaFormatted,
      isNewBestTime: runSummary.isNewBestTime,
      adjustedScore: runSummary.adjustedScore,
      goldSplits: runSummary.goldSplitsCount,
      runBestSynergy,
      runAnimals,
      runShrinesCount: `${runShrinesCount}/${chapter.shrineCount}`,
      codexCompletionPct: codexSnapshot.overallCompletionPct,
      codexMechanics: codexSnapshot.mechanicsSolved,
      codexShrines: codexSnapshot.memoryShrinesFound,
      shareCode,
    };

    const album = this._loadAlbum();
    album.unshift(card);
    this._saveAlbum(album);

    return {
      card,
      shareText: KeepsakePostcardAlbum.renderShareText(card),
      svg: KeepsakePostcardAlbum.renderSVG(card),
    };
  }

  getAlbum() {
    return this._loadAlbum();
  }

  static renderShareText(card) {
    const animalIcons = card.runAnimals.map((k) => (BIOME_ANIMALS[k] ? BIOME_ANIMALS[k].icon : "")).join(" ") || "None";
    return [
      `╔══════════════════════════════════════════════════╗`,
      `║  ✨ CHIBI SKYBOUND CO-OP — KEEPSAKE POSTCARD ✨  ║`,
      `╠══════════════════════════════════════════════════╣`,
      `  Chapter : ${card.chapterName}`,
      `  Duo     : ${card.duoNames.join(" ♥ ")}`,
      `  Mode    : ${card.gameMode.toUpperCase()} · ${card.modifierBadge}`,
      `  Result  : [${card.medal} MEDAL] Rank ${card.rank} · ${card.adjustedScore.toLocaleString()} pts`,
      `  Time    : ${card.clearTime} (vs PB: ${card.pbDelta}) · Gold Splits: ${card.goldSplits}/12`,
      `  Synergy : ${card.runBestSynergy}x Best Streak · Shrines: ${card.runShrinesCount}`,
      `  Critters: ${animalIcons} · Codex Mastery: ${card.codexCompletionPct}%`,
      `  Code    : ${card.shareCode}`,
      `╚══════════════════════════════════════════════════╝`,
    ].join("\n");
  }

  static renderSVG(card) {
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const medalColors = { GOLD: "#fbbf24", SILVER: "#cbd5e1", BRONZE: "#f59e0b", CLEAR: "#6ee7b7" };
    const accent = medalColors[card.medal] || "#fbbf24";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="260" viewBox="0 0 520 260">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="520" height="260" rx="20" fill="url(#bg)" stroke="${accent}" stroke-width="3"/>
  <text x="24" y="34" fill="${accent}" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2">CHIBI SKYBOUND CO-OP · KEEPSAKE POSTCARD</text>
  <text x="24" y="64" fill="#ffffff" font-family="system-ui,sans-serif" font-size="20" font-weight="800">${esc(card.chapterName)}</text>
  <text x="24" y="88" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="12">${esc(card.duoNames.join(" + "))} · ${esc(card.modifierBadge)}</text>
  <rect x="24" y="106" width="146" height="68" rx="12" fill="rgba(255,255,255,0.06)"/>
  <text x="36" y="128" fill="#94a3b8" font-family="monospace" font-size="11">CLEAR TIME</text>
  <text x="36" y="152" fill="#7dd3fc" font-family="monospace" font-size="20" font-weight="800">${esc(card.clearTime)}</text>
  <text x="36" y="168" fill="#6ee7b7" font-family="monospace" font-size="11">PB Delta: ${esc(card.pbDelta)}</text>
  <rect x="184" y="106" width="150" height="68" rx="12" fill="rgba(255,255,255,0.06)"/>
  <text x="196" y="128" fill="#94a3b8" font-family="monospace" font-size="11">MEDAL / RANK</text>
  <text x="196" y="154" fill="${accent}" font-family="system-ui,sans-serif" font-size="20" font-weight="800">${esc(card.medal)} · ${esc(card.rank)}</text>
  <text x="196" y="168" fill="#cbd5e1" font-family="monospace" font-size="11">Score: ${esc(card.adjustedScore)}</text>
  <rect x="348" y="106" width="148" height="68" rx="12" fill="rgba(255,255,255,0.06)"/>
  <text x="360" y="128" fill="#94a3b8" font-family="monospace" font-size="11">CO-OP SYNERGY</text>
  <text x="360" y="154" fill="#f9a8d4" font-family="monospace" font-size="20" font-weight="800">${esc(card.runBestSynergy)}x STREAK</text>
  <text x="360" y="168" fill="#cbd5e1" font-family="monospace" font-size="11">Shrines: ${esc(card.runShrinesCount)}</text>
  <text x="24" y="210" fill="#e2e8f0" font-family="monospace" font-size="12">Codex Mastery: ${esc(card.codexCompletionPct)}% (${esc(card.codexMechanics)} Mechs · ${esc(card.codexShrines)} Shrines)</text>
  <text x="24" y="238" fill="${accent}" font-family="monospace" font-size="13" font-weight="700">SHARE CODE: ${esc(card.shareCode)}</text>
</svg>`;
  }
}

// ============================================================================
// 7. EXPORTS (Browser Global + CommonJS)
// ============================================================================

const ChibiReplayMastery = {
  STORAGE_KEYS,
  CHAPTERS,
  BIOME_ANIMALS,
  MECHANIC_KEYS,
  DEFAULT_SECTOR_GOLD_PARS,
  CHALLENGE_MODIFIERS,
  createMemoryStorage,
  applyModifierRules,
  formatSplitDelta,
  formatClock,
  evaluateMedal,
  SplitTimerEngine,
  CompletionCodex,
  KeepsakePostcardAlbum,
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChibiReplayMastery;
}
if (typeof globalThis !== "undefined") {
  globalThis.ChibiReplayMastery = ChibiReplayMastery;
}

// ============================================================================
// 8. SELF-VERIFICATION TEST SUITE (Runs when invoked directly with `node`)
// ============================================================================

if (typeof require !== "undefined" && require.main === module) {
  const assert = require("assert");
  const mockLocalStorage = createMemoryStorage();

  console.log("=== Chibi Skybound Co-op — Replayability & Mastery Prototype Verification ===\n");

  // --------------------------------------------------------------------------
  // TEST 1: Challenge Modifier Rule Overrides (Speedrun, Ironman, Tether-Master)
  // --------------------------------------------------------------------------
  const stdRules = applyModifierRules("ch1", "cozy", "standard");
  assert.strictEqual(stdRules.effectiveGameMode, "cozy");
  assert.strictEqual(stdRules.maxHearts, Infinity);
  assert.strictEqual(stdRules.scoreMultiplier, 1.0);

  const ironRules = applyModifierRules("ch1", "cozy", "no_rescue_ironman");
  assert.strictEqual(ironRules.effectiveGameMode, "arcade", "Ironman must enforce Arcade mode");
  assert.strictEqual(ironRules.modeWasOverridden, true);
  assert.strictEqual(ironRules.allowRescue, false, "Ironman disables G Clutch Rescue");
  assert.strictEqual(ironRules.allowCheckpointResume, false, "Ironman disables Checkpoint Resume");
  assert.strictEqual(ironRules.maxHearts, 3);
  assert.strictEqual(ironRules.scoreMultiplier, 1.6);

  const spdRules = applyModifierRules("ch1", "arcade", "speedrun_relay");
  assert.strictEqual(spdRules.timeLimitSec, 1080, "Speedrun Relay scales 1800s -> 1080s (18:00)");
  assert.strictEqual(spdRules.dashCooldownSec, 1.09, "Speedrun Relay cuts dash CD by 30%");
  assert.strictEqual(spdRules.checkpointTimePenaltySec, 90);

  const tmRules = applyModifierRules("ch1", "arcade", "tether_master");
  assert.strictEqual(tmRules.synergyMultiplier, 2.0, "Tether-Master doubles Synergy streak");
  assert.strictEqual(tmRules.stretchLimitSameWorld, 20.0, "Tether-Master tightens leash to 20m");
  assert.strictEqual(tmRules.stretchLimitUnseen, 26.0, "Tether-Master tightens unseen leash to 26m");
  console.log("[PASS] Test 1: Challenge Modifiers (Standard, Speedrun Relay, No-Rescue Ironman, Tether-Master 2x)");

  // --------------------------------------------------------------------------
  // TEST 2: Sector Split Timer — Baseline Run #1 vs PB-Beating Run #2 (-2.4s delta!)
  // --------------------------------------------------------------------------
  const timer = new SplitTimerEngine({ storage: mockLocalStorage });

  // Baseline Run #1 (Arcade, Tether-Master 2x) — 12 sectors totaling 785.0s (Silver Medal; Gold Par = 730s)
  const run1Segments = [58.0, 62.0, 66.4, 64.0, 68.0, 63.0, 65.0, 61.0, 69.0, 66.6, 63.0, 79.0];
  timer.startRun("ch1", "arcade", "tether_master", 0);
  let cum = 0;
  for (let i = 0; i < 12; i++) {
    cum += run1Segments[i];
    const sp = timer.recordSectorSplit(i + 1, cum);
    assert.strictEqual(sp.paceStatus, "FIRST_RUN");
  }
  const summary1 = timer.finishRun(6400);
  assert.strictEqual(summary1.chapterMedal, "SILVER");
  assert.strictEqual(summary1.isNewBestTime, true);
  assert.strictEqual(summary1.adjustedScore, 9600, "6400 * 1.50 Tether-Master multiplier = 9600");

  // Reload fresh SplitTimerEngine instance to prove localStorage persistence!
  const timerReloaded = new SplitTimerEngine({ storage: mockLocalStorage });
  // Run #2: Faster pace! By Sector 3 cumulative delta is EXACTLY -2.4s vs PB, finishing at 712.0s (GOLD Medal!)
  const run2Segments = [57.2, 61.2, 65.6, 56.0, 60.0, 56.0, 57.0, 54.0, 61.0, 59.0, 55.0, 70.0];
  // Check cum at Sector 3: Run1 = 58+62+66.4 = 186.4s; Run2 = 57.2+61.2+65.6 = 184.0s => delta = -2.4s!
  timerReloaded.startRun("ch1", "arcade", "tether_master", 3);
  cum = 0;
  let sector3Split = null;
  for (let i = 0; i < 12; i++) {
    cum += run2Segments[i];
    const sp = timerReloaded.recordSectorSplit(i + 1, cum);
    if (i === 2) sector3Split = sp;
  }
  assert.strictEqual(sector3Split.deltaFormatted, "-2.4s", "Sector 3 live PB delta must equal -2.4s");
  assert.strictEqual(sector3Split.isGoldSplit, true, "Sector 3 beat prior best segment");
  const summary2 = timerReloaded.finishRun(7200);
  assert.strictEqual(summary2.chapterMedal, "GOLD", "712.0s <= 730.0s Gold Par earns GOLD Medal");
  assert.strictEqual(summary2.totalDeltaFormatted, "-73.0s", "712.0s vs 785.0s PB = -73.0s");
  assert.strictEqual(summary2.goldSplitsCount, 12);
  assert.strictEqual(summary2.sumOfBestSec, 712.0);
  console.log(`[PASS] Test 2: Sector Splits & PB Persistence (Sector 3 Live Delta: ${sector3Split.deltaFormatted}, Final: ${summary2.totalElapsedFormatted} [${summary2.chapterMedal}], Total Delta: ${summary2.totalDeltaFormatted})`);

  // --------------------------------------------------------------------------
  // TEST 3: Cozy vs Arcade PB Isolation (Fixes game.js:6835 overwrite bug)
  // --------------------------------------------------------------------------
  timerReloaded.startRun("ch1", "cozy", "tether_master", 0);
  let cozyCum = 0;
  for (let i = 0; i < 12; i++) {
    cozyCum += 40.0; // Artificially fast 480s Cozy run
    timerReloaded.recordSectorSplit(i + 1, cozyCum);
  }
  timerReloaded.finishRun(9999);
  const arcadePB = timerReloaded.getBucketRecord("ch1", "arcade", "tether_master");
  const cozyPB = timerReloaded.getBucketRecord("ch1", "cozy", "tether_master");
  assert.strictEqual(arcadePB.pbTimeSec, 712.0, "Cozy run MUST NOT overwrite Arcade PB!");
  assert.strictEqual(cozyPB.pbTimeSec, 480.0, "Cozy run persists cleanly in its own bucket");
  console.log(`[PASS] Test 3: Cozy vs Arcade PB Isolation (Arcade PB preserved: ${arcadePB.pbTimeSec}s | Cozy PB: ${cozyPB.pbTimeSec}s)`);

  // --------------------------------------------------------------------------
  // TEST 4: Completion Codex (Mechanics, 360-Puzzles, Animals, Shrines, 2x Synergy Streak)
  // --------------------------------------------------------------------------
  const codex = new CompletionCodex({ storage: mockLocalStorage });
  codex.resetRunCounters();

  // Solve 12 unique mechanics + 12 unique 360-Codex puzzle IDs
  for (let i = 0; i < 12; i++) {
    codex.recordMechanicSolved(MECHANIC_KEYS[i], `#${String(i + 1).padStart(3, "0")}`);
  }
  // Befriend Forest Fox & Desert Fennec
  codex.recordAnimalBefriended("forest_fox");
  codex.recordAnimalBefriended("desert_fennec");
  // Discover 5 of 7 Upper-Rim Bonus/Memory Shrines in Chapter 1
  for (let s = 0; s < 5; s++) {
    codex.recordMemoryShrineFound("ch1", s);
  }
  // Chain 6 co-op synergy events within 12s window under Tether-Master 2x Synergy => 12x streak!
  const synergyEvents = ["super_slingshot", "spark_surge", "partner_unlock", "sync_stomp", "charged_bumper_stun", "clutch_rescue"];
  synergyEvents.forEach((evt, idx) => {
    codex.recordSynergyEvent(evt, 100 + idx * 6.5, tmRules.synergyMultiplier);
  });
  codex.recordChapterClear("ch1", "tether_master");

  // Reload Codex from localStorage to prove persistence
  const codexReloaded = new CompletionCodex({ storage: mockLocalStorage });
  const report = codexReloaded.getCompletionReport();
  assert.strictEqual(report.mechanicsSolved, "12/30");
  assert.strictEqual(report.puzzlesCodex, "12/360");
  assert.strictEqual(report.animalsBefriended, "2/4");
  assert.strictEqual(report.memoryShrinesFound, "5/28");
  assert.strictEqual(report.bestSynergyStreak, 12, "6 chained events x 2.0 Tether-Master = 12x Streak");
  console.log(`[PASS] Test 4: Completion Codex Persistence (Mechs: ${report.mechanicsSolved}, Codex: ${report.puzzlesCodex}, Animals: ${report.animalsBefriended}, Shrines: ${report.memoryShrinesFound}, Best Streak: ${report.bestSynergyStreak}x, Mastery: ${report.overallCompletionPct}%)`);

  // --------------------------------------------------------------------------
  // TEST 5: Co-op Photo/Keepsake Postcard Generation (Text + SVG + Album Persistence)
  // --------------------------------------------------------------------------
  const album = new KeepsakePostcardAlbum({ storage: mockLocalStorage });
  const postcard = album.createPostcard({
    duoNames: ["Priya (Spark)", "Owen (Anchor)"],
    runSummary: summary2,
    codexSnapshot: report,
    runAnimals: ["forest_fox", "desert_fennec"],
    runShrinesCount: 5,
    runBestSynergy: codex.runBestStreak,
    rank: "S",
  });
  assert.strictEqual(postcard.card.shareCode, "CSB-CH1-TM2X-GOLD-0712");
  assert.ok(postcard.svg.startsWith("<svg") && postcard.svg.endsWith("</svg>"), "Must emit valid standalone SVG");
  assert.strictEqual(album.getAlbum().length, 1);
  console.log(`[PASS] Test 5: Keepsake Postcard & SVG Generation (Share Code: ${postcard.card.shareCode}, SVG bytes: ${postcard.svg.length})\n`);

  console.log(postcard.shareText);
  console.log("\nALL 5 REPLAYABILITY & MASTERY VERIFICATION SUITES PASSED (0 ERRORS).");
}
