export type IntroAudioCue =
  | 'wormSwarm'
  | 'letterBurp'
  | 'crimsonSweep'
  | 'matrixOut'
  | 'quasarInstability'
  | 'whiteHoleErupt'
  | 'magnetPull'
  | 'crystalLock';

export interface SoundEngineConfig {
  readonly masterGainEnabled: number;
  readonly highPassHz: number;
  readonly highPassQ: number;
  readonly compressorThreshold: number;
  readonly compressorKnee: number;
  readonly compressorRatio: number;
  readonly compressorAttack: number;
  readonly compressorRelease: number;
  readonly hoverCooldownMs: number;
  readonly scrollCooldownMs: number;
  readonly hoverPeakGain: number;
  readonly scrollPeakGain: number;
}

export interface SoundEngineController {
  readonly isEnabled: boolean;
  readonly isInitialized: boolean;
  unlock: () => boolean;
  setEnabled: (enabled: boolean) => void;
  setSuspended: (suspended: boolean) => void;
  playHoverTick: () => void;
  playScrollBreath: (velocity: number) => void;
  playToggleClick: () => void;
  playCopyConfirm: () => void;
  playIntroCue: (cue: IntroAudioCue) => void;
  updateBlackHoleTension: (
    blackHole: number,
    bhRise: number,
    whiteHoleBurst: number,
  ) => void;
  silenceIntroTension: () => void;
  updateMorphSweep: (progress: number, velocity: number) => void;
  playMorphLock: (morphId: string) => void;
  silenceMorphSweep: () => void;
  dispose: () => void;
}
