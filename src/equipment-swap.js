// @ts-check
// thxi4: equipment swap (Retract + Glow, 500 ms) when a hand changes between Flow sabers and Boxing
// gloves, for example at a Mixed Boxing<->Flow cut. Presentation only: the staged equipment poses,
// colliders, judging and the mode cut itself stay instant; this only changes how the two sets look
// for the next ~500 ms of song time.
//
// - The leaving set flashes white, fades and retracts: the saber blade slides into its hilt, then the
//   hilt shrinks into the hand; the glove shrinks into the fist.
// - The arriving set fades in out of the flash and grows: hilt first, then the blade slides out; the
//   glove grows from the fist with a small overshoot.
// - Both modes share one pose root per hand, so the leaving set is drawn relative to that root with
//   the offset it had on its last drawn frame: it keeps its own size and pose and follows the hand.
// - Song time (frame.nowMs) drives progress. A backward or >250 ms step (seek, restart) and every
//   settle (host pause/seek stops the frame loop) land on the exact end state; nothing eases across.
// - The leaving set stays enabled through staging (no per-frame layer remove/re-add) and is hidden when
//   it has gone. Overrides are written after staging and undone at the start of the next staging. Colour and
//   opacity are per-mesh-instance uniform overrides (no material rebuild or shader change), removed
//   when the swap ends. Nothing in the per-frame path allocates.
import * as pc from "playcanvas";

/** Swap length in song milliseconds. */
export const EQUIPMENT_SWAP_MS = 500;
/** A larger song-time step between frames is a seek, not playback: no swap is animated across it. */
export const EQUIPMENT_SWAP_MAX_STEP_MS = 250;
/** The leaving set takes the first 60% of the swap; the arriving set the last 60% (they overlap in the middle). */
const OUT = .6, IN_AT = .4, IN = .6;
/** Approved flow-saber GLB: one node, hilt z 0..-0.18 and blade (material mat/saber_blade) z -0.17..-0.75. */
const HILT_END = .18, BLADE_MATERIAL = "mat/saber_blade";
const ROLES = /** @type {const} */ (["left_wrist", "right_wrist"]);
const KEYS = Object.freeze({
  flow: Object.freeze({ left_wrist: "equipment/flow-saber-v1:left_wrist", right_wrist: "equipment/flow-saber-v1:right_wrist" }),
  boxing: Object.freeze({ left_wrist: "equipment/boxing-glove-v1:left_wrist", right_wrist: "equipment/boxing-glove-v1:right_wrist" })
});
const GLOW_NAMES = Object.freeze({ left_wrist: "equipment-left_wrist-glow", right_wrist: "equipment-right_wrist-glow" });
/** Every uniform the swap may override on a mesh instance; all are removed when it ends. */
export const EQUIPMENT_SWAP_OVERRIDES = Object.freeze(["material_opacity", "material_emissive", "material_diffuse", "uAeroGloveDye", "u_haloGain"]);

/** @param {number} x */ const clamp01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
/** @param {number} x */ const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
/** @param {number} x */ const easeIn = (x) => { const c = clamp01(x); return c * c; };
/** @param {number} x */ const easeOutCubic = (x) => { const c = 1 - clamp01(x); return 1 - c * c * c; };
/** Ends a touch past 1 and settles back: the "pop" as the glove arrives. @param {number} x */
const easeOutBack = (x) => { const c = clamp01(x) - 1, k = 1.2; return 1 + (k + 1) * c * c * c + k * c * c; };
/** Never a zero scale: a singular matrix gives the lit shader NaN normals. @param {number} x */
const atLeast = (x) => (x < .001 ? .001 : x);

/** @typedef {"flow"|"boxing"} SwapMode */
/** @typedef {"left_wrist"|"right_wrist"} SwapRole */
/** A mesh instance whose cached world bounds can be invalidated (PlayCanvas keeps _aabbVer public at runtime). @typedef {{node:import("playcanvas").GraphNode,_aabbVer:number}} SwapMeshInstance */
/** @typedef {{data:unknown}|undefined} SwapParameter */
/** @typedef {{meshInstance:import("playcanvas").MeshInstance,name:string}} SwapMaterialRecord */
/**
 * The renderer pools the swap reads (the AeroPlayCanvasRenderer fields of the same names).
 * @typedef {{equipmentPools:Map<string,import("playcanvas").Entity[]>,equipmentGlbEntities:Map<string,import("playcanvas").Entity>,equipmentPoseRoots:Map<string,import("playcanvas").Entity>,assetMaterials:WeakMap<object,ReadonlyArray<SwapMaterialRecord>>}} SwapPools
 */
