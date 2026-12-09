// @ts-check
// Review-only real-chart harness. Parent owns Vite aliases, fixture extraction and runner.
// Required query URLs: ?audio=...&timing=...&analysis=... . No generated chart/clock fallback.
import * as pc from 'playcanvas';
import { createMenu, mountVrButton } from '@aerobeat/menu';
import aqua, { createAquaPopSound } from '@aerobeat/theme-frutiger-aqua';
import { createThemeMusicSignal } from '../../src/index.js';

const query = new URLSearchParams(location.search);
const audio = document.querySelector('#audio');
// Retained source audio has intersample peaks above unity; use ordinary media
// volume headroom for a clean local recording, not altered song bytes/timing.
audio.volume = 0.5;
const status = document.querySelector('#status');
const toggle = document.querySelector('#reactive');
const restart = document.querySelector('#restart');
const state = {
  ready: false, error: null, menu: null, audio, sampler: null, samples: [],
  timing: null, analysis: null, fixture: null, metadata: null, lastSignal: null,
  get enabled() { return toggle.checked; },
  set enabled(value) { toggle.checked = Boolean(value); },
  setEnabled(value) { state.enabled = value; },
  setClean(value) { document.body.classList.toggle('clean', Boolean(value)); },
};
window.__reactiveAqua = state;
let audioUrl;

