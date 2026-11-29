/* 바탕화면 부수기 — engine: canvas layers, background, particles, damage primitives. */
var Engine = (function () {
  var bgC, fxC, dynC, bgClean, bgCtx, fxCtx, dynCtx, cleanCtx;
  var flameSprite = null, smokeSprite = null;
  var W = 0, H = 0, DPR = 1;
  var particles = [];
  var shakeMag = 0, shakeX = 0, shakeY = 0;
  var worldEl = null;
  var photoImg = null;         // imported gallery photo
  var photoReady = false;
  var bgKind = 'desktop';      // 'desktop' | 'photo'
  var maxParticles = 1400;

  /* Pre-rendered flame: hot core at the bottom, tapering to nothing at the tip. */
  function makeFlameSprite() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 96;
    var x = c.getContext('2d');
    // soft warm halo (kept faint so overlapping flames don't blow out to white)
    var g = x.createRadialGradient(32, 74, 2, 32, 74, 32);
    g.addColorStop(0, 'rgba(255,150,40,.30)');
    g.addColorStop(0.5, 'rgba(255,100,10,.16)');
    g.addColorStop(1, 'rgba(255,60,0,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(32, 74, 32, 0, Math.PI * 2); x.fill();

    x.beginPath();
    x.moveTo(32, 2);
    x.bezierCurveTo(53, 44, 55, 68, 44, 79);
    x.bezierCurveTo(38, 88, 26, 88, 20, 79);
    x.bezierCurveTo(9, 68, 11, 44, 32, 2);
    x.closePath();
    var g2 = x.createLinearGradient(0, 2, 0, 90);
    g2.addColorStop(0, 'rgba(200,40,0,0)');
    g2.addColorStop(0.3, 'rgba(240,70,0,.40)');
    g2.addColorStop(0.62, 'rgba(255,140,20,.62)');
    g2.addColorStop(0.88, 'rgba(255,195,60,.62)');
    g2.addColorStop(1, 'rgba(255,220,120,.5)');
    x.fillStyle = g2;
    x.fill();

    var g3 = x.createRadialGradient(32, 78, 1, 32, 78, 12);
    g3.addColorStop(0, 'rgba(255,240,190,.55)');
    g3.addColorStop(1, 'rgba(255,190,60,0)');
    x.fillStyle = g3;
    x.beginPath(); x.arc(32, 78, 12, 0, Math.PI * 2); x.fill();
    return c;
  }

  function makeSmokeSprite() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(120,118,124,.95)');
    g.addColorStop(0.5, 'rgba(110,108,114,.45)');
    g.addColorStop(1, 'rgba(100,98,104,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(32, 32, 31, 0, Math.PI * 2); x.fill();
    return c;
  }

  /* ---------------- setup ---------------- */
  function init() {
    bgC = document.getElementById('bgLayer');
    fxC = document.getElementById('fxLayer');
    dynC = document.getElementById('dynLayer');
    worldEl = document.getElementById('world');
    bgCtx = bgC.getContext('2d');
    fxCtx = fxC.getContext('2d');
    dynCtx = dynC.getContext('2d');

    bgClean = document.createElement('canvas');
    cleanCtx = bgClean.getContext('2d');

    flameSprite = makeFlameSprite();
    smokeSprite = makeSmokeSprite();

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () {
      setTimeout(resize, 220);
    });
    requestAnimationFrame(loop);
  }

  function resize() {
    var oldFx = null, oldW = W, oldH = H;
    if (W > 0 && fxC) {
      oldFx = document.createElement('canvas');
      oldFx.width = fxC.width; oldFx.height = fxC.height;
      oldFx.getContext('2d').drawImage(fxC, 0, 0);
    }
    var r = document.getElementById('app').getBoundingClientRect();
    W = Math.max(240, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);

    [bgC, fxC, dynC, bgClean].forEach(function (c) {
      c.width = Math.round(W * DPR);
      c.height = Math.round(H * DPR);
    });
    [bgCtx, fxCtx, dynCtx, cleanCtx].forEach(function (c) { c.setTransform(DPR, 0, 0, DPR, 0, 0); });

    paintCleanBg();

    // keep artwork roughly in place across rotation / window changes
    if (oldFx && oldW > 0) {
      fxCtx.save();
      fxCtx.globalAlpha = 1;
      fxCtx.drawImage(oldFx, 0, 0, oldFx.width, oldFx.height, 0, 0, W, H);
      fxCtx.restore();
    }
    restoreAllBg();
  }

  /* ---------------- background ---------------- */
  function paintCleanBg() {
    cleanCtx.setTransform(1, 0, 0, 1, 0, 0);
    cleanCtx.clearRect(0, 0, bgClean.width, bgClean.height);
    cleanCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (bgKind === 'photo' && photoReady) {
      drawCover(cleanCtx, photoImg, W, H);
    } else {
      drawDesktop(cleanCtx, W, H);
    }
  }

  function drawCover(ctx, img, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(w / iw, h / ih);
    var dw = iw * s, dh = ih * s;
    ctx.fillStyle = '#0b0b10';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  /* The nostalgic desktop: sky, clouds, green hill, icons, a window, a taskbar. */
  function drawDesktop(ctx, w, h) {
    var S = Math.min(w, h) / 550;      // scale unit
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, '#2477d8');
    sky.addColorStop(0.55, '#66b6ee');
    sky.addColorStop(1, '#cfe9f7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // sun glow
    var sun = ctx.createRadialGradient(w * 0.82, h * 0.12, 0, w * 0.82, h * 0.12, h * 0.55);
    sun.addColorStop(0, 'rgba(255,255,235,.55)');
    sun.addColorStop(1, 'rgba(255,255,235,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // clouds
    function cloud(cx, cy, sc, a) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      for (var i = 0; i < 7; i++) {
        var px = cx + (i - 3) * 26 * sc + (i % 2) * 8 * sc;
        var py = cy + Math.sin(i * 1.7) * 9 * sc;
        var rr = (18 + (i % 3) * 9) * sc;
        ctx.beginPath();
        ctx.ellipse(px, py, rr * 1.5, rr, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    cloud(w * 0.16, h * 0.12, S * 1.15, 0.92);
    cloud(w * 0.55, h * 0.07, S * 0.85, 0.78);
    cloud(w * 0.9, h * 0.19, S * 0.7, 0.6);
    cloud(w * 0.38, h * 0.3, S * 0.55, 0.45);

    // far hill
    ctx.save();
    var far = ctx.createLinearGradient(0, h * 0.45, 0, h);
    far.addColorStop(0, '#7ec46a');
    far.addColorStop(1, '#4f9e3f');
    ctx.fillStyle = far;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.bezierCurveTo(w * 0.22, h * 0.44, w * 0.48, h * 0.56, w * 0.66, h * 0.5);
    ctx.bezierCurveTo(w * 0.82, h * 0.45, w * 0.94, h * 0.52, w, h * 0.47);
    ctx.lineTo(w, h); ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // main hill
    var g2 = ctx.createLinearGradient(0, h * 0.55, 0, h);
    g2.addColorStop(0, '#8fd06f');
    g2.addColorStop(0.5, '#5eae44');
    g2.addColorStop(1, '#3c8c33');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.bezierCurveTo(w * 0.18, h * 0.56, w * 0.42, h * 0.53, w * 0.6, h * 0.62);
    ctx.bezierCurveTo(w * 0.78, h * 0.71, w * 0.88, h * 0.86, w, h * 0.8);
    ctx.lineTo(w, h); ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // grass highlights
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#d9f5a8';
    ctx.lineWidth = 1.2 * S;
    for (var i = 0; i < 90; i++) {
      var gx = (i / 90) * w + (i % 5) * 3;
      var gy = h * (0.72 + 0.24 * Math.sin(i * 0.9) * 0.1 + (i % 7) * 0.03);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 4 * S, gy - 7 * S);
      ctx.stroke();
    }
    ctx.restore();

    // ---- desktop icons (left column) ----
    var iconX = 16 * S, iconY = 22 * S, step = 74 * S;
    function iconLabel(text, x, y) {
      ctx.font = '600 ' + (10.5 * S) + 'px "Malgun Gothic",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillText(text, x + 0.6, y + 0.8);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, x, y);
    }
    // 내 컴퓨터
    (function (x0, y0) {
      var bw = 34 * S, bh = 26 * S;
      ctx.fillStyle = '#dcdcdc';
      ctx.strokeStyle = '#7a7a7a'; ctx.lineWidth = 1.5 * S;
      ctx.fillRect(x0, y0, bw, bh); ctx.strokeRect(x0, y0, bw, bh);
      ctx.fillStyle = '#2b6fd0'; ctx.fillRect(x0 + 3 * S, y0 + 3 * S, bw - 6 * S, bh - 9 * S);
      ctx.fillStyle = '#9fd0ff'; ctx.fillRect(x0 + 5 * S, y0 + 5 * S, 8 * S, 5 * S);
      ctx.fillStyle = '#b9b9b9'; ctx.fillRect(x0 + bw * 0.3, y0 + bh + 1.5 * S, bw * 0.4, 4 * S);
      iconLabel('내 컴퓨터', x0 + bw / 2, y0 + bh + 17 * S);
    })(iconX, iconY);
    // 휴지통
    (function (x0, y0) {
      ctx.fillStyle = '#cfd6dd'; ctx.strokeStyle = '#6c737a'; ctx.lineWidth = 1.4 * S;
      ctx.beginPath();
      ctx.moveTo(x0 + 2 * S, y0 + 5 * S); ctx.lineTo(x0 + 30 * S, y0 + 5 * S);
      ctx.lineTo(x0 + 27 * S, y0 + 31 * S); ctx.lineTo(x0 + 5 * S, y0 + 31 * S);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y0 + 4 * S); ctx.lineTo(x0 + 32 * S, y0 + 4 * S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 11 * S, y0 + 1.5 * S); ctx.lineTo(x0 + 21 * S, y0 + 1.5 * S); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,130,140,.9)';
      for (var k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(x0 + (10 + k * 7) * S, y0 + 9 * S);
        ctx.lineTo(x0 + (10 + k * 7) * S, y0 + 27 * S); ctx.stroke();
      }
      iconLabel('휴지통', x0 + 16 * S, y0 + 48 * S);
    })(iconX, iconY + step);
    // 인터넷
    (function (x0, y0) {
      var cx = x0 + 16 * S, cy = y0 + 15 * S, r = 15 * S;
      var gg = ctx.createRadialGradient(cx - 4 * S, cy - 5 * S, 1, cx, cy, r);
      gg.addColorStop(0, '#8fd8ff'); gg.addColorStop(1, '#146bb5');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.3 * S;
      ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.45, r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
      iconLabel('인터넷', cx, y0 + 48 * S);
    })(iconX, iconY + step * 2);

    // ---- window: 내 컴퓨터 ----
    (function () {
      var ww = Math.min(w * 0.62, 460 * S), wh = Math.min(h * 0.46, 300 * S);
      var wx = w * 0.5 - ww * 0.28, wy = h * 0.2;
      // shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18 * S; ctx.shadowOffsetY = 8 * S;
      ctx.fillStyle = '#f2f2ee';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.restore();
      // title bar
      var tb = ctx.createLinearGradient(0, wy, 0, wy + 26 * S);
      tb.addColorStop(0, '#3f8bda'); tb.addColorStop(1, '#1f5fae');
      ctx.fillStyle = tb;
      ctx.fillRect(wx, wy, ww, 26 * S);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 ' + (12.5 * S) + 'px "Malgun Gothic",sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('내 컴퓨터', wx + 9 * S, wy + 17.5 * S);
      // window buttons
      ['#e35b4f', '#e8c34a', '#5fbf62'].forEach(function (c, i) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(wx + ww - (14 + i * 15) * S, wy + 13 * S, 5.2 * S, 0, Math.PI * 2);
        ctx.fill();
      });
      // menu bar
      ctx.fillStyle = '#e9e9e2'; ctx.fillRect(wx, wy + 26 * S, ww, 17 * S);
      ctx.fillStyle = '#3a3a3a'; ctx.font = '500 ' + (9.5 * S) + 'px "Malgun Gothic",sans-serif';
      ctx.fillText('파일   편집   보기   즐겨찾기   도움말', wx + 8 * S, wy + 38.5 * S);
      // client area
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx + 6 * S, wy + 47 * S, ww - 12 * S, wh - 53 * S);
      // drive icons
      var dx = wx + 22 * S, dy = wy + 66 * S;
      for (var i = 0; i < 3; i++) {
        ctx.fillStyle = '#c9cfe0'; ctx.strokeStyle = '#8d94a8'; ctx.lineWidth = 1 * S;
        ctx.fillRect(dx, dy + i * 46 * S, 44 * S, 26 * S);
        ctx.strokeRect(dx, dy + i * 46 * S, 44 * S, 26 * S);
        ctx.fillStyle = i === 0 ? '#7a90c9' : (i === 1 ? '#8fb98a' : '#c9a07a');
        ctx.fillRect(dx + 5 * S, dy + i * 46 * S + 5 * S, 22 * S, 8 * S);
        ctx.fillStyle = '#333'; ctx.font = '600 ' + (9 * S) + 'px "Malgun Gothic",sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(['로컬 디스크 (C:)', 'DVD 드라이브 (D:)', '공유 문서'][i],
                     dx + 54 * S, dy + i * 46 * S + 12 * S);
        ctx.fillStyle = '#777'; ctx.font = '400 ' + (8 * S) + 'px "Malgun Gothic",sans-serif';
        ctx.fillText(['남은 공간: 12.4GB', '비어 있음', '사진 · 문서'][i],
                     dx + 54 * S, dy + i * 46 * S + 23 * S);
      }
      // status bar
      ctx.fillStyle = '#ecece4'; ctx.fillRect(wx, wy + wh - 16 * S, ww, 16 * S);
      ctx.fillStyle = '#555'; ctx.font = '400 ' + (8.5 * S) + 'px "Malgun Gothic",sans-serif';
      ctx.fillText('개체 3개', wx + 8 * S, wy + wh - 5 * S);
    })();

    // (the game's own toolbar occupies the bottom of the screen, so the
    // desktop picture ends with the hill instead of a drawn taskbar)
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function restoreAllBg() {
    bgCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bgCtx.clearRect(0, 0, W, H);
    bgCtx.drawImage(bgClean, 0, 0, W, H);
  }

  /* Nibble a hole in the picture (ants eat it) — reveals the dark void below. */
  function nibbleBg(x, y, r) {
    bgCtx.save();
    bgCtx.globalCompositeOperation = 'destination-out';
    bgCtx.beginPath();
    bgCtx.arc(x, y, r, 0, Math.PI * 2);
    bgCtx.fill();
    bgCtx.restore();
  }

  /* Restore a circular patch of the picture from the pristine copy. */
  function restoreBg(x, y, r) {
    bgCtx.save();
    bgCtx.beginPath();
    bgCtx.arc(x, y, r, 0, Math.PI * 2);
    bgCtx.clip();
    bgCtx.drawImage(bgClean, 0, 0, W, H);
    bgCtx.restore();
  }

  function setPhoto(img) {
    photoImg = img;
    photoReady = true;
    bgKind = 'photo';
    paintCleanBg();
    restoreAllBg();
  }

  function resetAll() {
    fxCtx.clearRect(0, 0, W, H);
    dynCtx.clearRect(0, 0, W, H);
    restoreAllBg();
    particles.length = 0;
    shakeMag = 0;
  }

  function useDesktop() {
    bgKind = 'desktop';
    photoReady = false;
    photoImg = null;
    paintCleanBg();
    resetAll();
  }

  function clearDamage() {
    fxCtx.clearRect(0, 0, W, H);
  }

  /* ---------------- particles ---------------- */
  function add(p) {
    if (particles.length > maxParticles) particles.shift();
    p.life = p.life || 0.6;
    p.maxLife = p.life;
    p.vx = p.vx || 0;
    p.vy = p.vy || 0;
    p.size = p.size || 3;
    p.grav = p.grav == null ? 0 : p.grav;
    p.drag = p.drag == null ? 0.99 : p.drag;
    particles.push(p);
    return p;
  }

  function shards(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 460;
      add({ type: 'shard', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
            life: 0.5 + Math.random() * 0.7, size: 1.6 + Math.random() * 3.4,
            rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16,
            grav: 900, drag: 0.995, color: color || '#dff3ff' });
    }
  }

  function sparks(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 420;
      add({ type: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: 0.18 + Math.random() * 0.35, size: 1 + Math.random() * 1.8,
            grav: 420, drag: 0.96, color: color || '#ffd166' });
    }
  }

  function smoke(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      add({ type: 'smoke', x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 30, vy: -26 - Math.random() * 46,
            life: 0.55 + Math.random() * 0.8, size: 4 + Math.random() * 7, grow: 12,
            drag: 0.985, color: color || '150,150,160', alpha: 0.16 });
    }
  }

  function flame(x, y, size, life) {
    add({ type: 'flame', x: x, y: y,
          vx: (Math.random() - 0.5) * 26, vy: -52 - Math.random() * 80,
          life: life || (0.45 + Math.random() * 0.55), size: size || (7 + Math.random() * 10),
          grow: 4, drag: 0.99, color: '#ff8a1e' });
  }

  function crumbs(x, y, n) {
    for (var i = 0; i < n; i++) {
      add({ type: 'crumb', x: x, y: y, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50,
            life: 0.5 + Math.random() * 0.4, size: 1 + Math.random() * 1.8, grav: 500,
            drag: 0.99, color: '#8a6a44' });
    }
  }

  function ring(x, y, r0, r1, color, life) {
    add({ type: 'ring', x: x, y: y, r0: r0, r1: r1, life: life || 0.32, color: color || '255,255,255' });
  }

  function drops(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 260;
      add({ type: 'drop', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: 0.3 + Math.random() * 0.4, size: 1.4 + Math.random() * 3.4,
            grav: 520, drag: 0.99, color: color });
    }
  }

  function shake(mag) {
    shakeMag = Math.min(26, Math.max(shakeMag, mag));
  }

  function updateShake(dt) {
    if (shakeMag > 0.05) {
      shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      shakeY = (Math.random() - 0.5) * 2 * shakeMag;
      shakeMag *= Math.pow(0.0015, dt);   // fast decay
    } else {
      shakeMag = 0;
      shakeX = 0; shakeY = 0;
    }
    if (worldEl) {
      worldEl.style.transform = 'translate3d(' + shakeX.toFixed(2) + 'px,' +
        shakeY.toFixed(2) + 'px,0) scale(1.03)';
    }
  }

  /* ---------------- render loop ---------------- */
  var lastT = 0;
  var paused = false;

  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (paused) return;

    updateShake(dt);
    dynCtx.clearRect(0, 0, W, H);

    // particles
    var alive = 0;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      particles[alive++] = p;
      if (p.type !== 'ring') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
      }
      drawParticle(p);
    }
    particles.length = alive;

    if (window.Ants) Ants.frame(dt, dynCtx);
    if (window.Tools) Tools.frame(dt, dynCtx);
  }

  function drawParticle(p) {
    var t = p.life / p.maxLife;
    var ctx = dynCtx;
    if (p.type === 'flame') {
      var tt = p.life / p.maxLife;
      var sc = (p.size * (0.5 + 0.55 * tt)) / 22;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, 0.5 + tt * 0.5);
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.max(-0.5, Math.min(0.5, p.vx / 260)));
      if (flameSprite) {
        ctx.drawImage(flameSprite, -32 * sc, -78 * sc, 64 * sc, 96 * sc);
      }
      ctx.restore();
      return;
    }
    if (p.type === 'smoke') {
      ctx.save();
      ctx.globalAlpha = p.alpha * t * 0.9;
      var sr = (p.size + (1 - t) * (p.grow || 10));
      if (smokeSprite) {
        ctx.drawImage(smokeSprite, p.x - sr, p.y - sr, sr * 2, sr * 2);
      } else {
        ctx.fillStyle = 'rgb(' + p.color + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, sr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (p.type === 'ring') {
      var rr = p.r0 + (p.r1 - p.r0) * (1 - t);
      ctx.save();
      ctx.globalAlpha = t * 0.75;
      ctx.strokeStyle = 'rgba(' + p.color + ',1)';
      ctx.lineWidth = 2 + 4 * t;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.type === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, t * 1.5);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.012, p.y - p.vy * 0.012);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.type === 'shard') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.8);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.9, p.size * 0.7);
      ctx.lineTo(-p.size * 0.8, p.size * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      p.rot += p.vr * 0.016;
      return;
    }
    // crumb / drop / dot
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.type === 'drop' ? (0.6 + 0.6 * t) : 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- damage primitives (paint onto fx layer) ---------------- */
  function impactHole(x, y, r, light) {
    var ctx = fxCtx;
    ctx.save();
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(6,6,10,.95)');
    g.addColorStop(0.55, 'rgba(20,18,26,.8)');
    g.addColorStop(0.85, 'rgba(255,255,255,' + (light ? 0.5 : 0.28) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // radiating cracks
    var n = 5 + Math.floor(Math.random() * 5);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      crackLine(ctx, x, y, a, r * (1.4 + Math.random() * 3.2), 1.6);
    }
    ctx.restore();
  }

  function crackLine(ctx, x, y, angle, len, wid) {
    var steps = 3 + Math.floor(Math.random() * 3);
    var a = angle, px = x, py = y, w = wid;
    ctx.save();
    ctx.lineCap = 'round';
    for (var s = 0; s < steps; s++) {
      a += (Math.random() - 0.5) * 0.26;
      var d = (len / steps) * (0.7 + Math.random() * 0.7);
      var nx = px + Math.cos(a) * d;
      var ny = py + Math.sin(a) * d;
      // faint dark edge gives the crack depth on light backgrounds
      ctx.strokeStyle = 'rgba(16,12,22,.30)';
      ctx.lineWidth = w * 1.7;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      // bright glass edge, tapering out
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 - s * 0.12) + ')';
      ctx.lineWidth = Math.max(0.5, w);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
      px = nx; py = ny;
      w *= 0.72;
      if (w < 0.35) break;
    }
    ctx.restore();
  }

  /* Big hammer smash: punch-through hole, radial glass cracks, splinters. */
  function smashMark(x, y, power) {
    var ctx = fxCtx;
    var R = 34 * power;
    ctx.save();
    // impact hole
    var hg = ctx.createRadialGradient(x, y, 0, x, y, 11 * power);
    hg.addColorStop(0, 'rgba(4,4,8,.96)');
    hg.addColorStop(0.5, 'rgba(18,16,24,.85)');
    hg.addColorStop(0.78, 'rgba(255,255,255,.55)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(x, y, 11 * power, 0, Math.PI * 2); ctx.fill();

    // main radial cracks
    var web = 8 + Math.floor(Math.random() * 5);
    var tips = [];
    for (var i = 0; i < web; i++) {
      var a = (i / web) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      var len = R * (0.75 + Math.random() * 1.15);
      crackLine(ctx, x, y, a, len, 2.3 * power);
      tips.push({ a: a, r: len * (0.5 + Math.random() * 0.25) });
    }
    // shard edges: faint chords between neighbouring cracks
    ctx.save();
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = 'rgba(255,255,255,.26)';
    for (var q = 0; q < tips.length; q++) {
      if (Math.random() < 0.45) continue;
      var t1 = tips[q], t2 = tips[(q + 1) % tips.length];
      var p1x = x + Math.cos(t1.a) * t1.r, p1y = y + Math.sin(t1.a) * t1.r;
      var p2x = x + Math.cos(t2.a) * t2.r, p2y = y + Math.sin(t2.a) * t2.r;
      var mx = (p1x + p2x) / 2 + (Math.random() - 0.5) * 10;
      var my = (p1y + p2y) / 2 + (Math.random() - 0.5) * 10;
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.quadraticCurveTo(mx, my, p2x, p2y);
      ctx.stroke();
    }
    ctx.restore();
    // short splinters right around the impact
    for (var s = 0; s < 7; s++) {
      var sa = Math.random() * Math.PI * 2;
      crackLine(ctx, x + Math.cos(sa) * 4, y + Math.sin(sa) * 4, sa,
                7 + Math.random() * 16, 1.05 * power);
    }
    // a broken arc of glass, split into pieces
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = 1.1;
    for (var k = 0; k < 3; k++) {
      var a0 = Math.random() * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x, y, R * (0.85 + Math.random() * 0.5), a0, a0 + 0.5 + Math.random() * 0.9);
      ctx.stroke();
    }
    // dust burst
    ctx.globalCompositeOperation = 'lighter';
    var dg = ctx.createRadialGradient(x, y, 0, x, y, R * 0.9);
    dg.addColorStop(0, 'rgba(255,255,255,.16)');
    dg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.arc(x, y, R * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* Bullet hole: dark punch-through with a metal-rim highlight and short cracks. */
  function bulletMark(x, y) {
    var ctx = fxCtx;
    var r = 4.2 + Math.random() * 2.4;
    ctx.save();
    ctx.fillStyle = 'rgba(8,8,12,.94)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.62)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, r + 0.9, 0, Math.PI * 2); ctx.stroke();
    // dust ring
    var g = ctx.createRadialGradient(x, y, r, x, y, r + 9);
    g.addColorStop(0, 'rgba(30,28,34,.55)');
    g.addColorStop(1, 'rgba(30,28,34,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r + 9, 0, Math.PI * 2); ctx.fill();
    if (Math.random() < 0.6) {
      crackLine(ctx, x, y, Math.random() * Math.PI * 2, 12 + Math.random() * 26, 1.0);
    }
    ctx.restore();
  }

  /* Torn / clawed trail between two points (knife & chainsaw). */
  function tearMark(x1, y1, x2, y2, width) {
    var ctx = fxCtx;
    var dx = x2 - x1, dy = y2 - y1;
    var dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    var nx = -dy / dist, ny = dx / dist;
    var ang = Math.atan2(dy, dx);

    // jagged centre line, jittered only between the endpoints so the
    // trail stays continuous while dragging
    var pts = [[x1, y1]];
    var segs = Math.max(2, Math.round(dist / 9));
    for (var i = 1; i < segs; i++) {
      var t = i / segs;
      var jit = (Math.random() - 0.5) * width * 0.55;
      pts.push([x1 + dx * t + nx * jit, y1 + dy * t + ny * jit]);
    }
    pts.push([x2, y2]);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // soft shadowed gash
    ctx.strokeStyle = 'rgba(10,8,12,.22)';
    ctx.lineWidth = width * 1.25;
    strokePath(ctx, pts);
    // dark cut
    ctx.strokeStyle = 'rgba(8,6,10,.52)';
    ctx.lineWidth = width;
    strokePath(ctx, pts);
    // bright torn edge, one side only
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (var k = 0; k < pts.length; k++) {
      var ox = pts[k][0] + nx * (width * 0.55 + 0.6);
      var oy = pts[k][1] + ny * (width * 0.55 + 0.6);
      if (k === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
    // frayed fibres poking out of the tear
    for (var f = 0; f < 4; f++) {
      var tt = Math.random();
      var fx0 = x1 + dx * tt + nx * width * 0.4;
      var fy0 = y1 + dy * tt + ny * width * 0.4;
      var fl = 3 + Math.random() * 7;
      var fa = ang + (Math.random() - 0.5) * 2.4;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.12 + Math.random() * 0.22) + ')';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(fx0, fy0);
      ctx.lineTo(fx0 + Math.cos(fa) * fl, fy0 + Math.sin(fa) * fl);
      ctx.stroke();
    }
    ctx.restore();
  }

  function strokePath(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  function scorchMark(x, y, r, strength) {
    var ctx = fxCtx;
    ctx.save();
    // ragged char boundary
    ctx.beginPath();
    var pts = 9;
    for (var i = 0; i <= pts; i++) {
      var ang = (i / pts) * Math.PI * 2;
      var rr = r * (0.5 + Math.random() * 0.5);
      var px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(8,6,4,' + (0.20 * strength) + ')';
    ctx.fill();
    // darker centre
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.8);
    g.addColorStop(0, 'rgba(5,4,3,' + (0.42 * strength) + ')');
    g.addColorStop(0.6, 'rgba(14,9,6,' + (0.26 * strength) + ')');
    g.addColorStop(1, 'rgba(18,11,8,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function meltMark(x, y, r, color) {
    var ctx = fxCtx;
    ctx.save();
    // charred burn with a thin hot rim (repeated stamps build a molten line)
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(14,8,5,.55)');
    g.addColorStop(0.6, 'rgba(42,22,10,.34)');
    g.addColorStop(0.88, 'rgba(' + (color || '255,110,60') + ',.16)');
    g.addColorStop(1, 'rgba(' + (color || '255,110,60') + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* Paint: smooth union-of-circles splat with drips and a glossy highlight. */
  function paintBlob(x, y, r, color, alpha) {
    var ctx = fxCtx;
    var a = alpha == null ? 0.92 : alpha;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    var lobes = 3 + Math.floor(Math.random() * 4);
    for (var i = 0; i < lobes; i++) {
      var ang = Math.random() * Math.PI * 2;
      var d = r * (0.3 + Math.random() * 0.5);
      var lr = r * (0.3 + Math.random() * 0.4);
      ctx.moveTo(x + Math.cos(ang) * d + lr, y + Math.sin(ang) * d);
      ctx.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d, lr, 0, Math.PI * 2);
    }
    ctx.fill();
    // drips running down
    var drips = 1 + Math.floor(Math.random() * 3);
    for (var k = 0; k < drips; k++) {
      var dx = x + (Math.random() - 0.5) * r * 1.2;
      var dl = r * (0.5 + Math.random() * 1.4);
      var dw = 2 + Math.random() * 4;
      ctx.beginPath();
      ctx.moveTo(dx - dw, y);
      ctx.quadraticCurveTo(dx - dw * 0.3, y + dl * 0.7, dx, y + dl);
      ctx.quadraticCurveTo(dx + dw * 0.3, y + dl * 0.7, dx + dw, y);
      ctx.closePath();
      ctx.fill();
    }
    // glossy highlight
    ctx.globalAlpha = a * 0.3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.26, y - r * 0.3, r * 0.24, r * 0.15, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function eraseCircle(x, y, r) {
    fxCtx.save();
    fxCtx.globalCompositeOperation = 'destination-out';
    var g = fxCtx.createRadialGradient(x, y, r * 0.55, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fxCtx.fillStyle = g;
    fxCtx.beginPath();
    fxCtx.arc(x, y, r, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.restore();
  }

  return {
    init: init, resize: resize,
    get W() { return W; }, get H() { return H; }, get dpr() { return DPR; },
    bgCtx: function () { return bgCtx; },
    fxCtx: function () { return fxCtx; },
    dynCtx: function () { return dynCtx; },
    canvas: function () { return dynC; },
    setPhoto: setPhoto, resetAll: resetAll, clearDamage: clearDamage, useDesktop: useDesktop,
    nibbleBg: nibbleBg, restoreBg: restoreBg, restoreAllBg: restoreAllBg,
    add: add, shards: shards, sparks: sparks, smoke: smoke, flame: flame,
    crumbs: crumbs, ring: ring, drops: drops,
    shake: shake, smashMark: smashMark, bulletMark: bulletMark, tearMark: tearMark,
    scorchMark: scorchMark, meltMark: meltMark, paintBlob: paintBlob,
    eraseCircle: eraseCircle, roundRect: roundRect,
    setPaused: function (v) { paused = v; lastT = performance.now(); },
    particles: function () { return particles; }
  };
})();
