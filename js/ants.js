/* 바탕화면 부수기 — the ants: they crawl, chew the picture, and die to every other tool. */
var Ants = (function () {
  var list = [];
  var MAX = 90;

  function spawn(x, y, n) {
    n = n || 7;
    for (var i = 0; i < n; i++) {
      if (list.length >= MAX) list.shift();
      var a = Math.random() * Math.PI * 2;
      var sp = 16 + Math.random() * 26;
      list.push({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 26,
        a: a,
        speed: sp,
        wob: Math.random() * 6,
        eat: 0.1 + Math.random() * 0.5,
        size: 0.85 + Math.random() * 0.45,
        dead: false,
        life: 0
      });
    }
  }

  function frame(dt, ctx) {
    var W = Engine.W, H = Engine.H;
    var fx = Engine.fxCtx();
    for (var i = list.length - 1; i >= 0; i--) {
      var ant = list[i];
      if (ant.dead) { list.splice(i, 1); continue; }
      ant.life += dt;

      // wander: small random turns + soft push back inside the screen
      ant.wob += dt * (2 + ant.speed * 0.05);
      ant.a += Math.sin(ant.wob * 1.7) * 0.9 * dt + (Math.random() - 0.5) * 1.6 * dt;
      if (ant.x < 14) ant.a += (0 - ant.a > 0 ? 0 : 1) * 2.2 * dt + 0;
      if (ant.x < 18) ant.a = ant.a * 0.86 + 0 * 0.14;
      if (ant.x > W - 18) ant.a = ant.a * 0.86 + Math.PI * 0.14;
      if (ant.y < 18) ant.a = ant.a * 0.86 + (Math.PI * 0.5) * 0.14;
      if (ant.y > H - 18) ant.a = ant.a * 0.86 + (-Math.PI * 0.5) * 0.14;

      var vx = Math.cos(ant.a) * ant.speed;
      var vy = Math.sin(ant.a) * ant.speed;
      ant.x += vx * dt;
      ant.y += vy * dt;

      // chewing: nibble the picture away and drop crumbs
      ant.eat -= dt;
      if (ant.eat <= 0) {
        ant.eat = 0.05 + Math.random() * 0.09;
        var r = 1.0 + Math.random() * 1.6;
        Engine.nibbleBg(ant.x + (Math.random() - 0.5) * 3, ant.y + (Math.random() - 0.5) * 3, r);
        if (Math.random() < 0.35) Engine.crumbs(ant.x, ant.y, 1);
        if (Math.random() < 0.05) {
          // a bigger bite now and then
          Engine.nibbleBg(ant.x, ant.y, 2.8 + Math.random() * 2.4);
        }
      }
      drawAnt(ctx, ant);
    }
    // no ants: make sure no stale reference
  }

  function drawAnt(ctx, ant) {
    var s = ant.size;
    var ang = ant.a;
    ctx.save();
    ctx.translate(ant.x, ant.y);
    ctx.rotate(ang);
    ctx.scale(s, s);

    // legs (3 pairs), animated
    var swing = Math.sin(ant.life * 22 + ant.wob) * 2.2;
    ctx.strokeStyle = 'rgba(20,12,8,.9)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var bx = -1 + i * 2.6;
      var sw = swing * (i % 2 === 0 ? 1 : -1);
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx - 1 + sw * 0.5, -5.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx - 1 - sw * 0.5, 5.2);
      ctx.stroke();
    }
    // abdomen, thorax, head
    ctx.fillStyle = '#241812';
    ctx.beginPath(); ctx.ellipse(-5.6, 0, 4.0, 3.0, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-1.2, 0, 2.0, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3.0, 0, 2.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    // chitin shine
    ctx.fillStyle = 'rgba(160,120,80,.35)';
    ctx.beginPath(); ctx.ellipse(-6.4, -1.2, 2.0, 1.1, -0.5, 0, Math.PI * 2); ctx.fill();
    // antennae
    ctx.strokeStyle = 'rgba(24,16,10,.95)';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(4.4, -1.0); ctx.quadraticCurveTo(8.4, -3.6, 10.0, -1.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.4, 1.0); ctx.quadraticCurveTo(8.4, 3.6, 10.0, 1.4); ctx.stroke();
    ctx.restore();
  }

  /* ---------- deaths ---------- */
  function splat(ant, color) {
    var fx = Engine.fxCtx();
    fx.save();
    fx.globalAlpha = 0.65;
    fx.fillStyle = color || 'rgba(60,36,20,1)';
    fx.beginPath();
    fx.ellipse(ant.x, ant.y, 5.5, 3.4, ant.a, 0, Math.PI * 2);
    fx.fill();
    fx.restore();
  }

  function squash(x, y, r) {
    var hits = 0;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      if (Math.hypot(a.x - x, a.y - y) <= r) {
        a.dead = true; hits++;
        splat(a, 'rgba(70,40,22,1)');
        Engine.crumbs(a.x, a.y, 4);
      }
    }
    if (hits) Sfx.squish();
    return hits;
  }

  function burn(x, y, r) {
    var hits = 0;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      if (Math.hypot(a.x - x, a.y - y) <= r) {
        a.dead = true; hits++;
        Engine.flame(a.x, a.y, 7 + Math.random() * 6, 0.5);
        Engine.flame(a.x, a.y, 5, 0.35);
        Engine.smoke(a.x, a.y, 2);
      }
      // ants next to a flame catch fire too
      else if (Math.hypot(a.x - x, a.y - y) <= r + 16 && Math.random() < 0.35) {
        a.dead = true; hits++;
        Engine.flame(a.x, a.y, 6, 0.4);
        Engine.scorchMark(a.x, a.y, 9, 0.7);
      }
    }
    return hits;
  }

  function shoot(x, y, r) {
    var hits = 0;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      if (Math.hypot(a.x - x, a.y - y) <= r) {
        a.dead = true; hits++;
        Engine.sparks(a.x, a.y, 4, '#ffd166');
        Engine.crumbs(a.x, a.y, 5);
        splat(a, 'rgba(30,20,14,1)');
      }
    }
    return hits;
  }

  function sliceSeg(x1, y1, x2, y2, r) {
    var hits = 0;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      if (distToSeg(a.x, a.y, x1, y1, x2, y2) <= r) {
        a.dead = true; hits++;
        splat(a, 'rgba(50,32,20,1)');
        Engine.crumbs(a.x, a.y, 3);
      }
    }
    return hits;
  }

  function near(x, y, r) {
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      if (!list[i].dead && Math.hypot(list[i].x - x, list[i].y - y) <= r) n++;
    }
    return n;
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    var t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function clear() { list.length = 0; }
  function count() { return list.length; }

  return { spawn: spawn, frame: frame, squash: squash, burn: burn, shoot: shoot,
           sliceSeg: sliceSeg, near: near, clear: clear, count: count, list: list };
})();
