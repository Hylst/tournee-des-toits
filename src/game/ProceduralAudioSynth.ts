// ============================================================================
//  ProceduralAudioSynth : moteur audio complet de La Tournée des Toits
//   • Musiques locales générées (nuit polaire, mode Féerie), ambiance d'hiver
//     et fanfare de fin, décodées en Web Audio avec fondu et repli synthé
//   • Moteur, crissement de glace, grind, vent et effets 100 % Web Audio
//   • Réverbération à convolution procédurale, bus séparés et compresseur maître
// ============================================================================

export type UiSound = 'click' | 'start' | 'confirm' | 'back';

interface ToneOpts {
  pan?: number;
  reverb?: number;
  attack?: number;
  detune?: number;
  bus?: AudioNode;
}

interface NoiseOpts {
  pan?: number;
  reverb?: number;
  pink?: boolean;
  bus?: AudioNode;
}

const TRACK_FILES = {
  normal: 'audio/nuit-polaire.mp3',
  fever: 'audio/mode-feerie.mp3',
  tempete: 'audio/tempete.mp3',
  ambience: 'audio/ambiance-hiver.mp3',
  fanfare: 'audio/fanfare-victoire.mp3',
} as const;

type TrackKey = keyof typeof TRACK_FILES;

const MUSIC_STEPS = 64;
const CHORDS = [
  { root: 36, chord: [60, 64, 67], arp: [0, 4, 7, 12, 7, 4] },
  { root: 33, chord: [57, 60, 64], arp: [0, 3, 7, 12, 7, 3] },
  { root: 29, chord: [53, 57, 60], arp: [0, 4, 7, 12, 7, 4] },
  { root: 31, chord: [55, 59, 62], arp: [0, 4, 7, 12, 7, 4] },
];
const MELODY = [12, 14, 16, 14, 12, 9, 12, 7, 9, 12, 14, 12, 9, 7, 9, 4];

const toHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function decodeAudio(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const ko = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    try {
      const maybe = ctx.decodeAudioData(data, ok, ko);
      if (maybe && typeof maybe.then === 'function') maybe.then(ok, ko);
    } catch (error) {
      ko(error);
    }
  });
}

export class ProceduralAudioSynth {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private synthBus!: GainNode;
  private sfxBus!: GainNode;
  private engineBus!: GainNode;
  private ambienceBus!: GainNode;
  private musicVolNode!: GainNode;
  private sfxVolNode!: GainNode;
  private pauseNode!: GainNode;
  private pauseFilter!: BiquadFilterNode;
  private duckNode!: GainNode;
  private ambVolNode!: GainNode;
  private paused = false;
  private musicVol = 1;
  private sfxVol = 1;
  private ambVol = 1;
  private baseTrack: 'normal' | 'tempete' = 'normal';
  private reverb!: ConvolverNode;
  private white!: AudioBuffer;
  private pink!: AudioBuffer;
  muted = false;

  // ---- moteur
  private jetFilter!: BiquadFilterNode;
  private jetOsc1!: OscillatorNode;
  private jetOsc2!: OscillatorNode;
  private jetOscGain!: GainNode;
  private subOsc!: OscillatorNode;
  private subGain!: GainNode;
  private whineOsc!: OscillatorNode;
  private whineFilter!: BiquadFilterNode;
  private whineGain!: GainNode;
  private jetNoiseFilter!: BiquadFilterNode;
  private jetNoiseGain!: GainNode;

  // ---- glace, grind et vent
  private iceFilter!: BiquadFilterNode;
  private iceGain!: GainNode;
  private iceHighGain!: GainNode;
  private grindGain!: GainNode;
  private grindNoiseGain!: GainNode;
  private grindFilter!: BiquadFilterNode;
  private grindNoiseFilter!: BiquadFilterNode;
  private windGain!: GainNode;

  // ---- musiques locales
  private buffers = new Map<TrackKey, AudioBuffer>();
  private loadedTracks: TrackKey[] = [];
  private loadingPromise: Promise<void> | null = null;
  private musicWanted = false;
  private musicFileActive = false;
  private normalNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private feverNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private ambienceNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private fanfareNode: AudioBufferSourceNode | null = null;

  // ---- repli synthé
  private musicTimer: number | null = null;
  private nextNote = 0;
  private stepIdx = 0;
  private fever = false;
  private lastBeep = 0;
  private warnStep = 0;

  get ready() {
    return this.ctx !== null;
  }

  info() {
    return {
      state: this.ctx ? this.ctx.state : 'none',
      mode: this.musicFileActive ? 'file' : this.musicTimer !== null ? 'fallback' : 'none',
      loaded: [...this.loadedTracks],
      musicWanted: this.musicWanted,
      playing: this.musicFileActive || this.musicTimer !== null,
      fever: this.fever,
      muted: this.muted,
      musicVolume: this.musicVol,
      sfxVolume: this.sfxVol,
      ambienceVolume: this.ambVol,
      paused: this.paused,
      baseTrack: this.baseTrack,
    };
  }

  /** À appeler dans un geste utilisateur (clic sur LANCER LES RÉACTEURS). */
  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    void ctx.resume();

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    this.master.connect(limiter);
    limiter.connect(ctx.destination);

