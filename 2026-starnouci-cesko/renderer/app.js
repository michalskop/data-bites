// Population-scaled hex map of Czechia, 1869–2100.
// URL parameters: ?t=<year> renders a still (fractional years allowed);
// ?w=&h= canvas size in px (layout is designed for 1080 × 1080 and scales);
// ?ui=1 shows a slider and play button. render_video.py calls window.renderAt(t).
"use strict";

const P = new URLSearchParams(location.search);
const W = +(P.get("w") || 1080), H = +(P.get("h") || 1080);
const S = Math.min(W, H) / 1080; // layout scale

// Themes. "midnight" and "newsprint" use the DataTimes palette
// (impact-materials/projects/datatimes/DESIGN.md); the age colours were checked
// with the dataviz palette validator (CVD ΔE ≥ 15 for every pair).
// "original" mimics the reference video. Pick with ?theme=.
const THEMES = {
  midnight: {
    bg: "#272a59", text: "#ffffff", muted: "#a6b0d4", soft: "#d2d8e9", faint: "#383d82", axis: "#5e66d5",
    a0_19: "#ffcf02", a20_59: "#1a9fbd", a60p: "#ff1a4a",
    hexStroke: "#272a59", edge: "#e9ecf4", peak: "#7889be", proj: "#a9b5f0", total: "#a6b0d4", divider: "#bcc4df",
  },
  newsprint: {
    bg: "#f8f6f0", text: "#101432", muted: "#4c4f8e", soft: "#2f325c", faint: "#e8e3d2", axis: "#bcbcb0",
    a0_19: "#f76800", a20_59: "#1a9fbd", a60p: "#a81134",
    hexStroke: "#f8f6f0", edge: "#101432", peak: "#8f9dc9", proj: "#6267a3", total: "#7889be", divider: "#6267a3",
  },
  // Same as newsprint, but 60+ in Royal Blue instead of deep crimson (no "warning" connotation).
  newsprint_blue: {
    bg: "#f8f6f0", text: "#101432", muted: "#4c4f8e", soft: "#2f325c", faint: "#e8e3d2", axis: "#bcbcb0",
    a0_19: "#f76800", a20_59: "#1a9fbd", a60p: "#4a51ab",
    hexStroke: "#f8f6f0", edge: "#101432", peak: "#8f9dc9", proj: "#6267a3", total: "#7889be", divider: "#6267a3",
  },
  original: {
    bg: "#15233a", text: "#f2f5fa", muted: "#93a0b8", soft: "#c9d0dc", faint: "#3a4a66", axis: "#5a6a88",
    a0_19: "#f2c14e", a20_59: "#2ec4b0", a60p: "#6f7787",
    hexStroke: "#14213a", edge: "#c7d0e3", peak: "#51617f", proj: "#c4b5fd", total: "#7d8aa3", divider: "#a9b4c8",
  },
};
const C = THEMES[new URLSearchParams(location.search).get("theme")] || THEMES.newsprint;
document.documentElement.style.background = C.bg;
document.body.style.background = C.bg;
const GROUPS = [
  { key: "a60p", label: "60+" },
  { key: "a20_59", label: "20–59" },
  { key: "a0_19", label: "0–19" },
];
const FONT = "Plex, 'IBM Plex Sans', sans-serif";
const SLAB = "Slab, 'Roboto Slab', Georgia, serif"; // DataTimes signature

const canvas = document.getElementById("c");
const dpr = +(P.get("dpr") || 1);
canvas.width = W * dpr; canvas.height = H * dpr;
canvas.style.width = W + "px"; canvas.style.height = H + "px";
const ctx = canvas.getContext("2d");

let D, hexes, keyIndex, uOrder, years, totals, px, mapCx, mapCy, HR;

