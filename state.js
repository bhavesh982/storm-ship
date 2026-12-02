/* Storm Ship - game state module (pure logic, no DOM, no networking).
   Kept separate so friend rooms can later drive the same state machine. */
(function (root) {
  'use strict';

  var ROUND_TIME = 20, MUTINY_TIME = 7, TAPS = 3, BRIBE_COST = 30, START_COINS = 100;
  var STORMS = [
    { name: 'Rough Sea', emoji: '🌧️', rounds: 3 },
    { name: 'Gale', emoji: '⛈️', rounds: 2 },
    { name: 'Hurricane', emoji: '🌀', rounds: 1 }
  ];
  var MOVES = ['BRIBE', 'ACCUSE', 'PROMISE', 'KICK'];

  // per-personality odds
  var PERS = {
    liar:    { accuse: 0.45, kick: 0.20, bribe: 0.90, promise: 0.60, betrayBribe: 0.50, betrayPromise: 0.35, icon: '🤥' },
    snitch:  { accuse: 0.75, kick: 0.20, bribe: 0.80, promise: 0.45, betrayBribe: 0.30, betrayPromise: 0.20, icon: '🐀' },
    saint:   { accuse: 0.30, kick: 0.10, bribe: 0.25, promise: 0.80, betrayBribe: 0.05, betrayPromise: 0.03, icon: '😇' },
    greedy:  { accuse: 0.50, kick: 0.20, bribe: 0.98, promise: 0.30, betrayBribe: 0.40, betrayPromise: 0.30, icon: '🤑' },
    loyal:   { accuse: 0.40, kick: 0.30, bribe: 0.50, promise: 0.85, betrayBribe: 0.10, betrayPromise: 0.05, icon: '🐶' },
    coward:  { accuse: 0.65, kick: 0.50, bribe: 0.80, promise: 0.55, betrayBribe: 0.30, betrayPromise: 0.20, icon: '😨' },
    schemer: { accuse: 0.50, kick: 0.30, bribe: 0.85, promise: 0.55, betrayBribe: 0.45, betrayPromise: 0.30, icon: '😏' }
  };
  var POOL = [
    { name: 'Salty',    emoji: '🧔', pers: 'liar' },
    { name: 'Maggie',   emoji: '👵', pers: 'saint' },
    { name: 'Pip',      emoji: '🧒', pers: 'loyal' },
    { name: 'Grimshaw', emoji: '😤', pers: 'greedy' },
    { name: 'Lizzy',    emoji: '🤨', pers: 'snitch' },
    { name: 'Ned',      emoji: '😰', pers: 'coward' },
    { name: 'Barnabas', emoji: '🥸', pers: 'schemer' },
    { name: 'Docks',    emoji: '🤠', pers: 'greedy' },
    { name: 'Rosa',     emoji: '🧑‍🍳', pers: 'saint' },
    { name: 'Moss',     emoji: '🧐', pers: 'snitch' },
    { name: 'Tilly',    emoji: '😎', pers: 'liar' },
    { name: 'Gus',      emoji: '🥶', pers: 'coward' }
  ];

  var ROAST = {
    generic: [
      '{n} was too heavy. {n} is now a fish.',
      '{n} lost the vote and the boots.',
      '{n} went overboard. The sea says thanks.',
      '{n} swims better than they argue.',
      'Goodbye {n}. The ship feels 80 kg lighter.',
      '{n} wanted a vacation. The ocean obliged.',
      '{n} has left the chat. And the boat.',
      'Splash! {n} is training for the fish olympics.'
    ],
    betrayed: [
      '{n} trusted a promise. {n} is now a fish.',
      '{n} shook hands with a snake. Splash.',
      '{n} believed you. Cute. Splash.',
      '{n} took the deal and the plunge.'
    ],
    accused: [
      '{n} talked too much. The sea listens now.',
      'Everybody pointed at {n}. {n} pointed at the water.',
      '{n} said "it wasn\'t me". It was.'
    ],
    self: [
      'You trusted the wrong sailor. You are now a fish. 🐟',
      'The crew voted. You voted too. You lost anyway. 🐟',
      'Plot twist: YOU were the weight. 🐟',
      'Splash! Your last words were "wait, wait, wait". 🐟'
    ],
    betray: [
      '{n} took your coins and voted for you anyway.',
      '{n} smiled, nodded, and sold you out.',
      '{n} shook your hand with the other hand behind their back.'
    ]
  };

  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dateKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function dailySeed(d) { var k = dateKey(d); return { key: k, seed: hashStr('storm-ship-' + k) }; }

  function createGame(opts) {
    opts = opts || {};
    var seed = (opts.seed == null ? Math.floor(Math.random() * 4294967295) : opts.seed) >>> 0;
    var rng = mulberry32(seed);
    var g = {
      mode: opts.mode || 'random', seed: seed, dayKey: opts.dayKey || null,
      playerName: (opts.name || 'Sailor').slice(0, 12),
      sailors: [], phase: 'intro', storm: 0, round: 0, roundGlobal: 0,
      score: 0, coins: START_COINS, win: false,
      t: 0, limit: ROUND_TIME, taps: TAPS, mark: null, mutiny: false,
      events: [], result: null, nextAmbient: 3, savedFrom: {}, rc: null,
      stats: { betrayals: 0, bribes: 0, promises: 0, saves: 0, talkedOff: 0, flips: 0, mutinyFlips: 0, coinsSpent: 0, died: -1 },
      best: { pts: 0, storm: 0, round: 0 }
    };

    // ---- setup sailors: player + 7 bots (seeded) ----
    var pool = POOL.slice();
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
    g.sailors.push({ id: 0, name: g.playerName, emoji: '🫵', pers: 'player', isPlayer: true, alive: true, vote: null, locked: null, betrays: false, wronged: false, grudge: {} });
    for (i = 0; i < 7; i++) {
      g.sailors.push({ id: i + 1, name: pool[i].name, emoji: pool[i].emoji, pers: pool[i].pers, isPlayer: false, alive: true, vote: null, locked: null, betrays: false, wronged: false, grudge: {} });
    }
    g.player = g.sailors[0];

    function alive() { return g.sailors.filter(function (s) { return s.alive; }); }
    function aliveBots() { return g.sailors.filter(function (s) { return s.alive && !s.isPlayer; }); }
    function P(b) { return PERS[b.pers]; }
    function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
    function emit(e) { g.events.push(e); }

    function effVote(b) {
      if (b.betrays) return 0;
      if (b.locked && g.mark !== null && g.mark !== b.id) return g.mark;
      return b.vote;
    }
    function tally() {
      var counts = {};
      alive().forEach(function (s) { counts[s.id] = 0; });
      aliveBots().forEach(function (b) { var v = effVote(b); if (v != null && counts[v] != null) counts[v]++; });
      if (g.mark != null && counts[g.mark] != null) counts[g.mark]++; // player's own vote
      return counts;
    }
    function againstPlayer() { return aliveBots().filter(function (b) { return effVote(b) === 0; }).length; }
    function botVotesOnly() {
      var c = {};
      aliveBots().forEach(function (b) { var v = effVote(b); if (v != null) c[v] = (c[v] || 0) + 1; });
      return c;
    }
    function argmaxGrudge(b) {
      var best = null, bv = -1;
      alive().forEach(function (o) {
        if (o.id === b.id) return;
        var v = b.grudge[o.id] || 0;
        if (v > bv) { bv = v; best = o.id; }
      });
      return best;
    }
    function scapegoat() {
      var c = botVotesOnly(), best = [], bv = -1;
      aliveBots().forEach(function (b) { var v = c[b.id] || 0; if (v > bv) { bv = v; best = [b]; } else if (v === bv) best.push(b); });
      return best.length ? pick(best).id : null;
    }
    function moodOf(b) {
      if (b.isPlayer) return '😬';
      if (b.locked === 'bribe') return '🤑';
      if (b.locked === 'promise') return '🤝';
      var v = effVote(b);
      if (v === 0) return '😠';
      var c = tally();
      if (c[b.id] >= 3) return '😱';
      if (v === g.mark) return '🙂';
      return '😐';
    }

    function snapshot() { var s = {}; aliveBots().forEach(function (b) { s[b.id] = effVote(b); }); return s; }
    function diffFlips(before) {
      var out = [];
      aliveBots().forEach(function (b) {
        var a = effVote(b);
        if (before[b.id] !== a) {
          out.push({ id: b.id, from: before[b.id], to: a });
          if (before[b.id] === 0 && a !== 0) { g.rc.flips++; g.stats.flips++; if (g.mutiny) g.stats.mutinyFlips++; }
          else if (before[b.id] != null && before[b.id] !== 0 && a !== before[b.id]) {
            g.rc.sways++; g.savedFrom[before[b.id]] = (g.savedFrom[before[b.id]] || 0) + 1;
          }
        }
      });
      return out;
    }

    // ---- flow ----
    g.begin = function () { // from intro
      if (g.phase !== 'intro') return;
      g.round = 0;
      startRound();
    };
    function startRound() {
      g.roundGlobal++;
      g.rc = { flips: 0, sways: 0, moves: 0, marked: false };
      g.savedFrom = {};
      g.taps = TAPS; g.t = 0; g.nextAmbient = 2.5 + rng();
      g.mutiny = (g.round === 0);
      g.limit = g.mutiny ? MUTINY_TIME : ROUND_TIME;
      g.phase = g.mutiny ? 'mutiny' : 'round';
      g.result = null;
      var al = alive();
      aliveBots().forEach(function (b) {
        b.locked = null; b.betrays = false; b.wronged = false; b.grudge = {};
        al.forEach(function (o) { if (o.id !== b.id) b.grudge[o.id] = rng(); });
      });
      aliveBots().forEach(function (b) { b.vote = g.mutiny ? 0 : argmaxGrudge(b); });
      g.mark = null;
      g.mark = g.mutiny ? scapegoatFromGrudge() : scapegoat();
      emit({ type: g.mutiny ? 'mutiny' : 'round' });
    }
    function scapegoatFromGrudge() { // most disliked bot overall (mutiny default target)
      var best = null, bv = -1;
      aliveBots().forEach(function (o) {
        var s = 0; aliveBots().forEach(function (b) { if (b.id !== o.id) s += b.grudge[o.id] || 0; });
        if (s > bv) { bv = s; best = o.id; }
      });
      return best;
    }
    function endMutiny() {
      var n = 0;
      aliveBots().forEach(function (b) { // the rage cools down: some mutineers re-think
        if (!b.locked && b.vote === 0 && rng() < 0.5) {
          var o = null, bv = -1;
          alive().forEach(function (x) { if (x.id !== b.id && x.id !== 0) { var v = b.grudge[x.id] || 0; if (v > bv) { bv = v; o = x.id; } } });
          if (o != null) { b.vote = o; n++; }
        }
      });
      g.mutiny = false; g.phase = 'round'; g.t = 0; g.limit = ROUND_TIME; g.taps = TAPS; g.nextAmbient = 2.5;
      emit({ type: 'mutinyEnd', cooled: n });
    }

    function ambient() {
      var bs = aliveBots().filter(function (b) { return !b.locked; });
      if (!bs.length) return;
      var a = pick(bs), best = null, bv = -1;
      alive().forEach(function (o) { if (o.id !== a.id) { var v = (a.grudge[o.id] || 0) + rng() * 0.5; if (v > bv) { bv = v; best = o.id; } } });
      if (best == null) return;
      var x = best;
      a.vote = x;
      aliveBots().forEach(function (b) {
        if (b.id === a.id || b.id === x || b.locked) return;
        if (rng() < 0.15 * P(b).accuse * 2) b.vote = x;
      });
      emit({ type: 'shout', from: a.id, to: x });
    }

    g.update = function (dt) {
      if (g.phase !== 'round' && g.phase !== 'mutiny') return;
      g.t += dt;
      if (g.phase === 'round') {
        while (g.t >= g.nextAmbient && g.t < g.limit) { g.nextAmbient += 2.2 + rng() * 2; ambient(); }
      }
      if (g.t >= g.limit) {
        if (g.phase === 'mutiny') endMutiny(); else resolve();
      }
    };
    g.timeLeft = function () { return Math.max(0, g.limit - g.t); };
    g.sinkPct = function () {
      var base = 32 + 7 * g.storm + (g.roundGlobal - 1) * 2;
      if (g.phase === 'reveal') return Math.max(20, base - 8);
      var total = ROUND_TIME + (g.round === 0 ? MUTINY_TIME : 0);
      var el = (g.phase === 'mutiny' ? 0 : (g.round === 0 ? MUTINY_TIME : 0)) + g.t;
      var f = Math.min(1, el / total);
      return Math.min(99, Math.round(base + (100 - base) * 0.9 * Math.pow(f, 1.3)));
    };

    // ---- player move ----
    g.canAct = function (targetId, move) {
      if (g.phase !== 'round' && g.phase !== 'mutiny') return 'phase';
      if (g.taps <= 0) return 'taps';
      var t = g.sailors[targetId];
      if (!t || !t.alive || t.isPlayer) return 'target';
      if (MOVES.indexOf(move) < 0) return 'move';
      if (g.mutiny && move === 'KICK') return 'mutiny';
      if (move === 'BRIBE') {
        if (g.coins < BRIBE_COST) return 'coins';
        if (t.locked || g.mark === t.id) return 'target';
      }
      if (move === 'PROMISE' && (t.locked || g.mark === t.id)) return 'target';
      return null;
    };
    g.act = function (targetId, move) {
      var why = g.canAct(targetId, move);
      if (why) return { ok: false, reason: why };
      var t = g.sailors[targetId], p = P(t), before = snapshot(), res = { ok: true, move: move, target: targetId, refused: false, betrayal: false };
      g.taps--; g.rc.moves++;
      if (move === 'BRIBE') {
        g.coins -= BRIBE_COST;
        if (rng() < p.bribe) { t.locked = 'bribe'; g.stats.bribes++; g.stats.coinsSpent += BRIBE_COST; }
        else { g.coins += BRIBE_COST; res.refused = true; }
      } else if (move === 'PROMISE') {
        if (rng() < p.promise) { t.locked = 'promise'; g.stats.promises++; }
        else res.refused = true;
      } else { // ACCUSE / KICK : the target becomes my vote
        if (t.locked) { // betrayal of a bribed / promised sailor
          t.locked = null; t.wronged = true; g.stats.betrayals++; res.betrayal = true;
          if (rng() < 0.7) t.vote = 0;
        }
        g.mark = t.id; g.rc.marked = true;
        var k = move === 'ACCUSE' ? 'accuse' : 'kick';
        aliveBots().forEach(function (b) {
          if (b.id === t.id || b.locked) return;
          if (rng() < PERS[b.pers][k]) b.vote = t.id;
        });
        if (move === 'ACCUSE' && !res.betrayal && rng() < (t.pers === 'saint' ? 0.2 : 0.5)) t.vote = 0; // accused sailor fights back
        if (t.vote === t.id) t.vote = 0;
      }
      res.flips = diffFlips(before);
      res.against = againstPlayer();
      emit({ type: 'move', move: move, target: targetId, refused: res.refused, betrayal: res.betrayal });
      if (g.taps === 0) g.limit = Math.min(g.limit, g.t + (g.mutiny ? 1.8 : 2.5));
      return res;
    };

    // ---- resolve ----
    function resolve() {
      var betrayers = [];
      aliveBots().forEach(function (b) {
        if (b.locked) {
          var pr = b.locked === 'bribe' ? P(b).betrayBribe : P(b).betrayPromise;
          if (rng() < pr) { b.betrays = true; betrayers.push(b.id); }
        }
      });
      var counts = tally(), ids = Object.keys(counts).map(Number), mx = -1, top = [];
      ids.forEach(function (id) { if (counts[id] > mx) { mx = counts[id]; top = [id]; } else if (counts[id] === mx) top.push(id); });
      var out = top[Math.floor(rng() * top.length)];
      var e = g.sailors[out], items = [], total = 0;
      var died = e.isPlayer;
      if (!died) { items.push({ label: 'Survived the vote', pts: 100 }); }
      if (g.rc.flips) items.push({ label: 'Flipped ' + g.rc.flips + ' vote' + (g.rc.flips > 1 ? 's' : ''), pts: 40 * g.rc.flips });
      if (g.rc.sways) items.push({ label: 'Swayed ' + g.rc.sways, pts: 20 * g.rc.sways });
      if (!died && g.mark === out && g.rc.marked) { items.push({ label: 'Won the argument', pts: 80 }); g.stats.talkedOff++; }
      Object.keys(g.savedFrom).forEach(function (k) {
        var s = g.sailors[k];
        if (s && s.alive && !s.isPlayer && s.id !== out && s.id !== g.mark) { items.push({ label: 'Saved ' + s.name, pts: 60 }); g.stats.saves++; }
      });
      items.forEach(function (it) { total += it.pts; });
      g.score += total;
      if (!died) g.coins += 20;
      if (total > g.best.pts) g.best = { pts: total, storm: g.storm + 1, round: g.round + 1 };
      var cat = died ? 'self' : (e.wronged ? 'betrayed' : (g.mark === out ? 'accused' : 'generic'));
      var roast = pick(ROAST[cat]).replace(/\{n\}/g, e.name);
      var betrayLine = betrayers.length ? pick(ROAST.betray).replace(/\{n\}/g, g.sailors[betrayers[0]].name) : null;
      var votes = {};
      aliveBots().forEach(function (b) { votes[b.id] = effVote(b); });
      votes[0] = g.mark;
      e.alive = false;
      g.result = { eliminated: out, elimName: e.name, elimEmoji: e.emoji, counts: counts, votes: votes, betrayers: betrayers, betrayLine: betrayLine, items: items, total: total, roast: roast, playerDied: died, markHit: g.mark === out, coinsLeft: g.coins };
      if (died) g.stats.died = g.storm + 1;
      g.phase = 'reveal';
      emit({ type: 'resolve', out: out });
    }

    // advance after reveal / storm end / intro
    g.next = function () {
      if (g.phase === 'intro') return g.begin();
      if (g.phase === 'reveal') {
        if (g.result.playerDied) { finish(false); return; }
        g.round++;
        if (g.round >= STORMS[g.storm].rounds) {
          var bonus = 150 * (g.storm + 1);
          g.score += bonus; g.stormBonus = bonus;
          g.phase = 'storm_end';
          emit({ type: 'stormEnd', storm: g.storm, bonus: bonus });
        } else startRound();
        return;
      }
      if (g.phase === 'storm_end') {
        g.storm++;
        if (g.storm >= STORMS.length) { g.score += 300; finish(true); return; }
        g.phase = 'intro';
        emit({ type: 'storm', storm: g.storm });
      }
    };
    function finish(win) {
      g.win = win; g.phase = 'over';
      g.title = titleFor(g.stats, win);
      g.story = storyFor(g);
      emit({ type: 'over', win: win });
    }

    g.counts = tally; g.effVote = effVote; g.againstPlayer = againstPlayer; g.moodOf = moodOf;
    g.alive = alive; g.aliveBots = aliveBots;
    g.drain = function () { var e = g.events; g.events = []; return e; };
    g.stormInfo = function () { return STORMS[Math.min(g.storm, STORMS.length - 1)]; };
    g.roundsInStorm = function () { return STORMS[Math.min(g.storm, STORMS.length - 1)].rounds; };
    return g;
  }

  function titleFor(s, win) {
    if (s.betrayals >= 2) return { name: 'Snake', icon: '🐍' };
    if (s.betrayals === 1) return { name: 'Betrayer', icon: '🗡️' };
    if (s.saves >= 4) return { name: 'Saint', icon: '😇' };
    if (s.bribes >= 3) return { name: 'Bribe Lord', icon: '💰' };
    if (s.talkedOff >= 3) return { name: 'Silver Tongue', icon: '🗣️' };
    if (s.died === 1) return { name: 'Fish Food', icon: '🐟' };
    if (win) return { name: 'Sea Legend', icon: '🌊' };
    return { name: 'Survivor', icon: '⚓' };
  }
  function storyFor(g) {
    var s = g.stats, n = g.playerName;
    if (s.betrayals >= 1) return 'Sailor ' + n + ' betrayed ' + s.betrayals + (s.betrayals > 1 ? ' friends' : ' friend');
    if (s.talkedOff >= 2) return 'Sailor ' + n + ' talked ' + s.talkedOff + ' men off the boat';
    if (s.mutinyFlips >= 3) return 'Sailor ' + n + ' turned a mutiny around';
    if (s.bribes >= 1) return 'Sailor ' + n + ' paid ' + s.coinsSpent + ' coins to stay afloat';
    if (s.saves >= 1) return 'Sailor ' + n + ' saved ' + s.saves + ' sailor' + (s.saves > 1 ? 's' : '') + ' from the sea';
    if (g.win) return 'Sailor ' + n + ' survived all 3 storms';
    return 'Sailor ' + n + ' went down swinging';
  }

  var api = { createGame: createGame, dailySeed: dailySeed, dateKey: dateKey, mulberry32: mulberry32, hashStr: hashStr,
    STORMS: STORMS, MOVES: MOVES, PERS: PERS, ROUND_TIME: ROUND_TIME, MUTINY_TIME: MUTINY_TIME, TAPS: TAPS, BRIBE_COST: BRIBE_COST, ROAST: ROAST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StormCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
