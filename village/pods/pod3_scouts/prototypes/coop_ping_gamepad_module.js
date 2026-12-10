/**
 * Chibi Skybound Co-op — 3D Ping/Callout System & Dual HTML5 Gamepad Adapter
 * Pod 3 (Compass Guild) — Devon (Focus D: Co-op Comms & Input Scout)
 *
 * Tailored directly to `/home/antigravity/sbang002/chibi-skybound/game.js`:
 *   - Procedural audio chimes match `playTone(freq, freqEnd, dur, type, vol, delay)` (game.js:1576)
 *   - Matrix projection uses identical column-major `mat4Perspective`/`mat4LookAt` (game.js:20-75)
 *   - WebRTC packet schema `{ type: "ping", ... }` integrates with `netRunEpoch` & `netSeenEvents` (game.js:8143-8235)
 *   - Cross-realm unseen partner pings auto-trigger `triggerPipPeek` + Red String pulse (game.js:3382-3391)
 *   - Dual Gamepad Adapter eliminates 2P Local keyboard ghosting & `KeyE` emote/camera conflict (game.js:4508 vs 6671)
 *
 * Zero heap allocations in per-frame `poll()`, `update()`, and `projectWorldToScreenIndicator()`.
 *
 * Run self-test & zero-GC benchmark:
 *   node village/pods/pod3_scouts/prototypes/coop_ping_gamepad_module.js
 */
"use strict";

// ============================================================================
// 1. 4 NON-VERBAL CO-OP PING CALLOUT DEFINITIONS (PORTAL 2 / IT TAKES TWO)
// ============================================================================

const PING_CALLOUT_IDS = ["LOOK_HERE", "ANCHOR_NOW", "SYNC_JUMP", "HELP"];

/**
 * Each `audioChime` entry maps 1:1 to game.js:1576:
 *   playTone(n.freq, n.freqEnd, n.dur, n.type, n.vol, n.delay)
 */
const PING_CALLOUTS = {
  LOOK_HERE: {
    id: "LOOK_HERE",
    wheelIndex: 0, // Up on Ping Wheel
    label: "LOOK HERE",
    shortLabel: "LOOK",
    icon: "👁",
    colorRgb: [1.00, 0.86, 0.28], // Warm sky-gold (matches LINK_COLORS.gold)
    colorHex: "#fcd34d",
    beaconShape: "chevron_pillar",
    lifetime: 5.5,
    pulseHz: 2.6,
    beaconHeight: 3.4,
    ringCount: 2,
    triggersPipPeek: true,
    triggersStringPulse: true,
    audioChime: [
      { freq: 659.25, freqEnd: 783.99, dur: 0.11, type: "triangle", vol: 0.11, delay: 0.00 },
      { freq: 987.77, freqEnd: 1046.50, dur: 0.16, type: "sine",     vol: 0.10, delay: 0.08 },
    ],
  },
  ANCHOR_NOW: {
    id: "ANCHOR_NOW",
    wheelIndex: 1, // Right on Ping Wheel
    label: "ANCHOR NOW",
    shortLabel: "ANCHOR",
    icon: "⚓",
    colorRgb: [0.32, 0.78, 1.00], // Boy Anchor cyan-blue (matches LINK_COLORS.blue)
    colorHex: "#38bdf8",
    beaconShape: "anchor_ring",
    lifetime: 5.0,
    pulseHz: 3.2,
    beaconHeight: 2.8,
    ringCount: 3,
    triggersPipPeek: true,
    triggersStringPulse: true,
    audioChime: [
      { freq: 329.63, freqEnd: 196.00, dur: 0.14, type: "triangle", vol: 0.13, delay: 0.00 },
      { freq: 523.25, freqEnd: 659.25, dur: 0.15, type: "sine",     vol: 0.10, delay: 0.09 },
      { freq: 783.99, freqEnd: 783.99, dur: 0.18, type: "sine",     vol: 0.08, delay: 0.16 },
    ],
  },
  SYNC_JUMP: {
    id: "SYNC_JUMP",
    wheelIndex: 2, // Down on Ping Wheel
    label: "SYNC JUMP",
    shortLabel: "SYNC 3-2-1",
    icon: "⚡",
    colorRgb: [0.34, 0.98, 0.66], // Sync emerald-mint
    colorHex: "#34d399",
    beaconShape: "countdown_rings",
    lifetime: 4.5,
    pulseHz: 4.0,
    beaconHeight: 3.8,
    ringCount: 3,
    countdownBeatSec: 0.65, // 3 (0.0s) -> 2 (0.65s) -> 1 (1.30s) -> GO! (1.95s)
    triggersPipPeek: true,
    triggersStringPulse: true,
    audioChime: [
      { freq: 523.25, freqEnd: 523.25, dur: 0.09, type: "triangle", vol: 0.10, delay: 0.00 },
      { freq: 659.25, freqEnd: 659.25, dur: 0.09, type: "triangle", vol: 0.10, delay: 0.65 },
      { freq: 783.99, freqEnd: 783.99, dur: 0.09, type: "triangle", vol: 0.11, delay: 1.30 },
      { freq: 1046.50, freqEnd: 1318.51, dur: 0.22, type: "sine",   vol: 0.13, delay: 1.95 },
    ],
  },
  HELP: {
    id: "HELP",
    wheelIndex: 3, // Left on Ping Wheel
    label: "HELP!",
    shortLabel: "HELP!",
    icon: "🆘",
    colorRgb: [1.00, 0.36, 0.54], // Urgent coral-rose (matches LINK_COLORS.pink)
    colorHex: "#fb7185",
    beaconShape: "sos_beacon",
    lifetime: 6.0,
    pulseHz: 5.2,
    beaconHeight: 4.2,
    ringCount: 3,
    triggersPipPeek: true,
    triggersStringPulse: true,
    audioChime: [
      { freq: 880.00, freqEnd: 698.46, dur: 0.11, type: "square",   vol: 0.08, delay: 0.00 },
      { freq: 1046.50, freqEnd: 880.00, dur: 0.11, type: "triangle", vol: 0.11, delay: 0.12 },
      { freq: 880.00, freqEnd: 1174.66, dur: 0.16, type: "sine",    vol: 0.11, delay: 0.24 },
    ],
  },
};

const VALID_BIOMES = new Set(["forest", "desert", "arctic", "ocean"]);
const VALID_SENDERS = new Set(["girl", "boy"]);

