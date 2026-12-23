// =========================================================================
// Keyboard Sounds (Thock, Cream, Clack)
// Every cue is a key on a mechanical keyboard: a very short soft knock
// plus two damped body resonances, gone in about a tenth of a second.
// All of it is made with Web Audio, without samples or downloads.
// =========================================================================

export const SOUND_PACK_ORDER = ["thock", "cream", "clack"];

export const SOUND_PACKS = {
  thock: { id: "thock", label: "Thock", short: "Thock", hint: "Deep and muted" },
  cream: { id: "cream", label: "Cream", short: "Cream", hint: "Soft and round" },
  clack: { id: "clack", label: "Clack", short: "Clack", hint: "Bright and dry" },
};

const DEFAULT_PACK = SOUND_PACK_ORDER[0];

// The three keyboards. For each part: hz is its pitch, level its strength, time the
// seconds until it has faded by 40 dB. Little gets out above muffle.
const BOARDS = {
  thock: {
    volume: 0.38,
    attack: 0.0014,
    body: { hz: 146, level: 0.85, time: 0.072 },
    plate: { hz: 332, level: 1, time: 0.046 },
    knock: { hz: 980, level: 3.8, time: 0.014 },
    muffle: 2300,
  },
  cream: {
    volume: 0.35,
    attack: 0.0036,
    body: { hz: 196, level: 0.8, time: 0.066 },
    plate: { hz: 455, level: 1, time: 0.042 },
    knock: { hz: 820, level: 1.5, time: 0.016 },
    muffle: 1900,
  },
  clack: {
    volume: 0.28,
    attack: 0.0006,
    body: { hz: 250, level: 0.7, time: 0.052 },
    plate: { hz: 940, level: 0.9, time: 0.022 },
    knock: { hz: 2700, level: 3.4, time: 0.009 },
    muffle: 6500,
  },
};

// The keys, compared with a normal one.
const KEYS = {
  key: { pitch: 1, level: 1, length: 1, knock: 1 },
  low: { pitch: 0.84, level: 0.85, length: 1.1, knock: 0.85 },
  space: { pitch: 0.7, level: 1.15, length: 1.35, knock: 0.9 },
  tap: { pitch: 1.12, level: 0.13, length: 0.75, knock: 0.8 },
  tick: { pitch: 1.28, level: 0.08, length: 0.5, knock: 0.6 },
  wheel: { pitch: 1.2, level: 0.36, length: 0.55, knock: 1.15 },
};

// The same key on its way up: quieter, shorter and a little higher.
const RELEASE = { pitch: 1.34, level: 0.34, length: 0.55, knock: 1.2 };

const TAP_GAP = 0.085; // seconds between hover taps, about the speed of quick typing
const TAP_WAIT = 0.07; // a tap that would have to wait longer than this is left out
const TICK_GAP_MS = 45;
const WHEEL_GAP_MS = 38; // a wheel spun fast still sounds like single notches

export class HeliosAudioEngine {
  constructor({ defaultPack = DEFAULT_PACK, onStateChange = () => {} } = {}) {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.75;
    this.pack = SOUND_PACKS[defaultPack] ? defaultPack : DEFAULT_PACK;
    this.theme = "rex";
    this.unlocked = false;
    this.onStateChange = onStateChange;

    this.waiting = false;
    this.nextTapAt = 0;
    this.lastTickMs = 0;
    this.lastWheelMs = 0;
    this.vuData = null;
  }

