#!/usr/bin/env node
// Export genuine recorded ghost frames to a static JSON fixture for renderer test pages.
// Decoding uses the assembly's own parsers and ghost sources (no reimplementation):
//   XR  (.abxc.gz)  -> parseXrCapture        -> createXrGhostSource
//   camera (.jsonl.gz) -> parsePlayMovementFile -> createWebcamGhostSource
// Usage: node scripts/export-ghost-recording-frames.mjs <input> <output> [startMs] [durationMs]
// Default window: the first 12 s run where every 30 fps sample is a valid frame
// (falls back to the densest 12 s window if no fully valid run exists).
// Env: AEROBEAT_ASSEMBLY_ROOT (default ../.ghosts-runtime-candidate relative to this repo).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { normalizeGhostFrame } from "../src/ghost-actor.js";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assembly = path.resolve(process.env.AEROBEAT_ASSEMBLY_ROOT ?? path.join(repo, "..", ".ghosts-runtime-candidate"));
const load = rel => import(pathToFileURL(path.join(assembly, rel)).href);

const [input, output, startArg, durationArg] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: export-ghost-recording-frames.mjs <input .abxc.gz|.jsonl.gz> <output.json> [startMs] [durationMs]");
  process.exit(2);
}
const FPS = 30, STEP = 1000 / FPS;
const durationMs = durationArg != null ? Number(durationArg) : 12000;
if (!(durationMs > 0)) throw new Error("durationMs must be positive");

const { parseXrCapture } = await load("src/xr-capture-replay.js");
const { parsePlayMovementFile } = await load("src/play-movement-replay.js");
const { createXrGhostSource, createWebcamGhostSource } = await load("src/ghost-playback.js");

const bytes = await readFile(input);
const sha256 = createHash("sha256").update(bytes).digest("hex");
let inputKind, mode, endMs, makeSource;
if (input.endsWith(".abxc.gz") || input.endsWith(".abxc")) {
  const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
  if (raw.byteLength > 64 * 1024 * 1024) throw new Error("XR recording exceeds 64 MiB decoded limit");
  const capture = await parseXrCapture(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const h = capture.header;
  if (h.inputKind !== "xr" || h.purpose !== "play" || h.complete !== true) throw new Error("Not a complete XR Play capture");
  inputKind = "xr"; mode = h.map?.mode;
  const rows = h.tables.xr.rows;
  endMs = rows ? capture.xr(rows - 1, "songMs") : 0;
  makeSource = () => createXrGhostSource(capture);
} else {
  // Node has no IndexedDB/OPFS/Web Locks; the genuine parser accepts an injected
  // store, so keep its validated rows in memory instead (same append/read contract).
  const createStore = () => {
    const tables = new Map();
    return { ready: Promise.resolve(),
      append(table, row) { if (!tables.has(table)) tables.set(table, []); return tables.get(table).push(row) - 1; },
      async flush() {}, async dispose() { tables.clear(); },
      async readRows(table, start, count) { return (tables.get(table) ?? []).slice(start, start + count); } };
  };
  const capture = await parsePlayMovementFile(new Blob([bytes]), { createStore });
  if (capture.run?.purpose !== "play") throw new Error("Not a camera Play capture");
  inputKind = "camera"; mode = capture.movement?.metadata?.configuration?.selectedVariant?.mode;
  const ticks = capture.readRows ? capture.getCounts().ticks : capture.movement.ticks.length;
  const lastTick = capture.readRows ? (await capture.readRows("ticks", ticks - 1, 1))[0] : capture.movement.ticks.at(-1);
  endMs = lastTick ? lastTick[2] * 1000 : 0;
  makeSource = () => createWebcamGhostSource(capture);
}

const round = v => typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v;
// Quaternions stay at full precision: the contract requires |q|^2 within 1e-12 of 1.
const isQuat = v => v && typeof v === "object" && ["x", "y", "z", "w"].every(k => typeof v[k] === "number") && Object.keys(v).length === 4;
const roundDeep = v => Array.isArray(v) ? v.map(roundDeep)
  : isQuat(v) ? { ...v }
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, roundDeep(x)])) : round(v);
const validFrame = f => { if (!f || f.mode !== mode) return false; try { normalizeGhostFrame(f); return true; } catch { return false; } };

