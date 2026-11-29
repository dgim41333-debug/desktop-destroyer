/* 바탕화면 부수기 — toolbar, options, photo import, reset, toast. */
var UI = (function () {
  var toolScroll, optBar, toastEl, hintEl, picker;

  function el(id) { return document.getElementById(id); }

  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1600);
  }

  function dismissHint() {
    if (hintEl && !hintEl.classList.contains('gone')) {
      hintEl.classList.add('gone');
      setTimeout(function () { if (hintEl.parentNode) hintEl.parentNode.removeChild(hintEl); }, 600);
    }
  }

  /* ---------------- tool buttons ---------------- */
  function buildTools() {
    toolScroll.innerHTML = '';
    Tools.TOOLS.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'tool';
      b.dataset.id = t.id;
      b.innerHTML = '<span class="ico">' + t.icon + '</span><span>' + t.name + '</span>';
      b.addEventListener('click', function (e) {
        e.preventDefault();
        Sfx.unlock();
        Sfx.click();
        Tools.setTool(t.id);
      });
      toolScroll.appendChild(b);
    });
    markSelected('hammer');
  }

  function markSelected(id) {
    var nodes = toolScroll.querySelectorAll('.tool');
    for (var i = 0; i < nodes.length; i++) {
      var sel = nodes[i].dataset.id === id;
      nodes[i].classList.toggle('sel', sel);
      if (sel && nodes[i].scrollIntoView) {
        try { nodes[i].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
        catch (e) { }
      }
    }
  }

  function onToolChange(t) {
    if (!t) return;
    markSelected(t.id);
    buildOptions(t.id);
    toast(t.icon + ' ' + t.name + ' — ' + t.hint, 1900);
  }

  /* ---------------- per-tool option strip ---------------- */
  function chip(label, selected, onClick, swatchColor) {
    var b = document.createElement('button');
    b.className = 'chip' + (selected ? ' sel' : '');
    if (swatchColor) {
      b.innerHTML = '<span class="sw" style="background:' + swatchColor + '"></span>' + label;
    } else {
      b.textContent = label;
    }
    b.addEventListener('click', function (e) {
      e.preventDefault();
      Sfx.click();
      onClick(b);
    });
    return b;
  }

  function buildOptions(id) {
    optBar.innerHTML = '';
    var any = false;

    if (id === 'paint') {
      any = true;
      optBar.appendChild(chip('랜덤', Tools.OPT.paintColor === 'random', function () {
        Tools.OPT.paintColor = 'random';
        buildOptions('paint');
        toast('물감: 랜덤 색');
      }, 'linear-gradient(135deg,#ff3b5c,#ffd400,#39d353,#2e9bff)'));
      Tools.OPT.paintColors.forEach(function (c) {
        var b = chip('', Tools.OPT.paintColor === c, function () {
          Tools.OPT.paintColor = c;
          buildOptions('paint');
          toast('물감 색 선택');
        }, c);
        b.style.width = '44px';
        optBar.appendChild(b);
      });
    } else if (id === 'stamp') {
      any = true;
      Tools.OPT.stamps.forEach(function (s) {
        optBar.appendChild(chip(s.name, Tools.OPT.stamp === s.id, function () {
          Tools.OPT.stamp = s.id;
          buildOptions('stamp');
          toast('도장: ' + s.name);
        }));
      });
    } else if (id === 'laser') {
      any = true;
      optBar.appendChild(chip('🔴 빨강', Tools.OPT.laserColor === 'red', function () {
        Tools.OPT.laserColor = 'red'; buildOptions('laser'); toast('레이저: 빨강');
      }));
      optBar.appendChild(chip('🔵 파랑', Tools.OPT.laserColor === 'blue', function () {
        Tools.OPT.laserColor = 'blue'; buildOptions('laser'); toast('레이저: 파랑');
      }));
    } else if (id === 'ant') {
      any = true;
      optBar.appendChild(chip('🐜 7마리 놓기', false, function () {
        Ants.spawn(Engine.W * 0.5, Engine.H * 0.55, 7);
        toast('개미 7마리 투입!');
      }));
      optBar.appendChild(chip('🐜🐜 20마리', false, function () {
        Ants.spawn(Engine.W * 0.5, Engine.H * 0.55, 20);
        toast('개미 20마리 투입!');
      }));
    } else if (id === 'eraser') {
      any = true;
      optBar.appendChild(chip('🖼 기본 배경으로', false, function () {
        Engine.useDesktop();
        Ants.clear();
        Tools.reset();
        toast('기본 바탕화면으로 돌아왔습니다');
      }));
    }

    optBar.classList.toggle('show', any);
  }

  /* ---------------- photo import ---------------- */
  function initPhoto() {
    picker = el('filePicker');
    el('btnPhoto').addEventListener('click', function (e) {
      e.preventDefault();
      Sfx.unlock();
      Sfx.click();
      try {
        picker.value = '';
        picker.click();
      } catch (err) {
        toast('사진 선택을 열 수 없습니다');
      }
    });

    picker.addEventListener('change', function () {
      var f = picker.files && picker.files[0];
      if (!f) return;
      var url = URL.createObjectURL(f);
      var img = new Image();
      img.onload = function () {
        Engine.clearDamage();
        Ants.clear();
        Tools.reset();
        Engine.setPhoto(img);
        URL.revokeObjectURL(url);
        dismissHint();
        toast('📸 사진 배경 적용! 이제 부숴보세요', 2200);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        toast('이 사진은 열 수 없어요. 다른 사진을 골라주세요', 2600);
      };
      img.src = url;
    });
  }

  /* ---------------- top buttons ---------------- */
  function initTop() {
    el('btnReset').addEventListener('click', function (e) {
      e.preventDefault();
      Sfx.unlock();
      Engine.resetAll();
      Ants.clear();
      Tools.reset();
      Sfx.reset();
      toast('🧹 새 화면! 처음부터 다시 부숴보세요');
    });

    var soundBtn = el('btnSound');
    soundBtn.addEventListener('click', function (e) {
      e.preventDefault();
      Sfx.unlock();
      var m = !Sfx.isMuted();
      Sfx.setMuted(m);
      el('soundIco').textContent = m ? '🔇' : '🔊';
      soundBtn.classList.toggle('on', !m);
      if (!m) Sfx.click();
      toast(m ? '소리 끔' : '소리 켬');
    });
  }

  /* ---------------- lifecycle hooks from MainActivity ---------------- */
  window.gamePause = function () {
    Engine.setPaused(true);
    try { Sfx.suspend(); } catch (e) {}
    try { Tools.reset(); } catch (e) {}
  };
  window.gameResume = function () {
    Engine.setPaused(false);
    try { Sfx.resume(); } catch (e) {}
  };
  window.handleAndroidBack = function () {
    // Back behaves like the system default: leave the game.
    return false;
  };

  function init() {
    toastEl = el('toast');
    hintEl = el('hint');
    toolScroll = el('toolScroll');
    optBar = el('optBar');

    Engine.init();
    Tools.bind();
    buildTools();
    Tools.setTool('hammer');
    initPhoto();
    initTop();

    // first tap / 7s hides the intro hint
    setTimeout(dismissHint, 7000);
    document.addEventListener('pointerdown', dismissHint, { once: true });
  }

  return {
    init: init, toast: toast, dismissHint: dismissHint,
    onToolChange: onToolChange, buildOptions: buildOptions
  };
})();

UI.init();
