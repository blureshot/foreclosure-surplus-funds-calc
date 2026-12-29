#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const S = require('../src/surplus.js');

const HELP = `surplus-calc: foreclosure and sheriff sale proceeds waterfall and surplus funds (offline)

Usage:
  surplus-calc <claims.csv|-> --sale 240000 [--costs 3500] [--json] [--csv]
  surplus-calc <claims.csv|->                 bid needed to clear each lien position
  surplus-calc < claims.csv --sale 240000     claims from stdin

Claims CSV: claimant,position,amount[,per_diem,days]  (header optional, "$148,900.00" is fine)
  position: lower is senior (0 = property taxes, 1 = first mortgage ...); equal positions share pro rata
  per_diem x days is added interest up to the sale date
Exit codes: 0 OK, 2 bad input, 4 sale leaves at least one claim unpaid (with --strict).

The math only: lien priority (tax, HOA super lien, IRS, mechanics) is set by state law.`;

function fail(msg) { process.stderr.write('surplus-calc: ' + msg + '\n'); process.exit(2); }
function parseArgs(argv) {
  const pos = [], o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--json' || a === '--csv' || a === '--strict') o[a.slice(2)] = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) o[a.slice(2, eq)] = a.slice(eq + 1);
      else { if (i + 1 >= argv.length) fail('missing value for ' + a); o[a.slice(2)] = argv[++i]; }
    } else pos.push(a);
  }
  return { pos, o };
}
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const q = (s) => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);

const { pos, o } = parseArgs(process.argv.slice(2));
if (o.help) { process.stdout.write(HELP + '\n'); process.exit(0); }
let text = '';
if (pos[0] !== undefined && pos[0] !== '-') { try { text = fs.readFileSync(pos[0], 'utf8'); } catch (e) { fail(e.message); } }
else if (pos[0] === '-' || !process.stdin.isTTY) { try { text = fs.readFileSync(0, 'utf8'); } catch (e) { text = ''; } }
if (!text.trim()) {
  if (pos[0] === undefined) { process.stdout.write(HELP + '\n'); process.exit(0); }
  fail('no claims in the input');
}
try {
  const { claims, errors } = S.parseClaims(text);
  errors.forEach((e) => process.stderr.write(`surplus-calc: line ${e.line} skipped: ${e.reason}\n`));
  if (!claims.length) fail('no valid claims found');
  if (o.sale === undefined) {
    const bids = S.clearingBids(claims, o.costs);
    if (o.json) { process.stdout.write(JSON.stringify(bids, null, 2) + '\n'); process.exit(0); }
    const lines = ['Position  Claims at position  Sale price to clear it and everything senior'];
    bids.forEach((b) => lines.push(pad(b.position, 10) + pad(S.fmtMoney(b.claims), 20) + S.fmtMoney(b.bidToClear)));
    lines.push(`Any sale above ${S.fmtMoney(bids[bids.length - 1].bidToClear)} leaves surplus funds for the former owner.`);
    process.stdout.write(lines.join('\n') + '\n');
    process.exit(0);
  }
  const w = S.waterfall(claims, o.sale, { costs: o.costs });
  if (o.json) process.stdout.write(JSON.stringify(w, null, 2) + '\n');
  else if (o.csv) {
    const rows = ['position,claimant,claim,paid,unpaid,status'];
    w.claims.forEach((c) => rows.push([c.position, q(c.name), c.amount.toFixed(2), c.paid.toFixed(2), c.unpaid.toFixed(2), c.status].join(',')));
    rows.push(['', 'Surplus to former owner', '', w.surplus.toFixed(2), '', ''].join(','));
    process.stdout.write(rows.join('\n') + '\n');
  } else {
    const nw = Math.max(8, ...w.claims.map((c) => c.name.length)) + 2;
    const lines = [
      `Sale price      ${S.fmtMoney(w.sale)}`,
      `Costs of sale   ${S.fmtMoney(w.costs)}`,
      `Net proceeds    ${S.fmtMoney(w.netProceeds)}`,
      '',
      pad('Pos', 5) + pad('Claimant', nw) + lpad('Claim', 14) + lpad('Paid', 14) + lpad('Unpaid', 14) + '  Status'
    ];
    w.claims.forEach((c) => lines.push(pad(c.position, 5) + pad(c.name, nw) + lpad(S.fmtMoney(c.amount), 14) + lpad(S.fmtMoney(c.paid), 14) + lpad(S.fmtMoney(c.unpaid), 14) + '  ' + c.status));
    lines.push('');
    lines.push(`Surplus funds   ${S.fmtMoney(w.surplus)}` + (w.surplus > 0 ? ' (excess proceeds the former owner can claim)' : ''));
    lines.push(`Break-even sale ${S.fmtMoney(w.breakEven)} pays every claim in full`);
    process.stdout.write(lines.join('\n') + '\n');
  }
  if (o.strict && w.unpaidClaims > 0) process.exitCode = 4;
} catch (e) { fail(e.message); }
