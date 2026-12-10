/* BEST Chemicals — Detailed assessment (step-by-step form).
   Every field is a cell of the PE V3 workbook (spec-pe.json, generated from the workbook).
   The engine recalculates the whole workbook after each change; row statuses (BLOCK / WARN / OK)
   come from the workbook's own checks. Nothing leaves the browser. */
(function () {
  "use strict";
  function makeDetail(CFG) {
  var UI, SPEC = null, TPL = null, EXM = null, WB = null, RES = null, ERR = null, busy = false, timer = null;
  var KEY = CFG.key, EXAMPLE_PCF = CFG.examplePcf, ETH = CFG.product === "Ethylene";
  var STEPS = [
    { n: 1, t: "Facility", d: "Who you are, where the plant is and the reporting period." },
    { n: 2, t: "Product & route", d: "Production route, catalyst system, grade and operations." },
    { n: 3, t: "Feedstocks", d: "Capacity, ethylene, comonomers, hydrogen, diluents and the ethylene supply basis." },
    { n: 4, t: "Catalysts & chemicals", d: "Annual consumption of catalysts, adsorbents, additives, chemicals and refrigerants." },
    { n: 5, t: "Products & allocation", d: "Polyethylene and every co-product, and how shared emissions are split." },
    { n: 6, t: "Emissions, losses & waste", d: "Flares, vents, other gases, solid waste and wastewater." },
    { n: 7, t: "Energy & utilities", d: "Electricity, on-site generation, steam, fuels, water and industrial gases." },
    { n: 8, t: "Transport", d: "Inbound feedstock and outbound waste transport legs." },
    { n: 9, t: "Waste treatment & CCUS", d: "How each declared waste is treated, and carbon capture if any." },
    { n: 10, t: "Emission factors", d: "The BEST library factors used for your plant (Sheet 10). Optional: replace one with your supplier's verified figure." },
    { n: 11, t: "Data quality", d: "How each main input was obtained, and verification status." },
    { n: 12, t: "Review & results", d: "Remaining checks, your footprint, tier and charts." }
  ];
  var FSTEP = 10, DQ_STEP = 11, LAST = 12;
  if (ETH) { STEPS[1].d = "Production route, feedstock basis, quench configuration and operations."; STEPS[2].d = "Capacity, fresh feedstocks (ethane, LPG, naphtha…), recycle loops, dilution steam and process water.";
    STEPS[3].d = "Annual consumption of catalysts, adsorbents, chemicals and refrigerants."; STEPS[4].d = "Ethylene and every co-product (propylene, C4, pygas, hydrogen, tail gas…), and how shared emissions are split.";
    STEPS[5].d = "Decoking, flares, vents, other gases, solid waste and wastewater."; }
  var D = load() || { inputs: {}, step: 1, max: 1, lat: "", lon: "", started: false, slots: {}, open: {}, dqr: {}, ver: 2 };
  if (!D.ver) { if (D.step >= 10) D.step++; if (D.max >= 10) D.max++; D.ver = 2; }   // the emission-factor step was inserted as step 10

  function load() { try { var s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} }
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- data ---------- */
  var ready = null;
  function ensure() {   // the workbook files are fetched the first time this product's form is opened
    if (!ready) ready = Promise.all([
      fetch(CFG.spec).then(function (r) { return r.json(); }),
      fetch(CFG.template).then(function (r) { return r.json(); }),
      fetch(CFG.example).then(function (r) { return r.json(); })
    ]).then(function (a) { SPEC = a[0]; TPL = a[1]; EXM = a[2]; index(); recalc(true); });
    return ready;
  }

  var ROWS_BY_STEP = {}, CHECKS_BY_STEP = {}, FIELD = {};
  /* Step 7: plain labels and hover notes */
  var STEP7_TEXT = {
    7: ["Total electricity consumed by the PE plant (MWh/yr)", "All electricity used by the plant: reactors, compressors, extrusion and pelletising, utilities. The control total that grid + on-site electricity must match."],
    8: ["Grid electricity imported (MWh/yr)", "Electricity bought from the grid. Enter 0 if none. It is multiplied by the country grid factor (location-based)."],
    10: ["Your grid factor includes upstream fuel and grid losses?", "Only needed if you entered your own grid factor on the supplier-specific factors page."],
    18: ["CHP allocation method", "How the fuel of a combined heat and power unit is split between its electricity and its heat (disclosure only: the fuel is counted once in the fuels table)."],
    59: ["Steam used by the PE plant (GJ/yr)", "Useful steam consumed by the PE plant."],
    60: ["Steam sent to other units on site (GJ/yr)", "Steam passed to units outside the PE plant boundary; its share of the boiler fuel is removed."],
    61: ["Steam exported off site (GJ/yr)", "Steam sold or sent outside the site."],
    84: ["Raw / fresh water", ""], 85: ["Demineralised water", "Boiler feed, pellet-water make-up."], 87: ["Cooling-water make-up", "Reactor, cycle-gas and extruder cooling."],
    88: ["Recycled water from an outside supplier", ""], 92: ["Cooling system type", "Disclosure only."],
    22: ["Contract 1", ""], 23: ["Contract 2", ""], 24: ["Contract 3", ""], 25: ["Contract 4", ""], 30: ["Renewable source 1", ""], 31: ["Renewable source 2", ""], 32: ["Renewable source 3", ""],
    53: ["Steam supplier 1", "Steam bought from outside the plant. Enter 0 if you buy none."], 54: ["Steam supplier 2", ""],
    96: ["Nitrogen", ""], 97: ["Instrument air", ""], 98: ["Plant air", ""],
    99: ["Oxygen (utility use only)", "Oxygen used as a process initiator (LDPE) is entered in step 4, not here."],
    100: ["Hydrogen (utility use only)", "Hydrogen fed to the reactor for molecular-weight control is entered in step 3, not here."]
  };
  /* Step 6: plain labels and hover notes (the Excel labels are long and technical) */
  var STEP6_TEXT = {
    171: ["Methane (CH₄) — leaks and combustion slip", "Methane from leaks (valves, flanges, compressors) and methane left unburned in furnaces and boilers. Not the flare and vent lines.\n\nLeaks: give your measured value (leak survey) if you have one; otherwise the methane content of your ethylene; with neither, a default leak factor is used.\n\nCombustion methane is calculated from the fuels you enter in step 7; nothing to enter here.\n\nEmitted = leaks + combustion methane."],
    172: ["", "Carbon monoxide from flares, thermal oxidisers and furnaces. It turns into CO₂ in the air, so it is counted as CO₂."],
    173: ["", "Nitrous oxide from combustion (gas turbine, boilers). A strong greenhouse gas: one tonne counts as 273 t CO₂e."],
    174: ["", "Any other greenhouse gas, e.g. SF₆ from electrical switchgear. Give its name and the tonnes emitted; then its GWP100, its carbon fraction (0 for SF₆) and the share that comes from the PE process."],
    180: ["", "Gas burned continuously in the flare (purges, pilot)."],
    181: ["", "Gas flared during upsets, start-up and shutdown."],
    182: ["", "Hydrocarbon gas released without burning (e.g. purge-bin vents). Its methane counts at full warming effect."],
    183: ["", "Any other flare or vent stream: give a name and say whether it is flared or vented."],
    187: ["", "Resin fines and off-grade material sent for disposal (not reprocessed, not sold)."],
    188: ["", "Spent catalyst and adsorbents (alumina, molecular sieves) sent for treatment."],
    189: ["", "Oily or waxy sludge and heavy residues sent for treatment."],
    191: ["", "Hazardous waste such as filter cake or solvent residues."],
    197: ["Wastewater volume treated (m³/yr)", "Wastewater treated for the PE plant. If the figure is for the whole site, choose “Site-wide total” and give the PE plant's share."],
    198: ["Process wastewater mass (t/yr)", "Only the wastewater that comes from the process (not rain or cooling water). Used in the carbon balance."],
    201: ["Organic load sent to treatment", "Organic pollution in the wastewater, as TOC or COD (choose the unit). At treatment its carbon becomes CO₂ and some methane."],
    202: ["COD : TOC ratio", "Needed only when the organic load is given as COD, to convert it to carbon. Use your site's measured ratio; there is no default."],
    245: ["Explanation of the carbon-balance gap", "Required when the carbon going in and the carbon going out differ by more than 2 %."],
    246: ["Change in carbon stocks (t C/yr) — optional", "Carbon held in stock at the end of the year minus at the start (resin, monomer, diluent). Positive = carbon kept in stock."]
  };
  function index() {
    SPEC.rows.forEach(function (r) {
      (ROWS_BY_STEP[r.step] = ROWS_BY_STEP[r.step] || []).push(r);
      r.in.forEach(function (f) { FIELD[f.c] = f; f.row = r; });
      if (r.s === "4 Production Input" && (r.r === 40 || r.r === 41)) r.hint = "BEST PE Annex A.2 asks to name the exact substance and its CAS number, so the right emission factor can be checked. Example: Isopentane, CAS 78-78-4. Only a warning if left empty.";
      // the workbook's main status column for each input sheet (Status col R on sheet 4, Q/Z on 6, V on 7)
      var STC = { "4 Production Input": ["R"], "6 Transport": ["Q", "Z"], "7 Waste & CCUS": ["V"] }[r.s] || [];
      r.st = r.st || [];
      STC.forEach(function (c) { var k = r.s + "!" + c + r.r, v = TPL.cells[k]; if (typeof v === "string" && /BLOCK|WARN/.test(v) && r.st.indexOf(k) < 0) r.st.push(k); });
    });
    (SPEC.checks || []).forEach(function (c) { (CHECKS_BY_STEP[c.step] = CHECKS_BY_STEP[c.step] || []).push(c); });
    // Step 3 keeps the workbook's order: the fresh-feedstock table (rows 17–27) is one block; rows 26–27 are fixed lines, not "Other"
    SPEC.rows.forEach(function (r, i) {
      r.ord = i;
      if (r.s === "4 Production Input" && (r.r === 26 || r.r === 27) && !ETH) r.slot = null;
      if (r.s === "4 Production Input" && r.r === 174) r.slot = "ghg";   // the workbook has one "Other GHG" line: hidden until added
      if (r.s === "4 Production Input" && r.r >= 17 && r.r <= 27) r.sec = "Fresh feedstock";
      if (r.s === "4 Production Input" && (r.r === 40 || r.r === 41)) r.sec = ETH ? "Other feedstock details (required when an “Other feedstock” line is used)" : "Substance declaration for modifier / solvent feeds";
      if (ETH && r.s === "4 Production Input" && (r.r === 142 || r.r === 143)) r.sec = "Overlap checks (only when both streams are reported)";
    });
    SPEC.rows.forEach(function (r) { if (r.s === "4 Production Input" && /^4\.2 /.test(r.sec || "") && r.r > 27 && r.r < 40) r.sec = "Internal recycle loops (not counted as fresh feed)"; });
    SPEC.rows.forEach(function (r) {   // steps 1–2: shorter section names
      if (r.s !== "3 Setup") return;
      if (/^Polyethylene product specification/.test(r.sec || "")) r.sec = "Product specification (information; does not change the PCF)";
      if (/^Factor geography/.test(r.sec || "")) r.sec = "Region, production route and catalyst";
    });
    SPEC.rows.forEach(function (r) {   // step 9: waste treatment & CCUS
      if (r.s !== "7 Waste & CCUS") return;
      var n = r.r, W = "7 Waste & CCUS!";
      if (n >= 7 && n <= 14) { r.sec = "Waste treatment"; r.lc = [W + "C" + n]; }
      else if (n >= 86 && n <= 93) { r.sec = "Treatment contractor factors (optional)"; r.lc = [W + "B" + n, W + "C" + (n - 79)]; r.label = ""; }
      else if (n >= 23 && n <= 63) r.sec = "CO₂ capture and storage (CCUS)";
      else if (n >= 99 && n <= 102) r.sec = "CCUS boundary confirmation";
      if (n === 23) { r.label = "Is CO₂ captured at the plant?"; r.hint = "Rare for PE plants. Answer No if there is no carbon capture; the CCUS questions then stay hidden."; }
    });
    SPEC.rows.forEach(function (r) {   // step 8: transport
      if (r.s !== "6 Transport") return;
      if (r.r === 6) { r.sec = "Transport outside the plant"; r.label = "Is any material brought in or waste taken away by truck, ship, rail or barge?"; r.hint = "Answer No only if everything arrives by pipeline or is produced on site and no waste is hauled away. Product delivery to customers is outside the boundary and is not entered."; }
      if (r.r >= 9 && r.r <= 23) { r.sec = "Transport legs"; r.label = "Leg " + (r.r - 8); r.lc = []; }
    });
    SPEC.rows.forEach(function (r) {   // step 7: the sub-tables of the Energy & Utilities sheet
      if (r.s !== "5 Energy & Utilities") return;
      var n = r.r, sec = n <= 10 ? "Electricity" : n <= 18 ? "Electricity generated on site" : n <= 25 ? "Electricity contracts and certificates (market-based result only)" : n <= 32 ? "On-site renewable electricity (solar, wind)" :
        n <= 48 ? "Steam generated on site" : n <= 54 ? "Steam purchased" : n <= 61 ? "Steam use" : n <= 81 ? "Fuels burned (fuel ledger)" : n <= 92 ? "Water" : n <= 102 ? "Industrial gases" : "Energy by process unit (optional; for reporting by stage, not added to the footprint)";
      r.sec = sec;
      var t7 = STEP7_TEXT[n]; if (t7) { if (t7[0]) { r.label = t7[0]; r.lc = []; } if (t7[1]) r.hint = t7[1]; }
      if (n >= 13 && n <= 16) r.slot = "gen"; if (n >= 22 && n <= 25) r.slot = "ppa"; if (n >= 30 && n <= 32) r.slot = "ren";
      if (n >= 44 && n <= 48) r.slot = "boil"; if (n >= 53 && n <= 54) r.slot = "stm"; if (n >= 89 && n <= 90) r.slot = "wat"; if (n >= 101 && n <= 102) r.slot = "gas";
    });
    SPEC.rows.forEach(function (r) {   // step 6: the sub-tables of the Excel sheet (4.9; 4.10 A, B, C; 4.11)
      if (r.s !== "4 Production Input") return;
      if (r.r >= 171 && r.r <= 174) r.sec = "Other greenhouse gases (not in the flare and vent lines)";
      else if (r.r >= 180 && r.r <= 183) r.sec = "Flare and vent";
      else if (r.r >= 187 && r.r <= 193) r.sec = "Waste streams sent to treatment";
      else if (r.r >= 197 && r.r <= 202) r.sec = "Wastewater";
      else if (r.r === 245 || r.r === 246) r.sec = "Carbon balance";
      var t = STEP6_TEXT[r.r]; if (t) { if (t[0]) { r.label = t[0]; r.lc = []; } r.hint = t[1]; }
    });
    if (!SPEC._stepShift) { SPEC._stepShift = 1; SPEC.rows.forEach(function (r) { if (r.step >= 10) r.step += 1; }); }   // step 10 is now Emission factors
    SPEC.rows.forEach(function (r) { if (r.s === "3 Setup" && r.r >= 77 && r.r <= 79) r.sec = "Verification"; });
    SPEC.rows.forEach(function (r) { if (r.s === "3 Setup" && r.in.length === 1) r.in[0].m = true; });   // one-question Setup lines: always show the answer field
    Object.keys(ROWS_BY_STEP).forEach(function (n) { ROWS_BY_STEP[n] = []; });
    SPEC.rows.forEach(function (r) { (ROWS_BY_STEP[r.step] = ROWS_BY_STEP[r.step] || []).push(r); });
    (ROWS_BY_STEP[9] || []).sort(function (a, b) { var k = function (r) { return r.s !== "7 Waste & CCUS" ? 9 : r.r <= 14 ? 0 : r.r >= 86 && r.r <= 93 ? 1 : r.r >= 99 ? 3 : 2; }; return k(a) - k(b) || a.ord - b.ord; });
    [3, 5].forEach(function (n) { (ROWS_BY_STEP[n] || []).sort(function (a, b) { return (a.s === "3 Setup") - (b.s === "3 Setup") || a.ord - b.ord; }); });
    SPEC.rows.forEach(function (r) { if (r.s === "3 Setup" && (r.r === 34 || r.r === 75 || r.r === 76)) r.sec = "Allocation of shared emissions between products"; });
    for (var qr = 12; qr <= 31; qr++) {
      DQX.q456.forEach(function (q) { var k = "8 DQR Assessment!" + q.col + qr; FIELD[k] = { c: k, t: q.o ? "select" : "text", h: q.h.replace(/^Q(\d) · Override \/ own factor only: /, "Q$1 · Own factor: "), o: q.o }; });
      (DQX.compRows[qr + 41] || []).forEach(function (col) { var q = DQX.comp.filter(function (x) { return x.col === col; })[0], k = "8 DQR Assessment!" + col + (qr + 41);
        FIELD[k] = { c: k, t: q.o ? "select" : "text", h: "Compatibility · " + q.h, o: q.o }; });
    }
    if (ETH) ethFactorMap();
    FACTORS.forEach(function (g) { for (var r = g[0]; r <= g[1]; r++) {
      var F = "10 Reference Factors!", lab = TPL.cells[F + "B" + r];
      if (!lab || typeof lab !== "string" || /^=/.test(lab)) continue;
      var row = { fac: true, r: r, step: g[2], label: lab };
      (FAC_BY_STEP[g[2]] = FAC_BY_STEP[g[2]] || []).push(row);
      FIELD[F + "M" + r] = { t: "num", c: F + "M" + r, row: row }; FIELD[F + "N" + r] = { t: "text", c: F + "N" + r, row: row }; FIELD[F + "Q" + r] = { t: "select", c: F + "Q" + r, row: row };
    } });
  }
  /* Data quality sheet: Q4–Q6 per emission source (rows 12–31, cols M–O) and the factor-compatibility checks (rows 53–72). */
  var DQX = {"q456": [{"col": "M", "h": "Q4 · Override / own factor only: underlying data year (or Unknown)", "o": null}, {"col": "N", "h": "Q5 · Override / own factor only: geography it represents", "o": ["Country of the producing site (plant or supplier)", "Same region (multi-country average)", "Global or other", "Unknown"]}, {"col": "O", "h": "Q6 · Override / own factor only: type of factor", "o": ["Supplier-specific PCF (cradle-to-gate)", "Site measurement", "Published database or literature", "Estimate or proxy", "Unknown"]}], "comp": [{"col": "D", "h": "Emissions boundary", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "E", "h": "GWP basis", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "F", "h": "Allocation basis of the factor", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "G", "h": "Concentration (pure / solution)", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "H", "h": "Dry / wet basis", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "I", "h": "LHV / HHV basis", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "J", "h": "Gas reference conditions", "o": ["Consistent", "Inconsistent — documented treatment", "Inconsistent — unresolved", "Unknown", "Not applicable"]}, {"col": "K", "h": "Treatment / note (required for \"documented treatment\")", "o": null}], "compRows": {"53": ["D", "E", "F", "K"], "54": ["D", "E", "F", "K"], "55": ["D", "E", "F", "G", "J", "K"], "56": ["D", "E", "F", "G", "K"], "57": ["D", "E", "I", "J", "K"], "58": ["D", "E", "I", "J", "K"], "59": ["D", "E", "K"], "60": ["D", "E", "K"], "61": ["D", "E", "K"], "62": ["D", "E", "F", "K"], "63": ["D", "E", "K"], "64": ["D", "E", "F", "I", "K"], "65": ["D", "E", "F", "G", "H", "K"], "66": ["D", "E", "F", "G", "H", "K"], "67": ["E", "K"], "68": ["D", "E", "K"], "69": ["D", "E", "F", "J", "K"], "70": ["D", "E", "K"], "71": ["D", "E", "H", "K"], "72": ["D", "E", "K"]}, "q1": "Q1 · Does the factor represent the technology / route actually used?", "q2": "Q2 · How were the activity data obtained?", "q3": "Q3 · Activity data and factor independently verified?", "note": "C · Factor compatibility — checked separately from the DQR (a poor DQR score never makes an incompatible factor acceptable)"};
  function dqFields(row) {   // optional data-quality fields of one emission source (row 12–31)
    var D8 = "8 DQR Assessment!", out = DQX.q456.map(function (q) { return FIELD[D8 + q.col + row]; });
    (DQX.compRows[row + 41] || []).forEach(function (col) { out.push(FIELD[D8 + col + (row + 41)]); });
    return out.filter(Boolean);
  }
  /* Supplier-specific factors (Sheet 10 Override M, source N, boundary Q), shown in the step where the factor is used. */
  var FACTORS = [[5, 16, 3], [20, 28, 3], [232, 238, 3], [32, 91, 7], [95, 117, 8], [121, 133, 4], [137, 154, 4], [158, 170, 4],
    [174, 182, 9], [186, 193, 9], [197, 200, 9], [204, 218, 5], [222, 223, 6], [227, 228, 6]];
  var ETH_SEC = [];   // ethylene: [first row, last row, step, supplier-data?] per Sheet 10 section
  function ethFactorMap() {
    var F = "10 Reference Factors!", hdr = [];
    for (var r = 1; r <= 300; r++) { var b = TPL.cells[F + "B" + r]; if (typeof b === "string" && /^B\.\d+[a-z]?\s/.test(b)) hdr.push({ r: r, t: b }); }
    FACTORS = []; ETH_SEC = [];
    hdr.forEach(function (h, i) {
      var t = h.t.toLowerCase(), end = (hdr[i + 1] ? hdr[i + 1].r : 300) - 1, step =
        /feedstock/.test(t) ? 3 : /transport/.test(t) && !/captured/.test(t) ? 8 : /refrigerant|chemical|catalyst/.test(t) ? 4 : /waste|captured/.test(t) ? 9 :
        /product lower heating/.test(t) ? 5 : /fugitive|other factors/.test(t) ? 6 : 7;
      var supplier = /feedstock|fuel combustion|fuel — cradle|grid|steam|water|gases|transport|chemical|catalyst/.test(t) && !/lower heating|waste/.test(t);
      FACTORS.push([h.r + 2, end, step]); ETH_SEC.push([h.r + 2, end, step, supplier, h.t]);
    });
    LHV_ROW = {};
    var lh = ETH_SEC.filter(function (x) { return /product lower heating/i.test(x[4]); })[0];
    if (lh) for (var q = 115; q <= 129; q++) {
      var m = /MATCH\("([^"]+)"/.exec(String(TPL.cells["4 Production Input!J" + q] || "")); if (!m) continue;
      for (var k = lh[0]; k <= lh[1]; k++) if (TPL.cells[F + "B" + k] === m[1]) { LHV_ROW[q] = k; break; }
    }
  }
  function normName(x) { return String(x || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/\s+—.*$/, "").replace(/\s+/g, " ").trim(); }
  function ethFacByName(name, steps) {   // the Sheet 10 row whose label names this item
    var n = normName(name), F = "10 Reference Factors!"; if (n.length < 3) return null;
    for (var i = 0; i < ETH_SEC.length; i++) { var g = ETH_SEC[i]; if (!g[3] || (steps && steps.indexOf(g[2]) < 0)) continue;
      for (var r = g[0]; r <= g[1]; r++) { var l = normName(TPL.cells[F + "B" + r]); if (l.length >= 3 && (l === n || n.indexOf(l) === 0 || l.indexOf(n) === 0)) return r; } }
    return null;
  }
  var FAC_BY_STEP = {}, BOUNDS = ["Cradle-to-gate", "Cradle-to-gate incl. delivery", "Gate-to-gate", "Combustion / direct only", "Other — see source"];
  function facSet(row) { var k = "10 Reference Factors!M" + row.r; return k in D.inputs && D.inputs[k] !== null && D.inputs[k] !== ""; }
  function factorBlock(n) {
    var list = FAC_BY_STEP[n]; if (!list) return "";
    var open = D.open["fac" + n], mineL = list.filter(facSet), F = "10 Reference Factors!";
    var show = open ? list : mineL, h = '<h3 class="dsec">Supplier-specific emission factors <small>optional</small></h3>';
    h += '<p class="dhint">By default the calculation uses the BEST reference library. If a supplier gave you a verified product carbon footprint (ISO 14067 / TfS / PACT, under 3 years old), enter it here with its source.</p>';
    show.forEach(function (row) {
      var lib = val(F + "L" + row.r), unit = TPL.cells[F + "H" + row.r] || "", st = String(val(F + "P" + row.r) || ""), mine = facSet(row);
      var bad = mine && /MISSING|INCOMPLETE|evidence required/i.test(st);
      h += '<div class="drow' + (bad ? " is-warn" : "") + '"><div class="drow-h"><b>' + esc(row.label) + "</b>" + (bad ? '<span class="lv lv-warn">CHECK</span>' : "") + "</div>" +
        '<p class="dhint">Library value: ' + (typeof lib === "number" ? fmtNum(lib) + " " + esc(unit) : "none for your region") + (bad ? " · " + esc(st) : "") + "</p>" +
        '<div class="dgrid">' + control({ c: F + "M" + row.r, t: "num", h: "Your factor (" + unit + ")" }) + control({ c: F + "Q" + row.r, t: "select", h: "Boundary", o: BOUNDS }) +
        control({ c: F + "N" + row.r, t: "text", h: "Source / evidence" }) + "</div></div>";
    });
    h += '<button type="button" class="dmore" data-open="fac' + n + '">' + (open ? "Show only the factors I changed" : "Use a supplier factor (" + list.length + " available)") + "</button>";
    return h;
  }
  function exampleInputs() {
    var o = {}, re = /^(3 Setup|4 Production Input|5 Energy & Utilities|6 Transport|7 Waste & CCUS|8 DQR Assessment|10 Reference Factors)!/;
    Object.keys(EXM.cells).forEach(function (k) {
      if (!re.test(k)) return;
      var a = EXM.cells[k], b = TPL.cells[k];
      if (JSON.stringify(a) !== JSON.stringify(b)) o[k] = a;
    });
    Object.keys(TPL.cells).forEach(function (k) { if (re.test(k) && !(k in EXM.cells) && TPL.cells[k] !== "" && TPL.cells[k] != null) o[k] = null; });
    return o;
  }


  /* ---------- reading a filled workbook (.xlsx) in the browser: nothing is uploaded anywhere ---------- */
  function unzip(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), i, out = {};
    for (i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) break;
    if (i < 0 || dv.getUint32(i, true) !== 0x06054b50) throw new Error("This is not an Excel (.xlsx) file.");
    var n = dv.getUint16(i + 10, true), p = dv.getUint32(i + 16, true), dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
        el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      var start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      out[name] = { method: method, data: u8.subarray(start, start + csize), crc: dv.getUint32(p + 16, true), usize: dv.getUint32(p + 24, true), csize: csize };
      p += 46 + nl + el + cl;
    }
    return out;
  }
  function entryText(e) {
    if (!e) return Promise.resolve(null);
    if (e.method === 0) return Promise.resolve(new TextDecoder().decode(e.data));
    var ds = new DecompressionStream("deflate-raw");
    return new Response(new Blob([e.data]).stream().pipeThrough(ds)).text();
  }
  function xml(t) { return new DOMParser().parseFromString(t, "application/xml"); }
  function kids(node, tag) { return Array.prototype.filter.call(node.getElementsByTagName("*"), function (x) { return x.localName === tag; }); }
  function readWorkbook(buf) {
    var z = unzip(buf), wanted = {};
    Object.keys(FIELD).forEach(function (c) { var i = c.indexOf("!"); (wanted[c.slice(0, i)] = wanted[c.slice(0, i)] || {})[c.slice(i + 1)] = 1; });
    var D8 = wanted["8 DQR Assessment"] = wanted["8 DQR Assessment"] || {};
    for (var q = 12; q <= 31; q++) ["J", "K", "L", "P"].forEach(function (c) { D8[c + q] = 1; });
    if (!z["xl/workbook.xml"]) return Promise.reject(new Error("This file is not an Excel workbook."));
    return Promise.all([sheetPaths(z), entryText(z["xl/sharedStrings.xml"])]).then(function (a) {
      var sheets = a[0];
      var sst = a[1] ? kids(xml(a[1]), "si").map(function (si) { return kids(si, "t").filter(function (t) { return !t.closest || !t.closest("rPh"); }).map(function (t) { return t.textContent; }).join(""); }) : [];
      if (!sheets["3 Setup"] || !sheets["4 Production Input"] || !sheets["8 Calc Engine"]) throw new Error("This workbook is not the BEST calculator for this product (sheets “3 Setup” and “4 Production Input” not found).");
      var names = Object.keys(wanted).filter(function (n) { return sheets[n] && z[sheets[n]]; });
      return Promise.all(names.map(function (n) { return entryText(z[sheets[n]]); })).then(function (texts) {
        var cells = {}, formulas = {};
        texts.forEach(function (t, i) {
          var n = names[i], want = wanted[n];
          kids(xml(t), "c").forEach(function (c) {
            var r = c.getAttribute("r"); if (!want[r]) return;
            var f = kids(c, "f")[0], v = kids(c, "v")[0], ty = c.getAttribute("t"), val;
            if (f) { formulas[n + "!" + r] = 1; return; }
            if (ty === "inlineStr") val = kids(c, "t").map(function (x) { return x.textContent; }).join("");
            else if (!v) return;
            else if (ty === "s") val = sst[+v.textContent];
            else if (ty === "str" || ty === "e") val = v.textContent;
            else if (ty === "b") val = v.textContent === "1";
            else val = Number(v.textContent);
            if (val !== "" && val != null) cells[n + "!" + r] = val;
          });
        });
        var o = {}, count = 0;
        Object.keys(wanted).forEach(function (n) { Object.keys(wanted[n]).forEach(function (r) {
          var k = n + "!" + r, tv = TPL.cells[k], tplConst = tv != null && tv !== "" && !(typeof tv === "string" && tv.charAt(0) === "=");
          if (k in cells) { count++; if (JSON.stringify(cells[k]) !== JSON.stringify(tv)) o[k] = cells[k]; }
          else if (!formulas[k] && tplConst) o[k] = null;
        }); });
        return { inputs: o, count: count };
      });
    });
  }
  function sheetPaths(z) {
    return Promise.all([entryText(z["xl/workbook.xml"]), entryText(z["xl/_rels/workbook.xml.rels"])]).then(function (a) {
      var rels = {}; kids(xml(a[1]), "Relationship").forEach(function (r) { rels[r.getAttribute("Id")] = r.getAttribute("Target"); });
      var sheets = {}; kids(xml(a[0]), "sheet").forEach(function (sh) {
        var rid = sh.getAttribute("r:id") || sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"), t = rels[rid] || "";
        sheets[sh.getAttribute("name")] = t.charAt(0) === "/" ? t.slice(1) : "xl/" + t.replace(/^\.\//, "");
      });
      return sheets;
    });
  }
  /* ---------- writing the user's data back into the workbook (.xlsx) ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function deflate(u8) {
    if (typeof CompressionStream === "undefined") return Promise.resolve(null);
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer().then(function (b) { return new Uint8Array(b); }).catch(function () { return null; });
  }
  function zip(entries) {   // entries: [{name, method, data(compressed), crc, usize}]
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    entries.forEach(function (e) {
      var nm = enc.encode(e.name), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, e.method, true);
      h.setUint32(14, e.crc, true); h.setUint32(18, e.data.length, true); h.setUint32(22, e.usize, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, e.data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, e.method, true);
      c.setUint32(16, e.crc, true); c.setUint32(20, e.data.length, true); c.setUint32(24, e.usize, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + e.data.length;
    });
    var csz = central.reduce(function (a, b) { return a + b.length; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function colNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
  function colStr(n) { var s = ""; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; } return s; }
  function splitRef(r) { var m = /^([A-Z]+)(\d+)$/.exec(r); return { c: colNum(m[1]), r: +m[2] }; }
  function shiftFormula(f, dr, dc) {   // move relative A1 references (shared-formula expansion)
    return f.split(/("(?:[^"]|"")*")/).map(function (part, i) {
      if (i % 2) return part;
      return part.replace(/(?<![A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g, function (all, d1, col, d2, row) {
        return d1 + (d1 ? col : colStr(colNum(col) + dc)) + d2 + (d2 ? row : String(+row + dr));
      });
    }).join("");
  }
  function writeSheet(text, cells) {
    var doc = xml(text), ns = doc.documentElement.namespaceURI, sd = kids(doc, "sheetData")[0], rows = {};
    kids(sd, "row").forEach(function (r) { rows[+r.getAttribute("r")] = r; });
    function el(tag) { return doc.createElementNS(ns, tag); }
    function rowEl(n) {
      if (rows[n]) return rows[n];
      var r = el("row"); r.setAttribute("r", n);
      var after = Object.keys(rows).map(Number).filter(function (x) { return x > n; }).sort(function (a, b) { return a - b; })[0];
      sd.insertBefore(r, after ? rows[after] : null); rows[n] = r; return r;
    }
    function cellEl(ref) {
      var p = splitRef(ref), r = rowEl(p.r), cs = Array.prototype.filter.call(r.childNodes, function (x) { return x.localName === "c"; });
      for (var i = 0; i < cs.length; i++) {
        var q = splitRef(cs[i].getAttribute("r"));
        if (q.c === p.c) return cs[i];
        if (q.c > p.c) { var c = el("c"); c.setAttribute("r", ref); r.insertBefore(c, cs[i]); return c; }
      }
      var c2 = el("c"); c2.setAttribute("r", ref); r.appendChild(c2); return c2;
    }
    Object.keys(cells).forEach(function (ref) {
      var c = cellEl(ref), v = cells[ref], f = kids(c, "f")[0];
      if (f && f.getAttribute("t") === "shared" && f.getAttribute("ref")) {   // this cell carries a shared formula: write it out in its dependents
        var si = f.getAttribute("si"), m = splitRef(ref), text = f.textContent;
        kids(sd, "f").forEach(function (g) {
          if (g === f || g.getAttribute("t") !== "shared" || g.getAttribute("si") !== si) return;
          var q = splitRef(g.parentNode.getAttribute("r"));
          g.textContent = shiftFormula(text, q.r - m.r, q.c - m.c); g.removeAttribute("t"); g.removeAttribute("si");
        });
      }
      Array.prototype.slice.call(c.childNodes).forEach(function (x) { c.removeChild(x); });
      c.removeAttribute("t");
      if (v === null || v === undefined || v === "") return;
      if (typeof v === "number") { var vv = el("v"); vv.textContent = String(v); c.appendChild(vv); }
      else if (typeof v === "boolean") { c.setAttribute("t", "b"); var vb = el("v"); vb.textContent = v ? "1" : "0"; c.appendChild(vb); }
      else { c.setAttribute("t", "inlineStr"); var is = el("is"), t = el("t"); t.setAttribute("xml:space", "preserve"); t.textContent = String(v); is.appendChild(t); c.appendChild(is); }
    });
    return new XMLSerializer().serializeToString(doc);
  }
  var TPLXLSX = null;
  function templateBytes() {   // the blank PE workbook, shipped base64-encoded (the viewer serves no .xlsx files)
    return fetch(CFG.xlsx).then(function (r) { if (!r.ok) throw new Error("template not found"); return r.text(); }).then(function (t) {
      var bin = atob(t.trim()), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer;
    });
  }
  function buildWorkbook(inputs) {
    TPLXLSX = TPLXLSX || templateBytes();
    return TPLXLSX.then(function (buf) {
      var z = unzip(buf.slice(0)), changed = {}, bySheet = {};
      Object.keys(inputs).forEach(function (k) { var i = k.indexOf("!"); (bySheet[k.slice(0, i)] = bySheet[k.slice(0, i)] || {})[k.slice(i + 1)] = inputs[k]; });
      return sheetPaths(z).then(function (paths) {
        // every sheet: write the inputs, and drop the stale cached results of formulas so any spreadsheet app recalculates them
        return Promise.all(Object.keys(paths).filter(function (n) { return z[paths[n]]; }).map(function (n) {
          return entryText(z[paths[n]]).then(function (t) {
            if (bySheet[n]) t = writeSheet(t, bySheet[n]);
            changed[paths[n]] = t.replace(/<c ([^>]*?)>(<f\b(?:[^>]*\/>|[^>]*>[^<]*<\/f>))<v>[^<]*<\/v><\/c>/g, function (m, at, f) { return "<c " + at.replace(/\s*\bt="[^"]*"/, "") + ">" + f + "</c>"; });
          });
        }));
      }).then(function () {
        return Promise.all([entryText(z["xl/workbook.xml"]), entryText(z["xl/_rels/workbook.xml.rels"]), entryText(z["[Content_Types].xml"])]);
      }).then(function (a) {
        changed["xl/workbook.xml"] = /<calcPr\b/.test(a[0]) ? a[0].replace(/<calcPr\b([^>]*?)(\/?)>/, function (m, at, sl) { return "<calcPr" + at.replace(/\s*fullCalcOnLoad="[^"]*"/, "") + ' fullCalcOnLoad="1"' + sl + ">"; })
          : a[0].replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>');
        changed["xl/_rels/workbook.xml.rels"] = a[1].replace(/<Relationship\b[^>]*calcChain[^>]*\/>/g, "");
        changed["[Content_Types].xml"] = a[2].replace(/<Override\b[^>]*calcChain[^>]*\/>/g, "");
        delete z["xl/calcChain.xml"];
        var enc = new TextEncoder();
        return Promise.all(Object.keys(z).map(function (name) {
          if (!(name in changed)) { var e = z[name]; return { name: name, method: e.method, data: e.data, crc: e.crc, usize: e.usize }; }
          var raw = enc.encode(changed[name]);
          return deflate(raw).then(function (d) { return { name: name, method: d ? 8 : 0, data: d || raw, crc: crc32(raw), usize: raw.length }; });
        }));
      }).then(zip);
    });
  }
  function saveXlsx(blank, example) {
    if (example) { var nm = "BEST_PE_PCF_Template_prefilled.xlsx"; D.notice = { kind: "info", text: "Preparing the filled example…" }; paint();
      Promise.all([buildWorkbook(exampleInputs()), DL]).then(function (a) { if (!a[1]) throw new Error("saving files is not available in this view"); return a[0].arrayBuffer().then(function (b) { return a[1].save({ filename: nm, data: new Uint8Array(b) }); }); })
        .then(function () { D.notice = { kind: "ok", text: "Saved “" + nm + "”: the template pre-filled with the BEST reference plant. Replace its values with your plant's data, then upload it here." }; paint(); })
        .catch(function (e) { D.notice = { kind: "err", text: "Not saved: " + (e && e.message || e) + "." }; paint(); });
      return; }
    var name = blank ? "BEST_PE_PCF_Template.xlsx" : "BEST_PE_PCF_" + String(cur("3 Setup!C6") || "my plant").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "_").slice(0, 40) + ".xlsx";
    D.notice = { kind: "info", text: blank ? "Preparing the blank template…" : "Writing your data into the BEST workbook…" }; paint();
    var built = blank ? templateBytes().then(function (b) { return new Blob([b]); }) : buildWorkbook(D.inputs);
    Promise.all([built, DL]).then(function (a) {
      if (!a[1]) throw new Error("saving files is not available in this view");
      return a[0].arrayBuffer().then(function (b) { return a[1].save({ filename: name, data: new Uint8Array(b) }); });
    }).then(function () {
      D.notice = { kind: "ok", text: blank ? "Blank template saved: fill the yellow cells, then open it here." : "Saved “" + name + "”. It opens in Excel with all your entries; Excel recalculates on opening. You can open it here again later." };
      paint();
    }).catch(function (e) { D.notice = { kind: "err", text: "Not saved: " + (e && e.message || e) + "." }; paint(); });
  }
  var STANDALONE = !(window.claude && window.claude.use);   // hosted on its own website (GitHub Pages): plain browser downloads, no Claude services
  function browserSave(o) {
    var url = URL.createObjectURL(new Blob([o.data], { type: o.type || "application/octet-stream" })), a = document.createElement("a");
    a.href = url; a.download = o.filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return Promise.resolve();
  }
  var DL = !STANDALONE ? window.claude.use("downloads").catch(function () { return null; }) : Promise.resolve({ save: browserSave });
  DL.then(function (d) { HAS_DL = !!d && !!CFG.xlsx; if (isActive()) paint(); });
  var HAS_DL = false;

  /* ---------- sending the result to the BEST benchmark (only what the panel lists) ---------- */
  var SUB = { db: null, uid: null, doc: null, busy: false, err: "" };
  if (window.claude && window.claude.use) Promise.all([window.claude.use("db"), window.claude.use("user")]).then(function (a) {
    if (!a[0] || !a[1]) return null;
    return a[1].id().then(function (id) {
      if (!id) return;
      SUB.db = a[0]; SUB.uid = id;
      SUB.db.doc("submissions/" + id).onSnapshot(function (snap) { SUB.doc = snap.exists ? snap.data() : null; if (D.step === LAST) paint(); }, function () {});
    });
  }).catch(function () {});
  function submission() {
    var q = RES.quality;
    return { product: CFG.product, grade: grade(), route: String(cur("3 Setup!C17") || ""), country: String(cur("3 Setup!C7") || ""), city: String(cur("3 Setup!C8") || ""),
      year: cur("3 Setup!C9") == null ? "" : String(cur("3 Setup!C9")), lat: D.lat === "" ? null : +D.lat, lon: D.lon === "" ? null : +D.lon,
      pcf: Math.round(RES.pcf * 10000) / 10000, unit: "t CO2e / t", dqr: typeof q.overall === "number" ? Math.round(q.overall * 100) / 100 : null,
      dqrClass: q.cls || "", status: RES.status, method: "BEST PE V3", example: D.inputs["3 Setup!C46"] === "Example case" };
  }
  function submitPanel() {
    if (!RES) return "";
    var s = submission(), rows = [["Product", s.grade + " — " + s.route], ["Country", s.country || "—"], ["City / site", s.city || "—"], ["Reporting year", s.year || "—"],
      ["Coordinates", s.lat != null && s.lon != null ? s.lat + ", " + s.lon : "— (add them in step 1)"], ["PCF", s.pcf.toFixed(3) + " t CO₂e / t"], ["Data quality (DQR)", s.dqr != null ? s.dqr.toFixed(2) + " · " + s.dqrClass : "—"]];
    var h = '<div class="card panel" id="d-submit"><h2>Share your result with the BEST benchmark</h2><p class="sub">Only the values below are sent. Your plant data, the facility name and your workbook stay with you.</p>' +
      '<table class="ref"><tbody>' + rows.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") + "</tbody></table>";
    if (STANDALONE) return h.replace("Share your result with the BEST benchmark", "Your result for the BEST benchmark").replace("Only the values below are sent.", "Online submission is not open yet. Download these values and send them to the BEST team.") +
      (s.example ? '<p class="note" style="margin:10px 0 0">This is the worked example: use your own data to get a result to share.</p></div>' : '<div style="margin-top:10px"><button type="button" class="btn btn-primary" id="d-dlres">Download my result (.csv)</button></div></div>');
    if (!SUB.db) return h + '<p class="note" style="margin:10px 0 0">Sending is not available in this view (it needs you to be signed in on the BEST page).</p></div>';
    var preLeft = Object.keys(D.pre || {}).length, preId = D.pre && (D.pre["3 Setup!C7"] || D.pre["3 Setup!C8"] || D.pre["3 Setup!C6"]);
    var missing = !s.country || !s.city || s.lat == null || s.lon == null || isNaN(s.lat) || isNaN(s.lon) || preId;
    if (preLeft) h += '<p class="dnotice pre" style="margin:12px 0 0">' + preLeft + " pre-filled value" + (preLeft > 1 ? "s" : "") + " from the reference plant are still unchanged." + (preId ? " Replace the facility name, country and city in step 1 before sending." : " Send only if they really apply to your plant.") + "</p>";
    if (SUB.doc) h += '<p class="dnotice ok" style="margin:12px 0 0">Sent on ' + esc(String(SUB.doc.sentAt || "").slice(0, 10)) + ": " + esc(Number(SUB.doc.pcf).toFixed(3)) + " t CO₂e / t " + esc(SUB.doc.grade || "") + ". Sending again replaces it.</p>";
    if (s.example) h += '<p class="note" style="margin:10px 0 0">This is the worked example: it cannot be sent.</p></div>';
    else h += '<label class="dconsent"><input type="checkbox" id="d-consent"> I agree that BEST stores these values and uses them, without the facility name, in the benchmark.</label>' +
      (missing ? '<p class="note" style="margin:6px 0 0">Add country, city and the plant coordinates in step 1 first.</p>' : "") +
      (SUB.err ? '<p class="dnotice err" style="margin:8px 0 0">' + esc(SUB.err) + "</p>" : "") +
      '<div style="margin-top:10px"><button type="button" class="btn btn-primary" id="d-send"' + (missing || SUB.busy ? " disabled" : "") + ">" + (SUB.busy ? "Sending…" : SUB.doc ? "Send again" : "Send to BEST") + "</button></div></div>";
    return h;
  }
  function send() {
    var box = document.getElementById("d-consent");
    if (!box || !box.checked) { SUB.err = "Please tick the agreement first."; paint(); return; }
    var data = submission(); data.sentAt = new Date().toISOString(); data.consent = true;
    SUB.busy = true; SUB.err = ""; paint();
    SUB.db.doc("submissions/" + SUB.uid).set(data).then(function () { SUB.doc = data; }).catch(function (e) {
      SUB.err = e && e.code === "invalid_argument" ? "Your access to this page does not allow sending. Ask BEST for contributor access." : "Could not send right now (" + (e && e.code || "error") + "). Try again in a moment.";
    }).then(function () { SUB.busy = false; paint(); });
  }

  function loadFile(file) {
    D.notice = { kind: "info", text: "Reading " + file.name + "…" }; paint();
    file.arrayBuffer().then(readWorkbook).then(function (r) {
      D.inputs = r.inputs; D.started = true; D.max = LAST; D.step = 1; D.slots = {}; D.open = {}; D.pre = {}; D.prefilled = false;
      D.notice = { kind: "ok", text: "Loaded " + r.count + " filled cells from “" + file.name + "”. Review each step; the sidebar shows where something needs fixing." };
      save(); recalc(true); paint();
    }).catch(function (e) { D.notice = { kind: "err", text: "Could not read “" + file.name + "”: " + e.message }; paint(); });
  }

  /* ---------- pre-fill from the China HDPE gas-phase data (a starting point the user then checks) ---------- */
  var PRE_ROUTE = ETH ? "Ethane steam cracking" : "HDPE — Gas Phase Process";
  var PRE_NAME = ETH ? "US Gulf Coast ethane cracker" : "China HDPE gas-phase plant", PRE_SHORT = ETH ? "US ethane cracker" : "China HDPE plant";
  var PRE_SKIP = /^3 Setup!C(9|10|11|12|13|46)$/;   // contact, dates and data mode stay the user's
  var PRE_ID = { "3 Setup!C6": "Your facility name (replace)", "3 Setup!C25": ETH ? "Reference ethylene specification / CoA (replace with yours)" : "Reference grade CoA (replace with your CoA number)" };
  function preText(k, v) {   // the notes say "example": keep what they describe, say where they come from
    if (PRE_ID[k]) return PRE_ID[k];
    var t = String(v).replace(/\s*[—–-]?\s*\(?\b(example case|example values?|example|illustrative)\b\)?/gi, "").replace(/\s*[—–-]\s*$/, "").trim();
    return (t ? t + " — " : "") + "BEST reference data (" + PRE_SHORT + "), replace with your source";
  }
  function prefill() {
    var ex = exampleInputs(), n = 0; D.pre = {};
    ex["3 Setup!C6"] = ex["3 Setup!C6"] || "x";
    Object.keys(ex).forEach(function (k) {
      if (PRE_SKIP.test(k) || (k in D.inputs && !(D.auto && D.auto[k]))) return;          // never overwrite what the user typed (automatic "No" answers may be replaced)
      if (D.auto) delete D.auto[k];
      var v = ex[k];
      if (typeof v === "string" && /example|illustrative/i.test(v)) v = preText(k, v);
      D.inputs[k] = v; if (v !== null) { D.pre[k] = 1; n++; }
    });
    D.inputs["3 Setup!C46"] = "User data"; D.prefilled = true;
    D.notice = { kind: "ok", text: n + " values pre-filled from the BEST reference data (" + PRE_NAME + "), including placeholder names and sources so nothing blocks. They are marked “pre-filled”: replace each one with your plant's data. Fields left empty in the reference data stay empty." };
  }
  function unprefill() {
    Object.keys(D.pre || {}).forEach(function (k) { delete D.inputs[k]; });
    D.pre = {}; D.prefilled = false; D.notice = { kind: "ok", text: "Pre-filled values removed; your own entries are kept." };
  }
  function prefillBanner(n) {   // shown at the top of every input step of the online form
    if (n < 1 || n > 9) return "";
    var route = cur("3 Setup!C17");
    if (cur("3 Setup!C46") === "Example case") return "";
    if (D.prefilled) return '<div class="dnotice pre"><span>Fields marked <i class="dpre">pre-filled</i> come from the BEST reference data (' + PRE_NAME + '). Replace them with your own figures.</span><button type="button" class="linkbtn" id="d-unpre">Remove pre-filled values</button></div>';
    if (!route || route === PRE_ROUTE) return '<div class="dnotice pre pretop"><span><b>Start from the BEST reference plant?</b> Pre-fill the whole form with the data of a reference ' + PRE_NAME + ' (' + PRE_ROUTE + '): quantities, energy, waste and factors. Then change what differs at your plant. Names and sources get clearly marked placeholders; what you have typed is kept.</span><button type="button" class="btn btn-primary" id="d-pre">Pre-fill the form</button></div>';
    return n <= 2 ? '<p class="note" style="margin:0 0 8px">Reference data to pre-fill the form exists so far only for ' + PRE_ROUTE + ' (' + PRE_NAME + ').</p>' : "";
  }


  /* ---------- engine ---------- */
  function recalc(now) {
    clearTimeout(timer);
    timer = setTimeout(run, now ? 0 : 250);
    busy = true; paintStrip();
  }
  function useDefaults() {   // Yes / No only: an unanswered item (no quantity either) is recorded as "No" / "Not used"
    if (!SPEC || !D.started) return;
    SPEC.rows.forEach(function (r) {
      var u = useField(r); if (!u || r.slot) return;
      if (u.c in D.inputs && D.inputs[u.c] !== null && D.inputs[u.c] !== "") return;
      var tv = TPL.cells[u.c]; if (tv != null && tv !== "" && !(u.c in D.inputs)) return;   // the template already has an answer
      var q = qtyField(r), qv = q ? (q.c in D.inputs ? D.inputs[q.c] : TPL.cells[q.c]) : null;
      if (qv != null && qv !== "" && qv !== 0) return;   // a quantity without an answer: let the workbook ask
      D.inputs[u.c] = (u.o || []).indexOf("Not used") >= 0 ? "Not used" : "No";
      D.auto = D.auto || {}; D.auto[u.c] = 1;   // set by the tool, not typed: pre-fill may replace it
    });
  }
  function run() {
    if (!TPL) return;
    useDefaults();
    var cells = Object.assign({}, TPL.cells);
    Object.keys(D.inputs).forEach(function (k) { var v = D.inputs[k]; if (v === null) delete cells[k]; else cells[k] = v; });
    try {
      WB = new window.BestEngine.Workbook({ sheets: TPL.sheets, names: TPL.names, arrays: TPL.arrays, cells: cells });
      var pcf = WB.get("8 Calc Engine!F70"), status = String(WB.get("8 Calc Engine!F177") || "");
      RES = (typeof pcf === "number" && /READY|PROVISIONAL/.test(status)) ? UI.buildResult(WB, grade(), EXAMPLE_PCF) : null;
      ERR = RES ? null : status;
    } catch (e) { WB = null; RES = null; ERR = "Calculation error: " + e.message; }
    busy = false;
    paint();
  }
  function val(cell) { if (!WB) return undefined; try { var v = WB.get(cell); return (v && v.err) ? v.err : v; } catch (e) { return undefined; } }
  function grade() { if (ETH) return "Ethylene"; var r = String(val("3 Setup!C17") || ""); var m = /^(LDPE|LLDPE|HDPE)/.exec(r); return m ? m[1] : "HDPE"; }


  /* ---------- plain language: the workbook's messages cite sheets and cells; the form speaks in steps and field names ---------- */
  var SHEET_STEP = { "5": 7, "6": 8, "7": 9, "8": 11, "8a": 11, "9": 12 };
  var FAC_STEP = { 1: 3, 2: 3, 20: 3, 3: 7, 4: 7, 5: 7, 6: 7, 7: 7, 8: 7, 9: 7, 10: 8, 11: 4, 12: 4, 13: 4, 14: 9, 15: 9, 16: 9, 17: 5, 18: 6, 19: 6 };
  var SEC_STEP = null;
  function stepName(n) { return "step " + n + " (" + STEPS[n - 1].t + ")"; }
  function secStep(sec) {   // "4.2" → the step whose lines come from that section of Production Input
    if (!SEC_STEP) { SEC_STEP = {}; SPEC.rows.forEach(function (r) { var m = r.s === "4 Production Input" && /^(\d+\.\d+)/.exec(r.sec || ""); if (m && !SEC_STEP[m[1]]) SEC_STEP[m[1]] = r.step; }); }
    return SEC_STEP[sec];
  }
  var COLHEAD = {};
  function heading(sheet, col, row) {
    var f = row ? FIELD[sheet + "!" + col + row] : null;
    if (!f) {   // no line given: the column's heading on any line of that sheet
      var k = sheet + "!" + col;
      if (!(k in COLHEAD)) { COLHEAD[k] = null; Object.keys(FIELD).some(function (c) { var m = /^(.*)!([A-Z]+)\d+$/.exec(c); if (m && m[1] === sheet && m[2] === col && FIELD[c].h) { COLHEAD[k] = FIELD[c]; return true; } }); }
      f = COLHEAD[k];
    }
    if (f && f.h) return "“" + f.h.split(" (")[0].replace(/\s*—.*$/, "") + "”";   // short field name, no workbook references
    if (f && f.row) return "“" + String(f.row.label || "").split(" (")[0] + "”";
    return null;
  }
  function human(t, row) {
    if (!t) return t;
    var sheet = row ? row.s : "4 Production Input", rnum = row ? row.r : null;
    t = String(t);
    t = t.replace(/factor missing: supplier PCF[^"]*$/, function (m) {   // plain wording for a missing emission factor
      return "no emission factor in the library for this item. Add your supplier PCF in step 10, or enter a " + (/proxy/.test(m) ? "proxy" : "screening") + " factor with its source on this line" + (/cut-off/.test(m) ? ", or mark it as cut-off if it is below 1 % of emissions." : " (catalysts cannot be cut off).");
    });
    t = t.replace(/ if Sheet 10 B\.\d+ has none/g, "").replace(/;\s*source in [A-Z]+\)/g, ")");
    // methodology references (BEST PE sections, annexes, equation numbers) are for verifiers: they move into the hover note
    t = t.replace(/\s*\((?=[^()]*\b(?:Annex [A-Z]|BEST PE (?:Section|Annex|Table|§)))[^()]*\)/g, "").replace(/,\s*BEST PE (?:Section|Annex|§)\s*[A-Z]?[\d.]*\d[a-z]?/g, "")
      .replace(/\s*[—–-]\s*BEST PE (?:Section|Annex|§)\s*[A-Z]?[\d.]*\d[a-z]?/g, "").replace(/\s*\((?:Eq\.?|Equation)\s*\d+[a-z]?\)/g, "")
      .replace(/\(BEST PE (?:Section|Annex)\s*[A-Z]?[\d.]*\d[a-z]?\s*[:;]\s*/g, "(").replace(/BEST PE (?:Section|Annex|§)\s*[A-Z]?[\d.]*\d[a-z]?/g, "the BEST method");
    t = t.replace(/\s*\((?:rows?|lines?) \d+(?:\s*[–-]\s*\d+)?(?: and \d+[–-]\d+)?(?: of [^)]*)?\)/g, "");
    t = t.replace(/\(enter prices on Sheet 4 Section 4\.7, cols U–V\)/g, "(enter the selling price of each product in step 5)");
    t = t.replace(/\s*\(Sheet 10 B\.\d+\)/g, "").replace(/Sheet 10 B\.\d+ — /g, "");
    t = t.replace(/(?:factor )?on Sheet 10 '([^']*)'/g, "factor “$1” in the BEST factor library");
    t = t.replace(/Sheet 10 (?:Section )?B\.(\d+)(?:\s*col(?:umn)? [A-Z]+)?/g, "the BEST factor library (step 10)");
    t = t.replace(/Sheet 10( sources)?/g, function (m, src) { return src ? "the supplier-factor sources (step 10)" : "the BEST factor library (step 10)"; });
    t = t.replace(/(?:on |in )?Sheet 4 Section (\d+\.\d+)( [A-Z]\b)?/g, function (m, sec) { var n = secStep(sec); return n ? "in " + stepName(n) : "in steps 3–6"; });
    t = t.replace(/(?:on |in )?Sheet 4 (?:F17 and F115)/g, "in steps 3 and 5 (ethylene quantity and polyethylene produced)");
    t = t.replace(/Status columns of Sheets 4–7/g, "the lines marked WARN in steps 3–9");
    t = t.replace(/Sheet 4 col R \(Status\)|see (?:the )?Status columns?/g, "see the lines marked BLOCK");
    t = t.replace(/(?:on |in )?Sheet (8a|5|6|7|8|9|12)\b(?: section [A-Z]| Status columns| col [A-Z]+)?/g, function (m, n) { return n === "12" ? "in the verification section (step " + DQ_STEP + ")" : "in " + stepName(SHEET_STEP[n]); });
    t = t.replace(/(?:on |in )?Sheet 4\b/g, "in steps 3–6");
    t = t.replace(/ on (?:Production Input|Energy & Utilities)\b/g, "");
    t = t.replace(/Calc Engine section [A-Z](?:–[A-Z])?|Calc Engine sections [A-Z]–[A-Z]/g, "the calculation");
    t = t.replace(/(?:on |in )?Setup C(\d+)(?:\s*[–-]\s*C?\d+)?(?:,\s*C\d+)*/g, function (m, c) { return "in " + stepName(SETUP_STEP(+c)); });
    t = t.replace(/ on Setup\b/g, "");
    t = t.replace(/\b(in|on|see) C(\d{1,3})\b/g, function (m, w, r) { var h = heading("3 Setup", "C", r); return h ? w + " " + h : m; });
    t = t.replace(/\((?:col(?:umn)?s?\s+)([A-Z]{1,2})(?:\s*[–-]\s*([A-Z]{1,2}))?\)/g, function (m, a, b) { var h = heading(sheet, a, rnum); return h && !b ? "(" + h + ")" : ""; });
    t = t.replace(/\bcols? ([A-Z]{1,2})(?:\s*[–-]\s*([A-Z]{1,2}))?\b/g, function (m, a, b) { var h = heading(sheet, a, rnum), h2 = b ? heading(sheet, b, rnum) : null; return h ? h + (h2 ? " and " + h2 : "") : "the matching fields"; });
    t = t.replace(/\(([A-Z]{1,2})(\d{1,3})\)/g, function (m, c, r) { var h = heading(sheet, c, r); return h ? "(" + h + ")" : m; });
    t = t.replace(/;?\s*it is checked by register [A-Z]+\d+(?:\/[A-Z]+\d+)*/g, "");
    t = t.replace(/\b(source|evidence|reason) in ([A-Z]{1,2})\b/g, function (m, w, c) { var h = heading(sheet, c, rnum); return h ? w + " in " + h : w + " in the source field"; });
    t = t.replace(/\b(?:in |on )?[A-Z]{1,2}\d{1,3}:[A-Z]{1,2}\d{1,3}\b/g, "in the lines above");
    t = t.replace(/\s{2,}/g, " ").replace(/\(\s*\)/g, "").trim();
    return t;
  }

  /* ---------- visibility & status ---------- */
  function shown(r) {
    // "Other output (specify)" (row 123) duplicates the "Other sold stream" lines and has no name or carbon-fraction cell: kept only if it already holds data
    if (!ETH && r.s === "4 Production Input" && r.r === 123 && !filled(r)) return false;
    if (r.s === "4 Production Input" && r.r === 202 && !filled(r) && String(cur("4 Production Input!G201") || "") !== "t COD") return false;
    if (r.s === "4 Production Input" && r.r === 245 && !filled(r)) { var cl = val("4 Production Input!F244"); if (!(typeof cl === "number" && Math.abs(cl) > 0.02)) return false; }
    if (r.s === "4 Production Input" && r.r === 199) return false;
    if (r.s === "3 Setup" && r.r === 69 && !filled(r)) { var part = [64, 65, 66, 67].some(function (k) { var v = String(cur("3 Setup!C" + k) || ""); return v && !/^Full/.test(v); }); if (!part) return false; }
    if (r.s === "5 Energy & Utilities" && r.r === 81) return false;
    if (r.s === "7 Waste & CCUS") {
      var wq = function (n) { var v = val("7 Waste & CCUS!D" + n); return typeof v === "number" && v > 0; };
      if (r.r >= 7 && r.r <= 14 && !wq(r.r) && !filled(r)) return false;   // no quantity of this waste in step 6: nothing to treat
      if (r.r >= 86 && r.r <= 93 && (!wq(r.r - 79) || r.r === 93) && !filled(r)) return false;   // WW (row 93) has no contractor factor
      if (r.r >= 99 && r.r <= 102 && !/^Yes/.test(String(cur("7 Waste & CCUS!G23") || "")) && !filled(r)) return false;
    }
    if (r.s === "6 Transport" && r.r >= 9 && r.r <= 23 && /^No/.test(String(cur("6 Transport!F6") || "")) && !filled(r)) return false;   // retired check
    if (r.s === "5 Energy & Utilities" && r.r === 10 && !filled(r)) { var gm = cur("10 Reference Factors!M66"); if (gm == null || gm === "") return false; }
    if (r.s === "5 Energy & Utilities" && r.r === 18 && !filled(r)) { var chp = false; [13, 14, 15, 16, 44, 45, 46, 47, 48].forEach(function (k) { if (/CHP|HRSG|Combined/.test(String(cur("5 Energy & Utilities!C" + k) || ""))) chp = true; }); if (!chp) return false; }   // density: calculated, nothing to enter
    if (r.s === "3 Setup" && r.r === 76) { var e = String(cur("3 Setup!C75") || ""); if (!e || /^Prices/.test(e)) return false; }
    if (ETH && r.s === "4 Production Input" && (r.r === 40 || r.r === 41)) { var qo = cur("4 Production Input!F" + (r.r - 14)); if (!(Number(qo) > 0) && !filled(r)) return false; }
    else if (r.s === "4 Production Input" && (r.r === 40 || r.r === 41)) {   // substance declarations follow the lines they describe
      var on = function (n) { var a = val("4 Production Input!C" + n); return !(a === 0 || a === "0"); };
      if (r.r === 40 ? !on(27) : !(on(25) || on(26))) return false;
    }
    if (r.appl) { var a = val(r.appl); if (a === 0 || a === "0") return false; }
    if (r["if"]) {
      if (r["if"][0] === "hide") return false;
      if (!new RegExp(r["if"][1]).test(String(cur(r["if"][0]) || ""))) return false;
    }
    if (r.need) { var q = val(r.need); if (!(typeof q === "number" && q > 0) && !filled(r)) return false; }
    return true;
  }
  function cur(cell) { return (cell in D.inputs) ? D.inputs[cell] : val(cell); }
  function filled(r) { return r.in.some(function (f) { return f.c in D.inputs && D.inputs[f.c] !== null && D.inputs[f.c] !== ""; }); }
  function slotGroup(slot) { return SPEC.rows.filter(function (x) { return x.slot === slot; }); }
  function slotShown(slot) {
    var g = slotGroup(slot), nFilled = 0;
    g.forEach(function (x, i) { if (filled(x) || (x.lc.length && x.s !== "6 Transport" && String(val(x.lc[0]) || "").trim())) nFilled = i + 1; });
    return Math.min(g.length, Math.max(nFilled, slotBase(slot)));
  }
  function removeSlotRow(key) {   // empty the line and move the following "Other" lines up, as deleting a row in Excel
    var r = SPEC.rows.filter(function (x) { return x.s + "!" + x.r === key; })[0]; if (!r) return;
    var g = slotGroup(r.slot), i = g.indexOf(r), cols = function (x) { var o = {}; x.in.forEach(function (f) { o[colOf(f)] = f.c; }); return o; };
    for (var j = i; j < g.length; j++) {
      var here = cols(g[j]), next = j + 1 < g.length ? cols(g[j + 1]) : {};
      Object.keys(here).forEach(function (c) {
        var src = next[c];
        if (src && src in D.inputs) D.inputs[here[c]] = D.inputs[src]; else delete D.inputs[here[c]];
        if (D.pre) delete D.pre[here[c]];
      });
    }
    D.slots[r.slot] = Math.max(ZERO_SLOT[r.slot] ? 0 : 1, slotShown(r.slot) - 1);
  }
  /* groups that start with no line shown (an "Add …" button only) */
  var ZERO_SLOT = { ghg: "Add a greenhouse gas", "4 Production Input:183": "Add a flare or vent stream", gen: "Add a generator", ppa: "Add a contract or certificate", ren: "Add a solar / wind source",
    boil: "Add a boiler", wat: "Add a water stream", gas: "Add a gas" };
  function slotBase(slot) { return (slot in D.slots) ? D.slots[slot] : (ZERO_SLOT[slot] ? 0 : 1); }
  function slotRows(rows) {   // in a group of repeated rows, show filled ones + the number the user opened
    var groups = {}, out = [];
    rows.forEach(function (r) { if (r.slot) (groups[r.slot] = groups[r.slot] || []).push(r); });
    rows.forEach(function (r) {
      if (!r.slot) { out.push(r); return; }
      var g = groups[r.slot]; if (g._done) return; g._done = true;
      var nFilled = 0; g.forEach(function (x, i) { if (filled(x) || (x.lc.length && x.s !== "6 Transport" && String(val(x.lc[0]) || "").trim())) nFilled = i + 1; });
      var want = Math.min(g.length, Math.max(nFilled, slotBase(r.slot)));
      g.slice(0, want).forEach(function (x) { out.push(x); });
      if (want < g.length) out.push({ addSlot: r.slot, label: ZERO_SLOT[r.slot] || "Add another", left: g.length - want, sec: r.sec });
    });
    Object.keys(groups).forEach(function (k) { delete groups[k]._done; });
    return out;
  }
  function rowStatus(r) {
    var w = null;
    (r.st || []).forEach(function (c) {
      var v = String(val(c) || "");
      if (/^BLOCK/.test(v)) w = { lv: "BLOCK", m: human(v, r) };
      else if (/^WARN/.test(v) && !w) w = { lv: "WARN", m: human(v, r) };
    });
    return w;
  }
  function stepIssues(n) {
    var out = [];
    if (!WB) return out;
    (ROWS_BY_STEP[n] || []).forEach(function (r) { if (shown(r)) { var s = rowStatus(r); if (s) out.push({ lv: s.lv, m: s.m, row: r }); } });
    (CHECKS_BY_STEP[n] || []).forEach(function (c) {
      c.st.forEach(function (cell) { var v = String(val(cell) || ""); if (/^BLOCK/.test(v)) out.push({ lv: "BLOCK", m: human(c.label + ": " + v), row: near(n, c.s, c.r) }); });
    });
    globalIssues().forEach(function (g) {
      if (g.step !== n) return;
      var w = /Setup C(\d+)/.exec(g.where || "");
      if (w) { g.row = near(n, "3 Setup", +w[1]); if (FIELD["3 Setup!C" + w[1]]) g.cell = "3 Setup!C" + w[1]; }
      out.push(g);
    });
    out.forEach(function (i) {   // say WHICH feeds carry a biogenic fraction when Setup says "No"
      if (!/biogenic fractions entered but Setup says No/.test(i.m) || /Step 3:/.test(i.m)) return;
      var names = [];
      for (var r = 17; r <= 27; r++) { var f = val("4 Production Input!H" + r); if (typeof f === "number" && f > 0) names.push(String(val("4 Production Input!B" + r) || "feed row " + r).split(" (")[0] + " = " + f); }
      if (names.length) i.m += ". Step 3: " + names.join(", ") + ". Either set these to 0 (Feedstocks → Details → Biogenic fraction) or answer Yes and give the certificate.";
    });
    out.forEach(function (i) {
      if (!/No example values left in user data/.test(i.m) || i.fix) return;
      var ks = exampleCells(); i.fix = "examples";
      i.m = "Some fields still contain notes from the worked example (" + ks.length + "): " + ks.map(function (k) { var f = FIELD[k]; return f.row && f.row.label ? f.row.label.split(" (")[0] : k; })
        .filter(function (x, j, a) { return a.indexOf(x) === j; }).slice(0, 6).join(", ") + (ks.length > 6 ? "…" : "") + ". In “your own data” mode every example note must be replaced with your own source.";
    });
    var seen = {};   // the workbook often reports one problem twice (row status + summary check)
    return out.filter(function (i) { var k = i.lv + (i.row ? i.row.s + i.row.r : "") + i.m.replace(/^.*?:\s*/, "").slice(0, 60); if (seen[k]) return false; seen[k] = 1; return true; });
  }
  function exampleCells() {   // the workbook counts text containing "example value" / "illustrative" as leftover example data
    return Object.keys(FIELD).filter(function (k) { var v = cur(k); return typeof v === "string" && /illustrative|example value/i.test(v); });
  }
  function near(n, sheet, r) {   // the visible line of this step closest above (else below) a workbook row
    var rows = (ROWS_BY_STEP[n] || []).filter(function (x) { return x.s === sheet && shown(x); }), best = null;
    var withNum = sheet === "4 Production Input" ? rows.filter(function (x) { return x.in && x.in.some(function (f) { return f.t === "num"; }); }) : rows;
    (withNum.length ? withNum : rows).forEach(function (x) { if (x.r <= r && (!best || x.r > best.r)) best = x; });
    return best || rows.filter(function (x) { return x.r > r; })[0] || null;
  }
  var SETUP_STEP = function (row) { return (row <= 13 || (row >= 60 && row <= 71)) ? 1 : (row === 30 || row === 32) ? 3 : (row === 34 || row === 75 || row === 76) ? 5 : row >= 77 ? DQ_STEP : 2; };
  function globalIssues() {
    var out = [];
    if (!WB) return out;
    for (var q = 125; q <= 240; q++) {
      var m = val("9 Results!B" + q), lv = String(val("9 Results!H" + q) || "");
      if (!m || !/^(BLOCK|WARN|PROVISIONAL)$/.test(lv)) continue;
      m = String(m);
      var where = /\[Where: Setup C(\d+)/.exec(m), step = where ? SETUP_STEP(+where[1]) : 0;
      if (/\[Where: Sheet 4 F17 and F115/.test(m)) step = 5;
      if (!step && /DQR/.test(m)) step = DQ_STEP;
      var where = (m.split("[Where: ")[1] || "").replace(/\]$/, ""), act = where.split(" → ")[1];
      var msg = human(m.split("   [Where")[0]) + (act && !/report as a tool defect/.test(act) && m.toLowerCase().indexOf(act.toLowerCase().slice(0, 25)) < 0 ? " → " + human(act) : "");
      if (/override entered without a source/i.test(m)) {   // say which value needs its source
        var miss = [], F10 = "10 Reference Factors!";
        Object.keys(FAC_BY_STEP).forEach(function (st) { FAC_BY_STEP[st].forEach(function (fr) {
          var mv = cur(F10 + "M" + fr.r), nv = cur(F10 + "N" + fr.r);
          if (mv == null || mv === "" || (nv != null && String(nv).trim() !== "")) return;
          if (!/MISSING/i.test(String(val(F10 + "P" + fr.r) || ""))) return;   // only what the workbook itself flags
          var pr = Object.keys(LHV_ROW).filter(function (k) { return LHV_ROW[k] === fr.r; })[0];
          var prow = pr && SPEC.rows.filter(function (x) { return x.s === "4 Production Input" && x.r === +pr; })[0];
          miss.push(prow ? { lv: lv, m: "Your heating value (LHV) needs its source: lab analysis, data sheet or handbook.", row: prow, cell: F10 + "N" + fr.r, step: 5, global: true }
                         : { lv: lv, m: "Your supplier factor for “" + fr.label + "” needs its source.", step: FSTEP, global: true });
        }); });
        if (miss.length) { miss.forEach(function (x) { out.push(x); }); continue; }
      }
      if (/items not declared/.test(m)) {   // name each undeclared line, in its own step
        var und = SPEC.rows.filter(function (r) {
          var u = useField(r); if (!u || !shown(r) || r.slot) return false;   // empty "Other" lines are not counted by the workbook
          var uv = cur(u.c), q = qtyField(r), qv = q ? cur(q.c) : null;
          return (uv == null || uv === "") && (qv == null || qv === "");
        });
        if (und.length) { und.forEach(function (r) { out.push({ lv: lv, m: "No answer: say whether this is used (Yes / No). Blank is not taken as “not used”; until you answer, it is left out of the footprint.", row: r, cell: useField(r).c, step: r.step, global: true }); }); continue; }
      }
      if (/Use declaration contradicts the quantity/.test(m)) {   // name each line: "Used" without a quantity, or "Not used" with one
        var found = useConflicts();
        if (found.length) { found.forEach(function (x) { out.push({ lv: lv, m: x.m, row: x.row, cell: x.cell, step: x.row.step, global: true }); }); continue; }
      }
      out.push({ lv: lv, m: msg, where: where, step: step, global: true });
    }
    return out;
  }
  function shownIssues(n) { return !!((D.tried && D.tried[n]) || n < D.max); }   // problems appear once the user tries to continue (or has moved past the step)
  var QUIET = false;
  function stepState(n) {
    if (n === LAST) return RES ? "ok" : "todo";
    if (n > D.max) return "locked";
    var is = stepIssues(n);
    if (!shownIssues(n)) return "todo";
    if (is.some(function (i) { return i.lv === "BLOCK"; })) return n < D.max || n === D.step ? "block" : "todo";
    if (is.length) return "warn";
    return n < D.max ? "ok" : "todo";
  }

  /* ---------- rendering ---------- */
  function fmtNum(v) { return typeof v === "number" ? (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 3 }) : String(+v.toPrecision(8))) : (v == null ? "" : String(v)); }
  function serialToISO(n) { if (typeof n !== "number") return ""; var d = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 864e5)); return d.toISOString().slice(0, 10); }
  function isoToSerial(s) { var t = Date.parse(s + "T00:00:00Z"); return isNaN(t) ? null : Math.round((t - Date.UTC(1899, 11, 30)) / 864e5); }
  function control(f, single) {
    var id = "d-" + f.c.replace(/[^A-Za-z0-9]/g, "_"), has = f.c in D.inputs, v = f.eu ? euGet(f.eu) : has ? D.inputs[f.c] : val(f.c), def = !has && !f.eu && (f.g || f.f);
    var pre = D.pre && D.pre[f.c], pc = pre ? ' class="pre"' : "";
    var h = "", lab = single ? "" : '<span class="dlab">' + esc(human(f.h || "", f.row)) + impTag(f) + (pre ? ' <i class="dpre">pre-filled</i>' : f.g && /^=/.test(String(TPL.cells[f.c] || "")) ? ' <i class="dflt">default</i>' : "") + "</span>";
    if (f.t === "select" && f.row && USE_RE.test(f.h || "") && !f.row.slot) {   // Yes / No only
      var yes = (f.o || []).indexOf("Used") >= 0 ? "Used" : "Yes", no = (f.o || []).indexOf("Not used") >= 0 ? "Not used" : "No", cu = v == null ? "" : String(v);
      h = '<select' + pc + ' id="' + id + '" data-cell="' + esc(f.c) + '">' + (cu !== yes && cu !== no ? '<option value="" selected>—</option>' : "") +
        '<option value="' + esc(yes) + '"' + (cu === yes ? " selected" : "") + ">Yes</option>" + '<option value="' + esc(no) + '"' + (cu === no ? " selected" : "") + ">No</option></select>";
    } else if (f.t === "select") {
      var opts = (f.o || []).map(String), cv = v == null ? "" : String(v);
      if (cv && opts.indexOf(cv) < 0) opts.unshift(cv);
      h = '<select' + pc + ' id="' + id + '" data-cell="' + esc(f.c) + '"><option value="">— select —</option>' + opts.map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === cv ? " selected" : "") + ">" + esc(human(o)) + "</option>"; }).join("") + "</select>";
    } else if (f.t === "date") {
      h = '<input' + pc + ' type="date" id="' + id + '" data-cell="' + esc(f.c) + '" value="' + esc(serialToISO(v)) + '">';
    } else {
      var isYear = f.row && /\byear\b/i.test(f.row.label || "") && typeof v === "number";
      var shownV = def ? "" : (isYear || f.t !== "num" || /year/i.test(f.h || "")) ? (v == null ? "" : String(v)) : fmtNum(v), ph = def && v !== "" && v != null ? "default " + fmtNum(v) : "";
      if (f.ph && (v == null || v === "")) ph = f.ph;
      h = '<input' + pc + ' id="' + id + '" data-cell="' + esc(f.c) + '"' + (f.t === "num" ? ' inputmode="decimal"' : "") + ' value="' + esc(shownV) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ">";
    }
    return '<label class="dfield' + (f.t === "text" && !single ? " wide" : "") + '" for="' + id + '">' + lab + h + "</label>";
  }
  var DECL = { 40: "Chain-transfer agent / other modifier", 41: "Solution solvent / ICA (condensing agent)" };
  function rowLabel(r) {
    if (ETH && r.s === "4 Production Input" && (r.r === 40 || r.r === 41)) { var on = String(cur("4 Production Input!E" + (r.r - 14)) || "").trim(); return "Details — " + (on || "Other feedstock " + (r.r - 39)); }
    if (r.s === "4 Production Input" && DECL[r.r]) {   // the workbook's "Substance declaration" block (BEST PE Annex A.2)
      var nm = r.r === 40 ? String(val("4 Production Input!E27") || "").trim() : "";
      return "Substance and CAS number — " + (nm && nm !== "0" ? nm : DECL[r.r]);
    }
    var parts = [];
    if (r.label && r.label !== "-") parts.push(r.s === "3 Setup" ? human(r.label, r).replace(/\s*\((mandatory|only if Yes)\)/g, "").replace(/\s*—\s*information only$/, " (information only)").replace(/\s*\(blank = .*$/, "") : human(r.label, r));
    r.lc.forEach(function (c) { var v = val(c); if (v != null && v !== "" && v !== 0) parts.push(typeof v === "number" ? fmtNum(v) : String(v)); });
    if (!parts.length) { var nm = r.in.filter(function (f) { return f.t === "text" && f.m; })[0], nv = nm ? cur(nm.c) : ""; parts.push(nv && String(nv).trim() ? String(nv) : "Other (specify)"); }
    return parts.slice(0, 3).join(" · ");
  }
  var ISSUE_AT = {};
  function rowId(r) { return "row-" + r.s.split(" ")[0] + "-" + r.r; }
  function targetCell(i) {   // the field to fill: the one the workbook names, else the first empty main field of the line
    if (i.cell) return i.cell;
    if (!i.row || !i.row.in) return null;
    if (i.row.s === "6 Transport" && i.row.r === 6) { var st8 = rowStatus(i.row); if (st8 && /no legs/.test(st8.m)) return "6 Transport!D9"; }
    if (i.row.s === "5 Energy & Utilities" && i.row.r >= 68 && i.row.r <= 75) {   // fuel ledger: the workbook's message names the missing item
      var st7 = rowStatus(i.row), m7 = st7 ? st7.m : "", E7 = "5 Energy & Utilities!", R7 = i.row.r;
      var map7 = [[/end-use split/, "X"], [/density/, "M"], [/LHV override source/, "I"], [/LHV missing/, "H"], [/describe the fuel/, "D"], [/carbon content/, "Q"], [/measured CO₂/, "R"], [/fuel type/, "C"], [/quantity/, "F"], [/unit|phase/, "G"]];
      for (var k7 = 0; k7 < map7.length; k7++) if (map7[k7][0].test(m7)) return map7[k7][1] === "X" && euGet(R7) !== EU_SPLIT ? E7 + "EU" + R7 : E7 + map7[k7][1] + R7;
    }
    var stx = rowStatus(i.row);
    if (stx && /factor missing|no emission factor/i.test(stx.m)) { var sc = i.row.in.filter(function (f) { return /^(Supplier \/ screening|Screening|Proxy factor)/.test(f.h || ""); })[0]; if (sc) return sc.c; }
    var ins = i.row.in, main = ins.filter(function (f) { return f.m; });
    var isEmpty = function (f) { var v = cur(f.c); return v == null || v === ""; };
    var pick = main.filter(function (f) { return f.t === "num" && isEmpty(f); })[0] || ins.filter(function (f) { return f.t === "num" && isEmpty(f); })[0] ||
      main.filter(function (f) { return f.t !== "text" && isEmpty(f); })[0] || main.filter(isEmpty)[0];
    return (pick || main[0] || ins[0]).c;
  }
  function where(i) {   // "Step 3 › Fresh feedstock › Ethylene (polymer grade) › Quantity (t/yr)"  +  "Excel: Production Input, cell F17"
    var c = targetCell(i); if (!c) return null;
    var f = FIELD[c], r = (f && f.row && f.row.s) ? f.row : i.row; if (!r || !r.s) return null;
    var sec = String(r.sec || "").replace(/^\d+\.\d+[a-z]?\s+/, "").split(" — ")[0].split(" (")[0].replace(/\s+NOT already.*$/, "");
    if (sec.length > 48) sec = sec.slice(0, 46).replace(/\s+\S*$/, "") + "…";
    var line = r.label && r.label !== "-" ? human(r.label, r).split(" (")[0] : rowLabel(r), field = f && f.h && f.h !== line ? colName(f).replace(/^__name$/, "Name") : (/!N\d+$/.test(c) && /^10 /.test(c) ? "LHV source" : null);
    var path = ["Step " + r.step + " " + STEPS[r.step - 1].t, sec, line, field].filter(function (x, j, a) { return x && a.indexOf(x) === j; });
    var ex = c.split("!");
    return { cell: c, row: r, path: path.join(" › "), excel: ex[0].replace(/^\d+\s+/, "") + ", cell " + ex[1] };
  }
  function issueList(issues) {
    if (!issues.length) return "";
    var b = issues.filter(function (i) { return i.lv === "BLOCK"; }), w = issues.filter(function (i) { return i.lv !== "BLOCK"; });
    return '<div class="dissues' + (b.length ? "" : " warn") + '"><b>' + (b.length ? b.length + " item" + (b.length > 1 ? "s" : "") + " to fix before continuing" : "Warnings in this step (you can continue)") + "</b>" +
      '<ul class="issues">' + b.concat(w).map(function (i) {
        var w = i.fix ? null : where(i), msg = esc(i.m.replace(/^(BLOCK|WARN)\s*[—-]\s*/, ""));
        return '<li><span class="lv lv-' + i.lv.toLowerCase() + '">' + i.lv + '</span><span class="iw">' +
          (w ? '<button type="button" class="ipath" data-jump="' + rowId(w.row) + '" data-cellj="' + esc(w.cell) + '">' + esc(w.path) + ' ↓</button><span class="imsg">' + msg + facLink(i.row, i.m) + '</span><span class="iexcel">Excel: ' + esc(w.excel) + "</span>"
             : '<span class="imsg">' + msg + "</span>" + (i.fix === "examples" ? ' <button type="button" class="linkbtn" id="d-clearex">Clear these example notes</button>' : "")) + "</span></li>";
      }).join("") + "</ul></div>";
  }
  /* A "factor missing" problem: link straight to the item's line in step 10 (Emission factors) */
  function facRowFor(r) {
    if (!r || r.s !== "4 Production Input") return null;
    if (ETH) return ethFacByName(cur("4 Production Input!E" + r.r) || r.label, [3, 4]);
    var feed = { 18: 20, 19: 21, 20: 22, 21: 23, 23: 24, 24: 25, 25: 26, 26: 27, 27: 28 };
    if (feed[r.r]) return feed[r.r];
    if (r.r >= 66 && r.r <= 78) return r.r + 92;
    if (r.r >= 88 && r.r <= 104) return r.r <= 102 ? r.r + 49 : r.r + 50;
    return null;
  }
  function facLink(r, msg) {
    var fr = /factor missing|no emission factor|USER SUPPLY/i.test(msg || "") ? facRowFor(r) : null;
    return fr ? ' <button type="button" class="linkbtn facgo" data-facview="1" data-facrow="' + fr + '">Add your factor in the library (step 10) →</button>' : "";
  }
  var USE_RE = /^(Use in period|Installed\?)/;
  function useField(r) { return r.in.filter(function (f) { return USE_RE.test(f.h || ""); })[0]; }
  function notUsed(r) { var u = useField(r); if (!u) return false; var v = cur(u.c); return v === "Not used" || v === "No"; }
  function clearRow(r, keep) {   // "Not used": nothing else on the line counts, so empty it (the workbook blocks a quantity on an unused line)
    r.in.forEach(function (f) {
      if (f.c === keep) return;
      var t = TPL.cells[f.c];
      if (t != null && t !== "" && !/^=/.test(String(t))) D.inputs[f.c] = null; else delete D.inputs[f.c];
      if (D.pre) delete D.pre[f.c];
    });
  }
  function methodRefs(list) {   // "BEST PE Section 6.7", "Annex A.2", "Eq 1a" found in the workbook's own wording
    var out = [];
    list.forEach(function (t) { String(t || "").replace(/(?:^|[^E] )Annex ([A-Z][\d.\-]*\d?)/g, function (m, n) { var x = "BEST PE Annex " + n; if (out.indexOf(x) < 0) out.push(x); return m; }).replace(/BEST PE (Section|Annex|§)\s*([A-Z]?[\d.]*\d[a-z]?)/g, function (m, k, n) { var x = "BEST PE " + (k === "§" ? "Section" : k) + " " + n; if (out.indexOf(x) < 0) out.push(x); return m; })
      .replace(/\b(?:Eq\.?|Equation)\s*(\d+[a-z]?)/g, function (m, n) { var x = "Eq " + n; if (out.indexOf(x) < 0) out.push(x); return m; }); });
    return out;
  }
  var IMP = { req: ["Required", "The workbook blocks the result while this is empty."], res: ["Affects result", "Changes the footprint, but the result still calculates without it."],
    dq: ["Data quality", "Improves the data quality score; the footprint itself does not change."], ev: ["Evidence", "Source or document reference for a verifier; not needed to calculate."] };
  function impTag(f) {
    var t = f && f.imp && IMP[f.imp]; if (!t) return "";
    if (f.imp === "req" && f.row && (itemRow(f.row) || (f.row.s === "4 Production Input" && f.row.r >= 18 && f.row.r <= 27))) return "";   // needed only if used: no tag
    var empty = (function () { var v = cur(f.c); return v == null || v === ""; })();
    return ' <i class="imp imp-' + f.imp + (f.imp === "req" && empty ? " need" : "") + '" data-tip="' + esc(t[1]) + '">' + t[0] + "</i>";
  }
  function noteLabel(label, note, key) {   // like an Excel comment: hover the label (or tap the ⓘ) to read the explanation
    if (!note) return "<b>" + esc(label) + "</b>";
    return '<b class="hasnote" data-tip="' + esc(note) + '">' + esc(label) + '</b><button type="button" class="notei" data-open="note:' + esc(key) + '" data-tip="' + esc(note) + '" aria-label="Explanation">i</button>';
  }
  function useConflicts() {
    var out = [];
    SPEC.rows.forEach(function (r) {
      var u = useField(r); if (!u || !shown(r)) return;
      var q = r.in.filter(function (f) { return f.t === "num" && f.m; })[0]; if (!q) return;
      var uv = cur(u.c), qv = cur(q.c), has = typeof qv === "number" ? qv !== 0 : (qv != null && String(qv).trim() !== "" && Number(qv) !== 0);
      if ((uv === "Used" || uv === "Yes") && !has) out.push({ row: r, cell: q.c, m: "Marked “" + uv + "” but no quantity is entered. Enter the quantity, or choose “Not used”." });
      else if ((uv === "Not used" || uv === "No") && has) out.push({ row: r, cell: q.c, m: "Marked “" + uv + "” but a quantity (" + qv + ") is entered. Clear the quantity, or choose “Used”." });
    });
    return out;
  }
  /* Fresh feedstock lines: only what the PCF needs for that feed (quantity, carbon fraction; biogenic share only when
     Setup says biogenic feedstock is used; cut-off / screening factor only when the feed has no factor). The other
     columns of the Excel row (note, water, density, sulfur, basis, purchases, stock change) are information only. */
  function feedKeep(r) {
    if (!(r.s === "4 Production Input" && r.r >= 17 && r.r <= 27)) return function () { return true; };
    var bio = /^Yes/.test(String(cur("3 Setup!C41") || "")), st = rowStatus(r), stTxt = st ? st.m : "";
    var cutF = r.in.filter(function (f) { return /^Cut-off\?/.test(f.h || ""); })[0], scrF = r.in.filter(function (f) { return /^Supplier \/ screening|^Screening/.test(f.h || ""); })[0];
    var needCut = /factor missing|cut-off|proxy|screening/i.test(stTxt) || (cutF && cur(cutF.c) === "Yes") || (scrF && cur(scrF.c) != null && cur(scrF.c) !== "");
    return function (f) {
      var h = f.h || "";
      if (/^Stream/.test(h) && (r.r === 26 || r.r === 27) && !ETH) return false;   // fixed line name in the workbook
      if (!h || /^Stream|^Quantity|^Carbon fraction/.test(h)) return true;
      if (/^Biogenic/.test(h)) return bio || (cur(f.c) != null && cur(f.c) !== "");
      if (/^Cut-off\?|^Supplier \/ screening|^Screening/.test(h)) return needCut;
      if (/^Source reference/.test(h)) return needCut || (cur(f.c) != null && cur(f.c) !== "");
      return false;   // note, water, density, sulfur, basis, purchases, stock change
    };
  }
  /* Fresh feedstock: one table, like rows 17–27 of the Production Input sheet, with only the columns the PCF needs */
  function feedTable(rows) {
    var bio = /^Yes/.test(String(cur("3 Setup!C41") || ""));
    var col = function (r, re) { return r.in.filter(function (f) { return re.test(f.h || ""); })[0]; };
    var needCut = rows.filter(function (r) { var k = feedKeep(r), c = col(r, /^Cut-off\?/); return c && k(c); });
    var h = '<div class="ftable-w"><table class="ftable"><thead><tr><th>Stream</th><th>Quantity (t/yr)</th><th>Carbon fraction</th>' + (bio ? "<th>Biogenic fraction (0–1)</th>" : "") +
      (needCut.length ? th("Cut-off?") + th("Screening factor (t CO₂e/t)") + th("Source reference") : "") + "</tr></thead><tbody>";
    rows.forEach(function (r) {
      var st = QUIET ? null : rowStatus(r), cell = function (f) { return f ? control(f, true) : ""; }, cut = needCut.indexOf(r) >= 0;
      h += '<tr id="' + rowId(r) + '" class="' + (st ? "is-" + st.lv.toLowerCase() : "") + '"><td class="fname">' + esc(rowLabel(r)) +
        (st ? '<span class="fmsg lv-' + st.lv.toLowerCase() + '">' + esc(st.m.replace(/^(BLOCK|WARN)\s*[—-]\s*/, "")) + facLink(r, st.m) + "</span>" : "") + "</td>" +
        "<td>" + cell(col(r, /^Quantity/)) + "</td><td>" + (col(r, /^Carbon fraction/) ? cell(col(r, /^Carbon fraction/)) : '<span class="fro">' + esc(fmtNum(val("4 Production Input!G" + r.r))) + "</span>") + "</td>" +
        (bio ? "<td>" + cell(col(r, /^Biogenic fraction/)) + "</td>" : "") +
        (needCut.length ? "<td>" + (cut ? cell(col(r, /^Cut-off\?/)) : "") + "</td><td>" + (cut ? cell(col(r, /^Supplier \/ screening|^Screening/)) : "") + "</td><td>" + (cut ? cell(col(r, /^Source reference/)) : "") + "</td>" : "") +
        "</tr>";
    });
    return h + '</tbody></table></div><p class="note" style="margin:6px 0 0">Leave a line empty if your plant does not use that stream. The carbon fraction is pre-filled from the chemical formula.</p>' + (ETH ? "" :
      '<p class="note" style="margin:4px 0 0">Ethylene is about 75–80 % of the footprint. Have a verified supplier PCF for it? <button type="button" class="linkbtn" data-facview="1">Enter it in step 10, Emission factors →</button></p>');
  }
  /* ---------- table layout (one table per section, like the Excel sheets; only the cells the PCF needs) ---------- */
  var TABLE_STEPS = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 11: 1 };
  function pricesOn() { return /^Economic/.test(String(cur("3 Setup!C34") || "")) || /^Prices/.test(String(cur("3 Setup!C75") || "")); }
  function needCut(r) {   // show cut-off / proxy / source columns only when this line needs them
    var st = rowStatus(r), t = st ? st.m : "";
    var w = r.in.filter(function (f) { return /^Cut-off\?/.test(f.h || ""); })[0], x = r.in.filter(function (f) { return /^(Supplier \/ screening|Screening|Proxy factor)/.test(f.h || ""); })[0];
    return /cut-off|proxy|screening|factor missing/i.test(t) || (w && cur(w.c) === "Yes") || (x && cur(x.c) != null && cur(x.c) !== "");
  }
  function colOf(f) { if (f.eu) return "W"; if (/^LHV/.test(f.h || "")) return f.h === "LHV (GJ/t)" ? "J" : "K"; return f.c.replace(/^.*!([A-Z]+)\d+$/, "$1"); }
  /* Step 4 columns, as in the Production Input sheet, keeping only what the PCF needs */
  function step4Keep(r, f) {
    if (r.s === "5 Energy & Utilities") return step7Keep(r, f, colOf(f));
    if (r.s === "7 Waste & CCUS") {
      var c9 = colOf(f), W9 = "7 Waste & CCUS!", wv = function (col, row) { var v = cur(W9 + col + (row || r.r)); return v == null ? "" : String(v); };
      if (r.r >= 7 && r.r <= 14) {
        if (/^(F|G|H)$/.test(c9)) return true;
        if (/^(K|L)$/.test(c9)) return wv("G") === "On site" || wv(c9) !== "";
        if (c9 === "O") return (/^Landfill$|anaerobic/i.test(wv("H"))) || wv("O") !== "";
        return false;
      }
      if (r.r >= 86 && r.r <= 93) {
        if (c9 === "I") return true;
        if (/^(J|K)$/.test(c9)) return wv("I") !== "";
        if (/^(D|E)$/.test(c9)) return /^Flared/.test(wv("O", r.r - 79)) || wv(c9) !== "";
        return false;
      }
      return null;
    }
    if (r.s === "6 Transport") {
      var c8 = colOf(f), T = "6 Transport!", tv = function (col) { var v = cur(T + col + r.r); return v == null ? "" : String(v); };
      if (r.r === 6) return c8 === "F";
      if (/^(D|E|H|J|L)$/.test(c8)) return true;
      if (c8 === "I") return /^Yes/.test(tv("H")) || tv("I") !== "";
      if (c8 === "N") return /^Sea container/.test(tv("J")) || tv("N") !== "";
      if (c8 === "T") return tv("D") === "Waste haulage" || tv("T") !== "";
      return false;
    }
    if (r.s !== "4 Production Input") return null;
    var c = colOf(f);
    if (r.r >= 66 && r.r <= 84) { if (/^(E|F|I|J)$/.test(c)) return true; if (c === "X" || c === "T") return needCut(r); return false; }   // catalysts: cut-off is never allowed
    if (r.r >= 88 && r.r <= 104) { if (/^(E|F|P)$/.test(c)) return true; if (/^(W|X|T)$/.test(c)) return needCut(r); return false; }
    if (r.r >= 108 && r.r <= 111) return /^[E-N]$/.test(c);   // refrigerant mass balance
    if (r.r >= 115 && r.r <= 129) { if (/^(E|F|G|H)$/.test(c)) return true; if (/^(U|V)$/.test(c)) return pricesOn(); return false; }   // products: prices only for the 5:1 test / economic allocation
    /* Step 6 — emissions, losses and waste */
    var qty = function (col) { var v = cur("4 Production Input!" + col + r.r); return typeof v === "number" ? v > 0 : (v != null && v !== "" && Number(v) > 0); };
    var shared = function () { return /^(Shared facility|Site-wide total)$/.test(String(cur("4 Production Input!K" + r.r) || "")); };
    if (r.r === 171) return /^(N|Q)$/.test(c);   // methane: measured (tier 1) or ethylene methane content (tier 2); otherwise a default estimate
    if (r.r === 172 || r.r === 173) return c === "F";
    if (r.r === 174) { if (/^(E|F)$/.test(c)) return true; if (/^(H|J|M)$/.test(c)) return qty("F"); return false; }
    if (r.r >= 180 && r.r <= 183) return /^(E|F|G|H|N)$/.test(c);   // flare / vent: gas mass and composition
    if ((r.r >= 187 && r.r <= 193) || r.r === 197) {   // waste streams, wastewater volume: quantity, carbon, where it comes from
      if (/^(E|F|G|P)$/.test(c)) return true;
      if (c === "K") return qty("F") || r.r === 197 || cur("4 Production Input!K" + r.r) != null && cur("4 Production Input!K" + r.r) !== "";
      if (/^(L|M)$/.test(c)) return shared();
      return false;
    }
    if (r.r === 198 || r.r === 202 || r.r === 245 || r.r === 246) return c === "F";
    if (r.r === 201) return /^(F|G)$/.test(c);
    return null;
  }
  function step7Keep(r, f, c) {
    var E = "5 Energy & Utilities!", n = r.r, cv = function (col) { var v = cur(E + col + n); return v == null ? "" : String(v); }, set = function (col) { return cv(col) !== ""; };
    if (n === 7 || n === 8 || n === 10 || n === 18 || (n >= 59 && n <= 61)) return c === "C";
    if (n >= 13 && n <= 16) return /^(C|D|I|J|K)$/.test(c);
    if (n >= 22 && n <= 25) return /^(B|C|D|J)$/.test(c);
    if (n >= 30 && n <= 32) { if (/^[B-G]$/.test(c)) return true; if (/^[HIJ]$/.test(c)) return set("G"); return false; }
    if (n >= 44 && n <= 48) { if (/^(C|D|I|J|L)$/.test(c)) return true; if (c === "G") return /CHP|HRSG/.test(cv("C")) || set("G"); if (c === "H") return /Electric/.test(cv("C")) || set("H"); return false; }
    if (n >= 53 && n <= 54) { if (/^(B|C|E|F)$/.test(c)) return true; if (c === "H") return set("F"); return false; }
    if (n >= 68 && n <= 75) {
      if (/^(C|F|G)$/.test(c)) return true;
      if (c === "D") return /^Other/.test(cv("C")) || set("D");
      if (c === "M") return /^(m³|bbl|L)$/.test(cv("G")) || set("M");
      if (/^(H|I|Q|R)$/.test(c)) return set(c) || (c === "I" && set("H"));
      return false;   // end-use shares: one "End use" choice (see extraFields)
    }
    if (n >= 84 && n <= 90) { if (/^(B|C|E)$/.test(c)) return true; if (c === "D") return r.slot === "wat"; if (c === "F") return /^Produced on site/.test(cv("C")); return false; }
    if (n === 92) return c === "C";
    if (n >= 96 && n <= 102) { if (/^(B|D|E)$/.test(c)) return true; if (c === "C" || c === "G") return n === 100 && (Number(cur(E + "E100")) > 0 || set(c)); return false; }
    if (n >= 107 && n <= 112) return /^(B|F|H|I|K)$/.test(c);
    return null;
  }
  /* Fuel ledger: the workbook splits each fuel between seven end uses (shares X–AD, green defaults = "Other end use").
     The form asks one "End use" question; "Several" shows the seven shares. */
  var EU_COLS = [["X", "Process heaters / hot-oil system"], ["Y", "Boilers / HRSG"], ["Z", "Other fired heaters"], ["AA", "Power generation"], ["AB", "Flare pilot & purge"], ["AC", "Mobile equipment"], ["AD", "Other end use"]];
  var EU_SPLIT = "Several (split by share)";
  function euGet(n) {
    var E = "5 Energy & Utilities!", setAny = EU_COLS.some(function (x) { return (E + x[0] + n) in D.inputs; });
    if (D.euSplit && D.euSplit[n]) return EU_SPLIT;
    if (!setAny) return "";
    var ones = EU_COLS.filter(function (x) { return Number(cur(E + x[0] + n)) === 1; }), zeros = EU_COLS.filter(function (x) { return Number(cur(E + x[0] + n) || 0) === 0; });
    return ones.length === 1 && zeros.length === 6 ? ones[0][1] : EU_SPLIT;
  }
  function euSet(n, v) {
    var E = "5 Energy & Utilities!"; D.euSplit = D.euSplit || {};
    if (!v) { EU_COLS.forEach(function (x) { delete D.inputs[E + x[0] + n]; }); delete D.euSplit[n]; return; }
    if (v === EU_SPLIT) { D.euSplit[n] = 1; return; }
    delete D.euSplit[n];
    EU_COLS.forEach(function (x) { D.inputs[E + x[0] + n] = x[1] === v ? 1 : 0; });
  }
  var INFO_COL = /^(Basis|Source reference|Note|Water \(wt|Density \(g|Sulfur|Purchased|Stock change|Biogenic evidence)/;
  function tableKeep(r) {
    var tc = (function () { var st = rowStatus(r); return st ? targetCell({ row: r }) : null; })();
    var fk = feedKeep(r);
    return function (f) {
      if (/^5 Energy & Utilities!(X|Y|Z|AA|AB|AC|AD)(6[89]|7[0-5])$/.test(f.c) && !f.virt7) return false;   // end-use shares: shown through the "End use" choice
      if (f.c === tc) return true;   // a problem on this line points here: always show it
      var s4 = step4Keep(r, f); if (s4 !== null) return s4;
      if (!fk(f)) return false;
      if (INFO_COL.test(f.h || "")) return false;
      return true;
    };
  }
  function colName(f) {   // short column heading: name + unit only, e.g. "Bed life (yr)"
    var h = f.h || "Value";
    if (/^Stream$|^Item$|^Chemical$/.test(h) || (colOf(f) === "E" && f.t === "text" && /^4 /.test(f.c))) return "__name";
    if (/^5 /.test(f.c) && f.t === "text" && colOf(f) === "B") return "__name";
    if (/^5 /.test(f.c) && h === "Source") return colOf(f) === "B" ? "Technology" : "Supply";
    h = human(h, f.row);
    if (/^GWP100/.test(h)) return "GWP100";
    if (/^Hazard class/.test(h)) return "Hazard class";
    h = h.replace(/\s*\((?:\d\.\d|from \d\.\d|optional)\)/g, "").replace(/\s*—\s*volume units$/, "");
    var m = /^([^(]*?)\s*\(([^)]*)\)/.exec(h), base = (m ? m[1] : h).split(" — ")[0].split(" if ")[0].split(":")[0].trim();
    var unit = m ? m[2].split(/[;,]/)[0].trim() : "";
    return base + (unit && unit.length <= 12 && !/Yes|Used/.test(unit) ? " (" + unit + ")" : "");
  }
  var COL_NOTES = [
    [/^Cut-off/, "Cut-off = leave this item out of the footprint because it is very small.\n\nAllowed only if its estimated emissions (quantity × screening factor) are below 1 % of the plant's gross emissions; the tool checks this and shows the share on the line. Catalysts and initiators can never be cut off.\n\nIf you choose Yes, give the screening factor and its source."],
    [/^(Screening|Supplier \/ screening)/, "Screening / proxy factor = your own rough emission factor (t CO₂e per tonne) for an item that has no value in the BEST library, taken from literature, a database (e.g. ecoinvent) or the supplier.\n\n• With Cut-off = Yes: used only to prove the item is below 1 %.\n• With Cut-off = No: used to count the item's emissions (flagged as a proxy, lower data quality).\n\nPrefer a cautious (high) value, and give its source."],
    [/^Proxy factor/, "Proxy factor = your own emission factor (t CO₂e per tonne) for a catalyst or adsorbent that has no value in the BEST library, from literature, a database or the supplier. It is used to count the item's emissions and is flagged as a proxy (lower data quality). Give its source.\n\nBetter: enter the supplier's product carbon footprint in “Supplier-specific emission factors”."],
    [/^Disposition/, "What happens to this stream:\n• Sold — it is a co-product and takes its share of the plant's emissions (allocation).\n• Consumed internally as fuel or as feed (recycle) — not a product; it stays inside the plant balance.\n\nThe declared polyethylene is always sold."],
    [/^Price per t/, "Selling price per tonne, same currency for every row. Used to check the 5:1 rule: if polyethylene is worth more than 5 times a sold co-product, economic allocation must be used instead of mass. With mass allocation the prices do not change the footprint."],
    [/^Price basis/, "Currency, reference year, averaging period and source of the prices (e.g. “USD/t · 2025 · annual average · sales records”)."],
    [/^LHV \(/, "Lower heating value of the stream (GJ per tonne). Only used when a product is burned on site (disposition “Consumed internally as fuel”): the workbook converts its tonnes into energy and checks it against the fuel ledger.\n\nLeave empty to use the BEST library value shown in grey. Some streams (heavy ends, exported hydrocarbon stream, other outputs) have no library value: enter yours if you burn them."],
    [/^LHV source/, "Where your heating value comes from: lab analysis, supplier data sheet, handbook."],
    [/^Hazard class/, "Hazardous or non-hazardous waste (for wastewater: whether the load is per t COD or TOC). Selects the default treatment-energy factor."],
    [/^Who treats it/, "On site = your own facility (its energy is already in step 7). Off site = a third-party contractor (a default treatment-energy factor is added)."],
    [/^Treatment route/, "How the waste is treated. Incineration releases its carbon as CO₂; landfill of organic waste releases methane; plastics / inert landfill and recovery release little."],
    [/^Auxiliary fuel type/, "Fuel burned to support on-site treatment (e.g. natural gas in an incinerator), if not already in step 7."],
    [/^Auxiliary fuel \(GJ/, "Energy of that support fuel (GJ/yr)."],
    [/^Captured CH₄ fate/, "If landfill or anaerobic-treatment methane is captured: flared or used for energy (becomes CO₂) or vented."],
    [/^Contractor factor \(/, "Optional: the treatment contractor's own emission factor (t CO₂e per t of waste). Leave blank to use the BEST default for the route."],
    [/^Contractor factor includes/, "Whether the contractor's factor already includes the CO₂ from burning the waste's own carbon. If No, the tool adds it."],
    [/^Contractor factor source/, "Document the contractor's factor comes from."],
    [/^Captured CH4 destruction/, "Share of the captured methane that is destroyed (0–1)."],
    [/^Captured CH4 CO2 already/, "Whether the CO₂ from burning captured methane is already counted in step 7."],
    [/^Quantity$/, "From step 6: tonnes of waste (wastewater: t COD or TOC) attributed to the PE plant. Change it there."],
    [/^Category$/, "What is transported: a feedstock or raw material, catalyst, chemical, refrigerant, or waste taken to treatment."],
    [/^Material \/ waste stream/, "The material or waste stream of this leg; its tonnage is taken from what you entered in the earlier steps."],
    [/^Covered by upstream/, "If the supplier's (or treatment) emission factor already includes delivery to your gate, choose Yes and give the evidence: the leg is then not counted again. Otherwise choose No."],
    [/^Evidence/, "Document showing that the supplier or treatment factor includes this transport (e.g. PCF boundary “cradle-to-customer gate”)."],
    [/^Mode/, "Truck, ship, rail, barge or pipeline, with the region. Sets the emission factor per tonne-km (GLEC framework)."],
    [/^Distance/, "One-way distance of the leg in km, from the supplier (or the plant) to the destination."],
    [/^TEU/, "Number of 20-ft containers, only for container ships (the factor is per container-km)."],
    [/^Waste stream ID/, "Which waste line of step 6 this leg carries: W1 = first waste line, W2 = second …, WW = wastewater."],
    [/^Mass carried/, "Calculated from the quantity of the material or waste entered in the earlier steps."],
    [/^Emissions \(t CO₂e\)/, "Mass × distance × the transport factor of the mode."],
    [/^Fuel stream/, "The fuel line (F1, F2 …) in “Fuels burned” that feeds this unit. The fuel is counted once there; this link only tells the tool what the unit burns."],
    [/^Generated \(MWh\)/, "Electricity produced by the unit in the year (MWh)."],
    [/^Consumed on site/, "Part of the generated electricity used on site (MWh)."],
    [/^Exported \(MWh\)/, "Part sent to the grid or outside the site (MWh). No credit is given; it is only disclosed."],
    [/^Self-consumed/, "Part of the renewable electricity used by the plant (MWh)."],
    [/^Technology/, "Solar PV, wind or other renewable source on the site."],
    [/^Environmental attributes/, "Retained = you keep the green certificates for this electricity. Sold / transferred = someone else claims it, so the plant must count it as grid electricity."],
    [/^Own emission factor/, "Optional life-cycle factor of the solar / wind electricity (t CO₂e per MWh), e.g. from IPCC. If given, say what it includes and give its source."],
    [/^What the factor includes/, "Operation only, or the full life cycle (manufacture, construction, operation)."],
    [/^Approved for PCF/, "Whether this factor is accepted within the PCF boundary (company or verifier decision)."],
    [/^Instrument/, "Type of contract or certificate: power purchase agreement (PPA), renewable certificate (REC / GO / I-REC) or green tariff. Only used in the market-based result, which is reported separately; the headline PCF uses the grid factor."],
    [/^Volume covered/, "Electricity covered by the contract or certificates in the year (MWh)."],
    [/^Emission factor$/, "Emission factor of the contracted electricity (t CO₂e per MWh), from the contract or supplier."],
    [/^Meets Scope 2/, "Whether the instrument meets the GHG Protocol Scope 2 quality criteria (same market, matching period, certificates retired for you)."],
    [/^Steam produced/, "Steam produced by the boiler (t/yr)."],
    [/^Pressure level/, "Used to convert tonnes of steam into energy when the useful steam is not measured in GJ."],
    [/^Useful steam/, "Useful steam energy delivered (GJ/yr), measured. Preferred over tonnes × pressure level."],
    [/^Supplementary firing/, "Extra fuel burned in the heat-recovery boiler (GJ/yr)."],
    [/^Electricity \(MWh\)/, "Electricity used by an electric boiler (MWh/yr)."],
    [/^Supplier factor/, "Emission factor given by the steam supplier (t CO₂ per GJ of steam). Leave blank to use the BEST default for the generation fuel."],
    [/^Generation fuel/, "Fuel used by the supplier to make the steam. Sets the default factor when the supplier gives none."],
    [/^Quantity \(physical\)/, "Quantity of fuel burned in the year, in the unit chosen next. The tool converts it to energy (GJ) with the fuel's heating value."],
    [/^Unit$/, "Unit of the quantity: t, Nm³, m³, bbl, L or GJ. Volumes of liquids need a density."],
    [/^End use$/, "What the fuel is burned in. Choose “Several” to split one fuel between end uses by share (shares must add up to 1). The total emissions do not change; the split is used for reporting and to link generators and boilers."],
    [/\(share\)$/, "Fraction of this fuel used for this end use (0–1). All shares of a fuel must add up to 1."],
    [/^Supply type/, "Purchased or abstracted water carries an emission factor. Water produced or recycled on site does not: its energy is already in the site totals."],
    [/^Supply$/, "Purchased gas carries the supplier / BEST factor. Gas produced on site (e.g. nitrogen from an on-site air-separation unit) is already covered by the electricity and fuel entered above."],
    [/^LDAR/, "Your measured methane from leaks and vents (t/yr), e.g. from a leak detection and repair (LDAR) survey. Best option. Leave blank if you have no measurement."],
    [/^CoA methane/, "Methane content of your fresh ethylene (ppm mol), from the supplier's certificate of analysis. Used to estimate leaks when there is no measurement."],
    [/^Combustion CH₄/, "Methane that passes unburned through furnaces, boilers and turbines. Calculated from the fuels burned in step 7: 1 kg CH₄ per TJ of gas fuel, 3 kg per TJ of crude oil, NGL or diesel (IPCC 2006). Not an input."],
    [/^Emitted/, "Tonnes of the gas emitted per year. The tool converts it into CO₂e with the gas's warming potential."],
    [/^GWP/, "Global warming potential over 100 years (t CO₂e per t of gas), from IPCC AR6."],
    [/^Process-origin/, "Share of this gas that comes from the PE process (0–1)."],
    [/^Other GHG carbon/, "Mass share of carbon in the gas (0–1); 0 for SF₆."],
    [/^Total carbon fraction/, "Mass share of carbon in the gas (0–1), including the carbon of any CO₂ it already contains. From gas analysis; keep the default if you have none."],
    [/^CH₄ mass fraction/, "Mass share of methane in the gas (0–1). The methane that does not burn counts at methane's full warming effect."],
    [/^Stream type/, "Flare = burned (its carbon leaves as CO₂). Vent = released without burning."],
    [/^Carbon fraction$/, "Mass share of carbon in the stream (0–1). For a waste stream left blank, its carbon stays unexplained in the carbon balance and is counted as emitted CO₂."],
    [/^Source$/, "Which plant the figure covers:\n• PE unit only — the PE plant alone.\n• Shared facility / Site-wide total — more units; then give the PE plant's share and how it was worked out."],
    [/^Share to PE plant/, "Fraction of the figure that belongs to the PE plant (0–1)."],
    [/^Attribution basis/, "How the share was worked out: metered, by organic load, by flow, or an engineering estimate (flagged as lower quality)."],
    [/^Generated in period/, "Was this waste produced during the reporting year? “Not reported” is treated as a gap."],
    [/^Unit \/ basis/, "Whether the organic load is given in tonnes of TOC (carbon) or of COD (oxygen demand)."],
    [/^Source reference/, "Where the screening / proxy factor comes from: publication, database or supplier document. Required whenever such a factor is used; not needed otherwise."]
  ];
  function th(c) {
    var n = COL_NOTES.filter(function (x) { return x[0].test(c); })[0];
    return n ? '<th><span class="hasnote" data-tip="' + esc(n[1]) + '">' + esc(c) + "</span></th>" : "<th>" + esc(c) + "</th>";
  }
  /* Products: the heating value (LHV) comes from the BEST library (Sheet 10 B.17); the plant can give its own value
     (Sheet 10 override, column M, with its source in column N). Shown when a product is burned on site or a value is set. */
  var LHV_ROW = { 115: 204, 116: 205, 117: 206, 118: 209, 119: 210, 120: 211, 121: 212, 122: 213, 123: 214, 124: 207, 125: 208, 126: 215, 127: 216, 128: 217, 129: 218 };
  function lhvOn() {
    return Object.keys(LHV_ROW).some(function (r) {
      var d = String(cur("4 Production Input!G" + r) || ""), m = cur("10 Reference Factors!M" + LHV_ROW[r]);
      return /fuel/i.test(d) || (m != null && m !== "");
    });
  }
  function extraFields(r) {
    if (r.s === "7 Waste & CCUS" && r.r >= 7 && r.r <= 14) return [
      { c: "7 Waste & CCUS!D" + r.r, t: "num", h: "Quantity", row: r, ro: true, tip: r.r === 14 ? "From step 6 (wastewater): organic load in t COD or TOC attributed to the PE plant." : "From step 6 (waste streams): tonnes attributed to the PE plant." },
      { c: "7 Waste & CCUS!T" + r.r, t: "num", h: "Emissions (t CO₂e)", row: r, ro: true, tip: "Calculated: treatment process emissions + methane + treatment energy, from the BEST factor of the treatment route (or the contractor's factor)." }];
    if (r.s === "6 Transport" && r.r >= 9 && r.r <= 23 && cur("6 Transport!D" + r.r)) return [
      { c: "6 Transport!M" + r.r, t: "num", h: "Mass carried (t)", row: r, ro: true, tip: "Calculated: taken from the quantity of this material or waste entered in the earlier steps." },
      { c: "6 Transport!P" + r.r, t: "num", h: "Emissions (t CO₂e)", row: r, ro: true, tip: "Calculated: mass × distance × the BEST factor of the transport mode (0 if the leg is covered by the material's upstream factor)." }];
    if (r.s === "5 Energy & Utilities" && r.r >= 68 && r.r <= 75) {
      var out7 = [{ c: "5 Energy & Utilities!EU" + r.r, t: "select", h: "End use", row: r, o: EU_COLS.map(function (x) { return x[1]; }).concat([EU_SPLIT]), eu: r.r }];
      if (euGet(r.r) === EU_SPLIT) EU_COLS.forEach(function (x) { out7.push({ c: "5 Energy & Utilities!" + x[0] + r.r, t: "num", h: x[1] + " (share)", row: r, virt7: 1 }); });
      return out7;
    }
    if (r.s === "4 Production Input" && r.r === 171) return [{ c: "4 Production Input!P171", t: "num", h: "Combustion CH₄ (t/yr)", row: r, ro: true,
      tip: "Calculated from the fuels burned (step 7): 1 kg CH₄ per TJ of gas fuel, 3 kg per TJ of crude oil, NGL or diesel (IPCC 2006). Change the fuels in step 7 to change it." }];
    if (r.s !== "4 Production Input" || !LHV_ROW[r.r] || !lhvOn()) return [];
    var F = "10 Reference Factors!", k = LHV_ROW[r.r], M = F + "M" + k, N = F + "N" + k, lib = (cur(M) == null || cur(M) === "") ? val(F + "O" + k) : val(F + "L" + k);
    var out = [{ c: M, t: "num", h: "LHV (GJ/t)", row: r, ph: typeof lib === "number" ? "library " + fmtNum(+lib.toPrecision(4)) : "enter if burned on site" }];
    if (cur(M) != null && cur(M) !== "") out.push({ c: N, t: "text", h: "LHV source", row: r });
    return out;
  }
  function sectionTable(list) {
    var cols = [], rowsK = [], colPos = {}, colLetter = {};
    list.forEach(function (r) {
      if (r.addSlot) { rowsK.push(r); return; }
      var keep = tableKeep(r), fs = r.in.filter(keep).concat(extraFields(r));
      fs.forEach(function (f) { var c = colName(f); if (c !== "__name" && cols.indexOf(c) < 0) { cols.push(c); colPos[c] = colNum(colOf(f)); colLetter[c] = colOf(f); } });
      rowsK.push({ r: r, fs: fs });
    });
    cols.sort(function (a, b) { return colPos[a] - colPos[b]; });   // same column order as the Excel sheet
    var h = '<div class="ftable-w"><table class="ftable"><thead><tr><th>' + (list.some(function (x) { return x.s && x.s === "3 Setup"; }) ? "Question" : "Item") + "</th>" +
      cols.map(th).join("") + "</tr></thead><tbody>";
    rowsK.forEach(function (x) {
      if (x.addSlot) { h += '<tr><td colspan="' + (cols.length + 1) + '"><button type="button" class="linkbtn" data-slot="' + esc(x.addSlot) + '">+ ' + esc(ZERO_SLOT[x.addSlot] || "Add another line") + '</button></td></tr>'; return; }
      var r = x.r, st = QUIET ? null : (rowStatus(r) || ISSUE_AT[rowId(r)] || null), nameF = x.fs.filter(function (f) { return colName(f) === "__name"; })[0];
      var off = notUsed(r) || /^No$/.test(String(cur((r.in.filter(function (f) { return /^Circuit present/.test(f.h || ""); })[0] || {}).c) || ""));
      var info = !st ? (function () { var t = (r.st || []).map(function (c) { return String(val(c) || ""); }).filter(function (v) { return /^Excluded/.test(v); })[0]; return t || ""; })() : "";
      var lab = nameF ? control(nameF, true) : noteLabel(rowLabel(r), r.hint ? human(r.hint, r) : "", r.s + "!" + r.r);
      if (r.slot && (filled(r) || slotShown(r.slot) > 1 || ZERO_SLOT[r.slot])) lab += '<button type="button" class="linkbtn rmline" data-rmslot="' + esc(r.s + "!" + r.r) + '">✕ Remove this line</button>';
      h += '<tr id="' + rowId(r) + '" class="' + (st ? "is-" + st.lv.toLowerCase() : "") + '"><td class="fname">' + lab +
        (st ? '<span class="fmsg lv-' + st.lv.toLowerCase() + '">' + esc(st.m.replace(/^(BLOCK|WARN)\s*[—-]\s*/, "")) + facLink(r, st.m) + "</span>" : info ? '<span class="fmsg lv-ok">' + esc(info) + "</span>" : "") + "</td>" +
        cols.map(function (c) {
          var f = x.fs.filter(function (g) { return colName(g) === c; })[0];
          if (f && off && !/^(Use in period|Installed\?|Circuit present)/.test(f.h || "")) f = null;
          if (!f && /^Disposition/.test(c) && r.s === "4 Production Input" && r.r === 115) return '<td><span class="fro" data-tip="The declared polyethylene is always sold.">Sold</span></td>';
          if (!f && r.s === "4 Production Input" && r.r === 171 && /^Emitted/.test(c)) { var mv = val("4 Production Input!F171"); return "<td>" + (typeof mv === "number" ? '<span class="fro" data-tip="Calculated total = leaks and vents (your measured value; otherwise from the methane content of the ethylene or a default leak factor) + combustion methane (from the fuels burned in step 7).">' + esc(fmtNum(+mv.toPrecision(4))) + "</span>" : "") + "</td>"; }
          if (!f && !off && /^Carbon fraction/.test(c) && colLetter[c]) {   // calculated in the workbook (grey cell): show the value, not editable
            var cv = val(r.s + "!" + colLetter[c] + r.r);
            return "<td>" + (typeof cv === "number" ? '<span class="fro" data-tip="Calculated by the workbook from the chemical formula (grey cell in Excel); not an input.">' + esc(fmtNum(+cv.toPrecision(4))) + "</span>" : "") + "</td>";
          }
          if (f && f.ro) { var rv = val(f.c); return "<td>" + (typeof rv === "number" ? '<span class="fro" data-tip="' + esc(f.tip || "Calculated; not an input.") + '">' + esc(fmtNum(+rv.toPrecision(4))) + "</span>" : "") + "</td>"; }
          return "<td>" + (f ? control(f, true) : "") + "</td>";
        }).join("") + "</tr>";
    });
    return h + "</tbody></table></div>";
  }
  /* Supplier-specific factors page: only the library factors this plant actually uses, ranked by their share of the PCF.
     Same cells as Excel Sheet 10: Override (M), Override source (N), Override boundary (Q). */
  var FAC_CAT = { 12: "Ethylene", 13: "Comonomer", 14: "Hydrogen", 15: "Diluent / solvent / ICA / CTA", 16: "Fuel combustion", 17: "Fuel supply (upstream)", 21: "Grid electricity",
    23: "Purchased steam", 24: "Catalysts & adsorbents", 25: "Additives & chemicals", 27: "Water", 28: "Industrial gases", 29: "Transport", 31: "CCUS chain" };
  function usedFactorsEth() {
    var P = "4 Production Input!", E = "5 Energy & Utilities!", T = "6 Transport!", F = "10 Reference Factors!", out = {};
    var num = function (c) { var v = cur(c); return typeof v === "number" ? v : Number(v) || 0; }, txt = function (c) { var v = cur(c); return v == null ? "" : String(v); };
    var add = function (name, steps, cat) { var r = ethFacByName(name, steps); if (r && !out[r]) out[r] = { r: r, cat: cat, share: 0 }; };
    for (var r = 17; r <= 27; r++) if (num(P + "F" + r) > 0) add(txt(P + "E" + r), [3], "Feedstock");
    for (r = 66; r <= 78; r++) if (/^Yes/.test(txt(P + "F" + r))) add(txt(P + "E" + r), [4], "Catalysts & adsorbents");
    for (r = 88; r <= 104; r++) if (num(P + "F" + r) > 0) add(txt(P + "E" + r), [4], "Chemicals");
    for (r = 68; r <= 75; r++) if (num(E + "F" + r) > 0) { var fu = txt(E + "C" + r); ETH_SEC.forEach(function (g) { if (g[2] === 7 && g[3] && /fuel/i.test(g[4])) for (var k = g[0]; k <= g[1]; k++) if (TPL.cells[F + "B" + k] === fu && !out[k]) out[k] = { r: k, cat: /cradle/i.test(g[4]) ? "Fuel supply (upstream)" : "Fuel combustion", share: 0 }; }); }
    if (num(E + "C8") > 0) add("Grid electricity", [7], "Grid electricity");
    [53, 54].forEach(function (k) { if (num(E + "C" + k) > 0) ETH_SEC.forEach(function (g) { if (/steam/i.test(g[4])) for (var q = g[0]; q <= g[1]; q++) if (TPL.cells[F + "B" + q] === txt(E + "E" + k) && !out[q]) out[q] = { r: q, cat: "Purchased steam", share: 0 }; }); });
    for (r = 96; r <= 102; r++) if (num(E + "E" + r) > 0 && /^Purchased/.test(txt(E + "D" + r))) add(String(val(E + "C" + r) || ""), [7], "Industrial gases");
    for (r = 9; r <= 23; r++) if (txt(T + "D" + r) && !/^Yes/.test(txt(T + "H" + r))) { var md = txt(T + "J" + r); ETH_SEC.forEach(function (g) { if (g[2] === 8) for (var q = g[0]; q <= g[1]; q++) if (TPL.cells[F + "B" + q] === md && !out[q]) out[q] = { r: q, cat: "Transport", share: 0 }; }); }
    Object.keys(D.inputs).forEach(function (k) { var m = /^10 Reference Factors!M(\d+)$/.exec(k); if (m && typeof D.inputs[k] === "number" && !out[m[1]] && !LHV_ROW_INV()[m[1]]) out[m[1]] = { r: +m[1], cat: "", share: 0 }; });
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return a.r - b.r; });
  }
  function LHV_ROW_INV() { var o = {}; Object.keys(LHV_ROW).forEach(function (k) { o[LHV_ROW[k]] = 1; }); return o; }
  function usedFactors() {
    if (ETH) return usedFactorsEth();
    var P = "4 Production Input!", E = "5 Energy & Utilities!", T = "6 Transport!", F = "10 Reference Factors!", out = {};
    var num = function (c) { var v = cur(c); return typeof v === "number" ? v : Number(v) || 0; }, txt = function (c) { var v = cur(c); return v == null ? "" : String(v); };
    var lab = function (r) { return String(TPL.cells[F + "B" + r] || ""); };
    var add = function (r, cat) { if (!out[r]) out[r] = { r: r, cat: cat }; };
    for (var r = 5; r <= 16; r++) if (lab(r) === txt("3 Setup!C30") && num(P + "F17") > 0) add(r, 12);
    var feed = { 20: 18, 21: 19, 22: 20, 23: 21, 24: 23, 25: 24, 26: 25, 27: 26, 28: 27 };
    Object.keys(feed).forEach(function (k) { if (num(P + "F" + feed[k]) > 0) add(+k, +k <= 23 ? 13 : 15); });
    for (r = 232; r <= 238; r++) if (lab(r) === txt("3 Setup!C32") && num(P + "F22") > 0) add(r, 14);
    var fuels = []; for (r = 68; r <= 75; r++) if (num(E + "F" + r) > 0) fuels.push(txt(E + "C" + r));
    for (r = 32; r <= 37; r++) if (fuels.indexOf(lab(r)) >= 0) add(r, 16);
    for (r = 57; r <= 62; r++) if (fuels.indexOf(lab(r)) >= 0) add(r, 17);
    if (num(E + "C8") > 0) add(66, 21);
    [53, 54].forEach(function (k) { if (num(E + "C" + k) > 0) for (var q = 70; q <= 72; q++) if (lab(q) === txt(E + "E" + k)) add(q, 23); });
    var wmap = { 84: "Fresh water", 85: "Deionized water", 86: "Softened water", 87: "Fresh water", 88: "Recycled water" }, waters = [];
    for (r = 84; r <= 90; r++) if (num(E + "E" + r) > 0 && /^(Purchased|Abstracted)/.test(txt(E + "C" + r))) waters.push(wmap[r] || txt(E + "D" + r));
    for (r = 76; r <= 80; r++) if (waters.indexOf(lab(r)) >= 0) add(r, 27);
    var gases = []; for (r = 96; r <= 102; r++) if (num(E + "E" + r) > 0 && /^Purchased/.test(txt(E + "D" + r))) gases.push(r === 100 ? txt(E + "C100") : String(val(E + "C" + r) || ""));
    for (r = 84; r <= 91; r++) if (gases.indexOf(lab(r)) >= 0) add(r, 28);
    var modes = []; for (r = 9; r <= 23; r++) if (txt(T + "D" + r) && !/^Yes/.test(txt(T + "H" + r))) modes.push(txt(T + "J" + r));
    for (r = 95; r <= 117; r++) if (modes.indexOf(lab(r)) >= 0) add(r, 29);
    for (r = 66; r <= 78; r++) if (/^Yes/.test(txt(P + "F" + r))) add(r + 92, 24);
    for (r = 88; r <= 104; r++) if (num(P + "F" + r) > 0) add(r <= 102 ? r + 49 : r + 50, 25);
    if (/^Yes/.test(txt("7 Waste & CCUS!G23"))) for (r = 197; r <= 200; r++) if (lab(r) === txt("7 Waste & CCUS!G40")) add(r, 31);
    FACTORS.forEach(function (g) { for (var q = g[0]; q <= g[1]; q++) {   // anything the user already overrode (supplier data only: not LHVs, waste routes or constants)
      if ((q >= 174 && q <= 228)) continue; var m = D.inputs[F + "M" + q]; if (typeof m === "number" && !out[q] && lab(q) !== "Parameter") add(q, 0); } });
    return Object.keys(out).map(function (k) { var o = out[k], sh = o.cat ? val("8 DQR Assessment!E" + o.cat) : 0; o.share = typeof sh === "number" ? sh : 0; return o; })
      .sort(function (a, b) { return b.share - a.share || a.r - b.r; });
  }
  function supplierPage() {
    var F = "10 Reference Factors!", list = usedFactors();
    var h = '<div class="ftable-w"><table class="ftable"><thead><tr><th>Item</th><th>Share of the PCF</th><th>BEST library value</th><th>' +
      '<span class="hasnote" data-tip="Your supplier\'s verified product carbon footprint (ISO 14067 / TfS / PACT, under 3 years old), in the same unit as the library value. Leave empty to use the library value.">Your supplier factor</span></th><th>' +
      '<span class="hasnote" data-tip="Mandatory with your own factor: document, supplier and date. Without it the result is flagged.">Source</span></th>' +
      (list.some(function (o) { var m = cur(F + "M" + o.r); return m != null && m !== ""; }) ? '<th><span class="hasnote" data-tip="What your factor covers. Set automatically when you enter a factor; change it if your supplier\'s figure covers something else.">Boundary</span></th>' : "") + "</tr></thead><tbody>";
    var anyM = h.indexOf(">Boundary<") >= 0;
    list.forEach(function (o) {
      var lib = val(F + "L" + o.r), unit = TPL.cells[F + "H" + o.r] || "", st = String(val(F + "P" + o.r) || ""), m = cur(F + "M" + o.r), mine = m != null && m !== "";
      if (typeof lib !== "number") ["C", "D", "E", "F", "G"].some(function (c) { var x = val(F + c + o.r); if (typeof x === "number") { lib = x; return true; } return false; });   // single-value rows (transport, hydrogen) sit in the first column
      var bad = mine && /MISSING|INCOMPLETE|evidence required/i.test(st), name = String(TPL.cells[F + "B" + o.r] || "");
      h += '<tr id="fac-' + o.r + '" class="' + (bad ? "is-warn" : "") + '"><td class="fname">' + esc(name) + (o.cat ? '<span class="fmsg lv-ok" style="color:var(--muted)">' + esc(typeof o.cat === "string" ? o.cat : FAC_CAT[o.cat] || "") + "</span>" : "") +
        (bad ? '<span class="fmsg lv-warn">' + esc(human(st)) + "</span>" : "") + "</td>" +
        "<td>" + (o.share ? (o.share * 100).toFixed(o.share < 0.01 ? 2 : 1) + " %" : '<span class="note">—</span>') + "</td>" +
        "<td>" + (typeof lib === "number" ? esc(fmtNum(+lib.toPrecision(4))) + " " + esc(unit) : '<span class="note">No public value — enter your supplier PCF, or a proxy / cut-off in step ' + (o.cat === 24 || o.cat === 25 || /Catalyst|Chemical/.test(String(o.cat)) ? 4 : 3) + '</span>') + "</td>" +
        "<td>" + control({ c: F + "M" + o.r, t: "num", h: "", ph: unit ? String(unit) : "" }, true) + "</td><td>" + control({ c: F + "N" + o.r, t: "text", h: "" }, true) + "</td>" +
        (anyM ? "<td>" + (mine ? control({ c: F + "Q" + o.r, t: "select", h: "", o: BOUNDS }, true) : "") + "</td>" : "") + "</tr>";
    });
    h += "</tbody></table></div>";
    if (!list.length) h = '<p class="note">No factor in use yet: enter your quantities in steps 3–9 first.</p>';
    h += '<p class="note" style="margin:8px 0 0">Only the factors your plant uses are listed, the largest first. The share is that of the whole emission category (e.g. all fuel combustion). Heating values, GWPs and other constants are not supplier data and stay in the library.</p>';
    var all = D.open.facAll;
    h += '<button type="button" class="dmore" data-open="facAll">' + (all ? "Hide the full library" : "Show the full library (all factors)") + "</button>";
    if (all) [3, 4, 5, 6, 7, 8, 9].forEach(function (n) { if (FAC_BY_STEP[n]) h += factorTable(n).replace(/<h3 class="dsec">Supplier-specific emission factors <small>optional<\/small><\/h3><p class="dhint">[^<]*<\/p>/, '<h3 class="dsec">' + esc(STEPS[n - 1].t) + "</h3>"); });
    return h;
  }
  function factorTable(n) {
    var list = FAC_BY_STEP[n]; if (!list) return "";
    var open = D.open["fac" + n], show = open ? list : list.filter(facSet), F = "10 Reference Factors!";
    var h = '<h3 class="dsec">Supplier-specific emission factors <small>optional</small></h3><p class="dhint">Only if a supplier gave you a verified product carbon footprint (ISO 14067 / TfS / PACT, under 3 years old). Otherwise the BEST library value is used.</p>';
    if (show.length) {
      h += '<div class="ftable-w"><table class="ftable"><thead><tr><th>Item</th><th>Library value</th><th>Your factor</th><th>Boundary</th><th>Source</th></tr></thead><tbody>';
      show.forEach(function (row) {
        var lib = val(F + "L" + row.r), unit = TPL.cells[F + "H" + row.r] || "", st = String(val(F + "P" + row.r) || ""), bad = facSet(row) && /MISSING|INCOMPLETE|evidence required/i.test(st);
        h += '<tr class="' + (bad ? "is-warn" : "") + '"><td class="fname">' + esc(row.label) + (bad ? '<span class="fmsg lv-warn">' + esc(st) + "</span>" : "") + "</td><td>" +
          (typeof lib === "number" ? fmtNum(lib) + " " + esc(unit) : '<span class="note">none</span>') + "</td><td>" + control({ c: F + "M" + row.r, t: "num", h: "" }, true) + "</td><td>" +
          control({ c: F + "Q" + row.r, t: "select", h: "", o: BOUNDS }, true) + "</td><td>" + control({ c: F + "N" + row.r, t: "text", h: "" }, true) + "</td></tr>";
      });
      h += "</tbody></table></div>";
    }
    return h + '<button type="button" class="dmore" data-open="fac' + n + '">' + (open ? "Show only the factors I entered" : "Enter a supplier factor (" + list.length + " items)") + "</button>";
  }
  /* Step 6: read-only summary of the process carbon balance (Production Input section 4.11 B), for review as in Excel */
  function carbonSummary() {
    var P = "4 Production Input!", n = function (r) { var v = val(P + "F" + r); return typeof v === "number" ? v : 0; };
    var cin = n(233), pct = val(P + "F244"), res = n(243), co2 = n(265), pe = n(115);
    if (!cin) return "";
    var f = function (v) { return fmtNum(Math.round(v)); };
    var lines = [["Products sold", 234], ["Internal fuel (off-gas, wax burned on site)", 235], ["Flare gas", 238], ["Vent gas", 239], ["Waste streams", 240], ["Wastewater", 241], ["Other gases (methane, CO)", 242]];
    var stock = val(P + "F246");
    var h = '<p class="dhint">Calculated from your entries — nothing to type here. Carbon that cannot be traced is counted as CO₂ emitted, so a large residual raises the footprint: check the carbon fractions and that no waste stream or stock change is missing.</p>' +
      '<div class="ftable-w"><table class="ftable"><thead><tr><th>Carbon (t C/yr)</th><th>Value</th></tr></thead><tbody>' +
      "<tr><td class=\"fname\"><b>Carbon in</b> — fresh feeds and process chemicals</td><td><span class=\"fro\">" + f(cin) + "</span></td></tr>";
    lines.forEach(function (l) { var v = n(l[1]); if (v || l[1] === 234) h += '<tr><td class="fname">− ' + esc(l[0]) + '</td><td><span class="fro">' + f(v) + "</span></td></tr>"; });
    if (typeof stock === "number" && stock) h += '<tr><td class="fname">− Change in carbon stocks</td><td><span class="fro">' + f(stock) + "</span></td></tr>";
    var tol = val("8 Calc Engine!F30"); tol = typeof tol === "number" ? tol : 0;
    var lv = (typeof pct === "number" && pct > 0.05) || res < -tol ? "block" : typeof pct === "number" && pct > 0.02 ? "warn" : "ok";
    h += '<tr class="' + (lv === "ok" ? "" : "is-" + lv) + '"><td class="fname"><b>Unexplained residual</b>' +
      '<span class="fmsg lv-' + (lv === "ok" ? "ok" : lv) + '">' + (lv === "block" ? (res < 0 ? "More carbon out than in: a quantity or carbon fraction is too high." : "Above 5 % of carbon in: trace the missing streams.") : lv === "warn" ? "Between 2 and 5 %: explain it below." : res <= 0 ? "Balanced: all the carbon is traced, nothing is added to the footprint." : "Below 2 %: acceptable.") + "</span></td>" +
      '<td><span class="fro">' + f(res) + (typeof pct === "number" ? " (" + (pct * 100).toFixed(2) + " %)" : "") + "</span></td></tr>" +
      '<tr><td class="fname">Counted as CO₂ in the footprint (residual × 44/12)</td><td><span class="fro">' + f(co2) + " t CO₂" + (pe ? " = " + (co2 / pe).toFixed(3) + " t CO₂ per t PE" : "") + "</span></td></tr>" +
      "</tbody></table></div>";
    return h;
  }
  function tableStep(n, rows) {
    var h = "", groups = [], cur2 = null;
    slotRows(rows).forEach(function (r) {
      var s = r.sec || (cur2 && cur2.sec);
      if (!cur2 || cur2.sec !== s) { cur2 = { sec: s, list: [] }; groups.push(cur2); }
      cur2.list.push(r);
    });
    groups.forEach(function (g) {
      h += '<h3 class="dsec">' + esc(human(String(g.sec || "").replace(/^\d\.\d+[a-z]?\s+/, "").split(" — ")[0].split(" · co-product")[0]).replace(/\s*\((?:rows?|lines?) [^)]*\)?$/, "")) + "</h3>";
      var lst = g.list.filter(function (r) { return !(r.s === "4 Production Input" && r.r === 105); });
      if (g.sec === "Carbon balance") h += carbonSummary();
      if (g.sec === "Waste treatment") { var ew = val("7 Waste & CCUS!I16"); if (typeof ew === "number") g.after = '<p class="note" style="margin:6px 0 0">Waste and wastewater treatment total: ' + fmtNum(+ew.toFixed(1)) + " t CO₂e/yr. Only the streams with a quantity in step 6 are listed.</p>"; }
      if (g.sec === "Transport legs") { var ti = val("6 Transport!I27"), tw = val("6 Transport!I28"); if (typeof ti === "number" || typeof tw === "number") g.after = '<p class="note" style="margin:6px 0 0">Transport total: ' + fmtNum(+((+ti || 0) + (+tw || 0)).toFixed(1)) + " t CO₂e/yr (materials brought in " + fmtNum(+(+ti || 0).toFixed(1)) + ", waste taken away " + fmtNum(+(+tw || 0).toFixed(1)) + ").</p>"; }
      h += g.sec === "Fresh feedstock" ? feedTable(lst.filter(function (r) { return !r.addSlot; })) : sectionTable(lst);
      if (g.after) h += g.after;
      if (/^4\.5 /.test(g.sec || "")) {
        var tot = val("4 Production Input!F105"), sh = val("4 Production Input!G105");
        if (typeof tot === "number" && tot > 0) h += '<p class="note" style="margin:6px 0 0">Excluded as cut-off: ' + fmtNum(Math.round(tot)) + " t CO₂e/yr, " + (sh * 100).toFixed(2) + " % of gross emissions. Each excluded item must be below 1 %; catalysts can never be cut off.</p>";
      }
    });
    return h;   // supplier-specific factors have their own page (sidebar)
  }
  function rowInfo(r) {   // a non-problem status worth showing, e.g. "Excluded (cut-off) — 0.10% of gross"
    var t = (r.st || []).map(function (c) { return String(val(c) || ""); }).filter(function (v) { return /^Excluded/.test(v); })[0];
    return t ? '<p class="dhint" style="color:var(--leaf-text)">' + esc(t) + "</p>" : "";
  }
  function rowHtml(r) {
    if (r.addSlot) return '<button type="button" class="addslot" data-slot="' + esc(r.addSlot) + '">+ ' + r.label + " <small>(" + r.left + " more available)</small></button>";
    var cut = r.in.filter(function (f) { return /^Cut-off\?/.test(f.h || ""); })[0], isCut = cut && cur(cut.c) === "Yes";
    var up = function (f) {   // shown up front: main fields; for a line declared as cut-off, also the cut-off choice, its screening factor and source
      if (/^4 Production Input!(G|H)90$/.test(f.c)) return false;   // stray input cells in the workbook (no formula uses them)
      if (f.m) return true;
      return isCut && (f === cut || /^Screening/.test(f.h || "") || /^Source reference/.test(f.h || ""));
    };
    var keep = feedKeep(r);
    var main = r.in.filter(function (f) { return keep(f) && up(f); }), more = r.in.filter(function (f) { return keep(f) && !up(f); }), single = r.in.length === 1;
    if (notUsed(r)) { main = [useField(r)]; more = []; }
    var st = QUIET ? null : (rowStatus(r) || ISSUE_AT[rowId(r)] || null), key = r.s + "!" + r.r, open = D.open[key];
    if (!open && st && st.lv === "BLOCK") { var tc = targetCell({ row: r }); if (tc && more.some(function (f) { return f.c === tc; })) open = true; }
    var stHtml = st ? '<span class="lv lv-' + st.lv.toLowerCase() + '" title="' + esc(st.m) + '">' + st.lv + "</span>" : "";
    var h = '<div id="' + rowId(r) + '" class="drow' + (st ? " is-" + st.lv.toLowerCase() : "") + (main.length === 1 && main[0].t !== "text" ? " one" : "") + '">' +
      '<div class="drow-h">' + (single && r.in[0] ? '<span class="impw">' + impTag(r.in[0]) + "</span>" : "") + noteLabel(rowLabel(r), (function () {
        var refs = methodRefs([r.label, r.hint].concat(r.in.map(function (f) { return f.h; })));
        return (r.hint ? human(r.hint, r) : "") + (refs.length ? (r.hint ? "\n\n" : "") + "Rule: " + refs.join(", ") : "");
      })(), key) + stHtml + "</div>" +
      (r.hint && D.open["note:" + key] ? '<p class="dhint">' + esc(human(r.hint, r)) + "</p>" : "") +
      (st ? '<p class="dmsg">' + esc(st.m.replace(/^(BLOCK|WARN)\s*[—-]\s*/, "")) + "</p>" : notUsed(r) ? '<p class="dhint">Not used: nothing else to enter for this line.</p>' : rowInfo(r)) +
      '<div class="dgrid">' + main.map(function (f) { return control(f, single); }).join("") + "</div>";
    if (more.length) {
      h += '<button type="button" class="dmore" data-open="' + esc(key) + '">' + (open ? "Hide details" : "More details, optional (" + more.length + ")") + "</button>";
      if (open) h += '<div class="dgrid more">' + more.map(function (f) { return control(f, false); }).join("") + "</div>";
    }
    return h + "</div>";
  }
  /* ---------- "Which of these does your plant have?" checklists ---------- */
  var COMONO = { 18: 1, 19: 1, 20: 1, 21: 1 };
  function qtyField(r) { return r.in.filter(function (f) { return f.t === "num" && f.m; })[0]; }
  function zeroRow(r) {   // the workbook blocks this line until a quantity is entered ("0 if none")
    var st = (r.st || []).map(function (c) { return String(TPL.cells[c] || ""); }).join(" ");
    return /0 if none|0 is a valid|enter 0/.test(st) && !!qtyField(r);
  }
  function itemRow(r) {
    if (r.slot && !r.label) return false;
    if (r.s === "4 Production Input" && r.r >= 17 && r.r <= 27) return false;
    return !!qtyField(r) && (!!useField(r) || zeroRow(r));
  }
  function itemState(r) {   // "yes" | "no" | "" (not answered)
    var key = r.s + "!" + r.r, ch = (D.cl || {})[key], u = useField(r), q = qtyField(r), qv = q ? cur(q.c) : null;
    if (u) { var uv = cur(u.c); if (uv === "Used" || uv === "Yes") return "yes"; if (uv === "Not used" || uv === "No") return "no"; }
    if (typeof qv === "number" && qv > 0) return "yes";
    if (ch) return ch;
    if (q && q.c in D.inputs && D.inputs[q.c] === 0) return "no";
    return "";
  }
  function setItem(r, st) {
    var key = r.s + "!" + r.r, u = useField(r), q = qtyField(r);
    D.cl = D.cl || {}; D.cl[key] = st;
    if (st === "no") {
      if (u) { D.inputs[u.c] = u.o && u.o.indexOf("Not used") >= 0 ? "Not used" : "No"; clearRow(r, u.c); }
      else if (COMONO[r.r] && r.s === "4 Production Input") { clearRow(r, null); }
      else if (q) { clearRow(r, null); D.inputs[q.c] = 0; }
    } else if (st === "yes") {
      if (u && cur(u.c) !== "Used" && cur(u.c) !== "Yes") { D.inputs[u.c] = u.o && u.o.indexOf("Used") >= 0 ? "Used" : "Yes"; }
      if (q && D.inputs[q.c] === 0 && !u) delete D.inputs[q.c];
    }
    if (D.pre) Object.keys(D.pre).forEach(function (k) { if (FIELD[k] && FIELD[k].row === r) delete D.pre[k]; });
  }
  function shortName(r) { return String(rowLabel(r)).split(" (")[0].split(" — ")[0].replace(/ · .*$/, ""); }
  function checklist(items, sec) {
    var undecided = items.filter(function (r) { return !itemState(r); }).length;
    return '<div class="dcheck"><div class="dcheck-h"><b>Which of these does your plant have?</b><span>' +
      (undecided ? undecided + " not answered yet" : "All answered") + '</span></div><div class="chips">' +
      items.map(function (r) {
        var st = itemState(r);
        return '<button type="button" class="chip-i ' + (st || "un") + '" data-item="' + esc(r.s + "!" + r.r) + '" aria-pressed="' + (st === "yes") + '">' +
          (st === "yes" ? "✓ " : st === "no" ? "✕ " : "") + esc(shortName(r)) + "</button>";
      }).join("") + '</div><div class="dcheck-f"><button type="button" class="linkbtn" data-itemall="no" data-sec="' + esc(sec) + '">None of these at my plant</button>' +
      '<span class="note">Click once for “yes”, again for “no”. Lines marked “no” are hidden and recorded as not used / 0.</span></div></div>';
  }
  function reqProgress(n) {   // "Required fields: 12 of 15 filled"
    var tot = 0, done = 0;
    (ROWS_BY_STEP[n] || []).filter(shown).forEach(function (r) {
      if (itemRow(r) && itemState(r) === "no") return;
      if (notUsed(r)) return;
      if (itemRow(r) && itemState(r) !== "yes") return;   // optional items count only once answered "yes"
      r.in.forEach(function (f) { if (f.imp !== "req") return; tot++; var v = cur(f.c); if (v != null && v !== "") done++; });
    });
    if (!tot) return "";
    var pct = Math.round(done / tot * 100);
    return '<div class="dprog"><span>Required fields: <b>' + done + " of " + tot + '</b> filled</span><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
  }
  function stepBody(n) {
    if (n === FSTEP) return (D.facFrom && D.facFrom !== FSTEP ? '<p style="margin:0 0 8px"><button type="button" class="linkbtn" data-step="' + D.facFrom + '">← Back to step ' + D.facFrom + ", " + esc(STEPS[D.facFrom - 1].t) + "</button></p>" : "") + '<p class="dhint">Factors are chosen automatically from your answers and your region; nothing has to be entered here. If a supplier gave you a verified product carbon footprint (ISO 14067 / TfS / PACT, under 3 years old), enter it on its line with the source.</p>' + supplierPage();
    if (n === DQ_STEP) return dqrStep();
    if (n === LAST) return reviewStep();
    var rows = (ROWS_BY_STEP[n] || []).filter(shown), h = "", sec = null;
    if (n >= 3 && n <= 6 && !cur("3 Setup!C17")) h += '<div class="dissues"><b>Choose the production route first</b><span style="font-size:13px">The lines of this step depend on the route (step 2): without it the workbook treats every feed, catalyst and product line as not applicable, so they are hidden. <button type="button" class="linkbtn" data-go="2">Go to step 2 →</button></span></div>';
    if (TABLE_STEPS[n]) return h + tableStep(n, rows) + (n === 1 ? coordBlock() : "");
    if (n === 1) h += coordBlock();
    var bySec = {};
    rows.forEach(function (r) { if (itemRow(r)) (bySec[r.sec] = bySec[r.sec] || []).push(r); });
    slotRows(rows).forEach(function (r) {
      var s = r.addSlot ? null : r.sec;
      if (s && s !== sec) {
        h += '<h3 class="dsec">' + esc(human(s.replace(/^\d\.\d+[a-z]?\s+/, "").split(" — ")[0]).replace(/\s*\((?:rows?|lines?) [^)]*\)?$/, "")) + "</h3>";
        sec = s;
        if (s === "Fresh feedstock") { h += feedTable(rows.filter(function (x) { return x.sec === "Fresh feedstock"; })); return; }
        if ((bySec[s] || []).length >= 3) h += checklist(bySec[s], s);
      }
      if (r.sec === "Fresh feedstock") return;   // drawn as one table above
      if (!r.addSlot && (bySec[r.sec] || []).length >= 3 && itemRow(r) && itemState(r) === "no") return;   // answered "no": hidden
      h += rowHtml(r);
    });
    var hidden = (ROWS_BY_STEP[n] || []).length - rows.length;
    if (hidden > 0 && n >= 3 && n <= 6) h += '<p class="note">' + hidden + " line" + (hidden > 1 ? "s" : "") + " of the workbook do not apply to the selected route and are hidden.</p>";
    return h;
  }
  function coordBlock() {
    var tip = "Used only to place the plant on the benchmark map. Decimal degrees, e.g. 30.27 and 120.15.";
    return '<h3 class="dsec">Location for the benchmark map</h3><div class="ftable-w"><table class="ftable"><thead><tr><th>Question</th><th>Value</th></tr></thead><tbody>' +
      '<tr><td class="fname">' + noteLabel("Latitude (decimal degrees)", tip, "coords") + '</td><td><input id="d-lat" data-coord="lat" inputmode="decimal" placeholder="e.g. 30.27" value="' + esc(D.lat) + '"></td></tr>' +
      '<tr><td class="fname">' + noteLabel("Longitude (decimal degrees)", tip, "coords2") + '</td><td><input id="d-lon" data-coord="lon" inputmode="decimal" placeholder="e.g. 120.15" value="' + esc(D.lon) + '"></td></tr></tbody></table></div>';
  }
  /* Data quality → where the source's quantities and factor are entered */
  var DQ_WHERE = [[/feedstock/i, 3, "4 Production Input", 17], [/hydrogen/i, 3, "4 Production Input", 22], [/diluent|solvent|\bICA\b|\bCTA\b/, 3, "4 Production Input", 23],
    [/upstream of purchased fuels/i, 7, "5 Energy & Utilities", 68], [/fuel combustion/i, 7, "5 Energy & Utilities", 68], [/decoking|regenerator/i, 6, "4 Production Input", 148],
    [/residual/i, 6, "4 Production Input", 246], [/^flare/i, 6, "4 Production Input", 180], [/non-co/i, 6, "4 Production Input", 171],
    [/grid electricity/i, 7, "5 Energy & Utilities", 8], [/on-site (renewable|electricity)/i, 7, "5 Energy & Utilities", 13], [/steam/i, 7, "5 Energy & Utilities", 53],
    [/catalyst/i, 4, "4 Production Input", 66], [/chemical|additive/i, 4, "4 Production Input", 88], [/refrigerant/i, 4, "4 Production Input", 108],
    [/transport/i, 8, "6 Transport", 9], [/waste/i, 9, "7 Waste & CCUS", 7], [/water/i, 7, "5 Energy & Utilities", 84], [/gases/i, 7, "5 Energy & Utilities", 96], [/ccus/i, 9, "7 Waste & CCUS", 23]];
  function dqLinks(d) {
    var w = DQ_WHERE.filter(function (x) { return x[0].test(d.n); })[0], out = [];
    var m = /^(?:OVR-)?B\d+[a-z]?-(\d+)/.exec(d.fid || ""), fr = m ? +m[1] : null;
    if (fr && usedFactors().some(function (o) { return o.r === fr; })) out.push('<button type="button" class="linkbtn" data-facview="1" data-facrow="' + fr + '" data-tip="Open step 10 at this factor: enter a verified supplier factor (with its data year and source) to improve time, geography and precision.">Factor → step 10</button>');
    if (w) out.push('<button type="button" class="linkbtn" data-goto="' + w[1] + '" data-gorow="' + esc("row-" + w[2].split(" ")[0] + "-" + w[3]) + '" data-tip="' + esc(/^SITE|^OWN/.test(d.fid || "") ? "Open the step where you entered this measured data." : /^EST/.test(d.fid || "") ? "Open the step where this estimate comes from." : "Open the step where the quantities of this source are entered (how they are measured is your answer to “How were the activity data obtained?”).") + '">' + (/^SITE|^OWN|^EST/.test(d.fid || "") ? "Data" : "Quantities") + " → step " + w[1] + "</button>");
    return out.length ? '<span class="dqlinks">' + out.join("") + "</span>" : "";
  }
  function dqrStep() {
    var h = "", D8 = "8 DQR Assessment!", rows = (ROWS_BY_STEP[DQ_STEP] || []).filter(shown);
    if (!RES) {
      h += '<p class="dhint">The data-quality table appears once the calculation runs (steps 1–10 without blocking items). You can also continue to the review.</p>';
    } else {
      var q = RES.quality, ov = q.overall, cov = val(D8 + "H5"), prim = val(D8 + "J5"), stx = String(val(D8 + "K5") || "");
      var scaleTip = "Data quality rating (DQR), from 1 = best to 5 = weakest, as in the BEST PE method and TfS. Each emission source gets a score from four criteria (time, geography, technology, precision); the overall score weights them by their share of the footprint. It does not change the PCF: it tells the reader how reliable it is.";
      h += '<div class="rev"><div class="stat"><span class="hasnote" data-tip="' + esc(scaleTip) + '">Overall data quality</span><b>' + (typeof ov === "number" ? ov.toFixed(1) : "—") + ' <small style="font-size:12px;font-weight:400">/ 5</small></b><small style="display:block;margin-top:2px">' + esc(q.cls || "") + "</small></div>" +
        '<div class="stat"><span class="hasnote" data-tip="Share of the emissions whose source has been assessed (all questions answered).">Assessed</span><b>' + (typeof cov === "number" ? Math.round(cov * 100) + " %" : "—") + "</b></div>" +
        '<div class="stat"><span class="hasnote" data-tip="Share of the emissions based on your own measured data or supplier-specific factors, rather than library defaults.">Primary data</span><b>' + (typeof prim === "number" ? Math.round(prim * 100) + " %" : "—") + "</b></div></div>";
      if (/INCOMPLETE/.test(stx)) h += '<p class="note" style="margin:6px 0 0">' + esc(human(stx.replace(/^ASSESSMENT INCOMPLETE\s*—\s*/, "Not complete yet: "))) + "</p>";
      if (q.lim && q.lim.length) h += '<h3 class="dsec">What lowers your score most</h3><ol class="dlim">' + q.lim.map(function (l) { return "<li>" + esc(human(l)) + "</li>"; }).join("") + "</ol>";
      var Q1 = ["Yes — same technology / route", "Partly — similar technology", "No — different technology", "Unknown"];
      var Q2 = ["Measured / metered for the full period", "Calculated from measurements (mass or energy balance)", "Annualised from partial-period measurements", "Estimated", "Unknown"];
      var Q3 = ["Yes — verification reference held", "No", "Unknown"];
      var sel = function (col, d, list, cv) { return '<select data-cell="' + D8 + col + d.row + '" data-fid="' + esc(d.fid) + '"><option value="">—</option>' + list.map(function (o) { return "<option" + (o === cv ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select>"; };
      var th2 = function (t, tip) { return '<th><span class="hasnote" data-tip="' + esc(tip) + '">' + esc(t) + "</span></th>"; };
      var FULL = !!D.open.dqFull, NC = FULL ? 14 : 8;
      var mark = function (v, tip) { return v === 1 ? '<span class="crit ok" data-tip="' + esc(tip) + '">✓</span>' : v === 0 ? '<span class="crit no" data-tip="' + esc(tip) + '">✗</span>' : '<span class="note">—</span>'; };
      h += '<h3 class="dsec">Each emission source, largest first</h3><p class="dhint">Three questions per source. “Unknown” is an answer; blank is not. The factor and its source are filled in automatically.' +
        ' <button type="button" class="linkbtn" data-open="dqFull">' + (FULL ? "Simple view" : "Detailed view (as in Excel): see how each score is calculated") + "</button></p>" +
        '<div class="ftable-w"><table class="ftable dqt' + (FULL ? " full" : "") + '"><thead><tr><th>Emission source</th><th>Share</th>' +
        th2("Factor used", "Which factor the calculation used: the BEST library, your supplier factor (step 10), your plant's measured data, or an estimate. Hover the value for its ID and source.") +
        th2("Technology matches your route?", "Does the factor represent the technology actually used (e.g. a naphtha cracker for naphtha-based ethylene)?") +
        th2("How were the activity data obtained?", "How the quantity (tonnes, GJ, MWh …) was obtained: metered, calculated from measurements, annualised, or estimated.") +
        th2("Independently verified?", "Have the quantity and the factor been checked by a third party (auditor, verifier)?") +
        (FULL ? th2("Time", "Met when the factor's data year is no later than your reporting year and at most 3 years before it. Your own measurements count as current.") +
          th2("Geography", "Met when the factor represents your country (or the producing site for a supplier factor), or does not depend on region.") +
          th2("Technology", "Met when you answered “Yes — same technology / route” (your own plant measurements always meet it; estimates never do).") +
          th2("Precision", "Met when the activity data are metered or calculated from measurements AND the factor is a site measurement, a supplier-specific PCF or a physical property — not an industry average.") +
          th2("Criteria met", "How many of the four criteria are met (0–4).") : "") +
        th2("Score (1–5)", "Data quality rating of this source: 0 criteria → 5, 1 → 4, 2 → 3, 3 or 4 → 2, 4 and verified → 1.") +
        (FULL ? th2("Data type", "Data-type tier of the factor (1 = verified site data … 5 = estimate), as in the TfS data-quality table.") : "") + "<th></th></tr></thead><tbody>";
      q.dq.slice().sort(function (a, b) { return b.share - a.share; }).forEach(function (d) {
        var C = function (col) { var k = D8 + col + d.row; return (k in D.inputs) ? D.inputs[k] : d[col]; };
        var kind = /^OVR/.test(d.fid) ? "Your supplier factor" : /^OWN/.test(d.fid) ? "Your own factor" : /^SITE/.test(d.fid) ? "Your measured data" : /^EST/.test(d.fid) ? "Estimate" : "BEST library";
        var more = dqFields(d.row), key = "dq" + d.row, open = D.open[key], st = String(d.status || "");
        h += '<tr class="' + (/Incomplete|not/i.test(st) && !/Complete$/.test(st) ? "is-warn" : "") + '"><td class="fname">' + esc(d.n.split(" (")[0]) + (st && st !== "Complete" ? '<span class="fmsg lv-warn">' + esc(human(st)) + "</span>" : "") + "</td>" +
          '<td style="white-space:nowrap">' + (d.share * 100).toFixed(d.share < 0.01 ? 2 : 1) + " %</td>" +
          '<td><span class="hasnote" data-tip="' + esc("Factor ID: " + (d.fid || "—") + "\nSource: " + human(d.src || "—")) + '">' + esc(kind) + "</span>" +
            (FULL ? '<span class="fmsg" style="color:var(--muted)">' + esc(human([val(D8 + "F" + d.row), d.fid, val(D8 + "I" + d.row)].filter(function (x) { return x != null && x !== ""; }).join(" · "))) + "</span>" : "") + dqLinks(d) + "</td>" +
          "<td>" + sel("J", d, Q1, C("J")) + "</td><td>" + sel("K", d, Q2, C("K")) + "</td><td>" + sel("L", d, Q3, C("L")) + "</td>" +
          (FULL ? (function () {
            var src = human(String(val(D8 + "H" + d.row) || "")), yr = /data year:\s*([^·]*)/.exec(src);
            return "<td>" + mark(val(D8 + "Q" + d.row), "Factor data year: " + (yr ? yr[1].trim() : "see source") + " · reporting year " + (cur("3 Setup!C9") || "—")) + "</td>" +
              "<td>" + mark(val(D8 + "R" + d.row), "Factor geography: " + (val(D8 + "I" + d.row) || "—") + " · plant in " + (cur("3 Setup!C7") || "—")) + "</td>" +
              "<td>" + mark(val(D8 + "S" + d.row), "Your answer: " + (C("J") || "not answered")) + "</td>" +
              "<td>" + mark(val(D8 + "T" + d.row), "Activity data: " + (C("K") || "not answered")) + "</td>" +
              "<td><b>" + (val(D8 + "U" + d.row) === "" || val(D8 + "U" + d.row) == null ? "—" : val(D8 + "U" + d.row)) + "</b> / 4</td>";
          })() : "") +
          "<td><b>" + (d.dqr === "" || d.dqr == null ? "—" : (+d.dqr).toFixed(0)) + "</b>" + (FULL && (+d.dqr) === 1 ? '<span class="fmsg lv-ok">verified</span>' : "") + "</td>" +
          (FULL ? "<td>" + esc(val(D8 + "W" + d.row) == null ? "—" : String(val(D8 + "W" + d.row))) + "</td>" : "") +
          "<td>" + (more.length ? '<button type="button" class="linkbtn" data-open="' + key + '">' + (open ? "Hide" : "Details") + "</button>" : "") + "</td></tr>";
        if (open && more.length) h += '<tr><td colspan="' + NC + '"><p class="dhint" style="margin:0 0 6px">Optional. Q4–Q6 only matter for your own or a supplier factor. The compatibility checks confirm the factor uses the same boundary, GWP basis and units as the calculation.</p><div class="dgrid more">' + more.map(function (f) { return control(f, false); }).join("") + "</div></td></tr>";
      });
      h += "</tbody></table></div>";
      if (FULL) h += '<p class="note" style="margin:6px 0 0">Score = criteria met: 0 → 5, 1 → 4, 2 → 3, 3 → 2, 4 → 2, and 4 + independently verified → 1. Overall = average of the scores weighted by each source\'s emissions. Hover ✓ / ✗ to see why.</p>';
    }
    if (rows.length) h += tableStep(DQ_STEP, rows);
    return h;
  }
  function reviewStep() {
    var h = "", all = [];
    STEPS.slice(0, DQ_STEP).forEach(function (s) { stepIssues(s.n).forEach(function (i) { all.push({ s: s, i: i }); }); });
    globalIssues().forEach(function (g) { if (!g.step) all.push({ s: null, i: g }); });
    var blocks = all.filter(function (x) { return x.i.lv === "BLOCK"; }), warns = all.filter(function (x) { return x.i.lv !== "BLOCK"; });
    h += '<div class="rev"><div class="stat"><span>Blocking items</span><b>' + blocks.length + '</b></div><div class="stat"><span>Warnings</span><b>' + warns.length + "</b></div>" +
      '<div class="stat"><span>Fields filled</span><b>' + Object.keys(D.inputs).filter(function (k) { return D.inputs[k] !== null && D.inputs[k] !== ""; }).length + "</b></div></div>";
    if (all.length) {
      h += '<ul class="issues">' + blocks.concat(warns).slice(0, 40).map(function (x) {
        return '<li><span class="lv lv-' + x.i.lv.toLowerCase() + '">' + x.i.lv + '</span><span>' + esc(x.i.m.replace(/^(BLOCK|WARN)\s*[—-]\s*/, "")) +
          (x.i.row ? " — <i>" + esc(rowLabel(x.i.row)) + "</i>" : "") + (x.s ? ' <button type="button" class="linkbtn" data-go="' + x.s.n + '">Step ' + x.s.n + " →</button>" : "") + "</span></li>";
      }).join("") + "</ul>";
    }
    return h;
  }

  function paintStrip() {
    var el = $("dstrip"); if (!el) return;
    var t;
    if (busy) t = '<span class="status">Calculating…</span>';
    else if (RES) t = '<div class="dpcf">' + RES.pcf.toFixed(3) + "<small>t CO₂e / t " + grade() + "</small></div>" + '<span class="status">' + esc(RES.status.replace(/^CALCULATION /, "").toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); })) + "</span>";
    else if (!shownIssues(D.step) && D.step < LAST) t = '<div class="dpcf">—<small>your footprint appears here once the steps are filled in</small></div>';
    else t = '<div class="dpcf">—<small>footprint appears when nothing blocks</small></div><span class="status" style="background:#FBF3E4">' + esc((ERR || "Waiting for inputs").replace(/^BLOCKED — /, "Blocked: ")) + "</span>";
    el.innerHTML = t;
  }
  function ethWords(h) {   // the form code was written for PE: say "ethylene" where it means the declared product
    return h.replace(/the PE workbook/g, "the ethylene workbook")
      .replace(/\bPE plant\b/g, "ethylene plant").replace(/per t PE\b/g, "per t ethylene").replace(/\(illustrative HDPE plant\)/g, "(illustrative ethane cracker, US Gulf Coast)")
      .replace(/the declared polyethylene/g, "the declared ethylene").replace(/The declared polyethylene/g, "The declared ethylene").replace(/\bPE process\b/g, "ethylene process");
  }
  function paint() {
    try { paintInner(); }
    catch (e) {   // never leave a blank page: say what failed and offer a way out
      try { console.error(e); } catch (x) {}
      var m = $("results"); if (m && UI && UI.active()) m.innerHTML = '<div class="card panel"><h2>This step could not be displayed</h2><p class="sub">Error: ' + esc(e && e.message || e) +
        '</p><p class="note">Your entries are kept. <button type="button" class="linkbtn" data-step="1">Go to step 1</button> · <button type="button" class="linkbtn" id="d-clear">Start blank</button></p></div>';
    }
  }
  function paintInner() {
    if (!UI || !UI.active()) return;
    var aside = $("blocks"), main = $("results");
    if (!SPEC) { main.innerHTML = '<div class="card panel"><p class="empty">Loading the workbook…</p></div>'; return; }
    // sidebar
    aside.innerHTML = '<div class="block" style="padding-bottom:4px"><button type="button" class="linkbtn" id="d-menu">← Back to the start (online form or Excel template)</button></div><ol class="steps">' + STEPS.map(function (s) {
      var st = stepState(s.n), cnt = s.n < LAST && WB && s.n <= D.max && shownIssues(s.n) ? stepIssues(s.n).filter(function (i) { return i.lv === "BLOCK"; }).length : 0;
      return '<li><button type="button" data-step="' + s.n + '" class="st-' + st + (D.step === s.n ? " on" : "") + '"' + (st === "locked" ? " disabled" : "") + ">" +
        '<span class="sn">' + (st === "ok" ? "✓" : st === "block" ? "!" : s.n) + "</span><span>" + esc(s.t) + (cnt ? "<small>" + cnt + " to fix</small>" : "") + "</span></button></li>";
    }).join("") + '</ol><div class="block dfiles"><label class="linkbtn" for="d-file2" style="cursor:pointer">Open a filled template (.xlsx)</label><input type="file" id="d-file2" accept=".xlsx,.xlsm" hidden>' +
      (HAS_DL ? '<button type="button" class="linkbtn" id="d-save">Save my data as Excel (.xlsx)</button><button type="button" class="linkbtn" id="d-blank">Download the blank template</button>' : "") + '<span><button type="button" class="linkbtn" id="d-example">Load the worked example</button> · <button type="button" class="linkbtn" id="d-clear">Start blank</button></span>' +
      '<p class="note" style="margin:6px 0 0">Your entries are kept in this browser only.</p></div>';
    // main
    var s = STEPS[D.step - 1], h = "";
    var asideCard = aside && aside.closest("aside");
    if (asideCard) asideCard.hidden = !D.started;
    var lay = main.closest(".layout"); if (lay) lay.classList.toggle("solo", !D.started);
    if (!D.started) {
      var nIn = Object.keys(D.inputs || {}).filter(function (k) { return D.inputs[k] !== null && D.inputs[k] !== "" && !/^3 Setup!C(9|13|46)$/.test(k) && !(D.auto && D.auto[k]); }).length;
      var tplOK = HAS_DL;
      h += '<div class="card panel choose"><h2>How do you want to enter your data?</h2><p class="sub">Both give the same result.</p><div class="choices">' +
        '<div class="choice"><b>Fill in online</b><span>Twelve short steps. Only the lines that apply to your route are shown. Each step is checked before you continue.</span>' +
          (nIn ? '<span class="choice-acts"><button type="button" class="btn btn-primary" id="d-online">Continue where you left off (step ' + D.step + ')</button><button type="button" class="linkbtn" id="d-clear">Start a new blank form</button></span>'
               : '<span class="choice-acts"><button type="button" class="btn btn-primary" id="d-online">Start online</button></span>') + "</div>" +
        '<div class="choice"><b>Fill the Excel template</b><span>Work offline with your team in the Excel template, then upload it here. The file is read in your browser and never sent anywhere; you then review it step by step.</span>' +
          '<ol class="choice-steps"><li>Download the template, pre-filled with the BEST reference plant' + (tplOK ? '<span class="choice-acts"><button type="button" class="btn btn-primary" id="d-exxl">Download the pre-filled template</button><button type="button" class="linkbtn" id="d-blank2">or a blank one</button></span>' : (ETH ? ' — the ethylene Excel file will be available here soon' : ' — not available in this view')) + "</li>" +
          "<li>Replace the reference values with your plant's data in the yellow cells (green cells are editable defaults)</li><li>Upload it: " + '<label class="linkbtn" for="d-file" style="cursor:pointer">choose your .xlsx file</label></li></ol></div></div>' +
        '<input type="file" id="d-file" accept=".xlsx,.xlsm" hidden>' + noticeHtml() +
        '<p class="note" style="margin:12px 0 0">Want to see how it works first? <button type="button" class="linkbtn" id="d-example2">Load the worked example</button> (illustrative HDPE plant).</p></div>';
      main.innerHTML = ETH ? ethWords(h) : h; return;
    }
    if (D.view === "factors") D.view = null;
    if (false) {
      h += '<div class="card dstrip-card"><div id="dstrip" class="dstrip"></div></div>' + noticeHtml() +
        '<div class="card panel"><p class="dstep">Optional</p><h2>Supplier-specific emission factors</h2><p class="sub">Only if a supplier gave you a verified product carbon footprint (ISO 14067 / TfS / PACT, under 3 years old). Otherwise the calculation uses the BEST library value.</p>';
      h += supplierPage();
      h += '<div class="dnav"><button type="button" class="btn btn-ghost" id="d-facback">← Back to step ' + D.step + "</button><span></span></div></div>";
      main.innerHTML = h; paintStrip(); return;
    }
    var issues = D.step < LAST ? stepIssues(D.step) : [], blocks = issues.filter(function (i) { return i.lv === "BLOCK"; });
    QUIET = D.step < LAST && !shownIssues(D.step);
    var shownList = QUIET ? [] : issues;
    ISSUE_AT = {};
    issues.forEach(function (i) { if (i.row) { var k = rowId(i.row), o = ISSUE_AT[k]; if (!o || (o.lv !== "BLOCK" && i.lv === "BLOCK")) ISSUE_AT[k] = { lv: i.lv === "BLOCK" ? "BLOCK" : "WARN", m: i.m }; } });
    h += '<div class="card dstrip-card"><div id="dstrip" class="dstrip"></div></div>';
    h += noticeHtml();
    h += prefillBanner(D.step);
    if (cur("3 Setup!C46") === "Example case") h += '<div class="dnotice"><span><b>Worked-example mode.</b> You are editing an illustrative plant; results are labelled EXAMPLE and cannot be sent to BEST. When the data is yours, switch to your-own-data mode: the workbook then checks that no example values are left.</span><button type="button" class="linkbtn" id="d-mine">Switch to my own data</button></div>';
    var preB = (D.from && D.from !== D.step && STEPS[D.from - 1] && D.step !== FSTEP ? '<p style="margin:0 0 8px"><button type="button" class="linkbtn" data-step="' + D.from + '">← Back to step ' + D.from + ", " + esc(STEPS[D.from - 1].t) + "</button></p>" : "") + (D.step < FSTEP ? reqProgress(D.step) : "");
    h += '<div class="card panel"><p class="dstep">Step ' + s.n + " of " + LAST + "</p><h2>" + esc(s.t) + '</h2><p class="sub">' + esc(s.d) + "</p>" + preB + (D.step < LAST ? issueList(shownList) : "") + stepBody(D.step);
    if (D.step < LAST) {
      h += '<div class="dnav">' + (D.step > 1 ? '<button type="button" class="btn btn-ghost" data-step="' + (D.step - 1) + '">← Back</button>' : "<span></span>") +
        "<div>" + (blocks.length && !QUIET ? '<span class="dblock">' + blocks.length + " item" + (blocks.length > 1 ? "s" : "") + ' to fix before continuing · <button type="button" class="linkbtn" id="d-skip">continue anyway</button></span>' : "") +
        '<button type="button" class="btn btn-primary" id="d-next"' + ((blocks.length && !QUIET) || busy ? " disabled" : "") + ">" + (D.step === DQ_STEP ? "Review" : "Continue") + " →</button></div></div>";
    }
    h += "</div>";
    if (D.step === LAST && RES) h += submitPanel();
    if (D.step === LAST) h += RES ? UI.calcPanelsFor(RES, { label: "your PCF, t CO₂e / t " + grade(), check: D.inputs["3 Setup!C46"] === "Example case" ? "Worked example (illustrative plant) — the BEST Excel workbook gives " + EXAMPLE_PCF.toFixed(3) + "." : "" }) : '<div class="card panel"><h2>No footprint yet</h2><p class="sub">The workbook\'s checks still block the calculation. Fix the blocking items listed above.</p></div>';
    main.innerHTML = ETH ? ethWords(h) : h;
    paintStrip();
    if (D.step === LAST && RES) UI.drawAll(RES);
  }

  function noticeHtml() {
    if (!D.notice) return "";
    return '<div class="dnotice ' + D.notice.kind + '"><span>' + esc(D.notice.text) + '</span>' + (D.notice.kind === "info" ? "" : '<button type="button" class="linkbtn" id="d-dismiss">Dismiss</button>') + "</div>";
  }
  /* ---------- events ---------- */
  function todayDefaults() {   // a new blank form starts with this year and today's date (both can be changed)
    var now = new Date();
    if (!("3 Setup!C9" in D.inputs)) D.inputs["3 Setup!C9"] = now.getFullYear();
    if (!("3 Setup!C13" in D.inputs)) D.inputs["3 Setup!C13"] = isoToSerial(now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0"));
  }
  function setInput(cell, raw, el) {
    var eum = /^5 Energy & Utilities!EU(\d+)$/.exec(cell);
    if (eum) { euSet(+eum[1], raw); save(); recalc(); return; }
    var f = FIELD[cell] || (/^5 Energy & Utilities!(X|Y|Z|AA|AB|AC|AD)(6[89]|7[0-5])$/.test(cell) ? { t: "num" } : { t: el && el.tagName === "SELECT" ? "select" : "text" });
    var v;
    if (raw === "" || raw == null) v = undefined;
    else if (f.t === "num") { var n = Number(String(raw).replace(/[,\s]/g, "")); v = isNaN(n) ? raw : n; }
    else if (f.t === "date") v = isoToSerial(raw);
    else v = raw;
    if (v === undefined) delete D.inputs[cell]; else D.inputs[cell] = v;
    if (D.pre) delete D.pre[cell];
    if (D.auto) delete D.auto[cell];
    var om = /^10 Reference Factors!M(\d+)$/.exec(cell);   // own factor: boundary set automatically (can be changed)
    if (om && !(+om[1] >= 204 && +om[1] <= 218)) { var qq = "10 Reference Factors!Q" + om[1]; if (v === undefined) delete D.inputs[qq]; else if (!D.inputs[qq]) D.inputs[qq] = "Cradle-to-gate"; }
    var lm = /^10 Reference Factors!M(\d+)$/.exec(cell);   // a heating value (B.17) has no "boundary": record it as "Other — see source"
    if (lm && +lm[1] >= 204 && +lm[1] <= 218) { var qk = "10 Reference Factors!Q" + lm[1]; if (v === undefined) delete D.inputs[qk]; else if (!D.inputs[qk]) D.inputs[qk] = "Other — see source"; }
    if (f.row && USE_RE.test(f.h || "") && (v === "Not used" || v === "No")) clearRow(f.row, cell);
    if (f.row && D.cl && typeof v === "number" && v > 0) delete D.cl[f.row.s + "!" + f.row.r];
    save(); recalc();
  }
  document.addEventListener("change", function (e) {
    if (!isActive()) return;
    var t = e.target;
    if (t.type === "file") { if (t.files && t.files[0]) loadFile(t.files[0]); t.value = ""; return; }
    if (t.dataset && t.dataset.coord) { D[t.dataset.coord] = t.value.trim(); save(); return; }
    if (t.dataset && t.dataset.cell) {
      if (t.dataset.fid) { var row = t.dataset.cell.replace(/^.*![A-Z]+/, ""); D.inputs["8 DQR Assessment!P" + row] = t.dataset.fid; }
      setInput(t.dataset.cell, t.value, t);
    }
  }, true);
  document.addEventListener("click", function (e) {
    if (!isActive()) return;
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.goto) {
      D.from = D.step; D.view = null; D.step = +b.dataset.goto; save(); paint(); window.scrollTo(0, 0);
      var gr = document.getElementById(b.dataset.gorow) || document.querySelector(".panel table.ftable");
      if (gr) { gr.scrollIntoView({ block: "center" }); gr.classList.add("flash"); setTimeout(function () { gr.classList.remove("flash"); }, 1800); }
      e.stopPropagation(); return;
    }
    if (b.dataset.facview) {
      if (D.step !== FSTEP) D.facFrom = D.step;
      D.view = null; D.step = FSTEP; save(); paint(); window.scrollTo(0, 0);
      var fr = b.dataset.facrow && document.getElementById("fac-" + b.dataset.facrow);
      if (fr) { fr.scrollIntoView({ block: "center" }); fr.classList.add("flash"); var inp = fr.querySelector("input"); if (inp) inp.focus({ preventScroll: true }); }
      e.stopPropagation(); return;
    }
    if (b.id === "d-facview") { D.view = D.view === "factors" ? null : "factors"; save(); paint(); window.scrollTo(0, 0); return; }
    if (b.id === "d-facback") { D.view = null; save(); paint(); window.scrollTo(0, 0); return; }
    if (b.dataset.step) { D.view = null; D.from = null; var n = +b.dataset.step; if (n <= D.max || n === D.step - 1) { D.step = n; save(); paint(); window.scrollTo(0, 0); } e.stopPropagation(); return; }
    if (b.id === "d-next" && !shownIssues(D.step)) {   // first try: show what is missing instead of moving on
      var bl = stepIssues(D.step).filter(function (i) { return i.lv === "BLOCK"; });
      D.tried = D.tried || {}; D.tried[D.step] = 1;
      if (bl.length) { save(); paint(); var di = document.querySelector(".dissues"); if (di) di.scrollIntoView({ block: "start", behavior: "smooth" }); e.stopPropagation(); return; }
    }
    if (b.id === "d-next" || b.id === "d-skip") { D.step = Math.min(LAST, D.step + 1); D.max = Math.max(D.max, D.step); save(); paint(); window.scrollTo(0, 0); e.stopPropagation(); return; }
    if (b.dataset.jump) {
      var cj = b.dataset.cellj, f = cj && FIELD[cj];
      if (f && !f.m && f.row) { var k = f.row.s + "!" + f.row.r; if (!D.open[k]) { D.open[k] = true; save(); paint(); } }   // the field sits under "Details": open them
      var el = document.getElementById(b.dataset.jump), inp = cj ? document.getElementById("d-" + cj.replace(/[^A-Za-z0-9]/g, "_")) : null;
      if (el) { (inp || el).scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1600); }
      if (inp) { inp.classList.add("need"); setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 400); }
      return;
    }
    if (b.dataset.go) { D.step = +b.dataset.go; save(); paint(); window.scrollTo(0, 0); return; }
    if (b.dataset.rmslot) { removeSlotRow(b.dataset.rmslot); save(); recalc(true); paint(); return; }
    if (b.dataset.slot) { D.slots[b.dataset.slot] = slotShown(b.dataset.slot) + 1; save(); paint(); return; }
    if (b.dataset.open) { D.open[b.dataset.open] = !D.open[b.dataset.open]; save(); paint(); return; }
    if (b.id === "d-mine") { D.inputs["3 Setup!C46"] = "User data"; save(); recalc(true); return; }
    if (b.id === "d-clearex") { exampleCells().forEach(function (k) { if (TPL.cells[k] != null && TPL.cells[k] !== "") D.inputs[k] = null; else delete D.inputs[k]; }); save(); recalc(true); return; }
    if (b.dataset.item) {
      var ri = SPEC.rows.filter(function (x) { return x.s + "!" + x.r === b.dataset.item; })[0];
      if (ri) { var cs = itemState(ri); setItem(ri, cs === "yes" ? "no" : "yes"); save(); recalc(); paint(); }
      return;
    }
    if (b.dataset.itemall) {
      var sname = b.dataset.sec;
      (ROWS_BY_STEP[D.step] || []).filter(function (x) { return x.sec === sname && shown(x) && itemRow(x); }).forEach(function (x) { setItem(x, "no"); });
      save(); recalc(); paint(); return;
    }
    if (b.id === "d-pre") { prefill(); save(); recalc(true); paint(); return; }
    if (b.id === "d-unpre") { unprefill(); save(); recalc(true); paint(); return; }
    if (b.id === "d-save") { saveXlsx(false); return; }
    if (b.id === "d-blank" || b.id === "d-blank2") { saveXlsx(true); return; }
    if (b.id === "d-exxl") { saveXlsx(false, true); return; }
    if (b.id === "d-menu") { D.started = false; D.notice = null; save(); paint(); window.scrollTo(0, 0); return; }
    if (b.id === "d-send") { send(); return; }
    if (b.id === "d-dlres") {
      var su = submission(), lines = [["product", su.grade], ["route", su.route], ["country", su.country], ["city", su.city], ["reporting_year", su.year], ["latitude", su.lat], ["longitude", su.lon],
        ["pcf_tCO2e_per_t", su.pcf], ["dqr", su.dqr], ["dqr_class", su.dqrClass], ["generated", new Date().toISOString().slice(0, 10)]];
      var csv = "field,value\n" + lines.map(function (l) { return l[0] + ',"' + String(l[1] == null ? "" : l[1]).replace(/"/g, '""') + '"'; }).join("\n") + "\n";
      browserSave({ filename: "BEST_" + CFG.product + "_PCF_result.csv", data: csv, type: "text/csv" }); return;
    }
    if (b.id === "d-dismiss") { D.notice = null; save(); paint(); return; }
    if (b.id === "d-online") { D.started = true; todayDefaults(); save(); recalc(true); paint(); return; }
    if (b.id === "d-example" || b.id === "d-example2") { D.inputs = exampleInputs(); D.started = true; D.max = LAST; D.step = 1; D.lat = ETH ? "29.73" : "30.27"; D.lon = ETH ? "-95.10" : "120.15"; D.notice = null; D.pre = {}; D.prefilled = false; save(); recalc(true); paint(); return; }
    if (b.id === "d-clear") { D = { inputs: {}, step: 1, max: 1, lat: "", lon: "", started: true, slots: {}, open: {}, dqr: {}, ver: 2 }; todayDefaults(); save(); recalc(true); paint(); return; }
  }, true);
  function isActive() { return !!(UI && UI.active()); }

  return {
    attach: function (ui) { UI = ui; },
    render: function () { ensure(); paint(); if (SPEC && !WB) recalc(true); },
    redraw: function () { if (UI && UI.active() && D.step === LAST && RES) UI.drawAll(RES); },
    _state: function () { return { extraFields: extraFields, colName: colName, SPEC: SPEC, human: human, buildWorkbook: buildWorkbook, readWorkbook: readWorkbook, loadFile: loadFile, D: D, RES: RES, ERR: ERR, val: val, stepIssues: stepIssues, exampleInputs: exampleInputs, run: run }; },
    supported: function (product) { return product === CFG.product; }
  };
  }
  window.BestDetail = makeDetail({ product: "PE", key: "best-detailed-pe-v1", examplePcf: 1.587982, spec: "spec-pe.json?v=13", template: "pe-v3-template.json?v=13", example: "pe-v3-example.json", xlsx: "pe-v3-template.xlsx.b64.txt" });
  window.BestDetailEth = makeDetail({ product: "Ethylene", key: "best-detailed-eth-v1", examplePcf: 0.74305, spec: "spec-eth.json?v=13", template: "ethylene-v2-template.json?v=13", example: "ethylene-v2-example.json", xlsx: null });
})();
