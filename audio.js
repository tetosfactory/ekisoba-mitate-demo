'use strict';

// Original 8-bar cue. Each tuple is a sixteenth-note offset, MIDI pitch, and length in beats.
const SOBASHOP_THEME = [
  [[0, 64, .6], [3, 67, .3], [4, 69, .75], [8, 72, .8], [12, 74, .5], [14, 72, .45]],
  [[0, 69, 1], [6, 67, .4], [8, 64, .75], [12, 62, .75]],
  [[0, 65, .6], [3, 69, .3], [4, 72, .7], [8, 74, .5], [10, 76, .35], [12, 74, .85]],
  [[0, 72, .75], [4, 69, .65], [8, 67, 1], [14, 67, .35]],
  [[0, 76, .6], [3, 74, .25], [4, 72, .75], [8, 69, .6], [12, 72, .6], [14, 74, .4]],
  [[0, 77, .7], [4, 76, .55], [7, 74, .35], [8, 72, .8], [12, 69, .7]],
  [[0, 67, .65], [4, 69, .7], [8, 72, .5], [11, 71, .32], [12, 67, .7]],
  [[0, 64, .55], [4, 62, .55], [8, 60, 1.4], [14, 62, .4]]
];
const SOBASHOP_CHORDS = [
  [48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 64], [43, 55, 59, 62],
  [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62], [48, 55, 60, 64]
];

// Short cues share a soft pluck, with distinct rising, falling, and bell patterns.
const SOUND_CUES = {
  start: [[60, 0, .11], [67, .09, .16]],
  boil: [[47, 0, .11], [55, .055, .14]],
  drain: [[55, 0, .10], [62, .06, .11]],
  perfect: [[67, 0, .12], [72, .07, .13], [76, .15, .22]],
  place: [[72, 0, .075]],
  success: [[72, 0, .13], [76, .08, .18], [79, .17, .21], [84, .26, .28]],
  error: [[57, 0, .13], [55, .12, .14], [49, .24, .28]],
  departure: [[74, 0, .20], [69, .21, .28]],
  alert: [[61, 0, .10], [64, .13, .11], [61, .26, .17]],
  'rabbit-arrival': [[45, 0, .19], [52, .13, .22], [57, .31, .31]],
  'ageha-arrival': [[69, 0, .13], [76, .08, .14], [73, .21, .23]],
  refill: [[64, 0, .10], [69, .09, .15], [72, .18, .21]],
  clear: [[67, 0, .14], [72, .105, .14], [76, .22, .14], [79, .35, .36]]
};
const BEAT = 60 / 112;
const AUDIO_SETTING = 'eki-soba-mitate-audio';

class ShopAudio {
  constructor() {
    this.enabled = true;
    try { this.enabled = localStorage.getItem(AUDIO_SETTING) !== 'off'; } catch {}
    this.active = false;
    this.context = null;
    this.timer = null;
    this.step = 0;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return;
      try {
        this.context = new Context();
        this.music = this.context.createGain();
        this.effects = this.context.createGain();
        this.music.gain.value = 0;
        this.effects.gain.value = 1;
        this.music.connect(this.context.destination);
        this.effects.connect(this.context.destination);
      } catch {
        this.context = null;
        return;
      }
    }
    if (this.context.state === 'running') this.updatePlayback();
    else this.context.resume().then(() => this.updatePlayback()).catch(() => {});
  }

  setActive(active) {
    if (active === this.active) return;
    this.active = active;
    this.updatePlayback();
  }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem(AUDIO_SETTING, this.enabled ? 'on' : 'off'); } catch {}
    if (this.enabled) this.unlock();
    this.updatePlayback();
    if (this.enabled) this.play('start');
  }

  updatePlayback() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const shouldPlay = this.enabled && this.active && this.context.state === 'running';
    this.music.gain.setTargetAtTime(shouldPlay ? .63 : 0, now, .035);
    this.effects.gain.setTargetAtTime(this.enabled ? 1 : 0, now, .02);
    if (!shouldPlay) {
      clearInterval(this.timer);
      this.timer = null;
    } else if (this.timer === null) {
      this.nextStep = now + .02;
      this.timer = setInterval(() => this.scheduleMusic(), 35);
      this.scheduleMusic();
    }
  }

  tone(bus, midi, time, length, volume, wave) {
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + length + .1);
    oscillator.connect(envelope);
    envelope.connect(bus);
    oscillator.start(time);
    oscillator.stop(time + length + .12);
  }

  scheduleMusic() {
    const now = this.context.currentTime;
    // Recover from slow frames without playing the overdue notes over one another.
    if (this.nextStep < now) this.nextStep = now + .015;
    while (this.nextStep < now + .14) {
      const bar = Math.floor(this.step / 16);
      const position = this.step % 16;
      const time = this.nextStep;
      for (const [offset, pitch, beats] of SOBASHOP_THEME[bar]) {
        if (position !== offset) continue;
        this.tone(this.music, pitch, time, beats * BEAT, .037, 'triangle');
        this.tone(this.music, pitch + 12, time, .08, .008, 'sine');
      }
      const [bass, ...chord] = SOBASHOP_CHORDS[bar];
      if (position === 0 || position === 8) {
        this.tone(this.music, bass + (position ? 7 : 0), time, .45, .043, 'sine');
      }
      if (position === 4 || position === 12) {
        chord.forEach((pitch, index) => this.tone(this.music, pitch, time + index * .022, .22, .018, 'sine'));
      }
      this.step = (this.step + 1) % (SOBASHOP_THEME.length * 16);
      this.nextStep += BEAT / 4;
    }
  }

  play(cue) {
    if (!this.enabled || this.context?.state !== 'running') return;
    const start = this.context.currentTime + .006;
    for (const [pitch, offset, length] of SOUND_CUES[cue] || []) {
      this.tone(this.effects, pitch, start + offset, length, cue === 'place' ? .037 : .092, 'triangle');
    }
  }
}