// ============================================================================
// 2. WEBRTC PING WIRE PACKET SCHEMA & VALIDATOR (`{ type: "ping", ... }`)
// ============================================================================

function quantize3(n) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Creates a compact WebRTC wire packet (`~165 bytes` JSON) with both `type: "ping"`
 * and `t: "ping"` compatibility for game.js's `conn.on("data")` dispatcher.
 */
function createPingPacket({ epoch, seq, sender, callout, pos, biome, sameWorld, ts }) {
  const def = PING_CALLOUTS[callout] || PING_CALLOUTS.LOOK_HERE;
  const cleanSender = VALID_SENDERS.has(sender) ? sender : "girl";
  const cleanBiome = VALID_BIOMES.has(biome) ? biome : "forest";
  const cleanEpoch = Number.isFinite(epoch) ? Math.max(0, Math.floor(epoch)) : 1;
  const cleanSeq = Number.isFinite(seq) ? Math.max(0, Math.floor(seq)) : 0;
  return {
    type: "ping",
    t: "ping",
    v: 1,
    epoch: cleanEpoch,
    seq: cleanSeq,
    eid: `${cleanSender}:${cleanEpoch}:${cleanSeq}`,
    sender: cleanSender,
    callout: def.id,
    pos: [quantize3(pos[0]), quantize3(pos[1]), quantize3(pos[2])],
    biome: cleanBiome,
    sameWorld: !!sameWorld,
    ts: quantize3(Number.isFinite(ts) ? ts : 0),
  };
}

/**
 * Validates an incoming WebRTC ping packet before applying it to world state.
 */
function validatePingPacket(pkt) {
  if (!pkt || typeof pkt !== "object") return { ok: false, reason: "not_object" };
  if (pkt.type !== "ping" && pkt.t !== "ping") return { ok: false, reason: "wrong_type" };
  if (!VALID_SENDERS.has(pkt.sender)) return { ok: false, reason: "invalid_sender" };
  if (!PING_CALLOUTS[pkt.callout]) return { ok: false, reason: "invalid_callout" };
  if (!Array.isArray(pkt.pos) || pkt.pos.length !== 3) return { ok: false, reason: "invalid_pos" };
  for (let i = 0; i < 3; i++) {
    if (typeof pkt.pos[i] !== "number" || !Number.isFinite(pkt.pos[i]) || Math.abs(pkt.pos[i]) > 5000) {
      return { ok: false, reason: "pos_out_of_bounds" };
    }
  }
  if (typeof pkt.epoch !== "number" || !Number.isFinite(pkt.epoch) || pkt.epoch < 0) {
    return { ok: false, reason: "invalid_epoch" };
  }
  return { ok: true, reason: "ok" };
}

// ============================================================================
// 3. 3D CO-OP PING BEACON MANAGER (FIXED-POOL ZERO-GC UPDATE)
// ============================================================================

class CoopPingManager {
  constructor(maxBeacons = 8, maxPerSender = 2, cooldownSec = 0.45) {
    this.maxBeacons = maxBeacons;
    this.maxPerSender = maxPerSender;
    this.cooldownSec = cooldownSec;
    this.localSeq = 0;
    this.seenEids = new Set();
    this.cooldowns = { girl: 0, boy: 0 };

    // Preallocated fixed beacon pool (mutated in-place during update)
    this.beacons = [];
    for (let i = 0; i < maxBeacons; i++) {
      this.beacons.push({
        active: false,
        id: 0,
        sender: "girl",
        callout: "LOOK_HERE",
        x: 0,
        y: 0,
        z: 0,
        biome: "forest",
        sameWorld: false,
        age: 0,
        lifetime: 5.0,
        pulsePhase: 0,
        syncBeatIndex: -1, // 0="3", 1="2", 2="1", 3="GO!" for SYNC_JUMP
      });
    }
    this._nextBeaconId = 1;
  }

  /**
   * Smart contextual callout selection when player quick-taps RB / Ping key.
   */
  resolveSmartCallout(context) {
    if (!context) return "LOOK_HERE";
    if (context.overTrap || context.fallingDanger || context.lowHearts) return "HELP";
    if (context.nearSyncPad || context.nearTimedSwitch) return "SYNC_JUMP";
    if (context.windWarn || context.nearBarrier || context.atChasmEdge) return "ANCHOR_NOW";
    return "LOOK_HERE";
  }

  _allocateSlot(sender) {
    // Enforce maxPerSender: recycle sender's oldest active beacon if at cap
    let senderCount = 0;
    let oldestSenderSlot = null;
    let oldestAnySlot = null;
    let freeSlot = null;

    for (let i = 0; i < this.maxBeacons; i++) {
      const b = this.beacons[i];
      if (!b.active) {
        if (!freeSlot) freeSlot = b;
        continue;
      }
      if (!oldestAnySlot || b.age > oldestAnySlot.age) oldestAnySlot = b;
      if (b.sender === sender) {
        senderCount++;
        if (!oldestSenderSlot || b.age > oldestSenderSlot.age) oldestSenderSlot = b;
      }
    }
    if (senderCount >= this.maxPerSender && oldestSenderSlot) return oldestSenderSlot;
    return freeSlot || oldestAnySlot;
  }

  /**
   * Spawns a local 3D ping beacon and returns `{ accepted, beacon, packet, chime, pipLabel }`.
   */
  emitLocalPing({ sender, callout, pos, biome = "forest", sameWorld = false, epoch = 1, simTime = 0 }) {
    const cleanSender = VALID_SENDERS.has(sender) ? sender : "girl";
    if (this.cooldowns[cleanSender] > 0) {
      return { accepted: false, reason: "cooldown", remaining: this.cooldowns[cleanSender] };
    }
    const def = PING_CALLOUTS[callout] || PING_CALLOUTS.LOOK_HERE;
    this.cooldowns[cleanSender] = this.cooldownSec;
    this.localSeq++;

    const slot = this._allocateSlot(cleanSender);
    slot.active = true;
    slot.id = this._nextBeaconId++;
    slot.sender = cleanSender;
    slot.callout = def.id;
    slot.x = pos[0];
    slot.y = pos[1];
    slot.z = pos[2];
    slot.biome = VALID_BIOMES.has(biome) ? biome : "forest";
    slot.sameWorld = !!sameWorld;
    slot.age = 0;
    slot.lifetime = def.lifetime;
    slot.pulsePhase = 0;
    slot.syncBeatIndex = def.id === "SYNC_JUMP" ? 0 : -1;

    const packet = createPingPacket({
      epoch,
      seq: this.localSeq,
      sender: cleanSender,
      callout: def.id,
      pos,
      biome: slot.biome,
      sameWorld: slot.sameWorld,
      ts: simTime,
    });
    this.seenEids.add(packet.eid);

    const who = cleanSender === "girl" ? "🎀 Girl" : "⚓ Boy";
    return {
      accepted: true,
      reason: "ok",
      beacon: slot,
      packet,
      chime: def.audioChime,
      pipLabel: `${def.icon} ${who}: ${def.label}`,
    };
  }

