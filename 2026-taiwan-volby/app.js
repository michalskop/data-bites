"use strict";
const $ = s => document.querySelector(s);
const get = p => fetch("api/" + p, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(p + " " + r.status); return r.json(); });
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (p, d = 0) => p == null ? "–" : p > 0.995 ? ">99.5%" : p < 0.005 ? "<0.5%" : (100 * p).toFixed(d) + "%";
const f1 = x => x == null ? "–" : x.toFixed(1);
const f3 = x => x == null ? "–" : x.toFixed(3);
const f2 = x => x == null ? "–" : x.toFixed(2);
const sw = party => `<span class="sw" style="background:var(--${party})"></span>`;
const who = x => x ? `${sw(x.party)}${esc(x.name)}` : "–";
const ago = s => s == null ? "none" : s < 90 ? s + " s" : Math.round(s / 60) + " min";
const hhmm = t => new Date(t * 1000).toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" });
const money = v => v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : "$" + Math.round(v / 1e3) + "k";
const pml = (url, text = "Polymarket ↗") => url ? `<a class="pml" href="${esc(url)}" target="_blank" rel="noopener" title="open the market on Polymarket">${text}</a>` : text;
const wpStale = w => w && w.asof && Date.now() / 1000 - w.asof > 480 ? ` <b style="color:var(--brand)">· their data stops at ${clock((w.asof - 1795852800) / 60)} CET</b>` : "";
/* short notes under the Watch Party margin: called race, or data older than 8 minutes */
const wpNote = w => [w.called ? "race called by Watch Party, projection stopped (last projection shown)" : "", w.asof && Date.now() / 1000 - w.asof > 480 ? `<b style="color:var(--brand)">their data stops at ${clock((w.asof - 1795852800) / 60)} CET</b>` : ""].filter(Boolean).join(" · ");
const vk = n => n == null ? "–" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : Math.round(n / 1e3) + "k";
/* final number of valid votes: our estimate (counted / share of the final vote in at this share of stations, from the real 2022 order),
   Watch Party's projection, the 2022-turnout baseline, the official count so far and the EBC tally */
