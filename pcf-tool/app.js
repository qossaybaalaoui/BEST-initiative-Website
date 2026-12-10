/* BEST Chemicals — PCF tool (preview).
   Step 1: page skeleton — product switch, mode tabs, input blocks, result placeholders.
   Later steps plug in: benchmark (stats.js + database), calculation (engine.js + Excel models). */
(function () {
  "use strict";

  var ICON = {
    setup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
    prod: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V10l6 4V10l6 4V4h6v17z"/></svg>',
    energy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    pcf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
  };

  var REGIONS = ["North America", "China", "Europe", "Middle East / GCC"];   // the list (Setup C16)
  var ETH_SOURCES = [   // the list (Setup C30 · Sheet 10 B.1)
    "Supplier-specific verified PCF",
    "Regional average — supplier unknown",
    "Steam cracking — light gas feed (ethane, propane, butane, NGL)",
    "Steam cracking — mixed feed (gas + liquid), industry average",
    "Steam cracking — mixed feed, US industry-average H₂ handling",
    "Steam cracking — mixed feed, by-product H₂ burned on site",
    "Steam cracking — mixed feed, by-product H₂ separated and sold",
    "Steam cracking — naphtha / liquid feed, operational",
    "Steam cracking — naphtha feed, modelled (100 % petroleum feed)",
    "Steam cracking — dedicated NGL feed, modelled",
    "Methanol-to-olefins — coal-derived methanol (qualified)",
    "Methanol-to-olefins — natural-gas-derived methanol (qualified)"
  ];

  /* Base cases for the quick calculation: a complete workbook the user's key inputs are written into. */
  var BASES = {
    Ethylene: {
      eth: { label: "Ethane steam cracking", note: "Base case: worked example — ethane cracker, US Gulf Coast, 1 Mt/yr", grade: "Ethylene", model: "ethylene-v2-example.json", excel: 0.7430499768704237,
        scale: "eth",
        map: { region: "3 Setup!C16", prod: "4 Production Input!F115", feed: ["4 Production Input!F17", { "4 Production Input!Z17": 2000 }],
          fg: "5 Energy & Utilities!F68",
          ng: { split: { "5 Energy & Utilities!F69": 1000000, "5 Energy & Utilities!F70": 580000 } },
          grid: ["5 Energy & Utilities!C8", { "5 Energy & Utilities!C7": 110000 }],
          steam: ["5 Energy & Utilities!C53", { "5 Energy & Utilities!C59": 5077000 }],
          prop: "4 Production Input!F116", c4: "4 Production Input!F117", pygas: "4 Production Input!F120", ccus: "7 Waste & CCUS!G26" },
        ccusChain: ["G33", "G35", "G39", "G43", "G46", "G47", "G48", "G102"].map(function (c) { return "7 Waste & CCUS!" + c; }),
        v: { region: "North America", prod: 1000000, feed: 1250000, fg: 175000, ng: 1580000, grid: 0, steam: 0, prop: 18750, c4: 22500, pygas: 28750, ccus: 123300 } }
    },
    PE: {
      hdpe: { label: "HDPE — Gas Phase Process", note: "Base case: worked example — HDPE gas phase, China", grade: "HDPE", model: "pe-v3-example.json", excel: 1.587982564175907, scale: "pe",
        map: { region: "3 Setup!C16", ethsrc: "3 Setup!C30", prod: "4 Production Input!F115", feed: ["4 Production Input!F17", { "4 Production Input!Z17": 400 }],
          com: ["4 Production Input!F19", { "4 Production Input!Z19": 50 }], grid: ["5 Energy & Utilities!C8", { "5 Energy & Utilities!C7": 125000 }],
          ng: { split: { "5 Energy & Utilities!F68": 18000, "5 Energy & Utilities!F69": 1125000, "5 Energy & Utilities!F70": 54000 } },
          steam: ["5 Energy & Utilities!C53", { "5 Energy & Utilities!C59": 95000 - 47500 }],
          offspec: "4 Production Input!F116", wax: "4 Production Input!F117" },
        v: { region: "China", ethsrc: ETH_SOURCES[8], prod: 296800, feed: 297000, com: 3500, grid: 0, ng: 1197000, steam: 47500, offspec: 1200, wax: 600 } }
    }
  };
  var LATER_ROUTES = {
    Ethylene: ["Naphtha steam cracking", "LPG steam cracking", "Gas oil steam cracking", "Condensate steam cracking", "Methanol-to-olefins (gas)", "Methanol-to-olefins (coal)"],
    PE: ["LDPE — Tubular Reactor", "LDPE — Autoclave Reactor", "HDPE — Slurry Loop Process", "HDPE — Stirred Tank Process", "HDPE — Solution Process", "LLDPE — Gas Phase", "LLDPE — Solution Process"]
  };

  var MODES = [
    { k: "bench", n: 1, label: "I know my PCF", sub: "benchmark" },
    { k: "full", n: 2, label: "Detailed assessment", sub: "your plant data, step by step" }
  ];

  var S = { product: "PE", mode: "bench", base: { Ethylene: "eth", PE: "hdpe" }, vals: {}, bench: { Ethylene: { grade: "Ethylene", region: "", pcf: "" }, PE: { grade: "LDPE", region: "", pcf: "" } } };
  var HL = "", DQR = { Ethylene: {}, PE: {} };   // user's data-quality answers per source row
  var Q1 = ["Yes — same technology / route", "Partly — similar technology", "No — different technology", "Unknown"];
  var Q2 = ["Measured / metered for the full period", "Calculated from measurements (mass or energy balance)", "Annualised from partial-period measurements", "Estimated", "Unknown"];
  var Q3 = ["Yes — verification reference held", "No", "Unknown"];   // region highlighted on the published-values chart
  function baseCfg() { return BASES[S.product][S.base[S.product]]; }
  function resetVals() { var b = baseCfg(); S.vals[S.product + ":" + S.base[S.product]] = JSON.parse(JSON.stringify(b.v)); }
  function vals() { var k = S.product + ":" + S.base[S.product]; if (!S.vals[k]) resetVals(); return S.vals[k]; }

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(n) { return (n === "" || n == null) ? "" : Number(n).toLocaleString("en-US"); }

  /* ---------- header ---------- */
  function renderHeader() {
    $("product").innerHTML = ["Ethylene", "PE"].map(function (p) {
      return '<button type="button" data-p="' + p + '" aria-pressed="' + (S.product === p) + '">' + (p === "PE" ? "Polyethylene" : p) + "</button>";
    }).join("");
    $("modes").innerHTML = MODES.map(function (m) {
      return '<button role="tab" type="button" data-m="' + m.k + '" aria-selected="' + (S.mode === m.k) + '"' + (m.off ? " disabled" : "") +
        '><span class="num">' + m.n + "</span>" + m.label + " <small>· " + m.sub + "</small></button>";
    }).join("");
    var prod = S.product === "PE" ? "polyethylene" : "ethylene";
    if (S.mode === "bench") {
      $("title").textContent = "How does my " + prod + " compare?";
      $("lead").textContent = "Enter a product carbon footprint you already have. See its BEST / BETTER / GOOD tier and where it sits among published values for the same product.";
    } else if (S.mode === "full") {
      $("title").textContent = "Assess the footprint of my " + prod;
      $("lead").textContent = "Enter your plant's data step by step, online or in the Excel template. Each step is checked before you continue; the footprint, its tier and the charts are calculated in your browser.";
    } else {
      $("title").textContent = (S.mode === "full" ? "Assess the footprint of my " : S.mode === "standard" ? "Calculate the footprint of my " : "Estimate the footprint of my ") + prod;
      $("lead").textContent = S.mode === "quick" ? "Enter about ten plant figures. The tool runs the BEST calculator on a complete base case, replaces the key inputs with yours and scales the rest to your production."
        : S.mode === "standard" ? "Plant figures plus co-products sold and carbon capture. The tool runs the BEST calculator on a complete base case, replaces these inputs with yours and scales the rest to your production."
        : "Standard inputs plus the data-quality questions for each emission source. Results add the data quality rating (DQR), the calculator's checks and its open issues.";
    }
  }

  /* ---------- inputs ---------- */
  function field(o) {
    var id = "f-" + o.k, ctrl;
    if (o.options) {
      ctrl = '<select id="' + id + '" data-k="' + o.k + '">' + o.options.map(function (op) {
        var v = typeof op === "string" ? op : op.v, l = typeof op === "string" ? op : op.l;
        return '<option value="' + esc(v) + '"' + (op.off ? " disabled" : "") + (String(o.val) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>";
      }).join("") + "</select>";
    } else {
      ctrl = '<input id="' + id + '" data-k="' + o.k + '" inputmode="decimal" value="' + esc(fmt(o.val)) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + ">";
    }
    return '<div class="field"><label for="' + id + '">' + esc(o.label) + '</label><div class="row">' + ctrl +
      (o.unit ? '<span class="unit">' + esc(o.unit) + "</span>" : "") + "</div>" + (o.hint ? '<div class="hint">' + o.hint + "</div>" : "") + "</div>";
  }
  function renderDqr() {
    var el = $("dqr-block"); if (!el) return;
    var r = calc.res, b = baseCfg();
    if (!r || r.grade !== b.grade) { el.innerHTML = '<div class="block"><h3><span class="ico">' + ICON.pcf + '</span>Data quality (DQR)</h3><p class="note" style="margin:0">Questions appear after the first calculation.</p></div>'; return; }
    var opt = function (list, val) { return '<option value="">— not answered —</option>' + list.map(function (o) { return '<option' + (o === val ? " selected" : "") + ">" + esc(o) + "</option>"; }).join(""); };
    var rows = r.quality.dq.slice().sort(function (a, c) { return c.share - a.share; }).map(function (d) {
      var re = d.P && d.fid && d.P !== d.fid;
      return '<div class="dq"><div class="dq-h"><b>' + esc(d.n.split(" (")[0]) + '</b><span>' + (d.share * 100).toFixed(d.share < 0.01 ? 2 : 1) + " % · DQR " + (d.dqr === "" || d.dqr == null ? "—" : d.dqr) + "</span></div>" +
        (re || /incomplete|reconfirm/i.test(d.status) ? '<div class="dq-warn">' + esc(re ? "Factor changed — answer again to confirm" : d.status) + "</div>" : "") +
        '<label>Technology matches your route?<select data-dqr="' + d.row + ':J">' + opt(Q1, d.J) + "</select></label>" +
        '<label>How were the activity data obtained?<select data-dqr="' + d.row + ':K">' + opt(Q2, d.K) + "</select></label>" +
        '<label>Independently verified?<select data-dqr="' + d.row + ':L">' + opt(Q3, d.L) + "</select></label></div>";
    }).join("");
    el.innerHTML = '<div class="block"><h3><span class="ico">' + ICON.pcf + '</span>Data quality (DQR)</h3><p class="hint" style="margin:0 0 10px;font-size:12px;color:var(--muted)">One set of questions per emission source, largest first. Prefilled with the worked example\'s answers; time and geography are scored automatically from the factor used.</p>' + rows + "</div>";
  }
  function regionsFor(grade) {
    var c = {}; peers(grade).forEach(function (r) { c[r.region] = (c[r.region] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (k) { return { v: k, l: k + " (" + c[k] + ")" }; });
  }
  function block(icon, title, sheet, inner) {
    return '<div class="block"><h3><span class="ico">' + ICON[icon] + "</span>" + title + (sheet ? '<span class="sheet">' + sheet + "</span>" : "") + "</h3>" + inner + "</div>";
  }

  if (!(window.claude && window.claude.use)) { var bd = document.querySelector(".badge"); if (bd) bd.textContent = "Preview"; }
  function DET() { return S.product === "Ethylene" && window.BestDetailEth ? window.BestDetailEth : window.BestDetail; }
  function renderInputs() {
    var h = "", asideEl = document.querySelector("aside.inputs");
    if (asideEl) asideEl.hidden = false; var lay = document.querySelector(".layout"); if (lay) lay.classList.remove("solo");   // the detailed start page hides them again
    $("in-title").textContent = S.mode === "full" ? "Steps" : "Your inputs";
    $("go-block").hidden = S.mode === "full";
    if (S.mode === "full") { $("reset").style.visibility = "hidden"; return; }
    if (S.mode === "bench") {
      var b = S.bench[S.product];
      var grades = S.product === "PE" ? ["HDPE", "LDPE", "LLDPE"] : ["Ethylene"];
      h += block("setup", "Product", "", field({ k: "grade", label: "Product", options: grades, val: b.grade }));
      h += block("pcf", "Your footprint", "", field({ k: "pcf", label: "Product carbon footprint (cradle-to-gate)", unit: "kg CO₂e / kg", val: b.pcf, ph: S.product === "PE" ? "e.g. 1.588" : "e.g. 0.743",
        hint: "Same as t CO₂e per t of product. Cradle-to-gate, 1 kg at the factory gate (BEST declared unit)." }));
      $("go-note").textContent = "Results update as you type. Your value stays in your browser.";
    } else {
      var v = vals(), isPE = S.product === "PE", base = S.base[S.product];
      var routes = Object.keys(BASES[S.product]).map(function (k) { return { v: k, l: BASES[S.product][k].label }; })
        .concat(LATER_ROUTES[S.product].map(function (r) { return { v: "", l: r + " (coming)", off: true }; }));
      var setup = field({ k: "base", label: "Production route", options: routes, val: base, hint: esc(baseCfg().note) }) +
        field({ k: "region", label: "Region for default factors", options: REGIONS, val: v.region });
      if (isPE) setup += field({ k: "ethsrc", label: "Where your ethylene comes from", options: ETH_SOURCES, val: v.ethsrc, hint: "In the worked example the ethylene feed is 76 % of gross emissions." });
      h += block("setup", "Setup", "", setup);
      var unitP = isPE ? "t PE / yr" : "t / yr";
      var prod = field({ k: "prod", label: (isPE ? "PE" : "Ethylene") + " produced (on-spec)", unit: unitP, val: v.prod }) +
        field({ k: "feed", label: isPE ? "Fresh ethylene feed" : "Ethane feed", unit: "t / yr", val: v.feed,
          hint: isPE ? "Expected PE yield: 0.80–1.02 t PE per t of ethylene + comonomer. Worked example: 1.00." : "Worked example: 1.25 t ethane per t ethylene." });
      if (isPE && base === "hdpe") prod += field({ k: "com", label: "Comonomer (1-hexene)", unit: "t / yr", val: v.com, hint: "Worked example: 3,500 t/yr (about 12 kg per t PE)." });
      h += block("prod", "Production", "", prod);
      var en = "";
      if (!isPE) en += field({ k: "fg", label: "Internal fuel gas burned (tail gas, hydrogen)", unit: "t / yr", val: v.fg, hint: "Worked example: 175,000 t/yr." });
      en += field({ k: "ng", label: "Natural gas burned", unit: "GJ / yr", val: v.ng }) +
        field({ k: "grid", label: "Grid electricity bought", unit: "MWh / yr", val: v.grid, hint: isPE ? "Worked example: 0 — the plant makes its own power (gas turbine + solar)." : "Worked example: 0 — the plant makes its own power (gas and steam turbines)." });
      en += field({ k: "steam", label: "Steam bought", unit: "GJ / yr", val: v.steam, hint: isPE ? "" : "Worked example: 0 — steam is raised on site." });
      h += block("energy", "Energy & utilities", "", en);
      if (S.mode === "standard" || S.mode === "full") {
        var co = isPE ? field({ k: "offspec", label: "Off-spec / transition resin sold", unit: "t / yr", val: v.offspec, hint: "Worked example: 1,200 t/yr." }) +
            field({ k: "wax", label: "PE wax / oligomer sold", unit: "t / yr", val: v.wax, hint: "Worked example: 600 t/yr." })
          : field({ k: "prop", label: "Propylene sold", unit: "t / yr", val: v.prop, hint: "Worked example: 18,750 t/yr." }) +
            field({ k: "c4", label: "Mixed C4 sold", unit: "t / yr", val: v.c4, hint: "Worked example: 22,500 t/yr." }) +
            field({ k: "pygas", label: "Pyrolysis gasoline sold", unit: "t / yr", val: v.pygas, hint: "Worked example: 28,750 t/yr." });
        h += block("prod", "Co-products sold", "", co + '<p class="hint" style="margin:8px 0 0;font-size:12px;color:var(--muted)">Shared emissions are split between products by mass.</p>');
        if (!isPE) h += block("energy", "Carbon capture (CCUS)", "", field({ k: "ccus", label: "Pure CO₂ captured and stored", unit: "t CO₂ / yr", val: v.ccus,
          hint: "0 = no capture. Worked example: 123,300 t/yr. The deduction applies only with complete evidence." }));
      }
      $("go-note").textContent = "Results update as you type. Everything else comes from the base case, scaled to your production.";
    }
    if (S.mode === "full") h += '<div id="dqr-block"></div>';
    $("blocks").innerHTML = h;
    if (S.mode === "full") renderDqr();
    $("reset").style.visibility = S.mode === "bench" ? "hidden" : "visible";
  }

  /* ---------- benchmark data (BEST benchmark database, Option A = product-wide benchmark) ---------- */
  var DB = null;
  fetch("data.json").then(function (r) { return r.json(); }).then(function (d) { DB = d; render(); })
    .catch(function () { DB = { records: [], error: true }; render(); });

  /* Published reference values shown on Sheet 9 of the calculators */
  var REFS = {
    Ethylene: [{ v: 1.21, s: "GPCA & ifeu (2017), GCC ethylene" }, { v: 1.239, s: "ACC / Franklin (2020), US ethylene" }],
    HDPE: [{ v: 1.612, s: "ACC / Franklin (2020)" }, { v: 1.42, s: "Kim et al. (2024), ANL" }],
    LDPE: [{ v: 1.927, s: "ACC / Franklin (2020)" }, { v: 1.81, s: "Kim et al. (2024), ANL" }],
    LLDPE: [{ v: 1.472, s: "ACC / Franklin (2020)" }]
  };
  var TCOL = { BEST: "#1E9E68", BETTER: "#9FDDBF", GOOD: "#F3D9A4", "ABOVE RANGE": "#EEF1EF" };

  function peers(grade) {
    if (!DB) return [];
    return DB.records.filter(function (r) { return r.product === grade && BestStats.inScope(r, "A"); });
  }
  function benchResult() {
    var b = S.bench[S.product], pcf = parseFloat(String(b.pcf).replace(",", "."));
    var recs = peers(b.grade), st = BestStats.summary(recs.map(function (r) { return r.ci; }));
    var has = isFinite(pcf);
    return { grade: b.grade, region: HL, pcf: has ? pcf : null, recs: recs, st: st,
      tier: has ? BestStats.tier(pcf, st) : null, score: has ? BestStats.score(pcf, recs.map(function (r) { return r.ci; })) : null };
  }
  function f2(x) { return x == null ? "—" : (Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)); }

  /* Tier map: same idea as the chart 6 — bands BEST | BETTER | GOOD | above range, with your value */
  function drawTierMap(el, R) {
    var st = R.st; if (!st.tiers) { el.innerHTML = '<p class="empty">Not enough published values for ' + esc(R.grade) + " to set tiers.</p>"; return; }
    var t = st.tiers, refs = [];   // literature reference values are no longer drawn on the tier map (thresholds only)
    var lo = Math.min(0, R.pcf != null ? R.pcf : 0), hiC = [t.good * 1.35, t.good + (t.good - t.best) * 0.5];
    if (R.pcf != null) hiC.push(R.pcf * 1.12);
    refs.forEach(function (r) { hiC.push(r.v * 1.1); });
    var hi = Math.max.apply(null, hiC);
    var W = el.clientWidth || 600, H = 120, L = 8, Rr = 8, y0 = 36, bh = 34;
    var x = function (v) { return L + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (W - L - Rr); };
    var segs = [["BEST", lo, t.best], ["BETTER", t.best, t.better], ["GOOD", t.better, t.good], ["ABOVE RANGE", t.good, hi]];
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '" role="img" aria-label="Tier map">';
    segs.forEach(function (g) {
      var a = x(g[1]), w = Math.max(0, x(g[2]) - a), on = R.tier === g[0];
      s += '<rect x="' + a + '" y="' + y0 + '" width="' + w + '" height="' + bh + '" fill="' + TCOL[g[0]] + '"' + (on ? ' stroke="#0B2B2E" stroke-width="2"' : "") + "/>";
      if (w > 64) s += '<text x="' + (a + w / 2) + '" y="' + (y0 + bh / 2 + 4) + '" text-anchor="middle" font-size="12" font-weight="600" fill="' + (g[0] === "BEST" ? "#fff" : "#0B2B2E") + '">' + (g[0] === "ABOVE RANGE" ? "Above range" : g[0]) + "</text>";
    });
    [t.best, t.better, t.good].forEach(function (v) {
      s += '<text x="' + x(v) + '" y="' + (y0 + bh + 16) + '" text-anchor="middle" font-size="11" fill="#4A5A5C">' + f2(v) + "</text>";
    });
    s += '<text x="' + x(lo) + '" y="' + (y0 + bh + 16) + '" font-size="11" fill="#4A5A5C">' + f2(lo) + "</text>";
    refs.forEach(function (r) {
      var xr = x(r.v);
      s += '<g data-tip="' + esc(r.s + ": " + r.v.toFixed(3)) + '"><line x1="' + xr + '" x2="' + xr + '" y1="' + (y0 + 2) + '" y2="' + (y0 + bh - 2) + '" stroke="#0B2B2E" stroke-width="1.5" stroke-dasharray="3 2"/>' +
        '<rect x="' + (xr - 6) + '" y="' + y0 + '" width="12" height="' + bh + '" fill="transparent"/></g>';
    });
    if (R.pcf != null) {
      var xp = x(R.pcf);
      s += '<line x1="' + xp + '" x2="' + xp + '" y1="' + (y0 - 8) + '" y2="' + (y0 + bh + 4) + '" stroke="#0B2B2E" stroke-width="3"/>' +
        '<path d="M' + (xp - 7) + "," + (y0 - 18) + " L" + (xp + 7) + "," + (y0 - 18) + " L" + xp + "," + (y0 - 8) + 'Z" fill="#0B2B2E"/>' +
        '<text x="' + Math.min(Math.max(xp, 40), W - 40) + '" y="' + (y0 - 22) + '" text-anchor="middle" font-size="12" font-weight="700">You: ' + f2(R.pcf) + "</text>";
    }
    s += '<text x="' + (W - Rr) + '" y="' + (H - 4) + '" text-anchor="end" font-size="11" fill="#4A5A5C">kg CO₂e / kg</text></svg>';
    el.innerHTML = s;
  }

  /* Peer distribution: every published value (Option A) as a point, box P25–P75, median, your value */
  function drawPeers(el, R) {   // one row per region (categories, not values, on the vertical axis); your value as a line across all rows
    var recs = R.recs, st = R.st; if (!recs.length) { el.innerHTML = '<p class="empty">No published values for this product.</p>'; return; }
    var lo = Math.min(0, st.p25 - (st.p75 - st.p25)), hi = Math.max(st.p75 + 1.5 * (st.p75 - st.p25), st.median * 2);
    if (R.pcf != null) { lo = Math.min(lo, R.pcf - 0.2); hi = Math.max(hi, R.pcf * 1.1); }
    var regs = {}; recs.forEach(function (r) { var k = r.region || "Other"; regs[k] = (regs[k] || 0) + 1; });
    var names = Object.keys(regs).sort(function (a, b) { return regs[b] - regs[a]; });
    var W = el.clientWidth || 600, L = Math.min(150, W * 0.28), Rr = 14, rowH = 26, top = 22, allH = 40, H = top + names.length * rowH + allH + 26;
    var x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - Rr); };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '" role="img" aria-label="Published values by region">';
    var step = niceStep((hi - lo) / 6);
    for (var g = Math.ceil(lo / step) * step; g <= hi + 1e-9; g += step) {
      s += '<line x1="' + x(g) + '" x2="' + x(g) + '" y1="' + (top - 6) + '" y2="' + (H - 24) + '" stroke="#EEF1EF"/><text x="' + x(g) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#4A5A5C">' + (+g.toFixed(2)) + "</text>";
    }
    var dot = function (r, cy, big) {
      var tip = esc(r.ci + " kg CO₂e/kg · " + r.region + " · " + (r.evidenceType || "") + " · " + (r.source || ""));
      if (r.ci < lo || r.ci > hi) { var xe = r.ci < lo ? L + 4 : W - Rr - 4, d = r.ci < lo ? -1 : 1;
        return '<path data-tip="' + tip + '" d="M' + (xe + 6 * d) + "," + cy + " L" + (xe - 2 * d) + "," + (cy - 5) + " L" + (xe - 2 * d) + "," + (cy + 5) + 'Z" fill="#4A5A5C"/>'; }
      return '<circle data-tip="' + tip + '" cx="' + x(r.ci) + '" cy="' + cy + '" r="' + (big ? 5.5 : 5) + '" fill="#0F5C55" fill-opacity="0.55" stroke="#fff" stroke-width="1"/>';
    };
    names.forEach(function (n, i) {
      var cy = top + i * rowH + rowH / 2, hl = R.region && n === R.region;
      s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + cy + '" y2="' + cy + '" stroke="#E2E8E4"/>' +
        '<text x="' + (L - 8) + '" y="' + (cy + 4) + '" text-anchor="end" font-size="12"' + (hl ? ' font-weight="700"' : "") + ">" + esc(n.length > 22 ? n.slice(0, 21) + "…" : n) + ' <tspan fill="#4A5A5C" font-size="11">(' + regs[n] + ")</tspan></text>";
      recs.filter(function (r) { return (r.region || "Other") === n; }).forEach(function (r) { s += dot(r, cy, hl); });
    });
    var ay = top + names.length * rowH + allH / 2 + 4;   // all values: box P25–P75 and median
    s += '<text x="' + (L - 8) + '" y="' + (ay + 4) + '" text-anchor="end" font-size="12" font-weight="700">All values</text>';
    if (st.tiers) s += '<rect x="' + x(st.p25) + '" y="' + (ay - 12) + '" width="' + Math.max(1, x(st.p75) - x(st.p25)) + '" height="24" fill="#E3F4EA" stroke="#9FDDBF" rx="5"/>' +
      '<line x1="' + x(st.median) + '" x2="' + x(st.median) + '" y1="' + (ay - 12) + '" y2="' + (ay + 12) + '" stroke="#167A50" stroke-width="2.5"/>' +
      '<line x1="' + x(Math.max(st.min, lo)) + '" x2="' + x(st.p25) + '" y1="' + ay + '" y2="' + ay + '" stroke="#9FDDBF"/><line x1="' + x(st.p75) + '" x2="' + x(Math.min(st.max, hi)) + '" y1="' + ay + '" y2="' + ay + '" stroke="#9FDDBF"/>';
    if (R.pcf != null) {
      var xp = x(R.pcf);
      s += '<line x1="' + xp + '" x2="' + xp + '" y1="' + (top - 8) + '" y2="' + (H - 24) + '" stroke="#0B2B2E" stroke-width="2.5"/>' +
        '<text x="' + Math.min(Math.max(xp, L + 20), W - 30) + '" y="' + (top - 10) + '" text-anchor="middle" font-size="12" font-weight="700">You: ' + f2(R.pcf) + "</text>";
    }
    el.innerHTML = s + "</svg>";
  }
  function niceStep(r) { var p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }

  function regionChips(R) {
    var list = regionsFor(R.grade);
    if (R.region && !list.some(function (x) { return x.v === R.region; })) R.region = HL = "";
    return '<div class="regbar"><span class="ctl-l">Highlight region</span><div class="segs">' +
      [{ v: "", l: "All" }].concat(list).map(function (x) {
        return '<button type="button" data-reg="' + esc(x.v) + '" aria-pressed="' + (R.region === x.v) + '">' + esc(x.l) + "</button>";
      }).join("") + "</div></div>";
  }
  function benchPanels(R, o) {
    o = o || {};
    var st = R.st, h = "";
    var tierLabel = R.tier === "ABOVE RANGE" ? "Above range" : R.tier;
    h += '<div class="card headline"><div class="big">' + (R.pcf != null ? (o.label ? R.pcf.toFixed(3) : f2(R.pcf)) : "—") + "<small>" + (o.label || "your PCF, kg CO₂e / kg " + esc(R.grade)) + "</small></div><div>" +
      '<span class="status">' + (o.busy ? "Calculating…" : R.pcf == null ? "Enter your PCF" : st.tiers ? "Tier: " + tierLabel : "Reference only") + "</span>" +
      (o.status ? ' <span class="status" style="background:var(--paper)">' + esc(o.status.replace(/^CALCULATION /, "").toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); })) + "</span>" : "") +
      '<div class="tiers" style="margin-top:10px">' + ["BEST", "BETTER", "GOOD", "ABOVE RANGE"].map(function (t) {
        return '<span class="chip ' + (t === "ABOVE RANGE" ? "above" : t.toLowerCase()) + (R.tier === t ? " on" : "") + '">' + (t === "ABOVE RANGE" ? "Above range" : t) + "</span>";
      }).join("") + "</div>" +
      (R.pcf != null && R.score != null ? '<p class="hl-text">Lower than <b>' + R.score + "%</b> of the " + st.n + " published values for " + esc(R.grade) + " · score <b>" + R.score + " / 100</b></p>" : "") +
      (o.check ? '<p class="note" style="margin:6px 0 0">' + esc(o.check) + "</p>" : "") +
      "</div></div>";
    h += panel("Where you sit — tier map", "bm", "BEST ≤ P25 · BETTER ≤ median · GOOD ≤ P75 of the " + st.n + " published " + esc(R.grade) + " values (BEST benchmark database, product-wide benchmark).",
      '<div class="fig" id="fig-tier"></div><p class="note" style="margin:8px 0 0">Thresholds from the BEST benchmark database.</p>');
    h += panel("Compared with published values", "bm", "Each point is one published value for " + esc(R.grade) + ", one row per region. Bottom row: middle half of all values (green box, P25–P75) and median (line). The dark vertical line is your value.",
      '<div class="fig" id="fig-peers"></div><div class="stats">' +
      [["Values", st.n], ["Min", f2(st.min)], ["P25", f2(st.p25)], ["Median", f2(st.median)], ["P75", f2(st.p75)], ["Max", f2(st.max)]].map(function (a) {
        return '<div class="stat"><span>' + a[0] + "</span><b>" + a[1] + "</b></div>"; }).join("") + "</div>" +
      '<p class="note" style="margin:10px 0 0">Values beyond the axis are shown as triangles at the edge. Hover a point for its source.</p>');
    var srcs = {}; R.recs.forEach(function (r) { var k = r.source || "Unknown"; srcs[k] = srcs[k] || { n: 0, url: r.url, region: {} }; srcs[k].n++; srcs[k].region[r.region] = 1; });
    var rows = Object.keys(srcs).sort(function (a, b) { return srcs[b].n - srcs[a].n; }).map(function (k) {
      var o = srcs[k]; return "<tr><td>" + (o.url ? '<a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(k) + "</a>" : esc(k)) + "</td><td>" + esc(Object.keys(o.region).join(", ")) + '</td><td class="num">' + o.n + "</td></tr>";
    }).join("");
    var refRows = (REFS[R.grade] || []).map(function (r) { return "<tr><td>" + esc(r.s) + '</td><td>Published reference</td><td class="num">' + r.v.toFixed(3) + "</td></tr>"; }).join("");
    h += panel("References", "", "Sources of the " + st.n + " values used above, and the published reference values.",
      '<div style="overflow-x:auto"><table class="ref"><thead><tr><th>Source</th><th>Region</th><th style="text-align:right">Values</th></tr></thead><tbody>' + rows +
      '</tbody></table></div>' + (refRows ? '<table class="ref" style="margin-top:14px"><thead><tr><th>Reference</th><th>Type</th><th style="text-align:right">kg CO₂e / kg</th></tr></thead><tbody>' + refRows + "</tbody></table>" : ""));
    return h;
  }
  function qualityPanels(r) {
    var q = r.quality, ov = typeof q.overall === "number" ? q.overall : null, pct = function (x) { return typeof x === "number" ? Math.round(x * 100) + " %" : "—"; };
    var cls = q.cls.split(" (")[0];
    var h = panel("Data quality (DQR)", "calc", "Data quality rating by priority category, weighted by each category's share of emissions (1 = highest quality, 5 = lowest).",
      '<div class="stats" style="margin:0 0 14px">' + [["Overall DQR", ov == null ? "—" : ov.toFixed(2)], ["Uncertainty class", esc(cls.replace(/ uncertainty class/i, "")) || "—"], ["Assessed coverage", pct(q.cover)], ["Primary-data share", pct(q.pds)]]
        .map(function (a) { return '<div class="stat"><span>' + a[0] + "</span><b>" + a[1] + "</b></div>"; }).join("") + "</div>" +
      '<div class="fig" id="fig-dqr"></div>' +
      '<div class="legend"><span><i style="background:#1E9E68"></i>≤ 1.5 low uncertainty</span><span><i style="background:#9FDDBF"></i>1.5–3 medium</span><span><i style="background:#F2A541"></i>&gt; 3 high</span></div>' +
      (q.lim.length ? '<h3 style="font:600 14px/1.3 var(--sans);margin:16px 0 6px">Most important limitations</h3><ol style="margin:0;padding-left:20px;font-size:13px;color:var(--ink)">' +
        q.lim.map(function (l) { return '<li style="margin-bottom:4px">' + esc(l) + "</li>"; }).join("") + "</ol>" : ""));
    var lv = { BLOCK: 0, PROVISIONAL: 1, WARN: 2, INFO: 3 }, list = q.issues.filter(function (i) { return i.lv in lv; }).sort(function (a, b) { return lv[a.lv] - lv[b.lv]; });
    var info = list.filter(function (i) { return i.lv === "INFO"; }).length;
    h += panel("Checks and open issues", "calc", "The calculator's own checks on the inputs: BLOCK stops the result, WARN must be explained, INFO is for disclosure.",
      '<div class="stats" style="margin:0 0 12px"><div class="stat"><span>Process carbon residual</span><b style="font-size:15px">' + esc(q.resid || "—") + '</b></div><div class="stat"><span>Mass-balance closure</span><b>' + esc(q.closure || "—") + "</b></div></div>" +
      '<ul class="issues">' + list.filter(function (i) { return i.lv !== "INFO"; }).map(function (i) {
        return '<li><span class="lv lv-' + i.lv.toLowerCase() + '">' + i.lv + "</span>" + esc(i.m.split("   [Where")[0]) + "</li>"; }).join("") +
      (info ? '<li><span class="lv lv-info">INFO</span>' + info + " disclosure note" + (info > 1 ? "s" : "") + " (data mode, default factors, GWP basis…)</li>" : "") + "</ul>");
    return h;
  }
  function drawDqr(el, cats) {
    var rows = cats.filter(function (c) { return c.v != null && c.share > 0; });
    var W = el.clientWidth || 700, rowH = 30, L = Math.min(300, W * 0.42), Rr = 70, H = rows.length * rowH + 30, x = function (v) { return L + (v / 5) * (W - L - Rr); };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '">';
    for (var k = 1; k <= 5; k++) s += '<line x1="' + x(k) + '" x2="' + x(k) + '" y1="4" y2="' + (H - 22) + '" stroke="#EEF1EF"/><text x="' + x(k) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#4A5A5C">' + k + "</text>";
    rows.forEach(function (c, i) {
      var yy = 6 + i * rowH, col = c.v <= 1.5 ? "#1E9E68" : c.v <= 3 ? "#9FDDBF" : "#F2A541";
      s += '<g data-tip="' + esc(c.n + ": DQR " + c.v.toFixed(2) + " · " + (c.share * 100).toFixed(1) + " % of gross emissions") + '"><text x="' + (L - 10) + '" y="' + (yy + 15) + '" text-anchor="end" font-size="12">' + esc(c.n.length > 44 ? c.n.slice(0, 43) + "…" : c.n) + "</text>" +
        '<rect x="' + x(0) + '" y="' + (yy + 3) + '" width="' + (x(c.v) - x(0)) + '" height="18" rx="3" fill="' + col + '"/>' +
        '<text x="' + (x(c.v) + 6) + '" y="' + (yy + 16) + '" font-size="12" font-weight="600">' + c.v.toFixed(2) + '<tspan font-weight="400" fill="#4A5A5C" font-size="11"> · ' + (c.share * 100).toFixed(c.share < 0.01 ? 1 : 0) + " %</tspan></text></g>";
    });
    el.innerHTML = s + "</svg>";
  }
  function colLegend(unit, col) {
    return '<div class="legend"><span><i style="background:' + col + ';border-radius:2px"></i>' + unit + ' (left axis)</span><span><i style="background:#F2A541;border-radius:2px"></i>t CO₂e / yr (right axis)</span></div>';
  }
  /* Column chart like the Sheet 9 charts: per-tonne bars (left axis) beside per-year bars (right axis) */
  function drawCols(el, rows, col, unit) {
    var W = el.clientWidth || 700, L = 48, Rr = 62, T = 14;
    var g0 = (W - L - Rr) / rows.length, tilt = g0 < 90;              // angle the labels when the columns are narrow
    var longest = Math.max.apply(null, rows.map(function (r) { return Math.min(r.n.length, 30); }));
    var B = tilt ? Math.round(longest * (g0 < 30 ? 5.6 * 0.97 : 6.2 * 0.64) + 22) : 74, H = 230 + B;
    var mt = Math.max.apply(null, rows.map(function (r) { return r.t; }).concat([1e-9])), my = Math.max.apply(null, rows.map(function (r) { return r.y; }).concat([1e-9]));
    var st = niceStep(mt / 4), sy = niceStep(my / 4), tt = Math.ceil(mt / st) * st, ty = Math.ceil(my / sy) * sy;
    var pw = W - L - Rr, ph2 = H - T - B, n = rows.length, g = pw / n, bw = Math.min(26, g * 0.32);
    var yL = function (v) { return T + ph2 - v / tt * ph2; }, yR = function (v) { return T + ph2 - v / ty * ph2; };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '" role="img">';
    for (var k = 0; k <= Math.round(tt / st); k++) {
      var v = k * st, y = yL(v);
      s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y + '" y2="' + y + '" stroke="#EEF1EF"/>' +
        '<text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#4A5A5C">' + (+v.toPrecision(3)) + "</text>";
    }
    for (k = 0; k <= Math.round(ty / sy); k++) {
      var vy = k * sy; s += '<text x="' + (W - Rr + 6) + '" y="' + (yR(vy) + 4) + '" font-size="11" fill="#4A5A5C">' + shortN(vy) + "</text>";
    }
    rows.forEach(function (r, i) {
      var cx = L + g * i + g / 2, tip = esc(r.n + ": " + r.t.toFixed(4) + " " + unit + " · " + Math.round(r.y).toLocaleString("en-US") + " t CO₂e / yr");
      s += '<g data-tip="' + tip + '"><rect x="' + (L + g * i) + '" y="' + T + '" width="' + g + '" height="' + ph2 + '" fill="transparent"/>' +
        '<rect x="' + (cx - bw - 1) + '" y="' + yL(r.t) + '" width="' + bw + '" height="' + Math.max(0, T + ph2 - yL(r.t)) + '" fill="' + col + '"/>' +
        '<rect x="' + (cx + 1) + '" y="' + yR(r.y) + '" width="' + bw + '" height="' + Math.max(0, T + ph2 - yR(r.y)) + '" fill="#F2A541"/></g>';
      var words = r.n.split(" "), lines = [], cur = "", maxc = Math.max(6, Math.floor(g / 6.2));
      words.forEach(function (w) { if ((cur + " " + w).trim().length > maxc && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); });
      lines.push(cur);
      if (tilt) s += '<text transform="translate(' + (cx + 4) + "," + (T + ph2 + 12) + ') rotate(' + (g0 < 30 ? -75 : -40) + ')" text-anchor="end" font-size="' + (g0 < 30 ? 10 : 11.5) + '">' + esc(r.n.length > 30 ? r.n.slice(0, 29) + "…" : r.n) + "</text>";
      else lines.slice(0, 4).forEach(function (ln, j) { s += '<text x="' + cx + '" y="' + (T + ph2 + 16 + j * 13) + '" text-anchor="middle" font-size="11">' + esc(ln) + "</text>"; });
    });
    s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + (T + ph2) + '" y2="' + (T + ph2) + '" stroke="#C9D3CF"/>';
    el.innerHTML = s + "</svg>";
  }
  /* Waterfall: gross → deductions → product footprint */
  function drawFall(el, rows) {
    var W = el.clientWidth || 700, H = 300, L = 56, Rr = 12, T = 22, B = 70, n = rows.length, g = (W - L - Rr) / n, bw = Math.min(70, g * 0.55);
    var top = Math.max.apply(null, rows.map(function (r) { return Math.max(r.t, r.y + Math.max(0, r.t)); }).concat([1]));
    var st = niceStep(top / 5), tt = Math.ceil(top / st) * st, ph2 = H - T - B, y = function (v) { return T + ph2 - v / tt * ph2; };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '">';
    for (var k = 0; k <= Math.round(tt / st); k++) s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(k * st) + '" y2="' + y(k * st) + '" stroke="#EEF1EF"/><text x="' + (L - 6) + '" y="' + (y(k * st) + 4) + '" text-anchor="end" font-size="11" fill="#4A5A5C">' + shortN(k * st) + "</text>";
    rows.forEach(function (r, i) {
      var cx = L + g * i + g / 2, v = r.t, base = r.y, total = (i === 0 || i === n - 1);
      var a = total ? 0 : base, b = total ? v : base - v;            // deductions are negative: bar from base to base−v
      var lo = Math.min(a, b), hi = Math.max(a, b), col = total ? "#157A8C" : (v < 0 ? "#F2A541" : "#9FDDBF");
      s += '<g data-tip="' + esc(r.n + ": " + Math.round(v).toLocaleString("en-US") + " t CO₂e / yr") + '"><rect x="' + (cx - bw / 2) + '" y="' + y(hi) + '" width="' + bw + '" height="' + Math.max(v === 0 ? 0 : 1.5, y(lo) - y(hi)) + '" fill="' + col + '"/>' +
        '<text x="' + cx + '" y="' + (y(hi) - 6) + '" text-anchor="middle" font-size="11" font-weight="600">' + (v === 0 ? "0" : (v < 0 ? "−" : "") + shortN(Math.abs(v))) + "</text></g>";
      var words = r.n.replace(/^− /, "").split(" "), lines = [], cur = "", maxc = Math.max(8, Math.floor(g / 6.4));
      words.forEach(function (w) { if ((cur + " " + w).trim().length > maxc && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); });
      lines.push(cur);
      lines.slice(0, 4).forEach(function (ln, j) { s += '<text x="' + cx + '" y="' + (T + ph2 + 16 + j * 13) + '" text-anchor="middle" font-size="11">' + (j === 0 && !total ? "− " : "") + esc(ln) + "</text>"; });
    });
    el.innerHTML = s + '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + (T + ph2) + '" y2="' + (T + ph2) + '" stroke="#C9D3CF"/></svg>';
  }
  /* Allocated emissions per sold product (t CO₂e / yr), with the per-tonne value */
  function drawProds(el, rows) {
    var W = el.clientWidth || 700, rowH = 34, L = Math.min(260, W * 0.38), Rr = 120, H = rows.length * rowH + 10;
    var mx = Math.max.apply(null, rows.map(function (r) { return r.t; }).concat([1]));
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '">';
    rows.forEach(function (r, i) {
      var yy = 5 + i * rowH, w = (W - L - Rr) * r.t / mx;
      s += '<g data-tip="' + esc(r.n + ": " + Math.round(r.t).toLocaleString("en-US") + " t CO₂e / yr · " + r.y.toFixed(3) + " t CO₂e / t") + '">' +
        '<text x="' + (L - 10) + '" y="' + (yy + 19) + '" text-anchor="end" font-size="12.5">' + esc(r.n) + "</text>" +
        '<rect x="' + L + '" y="' + (yy + 6) + '" width="' + Math.max(2, w) + '" height="20" rx="3" fill="#F2A541"/>' +
        '<text x="' + (L + Math.max(2, w) + 8) + '" y="' + (yy + 20) + '" font-size="12" font-weight="600">' + Math.round(r.t).toLocaleString("en-US") + '<tspan font-weight="400" fill="#4A5A5C"> t/yr</tspan></text></g>';
    });
    el.innerHTML = s + "</svg>";
  }
  function shortN(v) { return v >= 1e6 ? (+(v / 1e6).toPrecision(3)) + "M" : v >= 1e3 ? (+(v / 1e3).toPrecision(3)) + "k" : String(+v.toPrecision(3)); }
  function drawQuick() { drawAll(calc.res); }
  function drawAll(r) {
    var R = { grade: r.grade, region: HL, pcf: r.pcf, recs: peers(r.grade) };
    R.st = BestStats.summary(R.recs.map(function (x) { return x.ci; })); R.tier = BestStats.tier(r.pcf, R.st);
    var a = $("fig-tier"), b = $("fig-peers"); if (a) drawTierMap(a, R); if (b) drawPeers(b, R);
    var u = "t CO₂e / t " + r.grade, c = $("fig-stage"), d = $("fig-terms");
    if (c) drawCols(c, r.stages, "#2E7D6B", u); if (d) drawCols(d, r.terms, "#157A8C", u);
    var e = $("fig-fall"), f = $("fig-prods"); if (e) drawFall(e, r.fall); if (f) drawProds(f, r.prods);
    var dq = $("fig-dqr"); if (dq) drawDqr(dq, r.quality.cats);
  }
  function drawBench() {
    var R = benchResult(), a = $("fig-tier"), b = $("fig-peers");
    if (a) drawTierMap(a, R); if (b) drawPeers(b, R);
  }
  var ro = new ResizeObserver(function () { if (!DB) return; if (S.mode === "bench") drawBench(); else if (S.mode === "full") DET().redraw(); });


  /* ---------- quick calculation: the Excel model run by the engine ---------- */
  /* Small inputs scaled with production (catalysts, chemicals, co-products, flare, waste, water, nitrogen). */
  var SCALES = {};
  SCALES.eth = (function () {
    var a = [], r, P = "4 Production Input!", U = "5 Energy & Utilities!", W = "7 Waste & CCUS!";
    ["F8", "F50", "F52", "I66", "I72", "F88", "F90", "Z90", "F98", "F116", "F117", "F120", "F124", "F125", "F148", "N171",
     "F180", "F181", "F182", "F183", "F197", "F201"].forEach(function (c) { a.push(P + c); });
    for (r = 187; r <= 193; r++) a.push(P + "F" + r);
    for (r = 84; r <= 90; r++) a.push(U + "E" + r);
    for (r = 96; r <= 102; r++) a.push(U + "E" + r);
    ["G28", "G29"].forEach(function (c) { a.push(W + c); });   // CO₂ in the captured source stream
    return a;
  })();
  SCALES.pe = (function () {
    var a = [], r, P = "4 Production Input!", U = "5 Energy & Utilities!";
    ["F8", "F22", "F26", "F27", "F56", "F116", "F117", "N171", "F172", "F173", "F180", "F181", "F182", "F183", "F197", "F198", "F201"].forEach(function (c) { a.push(P + c); });
    for (r = 66; r <= 78; r++) a.push(P + "I" + r);
    for (r = 88; r <= 104; r++) a.push(P + "F" + r);
    for (r = 187; r <= 193; r++) a.push(P + "F" + r);
    for (r = 84; r <= 90; r++) a.push(U + "E" + r);
    for (r = 96; r <= 102; r++) a.push(U + "E" + r);
    return a;
  })();
  var MODELS = {}, calc = { busy: false, res: null, err: null, key: "" }, touched = {}, timer = null;
  function loadModel(file) {
    if (!MODELS[file]) MODELS[file] = fetch(file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    return MODELS[file];
  }
  function changesFor(b, v) {
    var ch = {}, m = b.map, r = (+v.prod || 0) / b.v.prod;
    var base = MODELS[b.model + ":cells"];
    SCALES[b.scale].forEach(function (k) { var x = base[k]; if (typeof x === "number" && x !== 0) ch[k] = x * r; });
    if (b.ccusChain) { var rc = (+v.ccus || 0) / b.v.ccus; b.ccusChain.forEach(function (k) { var x = base[k]; if (typeof x === "number") ch[k] = x * rc; });
      ch["7 Waste & CCUS!G23"] = rc > 0 ? "Yes" : "No"; }                 // "CO₂ capture on site?"
    Object.keys(m).forEach(function (k) {
      if (!(k in v)) return;
      var spec = m[k], val = v[k];
      if (typeof spec === "string") { ch[spec] = (typeof val === "number") ? Math.max(0, val) : val; return; }
      val = Math.max(0, +val || 0);
      if (spec.split) { var tot = 0, c; for (c in spec.split) tot += spec.split[c]; for (c in spec.split) ch[c] = val * spec.split[c] / tot; return; }
      ch[spec[0]] = val; for (var c2 in spec[1]) ch[c2] = spec[1][c2] + val;
    });
    if (S.mode === "full") {
      var ans = DQR[S.product], D = "8 DQR Assessment!";
      Object.keys(ans).forEach(function (row) {
        var a = ans[row]; if (a.J) ch[D + "J" + row] = a.J; if (a.K) ch[D + "K" + row] = a.K; if (a.L) ch[D + "L" + row] = a.L;
        if (a.fid) ch[D + "P" + row] = a.fid;            // the user answered for the factor shown → confirmed
      });
    }
    return ch;
  }
  function runCalc() {
    var b = baseCfg(), v = vals(), key = S.product + S.base[S.product] + S.mode + JSON.stringify(v) + (S.mode === "full" ? JSON.stringify(DQR[S.product]) : "");
    if (calc.res && calc.key === key) { renderResults(); return; }
    calc.busy = true; calc.err = null; renderResults();
    loadModel(b.model).then(function (model) {
      if (!MODELS[b.model + ":cells"]) MODELS[b.model + ":cells"] = model.cells;
      return new Promise(function (res) { setTimeout(function () { res(model); }, 30); });
    }).then(function (model) {
      var t0 = performance.now(), wb = new window.BestEngine.Workbook(model);
      wb.setMany(changesFor(b, v));
      var pcf = wb.get("8 Calc Engine!F70"), status = String(wb.get("8 Calc Engine!F177") || "");
      if (typeof pcf !== "number" || !/READY/.test(status)) {
        var why = "";
        for (var q = 125; q <= 145 && !why; q++) { var t = String(wb.get("9 Results!B" + q) || ""); if (/^BLOCK ·/.test(t)) why = t.replace(/^BLOCK · /, "").split("   [Where")[0]; }
        throw new Error(why || status || "no result");
      }
      calc.res = buildResult(wb, b.grade, b.excel); calc.res.ms = Math.round(performance.now() - t0); calc.res.base = S.base[S.product];
      calc.key = key;
    }).catch(function (e) { calc.res = null; calc.err = e.message; })
      .then(function () { calc.busy = false; renderResults(); renderDqr(); });
  }
  function buildResult(wb, grade, excel) {
      var pcf = wb.get("8 Calc Engine!F70"), status = String(wb.get("8 Calc Engine!F177") || ""), q;
      var rows = function (a, z) { var out = []; for (var i = a; i <= z; i++) { var n = wb.get("8 Calc Engine!C" + i); if (n != null && n !== "") out.push({ n: String(n), t: +wb.get("8 Calc Engine!D" + i) || 0, y: +wb.get("8 Calc Engine!E" + i) || 0 }); } return out; };
      var terms = rows(356, 369), stages = rows(377, 382), notShown = +wb.get("8 Calc Engine!F371") || 0;
      var fall = rows(127, 132), prods = rows(398, 402);
      var G = function (a) { return wb.get(a); }, D = "8 DQR Assessment!", dq = [];
      for (q = 12; q <= 31; q++) {
        var em = +G(D + "D" + q) || 0; if (em <= 0) continue;
        dq.push({ row: q, n: String(G(D + "B" + q)), share: +G(D + "E" + q) || 0, fid: String(G(D + "G" + q) || ""), src: String(G(D + "H" + q) || ""),
          J: G(D + "J" + q) || "", K: G(D + "K" + q) || "", L: G(D + "L" + q) || "", P: String(G(D + "P" + q) || ""), dqr: G(D + "V" + q), status: String(G(D + "X" + q) || "") });
      }
      var cats = []; for (q = 111; q <= 120; q++) { var cv = G("9 Results!C" + q); cats.push({ n: String(G("9 Results!B" + q)), v: typeof cv === "number" ? cv : null, share: +G("9 Results!D" + q) || 0 }); }
      var issues = []; for (q = 137; q <= 200; q++) { var m = G("9 Results!B" + q), lv = G("9 Results!H" + q); if (m) issues.push({ m: String(m), lv: String(lv || "") }); }
      var quality = { overall: G(D + "D5"), cls: String(G(D + "E5") || "").replace(/\s*\(BEST [^)]*\)/g, ""), cover: G(D + "H5"), pds: G(D + "J5"),
        lim: [6, 7, 8].map(function (x) { return String(G(D + "D" + x) || ""); }).filter(Boolean), dq: dq, cats: cats,
        resid: String(G("9 Results!C67") || ""), closure: String(G("9 Results!C69") || ""), issues: issues };
      return { pcf: pcf, status: status, grade: grade, wb: wb, terms: terms, stages: stages, notShown: notShown, fall: fall, prods: prods, quality: quality, excel: excel };
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(runCalc, 350); }
  function calcPanels() {
    var b = baseCfg(), r = calc.res, h = "";
    if (calc.err) return '<div class="card panel"><h2>Calculation blocked</h2><p class="sub">The calculator\'s own checks stopped the result with these figures:</p>' +
      '<p style="margin:0;padding:10px 12px;background:#FBF3E4;border-radius:8px;font-size:14px">' + esc(calc.err) + "</p>" +
      '<p class="note" style="margin:10px 0 0">Change the figures (for example keep the products sold consistent with the feed) or use “Reset to example”.</p></div>';
    if (!r || r.grade !== b.grade) return '<div class="card panel"><p class="empty">Running the calculator…</p></div>';
    return calcPanelsFor(r, { check: Math.abs(r.pcf - r.excel) < 1e-9 ? "Unchanged base case: " + r.excel.toFixed(3) + " (worked example)." : "Worked example: " + r.excel.toFixed(3) + ".", busy: calc.busy, label: "estimated PCF, t CO₂e / t " + r.grade });
  }
  function calcPanelsFor(r, o) {
    var h, R = { grade: r.grade, region: HL, pcf: r.pcf, recs: peers(r.grade) };
    R.st = BestStats.summary(R.recs.map(function (x) { return x.ci; }));
    R.tier = BestStats.tier(r.pcf, R.st); R.score = BestStats.score(r.pcf, R.recs.map(function (x) { return x.ci; }));
    h = benchPanels(R, { label: o.label || "PCF, t CO₂e / t " + r.grade, status: r.status, busy: o.busy, check: o.check });
    var parts = h.split('<div class="card panel"><h2>Compared with');
    var unit = "t CO₂e / t " + r.grade, kk = parts[1].indexOf('<div class="card panel">'), cmp = kk >= 0 ? parts[1].slice(0, kk) : parts[1], tail = kk >= 0 ? parts[1].slice(kk) : "";
    h = parts[0] + '<div class="card panel"><h2>Compared with' + cmp +   // right after the tier map
      panel("Gross emissions by stage", "calc", "The six process stages, per tonne (left axis) and per year (right axis).",
        '<div class="fig" id="fig-stage"></div>' + colLegend(unit, "#2E7D6B")) +
      panel("Emissions by term", "calc", "Each emission term of the calculator, per tonne (left axis) and per year (right axis).",
        '<div class="fig" id="fig-terms"></div>' + colLegend(unit, "#157A8C") +
        (r.notShown ? '<p class="note" style="margin:8px 0 0">Not shown in this chart (unexplained carbon residual and remaining small terms): ' + Math.round(r.notShown).toLocaleString("en-US") + " t CO₂e / yr.</p>" : "")) +
      (true ?
        panel("From gross emissions to the product footprint", "calc", "Gross emissions of the plant, minus biogenic CO₂, the CCUS deduction and the share allocated to co-products (t CO₂e / yr).",
          '<div class="fig" id="fig-fall"></div>') +
        panel("Allocated emissions by sold product", "calc", "How the shared emissions are split between the products sold (t CO₂e / yr); every product carries the same footprint per tonne.",
          '<div class="fig" id="fig-prods"></div>') : "") +
      qualityPanels(r) + tail;
    return h;
  }

  /* ---------- results ---------- */
  function ph(title, what, step) { return '<div class="ph"><div><b>' + title + "</b>" + what + '<br><span class="note">Coming soon</span></div></div>'; }
  function panel(title, tag, sub, body) {
    return '<div class="card panel"><h2>' + title + (tag ? '<span class="tag ' + tag + '">' + (tag === "bm" ? "Benchmark" : "Calculation") + "</span>" : "") +
      '</h2><p class="sub">' + sub + "</p>" + body + "</div>";
  }
  function renderResults() {
    var h = "", bench = S.mode === "bench";
    if (bench) {
      if (!DB) { $("results").innerHTML = '<div class="card panel"><p class="empty">Loading the benchmark database…</p></div>'; return; }
      $("results").innerHTML = benchPanels(benchResult());
      drawBench(); ro.disconnect(); ro.observe($("results"));
      return;
    }
    if (S.mode === "full") {
      if (!DB) { $("results").innerHTML = '<div class="card panel"><p class="empty">Loading…</p></div>'; return; }
      DET().render(); ro.disconnect(); ro.observe($("results"));
      return;
    }
    if (S.mode !== "bench") {
      if (!DB) { $("results").innerHTML = '<div class="card panel"><p class="empty">Loading…</p></div>'; return; }
      $("results").innerHTML = calcPanels();
      if (calc.res) { drawQuick(); ro.disconnect(); ro.observe($("results")); }
      return;
    }
    h += '<div class="card headline"><div class="big">—<small>' + (bench ? "your PCF, kg CO₂e / kg" : "estimated PCF, t CO₂e / t") + "</small></div>" +
      '<div><span class="status">Waiting for inputs</span><p class="note" style="margin:8px 0 6px">Tier against the BEST thresholds:</p>' +
      '<div class="tiers"><span class="chip best">BEST</span><span class="chip better">BETTER</span><span class="chip good">GOOD</span><span class="chip">Above range</span></div></div></div>';
    h += panel("Where you sit — tier map", "bm", "BEST / BETTER / GOOD bands for your product with your value marked.",
      ph("Tier map", "Bands and your position", bench ? 2 : 3));
    if (!bench) {
      h += '<div class="grid2">' +
        panel("Gross emissions by stage", "calc", "Feedstock, reaction, energy, auxiliaries, flare, waste.", ph("Stage chart", "t CO₂e per t product", 4)) +
        panel("Emissions by term", "calc", "The detailed emission lines of the calculator.", ph("Terms chart", "t CO₂e per t product", 4)) + "</div>";
    }
    h += panel("Compared with published values", "bm", "Peer distribution for the same product from the BEST benchmark database, with your score out of 100.",
      ph("Peer distribution", "Published values and your position", bench ? 2 : 3));
    h += panel("References", "", "Sources behind the benchmark and the published reference values.",
      '<p class="note" style="margin:0">Coming soon.</p>');
    $("results").innerHTML = h;
  }

  function render() { renderHeader(); renderInputs(); renderResults(); }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.reg !== undefined) { HL = t.dataset.reg; renderResults(); return; }
    if (t.dataset.p) { S.product = t.dataset.p; render(); }
    else if (t.dataset.m && !t.disabled) { S.mode = t.dataset.m; render(); }
    else if (t.id === "reset") { resetVals(); touched = {}; renderInputs(); schedule(); }
    else if (t.id === "go" && S.mode === "bench") { renderResults(); }
    else if (t.id === "go" && S.mode !== "bench") { calc.key = ""; runCalc(); }
    else if (t.id === "go") { var s = document.querySelector(".headline .status"); if (s) s.textContent = "Results arrive in the next step"; }
  });
  document.addEventListener("change", function (e) {
    if (e.target.dataset && e.target.dataset.dqr) {
      var pr = e.target.dataset.dqr.split(":"), row = pr[0], col = pr[1], ans = DQR[S.product][row] = DQR[S.product][row] || {};
      ans[col] = e.target.value;
      var d = calc.res && calc.res.quality.dq.filter(function (x) { return String(x.row) === row; })[0];
      if (d) { ["J", "K", "L"].forEach(function (c) { if (!(c in ans)) ans[c] = d[c]; }); ans.fid = d.fid; }
      schedule(); return;
    }
    var k = e.target.dataset && e.target.dataset.k;
    if (!k) return;
    var raw = e.target.value;
    if (S.mode === "bench") { if (S.bench[S.product][k] === raw) return; S.bench[S.product][k] = raw; renderResults(); return; }
    if (k === "base") { S.base[S.product] = raw; touched = {}; calc.res = null; renderInputs(); schedule(); return; }
    var num = e.target.tagName === "INPUT" ? Number(raw.replace(/[, ]/g, "")) : raw;
    vals()[k] = (e.target.tagName === "INPUT" && raw.trim() === "") ? "" : num;
    if (e.target.tagName === "INPUT" && raw.trim() !== "" && !isNaN(num)) e.target.value = fmt(num);
    if (k === "prod" && typeof num === "number" && num > 0) {   // keep untouched plant figures in proportion to production
      var b = baseCfg(), r = num / b.v.prod, v = vals();
      ["feed", "com", "grid", "ng", "steam", "fg", "prop", "c4", "pygas", "ccus", "offspec", "wax"].forEach(function (f) { if (f in b.v && !touched[S.product + f]) v[f] = Math.round(b.v[f] * r); });
      renderInputs();
    } else touched[S.product + k] = true;
    schedule();
  });

  /* live update while typing the PCF */
  document.addEventListener("input", function (e) {
    if (S.mode === "bench" && e.target.dataset && e.target.dataset.k === "pcf") { S.bench[S.product].pcf = e.target.value; renderResults(); }
  });
  /* tooltips on chart marks */
  var tip = $("tip");
  document.addEventListener("mousemove", function (e) {
    var t = e.target.closest && e.target.closest("[data-tip]");
    if (!t) { tip.style.display = "none"; return; }
    tip.textContent = t.getAttribute("data-tip"); tip.classList.toggle("note", !!t.closest(".hasnote,.notei")); tip.style.display = "block";
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + "px"; tip.style.top = (e.clientY + 14) + "px";
  });

  window.BestDetail.attach({ active: function () { return S.mode === "full" && S.product === "PE"; }, buildResult: buildResult, calcPanelsFor: calcPanelsFor, drawAll: drawAll });
  if (window.BestDetailEth) window.BestDetailEth.attach({ active: function () { return S.mode === "full" && S.product === "Ethylene"; }, buildResult: buildResult, calcPanelsFor: calcPanelsFor, drawAll: drawAll });
  render();
})();