const fmtNum = (v, d) => v.toFixed(d).replace(".", ",");
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RGB = Object.fromEntries(GROUPS.map((g) => [g.key, hexRGB(C[g.key])]));
// Transitions happen in a narrow window around .5, so a held frame is clean.
const snap = (f) => { const x = Math.max(0, Math.min(1, (f - 0.4) / 0.2)); return x * x * (3 - 2 * x); };
const mix = (a, b, f) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(",")})`;

function series(key, t) {
  // Linear interpolation of an annual series at fractional year t.
  const i = Math.max(0, Math.min(years.length - 2, Math.floor(t - years[0])));
  const f = Math.max(0, Math.min(1, t - years[i]));
  const s = key === "total" ? totals : D.series[key];
  return s[i] + (s[i + 1] - s[i]) * f;
}

async function init() {
  D = await (await fetch("data.json")).json();
  years = D.years;
  totals = years.map((_, i) => GROUPS.reduce((a, g) => a + D.series[g.key][i], 0));
  const R = D.meta.hex_radius;
  hexes = D.hexes.map(([q, r, u], i) => ({
    q, r, u, i,
    x: R * Math.sqrt(3) * (q + r / 2),
    y: -R * 1.5 * r, // projected y points north; canvas y points down
  }));
  keyIndex = new Map(hexes.map((h) => [h.q + "," + h.r, h.i]));
  uOrder = hexes.slice().sort((a, b) => a.u - b.u).map((h) => h.i);

  // Fixed hex size: the largest map of the animated series must fit the map box.
  const nMax = Math.max(...totals) / D.meta.per_hex;
  const xs = D.outline.map((p) => p[0]), ys = D.outline.map((p) => p[1]);
  const sMax = Math.sqrt(nMax);
  const wUnits = (Math.max(...xs) - Math.min(...xs)) * sMax + 2 * R;
  const hUnits = (Math.max(...ys) - Math.min(...ys)) * sMax + 2 * R;
  const box = { w: 980 * S, h: 520 * S };
  px = Math.min(box.w / wUnits, box.h / hUnits);
  HR = R * px;
  // Put the centre of the largest map's bounding box at the box centre.
  const cxU = (Math.max(...xs) + Math.min(...xs)) / 2 * sMax;
  const cyU = -(Math.max(...ys) + Math.min(...ys)) / 2 * sMax;
  mapCx = W / 2 - cxU * px;
  mapCy = 582 * S - cyU * px;

  await document.fonts.load(`700 20px ${FONT}`);
  await document.fonts.load(`400 20px ${FONT}`);
  await document.fonts.load(`600 20px ${FONT}`);
  await document.fonts.load(`400 20px ${SLAB}`);
  await document.fonts.ready;
}

function hexPath(cx, cy, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 180 * (60 * k - 30); // pointy-top
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

// Corner k of a pointy-top hex sits at canvas angle 60k − 30 (y down), so edge k
// (corners k → k+1) faces canvas angle 60k. Axial offsets of those neighbours,
// given x = √3·R·(q + r/2) and canvas y = −1.5·R·r:
const EDGE_NB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

function outlinePath(n) {
  // Boundary of the first n hexes: edges whose neighbour is not in the set.
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h = hexes[i];
    const cx = mapCx + h.x * px, cy = mapCy + h.y * px;
    for (let k = 0; k < 6; k++) {
      const [dq, dr] = EDGE_NB[k];
      const j = keyIndex.get((h.q + dq) + "," + (h.r + dr));
      if (j !== undefined && j < n) continue;
      const a0 = Math.PI / 180 * (60 * k - 30), a1 = a0 + Math.PI / 3;
      ctx.moveTo(cx + HR * Math.cos(a0), cy + HR * Math.sin(a0));
      ctx.lineTo(cx + HR * Math.cos(a1), cy + HR * Math.sin(a1));
    }
  }
}

function drawMap(t) {
  const N = series("total", t) / D.meta.per_hex;
  const nFull = Math.floor(N), frac = N - nFull;
  const nVis = Math.min(hexes.length, nFull + (frac > 0 ? 1 : 0));

  // Peak outline (only once the population has fallen below its peak).
  const peakYear = D.meta.peak_year;
  if (t > peakYear) {
    const nPeak = Math.round(D.meta.peak_total / D.meta.per_hex);
    ctx.save();
    outlinePath(nPeak);
    ctx.strokeStyle = C.peak; ctx.lineWidth = 1.6 * S; ctx.lineCap = "round";
    ctx.globalAlpha = Math.min(1, (t - peakYear) / 3);
    ctx.stroke();
    ctx.restore();
  }

  // Colour assignment: rank visible hexes by their fixed random value u;
  // the lowest ranks are 60+, the highest 0–19, the rest 20–59. Counts are
  // share × N rounded; a hex whose count is passing the .5 mark changes colour
  // by growing the new colour from its centre (never an RGB mix, which turned
  // orange + teal into a muddy gold that stayed on screen during holds).
  const c60 = series("a60p", t) / D.meta.per_hex;
  const c019 = series("a0_19", t) / D.meta.per_hex;
  const g60 = snap(c60 - Math.floor(c60)), g019 = snap(c019 - Math.floor(c019));
  const over = new Array(nVis), grow = new Array(nVis);
  let rank = 0;
  const vis = [];
  for (const i of uOrder) if (i < nVis) vis.push(i);
  for (const i of vis) {
    const top = vis.length - 1 - rank;
    let col = C.a20_59, g = 1;
    if (rank < Math.floor(c60)) col = C.a60p;
    else if (rank === Math.floor(c60)) { col = C.a60p; g = g60; }
    else if (top < Math.floor(c019)) col = C.a0_19;
    else if (top === Math.floor(c019)) { col = C.a0_19; g = g019; }
    over[i] = col; grow[i] = g;
    rank++;
  }

  ctx.lineWidth = Math.max(0.6, 0.9 * S);
  ctx.strokeStyle = C.hexStroke;
  const gN = snap(frac); // the hex being added or removed at the edge
  for (let i = 0; i < nVis; i++) {
    const h = hexes[i];
    const cx = mapCx + h.x * px, cy = mapCy + h.y * px;
    const k = i === nFull ? gN : 1;
    if (k <= 0) continue;
    ctx.globalAlpha = k;
    const r = HR * (0.35 + 0.65 * k);
    if (grow[i] < 1) {
      hexPath(cx, cy, r); ctx.fillStyle = C.a20_59; ctx.fill(); ctx.stroke();
      if (grow[i] > 0) { hexPath(cx, cy, r * Math.sqrt(grow[i])); ctx.fillStyle = over[i]; ctx.fill(); }
    } else {
      hexPath(cx, cy, r); ctx.fillStyle = over[i]; ctx.fill(); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const nEdge = nFull + (gN >= 0.5 ? 1 : 0);

  // Light edge around the current shape.
  outlinePath(nEdge);
  ctx.strokeStyle = C.edge; ctx.lineWidth = 1.4 * S; ctx.lineCap = "round";
  ctx.globalAlpha = 0.75;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function text(str, x, y, size, weight, color, align = "left", family = FONT) {
  ctx.font = `${weight} ${size * S}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x * S, y * S);
}