  ensureReady(fromUserGesture = false) {
    if (!this.enabled) return false;
    if (!this.ctx) {
      if (!fromUserGesture) return false;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this._build(new AC());
    }

    if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
      if (fromUserGesture) {
        this.ctx
          .resume()
          .then(() => {
            this.unlocked = true;
            this.onStateChange();
          })
          .catch(() => {});
        return true;
      }
      return false;
    }
    if (this.ctx.state === "running" && !this.unlocked) {
      this.unlocked = true;
      this.onStateChange();
    }
    return this.ctx.state === "running";
  }

  setPack(name, playPreview = true) {
    this.pack = SOUND_PACKS[name] ? name : DEFAULT_PACK;
    if (playPreview && !this.enabled) {
      this.setEnabled(true);
    } else {
      this.onStateChange();
    }
    if (playPreview && this.enabled && this.ensureReady(true)) {
      this.playPackPreview();
    }
  }

  cyclePack(playPreview = true) {
    const idx = SOUND_PACK_ORDER.indexOf(this.pack);
    const next = SOUND_PACK_ORDER[(idx + 1) % SOUND_PACK_ORDER.length];
    this.setPack(next, playPreview);
    return next;
  }

  setTheme(name, playTransfer = true) {
    const prev = this.theme;
    this.theme = name;
    if (playTransfer && prev !== name) this.playThemeTransfer();
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.enabled) this.ensureReady(true);
    if (this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.025);
    }
    this.onStateChange();
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  // Four bars from low to high, each 0 to 1.
  getVuLevels() {
    if (!this.ctx || !this.enabled || this.ctx.state !== "running") {
      return [0.08, 0.08, 0.08, 0.08];
    }
    this.analyser.getByteFrequencyData(this.vuData);
    const bar = (from, to) => {
      let sum = 0;
      for (let i = from; i <= to; i++) sum += this.vuData[i];
      return Math.min(1, sum / (to - from + 1) / 220);
    };
    return [bar(1, 2), bar(3, 5), bar(6, 12), bar(13, 32)];
  }

  // ---- What Plays When ----

  // Pointing at a card: a light tap. Sweeping over many of them sounds like quick typing.
  playFocusLock(node, pan = 0, isAuto = false) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    const at = Math.max(now, this.nextTapAt);
    if (at - now > TAP_WAIT) return;
    this.nextTapAt = at + TAP_GAP * vary(0.25);
    this._down("tap", { delay: at - now, pan, level: isAuto ? 0.55 : 1 });
  }

  // The links light up without a sound of their own, and so does a card being dragged along.
  playElectricSurge() {}
  playCapacitiveArrival() {}
  playDragMove() {}

  playPanelDock(entering) {
    if (!this.ensureReady(true)) return;
    this._click(entering ? "key" : "low");
  }

  playReset() {
    if (!this.ensureReady(true)) return;
    this._click("low");
  }

  playLayoutMorph() {
    if (!this.ensureReady(true)) return;
    this._click("space");
  }

  playBasisSwitch(idx) {
    if (!this.ensureReady(true)) return;
    this._click("key", { pan: idx < 0 ? 0 : (idx - 2) * 0.22, level: 0.7 });
  }

  playSunburstRecenter(node, pan = 0) {
    if (!this.ensureReady(true)) return;
    this._click("key", { pan });
  }

  playThemeTransfer() {
    if (!this.ensureReady(true)) return;
    this._click("key", { level: 0.6 });
    this._click("key", { level: 0.7, delay: 0.095 * vary(0.1) });
  }

  // Pinning, holding the space bar and dragging: down when it starts, up when it ends.
  playPinToggle(pinned, node, pan = 0) {
    this._hold("key", pinned, pan);
  }

  playSpacePan(engaged) {
    this._hold("space", engaged);
  }

  playDragPickup(node, pan = 0) {
    this._hold("key", true, pan);
  }

  playDragDrop(node, pan = 0) {
    this._hold("key", false, pan);
  }

  // Without an argument: one step of a slider. For a switch, pass true for on and false for off.
  playUiTick(on) {
    if (typeof on === "boolean") this._hold("key", on);
    else this._tick();
  }

  // One notch of a scroll wheel. It climbs a little in pitch the closer you are, and sits lower on the way out.
  playZoomDetent(dir, relZoom = 1, layerCrossed = false) {
    if (!this.ensureReady(true)) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWheelMs < WHEEL_GAP_MS) return;
    this.lastWheelMs = nowMs;
    const closeness = clamp(Math.log(Math.max(1, relZoom)) / Math.log(5.2), 0, 1);
    const key = KEYS.wheel;
    const pitch = key.pitch * (0.92 + 0.22 * closeness) * (dir > 0 ? 1 : 0.9);
    this._strike(0, { ...key, pitch, level: key.level * (layerCrossed ? 1.3 : 1) }, 0);
  }

  playPackPreview() {
    if (!this.ensureReady(true)) return;
    this._type([0, 0.12, 0.21], 0.36);
  }

  playSoundCheck() {
    if (!this.ensureReady(true)) return;
    this._type([0, 0.13, 0.22, 0.36, 0.45, 0.57, 0.66], 0.82);
  }

  // ---- Pressing Keys ----

  _click(name, { delay = 0, pan = 0, level = 1 } = {}) {
    this._down(name, { delay, pan, level });
    this._up(name, { delay: delay + 0.045 + Math.random() * 0.035, pan, level });
  }

  _down(name, { delay = 0, pan = 0, level = 1 } = {}) {
    const key = KEYS[name];
    this._strike(delay, { ...key, level: key.level * level }, pan);
  }

  _up(name, { delay = 0, pan = 0, level = 1 } = {}) {
    const key = KEYS[name];
    this._strike(
      delay,
      {
        pitch: key.pitch * RELEASE.pitch,
        level: key.level * RELEASE.level * level,
        length: key.length * RELEASE.length,
        knock: key.knock * RELEASE.knock,
      },
      pan,
    );
  }

  _hold(name, isDown, pan = 0) {
    if (!this.ensureReady(true)) return;
    if (isDown) this._down(name, { pan, level: 0.55 });
    else this._up(name, { pan });
  }

  _tick() {
    if (!this.ensureReady(true)) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickMs < TICK_GAP_MS) return;
    this.lastTickMs = nowMs;
    this._strike(0, KEYS.tick, 0);
  }

  _type(keysAt, spaceAt) {
    for (const at of keysAt) this._click("key", { delay: at + Math.random() * 0.02, level: 0.8 * vary(0.15) });
    this._click("space", { delay: spaceAt });
  }

  // One hit of plastic on plastic. Everything varies a little, so no two are the same.
  _strike(delay, { pitch, level, length, knock }, pan) {
    const { ctx } = this;
    // Browsers keep the sound asleep until the first click. One hit may wait for that, the rest would pile up.
    if (ctx.state !== "running") {
      if (this.waiting) return;
      this.waiting = true;
    } else {
      this.waiting = false;
    }

    const board = BOARDS[this.pack];
    const t = ctx.currentTime + 0.002 + delay;
    const tune = pitch * vary(0.045);
    const loud = level * board.volume * vary(0.12);

    const out = ctx.createBiquadFilter();
    out.type = "lowpass";
    out.frequency.value = board.muffle * vary(0.1);
    out.Q.value = -3;
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan * 0.6, -0.6, 0.6);
      out.connect(panner);
      panner.connect(this.bus);
    } else {
      out.connect(this.bus);
    }

    for (const part of [board.body, board.plate]) {
      const hz = part.hz * tune * vary(0.02);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(hz * 1.1, t);
      osc.frequency.exponentialRampToValueAtTime(hz, t + 0.008);
      this._fade(osc, out, t, board.attack, part.level * loud, part.time * length * vary(0.1));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.noise;
    noise.loop = true;
    const color = ctx.createBiquadFilter();
    color.type = "bandpass";
    color.frequency.value = board.knock.hz * tune * vary(0.12);
    color.Q.value = 0.7;
    noise.connect(color);
    this._fade(noise, out, t, board.attack * 0.6, board.knock.level * knock * loud, board.knock.time, color);
  }

  // Runs a source through a quick rise and a fall of 40 dB in the given time.
  _fade(source, out, t, attack, level, time, from = source) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + attack, time / 4.6);
    from.connect(g);
    g.connect(out);
    if (source.buffer) source.start(t, Math.random() * source.buffer.duration);
    else source.start(t);
    source.stop(t + attack + time * 2);
  }

  // Keys → ceiling → level meter → volume → speakers
  _build(ctx) {
    this.ctx = ctx;
    this.noise = makeNoise(ctx, 1);

    this.bus = ctx.createGain();
    this.bus.gain.value = 0.5; // the ceiling curve covers twice the normal range
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = makeCeilingCurve();

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.68;
    this.vuData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;

    this.bus.connect(ceiling);
    ceiling.connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }
}

// ---- Helpers ----

function makeNoise(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Leaves normal levels alone and bends anything above 0.6 towards 0.98, so overlapping keys never clip.
function makeCeilingCurve() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 2;
    const over = Math.abs(x) - 0.6;
    curve[i] = over <= 0 ? x : Math.sign(x) * (0.6 + 0.38 * Math.tanh(over / 0.38));
  }
  return curve;
}

// A random factor around 1, for example vary(0.1) gives 0.9 to 1.1.
function vary(amount) {
  return 1 + (Math.random() * 2 - 1) * amount;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
