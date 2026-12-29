# Foreclosure surplus funds calculator: sheriff sale proceeds waterfall by lien priority

[![test](https://github.com/blureshot/foreclosure-surplus-funds-calc/actions/workflows/test.yml/badge.svg)](https://github.com/blureshot/foreclosure-surplus-funds-calc/actions/workflows/test.yml)
[![ghcr](https://github.com/blureshot/foreclosure-surplus-funds-calc/actions/workflows/ghcr.yml/badge.svg)](https://github.com/blureshot/foreclosure-surplus-funds-calc/actions/workflows/ghcr.yml)
[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz.svg)](https://stackblitz.com/github/blureshot/foreclosure-surplus-funds-calc)

**Open the page:** https://blureshot.github.io/foreclosure-surplus-funds-calc/

A property sold at a sheriff or foreclosure sale: who gets paid, which junior liens are wiped out and how much is left over? This tool runs the proceeds waterfall. Browser page plus a Node CLI (`surplus-calc`), MIT licensed, no dependencies, works offline.

## What it does

- **Waterfall**: sale price minus costs of sale is paid to the liens in priority order (lower position is senior). Claims that share a position are paid pro rata, exact to the cent.
- **Interest to the sale date**: `per_diem` x `days` is added to a claim.
- **Surplus funds** (excess proceeds): what is left after every claim, the money a former owner can usually claim from the court or the county.
- **Status per lien**: paid in full, partly paid or wiped out, with the unpaid balance (a possible deficiency).
- **Bid to clear each position**: the sale price that pays a lien and everything senior to it, so you can see where surplus starts.

This is arithmetic, not legal advice. Lien priority (property taxes, HOA super liens, federal tax liens, mechanics liens) and surplus claim rules depend on the state and the judgment, so put the positions in the order the court applies.

## Command line

Node.js 18 or newer, nothing to install. Claims are a CSV: `claimant,position,amount[,per_diem,days]`, header optional, amounts like `"$148,900.00"` are fine.

```
git clone https://github.com/blureshot/foreclosure-surplus-funds-calc
cd foreclosure-surplus-funds-calc

$ node bin/surplus-calc.js examples/claims.csv --sale 240000 --costs 3500
Sale price      $240,000.00
Costs of sale   $3,500.00
Net proceeds    $236,500.00

Pos  Claimant                             Claim          Paid        Unpaid  Status
0    County tax collector             $6,480.00     $6,480.00         $0.00  paid in full
1    First mortgage (plaintiff)     $150,933.00   $150,933.00         $0.00  paid in full
2    HOA lien                         $4,250.00     $4,250.00         $0.00  paid in full
3    Second mortgage                 $38,579.50    $38,579.50         $0.00  paid in full
4    Judgment creditor A              $9,000.00     $9,000.00         $0.00  paid in full
4    Judgment creditor B              $6,000.00     $6,000.00         $0.00  paid in full

Surplus funds   $21,257.50 (excess proceeds the former owner can claim)
Break-even sale $218,742.50 pays every claim in full

$ node bin/surplus-calc.js examples/claims.csv --costs 3500
Position  Claims at position  Sale price to clear it and everything senior
0         $6,480.00           $9,980.00
1         $150,933.00         $160,913.00
2         $4,250.00           $165,163.00
3         $38,579.50          $203,742.50
4         $15,000.00          $218,742.50
Any sale above $218,742.50 leaves surplus funds for the former owner.

$ node bin/surplus-calc.js examples/claims.csv --sale 200000 --costs 3500 --csv
position,claimant,claim,paid,unpaid,status
0,County tax collector,6480.00,6480.00,0.00,paid in full
1,First mortgage (plaintiff),150933.00,150933.00,0.00,paid in full
2,HOA lien,4250.00,4250.00,0.00,paid in full
3,Second mortgage,38579.50,34837.00,3742.50,partly paid
4,Judgment creditor A,9000.00,0.00,9000.00,wiped out
4,Judgment creditor B,6000.00,0.00,6000.00,wiped out
,Surplus to former owner,,0.00,,
```

`cat claims.csv | surplus-calc - --sale 240000` and plain `surplus-calc --sale 240000 < claims.csv` read the claims from stdin. `--json` prints all numbers. Exit codes: 0 OK, 2 bad input, 4 with `--strict` when the sale leaves a claim unpaid.

## Docker

Public image (`node:20-alpine`, runs as a non-root user, no network needed):

```sh
docker run --rm ghcr.io/blureshot/foreclosure-surplus-funds-calc --help
docker run --rm -i ghcr.io/blureshot/foreclosure-surplus-funds-calc < claims.csv
docker run --rm -i ghcr.io/blureshot/foreclosure-surplus-funds-calc - --sale 240000 --costs 3500 < claims.csv
```

## Library

```js
const s = require('./src/surplus.js');
const { claims } = s.parseClaims(csvText);
s.waterfall(claims, 240000, { costs: 3500 }).surplus;   // 21257.5
s.clearingBids(claims, 3500);                            // [{ position, claims, bidToClear }, ...]
```

Run the tests with `node --test test/*.test.js`.

## Related

This tool only does the math on numbers you give it. To find upcoming sheriff sales, [CourtEquity](https://courtequity.com/?utm_source=github&utm_campaign=foreclosure-surplus-funds-calc) reads county sheriff sale lists every morning with the amount due and an equity estimate per property.

## License

MIT
