/* 바탕화면 부수기 — tiny Web Audio synth for every tool.
   No audio files: everything is generated, so the APK stays small and works offline. */
var Sfx = (function () {
  var ctx = null, master = null, muted = false, noiseBuf = null;
  var loops = { saw: null, fire: null, laser: null };

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function noise() {
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function now() { return ctx.currentTime; }

  /* One-shot filtered noise burst. */
  function burst(o) {
    if (!ensure() || muted) return;
    var t = now();
    var dur = o.dur || 0.15;
    var src = ctx.createBufferSource();
    src.buffer = noise();
    src.playbackRate.value = o.rate || 1;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'lowpass';
    f.frequency.setValueAtTime(o.freq || 1200, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t + dur);
    f.Q.value = o.q || 1;
    var g = ctx.createGain();
    var peak = (o.gain == null ? 0.35 : o.gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random() * 1.2, dur + 0.02);
    src.stop(t + dur + 0.03);
    src.onended = function () { try { g.disconnect(); } catch (e) {} };
  }

  /* One-shot pitched tone with optional pitch drop. */
  function tone(o) {
    if (!ensure() || muted) return;
    var t = now();
    var dur = o.dur || 0.2;
    var osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 200, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    var g = ctx.createGain();
    var peak = (o.gain == null ? 0.3 : o.gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var f = null;
    if (o.lp) { f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; }
    osc.connect(g);
    if (f) { g.connect(f); f.connect(master); } else { g.connect(master); }
    osc.start(t); osc.stop(t + dur + 0.02);
    osc.onended = function () { try { g.disconnect(); if (f) f.disconnect(); } catch (e) {} };
  }

  /* Continuous loop voice: oscillator + noise, gain ramped on/off. */
  function loopOn(name, build) {
    if (!ensure() || muted) return;
    if (loops[name]) return;
    var t = now();
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
    out.connect(master);
    var parts = build(t, out);
    loops[name] = { out: out, parts: parts, started: t };
  }

  function loopOff(name, fade) {
    var L = loops[name];
    if (!L || !ctx) return;
    loops[name] = null;
    var t = now(), f = fade == null ? 0.12 : fade;
    try {
      L.out.gain.cancelScheduledValues(t);
      L.out.gain.setValueAtTime(Math.max(0.0002, L.out.gain.value), t);
      L.out.gain.exponentialRampToValueAtTime(0.0001, t + f);
    } catch (e) {}
    setTimeout(function () {
      for (var i = 0; i < L.parts.length; i++) {
        try { if (L.parts[i].stop) L.parts[i].stop(); } catch (e) {}
      }
      try { L.out.disconnect(); } catch (e) {}
    }, (f + 0.08) * 1000);
  }

  var api = {
    unlock: function () { ensure(); },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      if (master && ctx) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
      }
      if (muted) { api.sawOff(); api.fireOff(); api.laserOff(); }
    },

    /* ---------- tools ---------- */
    hammer: function () {
      var n = 0.9 + Math.random() * 0.25;
      burst({ dur: 0.20, freq: 2600, to: 320, type: 'lowpass', gain: 0.42 * n, rate: 1.1 });
      burst({ dur: 0.30, freq: 5200, to: 1500, type: 'highpass', gain: 0.16 * n });
      tone({ freq: 150 * n, to: 55, dur: 0.26, type: 'sine', gain: 0.42 });
    },
    smack: function () {
      tone({ freq: 190, to: 70, dur: 0.14, type: 'sine', gain: 0.3 });
      burst({ dur: 0.12, freq: 900, to: 300, type: 'lowpass', gain: 0.22 });
    },
    gun: function () {
      var n = 0.9 + Math.random() * 0.2;
      burst({ dur: 0.07, freq: 4200, to: 900, type: 'bandpass', q: 0.7, gain: 0.5 * n, rate: 1.4 });
      tone({ freq: 220 * n, to: 60, dur: 0.09, type: 'square', gain: 0.24, lp: 1800 });
      burst({ dur: 0.16, freq: 1400, to: 380, type: 'lowpass', gain: 0.16 });
    },
    sawOn: function () {
      loopOn('saw', function (t, out) {
        var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 96;
        var o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 143;
        var lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 26;
        var lg = ctx.createGain(); lg.gain.value = 0.28;
        lfo.connect(lg);
        var g1 = ctx.createGain(); g1.gain.value = 0.16; lg.connect(g1.gain);
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 6;
        o.connect(g1); o2.connect(g1); g1.connect(f); f.connect(out);
        var ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true;
        var nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2400; nf.Q.value = 1.2;
        var ng = ctx.createGain(); ng.gain.value = 0.1;
        ns.connect(nf); nf.connect(ng); ng.connect(out);
        o.start(t); o2.start(t); lfo.start(t); ns.start(t);
        return [o, o2, lfo, ns];
      });
    },
    sawOff: function () { loopOff('saw', 0.1); },
    fireOn: function () {
      loopOn('fire', function (t, out) {
        var ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true;
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
        var g = ctx.createGain(); g.gain.value = 0.18;
        var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 7.5;
        var lg = ctx.createGain(); lg.gain.value = 0.11;
        lfo.connect(lg); lg.connect(g.gain);
        ns.connect(f); f.connect(g); g.connect(out);
        ns.start(t); lfo.start(t);
        return [ns, lfo];
      });
    },
    fireOff: function () { loopOff('fire', 0.25); },
    fireCrackle: function () {
      if (Math.random() < 0.35) {
        burst({ dur: 0.035, freq: 2200 + Math.random() * 3000, type: 'bandpass', q: 2,
                gain: 0.10 + Math.random() * 0.1, rate: 1.6 });
      }
    },
    laserOn: function () {
      loopOn('laser', function (t, out) {
        var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 880;
        var o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 1320;
        var g = ctx.createGain(); g.gain.value = 0.07;
        var fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1800; fl.Q.value = 2;
        o.connect(g); o2.connect(g); g.connect(fl); fl.connect(out);
        var ns = ctx.createBufferSource(); ns.buffer = noise(); ns.loop = true;
        var nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 3200;
        var ng = ctx.createGain(); ng.gain.value = 0.075;
        ns.connect(nf); nf.connect(ng); ng.connect(out);
        o.start(t); o2.start(t); ns.start(t);
        return [o, o2, ns];
      });
    },
    laserOff: function () { loopOff('laser', 0.1); },
    splat: function () {
      burst({ dur: 0.16, freq: 900, to: 180, type: 'lowpass', gain: 0.34, rate: 0.8 });
      tone({ freq: 320, to: 70, dur: 0.13, type: 'sine', gain: 0.16 });
    },
    balloon: function () {
      burst({ dur: 0.10, freq: 3000, to: 700, type: 'bandpass', q: 1.6, gain: 0.36, rate: 1.2 });
      tone({ freq: 520, to: 120, dur: 0.12, type: 'triangle', gain: 0.14 });
    },
    stamp: function () {
      tone({ freq: 150, to: 48, dur: 0.22, type: 'sine', gain: 0.44 });
      burst({ dur: 0.14, freq: 700, to: 200, type: 'lowpass', gain: 0.22 });
    },
    squish: function () {
      burst({ dur: 0.09, freq: 600, to: 200, type: 'bandpass', q: 3, gain: 0.22 });
      tone({ freq: 260, to: 90, dur: 0.09, type: 'triangle', gain: 0.12 });
    },
    sizzle: function () {
      burst({ dur: 0.10, freq: 4200, type: 'highpass', gain: 0.10, rate: 1.5 });
    },
    erase: function () {
      burst({ dur: 0.16, freq: 1200, to: 500, type: 'bandpass', q: 0.8, gain: 0.10, rate: 0.7 });
    },
    click: function () {
      tone({ freq: 900, dur: 0.04, type: 'sine', gain: 0.10 });
    },
    reset: function () {
      tone({ freq: 520, to: 880, dur: 0.20, type: 'sine', gain: 0.18 });
      burst({ dur: 0.30, freq: 1600, to: 400, type: 'lowpass', gain: 0.12 });
    },

    /* App went to the background: stop loops and park the audio context. */
    suspend: function () {
      api.sawOff(); api.fireOff(); api.laserOff();
      if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} }
    },
    resume: function () {
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    }
  };
  return api;
})();