async function sampleRange(from, to) {
  const source = await makeSource(), out = [];
  for (let i = 0; ; i++) {
    const songMs = from + i * STEP;
    if (songMs > to + 1e-6) break;
    out.push({ songMs, frame: (await source.sample(songMs)) ?? null });
  }
  return out;
}

let startMs;
if (startArg != null) startMs = Number(startArg);
else {
  // Candidate windows start every second. Rank: most valid samples (ideally all), then
  // windows where the recorded head actually moves (axis range >= 0.03 WU), then the
  // most recorded wrist travel, so the fixture shows real motion rather than a rest pose.
  const all = await sampleRange(0, endMs), need = Math.round(durationMs / STEP);
  const ok = all.map(s => validFrame(s.frame));
  const stride = Math.round(1000 / STEP);
  let bestIdx = 0, bestCount = -1, best = [-1, -1, -1];
  for (let s = 0; s + need <= all.length; s += stride) {
    let count = 0, travel = 0, prev = null; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = s; i < s + need; i++) {
      if (!ok[i]) { prev = null; continue; }
      const f = all[i].frame; count++;
      ["x", "y", "z"].forEach((a, k) => { lo[k] = Math.min(lo[k], f.head[a]); hi[k] = Math.max(hi[k], f.head[a]); });
      if (prev) travel += f.equipmentPoses.reduce((sum, p, k) => { const q = prev.equipmentPoses[k].anchor;
        return sum + Math.hypot(p.anchor.x - q.x, p.anchor.y - q.y, p.anchor.z - q.z); }, 0);
      prev = f;
    }
    const headMoves = Math.max(...hi.map((h, k) => h - lo[k])) >= 0.03 ? 1 : 0, score = [count, headMoves, travel];
    const k = score.findIndex((v, j) => v !== best[j]);
    if (k >= 0 && score[k] > best[k]) {
      best = score; bestCount = count; bestIdx = s;
    }
  }
  startMs = all[bestIdx]?.songMs ?? 0;
  if (bestCount < need) console.warn(`No fully valid ${durationMs}ms run; using densest window (${bestCount}/${need} valid)`);
}
if (!Number.isFinite(startMs) || startMs < 0) throw new Error("startMs must be a non-negative number");

const sampled = await sampleRange(startMs, startMs + durationMs - STEP / 2);
const frames = sampled.map(({ songMs, frame }) => {
  if (frame && frame.mode !== mode) throw new Error(`Frame mode ${frame.mode} != recording mode ${mode}`);
  const rounded = frame ? roundDeep(frame) : null;
  if (rounded) normalizeGhostFrame(rounded); // must not throw after rounding
  return { songMs: round(songMs), frame: rounded };
});

const doc = { source: { file: path.relative(assembly, path.resolve(input)).startsWith("..") ? path.resolve(input) : path.relative(assembly, path.resolve(input)), sha256, inputKind, mode }, fps: FPS, frames };
await mkdir(path.dirname(path.resolve(output)), { recursive: true });
const json = JSON.stringify(doc);
await writeFile(output, json);

// Summary so a reviewer can confirm genuine motion.
const valid = frames.filter(f => f.frame);
const range = (get) => { const v = valid.map(get).filter(Number.isFinite); return v.length ? [Math.min(...v), Math.max(...v)].map(x => +x.toFixed(3)) : null; };
const axes = (label, get) => Object.fromEntries(["x", "y", "z"].map(a => [`${label}.${a}`, range(f => get(f)?.[a])]));
const roleAnchor = role => f => f.frame.equipmentPoses.find(p => p.role === role)?.anchor;
console.log(JSON.stringify({
  output, bytes: json.length, recordingEndMs: +endMs.toFixed(1), inputKind, mode, sha256,
  frames: frames.length, validFrames: valid.length,
  timeRangeMs: [frames[0]?.songMs, frames.at(-1)?.songMs],
  validTimeRangeMs: valid.length ? [valid[0].songMs, valid.at(-1).songMs] : null,
  opacity: range(f => f.frame.opacity), hasRig: valid.some(f => f.frame.rig), stance: valid.find(f => f.frame.stance)?.frame.stance ?? null,
  motion: { ...axes("head", f => f.frame.head), ...axes("left_wrist", roleAnchor("left_wrist")), ...axes("right_wrist", roleAnchor("right_wrist")) }
}, null, 1));
