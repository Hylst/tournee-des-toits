// ============================================================================
//  ProceduralAudioSynth : 100 % Web Audio API (0 fichier audio)
//   • Turbine : sawtooth grave + bruit rose filtré (cutoff ↑ avec la vitesse, explose au turbo)
//   • Crissement de glace : bruit blanc → passe-bande résonant 2400 Hz modulé par le dérapage
//   • Lancer : whoosh · Livraison : plop grave + arpège de clochettes (triangle),
//     fondamentale +1 demi-ton à chaque palier de combo · Grelots harmoniques en musique
// ============================================================================

export class ProceduralAudioSynth {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private white!: AudioBuffer;
  private pink!: AudioBuffer;
  muted = false;

  private jetFilter!: BiquadFilterNode;
  private jetOsc1!: OscillatorNode;
  private jetOsc2!: OscillatorNode;
  private jetOscGain!: GainNode;
  private jetNoiseFilter!: BiquadFilterNode;
  private jetNoiseGain!: GainNode;

  private iceFilter!: BiquadFilterNode;
  private iceGain!: GainNode;
  private grindGain!: GainNode;
  private grindFilter!: BiquadFilterNode;

  private musicGain!: GainNode;
  private musicTimer: number | null = null;
  private nextNote = 0;
  private stepIdx = 0;
  private fever = false;
  private lastBeep = 0;

  get ready() {
    return this.ctx !== null;
  }

  /** À appeler dans un geste utilisateur (clic sur "LANCER LES RÉACTEURS"). */
  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // buffers de bruit
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const p = this.pink.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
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

    // ---- turbine
    this.jetFilter = ctx.createBiquadFilter();
    this.jetFilter.type = 'lowpass';
    this.jetFilter.frequency.value = 300;
    this.jetFilter.Q.value = 2;
    this.jetOscGain = ctx.createGain();
    this.jetOscGain.gain.value = 0;
    this.jetOsc1 = ctx.createOscillator();
    this.jetOsc1.type = 'sawtooth';
    this.jetOsc1.frequency.value = 50;
    this.jetOsc2 = ctx.createOscillator();
    this.jetOsc2.type = 'sawtooth';
    this.jetOsc2.frequency.value = 75.4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    this.jetOsc1.connect(this.jetFilter);
    this.jetOsc2.connect(g2);
    g2.connect(this.jetFilter);
    this.jetFilter.connect(this.jetOscGain);
    this.jetOscGain.connect(this.master);
    this.jetOsc1.start();
    this.jetOsc2.start();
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
    this.jetNoiseGain.connect(this.master);
    jn.start();

    // ---- crissement de glace
    const ice = ctx.createBufferSource();
    ice.buffer = this.white;
    ice.loop = true;
    this.iceFilter = ctx.createBiquadFilter();
    this.iceFilter.type = 'bandpass';
    this.iceFilter.frequency.value = 2400;
    this.iceFilter.Q.value = 9;
    this.iceGain = ctx.createGain();
    this.iceGain.gain.value = 0;
    ice.connect(this.iceFilter);
    this.iceFilter.connect(this.iceGain);
    this.iceGain.connect(this.master);
    ice.start();

