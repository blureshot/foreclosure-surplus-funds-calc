'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const bin = path.join(__dirname, '..', 'bin', 'surplus-calc.js');
const csv = path.join(__dirname, '..', 'examples', 'claims.csv');
const run = (args, input) => spawnSync(process.execPath, [bin, ...args], { input: input === undefined ? '' : input });

test('help with no input', () => {
  const r = run([]);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout.toString(), /^surplus-calc: foreclosure/);
});

test('waterfall table from a file', () => {
  const r = run([csv, '--sale', '240000', '--costs', '3500']);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout.toString(), /Surplus funds\s+\$21,257\.50/);
});

test('stdin without a file, csv output, strict exit code', () => {
  const r = run(['--sale', '200000', '--costs', '3500', '--csv', '--strict'], fs.readFileSync(csv));
  assert.strictEqual(r.status, 4);
  assert.match(r.stdout.toString(), /^position,claimant,claim,paid,unpaid,status/);
  assert.match(r.stdout.toString(), /Second mortgage,38579\.50,34837\.00,3742\.50,partly paid/);
});

test('clearing bids without --sale and json', () => {
  assert.match(run([csv, '--costs', '3500']).stdout.toString(), /Any sale above \$218,742\.50/);
  const j = JSON.parse(run(['-', '--sale', '1000', '--json'], 'Bank,1,600\nHOA,2,300').stdout.toString());
  assert.strictEqual(j.surplus, 100);
});

test('bad input exits 2', () => {
  const r = run(['-', '--sale', 'lots'], 'Bank,1,600');
  assert.strictEqual(r.status, 2);
  assert.match(r.stderr.toString(), /Sale price must be a number/);
});
