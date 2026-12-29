(function () {
  'use strict';
  var S = window.Surplus, $ = function (id) { return document.getElementById(id); }, M = S.fmtMoney;
  function kv(dl, rows) {
    dl.textContent = '';
    rows.forEach(function (r) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r[0]; dd.textContent = r[1]; if (r[2]) dd.className = r[2];
      dl.appendChild(dt); dl.appendChild(dd);
    });
  }
  function rows(tb, list) {
    tb.textContent = '';
    list.forEach(function (cells) {
      var tr = document.createElement('tr');
      cells.forEach(function (x) { var td = document.createElement('td'); td.textContent = x[0]; if (x[1]) td.className = x[1]; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  }
  var CLS = { 'paid in full': 'good', 'partly paid': 'warn', 'wiped out': 'bad' };
  function calc() {
    var tb = document.querySelector('#tbl tbody'), bt = document.querySelector('#bids tbody');
    try {
      var p = S.parseClaims($('claims').value);
      $('msg').textContent = p.errors.map(function (e) { return 'Line ' + e.line + ' skipped: ' + e.reason + '.'; }).join(' ');
      if (!p.claims.length) throw new Error('Add at least one claim');
      rows(bt, S.clearingBids(p.claims, $('costs').value).map(function (b) { return [[String(b.position)], [M(b.claims)], [M(b.bidToClear)]]; }));
      var w = S.waterfall(p.claims, $('sale').value, { costs: $('costs').value });
      $('big').textContent = M(w.surplus) + ' surplus';
      $('big').className = 'big ' + (w.surplus > 0 ? 'good' : '');
      kv($('sum'), [['Net proceeds', M(w.netProceeds)], ['Total claims', M(w.totalClaims)], ['Paid to claims', M(w.paidClaims)], ['Left unpaid', M(w.unpaidClaims), w.unpaidClaims > 0 ? 'bad' : 'good'], ['Break-even sale', M(w.breakEven)]]);
      rows(tb, w.claims.map(function (c) { return [[String(c.position)], [c.name], [M(c.amount)], [M(c.paid)], [M(c.unpaid)], [c.status, CLS[c.status]]]; }));
    } catch (e) {
      $('big').textContent = e.message; $('big').className = 'big bad'; kv($('sum'), []); tb.textContent = '';
    }
  }
  ['sale', 'costs', 'claims'].forEach(function (id) { $(id).addEventListener('input', calc); });
  calc();
})();