const Y0 = () => years[0], Y1 = () => years[years.length - 1];
const flagAt = (t) => D.flags[Math.max(0, Math.min(years.length - 1, Math.floor(t + 1e-6) - years[0]))];

// Layout grid of the 1080 frame: 12 columns between 56 and 1024, 24 px
// gutters. The header has two blocks: the year and totals on columns 1–5, and
// the isotype on columns 6–12. The isotype's top lines up with the top of the
// year digits (cap height) and its last baseline with the data-label baseline.
const GRID = { left: 56, right: 1024, gutter: 24 };
GRID.col = (GRID.right - GRID.left - 11 * GRID.gutter) / 12;
const colX = (i) => GRID.left + i * (GRID.col + GRID.gutter);
const HEAD = { yearBase: 236, totalBase: 274, labelBase: 302, blockTop: 176 };
const TITLE = "Stárnoucí Česko – málo dětí, hodně seniorů";

function drawHeader(t) {
  const year = Math.min(Y1(), Math.floor(t + 1e-6));
  const total = series("total", t);
  const flag = flagAt(t);
  const sigLeft = drawSignature(46);
  // Title: as large as fits beside the signature (max 46 px).
  let size = 46;
  ctx.font = `700 ${size * S}px ${FONT}`;
  while (size > 30 && ctx.measureText(TITLE).width > sigLeft - GRID.left * S - GRID.gutter * S) {
    size -= 1; ctx.font = `700 ${size * S}px ${FONT}`;
  }
  text(TITLE, GRID.left, 92, size, 700, C.text);
  text(`Mapa Česka podle počtu obyvatel · 1 šestiúhelník = ${fmtNum(D.meta.per_hex / 1000, 0)} tis. obyvatel`,
       GRID.left + 2, 128, 20, 400, C.muted);
  text(String(year), GRID.left - 2, HEAD.yearBase, 86, 700, C.text);
  text(`${fmtNum(total / 1e6, 2)} mil. obyvatel`, GRID.left + 2, HEAD.totalBase, 25, 600, C.text);
  const label = flag === 2 ? "Projekce ČSÚ 2023, střední varianta"
    : flag === 1 ? "Data ČSÚ, věkové složení odhadem" : "Data ČSÚ";
  text(label, GRID.left + 2, HEAD.labelBase, 17, 600, flag === 2 ? C.proj : C.muted);

  if (LEGEND === "dependency") drawDependency(t); else drawIsotype(t, total);
}

