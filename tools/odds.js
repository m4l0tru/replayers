// odds-panel : window.__odds(steps, cur, DATA, amt) fills #odds with pot odds (price of the call) and, when the opponents' cards are known, hero equity and outs.
(function () {
  var R = '23456789TJQKA', S = 'shdc', SU = { s: '♠', h: '♥', d: '♦', c: '♣' }, SC = { s: 'k', h: 'r', d: 'b', c: 'g' };
  function C(s) { return { r: R.indexOf(s[0]), s: S.indexOf(s[1]) }; }
  var RC = new Int8Array(13), SM = new Int32Array(4);
  function bits(x) { var n = 0; while (x) { x &= x - 1; n++; } return n; }
  function straightTop(mask) {
    for (var top = 12; top >= 4; top--) { var m = 0x1F << (top - 4); if ((mask & m) === m) return top; }
    return (mask & 0x100F) === 0x100F ? 3 : -1;
  }
  function topBits(mask, n, ex1, ex2) {
    var v = 0, k = 0;
    for (var r = 12; r >= 0 && k < n; r--) if ((mask >> r) & 1 && r !== ex1 && r !== ex2) { v = v * 13 + r; k++; }
    while (k < n) { v *= 13; k++; }
    return v;
  }
  function score(cs) {
    RC.fill(0); SM[0] = SM[1] = SM[2] = SM[3] = 0;
    var rm = 0, i, r;
    for (i = 0; i < cs.length; i++) { var c = cs[i]; RC[c.r]++; SM[c.s] |= 1 << c.r; rm |= 1 << c.r; }
    for (var s = 0; s < 4; s++) if (bits(SM[s]) >= 5) {
      var sf = straightTop(SM[s]); if (sf >= 0) return 8e10 + sf;
      return 5e10 + topBits(SM[s], 5, -1, -1);
    }
    var quad = -1, trip = -1, trip2 = -1, p1 = -1, p2 = -1;
    for (r = 12; r >= 0; r--) {
      var n = RC[r];
      if (n === 4) { if (quad < 0) quad = r; }
      else if (n === 3) { if (trip < 0) trip = r; else if (trip2 < 0) trip2 = r; }
      else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) return 7e10 + quad * 13 + topBits(rm, 1, quad, -1);
    if (trip >= 0 && (trip2 >= 0 || p1 >= 0)) return 6e10 + trip * 13 + Math.max(trip2, p1);
    var st = straightTop(rm); if (st >= 0) return 4e10 + st;
    if (trip >= 0) return 3e10 + trip * 169 + topBits(rm, 2, trip, -1);
    if (p1 >= 0 && p2 >= 0) return 2e10 + p1 * 2197 + p2 * 169 + topBits(rm, 1, p1, p2);
    if (p1 >= 0) return 1e10 + p1 * 2197 + topBits(rm, 3, p1, -1);
    return topBits(rm, 5, -1, -1);
  }
  function fmtCard(c) { var r = c[0] === 'T' ? '10' : c[0]; return '<span class="' + SC[c[1]] + '">' + r + SU[c[1]] + '</span>'; }
  function txtCard(c) { return (c[0] === 'T' ? '10' : c[0]) + SU[c[1]]; }
  function pct(x, d) { return x.toLocaleString('fr-FR', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }) + ' %'; }
  function ratio(x) { return x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }

  // hero equity (share of the pot) against the given hands; exact when at most 2 cards are to come, seeded Monte Carlo preflop
  function heroEquity(hero, opps, board) {
    var used = {}; board.concat(hero).forEach(function (c) { used[c] = 1; }); opps.forEach(function (h) { h.forEach(function (c) { used[c] = 1; }); });
    var deck = []; for (var a = 0; a < 13; a++) for (var b = 0; b < 4; b++) if (!used[R[a] + S[b]]) deck.push({ r: a, s: b });
    var hc = hero.map(C), oc = opps.map(function (h) { return h.map(C); }), b0 = board.map(C), need = 5 - board.length, sum = 0, n = 0;
    function one(bd) {
      var hs = score(hc.concat(bd)), best = hs, w = 1, i;
      for (i = 0; i < oc.length; i++) { var os = score(oc[i].concat(bd)); if (os > best) { best = os; w = 0; } else if (os === hs && hs === best) w++; }
      sum += hs === best ? 1 / (w || 1) : 0; n++;
    }
    if (need === 0) one(b0);
    else if (need <= 2) {
      (function rec(st, acc) {
        if (acc.length === need) { one(b0.concat(acc)); return; }
        for (var i = st; i < deck.length; i++) { acc.push(deck[i]); rec(i + 1, acc); acc.pop(); }
      })(0, []);
    } else {
      var seed = 12345; function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      for (var it = 0; it < 12000; it++) {
        var pick = [], idx = {}; while (pick.length < need) { var k = Math.floor(rnd() * deck.length); if (!idx[k]) { idx[k] = 1; pick.push(deck[k]); } }
        one(b0.concat(pick));
      }
    }
    return 100 * sum / n;
  }
  // next-card outs: cards after which hero has the strictly best hand, when he is not already ahead
  function outsList(hero, opps, board) {
    if (board.length < 3 || board.length > 4) return null;
    var used = {}; board.concat(hero).forEach(function (c) { used[c] = 1; }); opps.forEach(function (h) { h.forEach(function (c) { used[c] = 1; }); });
    var hc = hero.map(C), oc = opps.map(function (h) { return h.map(C); }), b0 = board.map(C);
    function ahead(bd) { var hs = score(hc.concat(bd)); return oc.every(function (o) { return score(o.concat(bd)) < hs; }); }
    if (ahead(b0)) return { ahead: true };
    var outs = [], unseen = 0;
    for (var a = 12; a >= 0; a--) for (var b = 0; b < 4; b++) {
      var key = R[a] + S[b]; if (used[key]) continue; unseen++;
      if (ahead(b0.concat([{ r: a, s: b }]))) outs.push(key);
    }
    return { ahead: false, outs: outs, unseen: unseen };
  }

  var cache = {}, reveal = false, last = null;
  window.__odds = function (steps, cur, D, amt) {
    last = [steps, cur, D, amt];
    var el = document.getElementById('odds'); if (!el) return;
    var HERO = D.meta.hero, st = steps[cur].s, seats = D.seats;
    var hero = st.reveal && st.reveal[HERO];
    var h = '<h2>Cote du pot</h2>';
    if (!hero) { el.innerHTML = h + '<p class="od-note">Mes cartes ne sont pas connues dans cette main.</p>'; return; }
    if (st.folded[HERO]) { el.innerHTML = h + '<p class="od-note">Je suis couché sur cette étape.</p>'; return; }
    // nothing to show until I have put chips in preflop (blinds and ante do not count)
    var base = 0; steps.forEach(function (q) { if (q.label === 'Blinds') base = q.s.contrib[HERO]; });
    if (st.board.length === 0 && st.contrib[HERO] <= base) { el.innerHTML = ''; return; }
    function snap(i) {   // price of the call facing hero at step i (null when nothing to pay)
      var q = steps[i].s, mb = 0, ct = 0;
      if (q.folded[HERO] || !q.reveal || !q.reveal[HERO]) return null;
      seats.forEach(function (x) { ct += q.contrib[x.n]; if (!q.folded[x.n]) mb = Math.max(mb, q.bet[x.n]); });
      var fc = mb - q.bet[HERO], tc = Math.min(fc, q.stack[HERO]);
      if (tc <= 0) return null;
      var tot = ct - (fc - tc) + tc;
      return { toCall: tc, total: tot, need: 100 * tc / tot, after: q.bet[HERO] + tc };
    }
    var sn = snap(cur), paid = false;
    if (!sn) {   // I just paid on this street: keep showing the price I paid, so it can be compared with my equity
      for (var j = cur - 1; j >= 0 && steps[j].s.board.length === st.board.length && !steps[j].s.folded[HERO]; j--) {
        var sj = snap(j); if (sj) { if (st.bet[HERO] === sj.after) { sn = sj; paid = true; } break; }
      }
    }
    var need = null;
    if (sn) {
      need = sn.need;
      h += '<div class="od-row"><span>' + (paid ? 'J’ai payé' : 'À payer') + '</span><b>' + amt(sn.toCall) + '</b></div>' +
           '<div class="od-row"><span>Pot ' + (paid ? 'avant mon call (mise adverse incluse)' : 'actuel (mise adverse incluse)') + '</span><b>' + amt(sn.total - sn.toCall) + '</b></div>' +
           '<div class="od-row"><span>Pot ' + (paid ? 'après mon call' : 'si je paie') + '</span><b>' + amt(sn.total) + '</b></div>' +
           '<div class="od-row"><span>Cote du pot</span><b>' + ratio((sn.total - sn.toCall) / sn.toCall) + ' contre 1</b></div>' +
           '<div><div class="od-big">' + pct(need) + '</div><div class="od-note">d’équité ' + (paid ? 'qu’il me fallait pour payer' : 'nécessaire pour payer') + ' (' + amt(sn.toCall) + ' / ' + amt(sn.total) + ')</div></div>';
    }
    // villain hands: every live opponent must be known (shown later in the hand)
    var known = {}; steps.forEach(function (q) { var r = q.s.reveal || {}; Object.keys(r).forEach(function (n) { if (n !== HERO && r[n]) known[n] = r[n]; }); });
    var live = seats.filter(function (x) { return x.n !== HERO && !st.folded[x.n]; }).map(function (x) { return x.n; });
    var allKnown = live.length > 0 && live.every(function (n) { return known[n]; });
    var who = allKnown ? live.map(function (n) { return n + ' (' + known[n].map(txtCard).join(' ') + ')'; }).join(' + ') : '';
    var isShow = steps[cur].label === 'Showdown';
    if (allKnown && isShow) {
      // showdown: concrete numbers, hero equity on every street against the hands that were shown
      var opps = live.map(function (n) { return known[n]; }), fin = st.board, rows = '';
      [['Préflop', 0], ['Flop', 3], ['Turn', 4], ['River', 5]].forEach(function (r) {
        if (fin.length < r[1]) return;
        var key = 'S' + r[1] + '|' + live.join(), v = cache[key];
        if (v == null) v = cache[key] = heroEquity(hero, opps, fin.slice(0, r[1]));
        rows += '<div class="od-row"><span>' + r[0] + '</span><b>' + pct(v) + '</b></div>';
      });
      h = '<h2>Abattage</h2><div class="od-row"><span>Équité contre ' + who + '</span></div>' + rows;
    } else if (allKnown && !isShow) {
      h += '<hr class="od-sep"><label class="od-toggle"><input type="checkbox" id="od-reveal"' + (reveal ? ' checked' : '') + '> Voir l\u2019équité contre sa main</label>';
      if (reveal) {
        var opps2 = live.map(function (n) { return known[n]; }), key2 = cur + '|' + live.join(), res = cache[key2];
        if (!res) res = cache[key2] = { eq: heroEquity(hero, opps2, st.board), o: outsList(hero, opps2, st.board) };
        h += '<div class="od-row"><span>Équité contre ' + who + '</span></div>' +
             '<div class="od-bar ' + (need != null && res.eq < need ? 'lose' : '') + '"><i style="width:' + res.eq.toFixed(1) + '%"></i>' + (need != null ? '<em style="left:' + Math.min(100, need).toFixed(1) + '%" title="équité nécessaire"></em>' : '') + '<span class="t">' + pct(res.eq) + '</span></div>';
        var o = res.o;
        if (o && o.ahead) h += '<p class="od-note">Je suis devant à cette étape.</p>';
        else if (o) {
          var n = o.outs.length, mult = st.board.length === 3 ? 4 : 2;
          h += '<div class="od-row"><span>Outs contre sa main</span><b>' + n + '</b></div>';
          if (n) h += '<div class="od-outs">' + o.outs.map(fmtCard).join('') + '</div>';
          h += '<p class="od-note">Prochaine carte : ' + n + ' / ' + o.unseen + ' = ' + pct(100 * n / o.unseen) + ' · règle du ' + mult + ' : ≈ ' + pct(n * mult, 0) + ' jusqu\u2019à la river.</p>';
        }
      }
    }
    el.innerHTML = h === '<h2>Cote du pot</h2>' ? '' : h;
    var cb = document.getElementById('od-reveal');
    if (cb) cb.addEventListener('change', function () {
      reveal = cb.checked;
      window.__odds.apply(null, last);
    });
  };
})();