    // ---- grind électrique
    const go = ctx.createOscillator();
    go.type = 'sawtooth';
    go.frequency.value = 170;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 31;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 60;
    lfo.connect(lfoG);
    lfoG.connect(go.frequency);
    this.grindFilter = ctx.createBiquadFilter();
    this.grindFilter.type = 'bandpass';
    this.grindFilter.frequency.value = 1900;
    this.grindFilter.Q.value = 3;
    this.grindGain = ctx.createGain();
    this.grindGain.gain.value = 0;
    go.connect(this.grindFilter);
    this.grindFilter.connect(this.grindGain);
    this.grindGain.connect(this.master);
    go.start();
    lfo.start();

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.7;
    this.musicGain.connect(this.master);
  }

  dispose() {
    this.stopMusic();
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ---------------------------------------------------------------- sons continus
  updateEngine(rpm: number, boost: number, active: boolean) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const f0 = 48 + rpm * 72 + boost * 44;
    this.jetOsc1.frequency.setTargetAtTime(f0, t, 0.06);
    this.jetOsc2.frequency.setTargetAtTime(f0 * 1.5, t, 0.06);
    this.jetFilter.frequency.setTargetAtTime(240 + rpm * 900 + boost * 2600, t, 0.08);
    this.jetNoiseFilter.frequency.setTargetAtTime(450 + rpm * 3600 + boost * 9500, t, 0.08);
    const on = active ? 1 : 0.25;
    this.jetOscGain.gain.setTargetAtTime((0.1 + rpm * 0.09 + boost * 0.07) * on, t, 0.08);
    this.jetNoiseGain.gain.setTargetAtTime((0.04 + rpm * 0.12 + boost * 0.22) * on, t, 0.08);
  }

  setDrift(intensity: number, slip01: number) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.iceGain.gain.setTargetAtTime(intensity * 0.17, t, 0.05);
    this.iceFilter.frequency.setTargetAtTime(2000 + slip01 * 900 + Math.random() * 120, t, 0.04);
  }

  setGrind(on: boolean) {
    const c = this.ctx;
    if (!c) return;
    this.grindGain.gain.setTargetAtTime(on ? 0.07 : 0, c.currentTime, 0.04);
  }

  // ---------------------------------------------------------------- outils
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0, out?: AudioNode) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(out ?? this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.white;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- effets
  whoosh() {
    this.noise(0.26, 'bandpass', 500, 2800, 1.6, 0.28);
  }
  snowThrow() {
    this.noise(0.22, 'bandpass', 900, 3600, 1.2, 0.22);
    this.tone('sine', 700, 1400, 0.1, 0.05);
  }
  plop() {
    this.tone('sine', 230, 60, 0.22, 0.38);
    this.noise(0.08, 'lowpass', 600, 200, 0.7, 0.14);
  }
  /** arpège de clochettes ; step = palier de combo (+1 demi-ton par palier) */
  chime(step: number, big = false) {
    const base = 523.25 * Math.pow(2, step / 12);
    const ratios = big ? [1, 1.25, 1.5, 2, 2.5, 3] : [1, 1.25, 1.5, 2];
    ratios.forEach((r, i) => {
      this.tone('triangle', base * r, base * r, 0.5, 0.15, i * 0.065);
      this.tone('sine', base * r * 2, base * r * 2, 0.35, 0.05, i * 0.065);
    });
  }
  extinguish() {
    this.noise(0.45, 'highpass', 4000, 1500, 0.8, 0.26);
    this.tone('sine', 900, 300, 0.25, 0.1);
  }
  burned() {
    this.noise(0.3, 'bandpass', 300, 120, 1.0, 0.25);
    this.tone('sawtooth', 220, 70, 0.3, 0.08);
  }
  jump() {
    this.tone('sine', 160, 520, 0.18, 0.18);
    this.noise(0.18, 'bandpass', 800, 2400, 1.2, 0.12);
  }
  land(strength: number) {
    this.tone('sine', 110, 45, 0.18, Math.min(0.4, 0.1 + strength * 0.02));
    this.noise(0.1, 'lowpass', 900, 200, 0.7, 0.08 + strength * 0.01);
  }
  bump(strength: number) {
    this.tone('sine', 130, 38, 0.22, Math.min(0.5, 0.15 + strength * 0.02));
    this.noise(0.14, 'lowpass', 1200, 250, 0.7, 0.18);
  }
  smash() {
    this.noise(0.28, 'bandpass', 1100, 400, 0.9, 0.3);
    this.tone('triangle', 520, 180, 0.15, 0.1);
  }
  tierUp(tier: number) {
    const f = [880, 1174.7, 1568][Math.min(2, tier - 1)];
    this.tone('triangle', f, f, 0.25, 0.14);
    this.tone('sine', f * 2, f * 2, 0.2, 0.05);
  }
  boost(tier: number) {
    this.noise(0.6 + tier * 0.2, 'bandpass', 400, 6000, 0.8, 0.3 + tier * 0.06);
    this.tone('sawtooth', 90, 90 + tier * 160, 0.5, 0.12);
    if (tier >= 2) this.tone('sine', 60, 30, 0.4, 0.4);
  }
  barrelRoll() {
    this.tone('triangle', 700, 1400, 0.18, 0.12);
    this.tone('triangle', 1400, 2100, 0.2, 0.1, 0.1);
  }
  grindStart() {
    this.noise(0.18, 'highpass', 3000, 6000, 0.9, 0.3);
    this.tone('square', 1500, 700, 0.12, 0.05);
  }
  rescue() {
    this.tone('sawtooth', 200, 1700, 0.55, 0.12);
    this.tone('triangle', 400, 2400, 0.55, 0.08, 0.05);
  }
  countdown(go: boolean) {
    if (go) {
      this.tone('square', 1320, 1320, 0.45, 0.12);
      this.tone('triangle', 660, 660, 0.45, 0.14);
    } else this.tone('sine', 660, 660, 0.22, 0.2);
  }
  warn() {
    const c = this.ctx;
    if (!c || c.currentTime - this.lastBeep < 0.45) return;
    this.lastBeep = c.currentTime;
    this.tone('square', 880, 880, 0.09, 0.09);
  }
  feverStart() {
    this.chime(7, true);
    this.tone('sawtooth', 120, 480, 0.5, 0.1);
  }
  timeUp() {
    this.tone('sawtooth', 440, 80, 0.9, 0.2);
    this.tone('triangle', 330, 60, 1.0, 0.15, 0.1);
  }

  // ---------------------------------------------------------------- musique (grelots harmoniques)
  startMusic() {
    const c = this.ctx;
    if (!c || this.musicTimer !== null) return;
    this.nextNote = c.currentTime + 0.1;
    this.stepIdx = 0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 90);
  }
  stopMusic() {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
  setFever(f: boolean) {
    this.fever = f;
  }

  private bell(freq: number, t: number, gain: number) {
    const c = this.ctx;
    if (!c) return;
    for (const [mult, g, dec] of [
      [1, 1, 0.55],
      [2.76, 0.35, 0.25],
      [5.4, 0.12, 0.12],
    ] as const) {
      const o = c.createOscillator();
      o.type = mult === 1 ? 'triangle' : 'sine';
      o.frequency.value = freq * mult;
      const gn = c.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(gain * g, t + 0.006);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(gn);
      gn.connect(this.musicGain);
      o.start(t);
      o.stop(t + dec + 0.05);
    }
  }

  private scheduleMusic() {
    const c = this.ctx;
    if (!c) return;
    const bpm = this.fever ? 156 : 124;
    const stepDur = 60 / bpm / 2;
    // Do, La mineur, Fa, Sol
    const roots = [60, 57, 53, 55];
    const toHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const arp = [0, 4, 7, 12, 7, 4, 7, 12];
    const melody = [12, 14, 16, 14, 12, 9, 12, 7, 9, 12, 14, 12, 9, 7, 9, 4];
    while (this.nextNote < c.currentTime + 0.3) {
      const s = this.stepIdx;
      const bar = Math.floor(s / 8) % 4;
      const k = s % 8;
      const root = roots[bar];
      const minor = bar === 1;
      const iv = arp[k];
      const note = root + (minor && iv === 4 ? 3 : iv) + 12;
      this.bell(toHz(note), this.nextNote, 0.05);
      if (s % 2 === 0) this.bell(toHz(root + melody[(s / 2) % 16] + 12), this.nextNote, 0.045);
      if (k === 0 || k === 4) this.tone('sine', toHz(root - 24), toHz(root - 24), stepDur * 3, 0.07, this.nextNote - c.currentTime, this.musicGain);
      // grelots (bruit haute fréquence sur les contretemps)
      if (k % 2 === 1) {
        const t0 = this.nextNote - c.currentTime;
        this.noise(0.06, 'highpass', 7000, 9000, 1.0, 0.03, t0);
      }
      if (this.fever) this.bell(toHz(note + 12), this.nextNote + stepDur / 2, 0.03);
      this.nextNote += stepDur;
      this.stepIdx++;
    }
  }
}
