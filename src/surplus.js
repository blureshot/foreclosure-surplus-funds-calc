/* foreclosure-surplus-funds-calc: who gets paid from a foreclosure or sheriff
 * sale. Sale price minus costs flows down the liens by priority (equal
 * priority shares pro rata); what is left is the surplus (excess proceeds)
 * that can be claimed by the former owner.
 * MIT License. No dependencies, no network, works in Node and in the browser.
 * This is arithmetic, not legal advice: lien priority is set by state law.
 */
(function (root) {
  'use strict';

  function money(x, what) {
    if (typeof x === 'number') { if (!isFinite(x)) throw new Error((what || 'Amount') + ' is not a number'); return x; }
    var s = String(x == null ? '' : x).trim().replace(/[$\s]/g, '').replace(/,/g, '');
    var neg = /^\(.*\)$/.test(s); if (neg) s = s.slice(1, -1);
    if (!/^-?[0-9]*\.?[0-9]+$/.test(s)) throw new Error((what || 'Amount') + ' must be a number: ' + x);
    return (neg ? -1 : 1) * parseFloat(s);
  }
  function cents(v) { return Math.round(v * 100) / 100; }

  // Minimal RFC 4180 CSV: quotes, doubled quotes, commas and newlines inside quotes.
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, s = String(text).replace(/^\uFEFF/, '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }) && r[0].trim()[0] !== '#'; });
  }

  var COLS = {
    name: /^(claimant|name|lien|holder|creditor|party)/i,
    position: /^(position|priority|rank|lien_?position|order)/i,
    amount: /^(amount|balance|claim|principal|payoff|judg?ment)/i,
    perDiem: /^(per_?diem|daily|interest_?per_?day)/i,
    days: /^(days)/i
  };
  // Claims CSV: claimant,position,amount[,per_diem,days]. Header optional.
  function parseClaims(text) {
    var rows = parseCSV(text), idx = { name: 0, position: 1, amount: 2, perDiem: 3, days: 4 }, errors = [], claims = [], start = 0;
    if (rows.length && rows[0].some(function (h) { return COLS.amount.test(h.trim()) || COLS.position.test(h.trim()); })) {
      idx = {};
      rows[0].forEach(function (h, i) { for (var k in COLS) if (idx[k] === undefined && COLS[k].test(h.trim())) { idx[k] = i; break; } });
      if (idx.amount === undefined) throw new Error('Header needs an amount column');
      start = 1;
    }
    for (var r = start; r < rows.length; r++) {
      var row = rows[r], get = function (k) { return idx[k] === undefined ? '' : (row[idx[k]] || '').trim(); };
      try {
        var amount = money(get('amount'), 'Amount');
        if (amount < 0) throw new Error('Amount must not be negative');
        var pd = get('perDiem') ? money(get('perDiem'), 'Per diem') : 0, days = get('days') ? money(get('days'), 'Days') : 0;
        var pos = get('position') === '' ? claims.length + 1 : Number(get('position'));
        if (!isFinite(pos)) throw new Error('Position must be a number: ' + get('position'));
        claims.push({ name: get('name') || 'Claim ' + (claims.length + 1), position: pos, principal: amount, interest: cents(pd * days), amount: cents(amount + pd * days), line: r + 1 });
      } catch (e) { errors.push({ line: r + 1, reason: e.message }); }
    }
    return { claims: claims, errors: errors };
  }

  // Pay claims in position order from sale - costs. Same position = pro rata.
  function waterfall(claims, sale, opts) {
    opts = opts || {};
    var price = money(sale, 'Sale price'), costs = opts.costs === undefined || opts.costs === '' ? 0 : money(opts.costs, 'Costs');
    if (price < 0 || costs < 0) throw new Error('Sale price and costs must not be negative');
    var left = Math.max(0, price - costs), costsPaid = Math.min(price, costs);
    var groups = {}, order = [];
    claims.forEach(function (c, i) {
      var k = String(c.position);
      if (!groups[k]) { groups[k] = []; order.push(c.position); }
      groups[k].push(i);
    });
    order.sort(function (a, b) { return a - b; });
    var out = claims.map(function (c) { return { name: c.name, position: c.position, amount: c.amount, paid: 0, unpaid: c.amount }; });
    order.forEach(function (p) {
      var ids = groups[String(p)], need = ids.reduce(function (s, i) { return s + claims[i].amount; }, 0);
      if (need <= 0) return;
      var pay = Math.min(left, need), share = pay / need;
      // Pro rata by cents; the last claim in the group takes the rounding remainder.
      var given = 0;
      ids.forEach(function (i, n) {
        out[i].paid = n === ids.length - 1 ? cents(pay - given) : cents(claims[i].amount * share);
        given = cents(given + out[i].paid); out[i].unpaid = cents(claims[i].amount - out[i].paid);
      });
      left = cents(left - pay);
    });
    var sorted = out.slice().sort(function (a, b) { return a.position - b.position; });
    var total = cents(claims.reduce(function (s, c) { return s + c.amount; }, 0));
    sorted.forEach(function (c) { c.status = c.unpaid === 0 ? 'paid in full' : c.paid === 0 ? 'wiped out' : 'partly paid'; });
    return {
      sale: price, costs: costs, costsPaid: cents(costsPaid), netProceeds: cents(Math.max(0, price - costs)),
      totalClaims: total, paidClaims: cents(sorted.reduce(function (s, c) { return s + c.paid; }, 0)),
      unpaidClaims: cents(sorted.reduce(function (s, c) { return s + c.unpaid; }, 0)),
      surplus: left, claims: sorted, breakEven: cents(costs + total)
    };
  }
  // Sale price needed to pay every position up to and including each one in full.
  function clearingBids(claims, costs) {
    var c = costs === undefined || costs === '' ? 0 : money(costs, 'Costs'), byPos = {}, ps = [];
    claims.forEach(function (x) { if (byPos[x.position] === undefined) { byPos[x.position] = 0; ps.push(x.position); } byPos[x.position] += x.amount; });
    ps.sort(function (a, b) { return a - b; });
    var run = c;
    return ps.map(function (p) { run += byPos[p]; return { position: p, claims: cents(byPos[p]), bidToClear: cents(run) }; });
  }
  function fmtMoney(v) {
    var neg = v < 0, s = Math.abs(v).toFixed(2).split('.');
    return (neg ? '-' : '') + '$' + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + s[1];
  }

  var api = { money: money, parseCSV: parseCSV, parseClaims: parseClaims, waterfall: waterfall, clearingBids: clearingBids, fmtMoney: fmtMoney };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Surplus = api;
})(this);
