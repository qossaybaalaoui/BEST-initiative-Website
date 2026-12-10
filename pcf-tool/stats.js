/* Benchmark statistics, written to give exactly what the BEST benchmark database (Excel) computes:
   - P25 / P75: inclusive rank interpolation (Excel's SMALL/INT/MOD formula = PERCENTILE.INC)
   - Median: middle value, or mean of the two middle values
   - Tiers (sheet "Result_CI Benchmark"):
       n >= 5   BEST <= P25 < BETTER <= Median < GOOD <= P75 < ABOVE RANGE
       n 2–4    BEST <= Min < BETTER <= Median < GOOD <= Max < ABOVE RANGE
       n = 1    reference only, no tier;  n = 0  no benchmark
   - Which records count (sheet "_Calc_Vector_Helper"):
       Option A  'Use in product-wide benchmark?' = Yes and a CI value
       Option B  Option A and 'Use in regional benchmark?' = Yes (benchmark-eligible operational evidence) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.BestStats = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  function sorted(values) { return values.filter(function (v) { return typeof v === "number" && isFinite(v); }).sort(function (a, b) { return a - b; }); }
  function pct(s, p) {                      // s sorted ascending; Excel: SMALL(k) + frac*(SMALL(k+1)-SMALL(k)), k = INT(1+(n-1)p)
    var n = s.length; if (!n) return null; if (n === 1) return s[0];
    var h = 1 + (n - 1) * p, k = Math.floor(h), f = h - k;
    return k >= n ? s[n - 1] : s[k - 1] + f * (s[k] - s[k - 1]);
  }
  function summary(values) {
    var s = sorted(values), n = s.length;
    if (!n) return { n: 0 };
    var med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2, sum = 0;
    for (var i = 0; i < n; i++) sum += s[i];
    var out = { n: n, min: s[0], p10: pct(s, 0.1), p25: pct(s, 0.25), median: med, p75: pct(s, 0.75), p90: pct(s, 0.9), max: s[n - 1], mean: sum / n };
    out.method = n >= 5 ? "Percentile" : n >= 2 ? "Min–Median–Max" : "Single reference";
    if (n >= 2) out.tiers = n >= 5 ? { best: out.p25, better: out.median, good: out.p75 } : { best: out.min, better: out.median, good: out.max };
    return out;
  }
  function tier(ci, st) {
    if (!st || !st.tiers || typeof ci !== "number") return null;
    var t = st.tiers;
    return ci <= t.best ? "BEST" : ci <= t.better ? "BETTER" : ci <= t.good ? "GOOD" : "ABOVE RANGE";
  }
  // Share of the peer values that are higher (worse) than ci: the 0–100 benchmark score
  function score(ci, values) {
    var s = sorted(values); if (!s.length) return null;
    var above = 0, equal = 0;
    for (var i = 0; i < s.length; i++) { if (s[i] > ci) above++; else if (s[i] === ci) equal++; }
    return Math.round(100 * (above + equal / 2) / s.length);
  }
  function inScope(r, scope) {
    if (typeof r.ci !== "number") return false;
    if (scope === "all") return true;
    if (r.useProduct !== "Yes") return false;
    return scope === "B" ? r.useRegional === "Yes" : true;
  }
  return { summary: summary, tier: tier, score: score, inScope: inScope, pct: pct };
});
