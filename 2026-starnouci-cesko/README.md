# Stárnoucí Česko – population-scaled hex map of Czechia, 1869–2100

A Czech take on Łukasz Kozłowski's (@LKKozlowski) *Mapa Polski skalowana liczbą ludności*,
(the reference video is not part of this repository). One hex stands for
10,000 people. The outline of Czechia grows and shrinks with the population, and
hex colours show the age structure (0–19, 20–59, 60+). Once the population falls
below its peak (1940, 11.16 M), the peak outline stays in the background. A
full-width stacked-area chart tracks the totals, notes the First World War and
the expulsion of Germans, and dims the years whose age split is estimated.

The age legend is an isotype after Otto Neurath. Each age group gets a row of
figures, one figure per 200,000 people, and the last figure is cut to the
remaining fraction. A person figure is used rather than a hex so it isn't
mistaken for the map's hexes (10,000 each).

Alternative legend (`?legend=dependency`, `--legend dependency`): another
isotype, showing how many children (0–19) and seniors (60+) there are per 10
people aged 20–59. The 10 adults are always 10 figures. The dependents form
one row: children first, then seniors. Figures are cut to fractions, and the
figure where the two groups meet is split in two colours, so the row length is
exact. The ratio is 9.5 in 1869 (8.2 children), 7.0 at the 2003 low and 12.7 in
2100 (9.1 seniors).

Layout: the title is "Stárnoucí Česko – málo dětí, hodně seniorů", with the
DataTimes.cz signature top right. That is a canvas port of `ChartSignature`
from mahdalova-skop: the three-arc mark and Roboto Slab text, with the mark's
top aligned to the top of the title's letters; the title shrinks to fit beside
it. The header sits on a 12-column grid (56–1024 px, 24 px gutters): the year
and totals on columns 1–5, the isotype on 6–12. The isotype's top lines up
with the top of the year digits and its last line with the data-label baseline.
The age variant uses the full width, with values right-aligned to the margin;
the narrower dependency block is centred. The footer has two lines (authors,
data), as the DataTimes chart standard requires.

On the map, a hex whose colour count passes the .5 mark changes colour by
growing the new colour from its centre. Mixing two colours (the earlier
approach) left a muddy gold hex on screen during holds.

Colours (`?theme=` in the renderer, `--theme` in `render.py`) come from the
DataTimes palette (`~/dev/impact-materials/projects/datatimes/DESIGN.md`). All
pairs passed the dataviz palette checker for colour-blind separation:
- `newsprint` (default): Ink Wash `#f8f6f0` background; orange `#f76800` for
  0–19, teal `#1a9fbd` for 20–59, deep crimson `#a81134` for 60+.
- `newsprint_blue`: the same, with royal blue `#4a51ab` for 60+.
- `midnight`: `#272a59` background; yellow, teal and crimson.
- `original`: the reference video's colours.

Output: `out/cz_pulsing_<theme>_<legend>.mp4`: 1080 × 1080, 30 fps, 36.3 s. It holds on 1869 for
1 s, runs at 8 years/s, slows to 3 years/s for 1936–1950, and holds on 2100 for
3.5 s.

## Data (`data/`)

| Years | Totals | Age split |
| --- | --- | --- |
| 1869 | census 31 Dec 1869, today's territory (DP 1.12) | estimated (see below) |
| 1870–1918 | ČSÚ mid-year estimates (DP 1.4) | estimated |
| 1919 | mid-year (DP 1.5a) | estimated |
| 1920–1937 | mid-year (DP 1.7) | ČSÚ 5-year groups (DP 1.10) |
| 1938–1944 | mid-year incl. Germans (DP 1.7) | interpolated 1937 → 1945 |
| 1945–1946 | mid-year incl. Germans (DP 1.7) | DP 1.10 covers only non-Germans; the Germans (2.81 M and 1.36 M = 1.7 minus 1.10) get the 1937 shares |
| 1947–2025 | mid-year (DP 1.7) | DP 1.10 |
| 2026–2100 | ČSÚ projection 2023, medium variant, 1 January | projection (single years of age) |

