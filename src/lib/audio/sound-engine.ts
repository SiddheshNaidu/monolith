import type {
  IntroAudioCue,
  SoundEngineConfig,
  SoundEngineController,
} from '@/lib/audio/types';

export const DEFAULT_SOUND_CONFIG: SoundEngineConfig = {
  masterGainEnabled: 0.68,
  highPassHz: 45,
  highPassQ: 0.7,
  compressorThreshold: -12,
  compressorKnee: 10,
  compressorRatio: 6,
  compressorAttack: 0.003,
  compressorRelease: 0.14,
  hoverCooldownMs: 65,
  scrollCooldownMs: 165,
  hoverPeakGain: 0.06,
  scrollPeakGain: 0.052,
};

const MIN_EXP_GAIN = 0.0001;

type AudioContextConstructor = new () => AudioContext;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: AudioContextConstructor;
}

interface DroneNodes {
  readonly subOsc: OscillatorNode;
  readonly harmonicOsc: OscillatorNode;
  readonly gritOsc: OscillatorNode;
  readonly lfoOsc: OscillatorNode;
  readonly lfoFilterDepth: GainNode;
  readonly lfoGainDepth: GainNode;
  readonly chopGain: GainNode;
  readonly harmonicGain: GainNode;
  readonly gritGain: GainNode;
  readonly windSource: AudioBufferSourceNode;
  readonly windFilter: BiquadFilterNode;
  readonly windGain: GainNode;
  readonly filter: BiquadFilterNode;
  readonly output: GainNode;
}

interface MorphSweepNodes {
  readonly toneOsc: OscillatorNode;
  readonly noiseSource: AudioBufferSourceNode;
  readonly filter: BiquadFilterNode;
  readonly toneGain: GainNode;
  readonly output: GainNode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.AudioContext === 'function') {
    return window.AudioContext;
  }
  const webkit = (window as WindowWithWebkitAudio).webkitAudioContext;
  return typeof webkit === 'function' ? webkit : null;
}

/**
 * Deterministic-seed PRNG (Mulberry32) so synthesized noise buffers stay
 * consistent, dry, and zero-allocation after initialization.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
  seed: number,
): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  const rand = createSeededRandom(seed);

  for (let i = 0; i < sampleCount; i += 1) {
    channel[i] = rand() * 2 - 1;
  }

  return buffer;
}

/**
 * Pure procedural Web Audio API synthesizer.
 * Sonic profile: dry, physical, tactile (Leica shutter / mechanical relays /
 * damped metallic lock chimes). Zero external audio assets.
 *
 * Master signal chain:
 * Voices -> HighPass(45Hz, Q 0.7) -> Compressor(-14, 12, 8, 3ms, 140ms)
 *        -> MasterGain(<= 0.22 enabled, 0 muted) -> destination
 */