// DataTimes.cz signature (ChartSignature in mahdalova-skop, inline layout):
// the three-arc mark and "DataTimes.cz" in Roboto Slab, text ≈ 0.52 × mark
// size, top right, the mark's top aligned with the top of the title's letters.
// Returns the left edge (px) so the title can keep clear of it.
function drawSignature(titleSize) {
  const D0 = 38 * S, fs = 0.52 * 38;
  ctx.font = `700 ${titleSize * S}px ${FONT}`;
  const capTop = 92 * S - ctx.measureText("ÁČ").actualBoundingBoxAscent;
  ctx.font = `400 ${fs * S}px ${SLAB}`;
  const tw = ctx.measureText("DataTimes.cz").width;
  const right = GRID.right * S, gap = 7 * S;
  const x0 = right - tw - gap - D0, y0 = capTop;
  // Mark: viewBox 112..388 (276 units), arcs r = 100 around (250, 250).
  const u = D0 / 276;
  ctx.save();
  ctx.translate(x0 + 138 * u, y0 + 138 * u);
  ctx.rotate(-Math.PI / 6);
  ctx.lineWidth = 76 * u; ctx.lineCap = "round";
  const arc = (colour, a0, a1) => {
    ctx.beginPath(); ctx.arc(0, 0, 100 * u, a0 * Math.PI / 180, a1 * Math.PI / 180, true);
    ctx.strokeStyle = colour; ctx.stroke();
  };
  arc("#ffdc33", 90, 30);
  arc("#f76800", 30, -90);
  arc("#de1743", -90, -270);
  arc("#ffdc33", 90, 60); // the yellow end overlaps the crimson one, as in the SVG
  ctx.restore();
  ctx.font = `400 ${fs * S}px ${SLAB}`;
  ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("DataTimes.cz", x0 + D0 + gap, y0 + D0 / 2 + 1 * S);
  ctx.textBaseline = "alphabetic";
  return x0;
}

// Isotype legend (after Otto Neurath): one row per age group, one figure per
// ISO_UNIT people, the last figure cut to the remaining fraction.
const ISO_UNIT = 200_000;
// Columns 6–12: label | figure field (room for 32 figures) | values, right-aligned.
const ISO = { x: 0, icons: 0, pitch: 10.5, k: 1.15, head: 188, rows: [230, 266, 302] };

function personPath(x, y, s) {
  // A small standing figure, 7 × 19 units, top-left corner at (x, y).
  const u = (v) => v * s;
  ctx.beginPath();
  ctx.arc(x + u(3.5), y + u(2.4), u(2.4), 0, 2 * Math.PI);
  ctx.moveTo(x + u(1.2), y + u(5.6));
  ctx.lineTo(x + u(5.8), y + u(5.6));
  ctx.quadraticCurveTo(x + u(7), y + u(5.6), x + u(7), y + u(6.8));
  ctx.lineTo(x + u(7), y + u(12.4));
  ctx.lineTo(x + u(5.9), y + u(12.4));
  ctx.lineTo(x + u(5.9), y + u(19));
  ctx.lineTo(x + u(3.9), y + u(19));
  ctx.lineTo(x + u(3.9), y + u(13.2));
  ctx.lineTo(x + u(3.1), y + u(13.2));
  ctx.lineTo(x + u(3.1), y + u(19));
  ctx.lineTo(x + u(1.1), y + u(19));
  ctx.lineTo(x + u(1.1), y + u(12.4));
  ctx.lineTo(x, y + u(12.4));
  ctx.lineTo(x, y + u(6.8));
  ctx.quadraticCurveTo(x, y + u(5.6), x + u(1.2), y + u(5.6));
  ctx.closePath();
}