/** @typedef {{entity:import("playcanvas").Entity,pos:import("playcanvas").Vec3,rot:import("playcanvas").Quat,scale:import("playcanvas").Vec3,saved:boolean}} SwapSlot */
/** @typedef {{mi:SwapMeshInstance,node:import("playcanvas").GraphNode,pivot:import("playcanvas").GraphNode,touched:boolean}} SwapBlade */
/** @typedef {{mode:SwapMode,glb:import("playcanvas").Entity,records:ReadonlyArray<SwapMaterialRecord>,glbSlot:SwapSlot,glow:import("playcanvas").Entity|null,glowSlot:SwapSlot|null,glowMi:import("playcanvas").MeshInstance|null,blade:SwapBlade|null}} SwapGear */
/**
 * @typedef {{mode:SwapMode|null,active:boolean,from:SwapMode,to:SwapMode,startMs:number,progress:number,pendingRel:boolean,lastStagedMs:number,
 *   hasWorld:boolean,lastWorld:import("playcanvas").Mat4,leaveWorld:import("playcanvas").Mat4,cutRootPos:import("playcanvas").Vec3,rel:import("playcanvas").Mat4,relRot:import("playcanvas").Quat,relScale:number,
 *   gears:{flow:SwapGear|null,boxing:SwapGear|null}}} SwapRoleState
 */
/**
 * @typedef {{durationMs:number,lastNowMs:number,swaps:number,roles:{left_wrist:SwapRoleState,right_wrist:SwapRoleState},
 *   touched:(SwapSlot|null)[],touchedCount:number,blades:(SwapBlade|null)[],bladeCount:number,
 *   inverse:import("playcanvas").Mat4,follow:import("playcanvas").Mat4,rot:import("playcanvas").Quat,pos:import("playcanvas").Vec3,scaleScratch:import("playcanvas").Vec3,
 *   buffers:WeakMap<object,{a:Float32Array,b:Float32Array}>}} EquipmentSwapState
 */

/** @returns {SwapRoleState} */
function createRoleState() {
  return { mode: null, active: false, from: "flow", to: "boxing", startMs: 0, progress: 1, pendingRel: false, lastStagedMs: NaN,
    hasWorld: false, lastWorld: new pc.Mat4(), leaveWorld: new pc.Mat4(), cutRootPos: new pc.Vec3(), rel: new pc.Mat4(), relRot: new pc.Quat(), relScale: 1, gears: { flow: null, boxing: null } };
}
/** Preallocated swap state; frames only write into it. @returns {EquipmentSwapState} */
export function createEquipmentSwapState() {
  return { durationMs: EQUIPMENT_SWAP_MS, lastNowMs: NaN, swaps: 0, roles: { left_wrist: createRoleState(), right_wrist: createRoleState() },
    touched: new Array(16).fill(null), touchedCount: 0, blades: new Array(4).fill(null), bladeCount: 0,
    inverse: new pc.Mat4(), follow: new pc.Mat4(), rot: new pc.Quat(), pos: new pc.Vec3(), scaleScratch: new pc.Vec3(), buffers: new WeakMap() };
}

/** @param {import("playcanvas").Entity} entity @returns {SwapSlot} */
const createSlot = (entity) => ({ entity, pos: new pc.Vec3(), rot: new pc.Quat(), scale: new pc.Vec3(), saved: false });

/**
 * The GLB set for one mode on one hand, found once per pool entity. Null while that set has never been
 * staged as a GLB (primitive fallback): the swap then shows the instant cut.
 * @param {SwapPools} pools @param {SwapRoleState} rs @param {SwapMode} mode @param {SwapRole} role @returns {SwapGear|null}
 */