  /**
   * Processes a remote WebRTC `{ type: "ping", ... }` packet with epoch & eid deduplication.
   */
  receivePingPacket(pkt, currentEpoch = 1) {
    const check = validatePingPacket(pkt);
    if (!check.ok) return { accepted: false, reason: check.reason };
    if (pkt.epoch < currentEpoch) return { accepted: false, reason: "stale_epoch" };
    if (pkt.eid && this.seenEids.has(pkt.eid)) return { accepted: false, reason: "duplicate_eid" };
    if (pkt.eid) {
      this.seenEids.add(pkt.eid);
      if (this.seenEids.size > 256) {
        // Trim oldest inserted eid to prevent unbounded growth in long sessions
        const first = this.seenEids.values().next().value;
        this.seenEids.delete(first);
      }
    }

    const def = PING_CALLOUTS[pkt.callout];
    const slot = this._allocateSlot(pkt.sender);
    slot.active = true;
    slot.id = this._nextBeaconId++;
    slot.sender = pkt.sender;
    slot.callout = def.id;
    slot.x = pkt.pos[0];
    slot.y = pkt.pos[1];
    slot.z = pkt.pos[2];
    slot.biome = VALID_BIOMES.has(pkt.biome) ? pkt.biome : "forest";
    slot.sameWorld = !!pkt.sameWorld;
    slot.age = 0;
    slot.lifetime = def.lifetime;
    slot.pulsePhase = 0;
    slot.syncBeatIndex = def.id === "SYNC_JUMP" ? 0 : -1;

    const who = pkt.sender === "girl" ? "🎀 Girl" : "⚓ Boy";
    return {
      accepted: true,
      reason: "ok",
      beacon: slot,
      chime: def.audioChime,
      pipLabel: `${def.icon} ${who}: ${def.label}`,
      triggerPip: def.triggersPipPeek && !slot.sameWorld,
      stringPulseColor: def.colorRgb,
    };
  }

  /**
   * Advances all beacon lifetimes, pulse animations, and cooldowns in-place. Zero GC.
   */
  update(dt) {
    if (this.cooldowns.girl > 0) this.cooldowns.girl = Math.max(0, this.cooldowns.girl - dt);
    if (this.cooldowns.boy > 0) this.cooldowns.boy = Math.max(0, this.cooldowns.boy - dt);

    let activeCount = 0;
    for (let i = 0; i < this.maxBeacons; i++) {
      const b = this.beacons[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.lifetime) {
        b.active = false;
        continue;
      }
      const def = PING_CALLOUTS[b.callout];
      b.pulsePhase = (b.age * def.pulseHz) % 1.0;
      if (def.countdownBeatSec) {
        b.syncBeatIndex = Math.min(3, Math.floor(b.age / def.countdownBeatSec));
      }
      activeCount++;
    }
    return activeCount;
  }

  resetForEpoch() {
    this.seenEids.clear();
    this.cooldowns.girl = 0;
    this.cooldowns.boy = 0;
    for (let i = 0; i < this.maxBeacons; i++) this.beacons[i].active = false;
  }
}

// ============================================================================
// 4. SCREEN-EDGE DIRECTIONAL INDICATOR PROJECTION MATH (ZERO-GC)
// ============================================================================

/**
 * Column-major matrix helpers identical to game.js:20-75 for exact projection parity.
 */