function votesLine(v) {
  if (!v) return "";
  const parts = [];
  if (v.ours) parts.push(`ours ≈ <b>${vk(v.ours.est)}</b> ±${vk(v.ours.sd)}`);
  if (v.wp) parts.push(`Watch Party ${vk(v.wp.mean)} ±${vk(v.wp.sd)}`);
  parts.push(`2022-turnout baseline ${vk(v.baseline)}`);
  if (v.counted != null) parts.push(`official counted ${vk(v.counted)}`);
  if (v.ebc) parts.push(`EBC tally ${vk(v.ebc.votes)}`);
  return `<div class="band votes" title="Final number of valid votes. Ours: official counted votes divided by the share of the final vote that was in at this share of stations in 2022 (real reporting order); the spread is the difference between races. Watch Party is a foreign model.">Final valid votes: ${parts.join(" · ")}</div>`;
}
const wrap = (head, rows) => `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
/* needle: right = KMT (or whoever faces the DPP), left = the other; position = P(win) on a normal-quantile scale
   whose ends are >99%. Black = station model, orange = district model, magenta dot = Polymarket, grey ring = Watch Party. */
const probit = p => { // inverse normal CDF (Acklam), enough for drawing
  const q = Math.min(0.99999, Math.max(0.00001, p)) - 0.5;
  if (Math.abs(q) <= 0.47575) { const r = q * q; return q * (((((-39.69683 * r + 220.9461) * r - 275.9285) * r + 138.3578) * r - 30.66480) * r + 2.506628) / (((((-54.47610 * r + 161.5858) * r - 155.6990) * r + 66.80131) * r - 13.28068) * r + 1); }
  const t = Math.sqrt(-2 * Math.log(0.5 - Math.abs(q)));
  const x = (((((-0.007784894 * t - 0.3223965) * t - 2.400758) * t - 2.549733) * t + 4.374664) * t + 2.938164) / ((((0.007784696 * t + 0.3224671) * t + 2.445134) * t + 3.754409) * t + 1);
  return q < 0 ? x : -x;
};
const pos = p => (Math.max(-1, Math.min(1, probit(p) / 2.326)) + 1) / 2; // 0 = left end, 1 = right end
function gauge(g) {
  const cx = 130, cy = 112, R = 86;
  const pt = (t, r) => [(cx + r * Math.cos(Math.PI * (1 - t))).toFixed(1), (cy - r * Math.sin(Math.PI * (1 - t))).toFixed(1)];
  const arc = (a, b, c, o) => `<path d="M${pt(a, R)} A${R} ${R} 0 0 1 ${pt(b, R)}" stroke="${c}" stroke-opacity="${o}" stroke-width="15" fill="none"/>`;
  const L = `var(--${g.left.party})`, Rc = `var(--${g.right.party})`;
  const z = [0.5, pos(0.75), pos(0.9), 1];
  let s = `<svg class="gauge" viewBox="0 0 260 130">`;
  [0.22, 0.4, 0.65].forEach((o, i) => { s += arc(z[i], z[i + 1], Rc, o) + arc(1 - z[i + 1], 1 - z[i], L, o); });
  [[0.5, "50%"], [pos(0.75), "75"], [pos(0.9), "90"], [1 - pos(0.75), "75"], [1 - pos(0.9), "90"]].forEach(([t, label]) => {
    s += `<line x1="${pt(t, R - 8)[0]}" y1="${pt(t, R - 8)[1]}" x2="${pt(t, R + 8)[0]}" y2="${pt(t, R + 8)[1]}" stroke="var(--surface)" stroke-width="1.5"/><text x="${pt(t, R + 17)[0]}" y="${+pt(t, R + 17)[1] + 3}" font-size="9.5" text-anchor="middle" fill="var(--faint)">${label}</text>`; });
  s += `<text x="${cx - R}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="var(--muted)">&gt;99%</text><text x="${cx + R}" y="${cy + 14}" font-size="10" text-anchor="middle" fill="var(--muted)">&gt;99%</text>`;
  const needle = (p, color, w, len, title) => `<line x1="${cx}" y1="${cy}" x2="${pt(pos(p), len)[0]}" y2="${pt(pos(p), len)[1]}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"><title>${title}</title></line>`;
  if (g.district) s += needle(g.district.p, "var(--fall)", 2.5, R - 4, "district model");
  if (g.station) s += needle(g.station.p, "var(--model)", 4, R - 14, "station model");
  s += `<circle cx="${cx}" cy="${cy}" r="6" fill="var(--model)"/>`;
  if (g.other != null) s += `<circle cx="${pt(pos(g.other), R - 1)[0]}" cy="${pt(pos(g.other), R - 1)[1]}" r="4" fill="var(--surface)" stroke="var(--muted)" stroke-width="1.5"><title>Watch Party</title></circle>`;
  if (g.tv && g.tv.p != null) s += `<line x1="${pt(pos(g.tv.p), R - 10)[0]}" y1="${pt(pos(g.tv.p), R - 10)[1]}" x2="${pt(pos(g.tv.p), R + 10)[0]}" y2="${pt(pos(g.tv.p), R + 10)[1]}" stroke="var(--tv)" stroke-width="3.5" stroke-linecap="round"><title>EBC tally, rough: ${(100 * g.tv.p).toFixed(0)}% right-hand candidate leads (unofficial)</title></line>`;
  if (g.market != null) s += `<circle cx="${pt(pos(g.market), R + 1)[0]}" cy="${pt(pos(g.market), R + 1)[1]}" r="5" fill="var(--poly)" stroke="var(--surface)" stroke-width="1.5"><title>Polymarket</title></circle>`;
  if (!g.station && !g.district) s += `<text x="${cx}" y="${cy - 30}" font-size="11" text-anchor="middle" fill="var(--faint)">no count yet</text>`;
  return s + "</svg>";
}
/* with a third contender the dial shows right against left only */
const needleOf = v => v && (v.p_third == null ? v : { ...v, p: v.p + v.p_left > 0 ? v.p / (v.p + v.p_left) : 0.5 });
function card(r) {
  const g = r.gauge, m = g.station || g.district;
  const x = g.extra, chance = (v, right) => v ? (right ? v.p : v.p_left) : null;
  const side = (k, right) => { const c = g[k], p = chance(m, right), win = m && p >= chance(m, !right);
    return `<div class="side ${right ? "rt" : ""}" style="border-top-color:var(--${c.party})"><b>${esc(c.name)}</b><small>${c.party}</small>
      <span class="big ${win ? "" : "dim"}">${m ? f2(m[k]) + "%" : "–"}</span><small>${m ? "projected share" : ""}</small><small>chance <b>${pct(p, 1)}</b></small></div>`; };
  const line = (name, color, v) => v ? `<tr><td class="l"><span class="sw" style="background:${color}"></span>${name}</td><td>${pct(v.p_left, 1)}</td><td>${f3(v.margin)} <span class="band">${f3(v.band[0])} to ${f3(v.band[1])}</span></td><td>${pct(v.p, 1)}</td></tr>` : "";
  const quote = (name, color, l, rt) => rt == null ? "" : `<tr class="${name === "Watch Party" || name.startsWith("EBC") ? "ext" : ""}"><td class="l"><span class="sw" style="background:${color}"></span>${name === "Polymarket" ? pml(r.url, "Polymarket") : name}</td><td>${pct(l)}</td><td></td><td>${pct(rt)}</td></tr>`;
  return `<article class="card race" data-go="${r.county}">
    <h3>${esc(r.name)} <span class="band">${r.tier}${r.volume ? " · " + pml(r.url, "PM " + money(r.volume) + " ↗") : ""}</span><span class="band right">${r.coverage == null ? "not counting" : (100 * r.coverage).toFixed(1) + "% of stations · " + r.source.toUpperCase()}${r.warnings.length ? " ⚠" : ""}</span></h3>
    <div class="prog"><i style="width:${100 * (r.coverage || 0)}%"></i></div>
    <div class="sides">${side("left", false)}${side("right", true)}</div>
    ${gauge(g.station || g.district ? { ...g, station: needleOf(g.station), district: needleOf(g.district) } : g)}
    ${x ? `<div class="third"><span class="sw" style="background:var(--third)"></span><b>${esc(x.name)}</b> (third): share ${f2((m || {}).third)}% · counted ${f2(x.counted)}% · chance to win <b>${pct(m && m.p_third)}</b>${g.district && g.station ? ` (district ${pct(g.district.p_third)})` : ""}${x.market == null ? "" : ` · PM ${pct(x.market)}`}<div class="band">the dial compares only the two on the sides</div></div>` : ""}
    <table class="mini"><thead><tr><th class="l"></th><th>◄ wins</th><th>margin → right, pp (90%)</th><th>wins ►</th></tr></thead><tbody>
      ${line("station model", "var(--model)", g.station)}${line("district model", "var(--fall)", g.district)}${quote("Polymarket", "var(--poly)", g.market_left, g.market)}${quote("Watch Party", "var(--muted)", g.other == null ? null : 1 - g.other, g.other)}${g.votes && g.votes.wp && g.votes.wp.margin != null ? `<tr class="ext"><td class="l">Watch Party margin</td><td></td><td>${sgn(g.votes.wp.margin, 3)} <span class="band">${g.votes.wp.called ? "last" : "±" + f3(1.645 * g.votes.wp.margin_sd)}</span></td><td></td></tr>${wpNote(g.votes.wp) ? `<tr class="ext"><td class="note" colspan="4">${wpNote(g.votes.wp)}</td></tr>` : ""}` : ""}${g.tv && g.tv.p != null ? quote("EBC tally (rough)", "var(--tv)", g.tv.p_left, g.tv.p) : ""}</tbody></table>
    ${g.counted ? `<div class="band">counted: ${f2(g.counted.left)}% – ${f2(g.counted.right)}%${g.third ? ` ` : ""}</div>` : ""}
    ${g.tv ? `<div class="band tv" title="EBC television tally: unofficial, no station information, not a model input">EBC tally (unofficial, ${g.tv.update ? g.tv.update.slice(-8, -3) + " Taipei, " : ""}${(g.tv.votes / 1000).toFixed(0)}k votes, about ${f1(g.tv.c)}% of expected): ${f2(g.tv.left)}% – ${f2(g.tv.right)}%${g.tv.third == null ? "" : ` · third ${f2(g.tv.third)}%`}</div>` : ""}
    ${votesLine(g.votes)}
  </article>`;
}


/* ---------- line charts. A point is {t: minutes since 09:00 CET, c: % of stations reported or null, y}. */
const S = { hist: null, hv: 0, page: "", side: {}, range: localStorage.getItem("tw-range") || "start", x: localStorage.getItem("tw-x") || "time", off: {} };
const CH = {};
const clock = m => new Date(Date.UTC(2026, 10, 28, 8, 0) + m * 60000).toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Prague" });
const ticks = (a, b, n) => { const raw = (b - a) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p, out = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(6)); return out; };
const timeTicks = (a, b) => { const step = [5, 10, 15, 30, 60, 120, 180, 360, 720].find(s => (b - a) / s <= 6) || 1440, out = []; for (let v = Math.ceil(a / step) * step; v <= b; v += step) out.push(v); return out; };