function gearFor(pools, rs, mode, role) {
  const key = KEYS[mode][role], glb = pools.equipmentGlbEntities.get(key);
  if (!glb) return null;
  let g = rs.gears[mode];
  if (!g || g.glb !== glb) {
    g = rs.gears[mode] = { mode, glb, records: pools.assetMaterials.get(glb) ?? [], glbSlot: createSlot(glb), glow: null, glowSlot: null, glowMi: null, blade: null };
    if (mode === "flow") {
      const records = g.records;
      for (let i = 0; i < records.length; i += 1) {
        const mi = records[i].meshInstance;
        if (mi?.node && (records[i].name === BLADE_MATERIAL || mi.material?.name === BLADE_MATERIAL)) {
          // An empty GraphNode under the blade's own node (never drawn); the blade is drawn through it while retracting.
          const pivot = new pc.GraphNode("equipment-swap-blade-pivot"); mi.node.addChild(pivot);
          g.blade = { mi: /** @type {SwapMeshInstance} */ (/** @type {unknown} */ (mi)), node: mi.node, pivot, touched: false }; break;
        }
      }
    }
  }
  if (mode === "flow" && !g.glow) {
    // The halo is created the first time the saber is staged.
    const entries = pools.equipmentPools.get(key) ?? [];
    for (let i = 0; i < entries.length; i += 1) if (entries[i].name === GLOW_NAMES[role]) {
      g.glow = entries[i]; g.glowSlot = createSlot(entries[i]); g.glowMi = entries[i].render?.meshInstances?.[0] ?? null; break;
    }
  }
  return g;
}

/** Remember an entity's staged local transform before this frame overrides it. @param {EquipmentSwapState} swap @param {SwapSlot} s */
function save(swap, s) {
  if (s.saved || swap.touchedCount >= swap.touched.length) return;
  const e = s.entity; s.saved = true;
  s.pos.copy(e.getLocalPosition()); s.rot.copy(e.getLocalRotation()); s.scale.copy(e.getLocalScale());
  swap.touched[swap.touchedCount++] = s;
}

/**
 * Undo the previous frame's transform overrides: staged transforms back, blades drawn through their own
 * node. Uniform overrides stay until the swap ends. Call before staging.
 * @param {EquipmentSwapState} swap
 */
export function restoreEquipmentSwapFrame(swap) {
  for (let i = swap.touchedCount - 1; i >= 0; i -= 1) {
    const s = /** @type {SwapSlot} */ (swap.touched[i]), e = s.entity;
    e.setLocalPosition(s.pos); e.setLocalRotation(s.rot); e.setLocalScale(s.scale);
    s.saved = false; swap.touched[i] = null;
  }
  swap.touchedCount = 0;
  for (let i = 0; i < swap.bladeCount; i += 1) {
    const b = /** @type {SwapBlade} */ (swap.blades[i]); b.mi.node = b.node; b.mi._aabbVer = -1; b.touched = false; swap.blades[i] = null;
  }
  swap.bladeCount = 0;
}

/** @param {SwapGear|null} g */
function clearGearOverrides(g) {
  if (!g) return;
  for (let i = 0; i < g.records.length; i += 1) for (let n = 0; n < EQUIPMENT_SWAP_OVERRIDES.length; n += 1) g.records[i].meshInstance?.deleteParameter(EQUIPMENT_SWAP_OVERRIDES[n]);
  g.glowMi?.deleteParameter("u_haloGain");
}
/** @param {SwapRoleState} rs */
function endRole(rs) {
  if (rs.active) {
    clearGearOverrides(rs.gears.flow); clearGearOverrides(rs.gears.boxing);
    // The leaving set was kept enabled through staging; hide it (staging re-enables it if it is the staged mode).
    const g = rs.gears[rs.from]; if (g) { g.glb.enabled = false; if (g.glow) g.glow.enabled = false; }
  }
  rs.active = false; rs.progress = 1; rs.pendingRel = false;
}

/**
 * Land every hand on its exact current equipment now and treat the next frame as discontinuous (host
 * pause, seek or restart; renderer dispose). Uniform overrides are removed and staged transforms restored.
 * @param {EquipmentSwapState} swap
 */
export function settleEquipmentSwap(swap) {
  for (const role of ROLES) endRole(swap.roles[role]);
  restoreEquipmentSwapFrame(swap);
  swap.lastNowMs = NaN;
}
/** Forget everything (the renderer destroyed its equipment pools). @param {EquipmentSwapState} swap */
export function resetEquipmentSwapState(swap) {
  for (const role of ROLES) { const rs = swap.roles[role]; rs.active = false; rs.progress = 1; rs.pendingRel = false; rs.mode = null; rs.hasWorld = false; rs.lastStagedMs = NaN; rs.gears.flow = null; rs.gears.boxing = null; }
  swap.touched.fill(null); swap.touchedCount = 0; swap.blades.fill(null); swap.bladeCount = 0; swap.lastNowMs = NaN;
}

