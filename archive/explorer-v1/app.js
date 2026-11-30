/* BEST Benchmark Explorer — ethylene & polyethylene carbon intensity.
   Data: the BEST benchmark database workbook (public columns only), exported to data.json.
   Statistics and tiers: stats.js, which reproduces the workbook's formulas.
   Estimates: the BEST calculator engine (engine.js) running the worked-example workbooks. */
(function () {
  "use strict";
  var S = window.BestStats, D = null, REF = null;
  var $ = function (id) { return document.getElementById(id); };
  var PRODUCTS = ["Ethylene", "HDPE", "LDPE", "LLDPE", "MDPE", "PE converted product"];
  var SCOPES = {
    A: { name: "Verified in-scope evidence", short: "verified in-scope evidence", desc: "Option A of the workbook: all source-verified records used for product benchmarks, operational and modelled." },
    B: { name: "Operational, benchmark-eligible", short: "operational benchmark-eligible evidence", desc: "Option B: only records that also pass the regional eligibility check (operational evidence)." },
    all: { name: "All records", short: "all records", desc: "Every record, including sensitivity cases, duplicates and converted products that the benchmarks leave out." }
  };
  var BY = { product: "Product", region: "Region", pathway: "Pathway", pathwayClass: "Pathway class", evidenceType: "Evidence type" };
  var DEF = { view: "detailed", tab: "ci", scope: "A", product: null, region: null, evidenceType: null, quality: null, pathwayClass: null,
              by: "product", display: "box", full: false, sort: false, min: 1, rp: "Ethylene", rm: "known", rc: "" };
  var st = JSON.parse(JSON.stringify(DEF));
  var FACETS = ["product", "region", "evidenceType", "quality", "pathwayClass"];
  var est = { cache: {}, values: {}, result: null, busy: false };

  /* ------------------------------------------------------------------ helpers */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function f3(v) { return typeof v === "number" ? v.toFixed(3) : "—"; }
  function f2(v) { return typeof v === "number" ? (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)) : "—"; }
  function num(v) { return typeof v === "number" ? v.toLocaleString("en-US") : "—"; }
  function fieldOf(r, k) { return k === "quality" ? (r.evidenceQuality || "Not stated") : (r[k] == null || r[k] === "" ? "Not stated" : String(r[k])); }
  function tierClass(t) { return t === "ABOVE RANGE" ? "tier-ABOVE" : "tier-" + t; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }
  function inScope(r) { return S.inScope(r, st.scope); }
  function scoped() { return D.records.filter(inScope); }
  function selected(k) { return st[k]; }      // null = all
  function passes(r, skip) {
    for (var i = 0; i < FACETS.length; i++) {
      var k = FACETS[i]; if (k === skip) continue;
      var sel = st[k]; if (sel && sel.indexOf(fieldOf(r, k)) < 0) return false;
    }
    return true;
  }
  function filtered() { return scoped().filter(function (r) { return passes(r); }); }
  function rateScope() { return st.scope === "all" ? "A" : st.scope; }
  function productStats(product, scope) {
    return S.summary(D.records.filter(function (r) { return r.product === product && S.inScope(r, scope || rateScope()); }).map(function (r) { return r.ci; }));
  }
  var lastBtn = null;
  function download(name, rows) {      // copies the table as CSV (paste into Excel); also tries a file download where allowed
    var csv = rows.map(function (r) { return r.map(function (v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n");
    var b = lastBtn, done = function (msg) { if (!b) return; var old = b.textContent; b.textContent = msg; setTimeout(function () { b.textContent = old; }, 1800); };
    (navigator.clipboard ? navigator.clipboard.writeText(csv) : Promise.reject()).then(function () { done("Copied — paste in Excel"); }, function () { done("Copy blocked"); });
    try { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
  }

  /* ------------------------------------------------------------------ state in the link */
  function toHash() {
    var p = new URLSearchParams();
    Object.keys(DEF).forEach(function (k) {
      var v = st[k]; if (JSON.stringify(v) === JSON.stringify(DEF[k])) return;
      p.set(k, Array.isArray(v) ? v.join("|") : String(v));
    });
    history.replaceState(null, "", "#" + p.toString());
  }
  function fromHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    p.forEach(function (v, k) {
      if (!(k in DEF)) return;
      if (FACETS.indexOf(k) >= 0) st[k] = v ? v.split("|") : [];
      else if (k === "full" || k === "sort") st[k] = v === "true";
      else if (k === "min") st[k] = +v || 1;
      else st[k] = v;
    });
  }

  /* ------------------------------------------------------------------ filters */
  function renderFilters() {
    $("f-scope").innerHTML = Object.keys(SCOPES).map(function (k) {
      var n = D.records.filter(function (r) { return S.inScope(r, k); }).length;
      return '<label class="opt"><input type="radio" name="scope" value="' + k + '"' + (st.scope === k ? " checked" : "") + '><span><b>' + SCOPES[k].name + "</b> · " + n + "<small>" + SCOPES[k].desc + "</small></span></label>";
    }).join("");
    FACETS.forEach(function (k) {
      var counts = {};
      scoped().forEach(function (r) { if (passes(r, k)) { var v = fieldOf(r, k); counts[v] = (counts[v] || 0) + 1; } });
      var all = {}; scoped().forEach(function (r) { all[fieldOf(r, k)] = 1; });
      var keys = Object.keys(all).sort(function (a, b) {
        if (k === "product") return PRODUCTS.indexOf(a) - PRODUCTS.indexOf(b);
        return (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b);
      });
      $("f-" + k).innerHTML = keys.map(function (v) {
        var on = !st[k] || st[k].indexOf(v) >= 0;
        return '<label class="opt"><input type="checkbox" data-facet="' + k + '" value="' + esc(v) + '"' + (on ? " checked" : "") + "><span>" + esc(v) + '</span><span class="n">' + (counts[v] || 0) + "</span></label>";
      }).join("") || '<p class="note">No values in this scope.</p>';
      var pill = $("p-" + k);
      if (pill) { var sel = st[k]; pill.textContent = sel ? sel.length + " of " + keys.length : "All"; pill.className = "pill" + (sel ? " on" : ""); }
    });
  }
  function setFacet(k, value, on) {
    var all = {}; scoped().forEach(function (r) { all[fieldOf(r, k)] = 1; });
    var cur = st[k] ? st[k].slice() : Object.keys(all);
    var i = cur.indexOf(value);
    if (on && i < 0) cur.push(value); if (!on && i >= 0) cur.splice(i, 1);
    st[k] = cur.length === Object.keys(all).length ? null : cur;
  }

  /* ------------------------------------------------------------------ controls */
  function chips(id, opts, cur, key) {
    $(id).innerHTML = opts.map(function (o) { return '<button type="button" data-key="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>"; }).join("");
  }
  function renderControls() {
    chips("c-by", Object.keys(BY).map(function (k) { return [k, BY[k]]; }), st.by, "by");
    chips("c-display", [["box", "Box"], ["points", "Points"]], st.display, "display");
    chips("c-min", [["1", "All"], ["2", "≥2"], ["5", "≥5"]], st.min, "min");
    $("c-full").checked = st.full; $("c-sort").checked = st.sort;
  }

  /* ------------------------------------------------------------------ groups & stats cards */
  function groups(recs) {
    var map = {};
    recs.forEach(function (r) { var k = fieldOf(r, st.by); (map[k] = map[k] || []).push(r); });
    var out = Object.keys(map).map(function (k) {
      var g = { key: k, recs: map[k], s: S.summary(map[k].map(function (r) { return r.ci; })) };
      var prods = {}; map[k].forEach(function (r) { prods[r.product] = 1; });
      g.products = Object.keys(prods);
      if (st.by === "pathway" && D.pathways[k]) g.label = D.pathways[k].name;
      return g;
    }).filter(function (g) { return g.s.n >= st.min; });
    out.sort(function (a, b) {
      if (st.sort) return a.s.median - b.s.median;
      if (st.by === "product") return PRODUCTS.indexOf(a.key) - PRODUCTS.indexOf(b.key);
      return b.s.n - a.s.n || a.key.localeCompare(b.key);
    });
    return out;
  }
  function renderStats(recs, gs) {
    var s = S.summary(recs.map(function (r) { return r.ci; })), src = {};
    recs.forEach(function (r) { src[r.url || r.source] = 1; });
    var cells = [["Records", num(s.n), ""], ["Sources", num(Object.keys(src).length), ""],
      ["Median", f3(s.median), "t CO₂e/t", true], ["P25–P75", s.n ? f2(s.p25) + "–" + f2(s.p75) : "—", "t CO₂e/t"],
      ["Min–max", s.n ? f2(s.min) + " to " + f2(s.max) : "—", "t CO₂e/t"], ["Groups shown", num(gs.length), BY[st.by].toLowerCase()]];
    $("stats").innerHTML = cells.map(function (c) { return '<div class="stat"><div class="k">' + c[0] + '</div><div class="v' + (c[3] ? " acc" : "") + '">' + c[1] + '</div><div class="u">' + c[2] + "</div></div>"; }).join("") +
      (st.by !== "product" && gs.some(function (g) { return g.products.length > 1; }) ? "" : "");
  }

  /* ------------------------------------------------------------------ chart */
  function niceTicks(lo, hi, n) {
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1;
    var t = [], v = Math.ceil(lo / step) * step;
    for (; v <= hi + 1e-9; v += step) t.push(+v.toFixed(10));
    return t;
  }
  function renderChart(gs) {
    var W = 900, H = 440, L = 62, R = 24, T = 22, B = gs.length > 7 ? 96 : 64;
    if (!gs.length) { $("chart").innerHTML = '<p class="pad muted">No records match these filters.</p>'; $("chart-foot").innerHTML = ""; return; }
    var all = []; gs.forEach(function (g) { g.recs.forEach(function (r) { all.push(r.ci); }); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    if (!st.full) {
      var rl = Infinity, rh = -Infinity;
      gs.forEach(function (g) {
        var s = g.s, iqr = (s.p75 - s.p25) || Math.abs(s.median) * 0.2 || 0.5;
        rl = Math.min(rl, Math.max(s.min, s.p25 - 1.5 * iqr)); rh = Math.max(rh, Math.min(s.max, s.p75 + 1.5 * iqr));
      });
      lo = rl; hi = rh;
    }
    var rateCi = currentRateCi();
    var tierGroups = gs.map(function (g) { return g.products.length === 1 && g.products[0] !== "PE converted product" ? productStats(g.products[0]) : null; });
    tierGroups.forEach(function (ts) { if (ts && ts.tiers) { lo = Math.min(lo, ts.tiers.best); hi = Math.max(hi, ts.tiers.good); } });
    if (rateCi !== null && rateCi > lo - (hi - lo) && rateCi < hi + (hi - lo)) { lo = Math.min(lo, rateCi); hi = Math.max(hi, rateCi); }
    if (lo > 0 && lo < (hi - lo) * 0.8) lo = 0;
    var pad = (hi - lo) * 0.08 || 0.5; lo -= pad; hi += pad;
    var y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); };
    var band = (W - L - R) / gs.length, bw = Math.min(64, band * 0.46);
    var o = ['<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Carbon intensity by ' + BY[st.by].toLowerCase() + '">'];
    niceTicks(lo, hi, 6).forEach(function (t) {
      o.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="' + (t === 0 ? "#B8C4C1" : "#EDF1EF") + '"/>');
      o.push('<text x="' + (L - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end" font-size="11" fill="#4A5A5C">' + (+t.toFixed(3)) + "</text>");
    });
    o.push('<text transform="translate(16 ' + ((T + H - B) / 2) + ') rotate(-90)" text-anchor="middle" font-size="12" fill="#4A5A5C">t CO₂e per t product</text>');
    gs.forEach(function (g, i) {
      var cx = L + band * (i + 0.5), s = g.s, ts = tierGroups[i];
      if (ts && ts.tiers) {
        [["best", "#0F5C55"], ["better", "#5DBB8E"], ["good", "#D9962B"]].forEach(function (t) {
          var yy = y(ts.tiers[t[0]]);
          o.push('<line x1="' + (cx - band * 0.47) + '" x2="' + (cx + band * 0.47) + '" y1="' + yy + '" y2="' + yy + '" stroke="' + t[1] + '" stroke-width="2" stroke-dasharray="6 4"><title>' + t[0].toUpperCase() + " up to " + f3(ts.tiers[t[0]]) + " (" + g.products[0] + ", " + SCOPES[rateScope()].name + ")</title></line>");
        });
      }
      if (st.display === "box" && s.n >= 2) {
        var c = function (v) { return Math.max(T, Math.min(H - B, y(v))); };
        o.push('<g class="box" data-g="' + i + '">');
        o.push('<line x1="' + cx + '" x2="' + cx + '" y1="' + c(s.max) + '" y2="' + c(s.min) + '" stroke="#0F5C55" stroke-width="1.5"/>');
        o.push('<line x1="' + (cx - bw / 4) + '" x2="' + (cx + bw / 4) + '" y1="' + c(s.max) + '" y2="' + c(s.max) + '" stroke="#0F5C55" stroke-width="1.5"/>');
        o.push('<line x1="' + (cx - bw / 4) + '" x2="' + (cx + bw / 4) + '" y1="' + c(s.min) + '" y2="' + c(s.min) + '" stroke="#0F5C55" stroke-width="1.5"/>');
        o.push('<rect x="' + (cx - bw / 2) + '" y="' + c(s.p75) + '" width="' + bw + '" height="' + Math.max(1, c(s.p25) - c(s.p75)) + '" rx="3" fill="#E3F4EA" stroke="#0F5C55" stroke-width="1.5"/>');
        o.push('<line x1="' + (cx - bw / 2) + '" x2="' + (cx + bw / 2) + '" y1="' + y(s.median) + '" y2="' + y(s.median) + '" stroke="#0B2B2E" stroke-width="2.5"/>');
        o.push("</g>");
      } else if (s.n >= 1) {
        o.push('<line x1="' + (cx - bw / 2) + '" x2="' + (cx + bw / 2) + '" y1="' + y(s.median) + '" y2="' + y(s.median) + '" stroke="#0B2B2E" stroke-width="2.5"><title>Median ' + f3(s.median) + "</title></line>");
      }
      g.recs.forEach(function (r) {
        var j = (hash(r.id) - 0.5) * bw * 0.85, px = cx + j, v = r.ci, out = v < lo ? -1 : v > hi ? 1 : 0;
        var inA = S.inScope(r, "A"), op = r.evidenceType === "Operational";
        var fill = !inA ? "#FFFFFF" : op ? "#0F5C55" : "#FFFFFF", stroke = !inA ? "#9AA9A6" : "#0F5C55";
        if (out) {
          var yy = out < 0 ? H - B - 4 : T + 4, d = out < 0 ? 5 : -5;
          o.push('<path class="pt" data-id="' + r.id + '" d="M' + (px - 5) + " " + (yy - d) + " L" + (px + 5) + " " + (yy - d) + " L" + px + " " + (yy + d) + 'Z" fill="#E8B33A" stroke="#8A6A10"/>');
        } else o.push('<circle class="pt" data-id="' + r.id + '" cx="' + px + '" cy="' + y(v) + '" r="' + (st.display === "points" ? 5 : 4) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5" fill-opacity="' + (op ? 0.85 : 1) + '"/>');
      });
      var label = g.label || g.key, lab = label.length > 22 ? label.slice(0, 21) + "…" : label;
      if (gs.length > 7) o.push('<text transform="translate(' + cx + " " + (H - B + 14) + ') rotate(-35)" text-anchor="end" font-size="11" fill="#0B2B2E">' + esc(lab) + " (" + s.n + ")<title>" + esc(label) + "</title></text>");
      else o.push('<text x="' + cx + '" y="' + (H - B + 18) + '" text-anchor="middle" font-size="12" fill="#0B2B2E">' + esc(lab) + "<title>" + esc(label) + '</title></text><text x="' + cx + '" y="' + (H - B + 34) + '" text-anchor="middle" font-size="11" fill="#4A5A5C">n = ' + s.n + "</text>");
    });
    if (rateCi !== null && rateCi >= lo && rateCi <= hi) {
      o.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(rateCi) + '" y2="' + y(rateCi) + '" stroke="#E8B33A" stroke-width="2" stroke-dasharray="3 3"/>');
      o.push('<rect x="' + (W - R - 58) + '" y="' + (y(rateCi) - 11) + '" width="56" height="20" rx="4" fill="#FCE9B6"/><text x="' + (W - R - 30) + '" y="' + (y(rateCi) + 4) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#0B2B2E">' + f2(rateCi) + "</text>");
    }
    o.push("</svg>");
    $("chart").innerHTML = o.join("");
    var outside = all.filter(function (v) { return v < lo || v > hi; }).length;
    $("chart-foot").innerHTML = '<span class="legend-i"><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="#0F5C55"/></svg>Operational</span>' +
      '<span class="legend-i"><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="#fff" stroke="#0F5C55" stroke-width="1.5"/></svg>Modelled / scenario</span>' +
      (st.scope === "all" ? '<span class="legend-i"><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="#fff" stroke="#9AA9A6" stroke-width="1.5"/></svg>Left out of the benchmarks</span>' : "") +
      '<span class="legend-i"><span class="sw" style="border-color:#0F5C55"></span>BEST</span><span class="legend-i"><span class="sw" style="border-color:#5DBB8E"></span>BETTER</span><span class="legend-i"><span class="sw" style="border-color:#D9962B"></span>GOOD (upper limits)</span>' +
      (outside ? '<span class="legend-i"><svg width="12" height="12"><path d="M1 3 L11 3 L6 11Z" fill="#E8B33A"/></svg>' + outside + " extreme value" + (outside > 1 ? "s" : "") + " beyond the axis (tick “Full range”)</span>" : "") +
      (st.by !== "product" && gs.some(function (g) { return g.products.length > 1; }) ? '<span class="legend-i" style="color:#8A4B1F">Groups mix several products: tick one product in the filters for a like-for-like comparison.</span>' : "") +
      '<span style="margin-left:auto">Box = P25–P75, line = median, whiskers = min–max · ' + SCOPES[st.scope].name + "</span>";
    bindChartTips(gs);
  }
  function bindChartTips(gs) {
    var tip = $("tip"), byId = {};
    D.records.forEach(function (r) { byId[r.id] = r; });
    $("chart").onmousemove = function (e) {
      var t = e.target, html = "";
      if (t.classList && t.classList.contains("pt")) {
        var r = byId[t.getAttribute("data-id")];
        html = "<b>" + f3(r.ci) + " t CO₂e/t</b> · " + esc(r.product) + "<br>" + esc(r.region) + " · " + esc(r.country || "") + "<br>" + esc(D.pathways[r.pathway] ? D.pathways[r.pathway].name : r.pathway || "") +
          "<br>" + esc(r.evidenceType) + " · " + esc(r.evidenceQuality) + "<br>Data year " + esc(r.dataYear || "—") + "<br><span style='color:#9FDDBF'>" + esc(r.source) + "</span><br><span style='color:#C9DAD6'>Record " + r.id + " · click for the source link</span>";
      } else if (t.closest && t.closest(".box")) {
        var g = gs[+t.closest(".box").getAttribute("data-g")], s = g.s;
        html = "<b>" + esc(g.label || g.key) + "</b> · n = " + s.n + "<br>Median " + f3(s.median) + "<br>P25–P75 " + f3(s.p25) + " – " + f3(s.p75) + "<br>Min–max " + f3(s.min) + " – " + f3(s.max);
      }
      if (!html) { tip.style.display = "none"; return; }
      tip.innerHTML = html; tip.style.display = "block";
      var x = e.clientX + 14, yy = e.clientY + 14;
      if (x + 330 > window.innerWidth) x = e.clientX - 334;
      tip.style.left = x + "px"; tip.style.top = Math.min(yy, window.innerHeight - tip.offsetHeight - 8) + "px";
    };
    $("chart").onmouseleave = function () { tip.style.display = "none"; };
    $("chart").onclick = function (e) {
      var t = e.target; if (!(t.classList && t.classList.contains("pt"))) return;
      var r = byId[t.getAttribute("data-id")]; if (!r) return;
      $("pick").innerHTML = '<div><b>Record ' + r.id + " · " + esc(r.product) + " · " + f3(r.ci) + ' t CO₂e/t</b><div class="note">' + esc(r.region) + " · " + esc(r.country || "") + " · " + esc(D.pathways[r.pathway] ? D.pathways[r.pathway].name : r.pathway || "") + " · " + esc(r.evidenceType) + ", " + esc(r.evidenceQuality) + " · data year " + esc(r.dataYear || "—") + "</div>" +
        (r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.source) + "</a>" : esc(r.source)) + (r.exclusion ? '<div class="note">Left out of the benchmarks: ' + esc(r.exclusion) + "</div>" : "") + '</div><button type="button" class="linkbtn" data-pick-close>Close</button>';
      $("pick").classList.remove("hidden");
    };
  }

  /* ------------------------------------------------------------------ tables */
  function renderBench(gs) {
    var head = "<tr><th>" + BY[st.by] + '</th><th class="num">n</th><th class="num">Min</th><th class="num">P25</th><th class="num">Median</th><th class="num">P75</th><th class="num">Max</th><th>Method</th><th class="num">BEST ≤</th><th class="num">BETTER ≤</th><th class="num">GOOD ≤</th></tr>';
    $("bench-table").innerHTML = "<thead>" + head + "</thead><tbody>" + gs.map(function (g) {
      var s = g.s, t = s.tiers || {};
      return "<tr><td>" + esc(g.label || g.key) + (g.label ? ' <span class="muted">(' + esc(g.key) + ")</span>" : "") + '</td><td class="num">' + s.n + '</td><td class="num">' + f3(s.min) + '</td><td class="num">' + f3(s.p25) + '</td><td class="num"><b>' + f3(s.median) + '</b></td><td class="num">' + f3(s.p75) + '</td><td class="num">' + f3(s.max) + "</td><td>" + s.method + '</td><td class="num">' + f3(t.best) + '</td><td class="num">' + f3(t.better) + '</td><td class="num">' + f3(t.good) + "</td></tr>";
    }).join("") + "</tbody>";
    var rows = [];
    ["A", "B"].forEach(function (opt) {
      ["Ethylene", "HDPE", "LDPE", "LLDPE", "MDPE"].forEach(function (p) {
        var s = productStats(p, opt), ref = (REF && REF[opt] || []).filter(function (x) { return x.product === p; })[0];
        var same = ref && ref.n === s.n && (!s.tiers || ("≤" + s.tiers.best.toFixed(3)) === ref.best);
        rows.push("<tr><td>" + (opt === "A" ? "A · verified in-scope" : "B · operational eligible") + "</td><td><b>" + p + '</b></td><td class="num">' + s.n + "</td><td>" + (s.method || "No data") + '</td><td class="num">' + (s.tiers ? f3(s.tiers.best) : "—") + '</td><td class="num">' + (s.tiers ? f3(s.tiers.better) : "—") + '</td><td class="num">' + (s.tiers ? f3(s.tiers.good) : "—") + "</td><td>" + (ref ? (same ? '<span class="tag op">Same as workbook</span>' : '<span class="tag ex">Differs</span>') : "") + "</td></tr>");
      });
    });
    $("official-table").innerHTML = '<thead><tr><th>Option</th><th>Product</th><th class="num">n</th><th>Method</th><th class="num">BEST ≤</th><th class="num">BETTER ≤</th><th class="num">GOOD ≤</th><th>Check</th></tr></thead><tbody>' + rows.join("") + "</tbody>";
  }
  function useLabel(r) {
    if (S.inScope(r, "B")) return '<span class="tag op">Benchmarks A + B</span>';
    if (S.inScope(r, "A")) return '<span class="tag">Benchmark A</span>';
    return '<span class="tag ex" title="' + esc(r.exclusion || "") + '">Left out</span>' + (r.exclusion ? '<div class="note" style="max-width:220px">' + esc(r.exclusion) + "</div>" : "");
  }
  function renderRecords(recs) {
    $("rec-title").textContent = recs.length + " records in the current selection";
    var sorted = recs.slice().sort(function (a, b) { return PRODUCTS.indexOf(a.product) - PRODUCTS.indexOf(b.product) || a.ci - b.ci; });
    $("records-table").innerHTML = '<thead><tr><th>ID</th><th>Product</th><th>Region</th><th>Pathway</th><th class="num">CI (t CO₂e/t)</th><th>Evidence</th><th>Data year</th><th>Source</th><th>Use</th></tr></thead><tbody>' +
      sorted.map(function (r) {
        var pw = D.pathways[r.pathway];
        return '<tr><td class="num">' + r.id + "</td><td>" + esc(r.product) + "</td><td>" + esc(r.region) + '<div class="note">' + esc(r.country || "") + "</div></td><td>" + esc(pw ? pw.name : r.pathway || "—") + '<div class="note">' + esc(r.pathway || "") + '</div></td><td class="num"><b>' + f3(r.ci) + '</b></td><td><span class="tag' + (r.evidenceType === "Operational" ? " op" : "") + '">' + esc(r.evidenceType) + '</span><div class="note">' + esc(r.evidenceQuality) + "</div></td><td>" + esc(r.dataYear || "—") + '</td><td style="min-width:220px">' + (r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.source) + "</a>" : esc(r.source)) + '<div class="note">' + esc(r.verification || "") + "</div></td><td>" + useLabel(r) + "</td></tr>";
      }).join("") + "</tbody>";
  }
  function renderSources() {
    var q = ($("src-search").value || "").toLowerCase(), info = {};
    D.records.forEach(function (r) {
      var k = r.url || r.source, i = info[k] || (info[k] = { products: {}, regions: {}, n: 0, inA: 0 });
      i.products[r.product] = 1; i.regions[r.region] = 1; i.n++; if (S.inScope(r, "A")) i.inA++;
    });
    var rows = D.sources.map(function (s, i) {
      var inf = info[s.url] || info[s.title] || { products: {}, regions: {}, n: 0, inA: 0 };
      return { i: i + 1, s: s, prods: Object.keys(inf.products).join(", "), regions: Object.keys(inf.regions).join(", "), n: inf.n, inA: inf.inA };
    }).filter(function (x) { return !q || (x.s.title + " " + x.prods + " " + x.regions + " " + (x.s.note || "")).toLowerCase().indexOf(q) >= 0; });
    $("src-sub").textContent = D.sources.length + " sources contribute the " + D.records.length + " records; each value can be traced to its source. Dataset exported " + D.generated + ".";
    $("sources-table").innerHTML = '<thead><tr><th class="num">No.</th><th>Source</th><th>Products · regions</th><th class="num">Records</th><th class="num">In benchmark A</th><th>Verification</th></tr></thead><tbody>' +
      rows.map(function (x) {
        return '<tr><td class="num">' + x.i + '</td><td style="min-width:280px">' + (x.s.url ? '<a href="' + esc(x.s.url) + '" target="_blank" rel="noopener">' + esc(x.s.title) + "</a>" : esc(x.s.title)) + "</td><td>" + esc(x.prods) + '<div class="note">' + esc(x.regions) + '</div></td><td class="num">' + x.n + '</td><td class="num">' + x.inA + "</td><td>" + esc(x.s.status || "") + '<div class="note" style="max-width:320px">' + esc(x.s.note || "") + "</div></td></tr>";
      }).join("") + "</tbody>";
  }

  /* ------------------------------------------------------------------ rate a product */
  var EST = {
    Ethylene: { model: "ethylene-v2-example.json", label: "ethane steam cracker", fields: [
      { k: "region", label: "Region for default factors", cell: "3 Setup!C16", type: "select", options: ["North America", "China", "Europe", "Middle East / GCC"], def: "North America" },
      { k: "prod", label: "Ethylene produced", unit: "t/yr", cell: "4 Production Input!F115", def: 1000000 },
      { k: "feed", label: "Ethane feed", unit: "t/yr", cell: "4 Production Input!F17", def: 1250000 },
      { k: "fg", label: "Internal fuel gas burned", unit: "t/yr", cell: "5 Energy & Utilities!F68", def: 175000 },
      { k: "ng", label: "Natural gas burned", unit: "GJ/yr", split: { "5 Energy & Utilities!F69": 1000000, "5 Energy & Utilities!F70": 580000 }, def: 1580000 },
      { k: "grid", label: "Grid electricity bought", unit: "MWh/yr", cell: "5 Energy & Utilities!C8", plus: { "5 Energy & Utilities!C7": 110000 }, def: 0 }] },
    HDPE: { model: "pe-v3-example.json", label: "HDPE gas-phase plant", fields: [
      { k: "region", label: "Region for default factors", cell: "3 Setup!C16", type: "select", options: ["North America", "China", "Europe", "Middle East / GCC"], def: "China" },
      { k: "prod", label: "HDPE produced (on-spec)", unit: "t/yr", cell: "4 Production Input!F115", def: 296800 },
      { k: "feed", label: "Ethylene feed", unit: "t/yr", cell: "4 Production Input!F17", def: 297000 },
      { k: "com", label: "1-Hexene comonomer", unit: "t/yr", cell: "4 Production Input!F19", def: 3500 },
      { k: "ng", label: "Natural gas burned", unit: "GJ/yr", split: { "5 Energy & Utilities!F68": 18000, "5 Energy & Utilities!F69": 1125000, "5 Energy & Utilities!F70": 54000 }, def: 1197000 },
      { k: "grid", label: "Grid electricity bought", unit: "MWh/yr", cell: "5 Energy & Utilities!C8", plus: { "5 Energy & Utilities!C7": 125000 }, def: 0 },
      { k: "steam", label: "Steam bought", unit: "GJ/yr", cell: "5 Energy & Utilities!C53", plus: { "5 Energy & Utilities!C59": 47500 }, def: 47500, offset: 47500 }] }
  };
  function currentRateCi() {
    if (st.rm === "estimate") return est.result && est.result.product === st.rp ? est.result.pcf : null;
    var v = parseFloat(st.rc); return isNaN(v) ? null : v;
  }
  function rateHTML(simple) {
    var p = st.rp, prodOpts = ["Ethylene", "HDPE", "LDPE", "LLDPE"].map(function (x) { return "<option" + (x === p ? " selected" : "") + ">" + x + "</option>"; }).join("");
    var h = '<div class="body' + (simple ? ' two"><div class="col-in">' : '">') + (simple ? "" : '<p class="note" style="margin:0">Place a product against the BEST benchmark: type its carbon footprint, or estimate it from a few plant figures with the BEST calculator engine.</p>') +
      '<div class="field"><label>Product</label><select data-rate="rp">' + prodOpts + "</select></div>" +
      '<div class="chips" style="width:max-content"><button type="button" data-rate-mode="known" aria-pressed="' + (st.rm === "known") + '">I know my PCF</button><button type="button" data-rate-mode="estimate" aria-pressed="' + (st.rm === "estimate") + '">Estimate it</button></div>';
    if (st.rm === "known") {
      h += '<div class="field"><label>Product carbon footprint (t CO₂e per t, cradle-to-gate)</label><input type="number" step="any" inputmode="decimal" data-rate="rc" value="' + esc(st.rc) + '" placeholder="e.g. 1.25"></div>';
    } else {
      var m = EST[p];
      if (!m) h += '<p class="warn">No worked example for ' + p + " yet. Estimates are available for ethylene (ethane cracker) and HDPE (gas phase); for " + p + " use “I know my PCF”.</p>";
      else {
        var vals = est.values[p] || {};
        h += '<p class="note" style="margin:0">Starts from the BEST worked example (' + m.label + "). Change any figure; everything else keeps the example's values.</p>";
        h += m.fields.map(function (f) {
          var v = f.k in vals ? vals[f.k] : f.def;
          if (f.type === "select") return '<div class="field"><label>' + f.label + "</label><select data-est='" + f.k + "'>" + f.options.map(function (o) { return "<option" + (o === v ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select></div>";
          return '<div class="inrow"><span class="lab">' + f.label + "<small>" + f.unit + '</small></span><input type="number" min="0" step="any" data-est="' + f.k + '" value="' + v + '"></div>';
        }).join("");
        h += '<div style="display:flex;gap:8px"><button type="button" class="btn primary" data-est-run>' + (est.busy ? "Calculating…" : "Calculate") + '</button><button type="button" class="btn" data-est-reset>Example values</button></div>';
      }
    }
    h += simple ? '</div><div class="col-out">' + (resultHTML(true) || '<p class="note">Type a footprint or press Calculate to see the rating here.</p>') + "</div></div>" : resultHTML(false) + "</div>";
    return h;
  }
  function resultHTML(simple) {
    var ci = currentRateCi(), p = st.rp, sc = rateScope();
    if (ci === null) return st.rm === "estimate" && est.error ? '<p class="warn">' + esc(est.error) + "</p>" : "";
    var peers = D.records.filter(function (r) { return r.product === p && S.inScope(r, sc); }).map(function (r) { return r.ci; });
    var s = S.summary(peers), t = S.tier(ci, s), score = S.score(ci, peers);
    var col = t === "BEST" ? "#0F5C55" : t === "BETTER" ? "#9FDDBF" : t === "GOOD" ? "#F3D9A4" : "#DDE4E1", fg = t === "BEST" ? "#fff" : "#0B2B2E";
    var h = '<div class="result">';
    if (st.rm === "estimate" && est.result) {
      var r = est.result;
      h += '<div><div class="muted" style="font-size:12px">Estimated PCF</div><div style="font:700 26px var(--display)">' + f3(r.pcf) + ' <small class="muted" style="font:500 12px var(--sans)">t CO₂e/t</small></div><div class="note">' + esc(r.status) + " · " + r.ms + " ms</div></div>";
      h += '<div class="kv">' + r.top.map(function (x) { return "<span>" + esc(x.name) + "</span><b>" + Math.round(x.share * 100) + "%</b>"; }).join("") + "</div>";
    }
    if (s.n < 2) { h += '<p class="note">Only ' + s.n + " " + p + " value" + (s.n === 1 ? "" : "s") + " in " + SCOPES[sc].short + ": no tier can be given (workbook rule).</p></div>"; return h; }
    h += '<div class="score"><div class="grade" style="background:' + col + ";color:" + fg + '">' + (t === "ABOVE RANGE" ? "ABOVE<br>RANGE" : t) + '</div><div><div class="big">' + score + ' <small>/ 100</small></div><div class="muted" style="font-size:12px">benchmark score</div></div></div>';
    h += '<div><div class="bar"><i style="left:' + Math.max(0, Math.min(100, score)) + '%"></i></div><div class="barlab"><span>higher intensity</span><span>lower intensity</span></div></div>';
    h += '<p class="note" style="margin:0"><b>' + f3(ci) + " t CO₂e/t</b> is lower than " + score + "% of the " + s.n + " " + p + " values in " + SCOPES[sc].short + " (median " + f3(s.median) + "). 50 is median performance.</p>";
    h += '<div class="kv"><span><span class="tier tier-BEST">BEST</span></span><b>≤ ' + f3(s.tiers.best) + '</b><span><span class="tier tier-BETTER">BETTER</span></span><b>≤ ' + f3(s.tiers.better) + '</b><span><span class="tier tier-GOOD">GOOD</span></span><b>≤ ' + f3(s.tiers.good) + '</b><span><span class="tier tier-ABOVE">ABOVE RANGE</span></span><b>&gt; ' + f3(s.tiers.good) + "</b></div>";
    h += '<p class="note" style="margin:0">' + s.method + " rule, " + SCOPES[sc].name.toLowerCase() + ". " + (simple ? "Change the evidence in the sentence above" : "Change the scope in the filters") + " to compare with the other benchmark option.</p></div>";
    return h;
  }
  function renderRate() {
    $("rate-box").innerHTML = '<div class="head"><h3>Rate a product</h3><button type="button" class="linkbtn" data-rate-clear>Clear</button></div>' + rateHTML(false);
    $("simple-rate").innerHTML = rateHTML(true);
  }
  function loadModel(p) {
    var m = EST[p];
    if (est.cache[m.model]) return Promise.resolve(est.cache[m.model]);
    return fetch(m.model).then(function (r) { if (!r.ok) throw new Error("model " + r.status); return r.json(); }).then(function (j) { est.cache[m.model] = j; return j; });
  }
  function runEstimate() {
    var p = st.rp, m = EST[p]; if (!m) return;
    est.busy = true; est.error = null; renderRate();
    loadModel(p).then(function (model) {
      return new Promise(function (res) { setTimeout(function () { res(model); }, 20); });
    }).then(function (model) {
      var vals = est.values[p] || {}, ch = {};
      m.fields.forEach(function (f) {
        var v = f.k in vals ? vals[f.k] : f.def;
        if (f.type === "select") { ch[f.cell] = v; return; }
        v = Math.max(0, +v || 0);
        if (f.split) { var tot = 0, k; for (k in f.split) tot += f.split[k]; for (k in f.split) ch[k] = v * f.split[k] / tot; }
        else ch[f.cell] = v;
        if (f.plus) for (var c in f.plus) ch[c] = f.plus[c] + v - (f.offset || 0);
      });
      var wb = new window.BestEngine.Workbook(model); wb.setMany(ch);
      var t0 = performance.now(), pcf = wb.get("8 Calc Engine!F70"), status = wb.get("8 Calc Engine!F177"), terms = [], total = 0;
      for (var r = 5; r <= 23; r++) { var v = wb.get("8 Calc Engine!F" + r); if (typeof v === "number" && v > 0) { terms.push({ name: String(wb.get("8 Calc Engine!C" + r)).split(" (")[0].split(" — ")[0], v: v }); total += v; } }
      terms.sort(function (a, b) { return b.v - a.v; });
      est.result = { product: p, pcf: pcf, status: status, ms: Math.round(performance.now() - t0), top: terms.slice(0, 4).map(function (x) { return { name: x.name, share: x.v / total }; }) };
      if (typeof pcf !== "number") { est.error = "The calculator could not produce a result with these figures."; est.result = null; }
    }).catch(function (e) { est.error = "Could not load the calculator (" + e.message + ")."; est.result = null; })
      .then(function () { est.busy = false; renderAll(); });
  }

  /* ------------------------------------------------------------------ simple view */
  function renderSimple() {
    var regions = {}, classes = {};
    D.records.forEach(function (r) { if (S.inScope(r, st.scope) && r.product === st.rp) { regions[r.region] = 1; classes[r.pathwayClass || "Not stated"] = 1; } });
    var reg = st.region && st.region.length === 1 ? st.region[0] : "", cls = st.pathwayClass && st.pathwayClass.length === 1 ? st.pathwayClass[0] : "";
    var sel = function (name, opts, cur, anyLabel) {
      return '<select data-simple="' + name + '">' + (anyLabel ? '<option value="">' + anyLabel + "</option>" : "") + opts.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(l) + "</option>"; }).join("") + "</select>";
    };
    $("sentence").innerHTML = "Benchmark the carbon intensity of " + sel("rp", ["Ethylene", "HDPE", "LDPE", "LLDPE"], st.rp) + " made in " + sel("region", Object.keys(regions).sort(), reg, "any region") +
      " · " + sel("pathwayClass", Object.keys(classes).sort(), cls, "any route type") + " · using " + sel("scope", Object.keys(SCOPES).map(function (k) { return [k, SCOPES[k].short]; }), st.scope) + ".";
    var recs = D.records.filter(function (r) { return S.inScope(r, st.scope) && r.product === st.rp && (!reg || r.region === reg) && (!cls || (r.pathwayClass || "Not stated") === cls); });
    var s = S.summary(recs.map(function (r) { return r.ci; })), src = {};
    recs.forEach(function (r) { src[r.url || r.source] = 1; });
    $("simple-scope-note").textContent = SCOPES[st.scope].desc;
    $("simple-bench").innerHTML = s.n ? '<div><div class="v">' + f3(s.median) + ' <small>t CO₂e/t</small></div><div class="muted">Median of ' + s.n + " record" + (s.n > 1 ? "s" : "") + "</div></div>" +
      '<div class="mini-cards"><div class="card"><div class="muted" style="font-size:12px">Middle 50%</div><b style="font:700 20px var(--display)">' + f2(s.p25) + "–" + f2(s.p75) + '</b></div><div class="card"><div class="muted" style="font-size:12px">Lowest – highest</div><b style="font:700 20px var(--display)">' + f2(s.min) + " to " + f2(s.max) + '</b></div><div class="card"><div class="muted" style="font-size:12px">Sources</div><b style="font:700 20px var(--display)">' + Object.keys(src).length + '</b></div><div class="card"><div class="muted" style="font-size:12px">Rule</div><b style="font:600 14px var(--display)">' + s.method + "</b></div></div>" +
      (s.tiers ? '<div class="tiers-row" style="width:100%"><span class="tier tier-BEST">BEST ≤ ' + f3(s.tiers.best) + '</span><span class="tier tier-BETTER">BETTER ≤ ' + f3(s.tiers.better) + '</span><span class="tier tier-GOOD">GOOD ≤ ' + f3(s.tiers.good) + '</span><span class="tier tier-ABOVE">ABOVE RANGE &gt; ' + f3(s.tiers.good) + "</span></div>" : '<p class="note" style="width:100%">Fewer than 2 values: reference only, no tiers.</p>')
      : '<p class="muted">No records for this peer group. Try “any region”.</p>';
  }

  /* ------------------------------------------------------------------ render all */
  function renderAll() {
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === st.view)); });
    $("detailed").classList.toggle("hidden", st.view !== "detailed"); $("simple").classList.toggle("hidden", st.view !== "simple");
    $("tabs").classList.toggle("hidden", st.view !== "detailed");
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === st.tab)); });
    ["ci", "bench", "records", "sources"].forEach(function (t) { $("tab-" + t).classList.toggle("hidden", t !== st.tab); });
    $("ctl-ci").classList.toggle("hidden", st.tab === "sources"); $("stats").classList.toggle("hidden", st.tab === "sources");
    renderFilters(); renderControls();
    var recs = filtered(), gs = groups(recs);
    renderStats(recs, gs);
    if (st.tab === "ci") renderChart(gs);
    if (st.tab === "bench") renderBench(gs);
    if (st.tab === "records") renderRecords(recs);
    if (st.tab === "sources") renderSources();
    renderRate(); if (st.view === "simple") renderSimple();
    toHash();
  }

  /* ------------------------------------------------------------------ events */
  function bind() {
    document.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; lastBtn = b;
      if (b.hasAttribute("data-pick-close")) { $("pick").classList.add("hidden"); return; }
      if (b.hasAttribute("data-view")) { st.view = b.getAttribute("data-view"); renderAll(); }
      else if (b.hasAttribute("data-tab")) { st.tab = b.getAttribute("data-tab"); renderAll(); }
      else if (b.hasAttribute("data-key")) { var k = b.getAttribute("data-key"), v = b.getAttribute("data-val"); st[k] = k === "min" ? +v : v; renderAll(); }
      else if (b.hasAttribute("data-all")) { st[b.getAttribute("data-all")] = null; renderAll(); }
      else if (b.hasAttribute("data-none")) { st[b.getAttribute("data-none")] = []; renderAll(); }
      else if (b.hasAttribute("data-rate-mode")) { st.rm = b.getAttribute("data-rate-mode"); renderAll(); }
      else if (b.hasAttribute("data-rate-clear")) { st.rc = ""; est.result = null; est.error = null; renderAll(); }
      else if (b.hasAttribute("data-est-run")) { if (!est.busy) runEstimate(); }
      else if (b.hasAttribute("data-est-reset")) { est.values[st.rp] = {}; est.result = null; renderAll(); }
      else if (b.id === "reset") { var keep = { view: st.view, tab: st.tab }; st = JSON.parse(JSON.stringify(DEF)); st.view = keep.view; st.tab = keep.tab; renderAll(); }
      else if (b.id === "copy-link") { toHash(); (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function () { b.textContent = "Link copied"; setTimeout(function () { b.textContent = "Copy link to this view"; }, 1600); }, function () { b.textContent = "Copy the address bar"; }); }
      else if (b.id === "dl-bench") { var gs = groups(filtered()); download("best-benchmark-values.csv", [[BY[st.by], "n", "min", "p10", "p25", "median", "p75", "p90", "max", "method", "best_upper", "better_upper", "good_upper"]].concat(gs.map(function (g) { var s = g.s, t = s.tiers || {}; return [g.key, s.n, s.min, s.p10, s.p25, s.median, s.p75, s.p90, s.max, s.method, t.best, t.better, t.good]; }))); }
      else if (b.id === "dl-records") { download("best-benchmark-records.csv", [["id", "product", "region", "country", "pathway", "pathway_name", "ci_tco2e_per_t", "evidence_type", "evidence_quality", "data_year", "publication_year", "boundary", "source", "url", "verification", "benchmark_A", "benchmark_B", "exclusion"]].concat(filtered().map(function (r) { return [r.id, r.product, r.region, r.country, r.pathway, D.pathways[r.pathway] ? D.pathways[r.pathway].name : "", r.ci, r.evidenceType, r.evidenceQuality, r.dataYear, r.pubYear, r.boundary, r.source, r.url, r.verification, S.inScope(r, "A") ? "yes" : "no", S.inScope(r, "B") ? "yes" : "no", r.exclusion]; }))); }
      else if (b.id === "dl-sources") { download("best-benchmark-sources.csv", [["title", "url", "records", "verification", "note"]].concat(D.sources.map(function (s) { return [s.title, s.url, s.records, s.status, s.note]; }))); }
    });
    document.addEventListener("change", function (e) {
      var t = e.target;
      if (t.name === "scope") { st.scope = t.value; renderAll(); }
      else if (t.hasAttribute("data-facet")) { setFacet(t.getAttribute("data-facet"), t.value, t.checked); renderAll(); }
      else if (t.id === "c-full") { st.full = t.checked; renderAll(); }
      else if (t.id === "c-sort") { st.sort = t.checked; renderAll(); }
      else if (t.getAttribute("data-rate") === "rp") { st.rp = t.value; est.result = null; est.error = null; renderAll(); }
      else if (t.hasAttribute("data-est")) { var p = st.rp; est.values[p] = est.values[p] || {}; est.values[p][t.getAttribute("data-est")] = t.tagName === "SELECT" ? t.value : t.value === "" ? 0 : +t.value; }
      else if (t.hasAttribute("data-simple")) {
        var k = t.getAttribute("data-simple");
        if (k === "rp") { st.rp = t.value; est.result = null; st.product = [t.value]; }
        else if (k === "scope") st.scope = t.value;
        else st[k] = t.value ? [t.value] : null;
        renderAll();
      }
    });
    document.addEventListener("input", function (e) {
      var t = e.target;
      if (t.getAttribute("data-rate") === "rc") {
        st.rc = t.value;
        var pos = t.selectionStart, focusedInSimple = !!t.closest("#simple-rate");
        var recs = filtered(), gs = groups(recs);
        if (st.tab === "ci" && st.view === "detailed") renderChart(gs);
        renderRate(); toHash();
        var again = document.querySelector((focusedInSimple ? "#simple-rate" : "#rate-box") + ' [data-rate="rc"]');
        if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (x) {} }
      }
      if (t.id === "src-search") renderSources();
    });
  }

  /* ------------------------------------------------------------------ start */
  Promise.all([fetch("data.json").then(function (r) { return r.json(); }), fetch("excel-reference.json").then(function (r) { return r.json(); }).catch(function () { return null; })])
    .then(function (res) {
      D = res[0]; REF = res[1];
      fromHash(); bind(); renderAll();
    })
    .catch(function (e) { document.body.insertAdjacentHTML("beforeend", '<p class="pad">Could not load the benchmark data: ' + esc(e.message) + "</p>"); });
})();
