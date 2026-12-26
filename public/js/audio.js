// Complete procedural Web Audio music, ambience & sound-effects system
// Zero copyrighted assets, ₹0 budget, works offline on mobile & desktop.

const WORLD_SCALES = {
  // Enchanted Forest: warm C major pentatonic
  1: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25],
  // Mystery Mountains: crisp D Dorian / minor
  2: [293.66, 329.63, 349.23, 440.00, 493.88, 523.25, 587.33, 659.25],
  // Lost Underwater Kingdom: dreamy F Lydian
  3: [174.61, 220.00, 246.94, 261.63, 329.63, 349.23, 440.00, 493.88],
  // Sky Kingdom: airy G major
  4: [392.00, 440.00, 493.88, 587.33, 659.25, 783.99, 880.00, 987.77],
  // Final Kingdom Castle: heroic A harmonic / minor-to-major
  5: [220.00, 261.63, 329.63, 392.00, 440.00, 493.88, 523.25, 659.25]
};

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.settings = {
      masterVolume: 0.75,
      musicVolume: 0.45,
      sfxVolume: 0.85,
      muted: false
    };
    this.currentWorld = 0; // 0 = menu
    this.musicTimer = null;
    this.stepIndex = 0;
    this.ambienceNodes = [];
    this.noiseBuffer = null;
    this.unlocked = false;
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
    this.ambienceGain.gain.setTargetAtTime(this.settings.musicVolume * 0.55, now, 0.08);
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => this.ensureMusicStarted()).catch(() => {});
      } else {
        this.ensureMusicStarted();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambienceGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-build reusable white/pink noise buffer
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 2, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    this.noiseBuffer = buf;

    this.applySettings(this.settings);
    this.unlocked = true;

    // Browsers require a user gesture before audio can play. Wait until the
    // AudioContext is actually running before starting the HOME soundtrack.
    const start = () => this.ensureMusicStarted();
    if (this.ctx.state === 'suspended') this.ctx.resume().then(start).catch(() => {});
    else start();
  }

  ensureMusicStarted() {
    if (!this.ctx || this.ctx.state !== 'running' || this.musicTimer !== null) return;
    this.currentWorld = this.currentWorld || 1;
    this.stepIndex = 0;
    this.startAmbience(this.currentWorld);
    this.startMusicLoop(this.currentWorld);
  }

  setWorldTheme(worldId) {
    if (this.currentWorld === worldId) return;
    this.currentWorld = worldId;
    if (!this.unlocked) return;
    this.stopAmbience();
    this.startAmbience(worldId);
    this.startMusicLoop(worldId || 1);
  }

  stopAmbience() {
    for (const node of this.ambienceNodes) {
      try {
        node.stop?.();
        node.disconnect?.();
      } catch {}
    }
    this.ambienceNodes = [];
  }

  startAmbience(worldId) {
    if (!this.ctx || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (worldId === 1) {
      // Forest gentle breeze + soft brook/waterfall hiss
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.65;
      gain.gain.value = 0.09;
    } else if (worldId === 2) {
      // Mountain wind
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 2.0;
      gain.gain.value = 0.14;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.13;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.ambienceNodes.push(lfo, lfoGain);
    } else if (worldId === 3) {
      // Underwater low rumble
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      gain.gain.value = 0.16;
    } else if (worldId === 4) {
      // High sky airy wind
      filter.type = 'highpass';
      filter.frequency.value = 780;
      gain.gain.value = 0.05;
    } else {
      // Castle echoing hall
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      gain.gain.value = 0.1;
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceGain);
    src.start();
    this.ambienceNodes.push(src, filter, gain);
  }

  startMusicLoop(worldId) {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Original upbeat co-op party soundtrack: punchy four-on-the-floor drums,
    // bouncy bass, bright synth chords and a playful hook. No sampled songs.
    const scale = WORLD_SCALES[worldId] || WORLD_SCALES[1];
    const bpm = worldId === 3 ? 124 : worldId === 5 ? 132 : 128;
    const beatMs = 60000 / bpm;
    const melody = [0, 2, 4, 2, 5, 4, 2, 6, 4, 2, 5, 7, 6, 5, 2, 4];
    const chords = worldId === 2 || worldId === 5
      ? [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 1]]
      : [[0, 2, 4], [4, 6, 1], [5, 7, 2], [3, 5, 0]];

    const voice = (frequency, type, peak, duration, when, destination = this.musicGain) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, when);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), when + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(env);
      env.connect(destination);
      osc.start(when);
      osc.stop(when + duration + 0.025);
    };

    const kick = (when) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, when);
      osc.frequency.exponentialRampToValueAtTime(48, when + 0.14);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(0.42, when + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, when + 0.19);
      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + 0.21);
    };

    const noiseHit = (when, duration, volume, highpass) => {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      src.buffer = this.noiseBuffer;
      filter.type = 'highpass';
      filter.frequency.value = highpass;
      env.gain.setValueAtTime(volume, when);
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.musicGain);
      src.start(when, Math.random() * 1.5, duration);
    };

    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.settings.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.stepIndex++;
      const beat = step % 4;

      // Club-style pulse and backbeat, kept light enough for gameplay.
      kick(now);
      if (beat === 1 || beat === 3) noiseHit(now, 0.16, 0.12, 1400);
      noiseHit(now + 0.23, 0.045, 0.035, 6500); // offbeat hi-hat
      noiseHit(now, 0.035, 0.022, 7000);

      // Bright, playful synth hook with a little octave sparkle.
      const note = scale[melody[step % melody.length] % scale.length] * 2;
      voice(note, 'sawtooth', 0.045, 0.19, now + 0.015);
      if (beat === 0 || beat === 2) {
        voice(note * 2, 'triangle', 0.025, 0.12, now + 0.045);
      }

      // Bouncy bass on every beat; chord stabs refresh every bar.
      const chord = chords[Math.floor(step / 4) % chords.length];
      const bassNote = scale[chord[0] % scale.length] * 0.5;
      voice(bassNote, 'triangle', beat === 0 ? 0.19 : 0.13, 0.28, now);
      if (beat === 0) {
        chord.forEach((degree, i) => {
          const hz = scale[degree % scale.length] * (i === 0 ? 1 : 2);
          voice(hz, 'sawtooth', 0.026, 0.34, now + 0.025);
        });
      }

      // A syncopated little fill every other bar makes the loop feel less robotic.
      if (step % 8 === 6) {
        voice(scale[melody[(step + 3) % melody.length] % scale.length] * 2.5,
          'triangle', 0.035, 0.13, now + beatMs / 1000 * 0.48);
      }
      if (step % 16 === 12 && worldId === 1) this._birdChirp();
      if (step % 16 === 12 && worldId === 3) this._bubble();
    }, beatMs);
  }

  _tone(freq, endFreq, duration, type = 'sine', volume = 0.2, delay = 0) {
    if (!this.ctx || this.settings.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _birdChirp() {
    this._tone(1680, 2350, 0.09, 'sine', 0.035);
    this._tone(2150, 1850, 0.08, 'sine', 0.03, 0.11);
  }

  _bubble() {
    this._tone(320, 740, 0.12, 'sine', 0.045);
  }

  playClick() {
    this.unlock();
    this._tone(540, 680, 0.07, 'triangle', 0.16);
  }

  playHover() {
    if (!this.ctx || this.settings.muted) return;
    this._tone(420, 480, 0.04, 'sine', 0.05);
  }

  playFootstep() {
    if (!this.ctx || this.settings.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.currentWorld === 3 ? 280 : 520;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.055, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(now, Math.random() * 0.5, 0.07);
  }

  playJump() {
    this.unlock();
    this._tone(220, 520, 0.16, 'triangle', 0.22);
    this._tone(330, 660, 0.12, 'sine', 0.12, 0.02);
  }

  playLand() {
    this._tone(130, 58, 0.11, 'sine', 0.18);
  }

  playCoin() {
    this._tone(880, 920, 0.08, 'sine', 0.2);
    this._tone(1318.5, 1340, 0.18, 'triangle', 0.22, 0.065);
  }

  playStar() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n * 1.01, 0.28, 'triangle', 0.2, i * 0.06));
  }

  playHeart() {
    this._tone(440, 554.37, 0.14, 'sine', 0.2);
    this._tone(554.37, 659.25, 0.24, 'sine', 0.22, 0.1);
  }

  playKey() {
    this._tone(659.25, 880, 0.12, 'triangle', 0.22);
    this._tone(987.77, 1318.5, 0.22, 'sine', 0.2, 0.09);
  }

  playChest() {
    const chord = [392.0, 493.88, 587.33, 783.99, 987.77];
    chord.forEach((n, i) => this._tone(n, n, 0.38, 'triangle', 0.19, i * 0.055));
  }

  playSwitch() {
    this._tone(280, 460, 0.09, 'square', 0.12);
    this._tone(460, 620, 0.14, 'triangle', 0.16, 0.06);
  }

  playDoor() {
    this._tone(140, 95, 0.35, 'sawtooth', 0.09);
    this._tone(220, 440, 0.32, 'triangle', 0.14, 0.12);
  }

  playCheckpoint() {
    this._tone(440, 440, 0.16, 'sine', 0.18);
    this._tone(659.25, 659.25, 0.2, 'sine', 0.18, 0.1);
    this._tone(880, 880, 0.32, 'triangle', 0.2, 0.2);
  }

  playHurt() {
    this._tone(240, 85, 0.26, 'sawtooth', 0.2);
    this._tone(170, 70, 0.22, 'square', 0.11, 0.03);
  }

  playHazard() {
    this._tone(120, 52, 0.28, 'sawtooth', 0.14);
  }

  playVictory() {
    const fanfare = [523.25, 523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.72];
    fanfare.forEach((n, i) => this._tone(n, n, i === fanfare.length - 1 ? 0.65 : 0.16, 'triangle', 0.24, times[i]));
    this._tone(261.63, 261.63, 0.85, 'sine', 0.18, 0.72);
    this._tone(392.0, 392.0, 0.85, 'sine', 0.16, 0.72);
  }

  playGameOver() {
    this._tone(392.0, 349.23, 0.28, 'triangle', 0.2, 0);
    this._tone(349.23, 311.13, 0.28, 'triangle', 0.2, 0.26);
    this._tone(293.66, 196.0, 0.55, 'triangle', 0.22, 0.52);
  }

  playEnding() {
    const melody = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    melody.forEach((n, i) => {
      this._tone(n, n, 0.8, 'triangle', 0.18, i * 0.22);
      this._tone(n * 0.5, n * 0.5, 0.9, 'sine', 0.11, i * 0.22);
    });
  }
}