/**
 * Advance by song time, before staging. A hand whose staged mode differs from its last staged mode
 * starts a swap, unless the song-time step is a seek/restart (backward or > 250 ms), zero (held or
 * paused redraw) or unknown (standalone staging), which all land exactly. An equal timestamp mid-swap holds.
 * @param {EquipmentSwapState} swap @param {ReadonlyMap<string,{mode:string}>} accepted @param {number} nowMs
 */
export function advanceEquipmentSwap(swap, accepted, nowMs) {
  const step = nowMs - swap.lastNowMs; swap.lastNowMs = nowMs;
  const continuous = Number.isFinite(step) && step >= 0 && step <= EQUIPMENT_SWAP_MAX_STEP_MS;
  for (let i = 0; i < ROLES.length; i += 1) {
    const role = ROLES[i], rs = swap.roles[role], record = accepted.get(role);
    if (!continuous) endRole(rs);
    const mode = record?.mode === "flow" ? "flow" : record?.mode === "boxing" ? "boxing" : null;
    if (mode) {
      // The leaving set must have been drawn just before (not before a long equipment gap) to be animated out.
      const recent = nowMs - rs.lastStagedMs <= EQUIPMENT_SWAP_MAX_STEP_MS;
      // Song time must advance on the cut frame: a mode change on a held or paused redraw (same song time) lands exactly.
      if (continuous && step > 0 && recent && rs.mode !== null && rs.mode !== mode && rs.hasWorld) {
        if (rs.active) endRole(rs);
        rs.active = true; rs.from = rs.mode; rs.to = mode; rs.startMs = nowMs - step; rs.pendingRel = true; swap.swaps += 1;
      }
      rs.mode = mode; rs.lastStagedMs = nowMs;
    }
    if (rs.active) { rs.progress = clamp01((nowMs - rs.startMs) / swap.durationMs); if (rs.progress >= 1) endRole(rs); }
  }
}

/**
 * The mode whose set is still leaving on this hand (drawn by the swap, not staged), else null. Readers of
 * the staged equipment (diagnostics, the XR ray origin) skip it.
 * @param {EquipmentSwapState} swap @param {string} role @returns {SwapMode|null}
 */
export function equipmentSwapLeavingMode(swap, role) { const rs = role === "left_wrist" ? swap.roles.left_wrist : role === "right_wrist" ? swap.roles.right_wrist : null; return rs && rs.active && rs.progress < OUT ? rs.from : null; }

/**
 * Before staging's cleanup: keep each still-leaving set enabled (in `used`), so it is never removed from
 * and re-added to its layers frame by frame. Only for hands staged this frame.
 * @param {EquipmentSwapState} swap @param {SwapPools} pools @param {ReadonlyMap<string,{mode:string}>} accepted @param {Set<import("playcanvas").Entity>} used
 */
export function keepEquipmentSwapLeaving(swap, pools, accepted, used) {
  for (let i = 0; i < ROLES.length; i += 1) {
    const role = ROLES[i], rs = swap.roles[role];
    if (!rs.active || rs.progress >= OUT || !accepted.get(role)) continue;
    const g = gearFor(pools, rs, rs.from, role); if (!g || !g.glb.enabled) continue;
    used.add(g.glb); if (g.glow?.enabled) used.add(g.glow);
  }
}

/**
 * A direct child of the wrist root: its staged local transform, scaled by k about the root (position
 * too when scalePosition), then, for the leaving set, carried by this frame's follow offset `rel` (followLeaving).
 * @param {EquipmentSwapState} swap @param {SwapRoleState} rs @param {SwapSlot} s @param {number} k @param {boolean} scalePosition @param {boolean} leaving
 */
