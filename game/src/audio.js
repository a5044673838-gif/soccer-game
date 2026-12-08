// Every sound is synthesised with WebAudio: no audio files, no network. The context is
// created lazily on the first user gesture (browsers block audio before one) and every call
// is a no-op while muted or before that first gesture.

export function createAudio() {
  let context = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** Call from any user gesture so later sounds are allowed to play. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    filter.Q.value = 0.8;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + dur);
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
    },
    isMuted() {
      return muted;
    },
    /** A boot on the ball: a low thump plus a short noise snap. */
    kick(power) {
      tone(140 + 60 * power, 0.09, 'sine', 0.5, 55);
      noise(0.06, 0.25, 900, 300);
    },
    /** A short pass: a soft tap. */
    pass() {
      tone(320, 0.05, 'triangle', 0.22, 180);
    },
    /** The referee's whistle: two blasts for a goal, three for full time. */
    whistle(blasts) {
      if (muted) return;
      const ctx = ensure();
      if (!ctx) return;
      for (let b = 0; b < blasts; b += 1) {
        const t0 = ctx.currentTime + b * 0.28;
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoAmp = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 2350;
        lfo.type = 'sine';
        lfo.frequency.value = 38;
        lfoAmp.gain.value = 140;
        lfo.connect(lfoAmp);
        lfoAmp.connect(osc.frequency);
        amp.gain.setValueAtTime(0.0001, t0);
        amp.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
        amp.gain.setValueAtTime(0.16, t0 + 0.2);
        amp.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
        lfo.start(t0);
        lfo.stop(t0 + 0.26);
      }
    },
    /** The crowd roars: filtered noise that swells, holds, then fades. */
    cheer() {
      if (muted) return;
      const ctx = ensure();
      if (!ctx) return;
      if (cheerNodes) return;
      const length = Math.floor(ctx.sampleRate * 2.4);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 750;
      filter.Q.value = 0.6;
      const amp = ctx.createGain();
      const t0 = ctx.currentTime;
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(0.3, t0 + 0.25);
      amp.gain.setValueAtTime(0.3, t0 + 1.1);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + 2.4);
      source.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      source.start(t0);
      source.stop(t0 + 2.5);
      cheerNodes = source;
      source.onended = () => {
        cheerNodes = null;
      };
    },
    /** A save: glove thud plus a short crowd gasp. */
    save() {
      tone(110, 0.12, 'sine', 0.4, 60);
      noise(0.35, 0.12, 1100, 500);
    },
  };
}