function drawIsotype(t, total) {
  ISO.x = colX(5); ISO.icons = ISO.x + 66;
  text("Věkové skupiny", ISO.x, ISO.head, 17, 600, C.muted);
  ctx.font = `600 ${17 * S}px ${FONT}`;
  const kx = ISO.x + ctx.measureText("Věkové skupiny").width / S + 16;
  ctx.fillStyle = C.muted;
  personPath(kx * S, (ISO.head - 15) * S, 0.8 * S);
  ctx.fill();
  text(`= ${fmtNum(ISO_UNIT / 1000, 0)} tis. obyvatel`, kx + 10, ISO.head, 15, 400, C.muted);

  const h = 19 * ISO.k;
  GROUPS.forEach((g, k) => {
    const base = ISO.rows[k];
    const yTop = base - h;                        // figures stand on the baseline
    text(g.label, ISO.x, base, 17, 600, C.text);
    const v = series(g.key, t);
    const n = v / ISO_UNIT;
    const full = Math.floor(n), frac = n - full;
    ctx.fillStyle = C[g.key];
    for (let i = 0; i < Math.ceil(n); i++) {
      const x = (ISO.icons + i * ISO.pitch) * S;
      if (i === full) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 1, yTop * S - 1, 7 * ISO.k * S * frac + 1, (h + 2) * S);
        ctx.clip();
      }
      personPath(x, yTop * S, ISO.k * S);
      ctx.fill();
      if (i === full) ctx.restore();
    }
    const mil = `${fmtNum(v / 1e6, 1)} mil.`;
    text(mil, GRID.right, base, 15, 400, C.muted, "right");
    ctx.font = `400 ${15 * S}px ${FONT}`;
    const mw = ctx.measureText(mil).width / S;
    text(`${fmtNum(100 * v / total, 1)} %`, GRID.right - mw - 8, base, 16, 700, C.text, "right");
  });
}

// Dependency isotype: per 10 people aged 20–59 (always 10 figures), how many
// are 0–19 and 60+. One figure = one person; figures are cut and split so the
// row length is exact (a figure straddling the two groups is two-coloured).
const LEGEND = new URLSearchParams(location.search).get("legend") || "age";
const DEP = { x: 0, icons: 0, pitch: 13, k: 1.3, head: 188, rows: [230, 266], breakdown: 302 };

function drawFigureSpan(slot, rowTop, from, to, colour) {
  // Fill the part of figure `slot` covering units [from, to] (units = figures).
  const a = Math.max(from, slot), b = Math.min(to, slot + 1);
  if (b <= a) return;
  const x = (DEP.icons + slot * DEP.pitch) * S, w = 7 * DEP.k * S;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + (a - slot) * w - (a === slot ? 1 : 0), rowTop * S - 1, (b - a) * w + (a === slot ? 1 : 0) + (b === slot + 1 ? 1 : 0), (19 * DEP.k + 2) * S);
  ctx.clip();
  personPath(x, rowTop * S, DEP.k * S);
  ctx.fillStyle = colour; ctx.fill();
  ctx.restore();
}