function placeChild(swap, rs, s, k, scalePosition, leaving) {
  save(swap, s);
  const pos = swap.pos.copy(s.pos); if (scalePosition) pos.mulScalar(k);
  let m = atLeast(k);
  if (leaving) { rs.rel.transformPoint(pos, pos); swap.rot.mul2(rs.relRot, s.rot); s.entity.setLocalRotation(swap.rot); m *= rs.relScale; }
  else s.entity.setLocalRotation(s.rot);
  s.entity.setLocalPosition(pos);
  s.entity.setLocalScale(s.scale.x * m, s.scale.y * m, s.scale.z * m);
}
/** Draw the blade at length k (1 as staged), anchored at the hilt end, for this frame only. @param {EquipmentSwapState} swap @param {SwapBlade} b @param {number} k */
function bladeLength(swap, b, k) {
  if (!b.touched && swap.bladeCount < swap.blades.length) { b.touched = true; b.mi.node = b.pivot; b.mi._aabbVer = -1; swap.blades[swap.bladeCount++] = b; }
  b.pivot.setLocalPosition(0, 0, -HILT_END * (1 - k)); b.pivot.setLocalScale(1, 1, k);
}
/**
 * Retract: blade length s (hilt unchanged), hilt and whole saber scale h toward the hand. The halo covers
 * only the remaining blade.
 * @param {EquipmentSwapState} swap @param {SwapRoleState} rs @param {SwapGear} g @param {number} s @param {number} h @param {boolean} leaving
 */
function retractSaber(swap, rs, g, s, h, leaving) {
  const hs = atLeast(h), bs = atLeast(s);
  if (g.blade) { placeChild(swap, rs, g.glbSlot, hs, true, leaving); bladeLength(swap, g.blade, bs); }
  else placeChild(swap, rs, g.glbSlot, Math.min(bs, hs), true, leaving);
  const gs = g.glowSlot;
  if (gs && g.glow?.enabled) {
    save(swap, gs);
    // The halo cylinder lies along pose-local +X (staged middle 0.48, length 0.60, starting at the hilt end).
    const start = (gs.pos.x - gs.scale.y / 2) * hs, length = atLeast(gs.scale.y * bs * hs);
    const pos = swap.pos.set(start + length / 2, gs.pos.y * hs, gs.pos.z * hs);
    let m = 1;
    if (leaving) { rs.rel.transformPoint(pos, pos); swap.rot.mul2(rs.relRot, gs.rot); gs.entity.setLocalRotation(swap.rot); m = rs.relScale; }
    gs.entity.setLocalPosition(pos);
    gs.entity.setLocalScale(atLeast(gs.scale.x * hs) * m, length * m, atLeast(gs.scale.z * hs) * m);
  }
}
/**
 * Glow: flash toward white (flash 0..1) and fade (opacity 0..1); 0,1 is exactly as staged. Saber parts
 * flash through emissive, the glove through its lit colour and dye. Uniform overrides only.
 * @param {EquipmentSwapState} swap @param {SwapGear} g @param {number} flash @param {number} opacity @param {number} haloLength
 */
function tint(swap, g, flash, opacity, haloLength) {
  const records = g.records;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i], mi = record.meshInstance, mat = mi?.material;
    if (!(mat instanceof pc.StandardMaterial)) continue;
    let buf = swap.buffers.get(record);
    if (!buf) { buf = { a: new Float32Array(3), b: new Float32Array(3) }; swap.buffers.set(record, buf); }
    mi.setParameter("material_opacity", mat.opacity * opacity);
    if (g.mode === "boxing") {
      const d = mat.diffuse, gain = 1 + 2.5 * flash;
      buf.a[0] = Math.pow(d.r, 2.2) * gain; buf.a[1] = Math.pow(d.g, 2.2) * gain; buf.a[2] = Math.pow(d.b, 2.2) * gain;
      mi.setParameter("material_diffuse", buf.a);
      const dye = /** @type {SwapParameter} */ (mat.getParameter("uAeroGloveDye"))?.data;
      if (dye instanceof Float32Array) { for (let c = 0; c < 3; c += 1) buf.b[c] = dye[c] + (1 - dye[c]) * flash; mi.setParameter("uAeroGloveDye", buf.b); }
    } else {
      const e = mat.emissive, gain = 1 + flash;
      buf.a[0] = (Math.pow(e.r, 2.2) * (1 - flash) + flash) * gain; buf.a[1] = (Math.pow(e.g, 2.2) * (1 - flash) + flash) * gain; buf.a[2] = (Math.pow(e.b, 2.2) * (1 - flash) + flash) * gain;
      mi.setParameter("material_emissive", buf.a);
    }
  }
  if (g.glowMi) {
    const base = /** @type {SwapParameter} */ (g.glowMi.material?.getParameter("u_haloGain"))?.data;
    g.glowMi.setParameter("u_haloGain", Math.min(1, Math.max(0, (typeof base === "number" ? base : .42) * haloLength * opacity * (1 + 1.4 * flash))));
  }
}