function mat4Perspective(fovy, aspect, near, far, out) {
  out = out || new Float32Array(16);
  const f = 1.0 / Math.tan(fovy / 2), nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4LookAt(eye, center, up, out) {
  out = out || new Float32Array(16);
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function mat4Mul(a, b, out) {
  out = out || new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function createProjectionResult() {
  return {
    screenX: 0,
    screenY: 0,
    ndcX: 0,
    ndcY: 0,
    angleRad: 0,
    distanceM: 0,
    scale: 1,
    onScreen: false,
    behindCamera: false,
    crossRealm: false,
    relAheadM: 0,
  };
}

/**
 * Projects a 3D world beacon coordinate `(wx, wy, wz)` through `viewProj` (`proj * view`)
 * into screen pixels `(screenX, screenY)` clamped cleanly to the inset viewport margin
 * when off-screen or behind the camera. Mutates `out` in-place (zero GC).
 */
function projectWorldToScreenIndicator(
  wx, wy, wz,
  viewProj,
  camX, camY, camZ,
  viewportW, viewportH,
  marginPx = 44,
  out = createProjectionResult()
) {
  const m = viewProj;
  const cx = m[0] * wx + m[4] * wy + m[8]  * wz + m[12];
  const cy = m[1] * wx + m[5] * wy + m[9]  * wz + m[13];
  const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
  const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];

  const dist = Math.hypot(wx - camX, wy - camY, wz - camZ);
  out.distanceM = dist;
  out.scale = Math.max(0.68, Math.min(1.25, 14.0 / Math.max(6.0, dist)));
  out.crossRealm = false;
  out.relAheadM = 0;

  const halfW = Math.max(1, viewportW * 0.5);
  const halfH = Math.max(1, viewportH * 0.5);
  const maxNdcX = Math.max(0.1, 1.0 - marginPx / halfW);
  const maxNdcY = Math.max(0.1, 1.0 - marginPx / halfH);

  const behind = cw <= 1e-5;
  out.behindCamera = behind;

  if (!behind) {
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const ndcZ = cz / cw;
    if (
      Math.abs(ndcX) <= maxNdcX &&
      Math.abs(ndcY) <= maxNdcY &&
      ndcZ >= -1.0 && ndcZ <= 1.0
    ) {
      out.onScreen = true;
      out.ndcX = ndcX;
      out.ndcY = ndcY;
      out.screenX = (ndcX * 0.5 + 0.5) * viewportW;
      out.screenY = (0.5 - ndcY * 0.5) * viewportH;
      out.angleRad = Math.PI * 0.5; // Downward pin above on-screen beacon
      return out;
    }

    // In-front but off-screen: intersect ray from NDC origin with safe rect
    out.onScreen = false;
    const ax = Math.abs(ndcX), ay = Math.abs(ndcY);
    const tx = ax > 1e-6 ? maxNdcX / ax : 1e9;
    const ty = ay > 1e-6 ? maxNdcY / ay : 1e9;
    const t = Math.min(tx, ty);
    const clampedX = ndcX * t;
    const clampedY = ndcY * t;
    out.ndcX = clampedX;
    out.ndcY = clampedY;
    out.screenX = (clampedX * 0.5 + 0.5) * viewportW;
    out.screenY = (0.5 - clampedY * 0.5) * viewportH;
    out.angleRad = Math.atan2(-ndcY, ndcX);
    return out;
  }

  // Behind camera (cw <= 0): keep true screen-horizontal sign `cx` so turning left/right
  // always turns toward the target, and bias vertical downward so dead-behind pins to bottom edge!
  out.onScreen = false;
  const dirX = cx;
  const dirY = -Math.max(0.15, Math.abs(cy));
  const ax = Math.abs(dirX), ay = Math.abs(dirY);
  const tx = ax > 1e-6 ? maxNdcX / ax : 1e9;
  const ty = ay > 1e-6 ? maxNdcY / ay : 1e9;
  const t = Math.min(tx, ty);
  const clampedX = dirX * t;
  const clampedY = dirY * t;
  out.ndcX = clampedX;
  out.ndcY = clampedY;
  out.screenX = (clampedX * 0.5 + 0.5) * viewportW;
  out.screenY = (0.5 - clampedY * 0.5) * viewportH;
  out.angleRad = Math.atan2(-dirY, dirX);
  return out;
}

/**
 * Projects a partner ping from the OTHER unseen realm (Sectors 1-11, Girl at x=-140, Boy at x=+140)
 * onto the right/left screen edge with relative progression delta `relAheadM` (along -Z).
 */
function projectCrossRealmIndicator(
  localCharKey, localZ,
  pingZ,
  viewportW, viewportH,
  marginPx = 56,
  out = createProjectionResult()
) {
  // Girl is on Left realm (-140) so Boy's realm is to the RIGHT; Boy sees Girl's realm on the LEFT.
  const isRightEdge = localCharKey === "girl";
  const relAhead = Math.round(localZ - pingZ); // positive = partner ahead toward Summit (-Z)
  const verticalT = Math.max(-0.55, Math.min(0.55, -relAhead / 45.0));

  out.crossRealm = true;
  out.onScreen = false;
  out.behindCamera = false;
  out.relAheadM = relAhead;
  out.distanceM = Math.abs(relAhead);
  out.scale = 1.0;
  out.ndcX = isRightEdge ? 0.92 : -0.92;
  out.ndcY = -verticalT;
  out.screenX = isRightEdge ? (viewportW - marginPx) : marginPx;
  out.screenY = viewportH * 0.5 + verticalT * (viewportH * 0.35);
  out.angleRad = isRightEdge ? 0 : Math.PI;
  return out;
}

// ============================================================================
// 5. DUAL HTML5 GAMEPAD API POLLING ADAPTER (ZERO-GC PER FRAME)
// ============================================================================

// Standard W3C Gamepad button indices (Xbox / DualSense / Switch Pro / Steam Deck)
const GP_BTN = {
  A: 0,      // Jump (Cross / B on Switch)
  B: 1,      // Emote / Pet (Circle / A on Switch)
  X: 2,      // Dash / Anchor (Square / Y on Switch)
  Y: 3,      // Rescue / Tether Pull (Triangle / X on Switch)
  LB: 4,     // Rescue / Tether Pull alt
  RB: 5,     // Ping (tap = Smart Ping, hold + Right Stick = 4-Way Callout Wheel)
  LT: 6,     // Run / Sprint held
  RT: 7,     // Dash / Anchor alt (analog trigger)
  SELECT: 8, // Partner Peek (View / Share / Minus)
  START: 9,  // Pause / HUD Menu Drawer
  L3: 10,    // Solo Swap character
  R3: 11,    // Camera recenter
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
};

function createGamepadSlotState(playerSlot) {
  return {
    playerSlot, // 0 = P1 (Girl), 1 = P2 (Boy)
    connected: false,
    gamepadIndex: -1,
    id: "",
    // Analog movement (deadzone-cleaned, normalized <= 1.0)
    moveX: 0,
    moveZ: 0,
    // Analog right-stick camera orbit delta (radians for this frame)
    camYawDelta: 0,
    camPitchDelta: 0,
    // Held states
    jumpHeld: false,
    actionHeld: false,
    rescueHeld: false,
    emoteOrPetHeld: false,
    runHeld: false,
    peekHeld: false,
    // Rising-edge one-frame triggers
    jumpPressed: false,
    actionPressed: false,
    rescuePressed: false,
    emoteOrPetPressed: false,
    peekPressed: false,
    swapPressed: false,
    menuPressed: false,
    camRecenterPressed: false,
    // Ping quick-tap & 4-way Quick-Callout Wheel state
    pingHeld: false,
    pingHoldTime: 0,
    pingQuickPressed: false,
    pingWheelOpen: false,
    pingWheelIndex: 0, // 0=LOOK_HERE, 1=ANCHOR_NOW, 2=SYNC_JUMP, 3=HELP
    pingWheelCallout: "LOOK_HERE",
    pingWheelCommit: false,
    pingCommittedCallout: null,
  };
}

class DualGamepadAdapter {
  constructor(options = {}) {
    this.deadzone = options.deadzone !== undefined ? options.deadzone : 0.18;
    this.outerSat = options.outerSat !== undefined ? options.outerSat : 0.95;
    this.triggerThresh = options.triggerThresh !== undefined ? options.triggerThresh : 0.45;
    this.camYawSpeed = options.camYawSpeed !== undefined ? options.camYawSpeed : 2.6;
    this.camPitchSpeed = options.camPitchSpeed !== undefined ? options.camPitchSpeed : 1.7;
    this.wheelHoldThreshold = options.wheelHoldThreshold !== undefined ? options.wheelHoldThreshold : 0.22;

    // Preallocated slot assignments & bitmasks (ZERO per-frame allocations)
    this.slotPadIndices = new Int16Array([-1, -1]);
    this.prevMasks = new Uint32Array(2);
    this.currMasks = new Uint32Array(2);
    this._stickScratch = new Float32Array(2);
    this._padLookup = [null, null];

    // Preallocated output state returned by reference every frame
    this.state = {
      connectedCount: 0,
      recommendedCoop2P: false,
      p1: createGamepadSlotState(0),
      p2: createGamepadSlotState(1),
    };
    this._slots = [this.state.p1, this.state.p2];
  }

  /**
   * Radial deadzone with smooth rescaling from [deadzone..outerSat] -> [0..1].
   * Writes into preallocated `this._stickScratch` (zero GC).
   */
  _applyRadialDeadzone(rawX, rawY) {
    const out = this._stickScratch;
    const len = Math.hypot(rawX, rawY);
    if (len <= this.deadzone || !Number.isFinite(len)) {
      out[0] = 0;
      out[1] = 0;
      return out;
    }
    const span = Math.max(0.01, this.outerSat - this.deadzone);
    const norm = Math.min(1.0, (len - this.deadzone) / span);
    const scale = norm / len;
    out[0] = rawX * scale;
    out[1] = rawY * scale;
    return out;
  }

  _readButton(pad, idx) {
    const btns = pad.buttons;
    if (!btns || idx >= btns.length) return false;
    const b = btns[idx];
    if (!b) return false;
    if (typeof b === "number") return b > this.triggerThresh;
    return !!b.pressed || (typeof b.value === "number" && b.value > this.triggerThresh);
  }

  _clearSlot(slot) {
    slot.connected = false;
    slot.gamepadIndex = -1;
    slot.id = "";
    slot.moveX = 0;
    slot.moveZ = 0;
    slot.camYawDelta = 0;
    slot.camPitchDelta = 0;
    slot.jumpHeld = false;
    slot.actionHeld = false;
    slot.rescueHeld = false;
    slot.emoteOrPetHeld = false;
    slot.runHeld = false;
    slot.peekHeld = false;
    slot.jumpPressed = false;
    slot.actionPressed = false;
    slot.rescuePressed = false;
    slot.emoteOrPetPressed = false;
    slot.peekPressed = false;
    slot.swapPressed = false;
    slot.menuPressed = false;
    slot.camRecenterPressed = false;
    slot.pingHeld = false;
    slot.pingHoldTime = 0;
    slot.pingQuickPressed = false;
    slot.pingWheelOpen = false;
    slot.pingWheelCommit = false;
    slot.pingCommittedCallout = null;
  }

  /**
   * Polls `navigator.getGamepads()` (or injected mock array in tests) and updates
   * `this.state.p1` & `this.state.p2` in-place. Zero heap allocations.
   */
  poll(gamepads, dt = 1 / 60) {
    const pads = gamepads || (typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : null);
    const len = pads ? pads.length : 0;

    // 1. Validate existing P1/P2 pad assignments (slot-stable on disconnect!)
    this._padLookup[0] = null;
    this._padLookup[1] = null;
    for (let s = 0; s < 2; s++) {
      const assignedIdx = this.slotPadIndices[s];
      if (assignedIdx >= 0 && assignedIdx < len) {
        const p = pads[assignedIdx];
        if (p && p.connected !== false) {
          this._padLookup[s] = p;
        } else {
          this.slotPadIndices[s] = -1;
          this.prevMasks[s] = 0;
          this._clearSlot(this._slots[s]);
        }
      } else if (assignedIdx >= 0) {
        this.slotPadIndices[s] = -1;
        this.prevMasks[s] = 0;
        this._clearSlot(this._slots[s]);
      }
    }

    // 2. Auto-assign any newly connected gamepads to open P1 -> P2 slots
    for (let i = 0; i < len; i++) {
      const p = pads[i];
      if (!p || p.connected === false) continue;
      if (this.slotPadIndices[0] === i || this.slotPadIndices[1] === i) continue;
      if (this.slotPadIndices[0] === -1) {
        this.slotPadIndices[0] = i;
        this._padLookup[0] = p;
        this.prevMasks[0] = 0;
      } else if (this.slotPadIndices[1] === -1) {
        this.slotPadIndices[1] = i;
        this._padLookup[1] = p;
        this.prevMasks[1] = 0;
      }
    }

    // 3. Read axes & edge-triggered buttons for P1 & P2
    let connectedCount = 0;
    for (let s = 0; s < 2; s++) {
      const pad = this._padLookup[s];
      const slot = this._slots[s];
      if (!pad) {
        slot.connected = false;
        continue;
      }
      connectedCount++;
      slot.connected = true;
      slot.gamepadIndex = this.slotPadIndices[s];
      slot.id = pad.id || "Standard Gamepad";

      // Build compact 16-bit button mask
      let mask = 0;
      for (let b = 0; b < 16; b++) {
        if (this._readButton(pad, b)) mask |= (1 << b);
      }
      const prev = this.prevMasks[s];
      const rising = mask & ~prev;
      const falling = prev & ~mask;
      this.currMasks[s] = mask;
      this.prevMasks[s] = mask;

      // Logical action bits (OR aliases together so X/RT or Y/LB feel seamless)
      const actBit   = (1 << GP_BTN.X) | (1 << GP_BTN.RT);
      const rescBit  = (1 << GP_BTN.Y) | (1 << GP_BTN.LB);
      const jumpBit  = (1 << GP_BTN.A);
      const emoteBit = (1 << GP_BTN.B);
      const pingBit  = (1 << GP_BTN.RB);
      const peekBit  = (1 << GP_BTN.SELECT);

      slot.jumpHeld = (mask & jumpBit) !== 0;
      slot.jumpPressed = (rising & jumpBit) !== 0;

      // Action (X or RT): rising edge when transitioning from neither pressed -> either pressed
      const prevAct = (prev & actBit) !== 0;
      const currAct = (mask & actBit) !== 0;
      slot.actionHeld = currAct;
      slot.actionPressed = currAct && !prevAct;

      // Rescue (Y or LB)
      const prevResc = (prev & rescBit) !== 0;
      const currResc = (mask & rescBit) !== 0;
      slot.rescueHeld = currResc;
      slot.rescuePressed = currResc && !prevResc;

      // Emote / Pet (B)
      slot.emoteOrPetHeld = (mask & emoteBit) !== 0;
      slot.emoteOrPetPressed = (rising & emoteBit) !== 0;

      // Sprint (LT), Partner Peek (Select), Swap (L3), Menu (Start), Recenter (R3)
      slot.runHeld = (mask & (1 << GP_BTN.LT)) !== 0;
      slot.peekHeld = (mask & peekBit) !== 0;
      slot.peekPressed = (rising & peekBit) !== 0;
      slot.swapPressed = (rising & (1 << GP_BTN.L3)) !== 0;
      slot.menuPressed = (rising & (1 << GP_BTN.START)) !== 0;
      slot.camRecenterPressed = (rising & (1 << GP_BTN.R3)) !== 0;

      // Left stick movement + D-pad fallback
      const axes = pad.axes || [];
      const lx = axes.length > 0 ? axes[0] : 0;
      const ly = axes.length > 1 ? axes[1] : 0;
      const ls = this._applyRadialDeadzone(lx, ly);
      let mx = ls[0];
      let mz = ls[1];
      if (mx === 0 && mz === 0) {
        if (mask & (1 << GP_BTN.DPAD_LEFT)) mx -= 1;
        if (mask & (1 << GP_BTN.DPAD_RIGHT)) mx += 1;
        if (mask & (1 << GP_BTN.DPAD_UP)) mz -= 1;
        if (mask & (1 << GP_BTN.DPAD_DOWN)) mz += 1;
        const dlen = Math.hypot(mx, mz);
        if (dlen > 1) { mx /= dlen; mz /= dlen; }
      }
      slot.moveX = mx;
      slot.moveZ = mz;

      // Right stick (either camera orbit OR 4-way Ping Wheel selection while RB is held)
      const rx = axes.length > 2 ? axes[2] : 0;
      const ry = axes.length > 3 ? axes[3] : 0;
      const rs = this._applyRadialDeadzone(rx, ry);

      // Ping RB handling: quick-tap (< wheelHoldThreshold) vs hold wheel
      const pingNow = (mask & pingBit) !== 0;
      const pingReleased = (falling & pingBit) !== 0;
      slot.pingQuickPressed = false;
      slot.pingWheelCommit = false;
      slot.pingCommittedCallout = null;

      if (pingNow) {
        slot.pingHeld = true;
        slot.pingHoldTime += dt;
        if (slot.pingHoldTime >= this.wheelHoldThreshold) {
          slot.pingWheelOpen = true;
          // Select 4-way callout quadrant from Right Stick when deflected
          if (Math.hypot(rs[0], rs[1]) > 0.25) {
            if (Math.abs(rs[1]) >= Math.abs(rs[0])) {
              slot.pingWheelIndex = rs[1] < 0 ? 0 : 2; // Up=LOOK_HERE, Down=SYNC_JUMP
            } else {
              slot.pingWheelIndex = rs[0] > 0 ? 1 : 3; // Right=ANCHOR_NOW, Left=HELP
            }
            slot.pingWheelCallout = PING_CALLOUT_IDS[slot.pingWheelIndex];
          }
        }
      } else if (pingReleased) {
        if (slot.pingWheelOpen) {
          slot.pingWheelCommit = true;
          slot.pingCommittedCallout = slot.pingWheelCallout;
        } else {
          slot.pingQuickPressed = true;
        }
        slot.pingHeld = false;
        slot.pingHoldTime = 0;
        slot.pingWheelOpen = false;
      } else {
        slot.pingHeld = false;
        slot.pingHoldTime = 0;
        slot.pingWheelOpen = false;
      }

      // Suppress camera orbit while choosing a Ping Wheel slice with Right Stick
      if (slot.pingWheelOpen) {
        slot.camYawDelta = 0;
        slot.camPitchDelta = 0;
      } else {
        slot.camYawDelta = rs[0] === 0 ? 0 : (-rs[0] * this.camYawSpeed * dt);
        slot.camPitchDelta = rs[1] === 0 ? 0 : (rs[1] * this.camPitchSpeed * dt);
      }
    }

    this.state.connectedCount = connectedCount;
    this.state.recommendedCoop2P = connectedCount >= 2;
    return this.state;
  }
}

// ============================================================================
// 6. NODE SELF-TEST & ZERO-GC PERFORMANCE BENCHMARK
// ============================================================================

function makeMockGamepad(index, overrides = {}) {
  const buttons = [];
  for (let i = 0; i < 16; i++) buttons.push({ pressed: false, value: 0 });
  if (overrides.pressed) {
    for (const b of overrides.pressed) {
      buttons[b].pressed = true;
      buttons[b].value = 1;
    }
  }
  if (overrides.analog) {
    for (const [b, val] of Object.entries(overrides.analog)) {
      buttons[Number(b)].value = val;
      buttons[Number(b)].pressed = val > 0.5;
    }
  }
  return {
    index,
    id: overrides.id || `Mock Standard Controller #${index}`,
    connected: overrides.connected !== undefined ? overrides.connected : true,
    mapping: "standard",
    axes: overrides.axes || [0, 0, 0, 0],
    buttons,
  };
}

function runSelfTest() {
  const assert = require("assert");
  const { performance } = require("perf_hooks");

  console.log("=== [Pod 3 / Devon] 3D Co-op Ping & Dual Gamepad Module Self-Test ===");

  // --- TEST 1: All 4 Ping Callouts, Audio Chimes & WebRTC Wire Schema ---
  const pingMgr = new CoopPingManager(8, 2, 0.45);
  assert.strictEqual(Object.keys(PING_CALLOUTS).length, 4, "Exactly 4 callouts");
  const labels = PING_CALLOUT_IDS.map((k) => PING_CALLOUTS[k].label);
  assert.deepStrictEqual(labels, ["LOOK HERE", "ANCHOR NOW", "SYNC JUMP", "HELP!"]);

  const emitted = pingMgr.emitLocalPing({
    sender: "girl",
    callout: "SYNC_JUMP",
    pos: [-140.1234, 4.5678, -82.9912],
    biome: "forest",
    sameWorld: false,
    epoch: 3,
    simTime: 42.5,
  });
  assert.strictEqual(emitted.accepted, true);
  assert.strictEqual(emitted.packet.type, "ping");
  assert.strictEqual(emitted.packet.callout, "SYNC_JUMP");
  assert.strictEqual(emitted.packet.epoch, 3);
  assert.deepStrictEqual(emitted.packet.pos, [-140.123, 4.568, -82.991]);
  assert.strictEqual(emitted.chime.length, 4, "SYNC_JUMP has 4-beat 3-2-1-GO audio chime");

  const wireJson = JSON.stringify(emitted.packet);
  assert.ok(wireJson.length < 220, `Wire packet compact (${wireJson.length} B)`);
  const parsed = JSON.parse(wireJson);

  // Remote peer receives packet, dedupes repeat, rejects stale epoch
  const remoteMgr = new CoopPingManager(8, 2, 0.45);
  const rx1 = remoteMgr.receivePingPacket(parsed, 3);
  assert.strictEqual(rx1.accepted, true);
  assert.strictEqual(rx1.triggerPip, true, "Unseen-realm ping auto-triggers PiP Partner Peek");
  const rxDup = remoteMgr.receivePingPacket(parsed, 3);
  assert.strictEqual(rxDup.accepted, false);
  assert.strictEqual(rxDup.reason, "duplicate_eid");
  const rxStale = remoteMgr.receivePingPacket({ ...parsed, eid: "girl:2:99", epoch: 2 }, 3);
  assert.strictEqual(rxStale.accepted, false);
  assert.strictEqual(rxStale.reason, "stale_epoch");

  // Rate limit + maxPerSender=2 slot recycling
  const blocked = pingMgr.emitLocalPing({ sender: "girl", callout: "HELP", pos: [0, 0, 0], epoch: 3 });
  assert.strictEqual(blocked.accepted, false);
  assert.strictEqual(blocked.reason, "cooldown");
  pingMgr.update(0.5);
  pingMgr.emitLocalPing({ sender: "girl", callout: "ANCHOR_NOW", pos: [1, 0, 0], epoch: 3 });
  pingMgr.update(0.5);
  pingMgr.emitLocalPing({ sender: "girl", callout: "HELP", pos: [2, 0, 0], epoch: 3 });
  const girlActive = pingMgr.beacons.filter((b) => b.active && b.sender === "girl");
  assert.strictEqual(girlActive.length, 2, "Per-player cap recycles oldest beacon cleanly");
  console.log(`  [PASS] 4 Co-op Ping callouts, WebRTC packet (${wireJson.length} B), epoch guard & dedup verified.`);

  // --- TEST 2: Screen-Edge Directional Projection Math ---
  const W = 1280, H = 720, M = 44;
  const proj = mat4Perspective(45 * Math.PI / 180, W / H, 0.1, 260.0);
  const view = mat4LookAt([0, 2, 10], [0, 2, 0], [0, 1, 0]);
  const vp = mat4Mul(proj, view);
  const res = createProjectionResult();

  // Case A: Dead center in front
  projectWorldToScreenIndicator(0, 2, -5, vp, 0, 2, 10, W, H, M, res);
  assert.strictEqual(res.onScreen, true);
  assert.strictEqual(res.behindCamera, false);
  assert.ok(Math.abs(res.screenX - W * 0.5) < 1.0 && Math.abs(res.screenY - H * 0.5) < 1.0);

  // Case B: Far off-screen right
  projectWorldToScreenIndicator(40, 2, 0, vp, 0, 2, 10, W, H, M, res);
  assert.strictEqual(res.onScreen, false);
  assert.strictEqual(res.behindCamera, false);
  assert.ok(Math.abs(res.screenX - (W - M)) < 1.0, "Clamped to right safe margin");
  assert.ok(Math.abs(res.angleRad) < 0.1, "Arrow points right (0 rad)");

  // Case C: Far off-screen left
  projectWorldToScreenIndicator(-40, 2, 0, vp, 0, 2, 10, W, H, M, res);
  assert.strictEqual(res.onScreen, false);
  assert.ok(Math.abs(res.screenX - M) < 1.0, "Clamped to left safe margin");
  assert.ok(Math.abs(Math.abs(res.angleRad) - Math.PI) < 0.1, "Arrow points left (pi rad)");

  // Case D: Directly behind camera (no inversion!)
  projectWorldToScreenIndicator(0, 2, 25, vp, 0, 2, 10, W, H, M, res);
  assert.strictEqual(res.onScreen, false);
  assert.strictEqual(res.behindCamera, true);
  assert.ok(Math.abs(res.screenX - W * 0.5) < 1.0, "Dead-behind centered horizontally");
  assert.ok(Math.abs(res.screenY - (H - M)) < 1.0, "Dead-behind pinned cleanly to bottom edge");
  assert.ok(Math.abs(res.angleRad - Math.PI * 0.5) < 0.05, "Arrow points down (+pi/2)");

  // Case E: Behind and to the right (keeps right horizontal sign!)
  projectWorldToScreenIndicator(18, 2, 18, vp, 0, 2, 10, W, H, M, res);
  assert.strictEqual(res.onScreen, false);
  assert.strictEqual(res.behindCamera, true);
  assert.ok(res.screenX > W * 0.75, "Behind-right stays on right side of screen");

  // Case F: Cross-realm unseen partner ping
  projectCrossRealmIndicator("girl", -100, -118, W, H, 56, res);
  assert.strictEqual(res.crossRealm, true);
  assert.strictEqual(res.relAheadM, 18);
  assert.strictEqual(res.screenX, W - 56);
  console.log("  [PASS] 3D->Screen-Edge projection (on-screen, L/R off-screen, behind-camera, cross-realm) verified.");

  // --- TEST 3: Dual HTML5 Gamepad Adapter (Deadzone, All Mappings, P1/P2 Auto-Assign, Zero-GC) ---
  const gp = new DualGamepadAdapter({ deadzone: 0.18 });

  // Sub-deadzone noise must become exact 0
  const padNoise = makeMockGamepad(0, { axes: [0.12, -0.12, 0.09, 0.05] });
  const st0 = gp.poll([padNoise], 1 / 60);
  assert.strictEqual(st0.connectedCount, 1);
  assert.strictEqual(st0.recommendedCoop2P, false);
  assert.strictEqual(st0.p1.moveX, 0);
  assert.strictEqual(st0.p1.moveZ, 0);
  assert.strictEqual(st0.p1.camYawDelta, 0);

  // Full button & dual-controller mapping test
  const pad1 = makeMockGamepad(0, {
    axes: [0.80, -0.40, 0.75, -0.50],
    pressed: [GP_BTN.A, GP_BTN.X, GP_BTN.Y, GP_BTN.B, GP_BTN.SELECT, GP_BTN.RB],
  });
  const pad2 = makeMockGamepad(1, {
    axes: [-1.0, 0.0, 0.0, 0.0],
    pressed: [GP_BTN.LB],
    analog: { [GP_BTN.RT]: 0.85 },
  });
  const st1 = gp.poll([pad1, pad2], 1 / 60);
  assert.strictEqual(st1.connectedCount, 2);
  assert.strictEqual(st1.recommendedCoop2P, true);
  assert.ok(st1.p1.moveX > 0.6 && st1.p1.moveZ < -0.2, "P1 left stick movement");
  assert.ok(st1.p1.camYawDelta < 0 && st1.p1.camPitchDelta < 0, "P1 right stick camera orbit");
  assert.strictEqual(st1.p1.jumpPressed, true, "A = Jump rising edge");
  assert.strictEqual(st1.p1.actionPressed, true, "X = Dash/Anchor rising edge");
  assert.strictEqual(st1.p1.rescuePressed, true, "Y = Rescue rising edge");
  assert.strictEqual(st1.p1.emoteOrPetPressed, true, "B = Emote/Pet rising edge");
  assert.strictEqual(st1.p1.peekHeld, true, "Select = Partner Peek held");
  assert.strictEqual(st1.p2.actionPressed, true, "P2 RT analog trigger = Anchor rising edge");
  assert.strictEqual(st1.p2.rescuePressed, true, "P2 LB = Rescue rising edge");

  // Second frame with same held buttons: rising edges MUST clear, held flags stay true
  const st2 = gp.poll([pad1, pad2], 1 / 60);
  assert.strictEqual(st2, st1, "Zero-GC invariant: state object reused in-place");
  assert.strictEqual(st2.p1.jumpPressed, false, "Holding A does not re-fire jumpPressed");
  assert.strictEqual(st2.p1.jumpHeld, true);

  // Hold RB >= 0.22s + Right Stick Right -> selects ANCHOR_NOW and commits on release!
  const pad1Wheel = makeMockGamepad(0, { axes: [0, 0, 0.9, 0.0], pressed: [GP_BTN.RB] });
  gp.poll([pad1Wheel, pad2], 0.25);
  assert.strictEqual(gp.state.p1.pingWheelOpen, true, "RB held opens Ping Wheel");
  assert.strictEqual(gp.state.p1.pingWheelCallout, "ANCHOR_NOW", "Right Stick Right selects ANCHOR NOW");
  assert.strictEqual(gp.state.p1.camYawDelta, 0, "Camera orbit muted while Ping Wheel open");
  const pad1Release = makeMockGamepad(0, { axes: [0, 0, 0, 0], pressed: [] });
  gp.poll([pad1Release, pad2], 1 / 60);
  assert.strictEqual(gp.state.p1.pingWheelCommit, true, "Releasing RB commits selected callout");
  assert.strictEqual(gp.state.p1.pingCommittedCallout, "ANCHOR_NOW");

  // Quick-tap RB (< 0.22s) fires smart ping
  gp.poll([makeMockGamepad(0, { pressed: [GP_BTN.RB] }), pad2], 0.05);
  gp.poll([makeMockGamepad(0, { pressed: [] }), pad2], 0.05);
  assert.strictEqual(gp.state.p1.pingQuickPressed, true, "Quick-tap RB triggers smart contextual ping");

  // Slot stability: disconnect P1, verify P2 remains in P2 slot (doesn't hijack Girl!)
  gp.poll([null, pad2], 1 / 60);
  assert.strictEqual(gp.state.p1.connected, false);
  assert.strictEqual(gp.state.p2.connected, true);
  assert.strictEqual(gp.state.p2.gamepadIndex, 1);
  console.log("  [PASS] Dual Gamepad API adapter (0.18 deadzone, all bindings, RB Ping Wheel, slot stability) verified.");

  // --- TEST 4: Zero-GC Hot-Loop Microbenchmark (10,000 frames) ---
  const benchPads = [pad1Release, pad2];
  const p1Ref = gp.state.p1;
  const p2Ref = gp.state.p2;
  const resRef = res;
  for (let i = 0; i < 500; i++) {
    gp.poll(benchPads, 1 / 60);
    pingMgr.update(1 / 60);
    projectWorldToScreenIndicator(12, 3, -20, vp, 0, 2, 10, W, H, M, res);
  }
  const ITERS = 10000;
  const t0 = performance.now();
  for (let i = 0; i < ITERS; i++) {
    gp.poll(benchPads, 1 / 60);
    pingMgr.update(1 / 60);
    projectWorldToScreenIndicator(12, 3, -20, vp, 0, 2, 10, W, H, M, res);
  }
  const avgMs = (performance.now() - t0) / ITERS;
  assert.strictEqual(gp.state.p1, p1Ref, "Zero-GC: p1 slot never reallocated");
  assert.strictEqual(gp.state.p2, p2Ref, "Zero-GC: p2 slot never reallocated");
  assert.strictEqual(res, resRef, "Zero-GC: projection result never reallocated");
  assert.ok(avgMs < 0.05, `Expected <0.05ms/frame, got ${avgMs.toFixed(5)}ms/frame`);

  console.log(`  [PASS] Zero-GC Benchmark (${ITERS} frames): ${avgMs.toFixed(5)} ms/frame avg (budget <0.05000 ms)`);
  console.log("=== ALL CO-OP PING & GAMEPAD MODULE SELF-TESTS PASSED ===");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PING_CALLOUT_IDS,
    PING_CALLOUTS,
    GP_BTN,
    createPingPacket,
    validatePingPacket,
    CoopPingManager,
    mat4Perspective,
    mat4LookAt,
    mat4Mul,
    createProjectionResult,
    projectWorldToScreenIndicator,
    projectCrossRealmIndicator,
    DualGamepadAdapter,
  };
}

if (typeof require !== "undefined" && require.main === module) {
  runSelfTest();
}