function drawDependency(t) {
  // Centre the block (as wide as its heading) within columns 6–12.
  ctx.font = `600 ${17 * S}px ${FONT}`;
  const blockW = ctx.measureText("Kolik dětí a seniorů připadá na 10 lidí ve věku 20–59").width / S;
  DEP.x = colX(5) + (GRID.right - colX(5) - blockW) / 2; DEP.icons = DEP.x + 110;
  const adults = series("a20_59", t);
  const kids = 10 * series("a0_19", t) / adults, old = 10 * series("a60p", t) / adults;
  const dep = kids + old;
  const h = 19 * DEP.k;
  text("Kolik dětí a seniorů připadá na 10 lidí ve věku 20–59", DEP.x, DEP.head, 17, 600, C.muted);

  // Row 1: ten adults, constant.
  let base = DEP.rows[0];
  text("20–59", DEP.x, base, 17, 600, C.text);
  for (let i = 0; i < 10; i++) drawFigureSpan(i, base - h, 0, 10, C.a20_59);
  text("10", DEP.icons + 10 * DEP.pitch + 6, base, 18, 700, C.text);

  // Row 2: dependants, children first, then seniors.
  base = DEP.rows[1];
  text("0–19 a 60+", DEP.x, base, 17, 600, C.text);
  for (let i = 0; i < Math.ceil(dep); i++) {
    drawFigureSpan(i, base - h, 0, kids, C.a0_19);
    drawFigureSpan(i, base - h, kids, dep, C.a60p);
  }
  text(fmtNum(dep, 1), DEP.icons + dep * DEP.pitch + 6, base, 18, 700, C.text);

  // Breakdown line with small figures as the key.
  const yb = DEP.breakdown;
  let x = DEP.icons;
  for (const [colour, v, label] of [[C.a0_19, kids, "dětí (0–19)"], [C.a60p, old, "seniorů (60+)"]]) {
    ctx.fillStyle = colour;
    personPath(x * S, (yb - 15) * S, 0.8 * S);
    ctx.fill();
    const str = `${fmtNum(v, 1)} ${label}`;
    text(str, x + 10, yb, 15, 400, C.muted);
    ctx.font = `400 ${15 * S}px ${FONT}`;
    x += 10 + ctx.measureText(str).width / S + 18;
  }
}

// Chart annotations: [year the label appears, x position (year), text].
const NOTES = [
  [1915, 1916.5, "1. světová válka"],
  [1945, 1946, "vysídlení Němců"],
];