function assetUrl(name) {
  const value = query.get(name);
  if (!value) throw new Error(`Missing real fixture URL: ${name}`);
  const url = new URL(value, location.href);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`Expected HTTP asset URL: ${name}`);
  return url.href;
}
async function responseAt(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Fixture unavailable (${response.status}): ${url}`);
  return response;
}
function fail(error) {
  state.error = String(error?.message ?? error);
  status.textContent = `Review failed: ${state.error}`;
  audio.pause();
}

try {
  const urls = { audio: assetUrl('audio'), timing: assetUrl('timing'), analysis: assetUrl('analysis') };
  const [timingRecord, analysisRecord, audioResponse] = await Promise.all([
    responseAt(urls.timing).then(response => response.json()),
    responseAt(urls.analysis).then(response => response.json()),
    responseAt(urls.audio),
  ]);
  // Accept the actual package, or its separately extracted canonical timing record.
  const packageRecord = timingRecord.package ?? timingRecord;
  const timing = packageRecord.song?.timing ?? packageRecord.timing ?? packageRecord;
  const analysis = analysisRecord.audioManifest?.musicalAnalysis ?? analysisRecord.musicalAnalysis ?? analysisRecord.analysis ?? analysisRecord;
  if (!Number.isFinite(timing.anchorMs) || !Array.isArray(timing.tempoSegments) ||
      !Array.isArray(timing.stopSegments) || !Array.isArray(timing.timeSignatureSegments)) {
    throw new Error('Fixture lacks actual canonical chart timing');
  }
  if (analysis.schema !== 'bsgen.musical-analysis' || analysis.schemaVersion !== 1 ||
      !Array.isArray(analysis.energy?.bins) || !Array.isArray(analysis.sections)) {
    throw new Error('Fixture lacks retained bsgen musical analysis');
  }
  state.fixture = { urls, packageId: packageRecord.packageId ?? timingRecord.packageId ?? null, songId: packageRecord.song?.songId ?? null };
  state.timing = timing; state.analysis = analysis;
  const sampler = createThemeMusicSignal({ timing, analysis });
  state.sampler = sampler;
  // Decode the genuine retained audio through the browser's media pipeline. Blob MIME
  // permits original BeatSaver .egg filenames without transcoding or modifying bytes.
  const bytes = await audioResponse.arrayBuffer();
  audioUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/ogg' }));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Real audio decode timed out')), 30000);
    function finish(error) {
      clearTimeout(timer);
      audio.removeEventListener('loadeddata', loaded);
      audio.removeEventListener('error', broken);
      if (error) reject(error); else resolve();
    }
    const loaded = () => finish();
    const broken = () => finish(new Error(`Real audio decode failed (${audio.error?.code ?? 'unknown'})`));
    audio.addEventListener('loadeddata', loaded, { once: true });
    audio.addEventListener('error', broken, { once: true });
    audio.src = audioUrl; audio.load();
  });
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) throw new Error('Decoded audio duration unavailable');

  state.metadata = { ...state.fixture, durationSeconds: audio.duration, audioBytes: bytes.byteLength,
    timing, analysisSchema: analysis.schema, energyBins: analysis.energy.bins.length,
    sections: analysis.sections.length, drops: Array.isArray(analysis.drops) ? analysis.drops.length : 0 };
  // One fixture-owned existing audio context feeds both speakers and the recording.
  // This is the host-supplied audio boundary; Aqua never creates or resumes it.
  const soundContext = new AudioContext();
  const songSource = soundContext.createMediaElementSource(audio);
  const mix = soundContext.createGain(), recording = soundContext.createMediaStreamDestination();
  songSource.connect(mix); mix.connect(soundContext.destination); mix.connect(recording);
  const popSound = createAquaPopSound({ audioContext: soundContext, destination: mix,
    getMuted: () => audio.muted, getVolume: () => audio.volume });
  state.audioStream = recording.stream;
  state.sound = { played: 0, attempts: 0 };
  const playPop = () => { state.sound.attempts++; const played = popSound.play(); if (played) state.sound.played++; return played; };
  state.decodeReviewAudio = async (base64) => {
    const decoded = await soundContext.decodeAudioData(Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer);
    let sum = 0, peak = 0, samples = 0;
    for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
      for (const value of decoded.getChannelData(channel)) { sum += value * value; peak = Math.max(peak, Math.abs(value)); samples++; }
    }
    return { duration: decoded.duration, channels: decoded.numberOfChannels, sampleRate: decoded.sampleRate, rms: Math.sqrt(sum / samples), peak };
  };
  state.verifySoundControls = () => {
    const muted = audio.muted, volume = audio.volume;
    audio.muted = true; const mutedResult = playPop();
    audio.muted = false; audio.volume = 0; const zeroResult = playPop();
    audio.volume = volume; audio.muted = muted;
    return { mutedSilent: mutedResult === false, zeroVolumeSilent: zeroResult === false, context: soundContext.state };
  };
  const interactions = [];
  let nextInteraction = 0;
  state.popBubble = () => { const item = interactions[nextInteraction++ % interactions.length]; if (item?.entity.enabled) item.onPop(null); };
  audio.addEventListener('play', () => { void soundContext.resume().catch(fail); });
  let pendingDiscontinuity = true;
  audio.addEventListener('seeking', () => { pendingDiscontinuity = true; });
  const originalUpdate = aqua.environment.update;
  let lastStatusAt = -Infinity;
  const theme = {
    ...aqua,
    environment: {
      ...aqua.environment,
      build(ctx) {
        const originalAdd = ctx.addPoppable;
        ctx.addPoppable = (entity, options) => {
          interactions.push({ entity, onPop: options.onPop });
          return originalAdd(entity, options);
        };
        ctx.playThemePop = playPop;
        return aqua.environment.build(ctx);
      },
      update(ctx, dt) {
        const nowMs = performance.now();
        // The ONLY song clock is this decoded HTMLAudioElement. Menus use the
        // sampler's documented idle behavior while paused; no fake advancing song.
        const positionMs = audio.currentTime * 1000;
        const playing = !audio.paused && !audio.ended && !audio.seeking && audio.readyState >= 2;
        const signalStarted = performance.now();
        const signal = sampler.sample({ positionMs, playing, nowMs, enabled: state.enabled,
          discontinuity: pendingDiscontinuity });
        if (!audio.seeking) pendingDiscontinuity = false;
        ctx.musicSignal = signal;
        state.lastSignal = signal;
        const signalMs = performance.now() - signalStarted;
        // Sample BEFORE the actual owning Aqua environment update, in the same app.
        const themeStarted = performance.now();
        originalUpdate?.call(aqua.environment, ctx, dt);
        state.samples.push({ nowMs, positionMs, playing, enabled: state.enabled, signal,
          signalMs, themeUpdateMs: performance.now() - themeStarted,
          drawCalls: ctx.app.stats.drawCalls.total });
        if (state.samples.length > 6000) state.samples.shift();
        if (nowMs - lastStatusAt >= 250 && !state.error) {
          status.textContent = `${state.enabled ? 'Reactive ON' : 'Reactive OFF'} · ${playing ? 'Playing' : 'Paused / idle'} · ${audio.currentTime.toFixed(2)} / ${audio.duration.toFixed(2)} s · actual chart + retained acoustic analysis`;
          lastStatusAt = nowMs;
        }
      },
    },
  };
  // The shared runtime requires four content slots even when stock UI is disabled.
  // They carry the actual fixture's song name only; no fake song/chart is created.
  const playlist = { name: packageRecord.song?.songName ?? 'Real retained chart', maps: [], cover: null };
  const menu = await createMenu({
    pc, canvas: document.querySelector('#c'), theme,
    content: { playlistOfTheDay: playlist, recommended: [playlist, playlist, playlist] },
    coverUrl: path => path, stockUi: false,
    nativePixelRatio: query.get('dpr') === 'native',
    onXrEntry() {
      // Same first-view render guard as the existing AR fixture. The menu's native
      // entry invokes this synchronously BEFORE requestSession; no XR mocks.
      const app = state.menu.app;
      const priorAuto = app.autoRender, priorNext = app.renderNextFrame;
      let restored = false;
      app.autoRender = false; app.renderNextFrame = false;
      const restore = () => {
        if (restored) return;
        restored = true; clearTimeout(timer);
        app.off('update', waitForViews); app.xr.off('end', restore);
        app.autoRender = priorAuto; app.renderNextFrame = priorNext;
      };
      const waitForViews = () => {
        if (app.xr.active && app.xr.views.list.length) restore();
        else app.renderNextFrame = false;
      };
      const timer = setTimeout(() => {
        restore(); fail(new Error('xr_first_view_timeout'));
        if (app.xr.active) app.xr.end();
      }, 15000);
      app.on('update', waitForViews); app.xr.on('end', restore);
      // Native menu entry releases this on first actual postrender or entry error.
      return restore;
    },
  });
  state.menu = menu;
  window.__menu = menu;
  mountVrButton(menu);
  menu.setHidden(true); // Existing API: same standing world, no target/hand clutter.
  // Turn at the same standing point toward the existing side scenery. North is
  // deliberately empty for menus; do not relocate the shapes for a review video.
  menu.context.camera.setEulerAngles(10, -90, 0);
  const popButton = document.createElement('button'); popButton.textContent = 'Pop bubble';
  document.querySelector('#review-controls').appendChild(popButton);
  popButton.addEventListener('click', state.popBubble);
  restart.disabled = false;
  restart.addEventListener('click', () => { audio.currentTime = 0; void audio.play().catch(fail); });
  document.querySelector('#exit-xr').addEventListener('click', () => { void menu.xr.exit().catch(fail); });
  audio.addEventListener('error', () => fail(new Error(`Audio error ${audio.error?.code ?? 'unknown'}`)));
  state.setClean(query.get('clean') === '1');
  state.ready = true;
  window.__compReady = true;
  window.addEventListener('pagehide', () => {
    audio.pause(); popSound.destroy(); songSource.disconnect(); mix.disconnect(); void soundContext.close(); menu.destroy(); URL.revokeObjectURL(audioUrl);
  }, { once: true });
} catch (error) {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  fail(error);
}
