/* Storm Ship - UI layer. Game rules live in state.js (StormCore). */
(function () {
  'use strict';
  var C = window.StormCore;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');
  var SLOT = [1, 2, 3, 4, 5, 0, 6, 7]; // grid slot -> sailor id (player sits bottom row)
  var MOVE_ICON = { BRIBE: '💰', ACCUSE: '👉', PROMISE: '🤝', KICK: '🥾' };
  var DEFAULT_NAMES = ['Ravi', 'Kai', 'Mira', 'Jax', 'Zed', 'Noor', 'Tara', 'Leo'];

  // ---------- storage ----------
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lbGet() { try { return JSON.parse(lsGet('storm.lb', '[]')) || []; } catch (e) { return []; } }
  function lbAdd(entry) {
    var lb = lbGet(); lb.push(entry);
    lb.sort(function (a, b) { return b.score - a.score; });
    lb = lb.slice(0, 10); lsSet('storm.lb', JSON.stringify(lb)); return lb;
  }
  function renderLb(el, mine) {
    var lb = lbGet().slice(0, 5);
    el.innerHTML = lb.length ? lb.map(function (e) {
      return '<li class="' + (mine && e.t === mine ? 'me' : '') + '">' + esc(e.name) + ' — ' + e.score + ' ' + (e.icon || '') + ' <em>' + (e.mode === 'daily' ? '📅' + e.day : '🎲') + '</em></li>';
    }).join('') : '<li><em>Nobody yet. Be the first fish.</em></li>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- sound (WebAudio, generated) ----------
  var AC = null, muted = lsGet('storm.mute', '0') === '1';
  function ac() {
    if (muted) return null;
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(f, d, type, vol, slide, delay) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + (delay || 0), o = a.createOscillator(), gn = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + d);
    gn.gain.setValueAtTime(vol || 0.15, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(gn); gn.connect(a.destination); o.start(t0); o.stop(t0 + d + 0.02);
  }
  function noise(d, vol, f0, f1, delay) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + (delay || 0), n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource(); s.buffer = buf;
    var fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + d);
    var gn = a.createGain(); gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(fl); fl.connect(gn); gn.connect(a.destination); s.start(t0);
  }
  var SFX = {
    tap: function () { tone(520, 0.07, 'triangle', 0.12); },
    coin: function () { tone(1318, 0.09, 'square', 0.08); tone(1760, 0.18, 'square', 0.08, 0, 0.08); },
    point: function () { tone(300, 0.15, 'sawtooth', 0.09, 700); },
    shake: function () { tone(440, 0.12, 'triangle', 0.1); tone(660, 0.16, 'triangle', 0.1, 0, 0.1); },
    boot: function () { tone(120, 0.18, 'sine', 0.3, 40); noise(0.12, 0.2, 800, 200); },
    no: function () { tone(220, 0.2, 'sawtooth', 0.08, 120); },
    splash: function () { noise(0.8, 0.5, 5000, 200); tone(300, 0.4, 'sine', 0.12, 80); },
    thunder: function () { noise(1.6, 0.5, 700, 70); },
    alarm: function () { tone(660, 0.2, 'square', 0.07); tone(500, 0.2, 'square', 0.07, 0, 0.2); },
    tick: function () { tone(900, 0.05, 'square', 0.06); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.25, 'triangle', 0.14, 0, i * 0.12); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.09, 0, i * 0.16); }); }
  };

  // ---------- state ----------
  var g = null, sel = null, last = 0, cardEls = [], uiKey = {}, lastTickSec = -1, nextFlash = 4, mode = 'random', lastRun = null, runSaved = false;

  function show(id) {
    ['menu', 'game', 'end'].forEach(function (s) { $(s).classList.toggle('active', s === id); });
  }

  // ---------- menu ----------
  var nameIn = $('nameIn');
  nameIn.value = lsGet('storm.name', DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)]);
  var daily = C.dailySeed();
  $('dailyKey').textContent = daily.key + ' · same storm for everyone';
  renderLb($('menuLb'));
  $('muteBtn').textContent = muted ? '🔇' : '🔊';
  $('muteBtn').onclick = function () { muted = !muted; lsSet('storm.mute', muted ? '1' : '0'); $('muteBtn').textContent = muted ? '🔇' : '🔊'; };
  $('dailyBtn').onclick = function () { startGame('daily'); };
  $('randomBtn').onclick = function () { startGame('random'); };
  $('againBtn').onclick = function () { startGame(mode); };
  $('menuBtn').onclick = function () { renderLb($('menuLb')); show('menu'); };

  function startGame(m) {
    mode = m;
    var name = (nameIn.value || '').trim() || DEFAULT_NAMES[0];
    lsSet('storm.name', name);
    var q = new URLSearchParams(location.search), o = { name: name, mode: m };
    if (m === 'daily') { var d = C.dailySeed(); o.seed = d.seed; o.dayKey = d.key; }
    else if (q.get('seed')) o.seed = parseInt(q.get('seed'), 10);
    g = C.createGame(o); window.__storm = g; sel = null; runSaved = false; uiKey = {}; lastTickSec = -1;
    ['introOv', 'revealOv', 'stormEndOv'].forEach(function (i) { $(i).classList.add('hidden'); });
    buildCards(); show('game'); ac(); SFX.tap(); showIntro();
  }

  // ---------- cards ----------
  function buildCards() {
    var box = $('cards'); box.innerHTML = ''; cardEls = [];
    SLOT.forEach(function (id, i) {
      var s = g.sailors[id], el = document.createElement('div');
      el.className = 'card' + (s.isPlayer ? ' me' : '');
      el.innerHTML = '<div class="mood"></div><div class="vc">0</div><div class="face">' + s.emoji + '</div><div class="nm">' + esc(s.isPlayer ? 'YOU' : s.name) + '</div><div class="tg"></div><div class="pt"></div>';
      el.onclick = function () { pickTarget(id); };
      box.appendChild(el);
      cardEls[id] = { el: el, mood: el.children[0], vc: el.children[1], face: el.children[2], tg: el.children[4], pt: el.children[5], slot: i, sunk: false };
    });
  }
  function slotCenter(i) {
    var deck = $('deck'), w = deck.clientWidth - 2, h = deck.clientHeight - 2;
    return { x: ((i % 4) + 0.5) / 4 * w, y: (Math.floor(i / 4) + 0.5) / 2 * h };
  }
  function pickTarget(id) {
    if (!g || (g.phase !== 'round' && g.phase !== 'mutiny')) return;
    var s = g.sailors[id];
    if (!s.alive || s.isPlayer) return;
    sel = (sel === id) ? null : id; SFX.tap();
  }

  // ---------- moves ----------
  document.querySelectorAll('#moves button').forEach(function (b) {
    b.onclick = function () {
      if (!g) return;
      var move = b.getAttribute('data-move');
      if (sel == null) { hint('👆 tap a sailor first', true); $('deck').classList.remove('shake'); void $('deck').offsetWidth; $('deck').classList.add('shake'); SFX.no(); return; }
      var target = sel, res = g.act(target, move);
      if (!res.ok) { SFX.no(); return; }
      sel = null; playMove(res);
    };
  });
  function center(el) {
    var a = app.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2 };
  }
  function fly(emoji, from, to, ms, opts, done) {
    opts = opts || {};
    var f = document.createElement('div'); f.className = 'fly'; f.textContent = emoji; $('fx').appendChild(f);
    var dx = to.x - from.x, dy = to.y - from.y, arc = opts.arc || 0;
    f.style.left = from.x + 'px'; f.style.top = from.y + 'px';
    var spin = opts.spin || 0;
    var anim = f.animate([
      { transform: 'translate(-50%,-50%) scale(.5) rotate(0deg)' },
      { transform: 'translate(calc(-50% + ' + dx / 2 + 'px),calc(-50% + ' + (dy / 2 - arc) + 'px)) scale(1.5) rotate(' + spin / 2 + 'deg)', offset: 0.55 },
      { transform: 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px)) scale(1) rotate(' + spin + 'deg)' }
    ], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    anim.onfinish = function () { f.remove(); if (done) done(); };
  }
  function pop(emoji, pos) {
    var p = document.createElement('div'); p.className = 'pop'; p.textContent = emoji;
    p.style.left = pos.x + 'px'; p.style.top = pos.y + 'px'; $('fx').appendChild(p);
    setTimeout(function () { p.remove(); }, 950);
  }
  function bubble(id, text) {
    var c = cardEls[id]; if (!c) return;
    var b = document.createElement('div'); b.className = 'bub'; b.textContent = text; c.el.appendChild(b);
    setTimeout(function () { b.remove(); }, 1550);
  }
  function banner(text, color) {
    var b = $('banner'); b.textContent = text; b.style.color = color || '#fff';
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  function playMove(res) {
    var from = center(cardEls[0].el), to = center(cardEls[res.target].el), m = res.move;
    var tEl = cardEls[res.target].el;
    if (m === 'BRIBE') { SFX.coin(); fly('💰', from, to, 650, { arc: 90, spin: 540 }, function () { SFX.coin(); pop(res.refused ? '🙅' : '🤑', to); }); }
    else if (m === 'ACCUSE') { SFX.point(); fly('👉', from, to, 420, { arc: 20 }, function () { pop(res.betrayal ? '💢' : '❗', to); wob(tEl); }); }
    else if (m === 'PROMISE') { SFX.shake(); fly('🤝', from, to, 600, { arc: 60, spin: 20 }, function () { pop(res.refused ? '🙅' : '✅', to); if (res.refused) SFX.no(); }); }
    else { SFX.boot(); fly('🥾', from, to, 330, { arc: 30, spin: -50 }, function () { pop('💥', to); wob(tEl); $('deck').classList.remove('shake'); void $('deck').offsetWidth; $('deck').classList.add('shake'); }); }
    res.flips.forEach(function (f) { setTimeout(function () { bubble(f.id, f.from === 0 ? '🙂' : '😮'); }, 450); });
    if (res.betrayal) { banner('BETRAYAL!', '#ff6b6b'); }
  }
  function wob(el) { el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-9deg)' }, { transform: 'rotate(9deg)' }, { transform: 'rotate(0)' }], { duration: 300 }); }

  // ---------- overlays ----------
  function showIntro() {
    var st = g.stormInfo(), ov = $('introOv');
    ov.innerHTML = '<h2>STORM ' + (g.storm + 1) + ' / 3</h2><h1>' + st.emoji + '<br>' + st.name.toUpperCase() + '</h1>' +
      '<div class="sub">⛵ ' + g.alive().length + ' sailors · ' + st.rounds + ' round' + (st.rounds > 1 ? 's' : '') + '</div>' +
      '<div class="sub">🚨 Round 1: they ALL vote YOU out</div><button class="big gold" id="goBtn">⚓ GO</button>';
    ov.classList.remove('hidden');
    $('goBtn').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }
  function showReveal() {
    var r = g.result, ov = $('revealOv'), counts = Object.keys(r.counts).map(Number).sort(function (a, b) { return r.counts[b] - r.counts[a]; }).filter(function (id) { return r.counts[id] > 0; });
    var chips = counts.map(function (id) {
      var s = g.sailors[id];
      return '<span class="chip' + (id === r.eliminated ? ' me' : '') + '">' + s.emoji + ' ' + r.counts[id] + '</span>';
    }).join('');
    var items = r.items.map(function (i) { return '<div><span>' + esc(i.label) + '</span><b>+' + i.pts + '</b></div>'; }).join('');
    ov.innerHTML = '<div class="votebar" style="min-height:0">' + chips + '</div>' +
      '<div class="splashtxt">💦 SPLASH! ' + r.elimEmoji + '</div>' +
      '<div class="roast">' + esc(r.roast) + '</div>' +
      (r.betrayLine ? '<div class="betray">' + esc(r.betrayLine) + '</div>' : '') +
      '<div class="items">' + items + '</div>' +
      '<div class="total">' + (r.playerDied ? 'OVERBOARD' : '+' + r.total) + '</div>' +
      '<button class="big' + (r.playerDied ? '' : ' gold') + '" id="nextBtn" style="pointer-events:none;opacity:.5">NEXT ▶</button>';
    ov.classList.remove('hidden');
    SFX.splash(); if (r.playerDied) setTimeout(SFX.lose, 500);
    var ec = cardEls[r.eliminated];
    if (ec) { ec.el.classList.add('sink'); var cp = slotCenter(ec.slot); var sp = document.createElement('div'); sp.className = 'splashfx'; sp.textContent = '💦'; sp.style.left = cp.x + 'px'; sp.style.top = cp.y + 'px'; $('deck').appendChild(sp); setTimeout(function () { sp.remove(); }, 1300); }
    setTimeout(function () { var b = $('nextBtn'); if (b) { b.style.pointerEvents = ''; b.style.opacity = ''; } }, 700);
    $('nextBtn').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }
  function showStormEnd() {
    var ov = $('stormEndOv'), st = C.STORMS[g.storm], last = g.storm === C.STORMS.length - 1;
    ov.innerHTML = '<h1>🌊<br>STORM ' + (g.storm + 1) + '<br>SURVIVED</h1><div class="roast">' + st.name + ' is behind you.</div>' +
      '<div class="total">+' + g.stormBonus + (last ? ' +300 🏝️' : '') + '</div><button class="big gold" id="stNext">' + (last ? '🏝️ REACH LAND' : 'NEXT STORM ▶') + '</button>';
    ov.classList.remove('hidden'); SFX.win();
    $('stNext').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }

  function hint(text, warn) { var h = $('hint'); h.textContent = text; h.classList.toggle('warn', !!warn); uiKey.hintLock = performance.now() + 1500; }

  // ---------- events ----------
  function handleEvents() {
    g.drain().forEach(function (e) {
      if (e.type === 'mutiny') {
        banner('🚨 MUTINY! 🚨', '#ff4040'); SFX.alarm();
        g.aliveBots().forEach(function (b, i) { setTimeout(function () { bubble(b.id, '😠👉'); }, 120 * i); });
      } else if (e.type === 'mutinyEnd') {
        banner(g.againstPlayer() === 0 ? 'MUTINY STOPPED!' : g.againstPlayer() + ' STILL VS YOU', g.againstPlayer() === 0 ? '#6dff8f' : '#ffb347');
      } else if (e.type === 'shout') {
        bubble(e.from, '👉' + g.sailors[e.to].emoji);
      } else if (e.type === 'resolve') { sel = null; showReveal(); }
      else if (e.type === 'stormEnd') showStormEnd();
      else if (e.type === 'storm') { buildCards(); showIntro(); }
      else if (e.type === 'over') finishRun();
    });
  }

  // ---------- render ----------
  function setTxt(key, el, v) { if (uiKey[key] !== v) { uiKey[key] = v; el.textContent = v; } }
  function setHtml(key, el, v) { if (uiKey[key] !== v) { uiKey[key] = v; el.innerHTML = v; } }
  function render() {
    var ph = g.phase, st = g.stormInfo(), live = (ph === 'round' || ph === 'mutiny'), rv = ph === 'reveal' && g.result;
    setTxt('hs', $('hStorm'), st.emoji + ' STORM ' + (g.storm + 1) + '/3 · ' + st.name);
    setTxt('hr', $('hRound'), 'R' + Math.min(g.round + 1, st.rounds) + '/' + st.rounds);
    setTxt('hl', $('hLeft'), '⛵ ' + (rv ? g.alive().length : g.alive().length));
    setTxt('sc', $('hScore'), '⭐ ' + g.score);
    setTxt('co', $('hCoins'), '💰 ' + g.coins);
    var pips = ''; for (var i = 0; i < C.TAPS; i++) pips += i < g.taps ? '●' : '○';
    setTxt('tp', $('taps'), live ? 'taps ' + pips : '');
    var left = Math.ceil(g.timeLeft()), tm = $('timer');
    setTxt('tm', tm, live ? String(left) : '—');
    tm.className = 'timer' + (ph === 'mutiny' ? ' mut' : (live && left <= 5 ? ' low' : ''));
    if (live && left !== lastTickSec) { lastTickSec = left; if (ph === 'mutiny') SFX.alarm(); else if (left <= 3 && left > 0) SFX.tick(); }
    var sp = g.sinkPct(); $('sinkFill').style.width = sp + '%'; setTxt('sp', $('sinkPct'), sp + '%');
    $('water').style.height = Math.max(0, (sp - 30)) * 0.35 + '%';
    $('deck').style.setProperty('--x', 0);

    // vote bar
    var counts = rv ? g.result.counts : g.counts(), votes = {};
    g.aliveBots().forEach(function (b) { votes[b.id] = g.effVote(b); });
    if (rv) votes = g.result.votes;
    if (ph === 'mutiny') {
      var n = g.againstPlayer();
      setHtml('vb', $('voteBar'), '<div class="against' + (n === 0 ? ' ok' : '') + '">' + n + ' against YOU</div>');
    } else if (live) {
      var ids = Object.keys(counts).map(Number).filter(function (id) { return counts[id] > 0; }).sort(function (a, b) { return counts[b] - counts[a]; });
      setHtml('vb', $('voteBar'), ids.map(function (id) {
        var s = g.sailors[id]; return '<span class="chip' + (id === 0 ? ' me' : '') + '">' + s.emoji + ' ' + counts[id] + '</span>';
      }).join('') + '<span style="font-size:3.4cqw;opacity:.7">votes</span>');
    } else setHtml('vb', $('voteBar'), '');

    // cards
    var elim = rv ? g.result.eliminated : -1;
    g.sailors.forEach(function (s) {
      var c = cardEls[s.id], el = c.el;
      var gone = !s.alive && s.id !== elim;
      el.classList.toggle('gone', gone);
      el.classList.toggle('sel', sel === s.id && live);
      el.classList.toggle('mark', g.mark === s.id && live && s.alive);
      if (gone) { c.face.textContent = '🌊'; c.mood.style.display = 'none'; c.vc.style.display = 'none'; c.tg.textContent = ''; c.pt.textContent = ''; return; }
      c.face.textContent = s.id === elim ? '🐟' : s.emoji;
      c.mood.style.display = c.vc.style.display = '';
      c.mood.textContent = s.id === elim ? '💀' : g.moodOf(s);
      var v = counts[s.id] || 0; c.vc.textContent = v; c.vc.className = 'vc' + (v === 0 ? ' zero' : (v >= 3 || (s.id === 0 && v >= 2) ? ' hot' : ''));
      c.tg.textContent = (g.mark === s.id && live) ? '🎯' : '';
      // pointing finger toward who this sailor votes for
      var tv = s.isPlayer ? null : votes[s.id];
      if (tv != null && s.alive && (live || rv)) {
        var a = slotCenter(c.slot), b = slotCenter(cardEls[tv].slot);
        var ang = Math.atan2(b.y - a.y, b.x - a.x), R = c.el.offsetWidth * 0.6;
        c.pt.textContent = '👉'; c.pt.className = 'pt' + (tv === 0 ? ' mad' : '');
        c.pt.style.transform = 'translate(-50%,-50%) rotate(' + ang + 'rad) translateX(' + R + 'px)';
      } else { c.pt.textContent = ''; }
    });

    // hint + buttons
    if (performance.now() > (uiKey.hintLock || 0)) {
      var h = $('hint'); h.classList.remove('warn');
      if (!live) setTxt('hint', h, ' ');
      else if (sel == null) setTxt('hint', h, g.mutiny ? '🚨 flip their votes! tap a sailor' : '👆 tap a sailor, then a move');
      else setTxt('hint', h, g.sailors[sel].emoji + ' ' + g.sailors[sel].name + ' → pick a move');
    }
    document.querySelectorAll('#moves button').forEach(function (b) {
      var m = b.getAttribute('data-move'), dis;
      if (!live || g.taps <= 0) dis = true;
      else if (sel != null) dis = !!g.canAct(sel, m);
      else dis = (m === 'KICK' && g.mutiny) || (m === 'BRIBE' && g.coins < C.BRIBE_COST);
      b.disabled = dis;
    });
  }

  function loop(ts) {
    var dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (g && $('game').classList.contains('active')) {
      if (!document.hidden) g.update(dt);
      handleEvents(); render();
      nextFlash -= dt; if (nextFlash <= 0) { nextFlash = 5 + Math.random() * 5; var f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); setTimeout(SFX.thunder, 250); }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ---------- end of run ----------
  function finishRun() {
    if (runSaved) return; runSaved = true;
    var t = Date.now();
    lastRun = { name: g.playerName, score: g.score, title: g.title, story: g.story, win: g.win, mode: g.mode, day: g.dayKey, t: t, best: g.best };
    lbAdd({ name: g.playerName, score: g.score, icon: g.title.icon, mode: g.mode, day: g.dayKey, t: t });
    saveFeatured();
    setTimeout(function () {
      $('endTitle').textContent = g.title.icon + ' ' + g.title.name.toUpperCase();
      $('endScore').textContent = '⭐ ' + g.score + (g.win ? ' · land!' : ' · overboard');
      $('endStory').textContent = g.story;
      drawCard($('shareCv'), lastRun);
      $('featChk').checked = lsGet('storm.feature', '0') === '1';
      $('shBtn').style.display = navigator.share ? '' : 'none';
      renderLb($('endLb'), t);
      show('end'); if (g.win) SFX.win();
    }, g.win ? 400 : 200);
  }
  function saveFeatured() {
    if (lsGet('storm.feature', '0') === '1' && lastRun) lsSet('storm.featured', JSON.stringify({ name: lastRun.name, score: lastRun.score, title: lastRun.title.name, story: lastRun.story, best: lastRun.best, mode: lastRun.mode, day: lastRun.day, at: new Date().toISOString() }));
  }
  $('featChk').onchange = function () { lsSet('storm.feature', this.checked ? '1' : '0'); if (this.checked) saveFeatured(); else try { localStorage.removeItem('storm.featured'); } catch (e) {}; };

  // ---------- share card (canvas) ----------
  function drawCard(cv, run) {
    var W = 1080, H = 1920, x = cv.getContext('2d');
    var bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16213a'); bg.addColorStop(0.55, '#0e2a44'); bg.addColorStop(1, '#041220');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(170,210,255,.18)'; x.lineWidth = 3;
    for (var i = 0; i < 70; i++) { var rx = (i * 173) % W, ry = (i * 331) % H; x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 40, ry + 110); x.stroke(); }
    function wave(y, col, amp, ph) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); x.lineTo(0, y); for (var px = 0; px <= W; px += 20) x.lineTo(px, y + Math.sin(px / 90 + ph) * amp); x.lineTo(W, H); x.fill(); }
    wave(1450, '#174a6e', 40, 0); wave(1560, '#0c3556', 50, 2); wave(1700, '#082640', 40, 4);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff'; x.font = '900 120px system-ui,sans-serif'; x.fillText('⛈️ STORM SHIP', W / 2, 190);
    x.font = '320px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; x.fillText(run.title.icon, W / 2, 620);
    x.fillStyle = '#ffd34d'; var fs = 150, tt = run.title.name.toUpperCase(); x.font = '900 ' + fs + 'px system-ui,sans-serif'; while (x.measureText(tt).width > 940 && fs > 60) { fs -= 6; x.font = '900 ' + fs + 'px system-ui,sans-serif'; } x.fillText(tt, W / 2, 820);
    x.fillStyle = '#fff'; x.font = '800 100px system-ui,sans-serif'; x.fillText(run.name, W / 2, 960);
    x.font = '900 230px system-ui,sans-serif'; x.fillStyle = '#ffd34d'; x.fillText(String(run.score), W / 2, 1180);
    x.font = '700 56px system-ui,sans-serif'; x.fillStyle = '#9fc7ef'; x.fillText(run.win ? 'POINTS · REACHED LAND 🏝️' : 'POINTS · THROWN OVERBOARD 🐟', W / 2, 1255);
    x.fillStyle = '#fff'; x.font = '700 58px system-ui,sans-serif';
    wrap(x, '“' + run.story + '”', W / 2, 1360, 880, 72);
    x.fillStyle = 'rgba(0,0,0,.45)'; rr(x, 90, 1640, 900, 150, 40); x.fill();
    x.fillStyle = '#fff'; x.font = '800 54px system-ui,sans-serif';
    wrap(x, "Send this to the friend who'd betray you.", W / 2, 1705, 840, 66);
    x.font = '600 36px system-ui,sans-serif'; x.fillStyle = '#9fc7ef'; x.fillText(run.mode === 'daily' ? '📅 Daily Storm ' + run.day : '🎲 Random Storm', W / 2, 1865);
  }
  function wrap(x, text, cx, y, maxW, lh) {
    var words = text.split(' '), line = '', lines = [];
    words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    lines.push(line); lines.forEach(function (l, i) { x.fillText(l, cx, y + i * lh); });
  }
  function rr(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
  function cardBlob(cb) { $('shareCv').toBlob(cb, 'image/png'); }
  $('dlBtn').onclick = function () {
    cardBlob(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'storm-ship-card.png';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
  };
  $('shBtn').onclick = function () {
    cardBlob(function (blob) {
      var file = new File([blob], 'storm-ship-card.png', { type: 'image/png' });
      var data = { title: 'Storm Ship', text: "Send this to the friend who'd betray you." };
      if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
      navigator.share(data).catch(function () {});
    });
  };
})();
