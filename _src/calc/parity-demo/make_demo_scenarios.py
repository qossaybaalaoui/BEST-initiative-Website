"""Build the scenario set for the live Excel-vs-web parity demo.

Every scenario is a complete state of the calculator, written over the blank template:
  E1  the HDPE worked example (Faraj's example, from assets/calc/pe-v3-example.json)
  E2  the LDPE test case (BEST_PE_PCF_Calculator_V3_TEST_LDPE.xlsx)
  E0  the blank template
  R.. random variations of E1 and E2 (fixed seed): numbers scaled, sometimes set to zero,
      dropdowns switched to another option of their own list.

Outputs
  scenarios-pe.js   window.PARITY_SCENARIOS = {...}  (read by the web page)
  writes-pe.tsv     one line per cell to write in Excel, per scenario (read by run-excel.ps1)

Usage: python3 make_demo_scenarios.py <template.xlsx> <ldpe-test.xlsx> <model-template.json>
                                      <model-example.json> <outdir> [per_base] [seed]
"""
import sys, json, random, datetime, os
import openpyxl
from openpyxl.utils import range_boundaries

tpl_xlsx, ldpe_xlsx, tpl_json, ex_json, outdir = sys.argv[1:6]
per_base = int(sys.argv[6]) if len(sys.argv) > 6 else 14
seed = int(sys.argv[7]) if len(sys.argv) > 7 else 2026
INPUT_SHEETS = ("3 Setup", "4 Production Input", "5 Energy & Utilities", "6 Transport", "7 Waste & CCUS")

tpl = json.load(open(tpl_json))["cells"]          # clean template (what the website ships)
ex = json.load(open(ex_json))["cells"]             # HDPE worked example


