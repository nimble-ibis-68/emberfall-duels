'use strict';
/* ============================================================================
   Emberfall Duels — synthesized sound effects (WebAudio, no audio files).
   Every effect is a few oscillators / filtered noise bursts shaped with
   gain envelopes: card draws swish, plays thump, attacks whoosh and crack,
   heals chime, and the win/lose jingles are little arpeggios. A master
   mute toggle is persisted for the session only (no storage, no network).
   ============================================================================ */

const Sound = (() => {
  let ctx = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.3, slideTo = null, delay = 0 } = {}) {
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, { vol = 0.25, from = 1200, to = 300, delay = 0, q = 0.8 } = {}) {
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  const api = {
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (enabled) api.click();
      return enabled;
    },
    setEnabled(v) { enabled = !!v; },

    click() { tone(660, 0.07, { type: 'triangle', vol: 0.12 }); },
    select() { tone(880, 0.09, { type: 'triangle', vol: 0.14, slideTo: 1180 }); },
    draw() { noise(0.22, { vol: 0.16, from: 2400, to: 900 }); },
    playCard() {
      noise(0.16, { vol: 0.2, from: 1600, to: 500 });
      tone(180, 0.18, { type: 'sine', vol: 0.32, slideTo: 90, delay: 0.05 });
    },
    spell() {
      tone(520, 0.35, { type: 'sawtooth', vol: 0.07, slideTo: 1560 });
      tone(1040, 0.3, { type: 'triangle', vol: 0.12, slideTo: 2080, delay: 0.04 });
      noise(0.3, { vol: 0.1, from: 3000, to: 6000, q: 2 });
    },
    attack() { noise(0.2, { vol: 0.22, from: 500, to: 2600, q: 1.4 }); },
    hit(big = false) {
      noise(big ? 0.4 : 0.22, { vol: big ? 0.4 : 0.28, from: 900, to: 120 });
      tone(big ? 90 : 130, big ? 0.4 : 0.24, { type: 'sine', vol: 0.4, slideTo: 45 });
    },
    shieldPop() {
      tone(1240, 0.22, { type: 'triangle', vol: 0.2, slideTo: 620 });
      noise(0.18, { vol: 0.12, from: 4200, to: 1800, q: 3 });
    },
    death() {
      tone(320, 0.45, { type: 'triangle', vol: 0.22, slideTo: 70 });
      noise(0.4, { vol: 0.16, from: 700, to: 90 });
    },
    heal() {
      [523, 659, 784].forEach((f, i) => tone(f, 0.32, { type: 'sine', vol: 0.16, delay: i * 0.09 }));
    },
    buff() {
      tone(392, 0.25, { type: 'triangle', vol: 0.18, slideTo: 784 });
      tone(587, 0.3, { type: 'triangle', vol: 0.14, slideTo: 1175, delay: 0.08 });
    },
    turnStart() { tone(440, 0.16, { type: 'triangle', vol: 0.14 }); tone(660, 0.2, { type: 'triangle', vol: 0.14, delay: 0.1 }); },
    error() { tone(196, 0.18, { type: 'square', vol: 0.08 }); tone(185, 0.22, { type: 'square', vol: 0.08, delay: 0.1 }); },
    win() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, 0.5, { type: 'triangle', vol: 0.22, delay: i * 0.16 }));
      noise(0.9, { vol: 0.06, from: 5000, to: 7000, q: 2, delay: 0.3 });
    },
    lose() {
      [392, 370, 349, 262].forEach((f, i) =>
        tone(f, 0.65, { type: 'triangle', vol: 0.2, delay: i * 0.28 }));
      tone(131, 1.1, { type: 'sine', vol: 0.24, delay: 1.1, slideTo: 98 });
    },
  };
  return api;
})();
