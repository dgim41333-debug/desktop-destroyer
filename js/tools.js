/* 바탕화면 부수기 — the nine tools and pointer input. */
var Tools = (function () {
  var now = function () { return performance.now() / 1000; };

  var TOOLS = [
    { id: 'hammer', icon: '🔨', name: '망치',   hint: '톡톡! 유리에 금이 가고 조각이 튑니다' },
    { id: 'saw',    icon: '🪚', name: '칼/톱',  hint: '드래그해서 화면을 찢고 긁습니다' },
    { id: 'gun',    icon: '🔫', name: '기관포', hint: '누르고 있으면 총알이 연사됩니다' },
    { id: 'fire',   icon: '🔥', name: '불',     hint: '불을 붙이면 주변으로 번집니다' },
    { id: 'paint',  icon: '🎨', name: '물감',   hint: '물풍선이 터져 색이 묻습니다' },
    { id: 'laser',  icon: '🔴', name: '레이저', hint: '빔으로 지져서 녹입니다' },
    { id: 'stamp',  icon: '⭐', name: '도장',   hint: '쿵! 도장을 찍습니다' },
    { id: 'ant',    icon: '🐜', name: '개미',   hint: '개미를 풀면 화면을 갉아먹습니다' },
    { id: 'eraser', icon: '🧽', name: '지우개', hint: '문지른 곳만 깨끗하게 복구됩니다' }
  ];

  var st = {
    tool: 'hammer',
    x: 0, y: 0, px: 0, py: 0,
    down: false,
    pointerId: null,
    lastMove: 0,
    lastHit: 0,
    nextShot: 0,
    nextFire: 0,
    firing: false,
    laserOn: false,
    sawOn: false,
    erasing: false,
    fires: 0,
    trail: []
  };

  var OPT = {
    paintColor: 'random',
    paintColors: ['#ff3b5c', '#ffd400', '#39d353', '#2e9bff', '#b45cff', '#ff8a00', '#ffffff', '#00e0d0'],
    stamp: 'star',
    stamps: [
      { id: 'star', name: '별' },
      { id: 'heart', name: '하트' },
      { id: 'paw', name: '발바닥' },
      { id: 'skull', name: '해골' },
      { id: 'lips', name: '입술' },
      { id: 'smile', name: '스마일' }
    ],
    laserColor: 'red'
  };

  /* ---------------- pointer wiring ---------------- */
  function bind() {
    var c = Engine.canvas();

    function pos(e) {
      var r = c.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (Engine.W / r.width),
        y: (e.clientY - r.top) * (Engine.H / r.height)
      };
    }

    c.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
    c.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    c.addEventListener('dblclick', function (e) { e.preventDefault(); });

    c.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      if (st.pointerId !== null) return;
      st.pointerId = e.pointerId;
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      var p = pos(e);
      st.x = st.px = p.x; st.y = st.py = p.y;
      st.down = true;
      Sfx.unlock();
      if (window.UI) UI.dismissHint();
      onDown(p.x, p.y);
    }, { passive: false });

    c.addEventListener('pointermove', function (e) {
      if (!st.down || e.pointerId !== st.pointerId) return;
      e.preventDefault();
      var p = pos(e);
      st.px = st.x; st.py = st.y;
      st.x = p.x; st.y = p.y;
      onMove(st.x, st.y, st.px, st.py);
    }, { passive: false });

    function end(e) {
      if (e.pointerId !== st.pointerId) return;
      st.pointerId = null;
      st.down = false;
      onUp();
    }
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', function (e) {
      if (st.down && e.pointerId === st.pointerId && !e.buttons) end(e);
    });
  }

  /* ---------------- tool dispatch ---------------- */
  function onDown(x, y) {
    switch (st.tool) {
      case 'hammer': smash(x, y); break;
      case 'saw':
        st.sawOn = true; Sfx.sawOn();
        var sa = Math.random() * Math.PI * 2;
        Engine.tearMark(x, y, x + Math.cos(sa) * 7, y + Math.sin(sa) * 7, 3.4);
        Engine.sparks(x, y, 2, '#ffe7a0');
        Ants.sliceSeg(x, y, x, y, 12);
        break;
      case 'gun':
        st.firing = true; shot(x, y); st.nextShot = now() + 0.07; break;
      case 'fire':
        ignite(x, y, 1); st.nextFire = now() + 0.10; break;
      case 'paint': splat(x, y); break;
      case 'laser':
        st.laserOn = true; Sfx.laserOn(); meltAt(x, y); break;
      case 'stamp': stampMark(x, y); break;
      case 'ant':
        Ants.spawn(x, y, 7);
        Sfx.click();
        if (window.UI) UI.toast('🐜 개미 7마리 투입!');
        break;
      case 'eraser':
        st.erasing = true; eraseAt(x, y); Sfx.erase(); break;
    }
  }

  function onMove(x, y, px, py) {
    var t = now();
    switch (st.tool) {
      case 'hammer':
        if (t - st.lastHit > 0.11 && Math.hypot(x - px, y - py) > 3) smash(x, y);
        break;
      case 'saw':
        Engine.tearMark(px, py, x, y, 3.4);
        Engine.sparks(x, y, 2, '#ffe7a0');
        Ants.sliceSeg(px, py, x, y, 16);
        if (Math.random() < 0.2) Engine.smoke(x, y, 1, '120,120,130');
        break;
      case 'gun':
        break; // aim handled in frame
      case 'fire':
        if (t - (st.lastFire || 0) > 0.07) { ignite(x, y, 0.8); st.lastFire = t; }
        break;
      case 'paint':
        if (t - (st.lastPaint || 0) > 0.16) { splat(x, y, 0.75); st.lastPaint = t; }
        break;
      case 'laser':
        meltAt(x, y);
        break;
      case 'stamp':
        if (t - st.lastHit > 0.09) { st.lastHit = t; stampMark(x, y); }
        break;
      case 'ant':
        if (t - (st.lastAnt || 0) > 0.22) { Ants.spawn(x, y, 5); st.lastAnt = t; }
        break;
      case 'eraser':
        eraseAt(x, y);
        break;
    }
  }

  function onUp() {
    st.firing = false;
    if (st.sawOn) { st.sawOn = false; Sfx.sawOff(); }
    if (st.laserOn) { st.laserOn = false; Sfx.laserOff(); }
    st.erasing = false;
    st.meltPt = null;
  }

  /* ---------------- hammer ---------------- */
  function smash(x, y) {
    var t = now();
    if (t - st.lastHit < 0.05) return;
    st.lastHit = t;
    var power = 0.85 + Math.random() * 0.35;
    Engine.smashMark(x, y, power);
    Engine.shards(x, y, 12, '#eaf7ff');
    Engine.shards(x, y, 5, '#bcd7e8');
    Engine.smoke(x, y, 2, '200,200,215');
    Engine.ring(x, y, 5, 40 * power, '255,255,255', 0.26);
    Engine.shake(11);
    Ants.squash(x, y, 24);
    Sfx.hammer();
  }

  /* ---------------- cannon ---------------- */
  var gunSide = 0;
  function shot(x, y) {
    gunSide = -gunSide;
    Engine.bulletMark(x, y);
    Engine.sparks(x + gunSide * 2, y, 4, '#ffd166');
    if (Math.random() < 0.55) Engine.smoke(x, y - 2, 1, '170,170,180');
    Engine.shake(3.2);
    Ants.shoot(x, y, 12);
    Sfx.gun();
  }

  /* ---------------- fire ---------------- */
  var spots = [];

  function addSpot(x, y, r, life) {
    if (spots.length > 45) spots.shift();
    spots.push({ x: x, y: y, r: r, life: life, max: life });
  }

  function ignite(x, y, power) {
    power = power || 1;
    addSpot(x, y, 18 + Math.random() * 12, 2.4 + Math.random() * 1.2);
    for (var i = 0; i < 6; i++) {
      Engine.flame(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 16,
                   9 + Math.random() * 12, 0.5 + Math.random() * 0.6);
    }
    Engine.scorchMark(x, y, 26 + Math.random() * 14, power);
    Engine.sparks(x, y, 4, '#ff9a3c');
    Ants.burn(x, y, 18);
    if (Math.random() < 0.6) Sfx.fireCrackle();
    st.fireStopAt = now() + 0.35;
  }

  /* Living burn spots: they glow, blacken, creep outward, then die out. */
  function updateFire(dt) {
    for (var i = spots.length - 1; i >= 0; i--) {
      var sp = spots[i];
      sp.life -= dt;
      sp.r += 5 * dt;
      if (sp.life <= 0) { spots.splice(i, 1); continue; }
      var heat = Math.min(1, sp.life / sp.max);

      if (Math.random() < dt * 30) {
        var a = Math.random() * Math.PI * 2, d = Math.random() * sp.r;
        Engine.flame(sp.x + Math.cos(a) * d, sp.y + Math.sin(a) * d,
                     8 + Math.random() * 11, 0.45 + Math.random() * 0.6);
      }
      if (Math.random() < dt * 16) {
        Engine.scorchMark(sp.x + (Math.random() - 0.5) * sp.r,
                          sp.y + (Math.random() - 0.5) * sp.r,
                          10 + Math.random() * 12, 0.75 * heat);
      }
      if (Math.random() < dt * 9) {
        Engine.smoke(sp.x + (Math.random() - 0.5) * sp.r, sp.y - 8, 1, '70,64,60');
      }
      if (Math.random() < dt * 4) {
        Engine.sparks(sp.x + (Math.random() - 0.5) * sp.r, sp.y, 1, '#ffb060');
      }
      Ants.burn(sp.x, sp.y, sp.r * 1.05);

      // creep into a neighbour spot so the fire slowly spreads and then dies
      if (sp.life > 1.7 && spots.length < 16 && Math.random() < dt * 0.3) {
        var aa = Math.random() * Math.PI * 2;
        var dd = sp.r * (1.0 + Math.random() * 1.3);
        addSpot(sp.x + Math.cos(aa) * dd, sp.y + Math.sin(aa) * dd,
                sp.r * 0.7, sp.life * 0.65);
      }
    }
    if (spots.length && !st.fireSound) { st.fireSound = true; Sfx.fireOn(); }
    if (!spots.length && st.fireSound) { st.fireSound = false; Sfx.fireOff(); }
  }

  /* ---------------- paint ---------------- */
  function pickColor() {
    if (OPT.paintColor === 'random') {
      return OPT.paintColors[Math.floor(Math.random() * OPT.paintColors.length)];
    }
    return OPT.paintColor;
  }

  function splat(x, y, scale) {
    scale = scale || 1;
    var color = pickColor();
    var r = (16 + Math.random() * 20) * scale;
    var blobs = 3 + Math.floor(Math.random() * 4);
    for (var i = 0; i < blobs; i++) {
      Engine.paintBlob(x + (Math.random() - 0.5) * r * 1.5,
                       y + (Math.random() - 0.5) * r * 1.5,
                       r * (0.45 + Math.random() * 0.55), color, 0.9);
    }
    Engine.drops(x, y, 14, color);
    Engine.ring(x, y, r * 0.4, r * 1.9, '255,255,255', 0.22);
    Ants.squash(x, y, r * 0.55);
    Sfx.splat();
  }

  /* ---------------- laser ---------------- */
  function meltAt(x, y) {
    var last = st.meltPt;
    if (!last) {
      st.meltPt = { x: x, y: y };
      stampMelt(x, y);
      return;
    }
    var d = Math.hypot(x - last.x, y - last.y);
    // burn a continuous line: stamp every ~6px along the drag
    if (d < 6) {
      if (now() - (st.lastMelt || 0) > 0.07) stampMelt(x, y);
      return;
    }
    var n = Math.min(40, Math.max(1, Math.round(d / 4.5)));
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      stampMelt(last.x + (x - last.x) * t, last.y + (y - last.y) * t);
    }
    st.meltPt = { x: x, y: y };
  }

  function stampMelt(x, y) {
    st.lastMelt = now();
    var color = OPT.laserColor === 'blue' ? '90,180,255' : '255,110,60';
    Engine.meltMark(x, y, 4 + Math.random() * 2, color);
    if (Math.random() < 0.5) Engine.sparks(x, y, 1, OPT.laserColor === 'blue' ? '#9fe1ff' : '#ffb066');
    if (Math.random() < 0.12) Engine.smoke(x, y - 3, 1, '90,80,80');
    if (Math.random() < 0.3) Ants.burn(x, y, 12);
  }

  /* ---------------- stamps ---------------- */
  function stampMark(x, y) {
    var ctx = Engine.fxCtx();
    var shape = OPT.stamp;
    var r = 40 + Math.random() * 6;
    var rot = (Math.random() - 0.5) * 0.5;
    var pal = {
      star: '#ffd400', heart: '#ff2d55', paw: '#8b5a2b',
      skull: '#1b1b1f', lips: '#e8175d', smile: '#ffcc00'
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = pal[shape] || '#ffd400';
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 2;
    drawShape(ctx, shape, r);
    ctx.restore();

    // ink splatter around the stamp
    Engine.drops(x, y, 8, pal[shape] || '#ffd400');
    Engine.ring(x, y, r * 0.5, r * 1.5, '255,255,255', 0.25);
    Engine.shake(9);
    Ants.squash(x, y, r * 0.8);
    Sfx.stamp();
  }

  function drawShape(ctx, shape, r) {
    ctx.beginPath();
    if (shape === 'star') {
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5;
        var rr = i % 2 === 0 ? r : r * 0.45;
        var px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape === 'heart') {
      ctx.moveTo(0, r * 0.75);
      ctx.bezierCurveTo(-r * 1.25, -r * 0.15, -r * 0.55, -r * 0.95, 0, -r * 0.35);
      ctx.bezierCurveTo(r * 0.55, -r * 0.95, r * 1.25, -r * 0.15, 0, r * 0.75);
      ctx.closePath();
    } else if (shape === 'paw') {
      ctx.ellipse(0, r * 0.30, r * 0.52, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      var toes = [[-0.62, -0.22, 0.20], [-0.22, -0.58, 0.21], [0.24, -0.58, 0.21], [0.63, -0.20, 0.20]];
      for (var t = 0; t < toes.length; t++) {
        ctx.beginPath();
        ctx.ellipse(toes[t][0] * r, toes[t][1] * r, toes[t][2] * r, toes[t][2] * r * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    } else if (shape === 'skull') {
      ctx.ellipse(0, -r * 0.15, r * 0.62, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-r * 0.34, r * 0.28, r * 0.68, r * 0.40, r * 0.14)
                    : ctx.rect(-r * 0.34, r * 0.28, r * 0.68, r * 0.40);
      ctx.fill();
      // eyes & nose punched out
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.ellipse(-r * 0.26, -r * 0.22, r * 0.17, r * 0.20, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.26, -r * 0.22, r * 0.17, r * 0.20, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, r * 0.02); ctx.lineTo(-r * 0.10, r * 0.22); ctx.lineTo(r * 0.10, r * 0.22);
      ctx.closePath(); ctx.fill();
      for (var k = -1; k <= 1; k++) {
        ctx.fillRect(k * r * 0.20 - r * 0.03, r * 0.30, r * 0.06, r * 0.30);
      }
      ctx.restore();
      return;
    } else if (shape === 'lips') {
      ctx.moveTo(-r * 0.85, 0);
      ctx.quadraticCurveTo(-r * 0.4, -r * 0.62, 0, -r * 0.16);
      ctx.quadraticCurveTo(r * 0.4, -r * 0.62, r * 0.85, 0);
      ctx.quadraticCurveTo(r * 0.35, r * 0.72, 0, r * 0.62);
      ctx.quadraticCurveTo(-r * 0.35, r * 0.72, -r * 0.85, 0);
      ctx.closePath();
    } else { // smile
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.fillStyle = 'rgba(40,25,10,.9)';
      ctx.beginPath(); ctx.ellipse(-r * 0.28, -r * 0.18, r * 0.10, r * 0.14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.28, -r * 0.18, r * 0.10, r * 0.14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = r * 0.11; ctx.strokeStyle = 'rgba(40,25,10,.9)'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, r * 0.02, r * 0.42, 0.28 * Math.PI, 0.72 * Math.PI); ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fill();
    ctx.stroke();
  }

  /* ---------------- eraser ---------------- */
  function eraseAt(x, y) {
    var r = 34;
    Engine.eraseCircle(x, y, r);
    Engine.restoreBg(x, y, r * 0.92);
    Ants.sliceSeg(x, y, x, y, r * 0.9);
    Engine.crumbs(x, y, 1);
  }

  /* ---------------- per-frame continuous effects ---------------- */
  function frame(dt, ctx) {
    var t = now();

    // cannon auto fire while held
    if (st.firing) {
      if (t >= st.nextShot) {
        var jx = (Math.random() - 0.5) * 7, jy = (Math.random() - 0.5) * 7;
        shot(st.x + jx, st.y + jy);
        st.nextShot = t + 0.075;
      }
      if (Math.random() < 0.35) Engine.smoke(st.x, st.y - 6, 1, '150,150,160');
    }

    // fire: keep feeding while held, burn spots creep and die on their own
    if (st.down && st.tool === 'fire' && t < (st.fireStopAt || 0)) {
      if (t >= st.nextFire) {
        ignite(st.x + (Math.random() - 0.5) * 16, st.y + (Math.random() - 0.5) * 14, 0.7);
        st.nextFire = t + 0.10;
      }
    }
    updateFire(dt);

    // laser beam
    if (st.laserOn) {
      drawBeam(ctx, st.x, st.y);
      meltAt(st.x, st.y);
      drawHotTrail(ctx);
      if (st.down && st.tool === 'laser') {
        Ants.burn(st.x, st.y, 12);
      }
    } else if (st.trail.length) {
      drawHotTrail(ctx);
    }

    // eraser brush ring while rubbing
    if (st.erasing && st.down && st.tool === 'eraser') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(st.x, st.y, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      if (Math.random() < 0.15) Sfx.erase();
    }
  }

  /* Molten glow trail that lingers briefly where the beam just cut. */
  function drawHotTrail(ctx) {
    var t = now();
    if (st.laserOn) {
      st.trail.push({ x: st.x, y: st.y, t: t });
      if (st.trail.length > 60) st.trail.shift();
    }
    while (st.trail.length && t - st.trail[0].t > 1.0) st.trail.shift();
    if (st.trail.length < 2) return;
    var blue = OPT.laserColor === 'blue';
    var glow = blue ? '90,170,255' : '255,120,40';
    var core = blue ? '210,240,255' : '255,235,190';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 1; i < st.trail.length; i++) {
      var a = st.trail[i - 1], b = st.trail[i];
      var age = t - b.t;
      var k = Math.max(0, 1 - age / 1.0);
      ctx.strokeStyle = 'rgba(' + glow + ',' + (0.6 * k) + ')';
      ctx.lineWidth = 8 * k + 1.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + core + ',' + (0.85 * k) + ')';
      ctx.lineWidth = 2.4 * k + 0.6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBeam(ctx, x, y) {
    var ox = Engine.W * 0.5, oy = -30;
    var blue = OPT.laserColor === 'blue';
    var core = blue ? '160,220,255' : '255,220,200';
    var glow = blue ? '60,150,255' : '255,60,40';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // outer glow
    ctx.strokeStyle = 'rgba(' + glow + ',.30)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x, y); ctx.stroke();
    // middle
    ctx.strokeStyle = 'rgba(' + glow + ',.55)';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x, y); ctx.stroke();
    // core
    ctx.strokeStyle = 'rgba(' + core + ',.95)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x, y); ctx.stroke();
    // impact flare
    var g = ctx.createRadialGradient(x, y, 0, x, y, 34);
    g.addColorStop(0, 'rgba(' + core + ',.95)');
    g.addColorStop(0.25, 'rgba(' + glow + ',.55)');
    g.addColorStop(1, 'rgba(' + glow + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
    // spinning sparks at impact
    for (var i = 0; i < 3; i++) {
      var a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 22;
      ctx.fillStyle = 'rgba(' + core + ',' + (0.4 + Math.random() * 0.5) + ')';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + Math.random() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- api ---------------- */
  function setTool(id) {
    if (st.sawOn) { st.sawOn = false; Sfx.sawOff(); }
    if (st.laserOn) { st.laserOn = false; Sfx.laserOff(); }
    st.tool = id;
    st.down = false;
    st.firing = false;
    st.erasing = false;
    var t = TOOLS.filter(function (x) { return x.id === id; })[0];
    if (window.UI) UI.onToolChange(t);
  }

  /* Clears live effects that live outside the canvas layers (burning spots, loops). */
  function reset() {
    spots.length = 0;
    st.firing = false;
    st.sawOn = false;
    st.laserOn = false;
    st.erasing = false;
    st.fireStopAt = 0;
    st.trail.length = 0;
    st.meltPt = null;
    if (st.fireSound) { st.fireSound = false; Sfx.fireOff(); }
    Sfx.sawOff();
    Sfx.laserOff();
  }

  return {
    TOOLS: TOOLS, OPT: OPT, st: st,
    bind: bind, frame: frame, setTool: setTool, reset: reset,
    tool: function () { return st.tool; },
    burnSpots: function () { return spots.length; }
  };
})();
