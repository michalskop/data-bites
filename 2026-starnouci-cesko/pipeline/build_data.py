"""Build the population-by-age series and the hex order for the scaled map.

Inputs (data/raw/, downloaded from ČSÚ, see README):
  * Demografická příručka 2025 (data/raw/dp2025/, all tables of the edition):
      1.12  census totals 1869–2021 (today's territory) -> 1869
      1.4   mid-year population 1870–1918                 -> 1870–1918
      1.5a  mid-year population 1919–2025                 -> 1919
      1.7   mid-year population 1920–2025, incl. Germans in 1938–1946
      1.10  mid-year population by 5-year age group 1920–1937 and 1945–2025
            (1945 and 1946 excluding Germans)
  * data/age_anchors.csv: hand-entered age structure for years without ČSÚ
    age tables (1857, from Srb 2004 as quoted in Demografie 60(1), 2018).
  * Projekce obyvatelstva ČR 2023–2100, tab. 1/5/9: population on 1 January
    by single year of age, medium/low/high variant (projection).
  * Natural Earth 10m admin-1 regions of Czechia (dissolved to the outline).

Age structure where ČSÚ has no age table:
  * 1945, 1946: the age table covers the population without Germans; the
    Germans (mid-year total from 1.7 minus the age-table total: 2.81 M and
    1.36 M) are given the 1937 age shares.
  * 1938–1944: shares interpolated linearly between 1937 and 1945.
  * 1869–1919: shares interpolated linearly between the 1857 anchor and 1920.
  Totals are ČSÚ figures in every year.

Outputs:
  * data/population_age_cz.csv: one row per year and series.
  * renderer/data.json: the series used by the renderer plus the hex order.

Hex order: the country outline (projected to EPSG:3035, centred on its
centroid, normalised so that its area equals one hex) is scaled by sqrt(N)
to hold N hexes. For every hex centre c of a fixed grid we compute the
smallest scale at which c lies inside the scaled outline,
s_c = |c| / R(theta), where R is the farthest boundary crossing along the
ray from the centroid. Sorting by s_c gives a nested sequence: the map for N
people-hexes is always the first N hexes, so the shape grows and shrinks at
its edges.
"""

import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np
from openpyxl import load_workbook
from pyproj import Transformer
from shapely.geometry import LineString, Polygon, shape
from shapely.ops import transform, unary_union

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
DP = RAW / "dp2025"
ANCHORS = ROOT / "data" / "age_anchors.csv"
PROJ_XLSX = {
    "stredni": RAW / "csu_projekce2023_t01_stredni.xlsx",
    "nizka": RAW / "csu_projekce2023_t05_nizka.xlsx",
    "vysoka": RAW / "csu_projekce2023_t09_vysoka.xlsx",
}
OUTLINE_SRC = RAW / "ne_10m_cz_kraje.geojson"

FIRST_YEAR, LAST_HIST, LAST_YEAR = 1869, 2025, 2100
GROUPS = ("a0_19", "a20_59", "a60p")
# Quality flag per year: 0 = ČSÚ totals and age table, 1 = ČSÚ totals with
# estimated age split, 2 = projection.
ACTUAL, AGE_ESTIMATED, PROJECTION = 0, 1, 2


def sheet(name):
    return list(load_workbook(DP / name, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True))


def group_of_label(label):
    """Map a ČSÚ age label (0, '1–4', '85+', 37, '100+') to an age group."""
    if isinstance(label, (int, float)):
        start = int(label)
    else:
        start = int(str(label).replace("–", "-").split("-")[0].rstrip("+"))
    return "a0_19" if start < 20 else "a20_59" if start < 60 else "a60p"


def year_of(cell):
    """'19451)' -> 1945, 1950 -> 1950, other -> None."""
    s = str(cell).strip() if cell is not None else ""
    return int(s[:4]) if s[:4].isdigit() and s[:2] in ("18", "19", "20") else None


def read_totals():
    totals = {}
    for r in sheet("130055260112.xlsx"):  # census totals
        if r[0] == 1869:
            totals[1869] = r[1]
    for r in sheet("130055260104.xlsx"):  # 1870–1918
        if isinstance(r[0], int) and 1870 <= r[0] <= 1918:
            totals[r[0]] = r[1]
    for r in sheet("130055260105a.xlsx"):  # 1919
        if r[0] == 1919:
            totals[1919] = r[1]
    for r in sheet("130055260107.xlsx"):  # 1920–2025, incl. Germans 1938–1946
        if isinstance(r[0], int) and 1920 <= r[0] <= LAST_HIST:
            totals[r[0]] = r[1]
    missing = [y for y in range(FIRST_YEAR, LAST_HIST + 1) if y not in totals]
    assert not missing, missing
    return totals