def jsonable(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        if not isinstance(v, datetime.datetime):
            v = datetime.datetime(v.year, v.month, v.day)
        return round((v - datetime.datetime(1899, 12, 30)).total_seconds() / 86400, 10)
    if isinstance(v, datetime.time):
        return (v.hour * 3600 + v.minute * 60 + v.second) / 86400
    return v


def cells_of(path):
    wb = openpyxl.load_workbook(path)
    out = {}
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for c in row:
                v = c.value
                if v is None:
                    continue
                if hasattr(v, "text"):
                    v = "=" + v.text.lstrip("=")
                out[f"{ws.title}!{c.coordinate}"] = jsonable(v)
    return out


def norm_formula(v):
    # Excel shortens $C$17:$C$17 to $C$17 when it saves: same formula
    if isinstance(v, str) and v.startswith("="):
        import re
        return re.sub(r"(\$?[A-Z]+\$?\d+):\1(?![\d])", r"\1", v)
    return v


def diff(state):
    keys = sorted(set(state) | set(tpl))      # sorted: the scenario set must not depend on hash order
    return {k: state.get(k) for k in keys if norm_formula(state.get(k)) != norm_formula(tpl.get(k))}


local_tpl = cells_of(tpl_xlsx)      # the copy Excel will open (may hold earlier hand edits)
ldpe = cells_of(ldpe_xlsx)
base = {"E1": diff(ex), "E2": diff(ldpe)}
start_diff = diff(local_tpl)        # cells to restore in the Excel copy

# ---- dropdown lists (from the template's own data validations; option values Excel saved)
wb = openpyxl.load_workbook(tpl_xlsx)
wv = openpyxl.load_workbook(tpl_xlsx, data_only=True)


def list_options(formula):
    f = (formula or "").strip()
    if f.startswith('"'):
        return [x.strip() for x in f.strip('"').split(",") if x.strip()]
    f = f.lstrip("=")
    if f in wb.defined_names:
        dests = list(wb.defined_names[f].destinations)
    elif "!" in f:
        sh, rng = f.rsplit("!", 1)
        dests = [(sh.strip("'"), rng)]
    else:
        return []
    opts = []
    for sh, rng in dests:
        if sh not in wv.sheetnames:
            continue
        c1, r1, c2, r2 = range_boundaries(rng.replace("$", ""))
        for r in range(r1, r2 + 1):
            for c in range(c1, c2 + 1):
                v = wv[sh].cell(r, c).value
                if v not in (None, "") and not (isinstance(v, str) and v.startswith("#")):
                    opts.append(v)
    return opts


dv = {}
for name in INPUT_SHEETS:
    for d in wb[name].data_validations.dataValidation:
        if d.type != "list":
            continue
        opts = list_options(d.formula1)
        if len(opts) < 2:
            continue
        for rng in str(d.sqref).split():
            c1, r1, c2, r2 = range_boundaries(rng)
            for r in range(r1, r2 + 1):
                for c in range(c1, c2 + 1):
                    dv[f"{name}!{openpyxl.utils.get_column_letter(c)}{r}"] = opts


def state_of(d):
    s = dict(tpl)
    for k, v in d.items():
        if v is None:
            s.pop(k, None)
        else:
            s[k] = v
    return s


rnd = random.Random(seed)
# Kinds of variation. Realistic ones keep the plant consistent (the calculator stays READY);
# "stress" ones break it on purpose (both tools must then block in the same way).
PLAN = ["plant", "energy", "logistics", "options", "plant", "energy", "logistics", "options",
        "plant", "energy", "logistics", "options", "stress", "stress"]
LABEL = {"plant": "plant size scaled", "energy": "energy & utilities changed",
         "logistics": "transport & waste changed", "options": "options switched",
         "stress": "stress test (random)"}
scen = [
    {"id": "E1", "title": "HDPE worked example", "detail": "Faraj's worked example, unchanged", "base": None, "changes": {}},
    {"id": "E2", "title": "LDPE test case", "detail": "Your LDPE test file, unchanged", "base": None, "changes": {}},
]


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and not (isinstance(v, int) and 1900 <= v <= 2100) and v != 0


n = 0
for b, bname in (("E1", "HDPE"), ("E2", "LDPE")):
    st = state_of(base[b])
    inp = {k: st[k] for k in sorted(st) if k.split("!")[0] in INPUT_SHEETS and k not in dv}
    qty_cols = {"4 Production Input": ("F", "I", "N", "U"), "5 Energy & Utilities": ("C", "E", "F", "K", "L"),
                "6 Transport": ("L",), "7 Waste & CCUS": ("D", "E")}
    def col(k): return "".join(ch for ch in k.split("!")[1] if ch.isalpha())
    qty = [(k, v) for k, v in inp.items() if is_num(v) and col(k) in qty_cols.get(k.split("!")[0], ())]
    energy = [(k, v) for k, v in inp.items() if is_num(v) and k.startswith("5 Energy")]
    logist = [(k, v) for k, v in inp.items() if is_num(v) and k.split("!")[0] in ("6 Transport", "7 Waste & CCUS")]
    allnum = [(k, v) for k, v in inp.items() if is_num(v)]
    drops = [(k, st[k], o) for k, o in dv.items() if st.get(k) not in (None, "")]
    opt_drops = [d for d in drops if d[0].split("!")[0] in ("3 Setup", "5 Energy & Utilities", "6 Transport", "7 Waste & CCUS")]
    log_drops = [d for d in drops if d[0].split("!")[0] in ("6 Transport", "7 Waste & CCUS")]
    for kind in PLAN:
        ch, note = {}, ""
        if kind == "plant":
            f = round(rnd.choice([rnd.uniform(.5, .9), rnd.uniform(1.1, 2)]), 3)
            for k, v in qty:
                ch[k] = round(v * f, 6)
            note = f"all plant quantities ×{f}"
        elif kind == "energy":
            for k, v in energy:
                if rnd.random() < .6:
                    ch[k] = round(v * rnd.uniform(.5, 1.5), 6)
        elif kind == "logistics":
            for k, v in logist:
                if rnd.random() < .7:
                    ch[k] = round(v * rnd.uniform(.3, 2.5), 6)
            for k, v, o in rnd.sample(log_drops, min(2, len(log_drops))):
                ch[k] = rnd.choice([x for x in o if x != v] or [v])
        elif kind == "options":
            for k, v, o in rnd.sample(opt_drops, min(4, len(opt_drops))):
                ch[k] = rnd.choice([x for x in o if x != v] or [v])
        else:
            for k, v in allnum:
                if rnd.random() < .5:
                    ch[k] = 0 if rnd.random() < .15 else round(v * rnd.uniform(.1, 3), 6)
            for k, v, o in rnd.sample(drops, min(5, len(drops))):
                ch[k] = rnd.choice([x for x in o if x != v] or [v])
        ch = {k: v for k, v in ch.items() if v != st.get(k)}
        n += 1
        nn = sum(1 for k in ch if k not in dv)
        nd = len(ch) - nn
        detail = note or ", ".join(x for x in (f"{nn} numbers changed" if nn else "", f"{nd} options switched" if nd else "") if x)
        scen.append({"id": f"R{n:02d}", "title": f"{bname} · {LABEL[kind]}", "kind": kind,
                     "detail": detail, "base": b, "changes": ch})
scen.append({"id": "E0", "title": "Blank template", "detail": "No data entered (edge case)", "base": None, "changes": {}})


def full_diff(s):
    if s["id"] == "E0":
        return {}
    d = dict(base[s["base"] or s["id"]])
    d.update(s["changes"])
    return d


diffs = {s["id"]: full_diff(s) for s in scen}
union = set(start_diff)
for d in diffs.values():
    union |= set(d)
union = sorted(union)

# ---- web page data: template diff per scenario (the page applies it over the template model)
os.makedirs(outdir, exist_ok=True)
page = {"generated": datetime.date.today().isoformat(), "seed": seed, "scenarios": [
    {k: s.get(k) for k in ("id", "title", "detail", "base", "kind")} | {"cells": diffs[s["id"]],
     "changed": sorted(s["changes"].keys())} for s in scen]}
with open(os.path.join(outdir, "scenarios-pe.js"), "w", encoding="utf-8") as f:
    f.write("window.PARITY_SCENARIOS = " + json.dumps(page, ensure_ascii=False, separators=(",", ":")) + ";\n")


# ---- Excel writes: full state of every cell in the union, per scenario
def enc(v):
    if v is None:
        return "x", ""
    if isinstance(v, bool):
        return "b", "1" if v else "0"
    if isinstance(v, (int, float)):
        return "n", repr(float(v)) if isinstance(v, float) else str(v)
    s = str(v)
    if s.startswith("=") and len(s) > 1:
        return "f", s
    return "s", s


def esc(s):
    return s.replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n").replace("\r", "\\r")


lines = ["id\tsheet\taddr\ttype\tvalue"]
for s in scen:
    d = diffs[s["id"]]
    for k in union:
        v = d[k] if k in d else tpl.get(k)
        t, val = enc(v)
        sh, addr = k.rsplit("!", 1)
        lines.append(f"{s['id']}\t{sh}\t{addr}\t{t}\t{esc(val)}")
with open(os.path.join(outdir, "writes-pe.tsv"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(lines) + "\n")
with open(os.path.join(outdir, "scenario-list-pe.tsv"), "w", encoding="utf-8", newline="\n") as f:
    f.write("id\ttitle\n" + "".join(f"{s['id']}\t{s['title']}\n" for s in scen))

formula_keys = sorted(k for k, v in tpl.items() if isinstance(v, str) and v.startswith("=") and len(v) > 1)
with open(os.path.join(outdir, "outputs-pe.tsv"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(formula_keys) + "\n")

print(f"{len(scen)} scenarios, {len(union)} cells written per scenario, "
      f"{len(start_diff)} cells restored in the Excel copy, {len(dv)} dropdown cells, "
      f"{len(formula_keys)} formula cells read back")
print("strings that Excel could read as numbers:",
      sorted({str(v) for d in diffs.values() for v in d.values() if isinstance(v, str) and not v.startswith("=")
              and v.replace('.', '', 1).replace('-', '', 1).strip().isdigit()})[:20])
