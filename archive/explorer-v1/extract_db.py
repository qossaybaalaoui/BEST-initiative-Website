"""Export the public part of the BEST benchmark database (Excel) to data.json for the explorer.
Kept: what a reader needs to see and check each value. Left out: internal notes, audit actions, record origin."""
import json, openpyxl, warnings, datetime
warnings.filterwarnings("ignore")
SRC = "/mnt/user-data/uploads/ecbceb75-3._BEST_Ethylene__PE_Benchmark_Database.xlsx"
wv = openpyxl.load_workbook(SRC, data_only=True)
def clean(v):
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e6: return int(v)
    if isinstance(v, (datetime.date, datetime.datetime)): return v.isoformat()[:10]
    if isinstance(v, str): return " ".join(v.split()) or None
    return v
m = wv["Master_Database"]; hdr = [c.value for c in m[1]]
KEEP = {"ID":"id","Product":"product","Region":"region","Country / facility":"country","Technology":"technology",
        "Process route":"route","Feedstock":"feedstock","Standardized pathway":"pathway","Pathway class":"pathwayClass",
        "CI (tCO2e/t)":"ci","System boundary":"boundary","Data year":"dataYear","Publication year":"pubYear",
        "Evidence category":"evidenceCategory","Evidence quality":"evidenceQuality","Evidence type":"evidenceType",
        "Use in regional benchmark?":"useRegional","Use in product-wide benchmark?":"useProduct",
        "Sample / coverage":"coverage","Source title":"source","Source URL":"url",
        "Source verification status":"verification","Benchmark exclusion / qualification":"exclusion"}
recs = []
for r in m.iter_rows(min_row=2, values_only=True):
    if r[0] is None or not r[1]: continue
    d = {KEEP[h]: clean(v) for h, v in zip(hdr, r) if h in KEEP}
    d["evidenceQuality"] = (d.get("evidenceQuality") or "").replace("Tier 1 - ", "Tier 1 — ").replace("Tier 3 company", "Tier 3 — company").replace("Tier 3— company", "Tier 3 — company")
    recs.append(d)
s = wv["Sources"]; sh = [c.value for c in s[1]]; sources = []
for r in s.iter_rows(min_row=2, values_only=True):
    if not r[0]: continue
    sources.append({"title": clean(r[0]), "records": clean(r[1]), "url": clean(r[2]), "status": clean(r[3]), "note": clean(r[4])})
p = wv["Pathway_Dictionary"]; paths = {}
for r in p.iter_rows(min_row=2, values_only=True):
    if r[0]: paths[clean(r[0])] = {"name": clean(r[1]), "definition": clean(r[2]), "category": clean(r[3])}
def table(name, first, ncol, keys):
    out = []
    for r in wv[name].iter_rows(min_row=first, values_only=True):
        if not r[0] or str(r[0]).startswith(("Benchmark classification", "Rule", "BEST =", "BETTER =", "GOOD =", "ABOVE")): continue
        out.append({k: clean(v) for k, v in zip(keys, r[:ncol])})
    return out
ref = {
 "A": table("Result_CI Benchmark (1st )", 5, 14, ["product","n","method","best","better","good","above","notes",None,"min","p25","median","p75","max"]),
 "B": table("Result_CI Benchmark(2nd)", 5, 14, ["product","n","method","best","better","good","above","notes",None,"min","p25","median","p75","max"]),
}
json.dump({"generated": datetime.date.today().isoformat(), "source": "BEST Ethylene & PE Benchmark Database (Excel)",
           "records": recs, "sources": sources, "pathways": paths}, open("data.json", "w"), ensure_ascii=False, indent=0)
json.dump(ref, open("excel-reference.json", "w"), ensure_ascii=False, indent=1)
print(len(recs), "records,", len(sources), "sources,", len(paths), "pathways")
import collections
print(collections.Counter((r["product"], r["useProduct"], r["useRegional"]) for r in recs))