def read_age_table():
    """Table 1.10 -> {year: {group: count}} (as published, unknown age spread)."""
    rows = sheet("130055260110.xlsx")
    header = rows[3]
    assert str(rows[4][1]).startswith("Obě pohlaví"), rows[4]
    out = {}
    for col, cell in enumerate(header):
        year = year_of(cell)
        if year is None:
            continue
        sums = dict.fromkeys(GROUPS, 0)
        total = unknown = None
        for r in rows[5:26]:  # the "both sexes" block
            label = str(r[0]).split("\n")[0]
            if label == "Celkem":
                total = r[col]
            elif label == "nezjištěn":
                unknown = r[col] if isinstance(r[col], (int, float)) else 0
            else:
                sums[group_of_label(r[0])] += r[col]
        known = sum(sums.values())
        assert abs(known + (unknown or 0) - total) <= 2, (year, known, unknown, total)
        out[year] = {g: v * total / known for g, v in sums.items()}
    return out


def read_history():
    """{year: ({group: count}, flag)} for 1869–2025."""
    totals = read_totals()
    ages = read_age_table()
    shares, flags = {}, {}
    for y, g in ages.items():
        t = sum(g.values())
        shares[y] = {k: v / t for k, v in g.items()}
        flags[y] = ACTUAL
    # 1945–1946: add the Germans (missing from the age table) with 1937 shares.
    for y in (1945, 1946):
        germans = totals[y] - sum(ages[y].values())
        assert germans > 1e6, (y, germans)
        g = {k: ages[y][k] + germans * shares[1937][k] for k in GROUPS}
        shares[y] = {k: v / totals[y] for k, v in g.items()}
        flags[y] = AGE_ESTIMATED
    anchors = {}
    with ANCHORS.open() as f:
        for row in csv.DictReader(f):
            anchors[int(row["year"])] = {k: float(row[k]) for k in GROUPS}
    known = {**anchors, **shares}

    def interp(y):
        lo = max(k for k in known if k < y)
        hi = min(k for k in known if k > y)
        f = (y - lo) / (hi - lo)
        s = {k: known[lo][k] + (known[hi][k] - known[lo][k]) * f for k in GROUPS}
        z = sum(s.values())
        return {k: v / z for k, v in s.items()}

    out = {}
    for y in range(FIRST_YEAR, LAST_HIST + 1):
        if y in shares:
            s, flag = shares[y], flags[y]
        else:
            s, flag = interp(y), AGE_ESTIMATED
        out[y] = ({k: totals[y] * s[k] for k in GROUPS}, flag)
    return out


def read_projection(path):
    rows = list(load_workbook(path, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True))
    header = rows[2]
    out = {}
    for col, year in enumerate(header):
        year = int(str(year).rstrip("*")) if year is not None and str(year).rstrip("*").isdigit() else None
        if year is None:
            continue
        sums = dict.fromkeys(GROUPS, 0)
        total = None
        for r in rows[3:]:
            if r[0] is None:
                continue
            if str(r[0]).startswith("Celkem"):
                total = r[col]
            else:
                sums[group_of_label(r[0])] += r[col]
        assert abs(sum(sums.values()) - total) <= 2, (path.name, year)
        out[year] = sums
    return out


def outline():
    gj = json.loads(OUTLINE_SRC.read_text())
    poly = unary_union([shape(f["geometry"]) for f in gj["features"]])
    if poly.geom_type == "MultiPolygon":
        poly = max(poly.geoms, key=lambda p: p.area)
    poly = Polygon(poly.exterior)
    to3035 = Transformer.from_crs("EPSG:4326", "EPSG:3035", always_xy=True).transform
    return transform(to3035, poly).simplify(500)


