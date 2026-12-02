/* Storm Ship v2 - game state module. Pure logic: no DOM, no networking.
   Friend rooms / global scoreboards can later drive this same state machine. */
(function (root) {
  'use strict';

  var ROUND_TIME = 20, MUTINY_TIME = 7, TAPS = 3;
  var PCTS = [15, 25, 40], MAX_OWED = 80, BONUS_PCT = 3, BREAK_MULT = 1.5;
  var STORMS = [
    { name: 'Rough Sea', emoji: '🌧️', rounds: 3, pot: 900 },
    { name: 'Gale',      emoji: '⛈️', rounds: 2, pot: 1200 },
    { name: 'Hurricane', emoji: '🌀', rounds: 1, pot: 1500 }
  ];
  var MOVES = ['PROMISE', 'BRIBE', 'SECRET', 'ACCUSE', 'KICK'];

  // hidden personality odds. accuse/kick = sway chance, bribe/promise = accept chance, recip = promises back,
  // defect = breaks a vote deal at the final vote, breakp = breaks a debt at the split, truth = tells real secrets
  var PERS = {
    liar:    { accuse: 0.45, kick: 0.20, bribe: 0.90, promise: 0.60, recip: 0.50, defect: 0.40, breakp: 0.40, truth: 0.45 },
    snitch:  { accuse: 0.75, kick: 0.20, bribe: 0.80, promise: 0.45, recip: 0.40, defect: 0.25, breakp: 0.22, truth: 0.90 },
    saint:   { accuse: 0.30, kick: 0.10, bribe: 0.25, promise: 0.80, recip: 0.85, defect: 0.04, breakp: 0.02, truth: 1.00 },
    greedy:  { accuse: 0.50, kick: 0.20, bribe: 0.98, promise: 0.30, recip: 0.20, defect: 0.35, breakp: 0.35, truth: 0.75 },
    loyal:   { accuse: 0.40, kick: 0.30, bribe: 0.50, promise: 0.85, recip: 0.85, defect: 0.06, breakp: 0.04, truth: 0.90 },
    coward:  { accuse: 0.65, kick: 0.50, bribe: 0.80, promise: 0.55, recip: 0.50, defect: 0.22, breakp: 0.15, truth: 0.85 },
    schemer: { accuse: 0.50, kick: 0.30, bribe: 0.85, promise: 0.55, recip: 0.50, defect: 0.35, breakp: 0.35, truth: 0.60 }
  };
  var CAST = ['Salty', 'Pip', 'Maggie', 'Old Mac', 'Remy', 'Bess', 'Stubb'];
  var PERS_KEYS = ['liar', 'snitch', 'saint', 'greedy', 'loyal', 'coward', 'schemer'];
  var PCT_FACTOR = { 15: 0.75, 25: 1.0, 40: 1.2 };

  var ROAST = {
    generic: ['{n} was too heavy. {n} is now a fish.', '{n} lost the vote and the boots.', '{n} went overboard. The sea says thanks.', 'Goodbye {n}. The ship feels lighter.', '{n} has left the chat. And the boat.', 'Splash! {n} joins the fish union.'],
    accused: ['{n} talked too much. The sea listens now.', 'Everybody pointed at {n}. {n} pointed at the water.', '{n} said "it wasn\'t me". It was.'],
    self: ['You trusted the wrong sailor. You are now a fish. 🐟', 'Plot twist: YOU were the weight. 🐟', 'Splash! Your last words: "wait, wait, wait". 🐟']
  };
  var GOAL_TEXT = { BREAKER: 'Break every promise', HUNTER: 'Sink {t}', GUARD: 'Protect {t}' };

  function hashStr(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function dateKey(d) { d = d || new Date(); var m = d.getMonth() + 1, day = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day; }
  function dailySeed(d) { var k = dateKey(d); return { key: k, seed: hashStr('storm-ship-v2-' + k) }; }

  function createGame(opts) {
    opts = opts || {};
    var seed = (opts.seed == null ? Math.floor(Math.random() * 4294967295) : opts.seed) >>> 0;
    var rng = mulberry32(seed);
    var g = {
      mode: opts.mode || 'random', seed: seed, dayKey: opts.dayKey || null, playerName: (opts.name || 'Sailor').slice(0, 12),
      sailors: [], debts: [], feed: [], intel: [], phase: 'intro', storm: 0, round: 0, roundGlobal: 0,
      pot: 0, injected: 0, t: 0, limit: ROUND_TIME, taps: TAPS, mark: null, mutiny: false, events: [], result: null,
      settlement: null, reveal: null, pending: [], decisions: {}, nextAmbient: 3, win: false, rc: null, debtSeq: 0, feedSeq: 0,
      stats: { promises: 0, bribes: 0, secrets: 0, kept: 0, broken: 0, brokenToMe: 0, defectedOnMe: 0, talkedOff: 0, flips: 0, mutinyFlips: 0, bonus: 0, died: -1 }
    };

    // ---- cast: player + 7 bots (personalities shuffled by seed) ----
    var pk = PERS_KEYS.slice();
    for (var i = pk.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var tmp = pk[i]; pk[i] = pk[j]; pk[j] = tmp; }
    function mk(id, name, pers, isP) { return { id: id, name: name, pers: pers, isPlayer: isP, alive: true, vote: null, follow: null, betrays: false, defectVote: null, wronged: false, goal: null, rep: 0, bank: 0, grudge: {} }; }
    g.sailors.push(mk(0, g.playerName, 'player', true));
    CAST.forEach(function (n, k) { g.sailors.push(mk(k + 1, n, pk[k], false)); });
    g.player = g.sailors[0];

    function alive() { return g.sailors.filter(function (s) { return s.alive; }); }
    function aliveBots() { return g.sailors.filter(function (s) { return s.alive && !s.isPlayer; }); }
    function P(b) { return PERS[b.pers]; }
    function pick(a) { return a[Math.floor(rng() * a.length)]; }
    function emit(e) { g.events.push(e); }
    function nm(id) { return id === 0 ? 'You' : g.sailors[id].name; }
    function say(kind, from, to, text, extra) {
      var f = { id: ++g.feedSeq, kind: kind, from: from, to: to, text: text, round: g.roundGlobal, storm: g.storm };
      if (extra) for (var k in extra) f[k] = extra[k];
      g.feed.push(f); if (g.feed.length > 60) g.feed.shift(); emit({ type: 'feed', feed: f }); return f;
    }
    function repF(s) { return Math.pow(0.65, s.rep); }

    // ---- money ----
    function totalBanks() { var s = 0; g.sailors.forEach(function (x) { s += x.bank; }); return s; }
    g.audit = function () { var tot = g.pot + totalBanks(); return { total: tot, injected: g.injected, ok: tot === g.injected }; };

    // ---- debts ----
    function activeDebts() { return g.debts.filter(function (d) { return d.status === 'active'; }); }
    function findDebt(from, to) { for (var i = 0; i < g.debts.length; i++) { var d = g.debts[i]; if (d.status === 'active' && d.from === from && d.to === to) return d; } return null; }
    function owedPct(from) { var s = 0; activeDebts().forEach(function (d) { if (d.from === from) s += d.pct; }); return s; }
    function addDebt(from, to, pct, kind, mutual) {
      var d = { id: ++g.debtSeq, from: from, to: to, pct: pct, kind: kind, mutual: !!mutual, status: 'active', storm: g.storm, round: g.roundGlobal, reason: null };
      g.debts.push(d); return d;
    }
    function voidBetween(a, b, reason) {
      activeDebts().forEach(function (d) { if ((d.from === a && d.to === b) || (d.from === b && d.to === a)) { d.status = 'void'; d.reason = reason; } });
    }
    function voidAllOf(id, reason) {
      activeDebts().forEach(function (d) { if (d.from === id || d.to === id) { d.status = 'void'; d.reason = reason; } });
    }
    function allied(a, b) { return !!(findDebt(a, b) || findDebt(b, a)); }
    function canPromise(fromId, toId, pct) {
      if (findDebt(fromId, toId)) return false;
      return owedPct(fromId) + pct <= MAX_OWED;
    }

    // ---- votes ----
    function effVote(b) {
      if (b.betrays) return b.defectVote;
      if (b.follow != null) {
        var l = g.sailors[b.follow];
        var v = l.isPlayer ? g.mark : l.vote;
        if (v != null && v !== b.id && g.sailors[v] && g.sailors[v].alive) return v;
      }
      return b.vote;
    }
    function tally() {
      var c = {}; alive().forEach(function (s) { c[s.id] = 0; });
      aliveBots().forEach(function (b) { var v = effVote(b); if (v != null && c[v] != null) c[v]++; });
      if (g.player.alive && g.mark != null && c[g.mark] != null) c[g.mark]++;
      return c;
    }
    function botVotes() { var c = {}; aliveBots().forEach(function (b) { var v = effVote(b); if (v != null) c[v] = (c[v] || 0) + 1; }); return c; }
    function againstPlayer() { return aliveBots().filter(function (b) { return effVote(b) === 0; }).length; }
    function argmaxGrudge(b) { var best = null, bv = -1e9; alive().forEach(function (o) { if (o.id === b.id) return; var v = b.grudge[o.id] || 0; if (v > bv) { bv = v; best = o.id; } }); return best; }
    function scapegoat() {
      var c = botVotes(), best = [], bv = -1;
      aliveBots().forEach(function (b) { var v = c[b.id] || 0; if (v > bv) { bv = v; best = [b]; } else if (v === bv) best.push(b); });
      return best.length ? pick(best).id : null;
    }
    function scapegoatFromGrudge() {
      var best = null, bv = -1;
      aliveBots().forEach(function (o) { var s = 0; aliveBots().forEach(function (b) { if (b.id !== o.id) s += b.grudge[o.id] || 0; }); s += 0.5 * o.rep; if (s > bv) { bv = s; best = o.id; } });
      return best;
    }
    function moodOf(b) {
      if (b.isPlayer) return 'nervous';
      if (b.betrays) return 'angry';
      var d0 = findDebt(0, b.id), d1 = findDebt(b.id, 0);
      var v = effVote(b);
      if (v === 0) return 'angry';
      if (d0 && d0.kind === 'bribe') return 'money';
      if (d0 || d1) return 'deal';
      var c = tally();
      if (c[b.id] >= 3) return 'scared';
      if (v === g.mark) return 'happy';
      return 'neutral';
    }

    // ---- storm / goals ----
    function goalText(s) { if (!s.goal) return null; return GOAL_TEXT[s.goal.type].replace('{t}', s.goal.target != null ? nm(s.goal.target).replace('You', g.playerName) : ''); }
    function initStorm() {
      var st = STORMS[g.storm];
      g.pot = st.pot; g.injected += st.pot; g.round = 0;
      g.sailors.forEach(function (s) { s.goal = null; s.follow = null; s.betrays = false; });
      var bots = aliveBots(), n = Math.min(bots.length, 2 + (rng() < 0.5 ? 1 : 0)), pool = bots.slice();
      for (var i = 0; i < n; i++) {
        var b = pool.splice(Math.floor(rng() * pool.length), 1)[0];
        var type = pick(['BREAKER', 'HUNTER', 'GUARD']);
        var others = alive().filter(function (o) { return o.id !== b.id; });
        var tgt = null;
        if (type === 'HUNTER') tgt = pick(others).id;
        else if (type === 'GUARD') { var bo = others.filter(function (o) { return !o.isPlayer; }); tgt = pick(bo.length ? bo : others).id; }
        b.goal = { type: type, target: tgt };
      }
      g.intelThisStorm = []; g.stormBots = aliveBots().map(function (b) { return b.id; });
      emit({ type: 'storm', storm: g.storm });
    }
    initStorm();

    g.begin = function () { if (g.phase !== 'intro') return; g.round = 0; startRound(); };

    function startRound() {
      g.roundGlobal++;
      g.rc = { flips: 0, moves: 0, marked: false };
      g.taps = TAPS; g.t = 0; g.nextAmbient = 2.5 + rng();
      g.mutiny = (g.round === 0);
      g.limit = g.mutiny ? MUTINY_TIME : ROUND_TIME;
      g.phase = g.mutiny ? 'mutiny' : 'round';
      g.result = null;
      var al = alive();
      aliveBots().forEach(function (b) {
        b.follow = null; b.betrays = false; b.defectVote = null; b.wronged = false; b.grudge = {};
        al.forEach(function (o) {
          if (o.id === b.id) return;
          var v = rng() + 0.25 * o.rep;
          if (allied(b.id, o.id)) v -= 0.6;
          if (b.goal && b.goal.type === 'HUNTER' && b.goal.target === o.id) v += 2;
          if (b.goal && b.goal.type === 'GUARD' && b.goal.target === o.id) v -= 2;
          b.grudge[o.id] = v;
        });
      });
      aliveBots().forEach(function (b) { b.vote = g.mutiny ? 0 : argmaxGrudge(b); });
      g.mark = null;
      g.mark = g.mutiny ? scapegoatFromGrudge() : scapegoat();
      emit({ type: g.mutiny ? 'mutiny' : 'round' });
    }
    function endMutiny() {
      var n = 0;
      aliveBots().forEach(function (b) {
        if (b.follow == null && b.vote === 0 && rng() < 0.5) {
          var o = null, bv = -1e9;
          alive().forEach(function (x) { if (x.id !== b.id && x.id !== 0) { var v = b.grudge[x.id] || 0; if (v > bv) { bv = v; o = x.id; } } });
          if (o != null) { b.vote = o; n++; }
        }
      });
      g.mutiny = false; g.phase = 'round'; g.t = 0; g.limit = ROUND_TIME; g.taps = TAPS; g.nextAmbient = 2.5;
      emit({ type: 'mutinyEnd', cooled: n });
    }

    // ---- AI actions between sailors ----
    function accuseAction(a, x, source) {
      a.vote = x;
      aliveBots().forEach(function (b) {
        if (b.id === a.id || b.id === x || b.follow != null) return;
        if (rng() < 0.15 * P(b).accuse * 2 * (1 + 0.25 * g.sailors[x].rep)) b.vote = x;
      });
      say('ACCUSE', a.id, x, nm(a.id) + ' accused ' + nm(x));
    }
    function aiDeal(a, kind) {
      var cands = aliveBots().filter(function (b) { return b.id !== a.id && b.follow == null && !findDebt(a.id, b.id); });
      if (!cands.length) return false;
      var best = null, bv = 1e9;
      cands.forEach(function (b) { var v = (a.grudge[b.id] || 0) + rng() * 0.6; if (v < bv) { bv = v; best = b; } });
      var pct = a.pers === 'greedy' ? 15 : pick(PCTS);
      if (!canPromise(a.id, best.id, pct)) return false;
      var base = kind === 'promise' ? P(best).promise : P(best).bribe;
      if (rng() < base * PCT_FACTOR[pct] * repF(a)) {
        var d = addDebt(a.id, best.id, pct, kind, false); best.follow = a.id;
        var recip = false;
        if (kind === 'promise' && !findDebt(best.id, a.id) && canPromise(best.id, a.id, pct) && rng() < P(best).recip * repF(best)) {
          var d2 = addDebt(best.id, a.id, pct, 'promise', true); d.mutual = true; recip = true;
        }
        say(kind, a.id, best.id, nm(a.id) + (kind === 'promise' ? ' promised ' : ' bribed ') + nm(best.id) + ' ' + pct + '%' + (recip ? ' (both ways)' : ''), { pct: pct });
      } else say('REFUSE', best.id, a.id, nm(best.id) + ' refused ' + nm(a.id));
      return true;
    }
    function ambient() {
      var bs = aliveBots(); if (!bs.length) return;
      var a = pick(bs), r = rng();
      if (r < 0.5 || bs.length < 2) {
        var best = null, bv = -1e9;
        alive().forEach(function (o) { if (o.id !== a.id) { var v = (a.grudge[o.id] || 0) + rng() * 0.5; if (v > bv) { bv = v; best = o.id; } } });
        if (best != null) accuseAction(a, best);
      } else if (!aiDeal(a, r < 0.83 ? 'promise' : 'bribe')) {
        var b2 = null, bv2 = -1e9;
        alive().forEach(function (o) { if (o.id !== a.id) { var v = (a.grudge[o.id] || 0) + rng() * 0.5; if (v > bv2) { bv2 = v; b2 = o.id; } } });
        if (b2 != null) accuseAction(a, b2);
      }
    }

    g.update = function (dt) {
      if (g.phase !== 'round' && g.phase !== 'mutiny') return;
      g.t += dt;
      if (g.phase === 'round') while (g.t >= g.nextAmbient && g.t < g.limit) { g.nextAmbient += 2.2 + rng() * 2; ambient(); }
      if (g.t >= g.limit) { if (g.phase === 'mutiny') endMutiny(); else resolve(); }
    };
    g.timeLeft = function () { return Math.max(0, g.limit - g.t); };
    g.sinkPct = function () {
      var base = 32 + 7 * g.storm + (g.roundGlobal - 1) * 2;
      if (g.phase !== 'round' && g.phase !== 'mutiny') return Math.max(20, base - 8);
      var total = ROUND_TIME + (g.round === 0 ? MUTINY_TIME : 0);
      var el = (g.phase === 'mutiny' ? 0 : (g.round === 0 ? MUTINY_TIME : 0)) + g.t;
      return Math.min(99, Math.round(base + (100 - base) * 0.9 * Math.pow(Math.min(1, el / total), 1.3)));
    };

    // ---- the player's moves ----
    g.pctOptions = function (targetId) { return PCTS.filter(function (p) { return canPromise(0, targetId, p); }); };
    g.canAct = function (targetId, move, pct) {
      if (g.phase !== 'round' && g.phase !== 'mutiny') return 'phase';
      if (g.taps <= 0) return 'taps';
      var t = g.sailors[targetId];
      if (!t || !t.alive || t.isPlayer) return 'target';
      if (MOVES.indexOf(move) < 0) return 'move';
      if (g.mutiny && move === 'KICK') return 'mutiny';
      if (move === 'PROMISE' || move === 'BRIBE') {
        if (g.mark === t.id) return 'mark';
        if (findDebt(0, t.id)) return 'owed';
        if (pct != null) { if (PCTS.indexOf(pct) < 0 || !canPromise(0, t.id, pct)) return 'limit'; }
        else if (!g.pctOptions(t.id).length) return 'limit';
      }
      if (move === 'SECRET' && aliveBots().length < 2) return 'alone';
      return null;
    };
    function secretFor(T) {
      var others = aliveBots().filter(function (b) { return b.id !== T.id; });
      var withGoal = others.filter(function (b) { return b.goal; });
      var X = (withGoal.length && rng() < 0.65) ? pick(withGoal) : pick(others);
      var kind = (X.goal && rng() < 0.6) ? 'goal' : 'vote';
      var pTruth = P(T).truth;
      if (allied(T.id, X.id) || T.follow === X.id) pTruth *= 0.3;
      var truthful = rng() < pTruth, claim = {}, text;
      if (kind === 'goal') {
        var types = ['BREAKER', 'HUNTER', 'GUARD'];
        var tp = X.goal.type, tg = X.goal.target;
        if (!truthful) {
          tp = pick(types.filter(function (x) { return x !== X.goal.type; }));
          var oth = alive().filter(function (o) { return o.id !== X.id; });
          tg = tp === 'BREAKER' ? null : pick(oth).id;
        }
        claim = { goal: tp, target: tg };
        text = nm(X.id) + ': ' + (tp === 'BREAKER' ? 'will BREAK promises' : tp === 'HUNTER' ? 'wants ' + nm(tg).replace('You', 'YOU') + ' overboard' : 'protects ' + nm(tg).replace('You', 'YOU'));
      } else {
        var cur = effVote(X), cand = alive().filter(function (o) { return o.id !== X.id; });
        var vv = cur;
        if (!truthful) vv = pick(cand.filter(function (o) { return o.id !== cur; }).length ? cand.filter(function (o) { return o.id !== cur; }) : cand).id;
        claim = { vote: vv };
        text = nm(X.id) + ' votes ' + nm(vv).replace('You', 'YOU');
      }
      return { id: g.intel.length + 1, storm: g.storm, round: g.roundGlobal, from: T.id, about: X.id, kind: kind, claim: claim, text: text, truthful: truthful };
    }
    g.act = function (targetId, move, pct) {
      var why = g.canAct(targetId, move, pct);
      if (why) return { ok: false, reason: why };
      var t = g.sailors[targetId], p = P(t), res = { ok: true, move: move, target: targetId, pct: pct || null, refused: false, flips: [], intel: null, reciprocated: false };
      var before = {}; aliveBots().forEach(function (b) { before[b.id] = effVote(b); });
      g.taps--; g.rc.moves++;
      if (move === 'PROMISE' || move === 'BRIBE') {
        if (pct == null) pct = g.pctOptions(targetId)[0];
        res.pct = pct;
        var base = move === 'PROMISE' ? p.promise : p.bribe;
        var prob = Math.min(0.97, base * PCT_FACTOR[pct] * repF(g.player));
        if (t.goal && t.goal.type === 'HUNTER') prob = Math.min(0.97, prob + 0.15); // hunters love to take your deal
        if (rng() < prob) {
          addDebt(0, t.id, pct, move === 'PROMISE' ? 'promise' : 'bribe', false); t.follow = 0;
          if (move === 'PROMISE') g.stats.promises++; else g.stats.bribes++;
          var recip = false;
          if (move === 'PROMISE' && canPromise(t.id, 0, pct) && rng() < p.recip * repF(g.player)) {
            addDebt(t.id, 0, pct, 'promise', true); findDebt(0, t.id).mutual = true; recip = true;
          }
          res.reciprocated = recip;
          say(move, 0, t.id, 'You ' + (move === 'PROMISE' ? 'promised ' : 'bribed ') + t.name + ' ' + pct + '%' + (recip ? ' (both ways)' : ''), { pct: pct });
        } else { res.refused = true; say('REFUSE', t.id, 0, t.name + ' refused your ' + (move === 'PROMISE' ? 'promise' : 'bribe')); }
      } else if (move === 'SECRET') {
        var it = secretFor(t); g.intel.push(it); g.intelThisStorm.push(it); res.intel = it; g.stats.secrets++;
        if (!t.follow && g.mark != null && g.mark !== t.id && rng() < 0.35) t.vote = g.mark; // you leaked your target; they lean your way
        say('SECRET', t.id, 0, t.name + ' whispered: ' + it.text, { intel: it.id });
      } else { // ACCUSE / KICK
        if (t.follow === 0) { t.follow = null; t.wronged = true; if (rng() < 0.7) t.vote = 0; res.betrayal = true; }
        g.mark = t.id; g.rc.marked = true;
        var k = move === 'ACCUSE' ? 'accuse' : 'kick';
        aliveBots().forEach(function (b) {
          if (b.id === t.id || b.follow != null) return;
          if (rng() < PERS[b.pers][k] * (1 + 0.25 * t.rep)) b.vote = t.id;
        });
        if (move === 'ACCUSE' && !res.betrayal && rng() < (t.pers === 'saint' ? 0.2 : 0.5)) t.vote = 0;
        if (t.vote === t.id) t.vote = 0;
        say(move, 0, t.id, move === 'ACCUSE' ? 'You accused ' + t.name : 'You voted ' + t.name + ' out');
      }
      aliveBots().forEach(function (b) {
        var a = effVote(b);
        if (before[b.id] !== a) {
          res.flips.push({ id: b.id, from: before[b.id], to: a });
          if (before[b.id] === 0 && a !== 0) { g.rc.flips++; g.stats.flips++; if (g.mutiny) g.stats.mutinyFlips++; }
        }
      });
      res.against = againstPlayer();
      emit({ type: 'move', move: move, target: targetId, refused: res.refused, pct: res.pct });
      if (g.taps === 0) g.limit = Math.min(g.limit, g.t + (g.mutiny ? 1.8 : 2.5));
      return res;
    };

    // ---- the vote ----
    function defectP(b, o) {
      var p = P(b).defect;
      if (b.goal && b.goal.type === 'BREAKER') p += 0.2;
      if (b.goal && b.goal.type === 'HUNTER') { var tv = effVote(b); p = (tv === b.goal.target) ? 0.02 : 0.85; }
      if (b.goal && b.goal.type === 'GUARD' && effVote(b) === b.goal.target) p = 1;
      p += 0.08 * o.rep;
      if (!o.isPlayer) p *= 0.5;
      return Math.max(0.01, Math.min(0.95, p));
    }
    function resolve() {
      var defectors = [];
      aliveBots().forEach(function (b) {
        if (b.follow == null) return;
        var o = g.sailors[b.follow];
        if (!o.alive) return;
        if (rng() < defectP(b, o)) {
          b.betrays = true;
          b.defectVote = (b.goal && b.goal.type === 'HUNTER') ? b.goal.target : (o.isPlayer ? 0 : b.vote);
          if (b.defectVote === b.id || b.defectVote == null) b.defectVote = b.vote;
          if (b.goal && b.goal.type === 'GUARD') b.defectVote = b.vote;
          voidBetween(o.id, b.id, 'defect'); b.rep++; defectors.push(b.id);
          if (o.isPlayer) g.stats.defectedOnMe++;
          say('DEFECT', b.id, o.id, nm(b.id) + ' took the deal... and voted against ' + (o.isPlayer ? 'YOU' : nm(o.id)));
        }
      });
      var counts = tally(), ids = Object.keys(counts).map(Number), mx = -1, top = [];
      ids.forEach(function (id) { if (counts[id] > mx) { mx = counts[id]; top = [id]; } else if (counts[id] === mx) top.push(id); });
      var out = top[Math.floor(rng() * top.length)], e = g.sailors[out];
      var votes = {}; aliveBots().forEach(function (b) { votes[b.id] = effVote(b); }); votes[0] = g.mark;
      var died = e.isPlayer, potBefore = g.pot;
      e.alive = false; voidAllOf(out, 'overboard');
      g.sailors.forEach(function (s) { if (s.follow === out) s.follow = null; });
      var markHit = !died && g.mark === out && g.rc.marked; if (markHit) g.stats.talkedOff++;
      // alliance bonus: mutual, still-active promise pairs earn a share of the pot every round
      var bonuses = [], bonus = Math.round(BONUS_PCT / 100 * STORMS[g.storm].pot);
      if (!died) {
        var al = alive();
        for (var x = 0; x < al.length; x++) for (var y = x + 1; y < al.length; y++) {
          var d1 = findDebt(al[x].id, al[y].id), d2 = findDebt(al[y].id, al[x].id);
          if (d1 && d2 && g.pot >= 2 * bonus) {
            g.pot -= 2 * bonus; al[x].bank += bonus; al[y].bank += bonus;
            bonuses.push({ a: al[x].id, b: al[y].id, amt: bonus });
            if (al[x].isPlayer || al[y].isPlayer) g.stats.bonus += bonus;
            say('BONUS', al[x].id, al[y].id, nm(al[x].id) + ' & ' + nm(al[y].id) + ' trust bonus +' + bonus + ' each');
          }
        }
      }
      var roast = pick(died ? ROAST.self : (markHit ? ROAST.accused : ROAST.generic)).replace(/\{n\}/g, e.name);
      g.result = { eliminated: out, elimName: e.name, counts: counts, votes: votes, defectors: defectors, bonuses: bonuses, roast: roast, playerDied: died, markHit: markHit, potBefore: potBefore, potAfter: g.pot, voters: aliveBots().length + (died ? 0 : 1) + 1 };
      if (died) g.stats.died = g.storm + 1;
      g.phase = 'roundEnd';
      say('OUT', out, null, e.name + ' went overboard' + (counts[out] ? ' (' + counts[out] + ' votes)' : ''));
      emit({ type: 'resolve', out: out });
    }

    // ---- end of storm: the split ----
    function aiBreak(d) {
      var f = g.sailors[d.from], t = g.sailors[d.to];
      if (f.goal && f.goal.type === 'BREAKER') return true;
      if (f.goal && f.goal.type === 'GUARD' && f.goal.target === t.id) return false;
      var p = P(f).breakp + (d.pct === 40 ? 0.12 : d.pct === 15 ? -0.04 : 0) + 0.2 /* last round of the storm: peak temptation */ + 0.2 * t.rep - (d.mutual ? 0.2 : 0) + (d.kind === 'bribe' ? 0.08 : 0);
      p = Math.max(0.02, Math.min(0.92, p));
      return rng() < p;
    }
    function stormOver() {
      var live = alive(), ds = activeDebts().filter(function (d) { return g.sailors[d.from].alive && g.sailors[d.to].alive; });
      g.pending = ds.filter(function (d) { return d.from === 0; }).map(function (d) { return d.id; });
      g.decisions = {};
      if (g.pending.length) { g.phase = 'decide'; emit({ type: 'decide' }); } else doSettle();
    }
    g.decide = function (debtId, choice) {
      if (g.phase !== 'decide' || g.pending.indexOf(debtId) < 0) return false;
      g.decisions[debtId] = choice === 'break' ? 'break' : 'keep';
      if (g.pending.every(function (id) { return g.decisions[id]; })) doSettle();
      return true;
    };
    function doSettle() {
      var live = alive(), n = live.length, pot0 = g.pot, base = Math.floor(pot0 / n), rem = pot0 - base * n, payout = {}, baseShare = {};
      live.forEach(function (s, i) { baseShare[s.id] = payout[s.id] = base + (i < rem ? 1 : 0); });
      var steps = [], ds = activeDebts().filter(function (d) { return g.sailors[d.from].alive && g.sailors[d.to].alive; });
      ds.forEach(function (d) {
        var a = Math.round(d.pct / 100 * baseShare[d.from]), brk = d.from === 0 ? (g.decisions[d.id] === 'break') : aiBreak(d), f = g.sailors[d.from];
        if (!brk) {
          var amt = Math.min(a, payout[d.from]); payout[d.from] -= amt; payout[d.to] += amt; d.status = 'kept';
          if (d.from === 0) g.stats.kept++;
          steps.push({ type: 'keep', debt: d.id, from: d.from, to: d.to, pct: d.pct, amt: amt, after: copy(payout) });
        } else {
          var seize = Math.min(Math.round((BREAK_MULT - 1) * a), payout[d.to]); payout[d.from] += seize; payout[d.to] -= seize; d.status = 'broken'; f.rep++;
          if (d.from === 0) g.stats.broken++; if (d.to === 0) g.stats.brokenToMe++;
          steps.push({ type: 'break', debt: d.id, from: d.from, to: d.to, pct: d.pct, promised: a, gain: a + seize, seized: seize, after: copy(payout) });
        }
      });
      var sum = 0; for (var k in payout) sum += payout[k];
      live.forEach(function (s) { s.bank += payout[s.id]; });
      g.pot = 0;
      g.settlement = { pot0: pot0, n: n, base: baseShare, steps: steps, final: payout, sumOk: sum === pot0 };
      g.phase = 'settle'; emit({ type: 'settle' });
    }
    function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }

    // ---- THE REVEAL ----
    function startReveal() {
      var cards = g.sailors.filter(function (s) { return !s.isPlayer && g.stormBots.indexOf(s.id) >= 0; }).map(function (s) {
        return { id: s.id, name: s.name, alive: s.alive, goal: s.goal ? s.goal.type : null, text: goalText(s), target: s.goal ? s.goal.target : null,
          honored: !!(s.goal && g.debts.some(function (d) { return d.from === s.id && d.storm === g.storm && d.status === 'broken'; })) };
      });
      g.reveal = { storm: g.storm, cards: cards, intel: g.intelThisStorm.slice() };
      g.phase = 'goals'; emit({ type: 'goals' });
    }

    g.next = function () {
      if (g.phase === 'intro') return g.begin();
      if (g.phase === 'roundEnd') {
        if (g.result.playerDied) { startReveal(); return; }
        g.round++;
        if (g.round >= STORMS[g.storm].rounds) stormOver(); else startRound();
        return;
      }
      if (g.phase === 'settle') { startReveal(); return; }
      if (g.phase === 'goals') {
        if (!g.player.alive) { finish(false); return; }
        g.storm++;
        if (g.storm >= STORMS.length) { finish(true); return; }
        g.phase = 'intro'; initStorm();
      }
    };
    function finish(win) { g.win = win; g.phase = 'over'; g.score = g.player.bank; g.title = titleFor(g.stats, win); g.story = storyFor(g); emit({ type: 'over', win: win }); }

    // ---- helpers for UI ----
    g.cut = function () { // your projected cut of this storm's pot if every promise is kept
      var n = alive().length; if (!g.player.alive || !n) return 0;
      var base = g.pot / n, owe = 0, due = 0;
      activeDebts().forEach(function (d) { if (!g.sailors[d.from].alive || !g.sailors[d.to].alive) return; if (d.from === 0) owe += d.pct / 100 * base; if (d.to === 0) due += d.pct / 100 * base; });
      return Math.round(base - owe + due);
    };
    g.counts = tally; g.effVote = effVote; g.againstPlayer = againstPlayer; g.moodOf = moodOf; g.alive = alive; g.aliveBots = aliveBots;
    g.activeDebts = activeDebts; g.findDebt = findDebt; g.owedPct = owedPct; g.nm = nm; g.goalText = goalText;
    g.drain = function () { var e = g.events; g.events = []; return e; };
    g.stormInfo = function () { return STORMS[Math.min(g.storm, STORMS.length - 1)]; };
    g.bankOf = function (id) { return g.sailors[id].bank; };
    return g;
  }

  function titleFor(s, win) {
    if (s.broken >= 2) return { name: 'Snake', icon: '🐍' };
    if (s.broken === 1) return { name: 'Betrayer', icon: '🗡️' };
    if (s.kept >= 2) return { name: 'Saint', icon: '😇' };
    if (s.secrets >= 4) return { name: 'Spy', icon: '🕵️' };
    if (s.talkedOff >= 3) return { name: 'Silver Tongue', icon: '🗣️' };
    if (s.died === 1) return { name: 'Fish Food', icon: '🐟' };
    if (win) return { name: 'Sea Legend', icon: '🌊' };
    return { name: 'Survivor', icon: '⚓' };
  }
  function storyFor(g) {
    var s = g.stats, n = g.playerName;
    if (s.broken >= 1) return 'Sailor ' + n + ' broke ' + s.broken + ' promise' + (s.broken > 1 ? 's' : '') + ' and kept the gold';
    if (s.kept >= 2) return 'Sailor ' + n + ' kept every promise';
    if (s.talkedOff >= 2) return 'Sailor ' + n + ' talked ' + s.talkedOff + ' men off the boat';
    if (s.mutinyFlips >= 3) return 'Sailor ' + n + ' turned a mutiny around';
    if (s.secrets >= 1) return 'Sailor ' + n + ' traded ' + s.secrets + ' secret' + (s.secrets > 1 ? 's' : '') + ' at sea';
    if (g.win) return 'Sailor ' + n + ' survived all 3 storms';
    return 'Sailor ' + n + ' went down swinging';
  }

  var api = { createGame: createGame, dailySeed: dailySeed, dateKey: dateKey, mulberry32: mulberry32, hashStr: hashStr, STORMS: STORMS, MOVES: MOVES, PCTS: PCTS,
    PERS: PERS, CAST: CAST, ROUND_TIME: ROUND_TIME, MUTINY_TIME: MUTINY_TIME, TAPS: TAPS, MAX_OWED: MAX_OWED, BONUS_PCT: BONUS_PCT, BREAK_MULT: BREAK_MULT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StormCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