DP = ČSÚ, [Demografická příručka 2025](https://csu.gov.cz/produkty/demograficka-prirucka-2025).
The tables used (1.4, 1.5a, 1.7, 1.10, 1.12) are in `data/raw/dp2025/`, taken from the edition's "všechna data" zip. The projection is
[Projekce obyvatelstva ČR 2023–2100](https://csu.gov.cz/produkty/projekce-obyvatelstva-ceske-republiky-2023-2100),
tab. 1/5/9 (medium/low/high), in `raw/csu_projekce2023_t*.xlsx`. The outline is
`raw/ne_10m_cz_kraje.geojson` (Natural Earth 10m, dissolved).

**Age split before 1920 is an estimate.** ČSÚ publishes only totals for
1869–1919, and the census age tables for 1869–1910 (Austrian census volumes;
Srb 2004, *1000 let obyvatelstva českých zemí*; Kárníková 1965) are not online
as data. The shares are interpolated linearly between the 1857 census
(`data/age_anchors.csv`: 0–14 33.3 %, 15–59 60.5 %, 60+ 6.2 %, Srb 2004 as quoted
in *Demografie* 60 (1), 2018) and ČSÚ's 1920 figures. 15–19 is not published
for 1857 and is assumed to be 0.28 × the 0–14 share. To use real census data,
add a row per census year to `data/age_anchors.csv`. Interpolation then runs
between those anchors.

Other notes:
- From 1938 to 1946 the ČSÚ totals include Germans. The drop from 10.69 M (mid-1945)
  to 8.77 M (mid-1947) is the expulsion; the war losses come before it.
- ČSÚ's mid-year total jumps by 229k between 1938 and 1939. That is the published
  figure, left as it is.
- The 2023 projection starts 29k below the 2025 actual (2026: 10.86 M) because it
  expected some Ukrainian refugees to leave.
- `population_age_cz.csv`: `series` (`historie`, `stredni`, `nizka`, `vysoka`), year,
  reference date, total, three age groups and an `age_estimated` flag.

## Method

- **Shape:** the outline is projected to EPSG:3035, centred on its centroid and
  normalised to the area of one hex. Scaled by √N, it holds N hexes. Each hex
  centre of a fixed grid gets the smallest scale at which it falls inside the
  outline: |c| / R(θ), where R(θ) is the farthest boundary crossing on the ray from
  the centroid. Sorting by that value gives a nested order, so the map for N hexes
  is always the first N. The country grows and shrinks at its edges, and the hex
  size stays fixed.
- **Colours:** each hex has a fixed random rank. The lowest-ranked share × N hexes
  are 60+, the highest are 0–19 and the rest are 20–59. Counts are exact, the one
  hex on each boundary cross-fades, and only a few hexes change colour per frame.
- **Between years:** values are interpolated linearly. The hex being added or
  removed fades and scales.

## Running

```bash
python3 pipeline/build_data.py                 # data/population_age_cz.csv + renderer/data.json
python3 pipeline/build_data.py --per-hex 5000  # finer map (about 2,000 hexes)
CHROMIUM=/snap/bin/chromium python3 pipeline/render.py still 1869 1940 1947 2100   # out/still_*.png
CHROMIUM=/snap/bin/chromium python3 pipeline/render.py video                  # out/cz_pulsing_newsprint_age.mp4 (~2.5 min); --legend dependency, --theme midnight etc.
```

Needs Python with openpyxl, numpy, shapely, pyproj and playwright, plus ffmpeg.
`CHROMIUM` can be left out if Playwright's own browser is installed
(`python3 -m playwright install chromium`).

For an interactive preview, serve `renderer/` (for example
`python3 -m http.server -d renderer 8010`) and open
`http://localhost:8010/?ui=1` for a slider and play button. You can also pass
`?t=1946.5` for any moment, or `?w=1920&h=1080` for another canvas size (the
layout is designed for a square).

## Media

Videos, posters, the thumbnail, the OG image and the renderer fonts (IBM Plex
Sans, Roboto Slab) are on the DataTimes CDN under
`https://media.datatimes.org/databites-dtcz/2026-starnouci-cesko/` and
recorded in `media-assets.json`. `renderer/index.html` loads the fonts from
there, so the interactive version (`renderer/?ui=1`, `&legend=dependency`)
works on the site and locally (network needed). Renders go to `out/`, which is
Git-ignored. For a new render, upload it under a new `-vN` key and update the
page.

Possible next steps: real census age data for 1869–1910, a German-speaking
population layer for 1921–1947 (DP 1.16 has nationality by census), low/high
projection variants, regions, a 16:9 layout, English copy.
