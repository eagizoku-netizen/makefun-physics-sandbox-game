// Self-made sounds only: short WebAudio blips for placing, snapping, breaking and clearing.
// Nothing is loaded from a file. The context is created on the first user gesture, so a page
// that is only opened never makes a sound.
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(frequency, duration, type, gainValue, slideTo = null) {
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo !== null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + duration);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function noise(duration, gainValue, lowpass = 1200) {
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  return {
    /** A soft tick when a part is placed. */
    place() {
      tone(520, 0.07, 'triangle', 0.12, 660);
    },
    /** A wooden knock when a beam snaps apart. */
    snap() {
      noise(0.12, 0.25, 900);
      tone(180, 0.1, 'square', 0.08, 90);
    },
    /** A rising chime when a goal is reached. */
    chime() {
      tone(523, 0.16, 'sine', 0.14);
      setTimeout(() => tone(659, 0.16, 'sine', 0.14), 110);
      setTimeout(() => tone(784, 0.28, 'sine', 0.16), 220);
    },
    /** A low thud when something heavy lands. */
    thud() {
      noise(0.08, 0.12, 400);
    },
  };
}
