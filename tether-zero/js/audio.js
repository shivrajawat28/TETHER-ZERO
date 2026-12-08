/**
 * Lightweight Web Audio API sound & ambient synth engine.
 * Respects browser autoplay rules and produces all audio procedurally.
 */

export class AudioEngine {
  constructor(initialEnabled = true) {
    this.enabled = initialEnabled;
    this.forcedMute = false;
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambientStarted = false;
    this.ambientNodes = [];
    this.noiseBuffer = null;
  }

  isEffectivelyEnabled() {
    return this.enabled && !this.forcedMute;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isEffectivelyEnabled() ? 0.85 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.2;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.ambientStarted && this.isEffectivelyEnabled()) {
      this._startAmbient();
    }
    return true;
  }

  _syncMasterGain() {
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      const active = this.isEffectivelyEnabled();
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(active ? 0.85 : 0, now, 0.03);
      if (active && !this.ambientStarted) {
        this._startAmbient();
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._syncMasterGain();
  }

  setForcedMute(muted) {
    this.forcedMute = Boolean(muted);
    this._syncMasterGain();
  }

  suspendForBackground(hidden) {
    if (!this.ctx) return;
    if (hidden && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!hidden && this.ctx.state === 'suspended' && this.isEffectivelyEnabled()) {
      this.ctx.resume().catch(() => {});
    }
  }

  setPaused(paused) {
    if (!this.musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(paused ? 0.08 : 0.2, now, 0.08);
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.4;
    filter.connect(this.musicGain);

    // Slow filter LFO for living space drone
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const freqs = [55, 110, 164.81, 220]; // A1, A2, E3, A3 ambient fifth chord
    const types = ['sine', 'triangle', 'sine', 'sine'];
    const gains = [0.32, 0.16, 0.11, 0.08];

    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = types[idx];
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      g.gain.value = gains[idx];
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      this.ambientNodes.push(osc, g);
    });
    this.ambientNodes.push(lfo, lfoGain, filter);
  }

  _ready() {
    return this.isEffectivelyEnabled() && this.ctx && this.ctx.state === 'running';
  }

  playAttach() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.075);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playRelease(perfect = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(perfect ? 440 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(perfect ? 880 : 590, now + 0.13);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(perfect ? 0.32 : 0.2, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    if (perfect) {
      const shimmer = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(659.25, now + 0.02);
      shimmer.frequency.exponentialRampToValueAtTime(1318.5, now + 0.18);
      sg.gain.setValueAtTime(0.18, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      shimmer.connect(sg);
      sg.connect(this.sfxGain);
      shimmer.start(now + 0.02);
      shimmer.stop(now + 0.25);
    }
  }

  playOrb(multiplier = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const base = 587.33 * (1 + Math.min(8, multiplier - 1) * 0.045);

    [1, 1.498].forEach((ratio, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.035;
      osc.frequency.setValueAtTime(base * ratio, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playNearMiss() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.16);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.35, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  playShock() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);

    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCollision() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.55);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.6);

    // Sub-bass impact drop
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(130, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    sg.gain.setValueAtTime(0.5, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.5);
  }

  playOutOfRange() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.06);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playClick() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.04);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playAchievement() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }
}
