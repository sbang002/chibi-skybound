/**
 * Chibi Skybound Co-op — Focus B Prototype: Kinetic Synergy Combo Meter & Sector-6 Convergence Trial
 * Author: Rory (Pod 3 — Compass Guild, Focus B: Gameplay Depth, Set-Pieces & Kinetic Synergy)
 *
 * Zero-dependency drop-in module aligned 100% with game.js physics (stepCharacter maxSpeed/jumpMul),
 * Red String mechanics (Super Slingshot, Heavy Anchor Slam, Clutch Rescue, Tether Crystal Slice,
 * Synchronized High-Five, Animal Blessings), scoring/rank formula (game.js:6834-6841),
 * Solo Swap / 2P Local / Online 2P WebRTC modes, and 4 dual-biome chapters (ch1–ch4).
 *
 * Browser usage:  <script src="...synergy_setpiece_module.js"></script> -> window.ChibiSynergySetpiece
 * Node usage:     const Synergy = require("./synergy_setpiece_module.js");
 * Self-test CLI:  node village/pods/pod3_scouts/prototypes/synergy_setpiece_module.js
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  if (root && typeof root === "object") {
    root.ChibiSynergySetpiece = exported;
  }
  if (typeof require === "function" && typeof module === "object" && require.main === module) {
    exported.runSelfTests();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  // =========================================================================
  // PART A: KINETIC SYNERGY COMBO & RESONANCE METER
  // =========================================================================

  const SYNERGY_ACTIONS = Object.freeze({
    // 5 Core Chained Co-op Actions
    anchor_slingshot: Object.freeze({
      id: "anchor_slingshot",
      label: "Super Slingshot",
      icon: "⚡",
      resonance: 26,
      basePoints: 180,
      comboWindow: 8.5,
      gameJsHook: "triggerRoleAction:girl:superBoost",
    }),
    tether_crystal_slice: Object.freeze({
      id: "tether_crystal_slice",
      label: "Tether Crystal Slice",
      icon: "✦",
      resonance: 30,
      basePoints: 250,
      comboWindow: 9.0,
      gameJsHook: "updatePhysics:crystals:activated",
    }),
    clutch_rescue: Object.freeze({
      id: "clutch_rescue",
      label: "Clutch Rescue",
      icon: "🔗",
      resonance: 35,
      basePoints: 320,
      comboWindow: 10.0,
      gameJsHook: "applyTetherRescue",
    }),
    sync_high_five: Object.freeze({
      id: "sync_high_five",
      label: "Sync High-Five",
      icon: "🙌",
      resonance: 28,
      basePoints: 220,
      comboWindow: 9.0,
      gameJsHook: "triggerEmote:isHighFive",
    }),
    animal_blessing: Object.freeze({
      id: "animal_blessing",
      label: "Animal Blessing",
      icon: "🐾",
      resonance: 22,
      basePoints: 150,
      comboWindow: 8.5,
      gameJsHook: "interactWithCritter:befriended",
    }),

    // Native game.js Kinetic Synergy Connectors
    tether_bumper_stun: Object.freeze({
      id: "tether_bumper_stun",
      label: "Charged Tether Stun",
      icon: "💫",
      resonance: 24,
      basePoints: 200,
      comboWindow: 8.5,
      gameJsHook: "updatePhysics:bumpers:stunTimer",
    }),
    tether_snap: Object.freeze({
      id: "tether_snap",
      label: "Ice-Grip Tether Snap",
      icon: "❄",
      resonance: 20,
      basePoints: 140,
      comboWindow: 8.0,
      gameJsHook: "triggerTetherPull:snap",
    }),
    dual_sync_stomp: Object.freeze({
      id: "dual_sync_stomp",
      label: "Dual-Realm Sync Stomp",
      icon: "⚖",
      resonance: 32,
      basePoints: 280,
      comboWindow: 9.5,
      gameJsHook: "syncPads:solved",
    }),
    storm_shield_save: Object.freeze({
      id: "storm_shield_save",
      label: "Anchor Storm Shield",
      icon: "🛡",
      resonance: 24,
      basePoints: 190,
      comboWindow: 8.5,
      gameJsHook: "Sector6Trial/DesertWind:shielded",
    }),
    trial_seal_break: Object.freeze({
      id: "trial_seal_break",
      label: "Storm Seal Shatter",
      icon: "🔥",
      resonance: 35,
      basePoints: 350,
      comboWindow: 10.0,
      gameJsHook: "Sector6Trial:sealBroken",
    }),
  });

  const HARMONY_TIERS = Object.freeze([
    Object.freeze({ minResonance: 0,   multiplier: 1.0, name: "Spark",          accentHex: "#cbd5e1" }),
    Object.freeze({ minResonance: 25,  multiplier: 1.5, name: "Linked",         accentHex: "#7dd3fc" }),
    Object.freeze({ minResonance: 50,  multiplier: 2.0, name: "Synced",         accentHex: "#f9a8d4" }),
    Object.freeze({ minResonance: 75,  multiplier: 2.5, name: "Radiant",        accentHex: "#6ee7b7" }),
    Object.freeze({ minResonance: 100, multiplier: 3.0, name: "Harmonic Surge", accentHex: "#fbbf24" }),
  ]);

  const SURGE_CONFIG = Object.freeze({
    duration: 8.0,
    maxDuration: 9.5,
    chainExtend: 1.25,
    postSurgeFloor: 35,
    speedMultiplier: 1.18,
    jumpMultiplier: 1.12,
    dashCooldownMultiplier: 0.72,
    tetherChargeRateMultiplier: 1.45,
    maxStackedSpeedMul: 1.38,
    maxStackedJumpMul: 1.22,
    auraColor: Object.freeze([1.0, 0.84, 0.24]), // matches LINK_COLORS.gold in game.js
  });

  class KineticSynergyTracker {
    constructor(options = {}) {
      this.gameMode = options.gameMode || "cozy"; // "cozy" | "arcade"
      this.decayPerSecond = options.decayPerSecond ?? 8.5;
      this.repeatDamping = options.repeatDamping ?? 0.55;
      this.varietyBonus = options.varietyBonus ?? 1.20;
      this.onSurgeStart = typeof options.onSurgeStart === "function" ? options.onSurgeStart : null;
      this.onAction = typeof options.onAction === "function" ? options.onAction : null;
      this.reset();
    }

    reset() {
      this.resonance = 0; // 0..100
      this.comboCount = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.lastActionId = null;
      this.surgeActive = false;
      this.surgeTimer = 0;
      this.surgeCount = 0;
      this.synergyScore = 0;
      this.peakMultiplier = 1.0;
      this.actionCounts = {};
      this.recentFeed = [];
    }

    setGameMode(mode) {
      if (mode === "cozy" || mode === "arcade") {
        this.gameMode = mode;
      }
    }

    getHarmonyTier() {
      if (this.surgeActive) {
        return HARMONY_TIERS[HARMONY_TIERS.length - 1];
      }
      let current = HARMONY_TIERS[0];
      for (const t of HARMONY_TIERS) {
        if (this.resonance >= t.minResonance) current = t;
      }
      return current;
    }

    getMultiplier() {
      return this.getHarmonyTier().multiplier;
    }

    recordAction(actionId, meta = {}) {
      const spec = SYNERGY_ACTIONS[actionId];
      if (!spec) {
        return { ok: false, reason: "unknown_action" };
      }

      const isContinuation = this.comboCount > 0 && this.comboTimer > 0;
      const isRepeat = isContinuation && this.lastActionId === actionId;
      const isVariety = isContinuation && this.lastActionId !== actionId;

      // Anti-cheese repeat damping vs Cross-Synergy variety boost
      const gainFactor = isRepeat ? this.repeatDamping : (isVariety ? this.varietyBonus : 1.0);
      const resonanceGain = Math.round(spec.resonance * gainFactor);

      this.comboCount = isContinuation ? this.comboCount + 1 : 1;
      if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
      this.comboTimer = spec.comboWindow;
      this.lastActionId = actionId;
      this.actionCounts[actionId] = (this.actionCounts[actionId] || 0) + 1;

      const prevResonance = this.resonance;
      this.resonance = Math.min(100, this.resonance + resonanceGain);

      let triggeredSurge = false;
      if (!this.surgeActive && this.resonance >= 100) {
        this.surgeActive = true;
        this.surgeTimer = SURGE_CONFIG.duration;
        this.surgeCount += 1;
        triggeredSurge = true;
      } else if (this.surgeActive && !isRepeat) {
        // Fresh distinct actions slightly extend an active Harmonic Surge (capped!)
        this.surgeTimer = Math.min(SURGE_CONFIG.maxDuration, this.surgeTimer + SURGE_CONFIG.chainExtend);
      }

      const multiplier = this.getMultiplier();
      if (multiplier > this.peakMultiplier) this.peakMultiplier = multiplier;

      const pointsAwarded = Math.round(spec.basePoints * multiplier * (isVariety ? 1.15 : 1.0));
      this.synergyScore += pointsAwarded;

      const entry = {
        actionId,
        label: spec.label,
        icon: spec.icon,
        resonanceGain,
        prevResonance,
        resonance: this.resonance,
        comboCount: this.comboCount,
        multiplier,
        pointsAwarded,
        isVariety,
        isRepeat,
        triggeredSurge,
        tierName: this.getHarmonyTier().name,
        meta,
      };
      this.recentFeed.push(entry);
      if (this.recentFeed.length > 6) this.recentFeed.shift();

      if (this.onAction) this.onAction(entry);
      if (triggeredSurge && this.onSurgeStart) this.onSurgeStart(this.getHudState());

      return { ok: true, ...entry };
    }

    onTeamDamage() {
      const penalty = this.gameMode === "arcade" ? 30 : 12;
      this.resonance = Math.max(0, this.resonance - penalty);
      if (this.gameMode === "arcade") {
        this.comboCount = 0;
        this.comboTimer = 0;
        this.lastActionId = null;
        if (this.surgeActive) {
          this.surgeTimer = Math.max(0, this.surgeTimer - 3.0);
          if (this.surgeTimer <= 0) this._endSurge(false);
        }
      }
      return {
        penalty,
        resonance: this.resonance,
        multiplier: this.getMultiplier(),
        surgeActive: this.surgeActive,
      };
    }

    _endSurge(graceFloor = true) {
      this.surgeActive = false;
      this.surgeTimer = 0;
      if (graceFloor) {
        // Graceful landing at 1.5x Linked instead of dead zero keeps co-op flow joyful
        this.resonance = Math.max(SURGE_CONFIG.postSurgeFloor, Math.min(this.resonance, SURGE_CONFIG.postSurgeFloor));
      }
    }

    update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      if (step <= 0) return this.getHudState();

      if (this.surgeActive) {
        this.surgeTimer -= step;
        if (this.surgeTimer <= 0) {
          this._endSurge(true);
        }
      }

      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - step);
        if (this.comboTimer === 0) {
          this.comboCount = 0;
          this.lastActionId = null;
        }
      } else if (!this.surgeActive && this.resonance > 0) {
        this.resonance = Math.max(0, +(this.resonance - this.decayPerSecond * step).toFixed(4));
      }

      return this.getHudState();
    }

    getMovementModifiers() {
      if (!this.surgeActive) {
        // Subtle passive tether charge uplift at Radiant (2.5x) tier even before full Surge
        const radiantBonus = this.getMultiplier() >= 2.5 ? 1.15 : 1.0;
        return {
          active: false,
          remaining: 0,
          speedMultiplier: 1.0,
          jumpMultiplier: 1.0,
          dashCooldownMultiplier: 1.0,
          tetherChargeRateMultiplier: radiantBonus,
          auraIntensity: this.resonance >= 50 ? +((this.resonance - 50) / 100).toFixed(2) : 0,
          auraColor: this.resonance >= 50 ? SURGE_CONFIG.auraColor : null,
        };
      }
      const fade = Math.min(1.0, this.surgeTimer / 1.5);
      return {
        active: true,
        remaining: +this.surgeTimer.toFixed(2),
        speedMultiplier: SURGE_CONFIG.speedMultiplier,
        jumpMultiplier: SURGE_CONFIG.jumpMultiplier,
        dashCooldownMultiplier: SURGE_CONFIG.dashCooldownMultiplier,
        tetherChargeRateMultiplier: SURGE_CONFIG.tetherChargeRateMultiplier,
        auraIntensity: +(0.55 + 0.45 * fade).toFixed(2),
        auraColor: SURGE_CONFIG.auraColor,
      };
    }

    /**
     * Safe physics stacking helper matching game.js stepCharacter() (lines 4737-4780).
     * Prevents Surge + Forest Fox speedBuff / Pearl Otter jumpBuff from breaking platform arcs.
     */
    applyToCharacterPhysics(baseSpeed, baseJumpVy, hasSpeedBuff = false, hasJumpBuff = false) {
      const mods = this.getMovementModifiers();
      const rawSpeedMul = (hasSpeedBuff ? 1.22 : 1.0) * mods.speedMultiplier;
      const rawJumpMul = (hasJumpBuff ? 1.12 : 1.0) * mods.jumpMultiplier;
      const clampedSpeedMul = Math.min(SURGE_CONFIG.maxStackedSpeedMul, rawSpeedMul);
      const clampedJumpMul = Math.min(SURGE_CONFIG.maxStackedJumpMul, rawJumpMul);
      return {
        maxSpeed: +(baseSpeed * clampedSpeedMul).toFixed(3),
        jumpVy: +(baseJumpVy * clampedJumpMul).toFixed(3),
        speedMulApplied: +clampedSpeedMul.toFixed(3),
        jumpMulApplied: +clampedJumpMul.toFixed(3),
      };
    }

    getHudState() {
      const tier = this.getHarmonyTier();
      return {
        resonance: Math.round(this.resonance),
        resonancePct: +Math.min(100, Math.max(0, this.resonance)).toFixed(1),
        multiplier: tier.multiplier,
        multiplierLabel: `${tier.multiplier.toFixed(1)}x`,
        tierName: tier.name,
        accentHex: tier.accentHex,
        comboCount: this.comboCount,
        maxCombo: this.maxCombo,
        comboTimer: +this.comboTimer.toFixed(2),
        surgeActive: this.surgeActive,
        surgeTimer: +this.surgeTimer.toFixed(2),
        surgeCount: this.surgeCount,
        synergyScore: this.synergyScore,
        peakMultiplier: this.peakMultiplier,
      };
    }

    /**
     * Extends game.js lines 6834-6841 score & rank computation with Kinetic Synergy depth.
     * Works meaningfully in BOTH Arcade Challenge and Cozy Co-op Mode!
     */
    computeEnhancedScoreAndRank(runStats = {}) {
      const {
        starsCollected = 0,
        totalStars = 100,
        timeLeft = 0,
        timeLimit = 1800,
        hearts = 5,
        crystalsActivated = 0,
        animalsBefriended = 0,
        trialCleared = false,
        trialBonusScore = 0,
        gameMode = this.gameMode,
      } = runStats;

      // Exact game.js base score formula (lines 6836)
      const baseScore =
        starsCollected * 120 +
        Math.round(Math.max(0, timeLeft) * 6) +
        hearts * 500 +
        crystalsActivated * 350 +
        animalsBefriended * 150;

      const surgeBonus = this.surgeCount * 400;
      const totalScore = baseScore + this.synergyScore + surgeBonus + (trialCleared ? trialBonusScore : 0);

      const starRatio = totalStars > 0 ? starsCollected / totalStars : 1;
      const timeRatio = timeLimit > 0 ? timeLeft / timeLimit : 0;

      // Classic rank (game.js:6837-6840) + Synergy-elevated S+ Mastery Rank!
      let rank;
      if (gameMode === "cozy") {
        // Cozy Co-op Mastery Rank driven by Stars + Synergy Harmony (zero timer stress!)
        if (starRatio >= 0.80 && this.surgeCount >= 2 && this.maxCombo >= 5) rank = "S+";
        else if (starRatio >= 0.72 && (this.surgeCount >= 1 || this.synergyScore >= 1200)) rank = "S";
        else if (starRatio >= 0.55 || this.synergyScore >= 600) rank = "A";
        else if (starRatio >= 0.35) rank = "B";
        else rank = "C";
      } else {
        if (hearts >= 4 && starRatio >= 0.82 && timeRatio >= 0.35 && this.surgeCount >= 2 && this.maxCombo >= 5) {
          rank = "S+";
        } else if (hearts >= 4 && starRatio >= 0.80 && timeRatio >= 0.35) {
          rank = "S";
        } else if (hearts >= 3 && starRatio >= 0.68 && timeRatio >= 0.20) {
          rank = "A";
        } else if (starRatio >= 0.60) {
          rank = "B";
        } else {
          rank = "C";
        }
      }

      const badges = [];
      if (this.maxCombo >= 5) badges.push("Golden Thread");
      if (this.surgeCount >= 2) badges.push("Harmonic Virtuoso");
      if ((this.actionCounts.clutch_rescue || 0) >= 2) badges.push("Guardian Angel");
      if (trialCleared) badges.push("Stormbreaker");
      if (animalsBefriended >= 6) badges.push("Critter Whisperer");

      return {
        baseScore,
        synergyScore: this.synergyScore,
        surgeBonus,
        trialBonus: trialCleared ? trialBonusScore : 0,
        totalScore,
        rank,
        peakMultiplier: this.peakMultiplier,
        maxCombo: this.maxCombo,
        surgeCount: this.surgeCount,
        badges,
      };
    }
  }

  // =========================================================================
  // PART B: SECTOR-6 MID-CHAPTER CONVERGENCE TRIAL ("BIOME STORM SEAL")
  // =========================================================================
  // Breaks up the 11-sector separate-realm pacing plateau at Sector 6 (s === 5)
  // with an active 3-phase co-op gauntlet of alternating Anchor Shields (Boy F)
  // and Slingshot Switches (Girl F) to shatter a Biome Storm Seal.

  const TRIAL_CONFIGS = Object.freeze({
    ch1: Object.freeze({
      chapterId: "ch1",
      title: "Tempest of the Sun-Bramble",
      girlBiome: "forest",
      boyBiome: "desert",
      stormName: "Solar Sand-Gale",
      windMagnitude: 8.5,
      rewardStars: 4,
      rewardTime: 25,
      rewardScore: 600,
    }),
    ch2: Object.freeze({
      chapterId: "ch2",
      title: "Maelstrom of Frost & Tide",
      girlBiome: "arctic",
      boyBiome: "ocean",
      stormName: "Cryo-Tidal Shockwave",
      windMagnitude: 9.0,
      rewardStars: 4,
      rewardTime: 25,
      rewardScore: 650,
    }),
    ch3: Object.freeze({
      chapterId: "ch3",
      title: "Blizzard of the Sunken Dunes",
      girlBiome: "desert",
      boyBiome: "arctic",
      stormName: "Whiteout Squall",
      windMagnitude: 9.2,
      rewardStars: 4,
      rewardTime: 30,
      rewardScore: 700,
    }),
    ch4: Object.freeze({
      chapterId: "ch4",
      title: "Squall of the Sky-Loom",
      girlBiome: "forest",
      boyBiome: "ocean",
      stormName: "Celestial Typhoon",
      windMagnitude: 9.5,
      rewardStars: 5,
      rewardTime: 30,
      rewardScore: 750,
    }),
  });

  function getArenaBlueprint(chapterId = "ch1", origin = {}) {
    const cfg = TRIAL_CONFIGS[chapterId] || TRIAL_CONFIGS.ch1;
    const gx = origin.gx ?? -154.0;
    const bx = origin.bx ?? 156.0;
    const y = origin.y ?? 6.0;
    const z = origin.z ?? -520.0;
    const clearLinkId = `${cfg.chapterId}_s5_trial_clear`;

    return {
      chapterId: cfg.chapterId,
      sector: 6,
      title: cfg.title,
      stormName: cfg.stormName,
      clearLinkId,
      arenas: {
        girl: { x: gx, y, z, sx: 14.0, sy: 1.2, sz: 14.0, biome: cfg.girlBiome, prefab: "biome_island" },
        boy:  { x: bx, y, z, sx: 14.0, sy: 1.2, sz: 14.0, biome: cfg.boyBiome,  prefab: "biome_island" },
      },
      // Boy's 3 Anchor Shield Conduit Pads (Phase 1 West, Phase 2 East + Seismic Core, Phase 3 Center Spire)
      shieldPads: [
        { phase: 1, id: "pad_1", x: +(bx - 3.0).toFixed(2), y, z: +(z + 1.5).toFixed(2), radius: 2.5 },
        { phase: 2, id: "pad_2", x: +(bx + 3.0).toFixed(2), y, z: +(z - 0.5).toFixed(2), radius: 2.5 },
        { phase: 3, id: "pad_3", x: +bx.toFixed(2),        y, z: +(z - 2.5).toFixed(2), radius: 2.6 },
      ],
      // Phase 2 Seismic Storm Core that Boy shatters with Anchor Slam (F) before shielding
      seismicCore: {
        phase: 2,
        id: "core_2",
        x: +(bx + 3.0).toFixed(2),
        y,
        z: +(z - 0.5).toFixed(2),
        radius: 2.75,
      },
      // Girl's 3 Alternating Slingshot Switches (unlocked while Boy's Anchor Shield holds!)
      slingshotSwitches: [
        { phase: 1, id: "sw_1", label: "West Conduit Switch",  x: +(gx - 3.2).toFixed(2), y: +(y + 0.9).toFixed(2), z: +(z + 1.0).toFixed(2), radius: 2.7 },
        { phase: 2, id: "sw_2", label: "East Conduit Switch",  x: +(gx + 3.2).toFixed(2), y: +(y + 0.9).toFixed(2), z: +(z - 0.8).toFixed(2), radius: 2.7 },
        { phase: 3, id: "sw_3", label: "Apex Storm-Seal Node", x: +gx.toFixed(2),         y: +(y + 1.2).toFixed(2), z: +(z - 3.2).toFixed(2), radius: 2.8 },
      ],
      // Exit Drawbridges unlocked in BOTH realms upon clearing Seal 3/3
      exitBridges: [
        { x: gx, y, z: +(z - 10.5).toFixed(2), sx: 5.4, sy: 0.42, sz: 7.2, prefab: "drawbridge", linkId: clearLinkId, color: "gold", biome: cfg.girlBiome },
        { x: bx, y, z: +(z - 10.5).toFixed(2), sx: 5.4, sy: 0.42, sz: 7.2, prefab: "drawbridge", linkId: clearLinkId, color: "gold", biome: cfg.boyBiome },
      ],
      rewardEchoCrystals: [
        { x: gx, y: +(y + 1.6).toFixed(2), z: +(z - 4.8).toFixed(2), bonusTime: cfg.rewardTime, echo: true, label: `S6 ${cfg.title} Crystal` },
        { x: bx, y: +(y + 1.6).toFixed(2), z: +(z - 4.8).toFixed(2), bonusTime: cfg.rewardTime, echo: true, label: `S6 ${cfg.title} Crystal` },
      ],
    };
  }

  class Sector6ConvergenceTrial {
    constructor(options = {}) {
      this.chapterId = options.chapterId || "ch1";
      this.config = TRIAL_CONFIGS[this.chapterId] || TRIAL_CONFIGS.ch1;
      this.mode = options.mode || "solo"; // "solo" | "2p" | "online"
      this.blueprint = getArenaBlueprint(this.chapterId, options.origin || {});
      this.synergyTracker = options.synergyTracker || null;
      this.onEvent = typeof options.onEvent === "function" ? options.onEvent : null;
      this.reset();
    }

    setMode(mode) {
      if (mode === "solo" || mode === "2p" || mode === "online") {
        this.mode = mode;
      }
    }

    getTimings() {
      // Solo Swap gets wider telegraph & switch windows so pressing Tab never feels rushed!
      const isSolo = this.mode === "solo";
      return {
        introDuration: 1.6,
        telegraphDuration: isSolo ? 2.6 : 1.8,
        stormDuration: 3.2,
        switchWindowDuration: isSolo ? 7.8 : 5.5,
        finalBurstDuration: isSolo ? 7.0 : 5.0,
        recoveryDuration: 1.6,
      };
    }

    reset() {
      this.state = "IDLE"; // "IDLE" | "INTRO" | "ACTIVE" | "CLEARED"
      this.phase = 0; // 1, 2, 3
      this.sealsBroken = 0;
      this.sealsTotal = 3;
      this.stormPhase = "calm"; // "calm" | "warn" | "storm" | "switch_window" | "final_burst" | "recovery"
      this.stormTimer = 0;
      this.windDir = 1;
      this.shieldLockedThisWave = false;
      this.coreArmorIntact = false;
      this.finalBurstOpen = false;
      this.wavesSurvived = 0;
      this.wavesMissed = 0;
      this.elapsed = 0;
      this.rewardsGranted = null;
    }

    start() {
      if (this.state !== "IDLE") return { started: false, state: this.state };
      const t = this.getTimings();
      this.state = "INTRO";
      this.phase = 1;
      this.stormPhase = "calm";
      this.stormTimer = t.introDuration;
      return { started: true, state: this.state, title: this.config.title };
    }

    _beginPhase(phaseNum) {
      const t = this.getTimings();
      this.phase = phaseNum;
      this.stormPhase = "warn";
      this.stormTimer = t.telegraphDuration;
      this.windDir = (phaseNum % 2 === 1) ? 1 : -1;
      this.shieldLockedThisWave = false;
      this.coreArmorIntact = (phaseNum === 2);
      this.finalBurstOpen = false;
    }

    _emit(type, payload, eventsOut) {
      const ev = { type, chapterId: this.chapterId, phase: this.phase, ...payload };
      eventsOut.push(ev);
      if (this.onEvent) this.onEvent(ev);
      if (this.synergyTracker && SYNERGY_ACTIONS[type]) {
        this.synergyTracker.recordAction(type, payload);
      }
    }

    _getActivePad() {
      return this.blueprint.shieldPads[Math.max(0, Math.min(2, this.phase - 1))];
    }

    _getActiveSwitch() {
      return this.blueprint.slingshotSwitches[Math.max(0, Math.min(2, this.phase - 1))];
    }

    _distXZ(a, b) {
      return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
    }

    /**
     * Advances the Sector-6 Convergence Trial by dt seconds.
     * input = {
     *   girl: { x, y, z, dashing, dashTimer },
     *   boy:  { x, y, z, anchored },
     *   actions: { boyAnchorSlam: bool, girlSlingshot: bool, tetherPulse: bool }
     * }
     */
    step(dt, input = {}) {
      const delta = Math.max(0, Number(dt) || 0);
      const events = [];
      const girl = input.girl || { x: 0, y: 0, z: 0, dashing: false, dashTimer: 0 };
      const boy = input.boy || { x: 0, y: 0, z: 0, anchored: false };
      const actions = input.actions || {};
      const timings = this.getTimings();

      if (this.state === "IDLE" || this.state === "CLEARED") {
        return this._snapshot(0, false, events);
      }

      this.elapsed += delta;

      // 1. Intro Countdown -> Phase 1
      if (this.state === "INTRO") {
        this.stormTimer -= delta;
        if (this.stormTimer <= 0) {
          this.state = "ACTIVE";
          this._beginPhase(1);
          this._emit("trial_phase_start", { phase: 1, stormName: this.config.stormName }, events);
        }
        return this._snapshot(0, false, events);
      }

      const activePad = this._getActivePad();
      const activeSwitch = this._getActiveSwitch();
      const boyOnPad = this._distXZ(boy, activePad) <= activePad.radius;
      const boyShielding = !!boy.anchored && boyOnPad;
      const girlDashingNow = !!(actions.girlSlingshot || (girl.dashTimer && girl.dashTimer > 0) || girl.dashing);
      const girlHitsSwitch = girlDashingNow && this._distXZ(girl, activeSwitch) <= activeSwitch.radius;

      // Phase 2 Special: Boy cracks Seismic Storm Core armor via Anchor Slam (F)
      if (this.phase === 2 && this.coreArmorIntact && actions.boyAnchorSlam) {
        const core = this.blueprint.seismicCore;
        if (this._distXZ(boy, core) <= core.radius) {
          this.coreArmorIntact = false;
          this._emit("seismic_core_cracked", { coreId: core.id }, events);
        }
      }

      let windForce = 0;

      // 2. Storm State Machine
      if (this.stormPhase === "warn") {
        this.stormTimer -= delta;
        if (this.stormTimer <= 0) {
          this.stormPhase = "storm";
          this.stormTimer = timings.stormDuration;
          this._emit("storm_pulse_begin", { windDir: this.windDir }, events);
        }
      } else if (this.stormPhase === "storm") {
        // Phase 2 requires Seismic Core cracked (or Boy slamming on the pad during storm!)
        if (this.phase === 2 && this.coreArmorIntact && boyShielding && actions.boyAnchorSlam) {
          this.coreArmorIntact = false;
          this._emit("seismic_core_cracked", { coreId: this.blueprint.seismicCore.id }, events);
        }

        const armorReady = !this.coreArmorIntact;
        if (boyShielding && armorReady) {
          // Anchor Shield intercepts the storm & opens Girl's Slingshot Switch window!
          this.shieldLockedThisWave = true;
          this.wavesSurvived += 1;
          this.stormPhase = "switch_window";
          this.stormTimer = timings.switchWindowDuration;
          windForce = 0;
          this._emit("storm_shield_save", { padId: activePad.id, switchId: activeSwitch.id }, events);
        } else {
          // Unshielded storm pushes players (matches game.js:4751 windForce scale)
          windForce = this.windDir * this.config.windMagnitude * (boy.anchored ? 0.25 : 1.0);
          this.stormTimer -= delta;
          if (this.stormTimer <= 0) {
            // Missed shield window -> brief calm recovery & retry (zero softlock!)
            this.wavesMissed += 1;
            this.stormPhase = "recovery";
            this.stormTimer = timings.recoveryDuration;
            this._emit("storm_wave_missed", { phase: this.phase }, events);
          }
        }
      } else if (this.stormPhase === "switch_window") {
        windForce = 0;
        if (girlHitsSwitch) {
          this._emit("anchor_slingshot", { switchId: activeSwitch.id, phase: this.phase }, events);
          if (this.phase < 3) {
            this.sealsBroken += 1;
            this._emit("trial_seal_break", {
              sealsBroken: this.sealsBroken,
              sealsTotal: this.sealsTotal,
              switchId: activeSwitch.id,
            }, events);
            this._beginPhase(this.phase + 1);
            this._emit("trial_phase_start", { phase: this.phase, stormName: this.config.stormName }, events);
          } else {
            // Phase 3 Climax: Slingshot exposes the Storm Seal Heart for a final Resonance Burst!
            this.finalBurstOpen = true;
            this.stormPhase = "final_burst";
            this.stormTimer = timings.finalBurstDuration;
            this._emit("seal_heart_exposed", { phase: 3 }, events);
          }
        } else {
          this.stormTimer -= delta;
          if (this.stormTimer <= 0) {
            // Switch window timed out -> calm recovery & re-telegraph cleanly
            this.wavesMissed += 1;
            this.stormPhase = "recovery";
            this.stormTimer = timings.recoveryDuration;
            this._emit("switch_window_expired", { phase: this.phase }, events);
          }
        }
      } else if (this.stormPhase === "final_burst") {
        windForce = 0;
        if (actions.tetherPulse || actions.boyAnchorSlam) {
          this.sealsBroken = this.sealsTotal;
          this.finalBurstOpen = false;
          this.state = "CLEARED";
          this.stormPhase = "calm";
          this.stormTimer = 0;
          this.rewardsGranted = {
            bonusStars: this.config.rewardStars,
            bonusTime: this.config.rewardTime,
            healHearts: 1,
            bonusScore: this.config.rewardScore,
            unlockLinkId: this.blueprint.clearLinkId,
          };
          this._emit("trial_seal_break", {
            sealsBroken: this.sealsBroken,
            sealsTotal: this.sealsTotal,
            final: true,
          }, events);
          this._emit("convergence_trial_clear", {
            title: this.config.title,
            elapsed: +this.elapsed.toFixed(2),
            wavesMissed: this.wavesMissed,
            rewards: this.rewardsGranted,
          }, events);
        } else {
          this.stormTimer -= delta;
          if (this.stormTimer <= 0) {
            this.finalBurstOpen = false;
            this.wavesMissed += 1;
            this.stormPhase = "recovery";
            this.stormTimer = timings.recoveryDuration;
            this._emit("final_burst_expired", { phase: 3 }, events);
          }
        }
      } else if (this.stormPhase === "recovery") {
        windForce = 0;
        this.stormTimer -= delta;
        if (this.stormTimer <= 0) {
          // Flip wind direction on retry to keep choreography fresh
          this.windDir = -this.windDir;
          this.stormPhase = "warn";
          this.stormTimer = timings.telegraphDuration;
        }
      }

      return this._snapshot(windForce, boyShielding || this.stormPhase === "switch_window", events);
    }

    _buildHudHint() {
      if (this.state === "IDLE") return `Approach Sector 6 Altar to begin ${this.config.title}.`;
      if (this.state === "INTRO") return `⚡ MID-CHAPTER TRIAL: ${this.config.title} — Break 3 Storm Seals!`;
      if (this.state === "CLEARED") return `✅ ${this.config.title} Broken! Exit Bridge Raised (+${this.config.rewardStars} ★)!`;

      const sealTag = `Seal ${this.sealsBroken + 1}/${this.sealsTotal}`;
      if (this.stormPhase === "warn") {
        if (this.phase === 2 && this.coreArmorIntact) {
          return `🌪 ${sealTag}: ${this.config.stormName} building — Ren: Anchor-Slam (F) the Seismic Core & Hold Shield!`;
        }
        return `🌪 ${sealTag}: ${this.config.stormName} building — Ren: Move to Pad ${this.phase} & Plant Anchor Shield (F)!`;
      }
      if (this.stormPhase === "storm") {
        if (this.phase === 2 && this.coreArmorIntact) {
          return `💥 ${sealTag}: Shatter Core Armor (F) & Hold Anchor Shield on Pad 2!`;
        }
        return `🛡 ${sealTag}: STORM PULSE! Ren: Plant Anchor Shield (F) on Pad ${this.phase} to open Hana's Switch!`;
      }
      if (this.stormPhase === "switch_window") {
        const sw = this._getActiveSwitch();
        return `⚡ ${sealTag}: SHIELD LOCKED! Hana: Super-Slingshot (F) through ${sw.label} (${this.stormTimer.toFixed(1)}s)!`;
      }
      if (this.stormPhase === "final_burst") {
        return `🔥 FINAL SEAL EXPOSED! Press G (Red String Pulse) or Anchor Slam (F) to SHATTER THE STORM SEAL!`;
      }
      return `✨ ${sealTag}: Storm calming — regroup for the next wave!`;
    }

    _snapshot(windForce, shieldActive, events) {
      return {
        state: this.state,
        chapterId: this.chapterId,
        title: this.config.title,
        phase: this.phase,
        sealsBroken: this.sealsBroken,
        sealsTotal: this.sealsTotal,
        stormPhase: this.stormPhase,
        stormTimer: +Math.max(0, this.stormTimer).toFixed(2),
        windDir: this.windDir,
        windForce: +windForce.toFixed(2),
        shieldActive: !!shieldActive,
        coreArmorIntact: this.coreArmorIntact,
        finalBurstOpen: this.finalBurstOpen,
        activePad: this.state === "ACTIVE" ? this._getActivePad() : null,
        activeSwitch: this.state === "ACTIVE" ? this._getActiveSwitch() : null,
        hudHint: this._buildHudHint(),
        events,
        rewards: this.rewardsGranted,
        cleared: this.state === "CLEARED",
      };
    }

    // Deterministic compact payload for game.js WebRTC Online 2P host -> guest sync
    exportNetState(epoch = 1) {
      return {
        t: "s6trial",
        epoch,
        ch: this.chapterId,
        st: this.state,
        ph: this.phase,
        sb: this.sealsBroken,
        sp: this.stormPhase,
        tm: +this.stormTimer.toFixed(2),
        wd: this.windDir,
        ca: this.coreArmorIntact ? 1 : 0,
        fb: this.finalBurstOpen ? 1 : 0,
      };
    }

    importNetState(pkt) {
      if (!pkt || pkt.t !== "s6trial" || pkt.ch !== this.chapterId) return false;
      this.state = pkt.st;
      this.phase = pkt.ph;
      this.sealsBroken = pkt.sb;
      this.stormPhase = pkt.sp;
      this.stormTimer = pkt.tm;
      this.windDir = pkt.wd;
      this.coreArmorIntact = !!pkt.ca;
      this.finalBurstOpen = !!pkt.fb;
      return true;
    }
  }

  // =========================================================================
  // INLINE UNIT TESTS (node synergy_setpiece_module.js)
  // =========================================================================
  function runSelfTests() {
    const assert = (cond, msg) => {
      if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
    };

    // Test 1: Kinetic Synergy 5 Core Actions -> 1.0x..3.0x Multiplier & Harmonic Surge
    let surgeCallbacks = 0;
    const tracker = new KineticSynergyTracker({
      gameMode: "arcade",
      onSurgeStart: () => { surgeCallbacks++; },
    });
    assert(tracker.getMultiplier() === 1.0, "Initial multiplier must be 1.0x");

    const r1 = tracker.recordAction("animal_blessing"); // +22 -> 22 (1.0x)
    assert(r1.ok && r1.resonance === 22 && r1.multiplier === 1.0, "Action 1 should set 22 resonance (1.0x)");

    const r2 = tracker.recordAction("anchor_slingshot"); // variety +20% -> 31 -> 53 (2.0x)
    assert(r2.ok && r2.isVariety && r2.resonance === 53 && r2.multiplier === 2.0, "Action 2 variety chain should reach 2.0x Synced");

    const r3 = tracker.recordAction("tether_crystal_slice"); // variety -> 36 -> 89 (2.5x)
    assert(r3.ok && r3.resonance === 89 && r3.multiplier === 2.5, "Action 3 should reach 2.5x Radiant");

    const r4 = tracker.recordAction("clutch_rescue"); // variety -> capped 100 -> 3.0x HARMONIC SURGE!
    assert(r4.ok && r4.resonance === 100 && r4.multiplier === 3.0 && r4.triggeredSurge === true, "Action 4 must trigger 3.0x Harmonic Surge");
    assert(surgeCallbacks === 1, "onSurgeStart callback should fire once");

    const r5 = tracker.recordAction("sync_high_five"); // extends Surge timer & scores at 3.0x!
    assert(r5.ok && r5.multiplier === 3.0 && tracker.comboCount === 5 && tracker.maxCombo === 5, "5th chained action should score at 3.0x");

    // Test 2: Anti-Cheese Repeat Damping vs Variety Bonus
    const antiCheese = new KineticSynergyTracker();
    const a1 = antiCheese.recordAction("sync_high_five"); // 28
    const a2Repeat = antiCheese.recordAction("sync_high_five"); // 28 * 0.55 = 15
    assert(a2Repeat.isRepeat === true && a2Repeat.resonanceGain < a1.resonanceGain, "Repeating same action must apply anti-cheese damping");
    const a3Variety = antiCheese.recordAction("anchor_slingshot"); // 26 * 1.20 = 31
    assert(a3Variety.isVariety === true && a3Variety.resonanceGain > SYNERGY_ACTIONS.anchor_slingshot.resonance, "Chaining distinct action must grant variety bonus");

    // Test 3: Harmonic Surge Movement Modifiers, Safe Stacking Cap & Post-Surge Floor
    const surgeMods = tracker.getMovementModifiers();
    assert(surgeMods.active === true && surgeMods.speedMultiplier === 1.18 && surgeMods.jumpMultiplier === 1.12, "Active Harmonic Surge must grant movement & jump aura");
    assert(surgeMods.dashCooldownMultiplier === 0.72, "Harmonic Surge must shorten dash cooldown");
    const stackedPhys = tracker.applyToCharacterPhysics(9.6, 10.8, true, true);
    assert(stackedPhys.speedMulApplied <= SURGE_CONFIG.maxStackedSpeedMul, "Stacked speed multiplier must respect safety cap");
    assert(stackedPhys.jumpMulApplied <= SURGE_CONFIG.maxStackedJumpMul, "Stacked jump multiplier must respect safety cap");
    tracker.update(10.0); // expire Surge (maxDuration <= 9.5s)
    assert(tracker.surgeActive === false && tracker.resonance === SURGE_CONFIG.postSurgeFloor, "Surge expiry should land cleanly at post-surge floor (35)");
    assert(tracker.getMultiplier() === 1.5, "Post-surge floor should keep player at 1.5x Linked");

    // Test 4: Combo Decay & Cozy vs Arcade Damage Penalties
    tracker.update(12.0); // expire combo window & decay resonance
    assert(tracker.comboCount === 0 && tracker.resonance < SURGE_CONFIG.postSurgeFloor, "Resonance should decay smoothly after combo window expires");

    const cozyT = new KineticSynergyTracker({ gameMode: "cozy" });
    const arcT = new KineticSynergyTracker({ gameMode: "arcade" });
    cozyT.recordAction("clutch_rescue"); cozyT.recordAction("tether_crystal_slice");
    arcT.recordAction("clutch_rescue");  arcT.recordAction("tether_crystal_slice");
    const dCozy = cozyT.onTeamDamage();
    const dArc = arcT.onTeamDamage();
    assert(dCozy.penalty === 12 && dArc.penalty === 30 && cozyT.resonance > arcT.resonance, "Cozy mode damage must be gentler than Arcade mode");

    // Test 5: Enhanced Score, S+ Harmony Rank & Backward Compatibility with game.js Base Formula
    const scoreTracker = new KineticSynergyTracker({ gameMode: "arcade" });
    ["animal_blessing", "anchor_slingshot", "tether_crystal_slice", "clutch_rescue", "sync_high_five"].forEach((a) => scoreTracker.recordAction(a));
    scoreTracker.update(10.0);
    ["tether_crystal_slice", "clutch_rescue", "trial_seal_break"].forEach((a) => scoreTracker.recordAction(a));
    assert(scoreTracker.surgeCount >= 2, "Second Surge should be achieved");
    const scored = scoreTracker.computeEnhancedScoreAndRank({
      starsCollected: 90, totalStars: 100, timeLeft: 900, timeLimit: 1800,
      hearts: 5, crystalsActivated: 10, animalsBefriended: 8,
      trialCleared: true, trialBonusScore: 600, gameMode: "arcade",
    });
    const expectedBase = 90 * 120 + 900 * 6 + 5 * 500 + 10 * 350 + 8 * 150;
    assert(scored.baseScore === expectedBase, "Base score must match game.js:6836 exact formula");
    assert(scored.rank === "S+" && scored.totalScore > scored.baseScore, "High-synergy run must unlock S+ Harmony Rank");
    assert(scored.badges.includes("Golden Thread") && scored.badges.includes("Stormbreaker"), "Mastery badges must be awarded");

    // Test 6: Sector-6 Convergence Trial Full 3-Phase Playthrough + Automatic Synergy Coupling
    const trialSynergy = new KineticSynergyTracker({ gameMode: "cozy" });
    const trial = new Sector6ConvergenceTrial({
      chapterId: "ch1",
      mode: "2p",
      synergyTracker: trialSynergy,
    });
    assert(trial.start().started === true && trial.state === "INTRO", "Trial should enter INTRO");
    let snap = trial.step(1.7, {});
    assert(snap.state === "ACTIVE" && snap.phase === 1 && snap.stormPhase === "warn", "Trial should transition to Phase 1 warn");

    // Phase 1: Storm hits unshielded -> pushes with windForce; then Boy Anchors on Pad 1 -> opens Switch 1!
    snap = trial.step(1.9, { boy: { x: 0, y: 6, z: 0, anchored: false }, girl: { x: 0, y: 6, z: 0 } });
    assert(snap.stormPhase === "storm", "Phase 1 storm pulse should activate");
    const pad1 = trial.blueprint.shieldPads[0];
    const sw1 = trial.blueprint.slingshotSwitches[0];
    snap = trial.step(0.5, { boy: { x: pad1.x + 20, y: 6, z: pad1.z, anchored: false }, girl: { x: sw1.x, y: 6, z: sw1.z } });
    assert(Math.abs(snap.windForce) > 5.0 && snap.shieldActive === false, "Unshielded storm must apply biome wind force");

    snap = trial.step(0.2, { boy: { x: pad1.x, y: 6, z: pad1.z, anchored: true }, girl: { x: sw1.x, y: 6, z: sw1.z } });
    assert(snap.stormPhase === "switch_window" && snap.windForce === 0 && snap.shieldActive === true, "Boy Anchor Shield must calm storm and open Switch 1");

    // Girl Slingshot-Dashes through Switch 1 -> Seal 1/3 shattered & Phase 2 begins!
    snap = trial.step(0.2, {
      boy: { x: pad1.x, y: 6, z: pad1.z, anchored: true },
      girl: { x: sw1.x, y: 6, z: sw1.z, dashTimer: 0.25 },
      actions: { girlSlingshot: true },
    });
    assert(snap.sealsBroken === 1 && snap.phase === 2 && snap.coreArmorIntact === true, "Switch 1 hit must shatter Seal 1/3 and start Phase 2 with Seismic Core armor");

    // Phase 2: Boy Anchor-Slams Seismic Core + Holds Shield on Pad 2 -> Girl hits Switch 2!
    const pad2 = trial.blueprint.shieldPads[1];
    const sw2 = trial.blueprint.slingshotSwitches[1];
    snap = trial.step(1.9, { boy: { x: pad2.x, y: 6, z: pad2.z, anchored: true }, actions: { boyAnchorSlam: true } });
    assert(snap.coreArmorIntact === false && snap.stormPhase === "storm", "Boy Anchor Slam must shatter Phase 2 Core Armor");
    snap = trial.step(0.2, { boy: { x: pad2.x, y: 6, z: pad2.z, anchored: true }, girl: { x: sw2.x, y: 6, z: sw2.z } });
    assert(snap.stormPhase === "switch_window", "Shielding after Core crack must open Switch 2");
    snap = trial.step(0.2, {
      boy: { x: pad2.x, y: 6, z: pad2.z, anchored: true },
      girl: { x: sw2.x, y: 6, z: sw2.z, dashTimer: 0.25 },
      actions: { girlSlingshot: true },
    });
    assert(snap.sealsBroken === 2 && snap.phase === 3, "Switch 2 hit must shatter Seal 2/3 and enter Phase 3 Climax");

    // Phase 3: Boy Anchors on Center Spire (Pad 3) -> Girl hits Apex Switch 3 -> Resonance Burst clears Trial!
    const pad3 = trial.blueprint.shieldPads[2];
    const sw3 = trial.blueprint.slingshotSwitches[2];
    snap = trial.step(1.9, { boy: { x: pad3.x, y: 6, z: pad3.z, anchored: true } });
    snap = trial.step(0.2, { boy: { x: pad3.x, y: 6, z: pad3.z, anchored: true } });
    assert(snap.stormPhase === "switch_window", "Phase 3 Center Spire Shield must open Apex Switch 3");
    snap = trial.step(0.2, {
      boy: { x: pad3.x, y: 6, z: pad3.z, anchored: true },
      girl: { x: sw3.x, y: 6, z: sw3.z, dashTimer: 0.28 },
      actions: { girlSlingshot: true },
    });
    assert(snap.stormPhase === "final_burst" && snap.finalBurstOpen === true, "Apex Switch 3 must expose final Storm Seal Heart");
    snap = trial.step(0.3, {
      boy: { x: pad3.x, y: 6, z: pad3.z, anchored: true },
      girl: { x: sw3.x, y: 6, z: sw3.z },
      actions: { tetherPulse: true },
    });
    assert(snap.cleared === true && snap.sealsBroken === 3 && snap.rewards.bonusStars === 4, "Final Resonance Burst must clear Sector-6 Trial and grant rewards");
    assert(trialSynergy.synergyScore > 0 && trialSynergy.surgeCount >= 1, "Sector-6 Trial actions must automatically feed KineticSynergyTracker into Surge");

    // Test 7: Solo-Swap Generous Timings & Zero-Softlock Miss Recovery
    const soloTrial = new Sector6ConvergenceTrial({ chapterId: "ch3", mode: "solo" });
    assert(soloTrial.getTimings().switchWindowDuration > trial.getTimings().switchWindowDuration, "Solo mode must widen switch window for Tab-swap fairness");
    soloTrial.start();
    soloTrial.step(1.7, {}); // -> Phase 1 warn
    soloTrial.step(2.7, {}); // -> storm
    const missSnap = soloTrial.step(3.3, { boy: { x: 0, y: 0, z: 0, anchored: false } }); // miss entire storm wave
    assert(missSnap.stormPhase === "recovery" && soloTrial.wavesMissed === 1, "Missed storm wave must enter recovery instead of softlocking");
    const retrySnap = soloTrial.step(1.7, {});
    assert(retrySnap.stormPhase === "warn" && retrySnap.phase === 1, "Recovery must cleanly loop back to warn for retry");

    // Test 8: All 4 Chapter Blueprints + WebRTC Network State Round-Trip
    for (const cid of ["ch1", "ch2", "ch3", "ch4"]) {
      const bp = getArenaBlueprint(cid);
      assert(bp.shieldPads.length === 3 && bp.slingshotSwitches.length === 3 && bp.exitBridges.length === 2, `${cid} blueprint must include 3 pads, 3 switches, and 2 exit bridges`);
    }
    const netPkt = soloTrial.exportNetState(7);
    const guestTrial = new Sector6ConvergenceTrial({ chapterId: "ch3", mode: "online" });
    assert(guestTrial.importNetState(netPkt) === true && guestTrial.phase === soloTrial.phase && guestTrial.stormPhase === soloTrial.stormPhase, "WebRTC network state round-trip must preserve trial phase deterministically");

    console.log(
      `[PASS] synergy_setpiece_module.js — 8/8 test suites passed ` +
      `(${Object.keys(SYNERGY_ACTIONS).length} synergy actions, 1.0x–3.0x Harmonic Surge, S+ rank, ` +
      `4 chapter Sector-6 Convergence Trials, Solo/2P/WebRTC verified; trial synergy score=${trialSynergy.synergyScore}).`
    );
  }

  return {
    SYNERGY_ACTIONS,
    HARMONY_TIERS,
    SURGE_CONFIG,
    TRIAL_CONFIGS,
    KineticSynergyTracker,
    Sector6ConvergenceTrial,
    getArenaBlueprint,
    runSelfTests,
  };
});