export function createSoundEngine(
  config: SoundEngineConfig = DEFAULT_SOUND_CONFIG,
): SoundEngineController {
  let ctx: AudioContext | null = null;
  let highPass: BiquadFilterNode | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let masterGain: GainNode | null = null;
  let shortNoiseBuffer: AudioBuffer | null = null;
  let longNoiseBuffer: AudioBuffer | null = null;
  let drone: DroneNodes | null = null;
  let morphSweep: MorphSweepNodes | null = null;
  let morphIdleTimer: number | null = null;

  let enabled = false;
  let suspended = false;
  let disposed = false;
  let lastHoverMs = -Infinity;
  let lastScrollMs = -Infinity;
  let lastMorphLockMs = -Infinity;
  const activeTimers = new Set<number>();

  const ensureContext = (): AudioContext | null => {
    if (disposed) return null;
    if (ctx) return ctx;

    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;

    const nextCtx = new Ctor();
    const nextHighPass = nextCtx.createBiquadFilter();
    nextHighPass.type = 'highpass';
    nextHighPass.frequency.value = config.highPassHz;
    nextHighPass.Q.value = config.highPassQ;

    const nextCompressor = nextCtx.createDynamicsCompressor();
    nextCompressor.threshold.value = config.compressorThreshold;
    nextCompressor.knee.value = config.compressorKnee;
    nextCompressor.ratio.value = config.compressorRatio;
    nextCompressor.attack.value = config.compressorAttack;
    nextCompressor.release.value = config.compressorRelease;

    const nextMaster = nextCtx.createGain();
    nextMaster.gain.value = enabled ? config.masterGainEnabled : 0;

    nextHighPass.connect(nextCompressor);
    nextCompressor.connect(nextMaster);
    nextMaster.connect(nextCtx.destination);

    shortNoiseBuffer = buildNoiseBuffer(nextCtx, 0.2, 0x51a7c3);
    longNoiseBuffer = buildNoiseBuffer(nextCtx, 1.0, 0x9b4f12);

    ctx = nextCtx;
    highPass = nextHighPass;
    compressor = nextCompressor;
    masterGain = nextMaster;
    return ctx;
  };

  const canPlay = (): boolean => {
    return (
      !disposed &&
      enabled &&
      !suspended &&
      ctx !== null &&
      highPass !== null &&
      ctx.state === 'running'
    );
  };

  const applyMasterGain = (target: number, rampSec: number): void => {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const safeTarget = clamp(target, 0, Math.max(0.22, config.masterGainEnabled));
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(safeTarget, now + rampSec);
  };

  const syncContextState = (): void => {
    if (!ctx || disposed) return;
    if (!enabled || suspended) {
      if (ctx.state === 'running') {
        void ctx.suspend().catch(() => {
          // Ignore browsers blocking suspend transitions
        });
      }
      return;
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore resume rejection if gesture token expired
      });
    }
  };

  const scheduleNoiseBurst = (
    audioCtx: AudioContext,
    destination: AudioNode,
    buffer: AudioBuffer,
    startTime: number,
    durationSec: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    peakGain: number,
    attackSec = 0.002,
    offsetSec = 0,
  ): void => {
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    if (endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        startTime + durationSec,
      );
    }

    const gain = audioCtx.createGain();
    const safePeak = Math.max(MIN_EXP_GAIN, peakGain);
    gain.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(safePeak, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(
      MIN_EXP_GAIN,
      startTime + durationSec,
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    const maxOffset = Math.max(0, buffer.duration - durationSec - 0.005);
    const safeOffset = clamp(offsetSec, 0, maxOffset);
    source.start(startTime, safeOffset, durationSec + 0.01);
    source.stop(startTime + durationSec + 0.02);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  };

  const scheduleTone = (
    audioCtx: AudioContext,
    destination: AudioNode,
    type: OscillatorType,
    startTime: number,
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    attackSec = 0.003,
  ): void => {
    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + durationSec,
      );
    }

    const gain = audioCtx.createGain();
    const safePeak = Math.max(MIN_EXP_GAIN, peakGain);
    gain.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
    gain.gain.linearRampToValueAtTime(safePeak, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(
      MIN_EXP_GAIN,
      startTime + durationSec,
    );

    osc.connect(gain);
    gain.connect(destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  };

  const ensureDrone = (audioCtx: AudioContext, bus: AudioNode): DroneNodes => {
    if (drone) return drone;

    const subOsc = audioCtx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 55;

    const harmonicOsc = audioCtx.createOscillator();
    harmonicOsc.type = 'triangle';
    harmonicOsc.frequency.value = 110;

    const gritOsc = audioCtx.createOscillator();
    gritOsc.type = 'sawtooth';
    gritOsc.frequency.value = 165;

    const harmonicGain = audioCtx.createGain();
    harmonicGain.gain.value = 0.45;

    const gritGain = audioCtx.createGain();
    gritGain.gain.value = 0.16;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    // Swirling accretion-disk rush (clearly audible on laptop speakers!)
    const windSource = audioCtx.createBufferSource();
    windSource.buffer = longNoiseBuffer;
    windSource.loop = true;

    const windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 2.4;

    const windGain = audioCtx.createGain();
    windGain.gain.value = 0.0;

    // Relativistic quasar pulsar LFO (2.6Hz -> 28Hz spinning chop modulating filter & amplitude)
    const lfoOsc = audioCtx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 2.6;

    const lfoFilterDepth = audioCtx.createGain();
    lfoFilterDepth.gain.value = 140;

    const lfoGainDepth = audioCtx.createGain();
    lfoGainDepth.gain.value = 0.0;

    const chopGain = audioCtx.createGain();
    chopGain.gain.value = 1.0;

    const output = audioCtx.createGain();
    output.gain.value = 0;

    subOsc.connect(filter);
    harmonicOsc.connect(harmonicGain);
    harmonicGain.connect(filter);
    gritOsc.connect(gritGain);
    gritGain.connect(filter);
    filter.connect(chopGain);

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(chopGain);

    // Route spinning pulsar LFO to BOTH windFilter cutoff and chopGain amplitude
    lfoOsc.connect(lfoFilterDepth);
    lfoFilterDepth.connect(windFilter.frequency);
    lfoOsc.connect(lfoGainDepth);
    lfoGainDepth.connect(chopGain.gain);

    chopGain.connect(output);
    output.connect(bus);

    subOsc.start();
    harmonicOsc.start();
    gritOsc.start();
    windSource.start();
    lfoOsc.start();

    drone = {
      subOsc,
      harmonicOsc,
      gritOsc,
      lfoOsc,
      lfoFilterDepth,
      lfoGainDepth,
      chopGain,
      harmonicGain,
      gritGain,
      windSource,
      windFilter,
      windGain,
      filter,
      output,
    };
    return drone;
  };

  const destroyDrone = (): void => {
    if (!drone) return;
    try {
      drone.subOsc.stop();
      drone.harmonicOsc.stop();
      drone.gritOsc.stop();
      drone.windSource.stop();
      drone.lfoOsc.stop();
    } catch {
      // Oscillator may already be stopped
    }
    drone.subOsc.disconnect();
    drone.harmonicOsc.disconnect();
    drone.gritOsc.disconnect();
    drone.lfoOsc.disconnect();
    drone.lfoFilterDepth.disconnect();
    drone.lfoGainDepth.disconnect();
    drone.chopGain.disconnect();
    drone.harmonicGain.disconnect();
    drone.gritGain.disconnect();
    drone.windSource.disconnect();
    drone.windFilter.disconnect();
    drone.windGain.disconnect();
    drone.filter.disconnect();
    drone.output.disconnect();
    drone = null;
  };

  const ensureMorphSweep = (
    audioCtx: AudioContext,
    bus: AudioNode,
  ): MorphSweepNodes => {
    if (morphSweep) return morphSweep;

    const toneOsc = audioCtx.createOscillator();
    toneOsc.type = 'triangle';
    toneOsc.frequency.value = 180;

    const noiseSource = audioCtx.createBufferSource();
    noiseSource.buffer = longNoiseBuffer;
    noiseSource.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 2.6;

    const toneGain = audioCtx.createGain();
    toneGain.gain.value = 0.24;

    const output = audioCtx.createGain();
    output.gain.value = 0;

    toneOsc.connect(toneGain);
    toneGain.connect(filter);
    noiseSource.connect(filter);
    filter.connect(output);
    output.connect(bus);

    toneOsc.start();
    noiseSource.start();

    morphSweep = { toneOsc, noiseSource, filter, toneGain, output };
    return morphSweep;
  };

  const destroyMorphSweep = (): void => {
    if (morphIdleTimer !== null) {
      window.clearTimeout(morphIdleTimer);
      morphIdleTimer = null;
    }
    if (!morphSweep) return;
    try {
      morphSweep.toneOsc.stop();
      morphSweep.noiseSource.stop();
    } catch {
      // Oscillator may already be stopped
    }
    morphSweep.toneOsc.disconnect();
    morphSweep.noiseSource.disconnect();
    morphSweep.filter.disconnect();
    morphSweep.toneGain.disconnect();
    morphSweep.output.disconnect();
    morphSweep = null;
  };

  const silenceMorphSweep = (): void => {
    if (morphIdleTimer !== null) {
      window.clearTimeout(morphIdleTimer);
      morphIdleTimer = null;
    }
    if (!ctx || !morphSweep) return;
    const now = ctx.currentTime;
    morphSweep.output.gain.cancelScheduledValues(now);
    morphSweep.output.gain.setTargetAtTime(0, now, 0.055);
  };

  const unlock = (): boolean => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;

    if (!suspended && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {
        // Handled silently if environment blocks audio
      });
    }
    return true;
  };

  const silenceIntroTension = (): void => {
    if (!ctx || !drone) return;
    const now = ctx.currentTime;
    drone.output.gain.cancelScheduledValues(now);
    drone.output.gain.setTargetAtTime(0, now, 0.055);
  };

  const setEnabled = (nextEnabled: boolean): void => {
    enabled = nextEnabled;
    if (!nextEnabled) {
      silenceIntroTension();
      silenceMorphSweep();
      applyMasterGain(0, 0.03);
      syncContextState();
      return;
    }

    ensureContext();
    applyMasterGain(config.masterGainEnabled, 0.04);
    syncContextState();
  };

  const setSuspended = (nextSuspended: boolean): void => {
    if (suspended === nextSuspended) return;
    suspended = nextSuspended;
    if (nextSuspended) {
      silenceIntroTension();
      silenceMorphSweep();
      applyMasterGain(0, 0.025);
    } else if (enabled) {
      applyMasterGain(config.masterGainEnabled, 0.04);
    }
    syncContextState();
  };

  const playHoverTick = (): void => {
    if (!canPlay() || !ctx || !highPass || !shortNoiseBuffer) return;

    const nowMs = performance.now();
    if (nowMs - lastHoverMs < config.hoverCooldownMs) return;
    lastHoverMs = nowMs;

    const t = ctx.currentTime;
    const tickGain = Math.min(config.hoverPeakGain, 0.065);

    // Dry mechanical micro-click: ultra-short bandpass burst + tiny impulse
    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t,
      0.015,
      'bandpass',
      3400,
      2400,
      4.4,
      tickGain,
      0.0012,
      (nowMs % 97) * 0.001,
    );
    scheduleTone(
      ctx,
      highPass,
      'triangle',
      t,
      0.009,
      1650,
      620,
      tickGain * 0.45,
      0.001,
    );
  };

  const playScrollBreath = (velocity: number): void => {
    if (!canPlay() || !ctx || !highPass || !shortNoiseBuffer) return;

    const absVel = Math.abs(velocity);
    const norm = clamp(absVel / 2600, 0, 1);
    if (norm < 0.05) return;

    const nowMs = performance.now();
    if (nowMs - lastScrollMs < config.scrollCooldownMs) return;
    lastScrollMs = nowMs;

    const t = ctx.currentTime;
    const gain = Math.min(config.scrollPeakGain, 0.012 + norm * 0.04);
    const startFreq = 540 + norm * 860;
    const endFreq = 320 + norm * 280;

    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t,
      0.075,
      'bandpass',
      startFreq,
      endFreq,
      1.6,
      gain,
      0.012,
      (nowMs % 89) * 0.001,
    );
  };

  const playToggleClick = (): void => {
    if (!canPlay() || !ctx || !highPass || !shortNoiseBuffer) return;
    const t = ctx.currentTime;

    // Leica-style two-part shutter/relay snap: release curtain -> latch curtain
    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t,
      0.018,
      'bandpass',
      2900,
      1750,
      2.6,
      0.16,
      0.0012,
      0.01,
    );
    scheduleTone(ctx, highPass, 'triangle', t, 0.02, 260, 92, 0.14, 0.0015);

    const latchTime = t + 0.036;
    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      latchTime,
      0.022,
      'bandpass',
      1750,
      980,
      3.1,
      0.13,
      0.0012,
      0.06,
    );
    scheduleTone(
      ctx,
      highPass,
      'triangle',
      latchTime,
      0.024,
      195,
      74,
      0.11,
      0.0015,
    );
  };

  const playCopyConfirm = (): void => {
    if (!canPlay() || !ctx || !highPass || !shortNoiseBuffer) return;
    const t = ctx.currentTime;

    // Exact double-tick damped metallic chime: 520Hz -> 780Hz
    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t,
      0.01,
      'highpass',
      2400,
      2400,
      0.9,
      0.055,
      0.001,
      0.02,
    );
    scheduleTone(ctx, highPass, 'sine', t, 0.095, 520, 520, 0.14, 0.003);
    scheduleTone(ctx, highPass, 'sine', t, 0.055, 520 * 2.48, 520 * 2.48, 0.032, 0.002);

    const t2 = t + 0.072;
    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t2,
      0.01,
      'highpass',
      2800,
      2800,
      0.9,
      0.05,
      0.001,
      0.09,
    );
    scheduleTone(ctx, highPass, 'sine', t2, 0.165, 780, 780, 0.15, 0.003);
    scheduleTone(ctx, highPass, 'sine', t2, 0.085, 780 * 2.46, 780 * 2.46, 0.03, 0.002);
  };

  const playIntroCue = (cue: IntroAudioCue): void => {
    if (disposed || !enabled || suspended) return;
    const audioCtx = ensureContext();
    if (!audioCtx || !highPass || !shortNoiseBuffer || !longNoiseBuffer) {
      return;
    }

    // Wait briefly if AudioContext.resume() is still resolving after the entry click
    // so early intro cues like `wormSwarm` are never silently dropped.
    if (audioCtx.state !== 'running') {
      void audioCtx
        .resume()
        .then(() => {
          if (!disposed && enabled && !suspended && audioCtx.state === 'running') {
            playIntroCue(cue);
          }
        })
        .catch(() => {
          // Ignore blocked resume transitions
        });
      return;
    }

    const t = audioCtx.currentTime;

    switch (cue) {
      case 'wormSwarm': {
        // Rich rising 2.1s cluster of dry tactile grain ticks (gears/bristles converging)
        const count = 24;
        let offset = 0;
        for (let i = 0; i < count; i += 1) {
          const ratio = i / (count - 1);
          const spacing = 0.115 - ratio * 0.055;
          const freq = 1150 + ratio * 2350;
          const gain = 0.075 + ratio * 0.095;
          scheduleNoiseBurst(
            audioCtx,
            highPass,
            shortNoiseBuffer,
            t + offset,
            0.026,
            'bandpass',
            freq,
            freq * 0.82,
            3.8,
            gain,
            0.0015,
            (i * 0.013) % 0.14,
          );
          if (i % 2 === 0) {
            scheduleTone(
              audioCtx,
              highPass,
              'triangle',
              t + offset,
              0.018,
              640 + ratio * 760,
              320 + ratio * 260,
              gain * 0.42,
              0.0012,
            );
          }
          offset += spacing;
        }
        return;
      }

      case 'letterBurp': {
        // Tactile low-mid pneumatic pop/thump + crisp center air-release ring
        scheduleTone(audioCtx, highPass, 'sine', t, 0.16, 195, 64, 0.42, 0.005);
        scheduleTone(audioCtx, highPass, 'triangle', t, 0.09, 340, 105, 0.18, 0.004);
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          longNoiseBuffer,
          t + 0.025,
          0.26,
          'bandpass',
          920,
          2850,
          1.35,
          0.22,
          0.01,
          0.12,
        );
        return;
      }

      case 'crimsonSweep': {
        // Crisp Leica shutter sweep / metallic relay brush
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          shortNoiseBuffer,
          t,
          0.022,
          'bandpass',
          2600,
          1450,
          2.6,
          0.22,
          0.001,
          0.03,
        );
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          longNoiseBuffer,
          t + 0.012,
          0.34,
          'bandpass',
          560,
          3600,
          1.9,
          0.26,
          0.016,
          0.24,
        );
        scheduleTone(
          audioCtx,
          highPass,
          'triangle',
          t + 0.18,
          0.045,
          220,
          82,
          0.16,
          0.002,
        );
        return;
      }

      case 'matrixOut': {
        // Cascading digital-rain rattle streaming straight down into the black-hole funnel
        const drops = 18;
        for (let i = 0; i < drops; i += 1) {
          const ratio = i / (drops - 1);
          const delay = i * 0.068;
          const freq = 2600 - ratio * 1750;
          scheduleNoiseBurst(
            audioCtx,
            highPass,
            shortNoiseBuffer,
            t + delay,
            0.028,
            'bandpass',
            freq,
            freq * 0.72,
            4.2,
            0.085 + (1 - ratio) * 0.055,
            0.0015,
            (i * 0.017) % 0.14,
          );
          if (i % 3 === 0) {
            scheduleTone(
              audioCtx,
              highPass,
              'triangle',
              t + delay,
              0.032,
              520 - ratio * 260,
              210 - ratio * 90,
              0.055,
              0.002,
            );
          }
        }
        return;
      }

      case 'quasarInstability': {
        // Stuttering m=1 kink-instability magnetic crackle + erratic peak-in-peak whip snaps
        const snaps = 20;
        let offset = 0;
        for (let i = 0; i < snaps; i += 1) {
          const ratio = i / (snaps - 1);
          const jitter = ((i * 37) % 11) / 11;
          const gap = 0.19 - ratio * 0.125 + jitter * 0.032;
          const crackFreq = 1200 + ratio * 2400 + jitter * 650;
          const crackGain = 0.065 + ratio * 0.11;
          scheduleNoiseBurst(
            audioCtx,
            highPass,
            shortNoiseBuffer,
            t + offset,
            0.022 + jitter * 0.018,
            'bandpass',
            crackFreq,
            crackFreq * 0.65,
            4.8,
            crackGain,
            0.004,
            (i * 0.023) % 0.14,
          );
          if (i % 3 === 0) {
            scheduleTone(
              audioCtx,
              highPass,
              'triangle',
              t + offset,
              0.045,
              320 + ratio * 420 + jitter * 140,
              180 + ratio * 220,
              crackGain * 0.52,
              0.006,
            );
          }
          offset += gap;
        }
        return;
      }

      case 'whiteHoleErupt': {
        // Zero-click 3-layer magnetic reconnection blowout:
        // 1) Expanding sub-shockwave (soft 32ms bloom attack prevents compressor click!)
        scheduleTone(audioCtx, highPass, 'sine', t, 1.15, 135, 38, 0.34, 0.032);

        // 2) Wide sweeping LOWPASS plasma roar (replaces thin 2800Hz bandpass click!)
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          longNoiseBuffer,
          t,
          1.6,
          'lowpass',
          1200,
          220,
          1.0,
          0.32,
          0.04,
          0.04,
        );

        // 3) Airy high-frequency dispersal shimmer tail
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          longNoiseBuffer,
          t + 0.04,
          1.8,
          'highpass',
          1800,
          1200,
          0.7,
          0.1,
          0.06,
          0.22,
        );

        // Fermi-style high-energy photon burst spark cascade
        const photons = 14;
        for (let i = 0; i < photons; i += 1) {
          const ratio = i / (photons - 1);
          const pTime = t + 0.06 + i * (0.048 + ratio * 0.032);
          const pFreq = 2900 - ratio * 1550 + ((i * 19) % 7) * 90;
          scheduleTone(
            audioCtx,
            highPass,
            'sine',
            pTime,
            0.095,
            pFreq,
            pFreq * 0.92,
            0.055 * (1 - ratio * 0.48),
            0.006,
          );
        }

        // Smooth architectural chord afterglow
        const chordFilter = audioCtx.createBiquadFilter();
        chordFilter.type = 'lowpass';
        chordFilter.frequency.setValueAtTime(1900, t);
        chordFilter.frequency.exponentialRampToValueAtTime(340, t + 1.8);
        chordFilter.Q.value = 0.85;
        chordFilter.connect(highPass);

        const freqs: readonly number[] = [220, 329.63, 493.88, 554.37];
        const gains: readonly number[] = [0.15, 0.11, 0.08, 0.055];
        for (let i = 0; i < freqs.length; i += 1) {
          const f = freqs[i];
          const g = gains[i];
          if (f !== undefined && g !== undefined) {
            scheduleTone(audioCtx, chordFilter, 'sine', t + 0.02, 1.8, f, f, g, 0.06);
          }
        }

        const timerId = window.setTimeout(() => {
          activeTimers.delete(timerId);
          chordFilter.disconnect();
        }, 2000);
        activeTimers.add(timerId);
        return;
      }

      case 'magnetPull': {
        // LOUD, clear electromagnetic pull + accelerating iron-filings convergence into the Hero crystal
        const pullDur = 1.38;

        // Dual detuned converging magnetic coils (laptop-speaker-forward midrange: 110..620Hz)
        scheduleTone(audioCtx, highPass, 'sawtooth', t, pullDur, 96, 330, 0.24, 0.06);
        scheduleTone(audioCtx, highPass, 'triangle', t, pullDur, 144, 495, 0.28, 0.05);
        scheduleTone(audioCtx, highPass, 'sine', t, pullDur, 66, 165, 0.26, 0.04);

        // Sweeping bandpass metallic vacuum pull (noise rushes inward faster & brighter)
        const magFilter = audioCtx.createBiquadFilter();
        magFilter.type = 'bandpass';
        magFilter.Q.value = 3.2;
        magFilter.frequency.setValueAtTime(280, t);
        magFilter.frequency.exponentialRampToValueAtTime(2600, t + pullDur);
        magFilter.connect(highPass);

        scheduleNoiseBurst(
          audioCtx,
          magFilter,
          longNoiseBuffer,
          t,
          pullDur,
          'highpass',
          120,
          120,
          0.7,
          0.34,
          0.14,
          0.08,
        );

        // Accelerating iron-filings zip/snap clicks rushing onto the crystal axis
        const snaps = 22;
        let snapOffset = 0.08;
        for (let i = 0; i < snaps; i += 1) {
          const ratio = i / (snaps - 1);
          const stepGap = 0.095 - ratio * 0.068;
          const snapFreq = 950 + ratio * 2800;
          const snapGain = 0.1 + ratio * 0.18;
          scheduleNoiseBurst(
            audioCtx,
            highPass,
            shortNoiseBuffer,
            t + snapOffset,
            0.02,
            'bandpass',
            snapFreq,
            snapFreq * 1.15,
            4.2,
            snapGain,
            0.001,
            (i * 0.011) % 0.14,
          );
          if (i % 2 === 0) {
            scheduleTone(
              audioCtx,
              highPass,
              'triangle',
              t + snapOffset,
              0.022,
              420 + ratio * 980,
              640 + ratio * 1120,
              snapGain * 0.45,
              0.001,
            );
          }
          snapOffset += stepGap;
        }

        const magTimer = window.setTimeout(() => {
          activeTimers.delete(magTimer);
          magFilter.disconnect();
        }, 1600);
        activeTimers.add(magTimer);
        return;
      }

      case 'crystalLock': {
        // Heavy magnetic clack/thump + crisp damped metallic lock chime
        scheduleTone(audioCtx, highPass, 'sine', t, 0.22, 185, 62, 0.46, 0.003);
        scheduleTone(audioCtx, highPass, 'triangle', t, 0.09, 360, 110, 0.24, 0.002);
        scheduleNoiseBurst(
          audioCtx,
          highPass,
          shortNoiseBuffer,
          t,
          0.028,
          'bandpass',
          3600,
          1900,
          2.8,
          0.3,
          0.001,
          0.05,
        );
        const partials: readonly { freq: number; gain: number; decay: number }[] = [
          { freq: 523.25, gain: 0.3, decay: 0.78 },
          { freq: 1046.5, gain: 0.16, decay: 0.48 },
          { freq: 1567.98, gain: 0.085, decay: 0.34 },
          { freq: 2198.0, gain: 0.048, decay: 0.22 },
        ];
        for (const p of partials) {
          scheduleTone(
            audioCtx,
            highPass,
            'sine',
            t + 0.004,
            p.decay,
            p.freq,
            p.freq,
            p.gain,
            0.0025,
          );
        }
        return;
      }
    }
  };

  const updateBlackHoleTension = (
    blackHole: number,
    bhRise: number,
    whiteHoleBurst: number,
  ): void => {
    if (!canPlay() || !ctx || !highPass) return;

    const clampedBH = clamp(blackHole, 0, 1);
    const clampedRise = clamp(bhRise, 0, 1);
    const clampedBurst = clamp(whiteHoleBurst, 0, 1);

    const now = ctx.currentTime;
    if (clampedBurst > 0.65 || clampedBH <= 0.005) {
      if (drone) {
        drone.output.gain.setTargetAtTime(0, now, 0.14);
      }
      return;
    }

    const activeDrone = ensureDrone(ctx, highPass);
    // 5A (0..0.54): Perseus rumble + Hubble optical dynamo; 5B (0.54..1.0): Chandra X-ray shimmer + fast pulsar chop
    const jetPhase = clamp((clampedRise - 0.5) / 0.5, 0, 1);
    const accel = Math.pow(clampedRise, 2.2);
    const fundamentalHz = 55 + accel * 60;                    // 55Hz -> 115Hz (Perseus pressure rumble)
    const harmonicHz = 110 + accel * 230;                     // 110Hz -> 340Hz (Hubble optical dynamo)
    const gritHz = 165 + accel * 555 + jetPhase * 120;        // 165Hz -> 840Hz (jet harmonic tension)
    const filterHz = 280 + accel * 1180 + jetPhase * 420;
    const windHz = 260 + accel * 2140 + jetPhase * 2000;      // 260Hz -> 4400Hz (Chandra X-ray shimmer!)
    const windQ = 2.4 + clampedRise * 2.2 + jetPhase * 1.4;   // Sharpens jet resonance during 5B hold
    const lfoHz = 2.5 + clampedRise * 7.5 + jetPhase * 20.0;  // 2.5Hz -> 10Hz (5A) -> 30Hz (5B)
    const chopDepth = 0.08 + clampedRise * 0.22 + jetPhase * 0.18;
    const filterLfoDepth = 120 + clampedRise * 380 + jetPhase * 340;
    const burstFade = clamp(1 - clampedBurst / 0.65, 0, 1);
    const targetGain = clampedBH * (0.14 + clampedRise * 0.34) * burstFade;
    const windLevel = clampedBH * (0.14 + clampedRise * 0.26 + jetPhase * 0.12) * burstFade;

    activeDrone.subOsc.frequency.setTargetAtTime(fundamentalHz, now, 0.05);
    activeDrone.harmonicOsc.frequency.setTargetAtTime(harmonicHz, now, 0.05);
    activeDrone.gritOsc.frequency.setTargetAtTime(gritHz, now, 0.05);
    activeDrone.filter.frequency.setTargetAtTime(filterHz, now, 0.06);
    activeDrone.windFilter.frequency.setTargetAtTime(windHz, now, 0.05);
    activeDrone.windFilter.Q.setTargetAtTime(windQ, now, 0.06);
    activeDrone.lfoOsc.frequency.setTargetAtTime(lfoHz, now, 0.045);
    activeDrone.lfoFilterDepth.gain.setTargetAtTime(filterLfoDepth * burstFade, now, 0.05);
    activeDrone.lfoGainDepth.gain.setTargetAtTime(chopDepth * burstFade, now, 0.05);
    activeDrone.chopGain.gain.setTargetAtTime(1.0 - chopDepth * 0.45 * burstFade, now, 0.05);
    activeDrone.windGain.gain.setTargetAtTime(windLevel, now, 0.06);
    activeDrone.output.gain.setTargetAtTime(targetGain, now, 0.055);
  };

  const updateMorphSweep = (progress: number, velocity: number): void => {
    if (!canPlay() || !ctx || !highPass) return;

    const p = clamp(progress, 0, 1);
    const bell = Math.sin(p * Math.PI); // Peaks at 0.5 mid-liquid dissolve, 0 at endpoints
    const velNorm = clamp(Math.abs(velocity) / 1.8, 0.22, 1);

    if (bell < 0.04) {
      silenceMorphSweep();
      return;
    }

    const sweep = ensureMorphSweep(ctx, highPass);
    const now = ctx.currentTime;
    const filterHz = 360 + bell * 1240 + p * 380;
    const toneHz = 135 + p * 165 + bell * 95;
    const gain = bell * (0.065 + velNorm * 0.095);

    sweep.filter.frequency.setTargetAtTime(filterHz, now, 0.045);
    sweep.toneOsc.frequency.setTargetAtTime(toneHz, now, 0.05);
    sweep.output.gain.setTargetAtTime(gain, now, 0.04);

    if (morphIdleTimer !== null) {
      window.clearTimeout(morphIdleTimer);
    }
    morphIdleTimer = window.setTimeout(() => {
      morphIdleTimer = null;
      silenceMorphSweep();
    }, 170);
  };

  const playMorphLock = (morphId: string): void => {
    if (!canPlay() || !ctx || !highPass || !shortNoiseBuffer) return;

    const nowMs = performance.now();
    if (nowMs - lastMorphLockMs < 220) return;
    lastMorphLockMs = nowMs;

    // Subtle pitch fingerprint per morph target so every section locks with its own tactile detent
    const pitchMap: Readonly<Record<string, number>> = {
      shield: 360,
      wave: 280,
      nexus: 420,
      saarthirx: 495,
      kdg: 390,
      'packet-flow': 560,
      'lab-grid': 315,
      wordmark: 523.25,
    };
    const baseHz = pitchMap[morphId] ?? 410;
    const t = ctx.currentTime;

    scheduleNoiseBurst(
      ctx,
      highPass,
      shortNoiseBuffer,
      t,
      0.022,
      'bandpass',
      2200,
      1150,
      3.0,
      0.14,
      0.0012,
      0.02,
    );
    scheduleTone(ctx, highPass, 'triangle', t, 0.075, baseHz, baseHz * 0.86, 0.13, 0.002);
    scheduleTone(ctx, highPass, 'sine', t, 0.11, baseHz * 1.5, baseHz * 1.5, 0.06, 0.003);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    enabled = false;

    for (const timerId of activeTimers) {
      window.clearTimeout(timerId);
    }
    activeTimers.clear();

    destroyDrone();
    destroyMorphSweep();
    highPass?.disconnect();
    compressor?.disconnect();
    masterGain?.disconnect();

    highPass = null;
    compressor = null;
    masterGain = null;
    shortNoiseBuffer = null;
    longNoiseBuffer = null;

    if (ctx) {
      const closingCtx = ctx;
      ctx = null;
      void closingCtx.close().catch(() => {
        // Ignore close errors during teardown
      });
    }
  };

  return {
    get isEnabled() {
      return enabled;
    },
    get isInitialized() {
      return ctx !== null;
    },
    unlock,
    setEnabled,
    setSuspended,
    playHoverTick,
    playScrollBreath,
    playToggleClick,
    playCopyConfirm,
    playIntroCue,
    updateBlackHoleTension,
    silenceIntroTension,
    updateMorphSweep,
    playMorphLock,
    silenceMorphSweep,
    dispose,
  };
}