    this.musicVolNode = ctx.createGain();
    this.musicVolNode.gain.value = this.musicVol;
    this.ambVolNode = ctx.createGain();
    this.ambVolNode.gain.value = this.ambVol;
    this.pauseFilter = ctx.createBiquadFilter();
    this.pauseFilter.type = 'lowpass';
    this.pauseFilter.frequency.value = 20000;
    this.pauseFilter.Q.value = 0.7;
    this.pauseNode = ctx.createGain();
    this.pauseNode.gain.value = 1;
    this.duckNode = ctx.createGain();
    this.duckNode.gain.value = 1;
    this.musicVolNode.connect(this.pauseFilter);
    this.ambVolNode.connect(this.pauseFilter);
    this.pauseFilter.connect(this.pauseNode);
    this.pauseNode.connect(this.duckNode);
    this.duckNode.connect(this.master);
    this.sfxVolNode = ctx.createGain();
    this.sfxVolNode.gain.value = this.sfxVol;
    this.sfxVolNode.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.52;
    this.musicBus.connect(this.musicVolNode);
    this.synthBus = ctx.createGain();
    this.synthBus.gain.value = 0.62;
    this.synthBus.connect(this.musicVolNode);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.95;
    this.sfxBus.connect(this.sfxVolNode);
    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = 0.62;
    this.engineBus.connect(this.sfxVolNode);
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = 0.55;
    this.ambienceBus.connect(this.ambVolNode);

    // réverbération procédurale
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(ctx, 2.3, 2.7);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.34;
    this.reverb.connect(reverbOut);
    reverbOut.connect(this.sfxVolNode);
    const synthSend = ctx.createGain();
    synthSend.gain.value = 0.16;
    this.synthBus.connect(synthSend);
    synthSend.connect(this.reverb);

