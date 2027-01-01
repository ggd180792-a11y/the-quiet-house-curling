// Procedural rink sound, no audio files: the low rumble of granite on pebbled
// ice, the clack of a takeout, brushes scrubbing, and a soft end-of-end chime.

export function createAudio() {
  let ctx = null;
  let master = null;
  let rumble = null;
  let brush = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },

    /** Continuous stone rumble; call each frame with the fastest stone's speed. */
    setRumble(speed, sweeping) {
      if (!ctx || muted) return;
      if (speed > 0.25 && !rumble) {
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer(2);
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(master);
        source.start();
        rumble = { source, filter, gain };
      }
      if (rumble) {
        const level = Math.min(0.22, speed * 0.028) * (sweeping ? 1.5 : 1);
        rumble.gain.gain.setTargetAtTime(speed > 0.25 ? level : 0, ctx.currentTime, 0.08);
        rumble.filter.frequency.setTargetAtTime(240 + speed * 70 + (sweeping ? 500 : 0), ctx.currentTime, 0.08);
      }
    },

    /** Brushes scrubbing: band-passed noise whose level follows the effort. */
    setBrush(intensity) {
      if (!ctx || muted) return;
      if (intensity > 0.05 && !brush) {
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer(2);
        source.loop = true;
        source.playbackRate.value = 1.7;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 2100;
        filter.Q.value = 0.8;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(master);
        source.start();
        brush = { source, filter, gain };
      }
      if (brush) {
        // Scrub strokes: the level breathes at brushing speed.
        const stroke = 0.65 + 0.35 * Math.sin(ctx.currentTime * 26);
        brush.gain.gain.setTargetAtTime(intensity * 0.10 * stroke, ctx.currentTime, 0.03);
        brush.filter.frequency.setTargetAtTime(1700 + intensity * 900, ctx.currentTime, 0.05);
      }
    },

    clack(impact) {
      if (!ensure() || muted) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
      osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
      const gain = ctx.createGain();
      const level = Math.min(0.5, 0.08 + impact * 0.09);
      gain.gain.setValueAtTime(level, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
    },

    /** A small rink's applause: soft noise swelling and settling. */
    applause(big) {
      if (!ensure() || muted) return;
      const t = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(2.4);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.45;
      const gain = ctx.createGain();
      const peak = big ? 0.16 : 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.2 : 1.4));
      source.connect(filter).connect(gain).connect(master);
      source.start(t);
      source.stop(t + 2.4);
    },

    chime(points) {
      if (!ensure() || muted) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const count = Math.max(1, Math.min(4, points || 1));
      for (let i = 0; i < count; i++) {
        const t = ctx.currentTime + i * 0.13;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = notes[i];
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
        osc.connect(gain).connect(master);
        osc.start(t);
        osc.stop(t + 0.75);
      }
    },
  };
}
