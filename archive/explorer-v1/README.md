# BEST Benchmark Explorer — version 1 (archive)

First version of the benchmark explorer and quick PCF estimate (November 2026), kept for reference.
This branch is not published on the website (GitHub Pages serves `main`).

## Files
- `index.html` — page and styles
- `app.js` — filters, charts, tables, "Rate a product" (known PCF or estimate)
- `stats.js` — benchmark statistics, same rules as the database workbook
  (Option A / B scope, inclusive P25/P75 interpolation, GOOD/BETTER/BEST tiers for n ≥ 5, 2–4, 1)
- `extract_db.py` — exports the public columns of the benchmark database workbook to `data.json`

## Not included (private)
The benchmark database export (`data.json`, `excel-reference.json`) is **not** in the repository:
the database stays private until its publication is approved. Run `extract_db.py` on the workbook to rebuild it locally.

## Also needed to run
`engine.js` and the model files `pe-v3-example.json`, `ethylene-v2-example.json` from `assets/calc/` on `main`.
