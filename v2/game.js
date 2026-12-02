/* Storm Ship v2 - UI layer. All rules live in state.js (StormCore). */
(function () {
  'use strict';
  var C = window.StormCore, AV = window.Avatars;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');
  var ICON = { PROMISE: '🤝', BRIBE: '💰', SECRET: '🤫', ACCUSE: '👉', KICK: '🥾', DEFECT: '🗡️', REFUSE: '🙅', BONUS: '✨', OUT: '💦' };
  var COLOR = { PROMISE: '#5dff8f', BRIBE: '#ffd34d', SECRET: '#c79bff', ACCUSE: '#ff5d5d', KICK: '#ff9a5d', DEFECT: '#ff3b3b', REFUSE: '#aab7c8', BONUS: '#5dffe0' };
  var MARKER = { PROMISE: 'aGrn', BRIBE: 'aGld', SECRET: 'aPur', ACCUSE: 'aRed', KICK: 'aRed', DEFECT: 'aRed', REFUSE: 'aOrg', BONUS: 'aGrn' };
  var DEFAULT_NAMES = ['Ravi', 'Kai', 'Mira', 'Jax', 'Zed', 'Noor', 'Tara', 'Leo'];

  // ---------- storage ----------
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lbGet() { try { return JSON.parse(lsGet('storm2.lb', '[]')) || []; } catch (e) { return []; } }
  function lbAdd(entry) { var lb = lbGet(); lb.push(entry); lb.sort(function (a, b) { return b.score - a.score; }); lb = lb.slice(0, 10); lsSet('storm2.lb', JSON.stringify(lb)); return lb; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function renderLb(el, mine) {
    var lb = lbGet().slice(0, 5);
    el.innerHTML = lb.length ? lb.map(function (e) { return '<li class="' + (mine && e.t === mine ? 'me' : '') + '">' + esc(e.name) + ' — 💰' + e.score + ' ' + (e.icon || '') + ' <em>' + (e.mode === 'daily' ? '📅' + e.day : '🎲') + '</em></li>'; }).join('') : '<li><em>Nobody yet. Be the first fish.</em></li>';
  }

  // ---------- sound (WebAudio, generated) ----------
  var AC = null, muted = lsGet('storm2.mute', '0') === '1';
  function ac() { if (muted) return null; if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (AC.state === 'suspended') AC.resume(); return AC; }
  function tone(f, d, type, vol, slide, delay) {
    var a = ac(); if (!a) return; var t0 = a.currentTime + (delay || 0), o = a.createOscillator(), gn = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + d);
    gn.gain.setValueAtTime(vol || 0.15, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(gn); gn.connect(a.destination); o.start(t0); o.stop(t0 + d + 0.02);
  }
  function noise(d, vol, f0, f1, delay) {
    var a = ac(); if (!a) return; var t0 = a.currentTime + (delay || 0), n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource(); s.buffer = buf; var fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + d);
    var gn = a.createGain(); gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); s.connect(fl); fl.connect(gn); gn.connect(a.destination); s.start(t0);
  }
  var SFX = {
    tap: function () { tone(520, 0.07, 'triangle', 0.12); },
    coin: function () { tone(1318, 0.09, 'square', 0.07); tone(1760, 0.18, 'square', 0.07, 0, 0.08); },
    coins: function () { for (var i = 0; i < 5; i++) tone(1200 + Math.random() * 900, 0.08, 'square', 0.05, 0, i * 0.06); },
    point: function () { tone(300, 0.15, 'sawtooth', 0.09, 700); },
    deal: function () { tone(440, 0.12, 'triangle', 0.1); tone(660, 0.16, 'triangle', 0.1, 0, 0.1); tone(880, 0.2, 'triangle', 0.1, 0, 0.2); },
    whisper: function () { noise(0.5, 0.12, 3000, 800); },
    boot: function () { tone(120, 0.18, 'sine', 0.3, 40); noise(0.12, 0.2, 800, 200); },
    no: function () { tone(220, 0.2, 'sawtooth', 0.08, 120); },
    splash: function () { noise(0.8, 0.5, 5000, 200); tone(300, 0.4, 'sine', 0.12, 80); },
    thunder: function () { noise(1.6, 0.5, 700, 70); },
    alarm: function () { tone(660, 0.2, 'square', 0.06); tone(500, 0.2, 'square', 0.06, 0, 0.2); },
    tick: function () { tone(900, 0.05, 'square', 0.06); },
    stamp: function () { tone(90, 0.3, 'sine', 0.5, 35); noise(0.25, 0.4, 1500, 120); },
    flip: function () { noise(0.15, 0.15, 4000, 1200); tone(700, 0.1, 'triangle', 0.06, 1100); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.25, 'triangle', 0.14, 0, i * 0.12); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.09, 0, i * 0.16); }); }
  };

  // ---------- state ----------
  var g = null, sel = null, last = 0, cards = {}, nextFlash = 4, mode = 'random', lastRun = null, runSaved = false;
  var uiKey = {}, fbText = '', fbUntil = 0, roundMoves = [], layoutKey = '', geo = null, dispPot = 0, lastPot = 0, lastBank = 0, lastCut = null, lastTickSec = -1, lineSig = '', settleToken = 0, paused = false, pendingMove = null;

  function show(id) { ['menu', 'game', 'end'].forEach(function (s) { $(s).classList.toggle('active', s === id); }); }
  function face(id, kind, vb) { var s = g.sailors[id]; return AV.svg(s.isPlayer ? 'player' : s.name, kind || 'neutral', vb || 'head'); }
  function pname(id) { return id === 0 ? 'You' : g.sailors[id].name; }

  // ---------- menu ----------
  var nameIn = $('nameIn');
  nameIn.value = lsGet('storm2.name', DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)]);
  var daily = C.dailySeed(); $('dailyKey').textContent = daily.key + ' · same storm for everyone';
  renderLb($('menuLb')); $('muteBtn').textContent = muted ? '🔇' : '🔊';
  $('muteBtn').onclick = function () { muted = !muted; lsSet('storm2.mute', muted ? '1' : '0'); $('muteBtn').textContent = muted ? '🔇' : '🔊'; };
  $('dailyBtn').onclick = function () { startGame('daily'); };
  $('randomBtn').onclick = function () { startGame('random'); };
  $('againBtn').onclick = function () { startGame(mode); };
  $('menuBtn').onclick = function () { renderLb($('menuLb')); show('menu'); };

  function startGame(m) {
    mode = m; var name = (nameIn.value || '').trim() || DEFAULT_NAMES[0]; lsSet('storm2.name', name);
    var q = new URLSearchParams(location.search), o = { name: name, mode: m };
    if (m === 'daily') { var d = C.dailySeed(); o.seed = d.seed; o.dayKey = d.key; } else if (q.get('seed')) o.seed = parseInt(q.get('seed'), 10);
    g = C.createGame(o); window.__storm = g; sel = null; runSaved = false; uiKey = {}; lastTickSec = -1; roundMoves = []; settleToken++; paused = false; lineSig = ''; lastPot = g.pot; dispPot = g.pot; lastBank = 0; lastCut = null;
    ['introOv', 'roundOv', 'decideOv', 'settleOv', 'goalsOv', 'tutOv', 'pctOv'].forEach(function (i) { $(i).classList.add('hidden'); });
    show('game'); buildCards(); ac(); SFX.tap(); showIntro();
  }

  // ---------- ring of sailors ----------
  function buildCards() {
    var ring = $('ring'); ring.innerHTML = ''; cards = {}; layoutKey = '';
    g.sailors.forEach(function (s) {
      if (!s.isPlayer && g.stormBots.indexOf(s.id) < 0) return;
      var el = document.createElement('div'); el.className = 'card' + (s.isPlayer ? ' me' : '');
      el.innerHTML = '<div class="av"></div><div class="nm">' + esc(s.isPlayer ? s.name : s.name) + '</div><div class="vc">0</div><div class="rp" style="display:none"></div><div class="tagTop" style="display:none">🎯</div><div class="tagBot" style="display:none">☠ VOTED OUT?</div><div class="dc"></div><div class="intelc" style="display:none"></div>';
      el.onclick = function () { pickTarget(s.id); };
      ring.appendChild(el);
      cards[s.id] = { el: el, av: el.children[0], vc: el.children[2], rp: el.children[3], tt: el.children[4], tb: el.children[5], dc: el.children[6], ic: el.children[7], key: '', dcKey: '', icKey: '' };
    });
    layoutRing();
  }
  function layoutRing() {
    var ring = $('ring'), W = ring.clientWidth, H = ring.clientHeight; if (!W || !H) return;
    var key = W + 'x' + H + ':' + g.storm; if (key === layoutKey) return; layoutKey = key;
    var ids = g.stormBots.slice(), n = ids.length;
    var cw = Math.min(W * 0.25, H * 0.2), ch = cw * 1.3, pw = cw * 1.2, ph = ch * 1.2, pad = 7;
    var rx = (W - cw) / 2 - pad, ry = (H - ch) / 2 - pad, cx = W / 2, cy = H / 2 + H * 0.01;
    var angles = n === 7 ? ids.map(function (_, k) { return -90 + k * 360 / 7; }) : n === 4 ? [-135, -45, 135, 45] : n === 2 ? [-155, -25] : ids.map(function (_, k) { return -90 + k * 360 / n; });
    geo = {};
    ids.forEach(function (id, k) { var a = angles[k] * Math.PI / 180; geo[id] = { x: cx + rx * Math.cos(a) - cw / 2, y: cy + ry * Math.sin(a) - ch / 2, w: cw, h: ch }; });
    geo[0] = { x: cx - pw / 2, y: cy - ph / 2 + H * 0.02, w: pw, h: ph };
    Object.keys(cards).forEach(function (id) { var e = cards[id].el, p = geo[id]; if (!p) return; e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; e.style.width = p.w + 'px'; e.style.height = p.h + 'px'; });
    $('lines').setAttribute('viewBox', '0 0 ' + W + ' ' + H); lineSig = '';
  }
  window.addEventListener('resize', function () { layoutKey = ''; if (g) layoutRing(); });
  function ctr(id) { var p = geo && geo[id]; return p ? { x: p.x + p.w / 2, y: p.y + p.h / 2, rx: p.w * 0.46, ry: p.h * 0.46 } : { x: 0, y: 0, rx: 10, ry: 10 }; }
  function edge(c, dx, dy, extra) { var l = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / l, uy = dy / l; var r = 1 / Math.sqrt((ux / c.rx) * (ux / c.rx) + (uy / c.ry) * (uy / c.ry)); return { x: c.x + ux * (r + (extra || 0)), y: c.y + uy * (r + (extra || 0)) }; }
  function curve(a, b, bend) {
    var A = ctr(a), B = ctr(b), dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    var s = edge(A, dx, dy, 2), e = edge(B, -dx, -dy, 5), mx = (s.x + e.x) / 2 + (-dy / len) * len * bend, my = (s.y + e.y) / 2 + (dx / len) * len * bend;
    return { d: 'M' + s.x.toFixed(1) + ' ' + s.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + e.x.toFixed(1) + ' ' + e.y.toFixed(1), mx: (s.x + 2 * mx + e.x) / 4, my: (s.y + 2 * my + e.y) / 4 };
  }
  function pickTarget(id) {
    if (!g || (g.phase !== 'round' && g.phase !== 'mutiny')) return; var s = g.sailors[id];
    if (!s.alive || s.isPlayer || g.taps <= 0) return; sel = (sel === id) ? null : id; SFX.tap();
  }

  // ---------- moves ----------
  document.querySelectorAll('#moves button').forEach(function (b) {
    b.onclick = function () {
      if (!g) return; var move = b.getAttribute('data-move');
      if (sel == null) { say('Tap a sailor first!', true); $('deck').classList.remove('shake'); var sw = $('shipwrap'); sw.classList.remove('quake'); void sw.offsetWidth; sw.classList.add('quake'); SFX.no(); return; }
      if (move === 'PROMISE' || move === 'BRIBE') { openPct(move); return; }
      doMove(move, null);
    };
  });
  function doMove(move, pct) {
    var target = sel, res = g.act(target, move, pct); closePct();
    if (!res.ok) { SFX.no(); return; }
    sel = null; roundMoves.push({ move: move, name: g.sailors[target].name, pct: res.pct, refused: res.refused }); playMove(res);
  }
  function openPct(move) {
    var t = g.sailors[sel], ov = $('pctOv'), n = g.alive().length, base = g.pot / n, opts = g.pctOptions(sel);
    var isP = move === 'PROMISE';
    ov.innerHTML = '<h2>' + (isP ? '🤝 Team up with ' : '💰 Buy a vote from ') + esc(t.name) + '</h2><div class="sub" style="font-size:3.4cqw">Offer a cut of <b>YOUR</b> final share. Paid at storm end… or not.</div><div class="pctRow ' + (isP ? '' : 'bribe') + '">' +
      C.PCTS.map(function (p) { return '<button data-p="' + p + '"' + (opts.indexOf(p) < 0 ? ' disabled' : '') + '>' + p + '%<small>≈ ' + Math.round(p / 100 * base) + ' 💰</small></button>'; }).join('') + '</div><button class="cancel" id="pctCancel">✕ cancel</button>';
    ov.classList.remove('hidden'); pendingMove = move; SFX.tap();
    ov.querySelectorAll('.pctRow button').forEach(function (b) { b.onclick = function () { doMove(move, parseInt(b.getAttribute('data-p'), 10)); }; });
    $('pctCancel').onclick = closePct;
  }
  function closePct() { $('pctOv').classList.add('hidden'); pendingMove = null; }

  // ---------- fx helpers ----------
  function cardCenter(id) { var e = cards[id] && cards[id].el; if (!e) return { x: 0, y: 0 }; var a = app.getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2 }; }
  function fly(emoji, from, to, ms, o, done) {
    o = o || {}; var f = document.createElement('div'); f.className = 'fly'; f.textContent = emoji; $('fx').appendChild(f);
    var dx = to.x - from.x, dy = to.y - from.y; f.style.left = from.x + 'px'; f.style.top = from.y + 'px';
    var an = f.animate([{ transform: 'translate(-50%,-50%) scale(.5) rotate(0deg)' }, { transform: 'translate(calc(-50% + ' + dx / 2 + 'px),calc(-50% + ' + (dy / 2 - (o.arc || 0)) + 'px)) scale(1.5) rotate(' + (o.spin || 0) / 2 + 'deg)', offset: 0.55 }, { transform: 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px)) scale(1) rotate(' + (o.spin || 0) + 'deg)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    an.onfinish = function () { f.remove(); if (done) done(); };
  }
  function pop(text, pos, color) { var p = document.createElement('div'); p.className = 'pop'; p.textContent = text; if (color) p.style.color = color; p.style.left = pos.x + 'px'; p.style.top = pos.y + 'px'; $('fx').appendChild(p); setTimeout(function () { p.remove(); }, 1000); }
  function ring(pos, color) { var r = document.createElement('div'); r.className = 'ring'; r.style.setProperty('--rc', color || '#fff'); r.style.left = pos.x + 'px'; r.style.top = pos.y + 'px'; $('fx').appendChild(r); setTimeout(function () { r.remove(); }, 750); }
  function burst(pos, emojis, n, spread) {
    for (var i = 0; i < n; i++) {
      (function () {
        var p = document.createElement('div'); p.className = 'part'; p.textContent = emojis[i % emojis.length]; p.style.left = pos.x + 'px'; p.style.top = pos.y + 'px'; $('fx').appendChild(p);
        var a = Math.random() * Math.PI * 2, d = (spread || 90) * (0.5 + Math.random() * 0.7);
        var an = p.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + Math.cos(a) * d + 'px),calc(-50% + ' + (Math.sin(a) * d - 20) + 'px)) scale(1.1)', opacity: 1, offset: 0.6 }, { transform: 'translate(calc(-50% + ' + Math.cos(a) * d * 1.2 + 'px),calc(-50% + ' + (Math.sin(a) * d + 30) + 'px)) scale(.7)', opacity: 0 }], { duration: 800 + Math.random() * 300, easing: 'ease-out' });
        an.onfinish = function () { p.remove(); };
      })();
    }
  }
  function wob(el) { el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-9deg)' }, { transform: 'rotate(9deg)' }, { transform: 'rotate(0)' }], { duration: 300 }); }
  function bubble(id, text, dark, ms) { var c = cards[id]; if (!c) return; var b = document.createElement('div'); b.className = 'bub' + (dark ? ' dark' : ''); b.textContent = text; c.el.appendChild(b); setTimeout(function () { b.remove(); }, ms || 2400); }
  function banner(text, color) { var b = $('banner'); b.textContent = text; b.style.color = color || '#fff'; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  function say(text, warn) { fbText = text; fbUntil = performance.now() + (warn ? 1300 : 1800); uiKey.warn = !!warn; }
  function quake() { var sw = $('shipwrap'); sw.classList.remove('quake'); void sw.offsetWidth; sw.classList.add('quake'); }

  function playMove(res) {
    var from = cardCenter(0), to = cardCenter(res.target), m = res.move, tEl = cards[res.target].el, t = g.sailors[res.target];
    if (m === 'BRIBE') {
      SFX.coin(); fly('💰', from, to, 650, { arc: 90, spin: 540 }, function () { ring(to, '#ffd34d'); if (res.refused) { SFX.no(); pop('🙅 No!', to); } else { SFX.coins(); burst(to, ['🪙', '✨'], 8, 80); pop('🤑 ' + res.pct + '%', to, '#ffd34d'); } });
      say(res.refused ? t.name + ' said no' : t.name + ' took the bribe');
    } else if (m === 'PROMISE') {
      SFX.deal(); fly('🤝', from, to, 600, { arc: 60, spin: 20 }, function () { ring(to, '#5dff8f'); if (res.refused) { SFX.no(); pop('🙅 No!', to); } else { burst(to, ['✨', '💚'], 7, 70); pop('✅ ' + res.pct + '%', to, '#8dffaf'); if (res.reciprocated) setTimeout(function () { pop('↩️ both ways', to, '#7fffe6'); }, 400); } });
      say(res.refused ? t.name + ' said no' : (res.reciprocated ? t.name + ': deal, both ways!' : t.name + ' is in'));
    } else if (m === 'SECRET') {
      SFX.whisper(); fly('🤫', from, to, 520, { arc: 40 }, function () { ring(to, '#c79bff'); bubble(res.target, '🤫 ' + res.intel.text, true, 4200); });
      say(t.name + ' whispers…');
    } else if (m === 'ACCUSE') {
      SFX.point(); fly('👉', from, to, 420, { arc: 20 }, function () { pop(res.betrayal ? '💢' : '❗', to); wob(tEl); tEl.classList.remove('hit'); void tEl.offsetWidth; tEl.classList.add('hit'); });
      say('Crowd turns on ' + t.name);
    } else {
      SFX.boot(); fly('🥾', from, to, 330, { arc: 30, spin: -50 }, function () { pop('💥', to); var dx = to.x - from.x, dy = to.y - from.y; tEl.style.setProperty('--kx', dx * 0.12 + 'px'); tEl.style.setProperty('--ky', dy * 0.12 + 'px'); tEl.classList.remove('knock'); void tEl.offsetWidth; tEl.classList.add('knock'); quake(); });
      say('You voted ' + t.name + ' out');
    }
    res.flips.forEach(function (f) { setTimeout(function () { bubble(f.id, f.from === 0 ? '🙂' : '😮', false, 1500); }, 550); });
    if (res.betrayal) banner('YOU BETRAYED!', '#ff6b6b');
  }

  // ---------- feed / events ----------
  function actArrow(f) {
    if (f.to == null || f.from == null || !geo || !geo[f.from] || !geo[f.to]) return;
    var k = f.kind, col = COLOR[k]; if (!col) return;
    var c = curve(f.from, f.to, 0.22), g2 = $('lineActs');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', c.d); p.setAttribute('class', 'act'); p.setAttribute('stroke', col); p.setAttribute('marker-end', 'url(#' + MARKER[k] + ')'); p.style.color = col; p.setAttribute('pathLength', '100'); g2.appendChild(p);
    var t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('x', c.mx); t.setAttribute('y', c.my); t.setAttribute('class', 'actIc'); t.textContent = ICON[k] || ''; g2.appendChild(t);
    setTimeout(function () { p.remove(); t.remove(); }, 2000);
  }
  function renderFeed() {
    var box = $('feed'), items = g.feed.slice(-3), key = items.map(function (x) { return x.id; }).join();
    if (uiKey.feed === key) return; uiKey.feed = key;
    box.innerHTML = items.map(function (f, i) {
      var heads = (f.from != null && f.kind !== 'OUT' ? '<span class="hd">' + face(f.from, f.kind === 'DEFECT' || f.kind === 'ACCUSE' ? 'angry' : 'neutral') + (f.to != null ? '<i>▶</i>' + face(f.to, 'neutral') : '') + '</span>' : (f.from != null ? '<span class="hd">' + face(f.from, 'scared') + '</span>' : ''));
      return '<div class="fl ' + f.kind + (i === items.length - 1 ? ' new' : '') + '">' + heads + '<span class="tx">' + ICON[f.kind] + ' ' + esc(f.text) + '</span></div>';
    }).join('') || '<div class="fl"><span class="tx" style="opacity:.6">Crew feed: who does what shows up here</span></div>';
  }
  function handleEvents() {
    g.drain().forEach(function (e) {
      if (e.type === 'feed') {
        var f = e.feed; actArrow(f);
        if (f.from !== 0 && cards[f.from] && f.kind !== 'OUT') { var txt = f.kind === 'PROMISE' ? '🤝 ' + (f.pct || '') + '%' : f.kind === 'BRIBE' ? '💰 ' + (f.pct || '') + '%' : f.kind === 'ACCUSE' ? '👉 ' + (f.to != null ? pname(f.to) : '') : f.kind === 'DEFECT' ? '🗡️ Liar!' : f.kind === 'REFUSE' ? '🙅 No' : f.kind === 'BONUS' ? '✨ trust' : ''; if (txt) bubble(f.from, txt, false, 1600); }
        if (f.kind === 'BONUS') { SFX.coins(); }
        if (f.kind === 'DEFECT') { SFX.stamp(); quake(); if (f.to === 0) banner('BETRAYED!', '#ff6b6b'); }
      } else if (e.type === 'mutiny') {
        roundMoves = []; banner('🚨 MUTINY! 🚨', '#ff4040'); SFX.alarm(); g.aliveBots().forEach(function (b, i) { setTimeout(function () { bubble(b.id, '😠 YOU!', false, 1500); }, 100 * i); });
        if (lsGet('storm2.tut', '0') !== '1') showTutorial();
      } else if (e.type === 'round') { roundMoves = []; sel = null; }
      else if (e.type === 'mutinyEnd') { var n = g.againstPlayer(); banner(n === 0 ? 'MUTINY STOPPED!' : n + ' STILL VS YOU', n === 0 ? '#6dff8f' : '#ffb347'); }
      else if (e.type === 'resolve') { sel = null; closePct(); doResolve(); }
      else if (e.type === 'decide') showDecide();
      else if (e.type === 'settle') showSettle();
      else if (e.type === 'goals') showGoals();
      else if (e.type === 'storm' && g.storm > 0) { buildCards(); showIntro(); }
      else if (e.type === 'over') finishRun();
    });
  }

  // ---------- overlays ----------
  function showIntro() {
    var st = g.stormInfo(), ov = $('introOv');
    ov.innerHTML = '<h2>STORM ' + (g.storm + 1) + ' / 3</h2><h1>' + st.emoji + '<br>' + st.name.toUpperCase() + '</h1>' +
      '<div class="sub">⛵ ' + g.alive().length + ' sailors · 💰 Pot ' + st.pot + '</div>' +
      '<div class="intro3">🚨 Round 1: they ALL vote YOU out.<br>🤝 Promise a cut of the pot to win votes.</div><button class="big gold" id="goBtn">⚓ GO</button>';
    ov.classList.remove('hidden'); $('goBtn').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }
  function showTutorial() {
    var steps = [
      { ic: '⏱️', t: '7 seconds!', s: 'All 7 sailors vote YOU overboard. Flip their votes before the red timer ends.' },
      { ic: '👆', t: 'Tap a sailor, then a move', s: '🤝 Promise or 💰 Bribe = a cut of the pot for their vote. 🤫 Secret = learn something (may be a lie!).' },
      { ic: '💰', t: 'Promises are debts', s: 'At storm end the pot is split. Then you KEEP or BREAK each promise. Breaking pays more… but you get a 🐍.' }
    ], i = 0, ov = $('tutOv'); paused = true;
    function draw() {
      var s = steps[i]; ov.innerHTML = '<div class="tutCard"><div class="big6">' + s.ic + '</div><div class="t">' + s.t + '</div><div class="s">' + s.s + '</div><div class="dots">' + steps.map(function (_, k) { return '<i class="' + (k === i ? 'on' : '') + '"></i>'; }).join('') + '</div><div class="row"><button class="mid gold" id="tutNext">' + (i < 2 ? 'Next ▶' : "Let's go!") + '</button><button class="mid skip" id="tutSkip">Skip</button></div></div>';
      $('tutNext').onclick = function () { SFX.tap(); if (i < 2) { i++; draw(); } else end(); }; $('tutSkip').onclick = end;
    }
    function end() { lsSet('storm2.tut', '1'); ov.classList.add('hidden'); paused = false; }
    ov.classList.remove('hidden'); draw();
  }
  function doResolve() {
    var r = g.result, c = cards[r.eliminated];
    SFX.splash(); if (r.playerDied) setTimeout(SFX.lose, 500);
    if (c) { c.el.classList.add('fling'); var pos = cardCenter(r.eliminated); burst(pos, ['💦', '🌊'], 12, 110); ring(pos, '#7fd4ff'); setTimeout(function () { ring(pos, '#cfe9ff'); }, 250); quake(); }
    setTimeout(showRound, 1150);
  }
  function showRound() {
    var r = g.result, ov = $('roundOv'), out = r.eliminated, mv = roundMoves.slice(0, 3).map(function (m) { return ICON[m.move] + m.name + (m.pct ? ' ' + m.pct + '%' : '') + (m.refused ? '✖' : ''); }).join('  ');
    var lines = '<div><span>💦</span>' + face(out, 'scared') + '<span>' + (r.playerDied ? 'YOU went overboard!' : esc(r.elimName) + ' went overboard') + '</span></div>' +
      '<div><span>🗳️</span><span>' + r.counts[out] + ' of ' + r.voters + ' votes' + (r.markHit ? ' · your pick!' : '') + '</span></div>' +
      '<div><span>🫵</span><span>' + (mv ? 'You: ' + esc(mv) : 'You made no moves') + '</span></div>';
    r.defectors.slice(0, 1).forEach(function (id) { lines += '<div class="bad"><span>🗡️</span>' + face(id, 'angry') + '<span>' + esc(pname(id)) + ' took the deal, then voted against</span></div>'; });
    r.bonuses.slice(0, 1).forEach(function (b) { lines += '<div class="good"><span>✨</span><span>Trust bonus: ' + esc(pname(b.a)) + ' &amp; ' + esc(pname(b.b)) + ' +' + b.amt + ' each</span></div>'; });
    ov.innerHTML = '<div class="roast">' + esc(r.roast) + '</div><div class="recap">' + lines + '</div><button class="big ' + (r.playerDied ? '' : 'gold') + '" id="nextBtn">' + (r.playerDied ? 'THE REVEAL ▶' : 'NEXT ▶') + '</button>';
    ov.classList.remove('hidden'); $('nextBtn').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }

  // THE SPLIT: player chooses keep/break for own promises
  function showDecide() {
    var ov = $('decideOv'), n = g.alive().length, base = Math.floor(g.pot / n), html = '<h1 style="font-size:9cqw">THE SPLIT</h1><div class="sub">Keep or break your promises?</div>';
    g.pending.forEach(function (id) {
      var d = g.debts.filter(function (x) { return x.id === id; })[0], a = Math.round(d.pct / 100 * base), seize = Math.round(0.5 * a), t = g.sailors[d.to];
      html += '<div class="dRow" data-d="' + id + '"><div class="dHead">' + face(d.to, 'deal') + '<span>' + esc(t.name) + ' <em>' + d.pct + '%</em></span></div><div class="dBtns"><button class="k" data-c="keep">🤝 KEEP<small>pay ' + a + '</small></button><button class="b" data-c="break">🗡️ BREAK<small>+' + (a + seize) + ' you · 🐍</small></button></div></div>';
    });
    ov.innerHTML = html; ov.classList.remove('hidden');
    ov.querySelectorAll('.dRow').forEach(function (row) {
      var id = parseInt(row.getAttribute('data-d'), 10);
      row.querySelectorAll('button').forEach(function (b) { b.onclick = function () {
        var c = b.getAttribute('data-c'); row.querySelectorAll('button').forEach(function (x) { x.classList.toggle('chosen', x === b); x.classList.toggle('dim', x !== b); }); SFX.tap();
        setTimeout(function () { g.decide(id, c); if (g.phase !== 'decide') ov.classList.add('hidden'); }, 450);
      }; });
    });
  }

  // THE SPLIT: animated settlement
  function showSettle() {
    var ov = $('settleOv'), S = g.settlement, tok = ++settleToken, amts = {}, cardEl = {}, potNow = S.pot0;
    var ids = Object.keys(S.base).map(Number);
    ids.forEach(function (id) { amts[id] = 0; });
    ov.innerHTML = '<div class="sTitle">THE SPLIT</div><div class="sPot"><svg viewBox="0 0 100 84"><use href="#chest"/></svg><b id="sPotNum">' + S.pot0 + '</b></div><div class="sGrid" id="sGrid"></div><div class="sLog" id="sLog">Pot split ' + S.n + ' ways</div><div class="row"><button class="mid gold hidden" id="sNext">Continue ▶</button><button class="mid" id="sSkip">Skip ⏭</button></div>';
    ov.classList.remove('hidden');
    ids.forEach(function (id) {
      var d = document.createElement('div'); d.className = 'sCard'; d.innerHTML = face(id, id === 0 ? 'nervous' : 'neutral') + '<div class="n">' + esc(pname(id) === 'You' ? g.playerName : pname(id)) + '</div><div class="amt">0</div>'; $('sGrid').appendChild(d); cardEl[id] = d;
    });
    function setAmt(id, v) { amts[id] = v; cardEl[id].querySelector('.amt').textContent = v; }
    function tween(id, to, ms) { var from = amts[id], t0 = performance.now(); (function stepf(now) { if (tok !== settleToken) return; var k = Math.min(1, (now - t0) / ms); setAmt(id, Math.round(from + (to - from) * k)); if (k < 1) requestAnimationFrame(stepf); })(t0); }
    function tweenPot(to, ms) { var from = potNow, t0 = performance.now(); (function stepf(now) { if (tok !== settleToken) return; var k = Math.min(1, (now - t0) / ms); potNow = Math.round(from + (to - from) * k); $('sPotNum').textContent = potNow; if (k < 1) requestAnimationFrame(stepf); })(t0); }
    function mark(id, cls) { var e = cardEl[id]; e.classList.remove('up', 'down'); if (cls) e.classList.add(cls); }
    function delta(id, txt, cls) { var e = document.createElement('div'); e.className = 'dl ' + cls; e.textContent = txt; cardEl[id].appendChild(e); setTimeout(function () { e.remove(); }, 1700); }
    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function finish() {
      if (tok !== settleToken) return; ids.forEach(function (id) { setAmt(id, S.final[id]); mark(id, null); }); $('sPotNum').textContent = 0;
      $('sLog').textContent = 'Your cut: 💰 ' + S.final[0] + (S.final[0] === S.base[0] ? '' : (S.final[0] > S.base[0] ? '  (+' + (S.final[0] - S.base[0]) + ')' : '  (' + (S.final[0] - S.base[0]) + ')')); $('sNext').classList.remove('hidden'); $('sSkip').classList.add('hidden');
      var st = ov.querySelector('.stamp'); if (st) st.remove();
    }
    $('sSkip').onclick = function () { settleToken++; tok = settleToken; finish(); };
    $('sNext').onclick = function () { ov.classList.add('hidden'); settleToken++; SFX.tap(); g.next(); };
    (async function run() {
      await wait(500); if (tok !== settleToken) return; SFX.coins(); tweenPot(0, 900); ids.forEach(function (id) { tween(id, S.base[id], 900); }); await wait(1200);
      for (var i = 0; i < S.steps.length; i++) {
        if (tok !== settleToken) return; var st = S.steps[i], f = st.from, t = st.to, fn = pname(f) === 'You' ? 'You' : pname(f), tn = pname(t) === 'You' ? 'you' : pname(t);
        if (st.type === 'keep') {
          $('sLog').textContent = fn + ' kept the promise: pays ' + (t === 0 ? 'you' : tn) + ' ' + st.amt; SFX.coin(); mark(f, 'down'); mark(t, 'up'); delta(f, '-' + st.amt, 'm'); delta(t, '+' + st.amt, 'p');
          ids.forEach(function (id) { tween(id, st.after[id], 700); }); var kt = document.createElement('div'); kt.className = 'keptTag'; kt.textContent = 'KEPT ✓'; ov.appendChild(kt); setTimeout(function () { kt.remove(); }, 1500); await wait(1700);
        } else {
          $('sLog').textContent = fn + ' BROKE the promise to ' + tn + '!  ' + fn + ' +' + st.gain + ' / ' + tn + ' −' + st.gain; SFX.stamp(); mark(f, 'up'); mark(t, 'down'); delta(f, '+' + st.gain, 'p'); delta(t, '-' + st.gain, 'm');
          var sd = document.createElement('div'); sd.className = 'stamp'; sd.innerHTML = 'PROMISE<br>BROKEN<small>' + esc(fn) + ' ▶ ' + esc(tn) + '</small>'; ov.appendChild(sd); setTimeout(function () { sd.remove(); }, 2700); ov.classList.add('shake'); setTimeout(function () { ov.classList.remove('shake'); }, 500);
          ids.forEach(function (id) { tween(id, st.after[id], 700); }); await wait(2500);
        }
        mark(f, null); mark(t, null);
      }
      if (tok === settleToken) finish();
    })();
  }

  // THE REVEAL: secret goals
  function showGoals() {
    var ov = $('goalsOv'), R = g.reveal, GI = { BREAKER: '💔', HUNTER: '🎯', GUARD: '🛡️' };
    var html = '<div class="sTitle" style="font-size:8cqw">THE REVEAL</div><div class="sub" style="font-size:3.8cqw">Secret goals, flipped.</div><div class="rGrid" id="rGrid">';
    R.cards.forEach(function (c) {
      html += '<div class="fc ' + (c.goal ? 'goal' : 'none') + (c.alive ? '' : ' dead') + '" data-id="' + c.id + '"><div class="in"><div class="f">' + face(c.id, 'neutral') + '<div class="n">' + esc(c.name) + '</div><div class="q">?</div></div><div class="b"><div class="bn">' + esc(c.name) + (c.alive ? '' : ' 💀') + '</div><div class="gi">' + (c.goal ? GI[c.goal] : '⚓') + '</div><div class="gt">' + (c.goal ? esc(c.text) : 'No secret goal') + '</div></div></div></div>';
    });
    html += '</div><div class="rIntel" id="rIntel"></div><button class="big gold hidden" id="rNext">' + (g.player.alive ? (g.storm >= 2 ? '🏝️ FINISH' : 'NEXT STORM ▶') : 'FINISH ▶') + '</button>';
    ov.innerHTML = html; ov.classList.remove('hidden');
    var order = Array.prototype.slice.call(ov.querySelectorAll('.fc')).sort(function (a, b) { return (a.classList.contains('goal') ? 1 : 0) - (b.classList.contains('goal') ? 1 : 0); });
    order.forEach(function (el, i) { setTimeout(function () { if (!$('goalsOv').classList.contains('hidden')) { el.classList.add('flip'); SFX.flip(); } }, 500 + i * 380); });
    var total = 500 + order.length * 380;
    setTimeout(function () {
      var box = $('rIntel'); if (!box) return;
      box.innerHTML = R.intel.slice(-3).map(function (it) { return '<div>' + face(it.from, it.truthful ? 'neutral' : 'happy') + '<span>' + esc(pname(it.from)) + ': ' + esc(it.text) + '</span><b class="' + (it.truthful ? 't' : 'l') + '">' + (it.truthful ? 'TRUE ✔' : 'LIE ✖') + '</b></div>'; }).join('');
      if (R.intel.some(function (x) { return !x.truthful; })) SFX.stamp();
    }, total + 200);
    setTimeout(function () { var b = $('rNext'); if (b) b.classList.remove('hidden'); }, total + 500);
    $('rNext').onclick = function () { ov.classList.add('hidden'); SFX.tap(); g.next(); };
  }

  // ---------- per-frame render ----------
  function setTxt(key, el, v) { if (uiKey[key] !== v) { uiKey[key] = v; el.textContent = v; } }
  function setHtml(key, el, v) { if (uiKey[key] !== v) { uiKey[key] = v; el.innerHTML = v; } }
  function instrText(ph, live) {
    if (performance.now() < fbUntil && fbText) return fbText;
    if (live) { if (g.taps <= 0) return 'Wait for the vote…'; if (pendingMove) return 'Pick a cut'; if (sel == null) return g.mutiny ? 'Tap a sailor to flip' : 'Tap a sailor first'; if (sel === g.mark) return 'Your vote. Tap another'; return 'Now pick a move'; }
    if (ph === 'roundEnd') return g.result && g.result.playerDied ? 'You are overboard!' : 'The vote is in!';
    if (ph === 'decide') return 'Keep or break each?'; if (ph === 'settle') return 'Pot gets split…'; if (ph === 'goals') return 'Secrets revealed!'; if (ph === 'intro') return 'Next storm…';
    return ' ';
  }
  function render() {
    layoutRing();
    var ph = g.phase, st = g.stormInfo(), live = (ph === 'round' || ph === 'mutiny');
    setTxt('hs', $('hStorm'), st.emoji + ' ' + st.name + ' ' + (g.storm + 1) + '/3');
    setTxt('hr', $('hRound'), 'R' + Math.min(g.round + 1, st.rounds) + '/' + st.rounds + ' · ⛵ ' + g.alive().length);
    setTxt('hb', $('hBank'), '💰 You ' + g.player.bank);
    if (g.player.bank !== lastBank) { $('hBank').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 500 }); lastBank = g.player.bank; }
    // pot (always visible, animates on change)
    if (g.pot !== lastPot) {
      var dlt = g.pot - lastPot, box = $('potBox'), dEl = $('potDelta'); lastPot = g.pot;
      dEl.textContent = (dlt > 0 ? '+' : '') + dlt; dEl.style.color = dlt < 0 ? '#ff7a7a' : '#7dff9a'; dEl.classList.remove('show'); void dEl.offsetWidth; dEl.classList.add('show');
      box.classList.remove('down', 'up', 'bump'); void box.offsetWidth; box.classList.add(dlt < 0 ? 'down' : 'up', 'bump');
    }
    if (dispPot !== g.pot) { var step = Math.max(1, Math.abs(g.pot - dispPot) * 0.12); dispPot = Math.abs(g.pot - dispPot) <= step ? g.pot : dispPot + Math.sign(g.pot - dispPot) * step; }
    setTxt('pot', $('potNum'), String(Math.round(dispPot)));
    var cut = g.cut(); if (lastCut !== null && cut !== lastCut) { var em = $('cutTx'); em.animate([{ color: cut < lastCut ? '#ff6b6b' : '#6bff9a', transform: 'scale(1.3)' }, { color: '#bfe0ff', transform: 'scale(1)' }], { duration: 900 }); } lastCut = cut;
    setTxt('cut', $('cutTx'), g.player.alive ? 'your cut ≈ ' + cut : 'you sank 🐟');
    // timer + taps
    var left = Math.ceil(g.timeLeft()), tm = $('timer');
    var tmTxt = live ? String(left) : '—'; if (uiKey.tm !== tmTxt) { uiKey.tm = tmTxt; tm.setAttribute('data-t', tmTxt); }
    tm.style.setProperty('--p', live ? Math.max(0, g.timeLeft() / g.limit * 100).toFixed(1) : 0);
    tm.className = 'timer' + (ph === 'mutiny' ? ' mut' : (live && left <= 5 ? ' low' : ''));
    if (live && left !== lastTickSec) { lastTickSec = left; if (ph === 'mutiny') SFX.alarm(); else if (left <= 3 && left > 0) SFX.tick(); }
    var pips = ''; for (var i = 0; i < C.TAPS; i++) pips += '<i class="' + (i < g.taps ? '' : 'off') + '"></i>';
    setHtml('tp', $('taps'), live ? '<b>' + pips + '</b>moves' : '');
    var it = instrText(ph, live), iEl = $('instr'); setTxt('it', iEl, it);
    iEl.className = 'instr' + (live && g.taps > 0 && sel == null && performance.now() > fbUntil ? ' pulse' : '') + (performance.now() < fbUntil && uiKey.warn ? ' warn' : '');
    var sp = g.sinkPct(); $('water').style.height = Math.max(0, (sp - 34)) * 0.3 + '%'; $('deck').style.setProperty('--tilt', (1.2 + g.storm * 0.8 + sp * 0.02).toFixed(2));

    // votes
    var counts = g.counts(), votes = {}; g.aliveBots().forEach(function (b) { votes[b.id] = g.effVote(b); }); votes[0] = g.mark;
    var tops = []; if (live) { var mx = 0; Object.keys(counts).forEach(function (k) { if (counts[k] > mx) mx = counts[k]; }); if (mx >= 2) Object.keys(counts).forEach(function (k) { if (counts[k] === mx) tops.push(+k); }); }
    if (ph === 'mutiny') { var n = g.againstPlayer(); setHtml('vb', $('voteBar'), '<div class="against' + (n === 0 ? ' ok' : '') + '">' + n + ' against YOU</div>'); }
    else if (live) { var ids = Object.keys(counts).map(Number).filter(function (id) { return counts[id] > 0; }).sort(function (a, b) { return counts[b] - counts[a]; }); setHtml('vb', $('voteBar'), '<span class="lbl">VOTES</span>' + ids.map(function (id) { return '<span class="chip' + (id === 0 ? ' me' : '') + (tops.indexOf(id) >= 0 ? ' top' : '') + '">' + face(id, 'neutral') + counts[id] + '</span>'; }).join('')); }
    else setHtml('vb', $('voteBar'), '');

    // cards
    Object.keys(cards).forEach(function (k) {
      var id = +k, c = cards[id], s = g.sailors[id], el = c.el, gone = !s.alive && !(g.result && g.result.eliminated === id && ph === 'roundEnd');
      el.classList.toggle('gone', gone); el.classList.toggle('sel', sel === id && live); el.classList.toggle('top', live && tops.indexOf(id) >= 0 && s.alive);
      if (gone) { if (c.key !== 'gone') { c.key = 'gone'; c.av.innerHTML = '🌊'; c.vc.style.display = 'none'; c.tt.style.display = c.tb.style.display = c.rp.style.display = c.ic.style.display = 'none'; c.dc.innerHTML = ''; } return; }
      var mood = !s.alive ? 'scared' : g.moodOf(s), key = mood + (s.alive ? '' : 'x'); if (c.key !== key) { c.key = key; c.av.innerHTML = AV.svg(s.isPlayer ? 'player' : s.name, mood, 'full'); }
      c.vc.style.display = ''; var v = counts[id] || 0; c.vc.textContent = v; c.vc.className = 'vc' + (v === 0 ? ' zero' : (v >= 3 || (id === 0 && v >= 2) ? ' hot' : ''));
      c.tt.style.display = (g.mark === id && live && !s.isPlayer) ? '' : 'none'; c.tb.style.display = (live && tops.indexOf(id) >= 0 && s.alive) ? '' : 'none';
      if (s.rep > 0) { c.rp.style.display = ''; c.rp.textContent = '🐍×' + s.rep; } else c.rp.style.display = 'none';
      var dcs = '';
      g.activeDebts().forEach(function (d) { if (d.from !== 0 && d.to !== 0) return; var other = d.from === 0 ? d.to : d.from; if (other !== id) return; });
      var owe = g.findDebt(0, id), due = g.findDebt(id, 0);
      if (!s.isPlayer) { if (owe && due) dcs = '<span class="both">⇄ ' + owe.pct + '% both</span>'; else if (owe) dcs = '<span class="owe">you pay ' + owe.pct + '%</span>'; else if (due) dcs = '<span class="due">pays you ' + due.pct + '%</span>'; }
      if (c.dcKey !== dcs) { c.dcKey = dcs; c.dc.innerHTML = dcs; }
      var ik = ''; for (var q = g.intelThisStorm.length - 1; q >= 0; q--) { var itl = g.intelThisStorm[q]; if (itl.about === id) { ik = '🤫 ' + (itl.kind === 'goal' ? (itl.claim.goal === 'BREAKER' ? 'breaks deals?' : itl.claim.goal === 'HUNTER' ? 'hunts ' + pname(itl.claim.target).replace('You', 'YOU') + '?' : 'guards ' + pname(itl.claim.target).replace('You', 'YOU') + '?') : '→ ' + pname(itl.claim.vote).replace('You', 'YOU') + '?'); break; } }
      if (c.icKey !== ik) { c.icKey = ik; c.ic.textContent = ik; c.ic.style.display = ik ? '' : 'none'; }
    });
    drawLines(live, votes);
    renderFeed();
    // buttons
    var any = false;
    document.querySelectorAll('#moves button').forEach(function (b) {
      var m = b.getAttribute('data-move'), dis;
      if (!live || g.taps <= 0) dis = true; else if (sel != null) dis = !!g.canAct(sel, m); else dis = (m === 'KICK' && g.mutiny);
      b.disabled = dis; if (!dis) any = true;
    });
    $('moves').classList.toggle('ready', live && sel != null && any);
  }
  function drawLines(live, votes) {
    var debts = g.activeDebts().filter(function (d) { return g.sailors[d.from].alive && g.sailors[d.to].alive && cards[d.from] && cards[d.to]; });
    var sig = (live ? 'L' : 'N') + JSON.stringify(votes) + g.mark + '|' + debts.map(function (d) { return d.id; }).join() + '|' + layoutKey + '|' + (sel == null ? '' : sel);
    if (sig === lineSig) return; lineSig = sig;
    var vg = $('lineVotes'), dg = $('lineDeals'), vh = '', dh = '';
    if (live) {
      Object.keys(votes).forEach(function (k) {
        var a = +k, b = votes[k]; if (b == null || !cards[a] || !cards[b] || !g.sailors[a].alive || a === b) return;
        var isMe = a === 0, c = curve(a, b, a < b ? 0.12 : -0.12);
        if (isMe) vh += '<path class="vline blue" d="' + c.d + '" marker-end="url(#aBlue)"/>';
        else if (b === 0) vh += '<path class="vline red" d="' + c.d + '" marker-end="url(#aRed)"/>';
        else vh += '<path class="vline org" d="' + c.d + '" marker-end="url(#aOrg)"/>';
      });
    }
    debts.forEach(function (d) { var c = curve(d.from, d.to, d.from < d.to ? -0.3 : 0.3), mine = d.from === 0 || d.to === 0; dh += '<path class="dline' + (mine ? ' mine' : '') + (d.kind === 'bribe' ? ' bribe' : '') + '" d="' + c.d + '" marker-end="url(#' + (d.kind === 'bribe' ? 'aGld' : 'aGrn') + ')"/>' + (mine ? '<text class="dlab" x="' + c.mx + '" y="' + c.my + '" text-anchor="middle">' + d.pct + '%</text>' : ''); });
    vg.innerHTML = vh; dg.innerHTML = dh;
  }

  function loop(ts) {
    var dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (g && $('game').classList.contains('active')) {
      if (!document.hidden && !paused) g.update(dt);
      handleEvents(); render();
      nextFlash -= dt; if (nextFlash <= 0) { nextFlash = 5 + Math.random() * 5; var f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); var bo = $('bolt'); bo.style.left = 20 + Math.random() * 60 + '%'; bo.classList.remove('on'); void bo.offsetWidth; bo.classList.add('on'); setTimeout(SFX.thunder, 250); }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ---------- end of run ----------
  function finishRun() {
    if (runSaved) return; runSaved = true; var t = Date.now();
    lastRun = { name: g.playerName, score: g.score, title: g.title, story: g.story, win: g.win, mode: g.mode, day: g.dayKey, t: t };
    lbAdd({ name: g.playerName, score: g.score, icon: g.title.icon, mode: g.mode, day: g.dayKey, t: t });
    setTimeout(function () {
      $('endTitle').textContent = g.title.icon + ' ' + g.title.name.toUpperCase();
      $('endScore').textContent = '💰 ' + g.score + (g.win ? ' · land!' : ' · overboard');
      $('endStory').textContent = g.story; drawCard($('shareCv'), lastRun);
      $('shBtn').style.display = navigator.share ? '' : 'none'; renderLb($('endLb'), t); show('end'); if (g.win) SFX.win();
    }, 250);
  }
  function drawCard(cv, run) {
    var W = 1080, H = 1920, x = cv.getContext('2d');
    var bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16213a'); bg.addColorStop(0.55, '#0e2a44'); bg.addColorStop(1, '#041220'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(170,210,255,.18)'; x.lineWidth = 3; for (var i = 0; i < 70; i++) { var rx = (i * 173) % W, ry = (i * 331) % H; x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 40, ry + 110); x.stroke(); }
    function wave(y, col, amp, ph) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); x.lineTo(0, y); for (var px = 0; px <= W; px += 20) x.lineTo(px, y + Math.sin(px / 90 + ph) * amp); x.lineTo(W, H); x.fill(); }
    wave(1450, '#174a6e', 40, 0); wave(1560, '#0c3556', 50, 2); wave(1700, '#082640', 40, 4);
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '900 120px system-ui,sans-serif'; x.fillText('⛈️ STORM SHIP', W / 2, 190);
    x.font = '300px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; x.fillText(run.title.icon, W / 2, 590);
    x.fillStyle = '#ffd34d'; var fs = 150, tt = run.title.name.toUpperCase(); x.font = '900 ' + fs + 'px system-ui,sans-serif'; while (x.measureText(tt).width > 940 && fs > 60) { fs -= 6; x.font = '900 ' + fs + 'px system-ui,sans-serif'; } x.fillText(tt, W / 2, 790);
    x.fillStyle = '#fff'; x.font = '800 100px system-ui,sans-serif'; x.fillText(run.name, W / 2, 920);
    x.font = '200px "Noto Color Emoji","Apple Color Emoji",sans-serif'; x.fillText('💰', W / 2 - 360, 1175); x.font = '900 230px system-ui,sans-serif'; x.fillStyle = '#ffd34d'; x.fillText(String(run.score), W / 2 + 80, 1175);
    x.font = '700 50px system-ui,sans-serif'; x.fillStyle = '#9fc7ef'; x.fillText(run.win ? 'TREASURE · REACHED LAND 🏝️' : 'TREASURE · OVERBOARD 🐟', W / 2, 1290);
    x.fillStyle = '#fff'; x.font = '700 58px system-ui,sans-serif'; wrap(x, '“' + run.story + '”', W / 2, 1360, 880, 72);
    x.fillStyle = 'rgba(0,0,0,.45)'; rr(x, 90, 1640, 900, 150, 40); x.fill(); x.fillStyle = '#fff'; x.font = '800 54px system-ui,sans-serif'; wrap(x, "Send this to the friend who'd betray you.", W / 2, 1705, 840, 66);
    x.font = '600 36px system-ui,sans-serif'; x.fillStyle = '#9fc7ef'; x.fillText(run.mode === 'daily' ? '📅 Daily Storm ' + run.day : '🎲 Random Storm', W / 2, 1865);
  }
  function wrap(x, text, cx, y, maxW, lh) { var words = text.split(' '), line = '', lines = []; words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }); lines.push(line); lines.forEach(function (l, i) { x.fillText(l, cx, y + i * lh); }); }
  function rr(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
  function cardBlob(cb) { $('shareCv').toBlob(cb, 'image/png'); }
  $('dlBtn').onclick = function () { cardBlob(function (blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'storm-ship-card.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); }); };
  $('shBtn').onclick = function () { cardBlob(function (blob) { var file = new File([blob], 'storm-ship-card.png', { type: 'image/png' }), data = { title: 'Storm Ship', text: "Send this to the friend who'd betray you." }; if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file]; navigator.share(data).catch(function () {}); }); };
})();