function chart(id, o) {
  const cov = S.x === "cov", W = 700, H = o.h || 230, L = 42, R = 14, T = 8, B = 24;
  const X0 = p => cov ? p.c : p.t;
  const usable = pts => pts.filter(p => p.y !== undefined && p.y !== null && X0(p) != null);
  const core = o.series.filter(s => !s.ext && usable(s.pts).length); // "ext" series (EBC tally) never set the window
  const all = (core.length ? core : o.series).flatMap(s => usable(s.pts));
  const maxX = all.length ? Math.max(...all.map(X0)) : null, minX = all.length ? Math.min(...all.map(X0)) : null;
  const counting = o.series.some(s => !s.quote && usable(s.pts).length);
  let x0, x1;
  if (cov) { x0 = 0; x1 = 100; if (S.range === "last" && maxX != null) { x0 = Math.max(0, maxX - Math.max(6, 0.22 * maxX)); x1 = Math.max(maxX, x0 + 1); } }
  else if (S.range === "last" && maxX != null) { x1 = maxX; x0 = x1 - 45; }
  else if (S.range === "all" && maxX != null) { x0 = Math.min(minX, 0); x1 = Math.max(maxX, x0 + 60); }
  else { x0 = 0; x1 = counting || (maxX != null && maxX > 0) ? Math.max(30, maxX) : 360; }
  /* points inside the window; a line that began earlier enters at the left edge with its last value */
  const clip = pts => { const u = usable(pts), inside = u.filter(p => X0(p) >= x0 && X0(p) <= x1), before = u.filter(p => X0(p) < x0).pop();
    if (!before) return inside;
    const next = inside[0], w = next && X0(next) > X0(before) ? (x0 - X0(before)) / (X0(next) - X0(before)) : 0;
    const edge = { ...before };
    ["y", "lo", "hi"].forEach(k => { if (next && before[k] != null && next[k] != null) edge[k] = before[k] + w * (next[k] - before[k]); });
    edge[cov ? "c" : "t"] = x0;
    return [edge].concat(inside); };
  const series = o.series.map(s => ({ ...s, v: clip(s.pts), on: !S.off[s.name] && !S.off[s.who] }));
  const bands = (o.bands || []).map(b => ({ ...b, v: clip(b.pts.map(p => ({ ...p, y: p.lo }))) }));
  const seen = series.flatMap(s => s.v.map(p => p.y));
  let y0 = o.ymin, y1 = o.ymax;
  if (y0 == null || y1 == null) {
    const lo = seen.length ? Math.min(...seen) : o.empty[0], hi = seen.length ? Math.max(...seen) : o.empty[1], pad = Math.max((hi - lo) * 0.12, o.pad || 1);
    y0 = lo - pad; y1 = hi + pad;
    if (o.floor != null) y0 = Math.max(o.floor, y0);
    if (o.ceil != null) y1 = Math.min(o.ceil, y1);
  }
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (1 - (Math.min(y1, Math.max(y0, y)) - y0) / (y1 - y0)) * (H - T - B);
  const xf = cov ? v => (x1 - x0 < 10 ? v.toFixed(1) : Math.round(v)) + "%" : clock;
  let s = `<svg viewBox="0 0 ${W} ${H}" data-ch="${id}">`;
  const yt = ticks(y0, y1, 4), step = yt.length > 1 ? yt[1] - yt[0] : 1, dec = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)); // as many decimals as the tick step needs
  yt.forEach(v => { s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line-strong)" stroke-opacity=".6"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="var(--ink2)">${o.yfmt(v, false, dec)}</text>`; });
  (cov ? ticks(x0, x1, 5) : timeTicks(x0, x1)).forEach(v => { s += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" stroke="var(--line)"/><text x="${X(v)}" y="${H - 7}" font-size="11" text-anchor="${X(v) > W - 40 ? "end" : "middle"}" fill="var(--ink2)">${xf(v)}</text>`; });
  if (o.mark != null && o.mark > y0 && o.mark < y1) s += `<line x1="${L}" x2="${W - R}" y1="${Y(o.mark)}" y2="${Y(o.mark)}" stroke="var(--mut)" stroke-dasharray="5 4"/>`;
  bands.forEach(b => { if (b.v.length > 1 && !S.off[b.name]) s += `<polygon points="${b.v.map(p => `${X(X0(p))},${Y(p.hi)}`).concat(b.v.slice().reverse().map(p => `${X(X0(p))},${Y(p.lo)}`)).join(" ")}" fill="${b.color}" opacity=".14"/>`; });
  series.filter(se => se.on).forEach(se => {
    if (se.v.length > 1) s += `<path d="M${se.v.map(p => `${X(X0(p)).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("L")}" fill="none" stroke="${se.color}" stroke-width="${se.thin ? 1.2 : 2}" ${se.dashdot ? 'stroke-dasharray="7 3 1.5 3"' : se.dots ? 'stroke-dasharray="1.5 3.5" stroke-linecap="round"' : se.thin ? 'stroke-opacity=".7" stroke-dasharray="2 3"' : se.dash ? 'stroke-dasharray="6 4"' : ""}/>`;
    if (se.v.length) { const p = se.v[se.v.length - 1]; s += `<circle cx="${X(X0(p))}" cy="${Y(p.y)}" r="3.5" fill="${se.color}" stroke="var(--wash)" stroke-width="1.5"/>`; }
  });
  if (!seen.length) s += `<text x="${(L + W - R) / 2}" y="${(T + H - B) / 2}" font-size="13" text-anchor="middle" fill="var(--mut)">${counting || !all.length ? "no data yet" : "no data in this window (see “all”)"}</text>`;
  CH[id] = { series: series.filter(se => se.on), x0, x1, L, R, W, X0, xf, yfmt: o.yfmt };
  const names = series.filter((se, i) => series.findIndex(x => x.name === se.name) === i);
  return `<div class="chart"><div class="legend">${names.map(se => `<button class="${S.off[se.name] ? "off" : ""}" data-off="${esc(se.name)}"><i style="border-color:${se.key || se.color};border-top-style:${se.thin || se.dots || se.dashdot ? "dotted" : se.dash ? "dashed" : "solid"}"></i>${esc(se.name)}</button>`).join("")}${bands.length ? "<span>shaded: 90% band</span>" : ""}</div>${s}</svg></div>`;
}
document.addEventListener("mousemove", e => {
  const svg = e.target.closest && e.target.closest("svg[data-ch]"), tip = $("#tip"), c = svg && CH[svg.dataset.ch];
  if (!c) { tip.style.display = "none"; return; }
  const box = svg.getBoundingClientRect(), x = c.x0 + ((e.clientX - box.left) / box.width * c.W - c.L) / (c.W - c.L - c.R) * (c.x1 - c.x0);
  const near = c.series.map(se => ({ se, p: se.v.reduce((b, q) => !b || Math.abs(c.X0(q) - x) < Math.abs(c.X0(b) - x) ? q : b, null) })).filter(n => n.p);
  if (!near.length) { tip.style.display = "none"; return; }
  const at = near.reduce((b, n) => Math.abs(c.X0(n.p) - x) < Math.abs(c.X0(b.p) - x) ? n : b);
  tip.innerHTML = `<div class="h">${S.x === "cov" ? c.xf(c.X0(at.p)) + " counted" : clock(at.p.t) + " CET"}</div>` + near.map(n => `<div class="r"><span><span class="sw" style="background:${n.se.color}"></span>${esc(n.se.who && n.se.who !== n.se.name ? n.se.who + ", " + n.se.name : n.se.name)}</span><b>${c.yfmt(n.p.y, true)}</b></div>`).join("");
  tip.style.display = "block"; tip.style.left = Math.min(e.clientX + 12, innerWidth - 220) + "px"; tip.style.top = (e.clientY + 12) + "px";
});

/* switches shown just above the line charts; they act on all of them at once */
const SWITCHES = [["range", "show", [["start", "from 09:00"], ["last", "last data"], ["all", "all"]]], ["x", "x axis", [["time", "time (CET)"], ["cov", "counted %"]]]];
const switches = () => `<div class="switches">${SWITCHES.map(([key, label, options]) => `${label} <span class="seg" data-key="${key}">${options.map(([v, text]) => `<button data-v="${v}" class="${S[key] === v ? "on" : ""}">${text}</button>`).join("")}</span>`).join("")}</div>`;

/* share of stations reported at time t, from the model points of the race */
const covAt = (t, ts, cs) => { let c = null; for (let i = 0; i < ts.length && ts[i] <= t; i++) c = cs[i]; return c; };

/* the two history charts of one race, from the compact series; drawn empty before there is data */
function history2(id, r, h) {
  const g = r.gauge, L = `var(--${g.left.party})`, Rc = `var(--${g.right.party})`;
  h = h || { t: [], v: [] };
  const cs = (h.v || []).map(v => v / 10), x = g.extra, X = "var(--third)";
  const pts = (k, scale) => h.t.map((t, i) => ({ t, c: cs[i], y: h[k] && h[k][i] != null ? h[k][i] / scale : null }));
  const quotes = k => (h[k] || [[], []])[0].map((t, i) => ({ t, c: covAt(t, h.t, cs), y: h[k][1][i] / 1000 }));
  const band = k => h.t.map((t, i) => ({ t, c: cs[i], lo: h[k + "lo"] && h[k + "lo"][i] != null ? h[k + "lo"][i] / 10 : null, hi: h[k + "hi"] && h[k + "hi"][i] != null ? h[k + "hi"][i] / 10 : null, y: null })).filter(p => p.lo != null);
  const who3 = [[g.right, Rc, "r", "cr", "dr"], [g.left, L, "l", "cl", "dl"]].concat(x ? [[x, X, "x", "cx", "dx"]] : []);
  const tallyPts = k => (h[k] || [[], []])[0].map((t, i) => ({ t, c: h[k][2] ? h[k][2][i] / 10 : covAt(t, h.t, cs), y: h[k][1][i] / 1000 })); // EBC: its own estimated counted %
  const line = (name, who, color, k, extra) => ({ name, who, color, pts: pts(k, 10), ...extra });
  const values = chart(id + "v", { yfmt: (v, tip, dec = 0) => v.toFixed(tip ? 1 : dec) + "%", empty: [30, 70], pad: 4, floor: 0, ceil: 100,
    bands: h.t.length ? who3.map(([c, color, k]) => ({ name: c.name, color, pts: band(k) })) : [],
    series: who3.map(([c, color, k]) => line(c.name, c.name, color, k))
      .concat(who3.map(([c, color, , k]) => line("counted", c.name, color, k, { dash: true, key: "var(--mut)" })))
      .concat(who3.map(([c, color, , , k]) => line("district model", c.name, color, k, { thin: true, key: "var(--mut)" })))
      .concat(who3.map(([c, color, k]) => ({ name: "EBC tally", who: c.name, color, key: "var(--mut)", dots: true, quote: true, ext: true, pts: tallyPts("t" + k) }))) });
  /* chance of one candidate to win */
  const options = { left: [g.left, L, "slp", "dlp", "pml", "wpl", "tpl"], right: [g.right, Rc, "sp", "dp", "pm", "wp", "tpr"] };
  if (x) options.third = [x, X, "s3p", "d3p", "pm3", null, null];
  const side = options[S.side[r.county]] ? S.side[r.county] : "right", [who, colour, sk, dk, pk, wk, tk] = options[side];
  const chances = chart(id + "c", { ymin: 0, ymax: 1, mark: 0.5, yfmt: v => Math.round(100 * v) + "%", empty: [0, 1], series: [
    { name: "station model", color: "var(--model)", pts: pts(sk, 1000) }, { name: "district model", color: "var(--fall)", pts: pts(dk, 1000) },
    { name: "Polymarket", color: "var(--poly)", pts: quotes(pk), quote: true }].concat(wk ? [{ name: "Watch Party", color: "var(--mut)", pts: quotes(wk), thin: true, quote: true }] : [])
    .concat(tk ? [{ name: "EBC tally (rough)", color: "var(--tv)", dots: true, quote: true, ext: true, pts: (h[tk] || [[], []])[0].map((t, i) => ({ t, c: h[tk][2] ? h[tk][2][i] / 10 : covAt(t, h.t, cs), y: h[tk][1][i] / 100000 })) }] : []) });
  const pick = `<span class="seg pick">${Object.entries(options).sort((a, b) => ["left", "third", "right"].indexOf(a[0]) - ["left", "third", "right"].indexOf(b[0])).map(([k, [c, col]]) => `<button data-side="${r.county}:${k}" class="${side === k ? "on" : ""}" style="${side === k ? `background:${col};color:#fff` : `color:${col}`}">${esc(c.name)}</button>`).join("")}</span>`;
  const title = `<div class="chancehead"><span>Chances for <b style="color:${colour}">${esc(who.name)}</b> to win</span>${pick}</div>`;
  return `<div class="card"><h3 data-go="${r.county}">${esc(r.name)} <span class="band">${esc(g.left.name)} ◄ ► ${esc(g.right.name)}</span> <span class="band">${pml(r.url, "Polymarket ↗")}</span></h3>${switches()}<div class="two"><div><div class="sub">Share of the vote (%): model with 90% band, counted, district model, EBC tally (dotted, unofficial; on the "counted %" axis it sits at its own estimated share of expected votes)</div>${values}</div><div>${title}${chances}</div></div></div>`;
}

function overview(d) {
  const head = '<th class="l">Race</th><th>Reported</th><th class="l">Source</th><th class="l">Counted leader</th><th>share</th><th class="l">Model leader</th><th>margin pp (90%)</th><th>P(wins)</th><th>PM on same</th><th class="l">PM favourite</th><th>price</th><th>PM volume</th>';
  const rows = d.races.map(r => { const m = r.model; return `<tr data-go="${r.county}"><td class="l"><b>${esc(r.name)}</b> <span class="band">${r.tier}</span>${r.warnings.length ? ' <span title="' + esc(r.warnings.join("; ")) + '">⚠</span>' : ""}</td>
    <td>${r.coverage == null ? "–" : `<span class="bar"><i style="width:${100 * r.coverage}%"></i></span>${(100 * r.coverage).toFixed(1)}%`}</td><td class="l">${r.source ? r.source.toUpperCase() : "–"}</td>
    <td class="l">${who(r.counted)}</td><td>${r.counted ? f1(r.counted.share) + "%" : "–"}</td><td class="l">${who(m)}${m && m.kind == "fallback" ? ' <span class="band">district</span>' : ""}</td>
    <td>${m ? `${f3(m.margin)} <span class="band">${f3(m.band[0])} to ${f3(m.band[1])}</span>` : "–"}</td><td><b>${m ? pct(m.p) : "–"}</b></td><td>${m ? pct(m.market) : "–"}</td>
    <td class="l">${who(r.market)}</td><td>${r.market ? pct(r.market.p) : "–"}</td><td>${r.volume ? pml(r.url, money(r.volume)) : "–"}</td></tr>`; }).join("");
  const s = d.summary, H = (S.hist && S.hist.races) || {};
  return `<div class="legend key"><span>Needle: <b>right = KMT</b> (or whoever faces the DPP), <b>left = the other</b></span><span><i style="border-color:var(--model)"></i>station model</span><span><i style="border-color:var(--fall)"></i>district model</span><span style="color:var(--poly)">● Polymarket</span><span>○ Watch Party (independent model)</span><span style="color:var(--tv)">▮ EBC tally (rough, unofficial)</span><span>Other: <a href="https://election-2026.tw/live" target="_blank" rel="noopener">election-2026.tw</a> · <a href="https://ballotphantom.github.io/tawain-election-project/v2/index.html" target="_blank" rel="noopener">BallotPhantom</a> (link only)</span></div>
  <div class="cards">${d.races.map(card).join("")}</div>
  ${marginCard(d)}
  <h2>History</h2>${d.races.map(r => history2("h" + r.county, r, H[r.county])).join("")}
  <div class="card"><h2>All 22 races</h2><div class="sub">${s.counting} of 22 have an estimate${s.counting ? " · model leaders: " + Object.entries(s.leaders).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(", ") : ""}. Polymarket and Watch Party are for comparison only, never model inputs.</div>${wrap(head, rows)}</div>`;
}

function markets(d) {
  return `<div class="grid">${d.derived.map(e => `<div class="card"><h3 data-go="market/${e.key}">${esc(e.title)} <span class="band right">${pml(e.url, "Polymarket ↗")} · details ►</span></h3><div class="sub">${e.volume ? money(e.volume) + " · " : ""}${esc(e.note)}</div>${wrap('<th class="l">Outcome</th><th>Model</th><th>Polymarket</th>' + (tvCol(e.rows) ? '<th>EBC (rough)</th>' : ""), e.rows.map(r => `<tr><td class="l">${esc(r.label)}</td><td><b>${pct(r.model)}</b></td><td>${pct(r.market)}</td>${tvCol(e.rows) ? `<td>${pct(r.tv)}</td>` : ""}</tr>`).join(""))}</div>`).join("")}</div><div class="sub">Joint draws assume a shared KMT/DPP swing with correlation ${d.rho}; this value is an assumption, not estimated. Each market's own wording (definition, edges, ties, which count resolves it) must always be checked on Polymarket; the model follows it only where this was checked.</div>`;
}

/* ---------- Taipei margin-of-victory market (Polymarket): brackets of Chiang minus Shen, model against price */
const BR = l => l.startsWith("Chiang") ? "KMT" : l.startsWith("Puma") ? "DPP" : "Other";
const MID = { "Chiang Wan-an 12%+": 14, "Chiang Wan-an 8-12%": 10, "Chiang Wan-an 4-8%": 6, "Chiang Wan-an <4%": 2, "Puma Shen <4%": -2, "Puma Shen 4-8%": -6, "Puma Shen 8%+": -10 };
const sgn = (v, d = 1) => v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(d);
function implied(rows) { // rough: bracket midpoints, open ends taken as 14 and -10
  const k = rows.filter(r => MID[r.label] != null && r.market != null), s = k.reduce((a, r) => a + r.market, 0);
  return s > 0.5 ? { mean: k.reduce((a, r) => a + r.market * MID[r.label], 0) / s, chiang: k.filter(r => r.label.startsWith("Chiang")).reduce((a, r) => a + r.market, 0) / s } : null;
}
function marginStats(e) {
  const st = e.stat, im = implied(e.rows);
  const ct = e.counted;
  return `<div class="mstat">${votesLine(e.votes)}${ct ? `<div><span class="band">counted (${esc(String(ct.source).toUpperCase())}, ${ct.stations.toLocaleString("en-US")} of ${ct.total.toLocaleString("en-US")} stations, ${(100 * ct.stations / ct.total).toFixed(0)}%)</span> Chiang ${f1(ct.right)}% – Shen ${f1(ct.left)}% · margin <b>${sgn(ct.margin, 3)} pp</b></div>` : ""}<div><span class="band">model</span> ${st ? `Chiang − Shen <b>${sgn(st.mean, 3)} pp</b> <span class="band">90%: ${sgn(st.lo, 3)} to ${sgn(st.hi, 3)}</span> · Chiang wins <b>${pct(st.p_chiang)}</b>` : '<span class="band">needs a Taipei count</span>'}</div>
    ${e.votes && e.votes.wp && e.votes.wp.margin != null ? `<div><span class="band">Watch Party (foreign model)${wpStale(e.votes.wp)}</span> Chiang − Shen <b>${sgn(e.votes.wp.margin, 3)} pp</b> <span class="band">${e.votes.wp.called ? "their last projection; they have since called the race and show only the counted margin" : `90%: ${sgn(e.votes.wp.margin - 1.645 * e.votes.wp.margin_sd, 3)} to ${sgn(e.votes.wp.margin + 1.645 * e.votes.wp.margin_sd, 3)} (their margin in votes ÷ their projected ballots)`}</span>${e.votes.wp.p_right == null ? "" : ` · Chiang wins <b>${pct(e.votes.wp.p_right)}</b>`}</div>` : ""}<div><span class="band">Polymarket</span> ${im ? `implied about <b>${sgn(im.mean, 3)} pp</b> <span class="band">(bracket midpoints, rough)</span> · Chiang wins <b>${pct(im.chiang)}</b>` : "–"}</div></div>`;
}
const tvCol = rows => rows.some(r => r.tv != null);
function bracketBars(rows) {
  const have = rows.filter(r => r.label !== "Other" || (r.market || 0) > 0.005 || (r.model || 0) > 0.005), t = tvCol(rows);
  const top = Math.max(0.05, ...have.flatMap(r => [r.model, r.market, r.tv]).filter(v => v != null));
  const bar = (v, color) => `<div class="bb"><i style="width:${100 * (v || 0) / top}%;background:${color}"></i><b>${v == null ? "–" : pct(v, 1)}</b></div>`;
  return `<div class="brk" style="grid-template-columns:minmax(120px,max-content) repeat(${t ? 3 : 2},1fr)"><div></div><div class="band">model</div><div class="band">Polymarket</div>${t ? '<div class="band">EBC tally (rough)</div>' : ""}${have.map(r => `<div class="bl">${sw(BR(r.label))}${esc(r.label)}</div>${bar(r.model, "var(--model)")}${bar(r.market, "var(--poly)")}${t ? bar(r.tv, "var(--tv)") : ""}`).join("")}</div>`;
}
function marginCard(d) {
  const e = (d.derived || []).find(x => x.key === "margin");
  if (!e) return "";
  return `<div class="card race" data-go="market/margin"><h3>Taipei: margin of victory <span class="band">PM ${e.volume ? money(e.volume) : "–"}</span><span class="band right">${pml(e.url, "Polymarket ↗")} · details ►</span></h3>
    <div class="sub">Chiang Wan-an (KMT) against Puma Shen (DPP): the gap between their shares of valid votes, in the market's brackets</div>${marginStats(e)}${bracketBars(e.rows)}</div>`;
}
const PAL = ["#2f4fa8", "#12845c", "#f76800", "#b0259f", "#0e839e", "#a8741a", "#7a3fb5", "#de1743", "#6e6e62", "#3d3d3d"];
const dotc = (l, i) => /^(Chiang|Puma)/.test(l) ? `var(--${BR(l)})` : PAL[i % PAL.length];
function marketPage(M) {
  const T0 = Date.UTC(2026, 10, 28, 8, 0) / 1000, minute = u => (u - T0) / 60, H = M.history || [], isMargin = M.key === "margin";
  const cs = H.map(p => 100 * (p.cov || 0)), ts = H.map(p => minute(p.t)), at = (p, y) => ({ t: minute(p.t), c: 100 * (p.cov || 0), y });
  const labels = M.labels.filter((l, i) => l !== "Other" || M.rows[i].market > 0.005 || M.rows[i].model > 0.005);
  const col = l => isMargin ? dotc(l, M.labels.indexOf(l)) : PAL[M.labels.indexOf(l) % PAL.length];
  const quotes = l => (M.prices[l] || []).map(q => ({ t: minute(q[0]), c: covAt(minute(q[0]), ts, cs), y: q[1] }));
  const margin = isMargin ? chart("mm", { yfmt: (v, tip, dec = 0) => sgn(v, tip ? 3 : dec), empty: [-10, 10], mark: 0, pad: 1,
    bands: H.length ? [{ name: "model", color: "var(--model)", pts: H.map(p => ({ t: minute(p.t), c: 100 * (p.cov || 0), lo: p.lo, hi: p.hi, y: null })) }] : [],
    series: [{ name: "model", color: "var(--model)", pts: H.map(p => at(p, p.mean)) }, { name: "counted", color: "var(--mut)", dash: true, pts: H.map(p => at(p, p.cm)) },
      { name: "Watch Party", color: "var(--wp)", dashdot: true, quote: true, ext: true, pts: M.wp_margin ? M.wp_margin.t.map((t, i) => ({ t: minute(t), c: M.wp_margin.c[i], y: M.wp_margin.m[i] })) : [] },
      { name: "EBC tally", color: "var(--tv)", dots: true, quote: true, ext: true, pts: M.tv_margin ? M.tv_margin.t.map((t, i) => ({ t: minute(t), c: M.tv_margin.c[i], y: M.tv_margin.m[i] })) : [] }] }) : "";
  const top = M.rows.filter(r => labels.includes(r.label)).sort((a, b) => ((b.market || 0) - (a.market || 0)))[0];
  const sel = labels.includes(S.side[M.key]) ? S.side[M.key] : (top ? top.label : labels[0]), idx = M.labels.indexOf(sel);
  const chances = chart("mc", { ymin: 0, ymax: 1, yfmt: v => Math.round(100 * v) + "%", empty: [0, 1], series: [
    { name: "model", color: "var(--model)", pts: H.map(p => at(p, p.p[idx])) }, { name: "Polymarket", color: "var(--poly)", quote: true, pts: quotes(sel) }]
    .concat(H.some(p => p.tv && p.tv[idx] != null) ? [{ name: "EBC tally (rough)", color: "var(--tv)", dots: true, quote: true, ext: true, pts: H.map(p => ({ t: minute(p.t), c: p.tcov == null ? null : p.tcov, y: p.tv ? p.tv[idx] : null })) }] : []) });
  const all = (id, y) => chart(id, { ymin: 0, ymax: 1, yfmt: v => Math.round(100 * v) + "%", empty: [0, 1], series: labels.map(l => ({ name: l, who: l, color: col(l), quote: y === "pm" || y === "tv", pts: y === "pm" ? quotes(l) : y === "tv" ? H.map(p => ({ t: minute(p.t), c: p.tcov == null ? null : p.tcov, y: p.tv ? p.tv[M.labels.indexOf(l)] : null })) : H.map(p => at(p, p.p[M.labels.indexOf(l)])) })) });
  const pick = `<span class="seg pick wrap">${labels.map(l => `<button data-side="${esc(M.key)}:${esc(l)}" class="${sel === l ? "on" : ""}" style="${sel === l ? `background:${col(l)};color:#fff` : `color:${col(l)}`}">${esc(l)}</button>`).join("")}</span>`;
  const rows = M.rows.map(r => `<tr><td class="l"><span class="sw" style="background:${col(r.label)}"></span>${esc(r.label)}</td><td><b>${pct(r.model, 1)}</b></td><td>${pct(r.market, 1)}</td>${tvCol(M.rows) ? `<td>${pct(r.tv, 1)}</td>` : ""}<td>${r.model == null || r.market == null ? "–" : sgn(100 * (r.model - r.market))}</td></tr>`).join("");
  const dist = M.districts ? (() => {
    const D = M.districts, T = D.total, nf = n => n == null ? "–" : n.toLocaleString("en-US"), mp = x => x == null ? "–" : sgn(x, 3);
    const line = (r, b) => `<tr${b ? ' style="font-weight:600"' : ""}><td class="l">${esc(r.code ? r.code + " " + r.name : "Total")}</td><td>${r.stations}/${r.total}</td><td>${nf(r.counted)}</td><td>${r.right_pct == null ? "–" : f1(r.right_pct)}</td><td>${r.left_pct == null ? "–" : f1(r.left_pct)}</td><td>${mp(r.margin)}</td><td>${r.left_stations}</td><td>${nf(r.rest)}</td><td>${mp(r.rest_margin)}</td><td>${nf(r.final)}</td><td>${mp(r.final_margin)}</td><td>${r.margin_votes > 0 ? "+" : ""}${nf(r.margin_votes)}</td></tr>`;
    const head = `<th class="l">District</th><th>Stations</th><th>Counted</th><th>${esc(D.names.right)} %</th><th>${esc(D.names.left)} %</th><th>Margin pp</th><th>Stations left</th><th>Expected rest</th><th>Rest margin pp</th><th>Final votes</th><th>Final margin pp</th><th>Margin in votes</th>`;
    const need = Object.entries(D.need || {}).map(([e, v]) => `+${e}.0 needs ${sgn(v, 2)} pp`).join(" · ");
    return `<div class="card"><h2>By district: counted and still expected votes</h2><div class="sub">${esc(D.source.toUpperCase())} district pages, district model (remaining stations of each district at its own lean so far, pulled toward its past results). Margin in votes: counted ${nf(T.counted_margin_votes)} + expected rest ${nf(T.rest_margin_votes)} = ${nf(T.margin_votes)}. The remaining ${nf(T.rest)} votes would have to give ${esc(D.names.right)} (for a final margin of): ${need}; the model expects ${mp(T.rest_margin)}.</div>${wrap(head, D.rows.map(r => line(r)).join("") + line(T, true))}</div>`;
  })() : "";
  return `<div class="card"><h3>${esc(M.title)} <span class="band">PM ${M.volume ? money(M.volume) : "–"}${M.url ? ` · <a href="${esc(M.url)}" target="_blank" rel="noopener">open on Polymarket</a>` : ""}</span></h3>
    <div class="sub">${esc(M.note)}${isMargin && M.coverage != null ? ` · Taipei ${(100 * M.coverage).toFixed(1)}% of stations` : ""}</div>${isMargin ? marginStats(M) : ""}${isMargin ? bracketBars(M.rows) : outcomeBars(M.rows)}</div>
  <div class="card">${switches()}<div class="${isMargin ? "two" : "two one1"}">${isMargin ? `<div><div class="sub">Margin Chiang − Shen (pp), model with 90% band, counted, Watch Party (foreign model), EBC tally (dotted, unofficial); above 0 = Chiang ahead</div>${margin}</div>` : ""}
    <div><div class="chancehead"><span>Chance of <b>${esc(sel)}</b></span>${pick}</div>${chances}</div></div>
    <div class="two"><div><div class="sub">Model: all outcomes</div>${all("ma", "model")}</div><div><div class="sub">Polymarket: all outcomes</div>${all("mp", "pm")}</div></div>
    ${H.some(p => p.tv && p.tv.some(v => v != null)) ? `<div class="two one1"><div><div class="sub">EBC tally (rough, unofficial): all outcomes</div>${all("mt", "tv")}</div></div>` : ""}</div>
  ${dist}
  <div class="card"><h2>Outcomes</h2>${wrap('<th class="l">Outcome</th><th>Model</th><th>Polymarket</th>' + (tvCol(M.rows) ? '<th>EBC tally (rough)</th>' : "") + '<th>model − PM, pp</th>', rows)}
    <div class="sub">${esc(M.how)}</div></div>`;
}
function outcomeBars(rows) {
  const have = rows.filter(r => r.label !== "Other" || (r.market || 0) > 0.005 || (r.model || 0) > 0.005), t = tvCol(rows);
  const top = Math.max(0.05, ...have.flatMap(r => [r.model, r.market, r.tv]).filter(v => v != null));
  const bar = (v, color) => `<div class="bb"><i style="width:${100 * (v || 0) / top}%;background:${color}"></i><b>${v == null ? "–" : pct(v, 1)}</b></div>`;
  return `<div class="brk" style="grid-template-columns:minmax(120px,max-content) repeat(${t ? 3 : 2},1fr)"><div></div><div class="band">model</div><div class="band">Polymarket</div>${t ? '<div class="band">EBC tally (rough)</div>' : ""}${have.map(r => `<div class="bl"><span class="sw" style="background:${PAL[rows.indexOf(r) % PAL.length]}"></span>${esc(r.label)}</div>${bar(r.model, "var(--model)")}${bar(r.market, "var(--poly)")}${t ? bar(r.tv, "var(--tv)") : ""}`).join("")}</div>`;
}

function race(r) {
  const m = r.model, g = r.gauge, h = r.chart, T0 = Date.UTC(2026, 10, 28, 8, 0) / 1000, minute = u => (u - T0) / 60;
  const head = '<th class="l">Candidate</th><th class="l">Party</th><th>Votes</th><th>Counted</th><th>Model final</th><th>90% band</th><th>Station model</th><th>District model</th><th>Polymarket</th><th title="EBC television tally, unofficial">EBC tally</th>';
  const rows = r.candidates.map(c => `<tr><td class="l">${sw(c.party)}${esc(c.name)}${c.name != c.zh ? ` <span class="band">${esc(c.zh)}</span>` : ""}</td><td class="l">${c.party}</td><td>${c.votes == null ? "–" : c.votes.toLocaleString("en-US")}</td><td>${c.counted == null ? "–" : f2(c.counted) + "%"}</td><td><b>${c.model == null ? "–" : f2(c.model) + "%"}</b></td><td class="band">${c.band ? f2(c.band[0]) + " – " + f2(c.band[1]) : "–"}</td><td>${f2(c.station)}</td><td>${f2(c.fallback)}</td><td>${pct(c.market)}</td><td>${c.tv == null ? "–" : c.tv.toLocaleString("en-US") + ` <span class="band">${f2(c.tv_share)}%</span>`}</td></tr>`).join("");
  const H = r.history, at = (p, y) => ({ t: minute(p.t), c: 100 * p.cov, y });
  const best = p => p.station || p.district;
  const diff = x => x ? x.right - x.left : null;
  const margin = chart("m", { yfmt: (v, tip, dec = 0) => v.toFixed(tip ? 3 : dec), empty: [-10, 10], mark: 0, pad: 0.5,
    bands: H.length ? [{ name: "model", color: "var(--model)", pts: H.filter(best).map(p => ({ t: minute(p.t), c: 100 * p.cov, lo: best(p).band[0], hi: best(p).band[1], y: null })) }] : [],
    series: [{ name: "model", color: "var(--model)", pts: H.map(p => at(p, best(p) ? best(p).margin : null)) }, { name: "counted", color: "var(--mut)", dash: true, pts: H.map(p => at(p, diff(p.counted_pair))) },
      { name: "district model", color: "var(--fall)", dash: true, pts: H.map(p => at(p, p.district ? p.district.margin : null)) },
      { name: "Watch Party", color: "var(--wp)", dashdot: true, quote: true, ext: true, pts: ((h && h.twm) || [[], []])[0].map((t, i) => ({ t, c: h.twm[2][i] / 10, y: h.twm[1][i] / 1000 })) },
      { name: "EBC tally", color: "var(--tv)", dots: true, quote: true, ext: true, pts: ((h && h.tr) || [[], []])[0].map((t, i) => ({ t, c: h.tr[2] ? h.tr[2][i] / 10 : null, y: (h.tr[1][i] - h.tl[1][i]) / 1000 })) }] });
  const cs = H.map(p => 100 * p.cov), ts = H.map(p => minute(p.t));
  const prices = chart("pm", { ymin: 0, ymax: 1, mark: 0.5, yfmt: v => Math.round(100 * v) + "%", empty: [0, 1], series: ["left", "right"].map(k => ({ name: g[k].name, color: `var(--${g[k].party})`, quote: true,
    pts: (r.prices[g[k].name] || []).concat((r.prices[g[k].name] || []).length && !(D && D.test) ? [[Date.now() / 1000, k === "right" ? g.market : g.market_left]] : []).map(q => ({ t: minute(q[0]), c: covAt(minute(q[0]), ts, cs), y: q[1] })) })) });
  const src = Object.entries(r.sources).map(([k, v]) => `${k.toUpperCase()}: ${v.stations} stations, ${ago(v.age)} old`).join(" · ") || "no count yet";
  return `<div class="cards one">${card(r)}</div>${history2("r", r, h)}
  ${switches()}<div class="grid"><div class="card"><h3>Margin ${esc(g.right.name)} − ${esc(g.left.name)} (pp)</h3>${margin}</div><div class="card"><h3>Polymarket price <span class="band">${pml(r.url, "open on Polymarket ↗")}</span></h3>${prices}</div></div>
  <div class="card"><h2>${esc(r.name)}</h2><div class="sub">Using ${r.source ? r.source.toUpperCase() : "nothing yet"} · ${src}${r.stations ? ` · station pages ${r.stations[0]}, in district totals ${r.stations[1]} of ${r.stations[2]}` : ""}${m ? ` · estimate: ${m.kind == "station" ? "station model" : "district model"}` : ""}</div>
  ${m ? `<div><b>${esc(m.name)}</b> leads ${esc(m.second)} by <b>${f3(m.margin)} pp</b> (90%: ${f3(m.band[0])} to ${f3(m.band[1])})</div>` : ""}${wrap(head, rows)}
  <div class="sub">2026 stations matched to past stations: 2022 ${Math.round(100 * r.matched[0])}%, 2024 ${Math.round(100 * r.matched[1])}%${r.listed ? "" : " · no 2026 station list: 2024 stations stand in, district model only"}${["63000", "65000", "68000", "66000", "67000", "64000"].includes(r.county) ? "" : " · outside the six cities the model is weaker; see the width of the band"}</div></div>`;
}

let D = null, RACE = null, MARKET = null;
const MKEY = at => at == "margin" ? "margin" : at.startsWith("market/") ? at.slice(7) : null; // detail page of a derived market
function render() {
  const at = location.hash.slice(1);
  document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.getAttribute("href") == "#" + at));
  if (!D || (/^\d{5}$/.test(at) && (!RACE || RACE.county !== at)) || (MKEY(at) && (!MARKET || MARKET.key !== MKEY(at)))) return;
  const page = /^\d{5}$/.test(at) ? race(RACE) : MKEY(at) ? marketPage(MARKET) : at == "markets" ? markets(D) : overview(D);
  if (page !== S.page) { $("#app").innerHTML = page; S.page = page; }
}
async function load() {
  const at = location.hash.slice(1);
  try {
    D = await get("overview.json");
    if (!at && D.hv !== S.hv) { S.hist = await get("history.json"); S.hv = D.hv; }
    if (/^\d{5}$/.test(at)) RACE = await get(`race/${at}.json`);
    if (MKEY(at)) MARKET = await get(`market/${MKEY(at)}.json`);
    render();
    const stale = Math.round((Date.now() - Date.parse(D.at)) / 1000);
    lights();
    $("#alerts").innerHTML = (D.test ? '<div class="alert bad">TEST: the vote counts on this page are invented. Not results.</div>' : "")
      + (!STATIC && stale > 120 && !D.test ? '<div class="alert bad">The page data has not updated for ' + ago(stale) + "</div>" : "")
      + (D.errors.length ? `<div class="alert">${D.errors.map(esc).join("<br>")}</div>` : "");
  } catch (e) { $("#alerts").innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
}
document.addEventListener("click", e => {
  if (e.target.closest("a[href]")) return; // real links (Polymarket etc.) just open
  const pick = e.target.closest("[data-side]"), seg = e.target.closest(".seg button:not([data-side])"), off = e.target.closest("[data-off]"), go = e.target.closest("[data-go]");
  if (pick) { const [county, k] = pick.dataset.side.split(":"); S.side[county] = k; render(); }
  else if (seg) { const k = seg.parentNode.dataset.key; S[k] = seg.dataset.v; localStorage.setItem("tw-" + k, S[k]); render(); }
  else if (off) { S.off[off.dataset.off] = !S.off[off.dataset.off]; render(); }
  else if (go) { location.hash = go.dataset.go; scrollTo(0, 0); }
});
addEventListener("hashchange", load);
/* status dots, top right. Green pulsing: read fine just now. Orange: late or partly understood. Red: refused or long
   silent. Grey: not started. The counters run every second between the server's answers. */
const LIGHTS = [["cec", "CEC", 200], ["pts", "PTS", 180], ["polymarket", "Polymarket", 180], ["watchparty", "Watch Party", 180], ["ebc", "EBC tally", 120], ["page", "model", 60]];
const STATIC = true; // frozen publication: no live heartbeat
let HEALTH = null, HEALTH_AT = 0, HEALTH_BAD = 0;
const mmss = s => s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`;
function lights() {
  const box = $("#status");
  if (STATIC) {
    const stamp = D ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Prague" }).format(new Date(D.at)) + " CET" : "loading snapshot…";
    box.innerHTML = `<span class="light"><i class="dot off"></i>Final snapshot, ${esc(stamp)} (unofficial)</span>`;
    return;
  }
  if (D && D.test) { box.innerHTML = `<span class="light"><i class="dot off"></i>${esc(D.label || "test data")}</span>`; return; }
  const lost = HEALTH_AT && Date.now() - HEALTH_AT > 20000 || HEALTH_BAD > 3;
  box.innerHTML = LIGHTS.map(([key, label, limit]) => {
    const h = HEALTH && HEALTH.sources[key];
    let state = "off", text = "not started", title = "";
    if (h) {
      const age = h.ok_at ? Math.max(0, Math.floor(HEALTH.now - h.ok_at + (Date.now() - HEALTH_AT) / 1000)) : null;
      state = h.state === "blocked" || age == null || age > 4 * limit ? "bad" : h.state !== "ok" || age > limit ? "warn" : "live";
      text = h.state === "blocked" ? "refused" : age == null ? "no answer" : mmss(age) + " ago";
      title = h.note || "";
    }
    if (lost) { state = "bad"; title = "no connection to the dashboard server"; }
    const note = h && h.note === "no votes yet" ? " · no votes" : "";
    return `<span class="light" title="${esc(title)}"><i class="dot ${state}"></i><b>${label}</b> <span class="age">${text}${note}</span></span>`;
  }).join("");
}
async function pulse() {
  try { HEALTH = await get("health.json"); HEALTH_AT = Date.now(); HEALTH_BAD = 0; } catch (e) { HEALTH_BAD++; }
  lights();
}
load(); lights();