def hex_order(poly, n_max):
    c = poly.centroid
    norm = math.sqrt(poly.area)  # normalised area = 1 = one hex
    p = transform(lambda x, y: ((x - c.x) / norm, (y - c.y) / norm), poly)
    R = math.sqrt(2 / (3 * math.sqrt(3)))  # circumradius of a unit-area hex
    reach = math.sqrt(n_max) * max(abs(v) for v in p.bounds) * 1.15
    span = int(reach / (R * 1.5)) + 2
    far = reach * 4
    cands = []
    for r in range(-span, span + 1):
        for q in range(-span - abs(r), span + abs(r) + 1):
            x, y = R * math.sqrt(3) * (q + r / 2), R * 1.5 * r
            d = math.hypot(x, y)
            if d > reach:
                continue
            if d == 0:
                cands.append((0.0, 0.0, q, r))
                continue
            hit = LineString([(0, 0), (x / d * far, y / d * far)]).intersection(p.exterior)
            pts = [hit] if hit.geom_type == "Point" else list(getattr(hit, "geoms", []))
            rmax = max(math.hypot(pt.x, pt.y) for pt in pts)
            cands.append((d / rmax, math.atan2(y, x), q, r))
    cands.sort()
    return cands, p, R


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-hex", type=int, default=10_000, help="people per hex")
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    hist = read_history()
    proj = {k: read_projection(v) for k, v in PROJ_XLSX.items()}

    rows = []
    for y in range(FIRST_YEAR, LAST_HIST + 1):
        rows.append(("historie", y, *hist[y]))
    for variant, data in proj.items():
        for y in range(LAST_HIST + 1, LAST_YEAR + 1):
            rows.append((variant, y, data[y], PROJECTION))

    csv_path = ROOT / "data" / "population_age_cz.csv"
    with csv_path.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["series", "year", "reference_date", "total", *GROUPS, "age_estimated"])
        for series, y, g, flag in rows:
            ref = "1869-12-31" if y == 1869 else f"{y}-07-01" if series == "historie" else f"{y}-01-01"
            w.writerow([series, y, ref, round(sum(g.values())), *(round(g[k]) for k in GROUPS),
                        int(flag == AGE_ESTIMATED)])

    # Main animated series: history + medium variant.
    main_series = [(y, g) for s, y, g, _ in rows if s in ("historie", "stredni")]
    flags = [f for s, _, _, f in rows if s in ("historie", "stredni")]
    years = [y for y, _ in main_series]
    totals = [sum(g.values()) for _, g in main_series]
    n_max_all = max(sum(g.values()) for _, _, g, _ in rows) / args.per_hex

    cands, p, R = hex_order(outline(), int(n_max_all * 1.05) + 10)
    n_keep = int(n_max_all * 1.05) + 10
    cands = cands[:n_keep]
    rng = np.random.default_rng(args.seed)
    u = rng.random(len(cands))

    peak_i = int(np.argmax(totals))
    data = {
        "meta": {
            "per_hex": args.per_hex,
            "hex_radius": R,
            "first_projection_year": LAST_HIST + 1,
            "peak_year": years[peak_i],
            "peak_total": round(totals[peak_i]),
            "sources": [
                "ČSÚ, Demografická příručka 2025, tab. 1.4, 1.5a, 1.7, 1.10, 1.12, 1869–2025",
                "ČSÚ, Projekce obyvatelstva ČR 2023–2100, střední varianta (stav k 1. 1.), 2026–2100",
            ],
        },
        "years": years,
        "flags": flags,
        "series": {k: [round(g[k]) for _, g in main_series] for k in GROUPS},
        "variants": {
            v: {k: [round(proj[v][y][k]) for y in range(LAST_HIST + 1, LAST_YEAR + 1)] for k in GROUPS}
            for v in ("nizka", "vysoka")
        },
        # q, r axial hex coordinates in nested order, and a fixed random rank.
        "hexes": [[q, r, round(float(uu), 5)] for (_, _, q, r), uu in zip(cands, u)],
        "outline": [[round(x, 4), round(y, 4)] for x, y in p.exterior.coords],
    }
    out = ROOT / "renderer" / "data.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{csv_path.relative_to(ROOT)}: {len(rows)} rows")
    print(f"{out.relative_to(ROOT)}: {len(years)} years, {len(cands)} hexes, "
          f"peak {years[peak_i]} = {totals[peak_i]:,.0f}")
    for y in (1869, 1910, 1918, 1930, 1940, 1945, 1946, 1947, 1950, 1990, 2025, 2026, 2050, 2100):
        i = years.index(y)
        t = totals[i]
        print(y, f"{t:,.0f}", " ".join(f"{k}={data['series'][k][i] / t:.1%}" for k in GROUPS))


if __name__ == "__main__":
    main()