    // buffers de bruit
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const p = this.pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179;
      b1 = 0.99332 * b1 + x * 0.0750759;
      b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856;
      b4 = 0.55 * b4 + x * 0.5329522;
      b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
      b6 = x * 0.115926;
    }

    // ---- turbine : graves, sous, sifflement, souffle
    this.jetFilter = ctx.createBiquadFilter();
    this.jetFilter.type = 'lowpass';
    this.jetFilter.frequency.value = 300;
    this.jetFilter.Q.value = 3;
    this.jetOscGain = ctx.createGain();
    this.jetOscGain.gain.value = 0;
    this.jetOsc1 = ctx.createOscillator();
    this.jetOsc1.type = 'sawtooth';
    this.jetOsc1.frequency.value = 50;
    this.jetOsc2 = ctx.createOscillator();
    this.jetOsc2.type = 'sawtooth';
    this.jetOsc2.frequency.value = 75.4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.55;
    this.jetOsc1.connect(this.jetFilter);
    this.jetOsc2.connect(g2);
    g2.connect(this.jetFilter);
    this.jetFilter.connect(this.jetOscGain);
    this.jetOscGain.connect(this.engineBus);
    this.jetOsc1.start();
    this.jetOsc2.start();

    this.subOsc = ctx.createOscillator();
    this.subOsc.type = 'sine';
    this.subOsc.frequency.value = 42;
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0;
    this.subOsc.connect(this.subGain);
    this.subGain.connect(this.engineBus);
    this.subOsc.start();

    this.whineOsc = ctx.createOscillator();
    this.whineOsc.type = 'triangle';
    this.whineOsc.frequency.value = 240;
    this.whineFilter = ctx.createBiquadFilter();
    this.whineFilter.type = 'bandpass';
    this.whineFilter.frequency.value = 1200;
    this.whineFilter.Q.value = 5;
    this.whineGain = ctx.createGain();
    this.whineGain.gain.value = 0;
    this.whineOsc.connect(this.whineFilter);
    this.whineFilter.connect(this.whineGain);
    this.whineGain.connect(this.engineBus);
    this.whineOsc.start();

    const jn = ctx.createBufferSource();
    jn.buffer = this.pink;
    jn.loop = true;
    this.jetNoiseFilter = ctx.createBiquadFilter();
    this.jetNoiseFilter.type = 'lowpass';
    this.jetNoiseFilter.frequency.value = 500;
    this.jetNoiseGain = ctx.createGain();
    this.jetNoiseGain.gain.value = 0;
    jn.connect(this.jetNoiseFilter);
    this.jetNoiseFilter.connect(this.jetNoiseGain);
    this.jetNoiseGain.connect(this.engineBus);
    jn.start();

    // ---- crissement de glace : résonance + hiss
    const ice = ctx.createBufferSource();
    ice.buffer = this.white;
    ice.loop = true;
    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'bandpass';
    this.iceFilter.frequency.value = 2400;
    this.iceFilter.Q.value = 8;
    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0;
    ice.connect(this.iceFilter);
    this.iceFilter.connect(this.iceGain);
    this.iceGain.connect(this.engineBus);
    ice.start();
    const iceHigh = ctx.createBufferSource();
    iceHigh.buffer = this.white;
    iceHigh.loop = true;
    const iceHighFilter = ctx.createBiquadFilter();
    iceHighFilter.type = 'highpass';
    iceHighFilter.frequency.value = 4800;
    this.iceHighGain = ctx.createGain();
    this.iceHighGain.gain.value = 0;
    iceHigh.connect(iceHighFilter);
    iceHighFilter.connect(this.iceHighGain);
    this.iceHighGain.connect(this.engineBus);
    iceHigh.start();

    // ---- grind : métal + étincelles
    const go = ctx.createOscillator();
    go.type = 'sawtooth';
    go.frequency.value = 170;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 29;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 62;
    lfo.connect(lfoG);
    lfoG.connect(go.frequency);
    this.grindFilter = ctx.createBiquadFilter();
    this.grindFilter.type = 'bandpass';
    this.grindFilter.frequency.value = 1900;
    this.grindFilter.Q.value = 4;
    this.grindGain = ctx.createGain();
    this.grindGain.gain.value = 0;
    go.connect(this.grindFilter);
    this.grindFilter.connect(this.grindGain);
    this.grindGain.connect(this.engineBus);
    go.start();
    lfo.start();
    const gn = ctx.createBufferSource();
    gn.buffer = this.white;
    gn.loop = true;
    this.grindNoiseFilter = ctx.createBiquadFilter();
    this.grindNoiseFilter.type = 'highpass';
    this.grindNoiseFilter.frequency.value = 3200;
    this.grindNoiseGain = ctx.createGain();
    this.grindNoiseGain.gain.value = 0;
    gn.connect(this.grindNoiseFilter);
    this.grindNoiseFilter.connect(this.grindNoiseGain);
    this.grindNoiseGain.connect(this.engineBus);
    gn.start();

    // ---- vent procédural discret, toujours présent sous l'ambiance
    const wind = ctx.createBufferSource();
    wind.buffer = this.pink;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 430;
    windFilter.Q.value = 0.7;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.09;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 170;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.055;
    wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ambienceBus);
    wind.start();
    windLfo.start();

    void this.loadAudioFiles();
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const noise = Math.random() * 2 - 1;
        lp = lp * 0.68 + noise * 0.32;
        const env = Math.pow(1 - t, decay) * (i < ctx.sampleRate * 0.012 ? 0.55 : 1);
        data[i] = lp * env * 0.9;
      }
    }
    return buffer;
  }

  private async loadAudioFiles() {
    const ctx = this.ctx;
    if (!ctx || this.loadingPromise) return this.loadingPromise ?? Promise.resolve();
    const entries = Object.entries(TRACK_FILES) as [TrackKey, string][];
    this.loadingPromise = Promise.all(
      entries.map(async ([key, path]) => {
        try {
          const url = new URL(path, window.location.href).href;
          const response = await fetch(url, { cache: 'force-cache' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.arrayBuffer();
          const buffer = await decodeAudio(ctx, data);
          if (this.ctx !== ctx) return;
          this.buffers.set(key, buffer);
          this.loadedTracks.push(key);
        } catch {
          /* fichier absent ou décodage refusé : le repli synthé prend le relais */
        }
      }),
    ).then(() => {
      if (this.ctx !== ctx) return;
      const hasMusic = !!this.buffers.get(this.baseTrack) && this.buffers.has('fever');
      if (hasMusic && this.musicWanted) this.startFileMusic();
    });
    return this.loadingPromise;
  }

  private startFileMusic() {
    const ctx = this.ctx;
    const normal = this.buffers.get(this.baseTrack);
    const fever = this.buffers.get('fever');
    if (!ctx || !normal || !fever || !this.musicWanted) return;
    this.stopFileMusic(0.08);
    this.stopSynthMusic(0.25);
    const now = ctx.currentTime + 0.04;
    const makeLoop = (buffer: AudioBuffer, gainValue: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), now + 0.45);
      src.connect(gain);
      gain.connect(this.musicBus);
      src.start(now);
      return { src, gain };
    };
    this.normalNode = makeLoop(normal, this.fever ? 0.0001 : 1);
    this.feverNode = makeLoop(fever, this.fever ? 1 : 0.0001);
    if (!this.fever) this.feverNode.gain.gain.setValueAtTime(0.0001, now + 0.45);
    this.musicFileActive = true;
    this.musicBus.gain.setTargetAtTime(0.52, ctx.currentTime, 0.25);
    this.ambienceBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3);
    this.startAmbienceNode();
  }

  private startAmbienceNode() {
    const ctx = this.ctx;
    const buffer = this.buffers.get('ambience');
    if (!ctx || !buffer || this.ambienceNode) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.1);
    src.connect(gain);
    gain.connect(this.ambienceBus);
    src.start(ctx.currentTime + 0.02);
    this.ambienceNode = { src, gain };
    this.windGain.gain.setTargetAtTime(0.025, ctx.currentTime, 0.6);
  }

  private stopFileMusic(fade: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const node of [this.normalNode, this.feverNode]) {
      if (!node) continue;
      try {
        node.gain.gain.cancelScheduledValues(now);
        node.gain.gain.setTargetAtTime(0.0001, now, Math.max(0.02, fade / 3));
        node.src.stop(now + fade + 0.08);
      } catch {
        /* source déjà arrêtée */
      }
    }
    this.normalNode = null;
    this.feverNode = null;
    this.musicFileActive = false;
  }

  dispose() {
    this.stopMusic(0.05);
    this.stopSynthMusic(0.05);
    if (this.ambienceNode) {
      try {
        this.ambienceNode.src.stop();
      } catch {
        /* déjà arrêtée */
      }
      this.ambienceNode = null;
    }
    if (this.fanfareNode) {
      try {
        this.fanfareNode.stop();
      } catch {
        /* déjà arrêtée */
      }
      this.fanfareNode = null;
    }
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  /** Pause : baisse la musique et l'ambiance et applique un passe-bas doux. */
  setPaused(on: boolean) {
    this.paused = on;
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.pauseNode.gain.setTargetAtTime(on ? 0.32 : 1, t, 0.08);
    this.pauseFilter.frequency.setTargetAtTime(on ? 650 : 20000, t, 0.08);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.04);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Volumes separes musique, effets et ambiance (0..1). */
  setVolumes(music: number, sfx: number, ambience = 1) {
    this.musicVol = clamp01(Number.isFinite(music) ? music : 1);
    this.sfxVol = clamp01(Number.isFinite(sfx) ? sfx : 1);
    this.ambVol = clamp01(Number.isFinite(ambience) ? ambience : 1);
    const c = this.ctx;
    if (!c) return;
    this.musicVolNode.gain.setTargetAtTime(this.musicVol, c.currentTime, 0.04);
    this.sfxVolNode.gain.setTargetAtTime(this.sfxVol, c.currentTime, 0.04);
    this.ambVolNode.gain.setTargetAtTime(this.ambVol, c.currentTime, 0.04);
  }

  getVolumes() {
    return { music: this.musicVol, sfx: this.sfxVol, ambience: this.ambVol };
  }

  /** Baisse brievement la musique pour laisser passer un jingle ou un effet. */
  duckMusic(level = 0.45, hold = 0.45) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.duckNode.gain.cancelScheduledValues(t);
    this.duckNode.gain.setTargetAtTime(clamp01(level), t, 0.03);
    this.duckNode.gain.setTargetAtTime(1, t + Math.max(0.05, hold), 0.2);
  }

  // ---------------------------------------------------------------- sons continus
  updateEngine(rpm: number, boost: number, active: boolean) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const r = clamp01(rpm);
    const b = clamp01(boost);
    const f0 = 46 + r * 68 + b * 42;
    this.jetOsc1.frequency.setTargetAtTime(f0, t, 0.07);
    this.jetOsc2.frequency.setTargetAtTime(f0 * 1.502, t, 0.07);
    this.subOsc.frequency.setTargetAtTime(f0 * 0.5, t, 0.09);
    this.whineOsc.frequency.setTargetAtTime(240 + r * 1200 + b * 900, t, 0.07);
    this.whineFilter.frequency.setTargetAtTime(900 + r * 2200 + b * 3500, t, 0.08);
    this.jetFilter.frequency.setTargetAtTime(260 + r * 1100 + b * 3200, t, 0.09);
    this.jetNoiseFilter.frequency.setTargetAtTime(380 + r * 3200 + b * 9000, t, 0.09);
    const on = active ? 1 : 0.18;
    this.jetOscGain.gain.setTargetAtTime((0.09 + r * 0.08 + b * 0.06) * on, t, 0.09);
    this.jetNoiseGain.gain.setTargetAtTime((0.035 + r * 0.1 + b * 0.18) * on, t, 0.09);
    this.subGain.gain.setTargetAtTime((0.08 + r * 0.06 + b * 0.1) * on, t, 0.1);
    this.whineGain.gain.setTargetAtTime((0.012 + r * 0.03 + b * 0.06) * on, t, 0.08);
  }

  setDrift(intensity: number, slip01: number) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const i = clamp01(intensity);
    this.iceGain.gain.setTargetAtTime(i * 0.16, t, 0.05);
    this.iceHighGain.gain.setTargetAtTime(i * 0.055, t, 0.05);
    this.iceFilter.frequency.setTargetAtTime(1750 + clamp01(slip01) * 1100 + Math.random() * 140, t, 0.04);
  }

  setGrind(on: boolean) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.grindGain.gain.setTargetAtTime(on ? 0.075 : 0, t, 0.04);
    this.grindNoiseGain.gain.setTargetAtTime(on ? 0.028 : 0, t, 0.04);
  }

  // ---------------------------------------------------------------- outils
  private panned(pan: number): AudioNode {
    const c = this.ctx as AudioContext;
    if (typeof c.createStereoPanner !== 'function') return this.sfxBus;
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.sfxBus);
    return p;
  }

  private sendReverb(node: AudioNode, amount: number) {
    const c = this.ctx;
    if (!c || amount <= 0) return;
    const send = c.createGain();
    send.gain.value = Math.min(1, amount);
    node.connect(send);
    send.connect(this.reverb);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0, opts: ToneOpts = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + Math.max(0, delay);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = c.createGain();
    const atk = Math.max(0.002, Math.min(opts.attack ?? 0.008, dur * 0.5));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    const dest = opts.bus ?? (opts.pan !== undefined ? this.panned(opts.pan) : this.sfxBus);
    g.connect(dest);
    if (opts.reverb) this.sendReverb(g, opts.reverb);
    o.start(t);
    o.stop(t + dur + 0.06);
  }

  private noise(
    dur: number,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    q: number,
    gain: number,
    delay = 0,
    opts: NoiseOpts = {},
  ) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + Math.max(0, delay);
    const s = c.createBufferSource();
    s.buffer = opts.pink ? this.pink : this.white;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    const atk = Math.min(0.03, dur * 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    const dest = opts.bus ?? (opts.pan !== undefined ? this.panned(opts.pan) : this.sfxBus);
    g.connect(dest);
    if (opts.reverb) this.sendReverb(g, opts.reverb);
    s.start(t, Math.random() * 1.7);
    s.stop(t + dur + 0.06);
  }

  private bell(freq: number, delay: number, gain: number, dur = 0.55, opts: ToneOpts = {}) {
    const partials: [number, number, number][] = [
      [1, 1, 1],
      [2, 0.45, 0.62],
      [2.76, 0.3, 0.4],
      [4.07, 0.16, 0.26],
      [5.4, 0.09, 0.16],
    ];
    for (const [mult, g, decay] of partials) {
      this.tone(mult === 1 ? 'triangle' : 'sine', freq * mult, freq * mult, dur * decay, gain * g, delay, opts);
    }
  }

  private kick(delay: number, gain = 0.42, bus?: AudioNode) {
    this.tone('sine', 128, 42, 0.24, gain, delay, { attack: 0.004, bus });
    this.noise(0.03, 'highpass', 2200, 1400, 0.7, gain * 0.22, delay, { bus });
  }

  private snare(delay: number, gain = 0.2, bus?: AudioNode) {
    this.noise(0.16, 'bandpass', 1900, 900, 0.8, gain, delay, { reverb: 0.12, bus });
    this.tone('triangle', 190, 140, 0.1, gain * 0.5, delay, { bus });
  }

  private hat(delay: number, open: boolean, gain = 0.07, bus?: AudioNode) {
    this.noise(open ? 0.14 : 0.045, 'highpass', 7200, 9000, 0.9, gain, delay, { bus });
  }

  private padChord(freqs: number[], delay: number, dur: number, gain: number, bus?: AudioNode) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + Math.max(0, delay);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1300;
    filter.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.25, dur * 0.3));
    g.gain.setValueAtTime(gain, t + Math.max(0.26, dur - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    filter.connect(g);
    g.connect(bus ?? this.synthBus);
    for (const f of freqs) {
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        const og = c.createGain();
        og.gain.value = 0.28;
        o.connect(og);
        og.connect(filter);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }

  private brassChord(freqs: number[], delay: number, dur: number, gain: number, bus?: AudioNode) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + Math.max(0, delay);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.exponentialRampToValueAtTime(2800, t + 0.08);
    filter.frequency.exponentialRampToValueAtTime(900, t + dur);
    filter.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    filter.connect(g);
    g.connect(bus ?? this.sfxBus);
    this.sendReverb(g, 0.2);
    for (const f of freqs) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 8;
      o.connect(filter);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  // ---------------------------------------------------------------- effets
  whoosh() {
    this.noise(0.28, 'bandpass', 420, 3200, 1.3, 0.24, 0, { reverb: 0.18 });
    this.tone('triangle', 880, 1760, 0.18, 0.04, 0.04, { reverb: 0.2 });
    this.noise(0.12, 'highpass', 5000, 8000, 0.8, 0.05, 0.02);
  }

  snowThrow() {
    this.noise(0.18, 'bandpass', 1200, 4200, 1.4, 0.22, 0, { reverb: 0.12 });
    this.tone('sine', 220, 90, 0.14, 0.12);
    this.noise(0.08, 'highpass', 4000, 6000, 0.8, 0.08);
  }

  plop() {
    this.tone('sine', 210, 55, 0.22, 0.36, 0, { reverb: 0.12 });
    this.noise(0.09, 'lowpass', 700, 180, 0.7, 0.14);
    this.tone('triangle', 440, 220, 0.08, 0.05);
  }

  /** Arpege de clochettes, +1 demi-ton par palier de combo, panoramique optionnel. */
  chime(step: number, big = false, pan = 0) {
    const base = 523.25 * Math.pow(2, step / 12);
    const ratios = big ? [1, 1.25, 1.5, 2, 2.5, 3] : [1, 1.25, 1.5, 2];
    ratios.forEach((r, i) => {
      this.bell(base * r, i * 0.06, 0.13, 0.6, { pan: pan + (i % 2 === 0 ? -0.22 : 0.22), reverb: 0.35 });
      this.tone('sine', base * r * 2, base * r * 2, 0.3, 0.04, i * 0.06, { reverb: 0.3 });
    });
    if (big) {
      this.bell(base * 2, 0.05, 0.09, 0.85, { pan, reverb: 0.45 });
      this.tone('sawtooth', base / 2, base, 0.3, 0.04, 0, { reverb: 0.3 });
      this.noise(0.35, 'highpass', 5200, 8000, 0.8, 0.035, 0.02, { reverb: 0.35 });
    }
  }

  /** Carillon d'alerte du colis express. */
  expressAlert(pan = 0) {
    [880, 1174.66, 1567.98].forEach((f, i) => this.bell(f, i * 0.07, 0.1, 0.45, { pan: pan + (i - 1) * 0.25, reverb: 0.35 }));
    this.noise(0.22, 'bandpass', 900, 3600, 1.2, 0.12, 0, { reverb: 0.2 });
  }

  /** Fanfare courte de colis express livre. */
  expressDelivered(pan = 0) {
    [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => this.bell(f, i * 0.05, 0.1, 0.5, { pan: pan + (i - 2) * 0.16, reverb: 0.4 }));
    this.tone('triangle', 523.25, 1046.5, 0.28, 0.06, 0, { reverb: 0.3 });
    this.noise(0.25, 'highpass', 5200, 8000, 0.8, 0.04, 0.04, { reverb: 0.3 });
  }

  /** Carillon discret d'entree de quartier. */
  districtChime() {
    [392, 523.25, 659.25].forEach((f, i) => this.bell(f, i * 0.12, 0.055, 0.7, { pan: (i - 1) * 0.2, reverb: 0.5 }));
  }

  /** Petit carillon d'etoile collectee. */
  star(gold = false, pan = 0) {
    const base = gold ? 1318.51 : 1046.5;
    this.bell(base, 0, 0.07, 0.34, { pan: pan + (gold ? 0.25 : -0.15), reverb: 0.4 });
    this.bell(base * 1.5, 0.045, 0.05, 0.26, { pan: pan + (gold ? -0.2 : 0.2), reverb: 0.4 });
    this.tone('sine', base * 2, base * 2, 0.14, 0.025, 0.02, { reverb: 0.3 });
    if (gold) this.noise(0.18, 'highpass', 6000, 9000, 0.8, 0.03, 0, { reverb: 0.3 });
  }

  /** Arpege de voeu exauce. */
  wish() {
    this.duckMusic(0.55, 0.5);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
    notes.forEach((f, i) => this.bell(f, i * 0.045, 0.08, 0.5, { pan: (i - 3) * 0.18, reverb: 0.45 }));
    this.tone('sine', 130.81, 523.25, 0.55, 0.08, 0, { reverb: 0.3 });
    this.noise(0.55, 'bandpass', 600, 6000, 1.0, 0.1, 0, { reverb: 0.35 });
  }

  extinguish() {
    this.noise(0.5, 'highpass', 5200, 1200, 0.8, 0.22, 0, { reverb: 0.25 });
    this.tone('sine', 1500, 320, 0.35, 0.08, 0.02, { reverb: 0.25 });
    this.noise(0.25, 'bandpass', 2400, 600, 1.2, 0.08, 0.12);
    this.tone('sine', 180, 70, 0.2, 0.15, 0.05);
  }

  burned() {
    this.noise(0.32, 'bandpass', 420, 140, 0.9, 0.22, 0, { reverb: 0.15 });
    this.tone('sawtooth', 230, 65, 0.32, 0.1);
    this.tone('sine', 110, 45, 0.28, 0.2);
    this.noise(0.2, 'highpass', 3000, 1500, 0.8, 0.04, 0.05);
  }

  jump() {
    this.tone('sine', 170, 560, 0.2, 0.16, 0, { reverb: 0.15 });
    this.noise(0.2, 'bandpass', 900, 2800, 1.1, 0.11, 0, { reverb: 0.1 });
    this.tone('triangle', 340, 1120, 0.14, 0.05, 0.02);
  }

  land(strength: number) {
    const s = Math.max(0, Math.min(30, strength));
    this.tone('sine', 120, 42, 0.2, Math.min(0.42, 0.12 + s * 0.015), 0, { reverb: 0.15 });
    this.noise(0.12, 'lowpass', 1100, 220, 0.7, 0.08 + s * 0.008);
    this.noise(0.07, 'bandpass', 2600, 1400, 1, 0.04 + s * 0.004, 0.01);
    this.tone('triangle', 70, 35, 0.16, 0.12, 0.01);
  }

  bump(strength: number) {
    const s = Math.max(0, Math.min(20, strength));
    this.tone('sine', 150, 38, 0.24, Math.min(0.5, 0.16 + s * 0.02), 0, { reverb: 0.18 });
    this.noise(0.16, 'lowpass', 1400, 240, 0.7, 0.16 + s * 0.01);
    this.noise(0.06, 'highpass', 3200, 2200, 0.8, 0.05, 0.01);
    this.tone('square', 90, 45, 0.1, 0.04);
  }

  smash() {
    this.noise(0.3, 'bandpass', 1600, 420, 0.8, 0.26, 0, { reverb: 0.22 });
    this.tone('triangle', 560, 170, 0.16, 0.1, 0, { reverb: 0.2 });
    this.noise(0.12, 'highpass', 4200, 2200, 0.8, 0.1, 0.03);
    for (let i = 0; i < 4; i++) {
      this.tone('triangle', 1200 - i * 230, 500 - i * 100, 0.06, 0.04, 0.04 + i * 0.03, {
        pan: (i - 1.5) * 0.3,
        reverb: 0.2,
      });
    }
    this.tone('sine', 130, 45, 0.2, 0.2);
  }

  tierUp(tier: number) {
    const f = [880, 1174.66, 1567.98][Math.max(0, Math.min(2, tier - 1))];
    this.bell(f, 0, 0.14, 0.4, { reverb: 0.35 });
    this.bell(f * 1.5, 0.06, 0.08, 0.35, { reverb: 0.35 });
    this.tone('triangle', f * 2, f * 2, 0.2, 0.05, 0.04, { reverb: 0.25 });
    this.noise(0.12, 'highpass', 5000, 7000, 0.8, 0.04, 0.02);
  }

  boost(tier: number) {
    const t = Math.max(1, Math.min(3, tier));
    this.noise(0.55 + 0.15 * t, 'bandpass', 350, 6200, 0.9, 0.28 + 0.05 * t, 0, { reverb: 0.2 });
    this.tone('sawtooth', 90, 90 + 150 * t, 0.55, 0.1, 0, { reverb: 0.15 });
    this.tone('sine', 70 + 10 * t, 34, 0.45, 0.32, 0, { reverb: 0.1 });
    if (t >= 2) {
      this.bell(523.25 * Math.pow(2, t - 1), 0.05, 0.09, 0.6, { reverb: 0.35 });
      this.tone('triangle', 220, 880 + t * 220, 0.45, 0.06, 0.02, { reverb: 0.2 });
    }
    if (t === 3) {
      for (let i = 0; i < 5; i++) {
        this.bell(659.25 * Math.pow(2, i / 4), 0.08 + i * 0.05, 0.07, 0.6, { pan: (i - 2) * 0.25, reverb: 0.4 });
      }
    }
  }

  barrelRoll() {
    this.tone('triangle', 620, 1280, 0.18, 0.1, 0, { pan: -0.35, reverb: 0.2 });
    this.tone('triangle', 1280, 2360, 0.22, 0.09, 0.1, { pan: 0.35, reverb: 0.25 });
    this.noise(0.3, 'bandpass', 900, 3200, 1.2, 0.08, 0, { reverb: 0.15 });
    this.bell(1046.5, 0.18, 0.07, 0.4, { reverb: 0.3 });
  }

  grindStart() {
    this.noise(0.2, 'highpass', 3200, 7000, 0.9, 0.24, 0, { reverb: 0.15 });
    this.tone('square', 1700, 720, 0.14, 0.06, 0, { reverb: 0.15 });
    this.tone('sawtooth', 260, 520, 0.2, 0.05, 0.01);
    this.bell(2093, 0.04, 0.04, 0.2, { reverb: 0.2 });
  }

  rescue() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.bell(f, i * 0.055, 0.08, 0.5, { pan: (i - 2.5) * 0.2, reverb: 0.4 });
    });
    this.noise(0.55, 'bandpass', 500, 4200, 1.1, 0.14, 0, { reverb: 0.2 });
    this.tone('sawtooth', 220, 1500, 0.5, 0.05, 0.02);
    this.tone('sine', 110, 60, 0.4, 0.14, 0.05);
  }

  countdown(go: boolean) {
    if (go) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, i * 0.012, 0.1, 0.5, { reverb: 0.35 }));
      this.tone('square', 1046.5, 1046.5, 0.35, 0.05, 0, { reverb: 0.3 });
      this.tone('sine', 130.81, 65.4, 0.35, 0.3, 0, { reverb: 0.15 });
      this.noise(0.3, 'highpass', 4000, 7000, 0.8, 0.08, 0, { reverb: 0.25 });
    } else {
      this.tone('sine', 660, 660, 0.2, 0.16, 0, { reverb: 0.3 });
      this.tone('square', 330, 330, 0.12, 0.05);
      this.noise(0.05, 'highpass', 3000, 3000, 0.7, 0.03);
    }
  }

  warn() {
    const c = this.ctx;
    if (!c || c.currentTime - this.lastBeep < 0.45) return;
    this.lastBeep = c.currentTime;
    this.warnStep = (this.warnStep + 1) % 2;
    const f = this.warnStep === 0 ? 880 : 932.33;
    this.tone('square', f, f, 0.08, 0.07, 0, { reverb: 0.15 });
    this.tone('sine', f * 2, f * 2, 0.06, 0.03);
  }

  feverStart() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, i) => this.bell(f, i * 0.05, 0.09, 0.55, { pan: (i - 2.5) * 0.16, reverb: 0.4 }));
    this.noise(0.45, 'bandpass', 400, 6500, 0.9, 0.14, 0, { reverb: 0.25 });
    this.tone('sawtooth', 130.81, 523.25, 0.4, 0.06, 0, { reverb: 0.25 });
    this.tone('sine', 65.41, 130.81, 0.4, 0.15, 0, { reverb: 0.15 });
  }

  timeUp() {
    this.stopMusic(0.9);
    this.tone('sawtooth', 440, 80, 0.9, 0.16, 0, { reverb: 0.25 });
    this.tone('triangle', 330, 60, 1, 0.12, 0.1, { reverb: 0.2 });
    this.noise(0.5, 'lowpass', 1200, 200, 0.7, 0.08);
    this.tone('sine', 60, 30, 0.8, 0.2);
  }

  playResults() {
    const c = this.ctx;
    if (!c) return;
    this.duckMusic(0.4, 0.7);
    if (this.fanfareNode) {
      try {
        this.fanfareNode.stop();
      } catch {
        /* déjà arrêtée */
      }
      this.fanfareNode = null;
    }
    const buffer = this.buffers.get('fanfare');
    if (buffer) {
      const src = c.createBufferSource();
      src.buffer = buffer;
      const g = c.createGain();
      g.gain.value = 0.9;
      src.connect(g);
      g.connect(this.sfxBus);
      this.sendReverb(g, 0.08);
      src.start();
      this.fanfareNode = src;
      return;
    }
    // repli synthé : petite fanfare de fin
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1046.5, 1567.98];
    melody.forEach((f, i) => this.bell(f, i * 0.12, 0.11, 0.65, { pan: (i - 3) * 0.12, reverb: 0.4 }));
    this.brassChord([261.63, 329.63, 392], 0, 0.55, 0.12);
    this.brassChord([349.23, 440, 523.25], 0.6, 0.55, 0.12);
    this.brassChord([392, 493.88, 587.33], 1.2, 0.55, 0.12);
    this.brassChord([523.25, 659.25, 783.99, 1046.5], 1.8, 0.9, 0.13);
    this.kick(0, 0.3);
    this.kick(1.2, 0.3);
    this.kick(1.8, 0.35);
    this.noise(1.4, 'highpass', 5200, 8000, 0.8, 0.04, 1.8, { reverb: 0.4 });
  }

  ui(kind: UiSound) {
    if (kind === 'click') {
      this.tone('triangle', 880, 1120, 0.06, 0.05, 0, { reverb: 0.12 });
      return;
    }
    if (kind === 'back') {
      this.bell(659.25, 0, 0.06, 0.2, { reverb: 0.25 });
      this.bell(440, 0.05, 0.06, 0.24, { reverb: 0.25 });
      return;
    }
    if (kind === 'confirm') {
      this.bell(659.25, 0, 0.07, 0.25, { reverb: 0.28 });
      this.bell(880, 0.06, 0.07, 0.3, { reverb: 0.28 });
      return;
    }
    // start : accord de lancement
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, i * 0.03, 0.08, 0.5, { reverb: 0.35 }));
    this.noise(0.35, 'bandpass', 500, 4200, 1.1, 0.1, 0, { reverb: 0.2 });
    this.tone('sine', 130.81, 65.41, 0.3, 0.2);
  }

  // ---------------------------------------------------------------- musique
  startMusic(track: 'normal' | 'tempete' = 'normal') {
    this.musicWanted = true;
    this.baseTrack = track === 'tempete' ? 'tempete' : 'normal';
    if (!this.ctx) return;
    const c = this.ctx;
    if (this.fanfareNode) {
      try {
        this.fanfareNode.stop();
      } catch {
        /* déjà arrêtée */
      }
      this.fanfareNode = null;
    }
    this.ambienceBus.gain.setTargetAtTime(0.55, c.currentTime, 0.3);
    if (this.buffers.get(this.baseTrack) && this.buffers.has('fever')) {
      this.startFileMusic();
      return;
    }
    this.startSynthMusic();
    void this.loadAudioFiles();
  }

  stopMusic(fade = 0.6) {
    this.musicWanted = false;
    this.stopFileMusic(fade);
    this.stopSynthMusic(fade);
    const c = this.ctx;
    if (c) this.ambienceBus.gain.setTargetAtTime(0.78, c.currentTime, 0.4);
  }

  setFever(f: boolean) {
    if (this.fever === f) return;
    this.fever = f;
    const c = this.ctx;
    if (!c || !this.musicFileActive) return;
    const t = c.currentTime;
    if (this.normalNode) this.normalNode.gain.gain.setTargetAtTime(f ? 0.0001 : 1, t, 0.16);
    if (this.feverNode) this.feverNode.gain.gain.setTargetAtTime(f ? 1 : 0.0001, t, 0.16);
  }

  private startSynthMusic() {
    const c = this.ctx;
    if (!c || this.musicTimer !== null) return;
    this.synthBus.gain.cancelScheduledValues(c.currentTime);
    this.synthBus.gain.setTargetAtTime(0.62, c.currentTime, 0.2);
    this.nextNote = c.currentTime + 0.08;
    this.stepIdx = 0;
    this.musicTimer = window.setInterval(() => this.scheduleSynthMusic(), 50);
    this.scheduleSynthMusic();
  }

  private stopSynthMusic(fade = 0.3) {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    const c = this.ctx;
    if (!c) return;
    this.synthBus.gain.cancelScheduledValues(c.currentTime);
    this.synthBus.gain.setTargetAtTime(0.0001, c.currentTime, Math.max(0.02, fade / 3));
  }

  private scheduleSynthMusic() {
    const c = this.ctx;
    if (!c) return;
    const bpm = this.fever ? 156 : 124;
    const stepDur = 60 / bpm / 4;
    while (this.nextNote < c.currentTime + 0.28) {
      this.synthStep(this.stepIdx, Math.max(0, this.nextNote - c.currentTime), stepDur);
      this.nextNote += stepDur;
      this.stepIdx = (this.stepIdx + 1) % MUSIC_STEPS;
    }
  }

  private synthStep(step: number, delay: number, stepDur: number) {
    const bar = Math.floor(step / 16) % 4;
    const k = step % 16;
    const chord = CHORDS[bar];
    const fever = this.fever;
    const bus = this.synthBus;
    // batterie
    const kickHere = fever ? k % 4 === 0 : k === 0 || k === 8 || (k === 6 && bar % 2 === 1);
    if (kickHere) this.kick(delay, fever ? 0.38 : 0.34, bus);
    if (k === 4 || k === 12) this.snare(delay, fever ? 0.19 : 0.16, bus);
    if (fever ? k % 2 === 0 : k % 4 === 0) this.hat(delay, k === 14, fever ? 0.06 : 0.05, bus);
    if (k === 10) this.hat(delay, false, 0.035, bus);
    // basse
    const bassNote = chord.root + (k === 6 || k === 14 ? 12 : k === 11 ? 7 : 0);
    if (k % 2 === 0 || fever) {
      this.tone('sawtooth', toHz(bassNote), toHz(bassNote), stepDur * 1.7, fever ? 0.075 : 0.065, delay, {
        attack: 0.006,
        bus,
      });
      this.tone('square', toHz(bassNote - 12), toHz(bassNote - 12), stepDur * 1.4, 0.035, delay, { bus });
    }
    // nappe et arpèges
    if (k === 0) this.padChord(chord.chord.map(toHz), delay, stepDur * 16, 0.035, bus);
    const arpNote = chord.chord[0] + chord.arp[step % chord.arp.length];
    this.tone('triangle', toHz(arpNote + 12), toHz(arpNote + 12), stepDur * 1.2, fever ? 0.028 : 0.022, delay, {
      reverb: 0.18,
      bus,
    });
    // mélodie et grelots
    if (k % 2 === 0) {
      const mel = chord.chord[0] + MELODY[(step / 2) % MELODY.length];
      this.tone('sawtooth', toHz(mel + 12), toHz(mel + 12), stepDur * 1.7, fever ? 0.032 : 0.026, delay, {
        attack: 0.012,
        reverb: 0.2,
        bus,
      });
    }
    if (k % 4 === 2) this.noise(0.06, 'highpass', 7000, 9000, 1, fever ? 0.03 : 0.022, delay, { bus });
    if (fever && k % 8 === 0) this.bell(toHz(chord.chord[2] + 24), delay, 0.035, 0.35, { reverb: 0.25, bus });
  }
}
