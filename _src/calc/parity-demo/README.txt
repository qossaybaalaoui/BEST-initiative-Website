BEST - Excel vs Web engine: live parity demo (polyethylene calculator V3)
==========================================================================

What it shows
  The same 31 input scenarios are calculated twice:
    - by Microsoft Excel, in a copy of Faraj's PE workbook (left), and
    - by the website's calculation engine, in your browser (right).
  The page compares every result as Excel finishes each scenario: the headline PCF,
  the 19 emission terms, the tier, the status, and every formula cell of the workbook.

How to run it (needs Windows, desktop Excel and a web browser)
  1. Close any open copy of the PE workbook in Excel (not required, but tidier).
  2. Double-click "START DEMO.bat".
     - The comparison page opens in your browser.
     - A new Excel window opens a COPY of the workbook and works through the scenarios
       (about 1-2 minutes). You can watch the results sheet change.
  3. Put Excel on one half of the screen and the browser on the other
     (Windows key + Left arrow / Right arrow).
  4. When it finishes, click "Introduce an error" on the page: the web side then uses an
     ethylene factor 2% higher than Excel, and the affected scenarios turn red.
     Click again to remove it.

The scenarios (fixed seed 2026, so every run is identical)
  E1  HDPE worked example (Faraj)        E2  LDPE test case (your test file)
  R01-R28  variations of E1 and E2: plant size scaled, energy and utilities changed,
           transport and waste changed, options switched, and random stress tests
           (stress tests are blocked by the workbook's own checks, in both tools)
  E0  blank template (edge case)

Files
  START DEMO.bat         starts the page and the Excel run
  Excel vs Web.html      the comparison page
  files\run-excel.ps1    drives Excel: writes inputs, recalculates, reads every formula cell
  files\*.tsv            the scenario inputs written into Excel and the cells read back
  files\scenarios-pe.js  the same scenarios for the web engine
  files\engine.js, model-pe.js   the website's engine and PE model (as on the website)
  results\               created by each run: Excel's results and the workbook copy it used

Nothing is uploaded anywhere; the original workbook is never modified.