function drawChart(t) {
  // Full-width inset: 1869–2100 across the frame.
  const x0 = 60 * S, y0 = 988 * S, w = 964 * S, h = 96 * S;
  const yMax = 12e6;
  const X = (yr) => x0 + (yr - Y0()) / (Y1() - Y0()) * w;
  const Y = (v) => y0 - v / yMax * h;

  text("Počet obyvatel (mil.)", 60, 866, 15, 600, C.muted);
  ctx.lineWidth = 1 * S;
  for (const v of [0, 5e6, 10e6]) {
    ctx.strokeStyle = v ? C.faint : C.axis;
    ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x0 + w, Y(v)); ctx.stroke();
    text(String(v / 1e6), 52, Y(v) / S + 5, 13, 400, C.muted, "right");
  }
  for (const yr of [Y0(), 1900, 1950, 2000, 2025, 2050, Y1()]) {
    text(String(yr), X(yr) / S, 1008, 13, 400, C.muted, yr === Y0() ? "left" : yr === Y1() ? "right" : "center");
  }

  // Faint full-range total for orientation.
  ctx.beginPath();
  years.forEach((yr, i) => (i ? ctx.lineTo(X(yr), Y(totals[i])) : ctx.moveTo(X(yr), Y(totals[i]))));
  ctx.strokeStyle = C.total; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.2 * S; ctx.stroke(); ctx.globalAlpha = 1;

  // Stacked areas up to t: 0–19 at the bottom, then 20–59, then 60+.
  const pts = years.filter((yr) => yr < t).concat([t]);
  const stack = ["a0_19", "a20_59", "a60p"];
  let lower = pts.map(() => 0);
  for (const key of stack) {
    const upper = pts.map((yr, i) => lower[i] + series(key, yr));
    ctx.beginPath();
    pts.forEach((yr, i) => (i ? ctx.lineTo(X(yr), Y(upper[i])) : ctx.moveTo(X(yr), Y(upper[i]))));
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(X(pts[i]), Y(lower[i]));
    ctx.closePath();
    ctx.fillStyle = C[key]; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
    lower = upper;
  }
  // Dim the years whose age split is estimated (totals are still ČSÚ data):
  // one band per run of consecutive estimated years.
  ctx.fillStyle = C.bg; ctx.globalAlpha = 0.45;
  for (let i = 0; i < years.length; i++) {
    if (D.flags[i] !== 1 || (i > 0 && D.flags[i - 1] === 1)) continue;
    let j = i;
    while (j + 1 < years.length && D.flags[j + 1] === 1) j++;
    const xa = X(Math.max(Y0(), years[i] - 0.5)), xb = X(Math.min(t, years[j] + 0.5));
    if (xb > xa) ctx.fillRect(xa, y0 - h - 2 * S, xb - xa, h + 2 * S);
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  pts.forEach((yr, i) => (i ? ctx.lineTo(X(yr), Y(lower[i])) : ctx.moveTo(X(yr), Y(lower[i]))));
  ctx.strokeStyle = C.text; ctx.lineWidth = 2 * S; ctx.lineJoin = "round"; ctx.stroke();
  ctx.beginPath(); ctx.arc(X(t), Y(lower[lower.length - 1]), 4 * S, 0, 2 * Math.PI);
  ctx.fillStyle = C.text; ctx.fill();

  // Boundary between data and projection.
  const xb = X(D.meta.first_projection_year - 0.5);
  ctx.setLineDash([4 * S, 4 * S]);
  ctx.strokeStyle = C.divider; ctx.lineWidth = 1 * S;
  ctx.beginPath(); ctx.moveTo(xb, y0); ctx.lineTo(xb, y0 - h - 6 * S); ctx.stroke();
  ctx.setLineDash([]);
  text("projekce →", xb / S + 6, (y0 - h) / S - 2, 12, 400, C.proj);

  // Event notes, faded in once the animation reaches them.
  for (const [from, at, label] of NOTES) {
    if (t < from) continue;
    ctx.globalAlpha = Math.min(1, (t - from) / 2);
    const i = years.indexOf(Math.round(at));
    const yTop = Y(totals[Math.max(0, i - 1)]) / S;
    text(label, X(at) / S, yTop - 10, 12, 400, C.soft, "center");
    ctx.globalAlpha = 1;
  }

  if (t > D.meta.peak_year) {
    ctx.globalAlpha = Math.min(1, (t - D.meta.peak_year) / 3);
    ctx.strokeStyle = C.peak; ctx.lineWidth = 1.6 * S;
    const label = `vrchol ${D.meta.peak_year} (${fmtNum(D.meta.peak_total / 1e6, 2)} mil.)`;
    text(label, 1024, 866, 14, 400, C.muted, "right");
    const xl = 1024 * S - ctx.measureText(label).width - 10 * S;
    ctx.beginPath(); ctx.moveTo(xl - 28 * S, 861 * S); ctx.lineTo(xl, 861 * S); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawFooter() {
  text("• autoři: Kateřina Mahdalová & Michal Škop", GRID.left, 1040, 15, 400, C.muted);
  text("• data: ČSÚ – sčítání lidu, Demografická příručka 2025, Projekce obyvatelstva ČR 2023–2100", GRID.left, 1062, 15, 400, C.muted);
}

function render(t) {
  t = Math.max(Y0(), Math.min(Y1(), t));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  drawMap(t);
  drawHeader(t);
  drawChart(t);
  drawFooter();
}

window.renderAt = (t) => { render(t); return true; };

init().then(() => {
  const t0 = P.has("t") ? +P.get("t") : Y0();
  render(t0);
  if (P.get("ui")) {
    document.body.classList.add("ui");
    const slider = document.getElementById("slider"), ylab = document.getElementById("ylab");
    const btn = document.getElementById("play");
    slider.min = Y0(); slider.max = Y1(); slider.value = t0;
    document.getElementById("ylab").textContent = Math.floor(t0);
    const set = (t) => { slider.value = t; ylab.textContent = Math.floor(t); render(t); };
    slider.addEventListener("input", () => set(+slider.value));
    let raf = null;
    btn.addEventListener("click", () => {
      if (raf) { cancelAnimationFrame(raf); raf = null; btn.textContent = "▶︎"; return; }
      btn.textContent = "❚❚";
      let last = performance.now(), t = +slider.value >= Y1() ? Y0() : +slider.value;
      const step = (now) => {
        t += (now - last) / 1000 * 7.5; last = now;
        if (t >= Y1()) { set(Y1()); raf = null; btn.textContent = "▶︎"; return; }
        set(t); raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
  }
  window.READY = true;
});