/**
 * The leaving set's offset from the root for this frame. It keeps its own last drawn world rotation and
 * scale and follows only the wrist position (the root's movement since the cut frame). The shared root's
 * rotation is never applied to it: the arriving mode's root orientation (the Boxing grip turn, or one
 * that settles a frame after the cut) would otherwise swing the leaving set around the wrist.
 * @param {EquipmentSwapState} swap @param {SwapRoleState} rs @param {import("playcanvas").Entity} root
 */
function followLeaving(swap, rs, root) {
  const world = root.getWorldTransform(), f = swap.follow.copy(rs.leaveWorld).data, w = world.data;
  f[12] += w[12] - rs.cutRootPos.x; f[13] += w[13] - rs.cutRootPos.y; f[14] += w[14] - rs.cutRootPos.z;
  swap.inverse.copy(world).invert(); rs.rel.mul2(swap.inverse, swap.follow);
  rs.relRot.setFromMat4(rs.rel); rs.relScale = Math.abs(rs.rel.getScale(swap.scaleScratch).x) || 1;
}

/**
 * After staging: draw each swapping hand's leaving set (u 0 shown → 1 gone) and arriving set (v 0 not
 * yet there → 1 as staged), then remember each staged root's world transform for the next cut.
 * @param {EquipmentSwapState} swap @param {SwapPools} pools @param {ReadonlyMap<string,{mode:string}>} accepted
 */
export function applyEquipmentSwap(swap, pools, accepted) {
  for (let i = 0; i < ROLES.length; i += 1) {
    const role = ROLES[i], rs = swap.roles[role], root = pools.equipmentPoseRoots.get(role);
    const staged = Boolean(root?.enabled && accepted.get(role));
    if (rs.active && root && staged) {
      const leaving = gearFor(pools, rs, rs.from, role), arriving = gearFor(pools, rs, rs.to, role);
      if (!leaving || !arriving || !arriving.glb.enabled) endRole(rs);
      else {
        if (rs.pendingRel) {
          // Cut frame: the leaving set starts at its last drawn world pose; from here it follows the wrist position.
          rs.leaveWorld.copy(rs.lastWorld); root.getWorldTransform().getTranslation(rs.cutRootPos); rs.pendingRel = false;
        }
        followLeaving(swap, rs, root);
        const p = rs.progress, u = clamp01(p / OUT), v = clamp01((p - IN_AT) / IN);
        if (u < 1 && leaving.glb.enabled) {
          const flash = smooth(u / .5), opacity = 1 - smooth((u - .35) / .65);
          if (leaving.mode === "flow") { const s = 1 - smooth(u / .7), h = 1 - smooth((u - .6) / .4); retractSaber(swap, rs, leaving, s, h, true); tint(swap, leaving, flash, opacity, Math.min(s, h)); }
          else { placeChild(swap, rs, leaving.glbSlot, 1 - easeIn(u), true, true); tint(swap, leaving, flash, opacity, 1); }
        }
        const flash = 1 - smooth((v - .25) / .75), opacity = smooth(v / .6);
        if (arriving.mode === "flow") { const s = easeOutCubic((v - .2) / .8), h = smooth(v / .35); retractSaber(swap, rs, arriving, s, h, false); tint(swap, arriving, flash, opacity, Math.min(s, h)); }
        else { placeChild(swap, rs, arriving.glbSlot, easeOutBack(v), true, false); tint(swap, arriving, flash, opacity, 1); }
      }
    }
    if (root && staged) { rs.lastWorld.copy(root.getWorldTransform()); rs.hasWorld = true; }
  }
}

/** Diagnostics for describe(). @param {EquipmentSwapState} swap */
export function describeEquipmentSwap(swap) {
  const l = swap.roles.left_wrist, r = swap.roles.right_wrist;
  return Object.freeze({ durationMs: swap.durationMs, swaps: swap.swaps,
    left: Object.freeze({ active: l.active, from: l.active ? l.from : null, to: l.active ? l.to : null, progress: l.progress }),
    right: Object.freeze({ active: r.active, from: r.active ? r.from : null, to: r.active ? r.to : null, progress: r.progress }) });
}
