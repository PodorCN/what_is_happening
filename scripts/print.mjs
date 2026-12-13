// 一页黑白打印版：snapshots/<DATE>.json（v2）→ print/<DATE>.html（+ print/<DATE>.pdf，若本机有 playwright/Chromium）
// 用法: node scripts/print.mjs YYYY-MM-DD [--no-pdf]
// 版面：Letter 竖版、0.45in 边距、纯黑白（涨跌靠 ▲▼ 和正负号，不靠颜色）。
// 页面加载时自动缩字号（10pt → 7.5pt），仍放不下就依次隐藏次要块（日历说明 → thesis → 板块 → 超大盘），保证一页。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { pathToFileURL } from "url";
import { resolve } from "path";
import { createRequire } from "module";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (v, dp = 2) => (v == null ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }));
const chg = (v, u = "%", dp = 2) => (v == null ? "—" : `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${Math.abs(v).toFixed(dp)}${u}`);
const bp = (v) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}bp`);
const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : "");
const fmtDate = (s, o) => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...o });
// 正文 HTML 只保留文字级标签（打印版不要页面样式类）
const clean = (h) => String(h || "").replace(/\sclass=(['"])[^'"]*\1/g, "").replace(/<(\/?)(p|div)[^>]*>/g, "<$1p>");

export function buildPrint(DATE, { root = "." } = {}) {
  const snap = JSON.parse(readFileSync(`${root}/snapshots/${DATE}.json`, "utf8"));
  if (!snap.v) throw new Error(`${DATE} 是 v1 快照，打印版只支持 v2 早报`);
  const st = existsSync(`${root}/review/status.json`) ? JSON.parse(readFileSync(`${root}/review/status.json`, "utf8"))[DATE] : null;
  const T = snap.P.today, A = snap.AUTO || {}, M = A.movers || {}, R = A.rates || {}, X = A.macro || {}, pm = A.premarket;
  const wk = snap.mode === "weekly";
  const F = wk ? [["day", "Fri"], ["wtd", "1W"]] : [["day", "1D"]];
  const key = F[F.length - 1][0];
  const status = st === "pass" || st === "fixed" ? "Reviewed" : st === "revise" ? "Under revision" : "Draft · not yet reviewed";

  const row = (cells, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}>${cells.map((c, i) => `<td${i ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`;
  const table = (head, rows, cls = "") => `<table class="${cls}"><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;

  // 股票
  const idx = (M.index || []).map((r) => row([esc(r.name), num(r.close), ...F.map((f) => chg(r[f[0]]))]));
  const rsp = (M.breadth || []).find((r) => r.id === "rsp"), spy = (M.breadth || []).find((r) => r.id === "spy");
  if (rsp && spy) idx.push(row(["Equal-wt − cap-wt", "RSP−SPY", ...F.map((f) => (rsp[f[0]] != null && spy[f[0]] != null ? chg(+(rsp[f[0]] - spy[f[0]]).toFixed(2), "pp") : "—"))]));
  const big = (rows, n) => [...(rows || [])].filter((r) => r[key] != null).sort((a, b) => Math.abs(b[key]) - Math.abs(a[key])).slice(0, n);
  const mega = big(M.mega, 6).map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ");
  const cad = big(M.canada, 3).map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ");
  const secs = [...(M.sector || [])].filter((r) => r[key] != null).sort((a, b) => b[key] - a[key]);
  const secLine = secs.length ? `<b>Best:</b> ${secs.slice(0, 3).map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ")} &nbsp; <b>Worst:</b> ${secs.slice(-3).reverse().map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ")}` : "";
  const pool = [...(M.extra || []), ...(M.mega || []), ...(M.canada || [])];
  const earn = (T.earnings || []).map((e) => { const r = pool.find((x) => x.id === e.key); return `<li><b>${esc(e.tkr)}</b> ${r ? chg(r[key]) : ""} ${esc(e.note || "")}</li>`; }).join("");

  // Outlook
  const futRows = (g) => (pm?.futures || []).filter((f) => !f.error && (f.group || "na") === g).map((f) => row([esc(f.name) + (f.stale ? " <i>(no trade)</i>" : ""), num(f.last, f.id === "usdcad" ? 4 : 2), chg(f.pct)]));
  const ov = (pm?.overnight || []).filter((o) => !o.error && o.state !== "no session yet" && o.pct != null && Math.abs(o.pct) >= 2);
  const other = (pm?.futures || []).filter((f) => !f.error && f.group === "other" && f.pct != null && Math.abs(f.pct) >= (f.id === "btc" ? 5 : 2));
  const overseas = T.overseas || ov.length || other.length ? `<p class="small"><b>Overseas:</b> ${[...ov, ...other].map((o) => `${esc(o.name)} ${chg(o.pct)}`).join(" · ") || "see web version"}</p>` : "";
  const cal = (T.calendar || []).map((c) => `<tr><td class="t">${esc(c.time)}</td><td>${esc(c.event)}<div class="why opt-why">${esc(c.why || "")}</div></td><td class="r">${esc(c.cons ?? "—")}</td><td class="r">${esc(c.prior ?? "—")}</td></tr>`).join("");

  // Rates / credit / Fed / cross-asset
  const rRow = (name, x, spread) => (x && x.close != null ? row([esc(name) + (x.asOf && x.asOf !== DATE ? ` <i>${md(x.asOf)}</i>` : ""), spread ? `${Math.round(x.close * 100)}bp` : `${x.close.toFixed(2)}%`, ...F.map((f) => bp(x[f[0]]))]) : "");
  const rates = [rRow("2Y", R.ust2), rRow("10Y", R.ust10), rRow("30Y", R.ust30)];
  if (R.ust2 && R.ust10) rates.push(row(["2s10s", `${Math.round((R.ust10.close - R.ust2.close) * 100)}bp`, ...F.map((f) => (R.ust10[f[0]] != null && R.ust2[f[0]] != null ? bp(R.ust10[f[0]] - R.ust2[f[0]]) : "—"))]));
  rates.push(rRow("10Y real", X.real10), rRow("10Y breakeven", X.be10), rRow("HY OAS", X.hyoas, 1), rRow("IG OAS", X.igoas, 1));
  const fed = (pm?.fed?.months || []).filter((m) => !m.error).slice(1, 6).map((m) => row([m.month, `${m.implied.toFixed(2)}%`, bp(m.vsEffrBp)]));
  const H = Object.fromEntries((snap.HEAT?.today || []).flatMap((g) => g.items).map((i) => [i[0], i]));
  const cross = [["WTI", "WTI"], ["Brent", "Brent"], ["Gold", "Gold fut"], ["DXY", "DXY"], ["Bitcoin", "BTC"]].filter(([, k]) => H[k]).map(([n, k]) => row([n, esc(H[k][1]), chg(parseFloat(H[k][2]))]));
  const usdcad = (snap.FX?.pairs || []).find((p) => p.id === "usdcad");
  if (usdcad) { const s = usdcad.series, a = s[s.length - 2]?.[1], b = s[s.length - 1][1]; cross.unshift(row(["USD/CAD", b.toFixed(4), chg(a ? +((b / a - 1) * 100).toFixed(2) : null)])); }
  const spxWin = ["mtd", "qtd", "ytd"].map((t) => { const r = (snap.P[t]?.tbl || []).find((x) => x[0] === "S&P"); return r ? `${t.toUpperCase()} ${esc(r[3])}` : ""; }).filter(Boolean).join(" · ");
  const thesis = (snap.THESIS || []).map((t) => `<li><b>[${esc(t.status)}]</b> ${esc(t.thesis)}${t.evidence ? ` — <i>${esc(t.evidence)}</i>` : ""}</li>`).join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Morning Brief ${esc(snap.briefFor)} (print)</title>
<style>
@page{size:letter;margin:.45in}
*{box-sizing:border-box}
html{font-size:10pt}
body{margin:0;color:#000;background:#fff;font-family:"Source Serif 4",Georgia,"Times New Roman",serif;-webkit-print-color-adjust:economy;print-color-adjust:economy}
@media screen{body{background:#ddd;padding:20px}#page{background:#fff;margin:0 auto;padding:.45in;box-shadow:0 0 8px rgba(0,0,0,.3);width:8.5in}.bar{width:8.5in;margin:0 auto 10px;font:13px sans-serif}}
@media print{.bar{display:none}#page{width:7.6in}}
#page>.in{width:7.6in}
.mast{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #000;padding-bottom:3px}
.mast .nm{font-weight:900;font-size:1.55rem;letter-spacing:.02em}
.mast .dt{text-align:right;font-size:.85rem;line-height:1.3}
.tone{display:inline-block;border:1.5px solid #000;padding:0 5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:.8rem}
h1{font-size:1.3rem;line-height:1.2;margin:5px 0 2px}
.deck{font-style:italic;font-size:.92rem;margin:0 0 5px;line-height:1.3}
.cols{display:grid;grid-template-columns:1.12fr 1fr;gap:.22in}
.cols3{display:grid;grid-template-columns:1.15fr .85fr 1fr;gap:.18in;margin-top:4px}
h2{font-size:.72rem;letter-spacing:.16em;text-transform:uppercase;border-bottom:1.2px solid #000;margin:6px 0 3px;padding-bottom:1px}
p{margin:0 0 4px;line-height:1.36}
.c1 p{font-size:.98rem;line-height:1.4}
.speak{border:1.5px solid #000;padding:4px 6px;font-size:.98rem;line-height:1.38;margin-bottom:3px}
.speak b{font-size:.68rem;letter-spacing:.14em;text-transform:uppercase;display:block}
table{border-collapse:collapse;width:100%;font-size:.82rem;font-variant-numeric:tabular-nums}
th{font-size:.62rem;letter-spacing:.1em;text-transform:uppercase;text-align:left;border-bottom:1px solid #000;padding:1px 3px}
td{padding:1px 3px;border-bottom:.5px solid #999;vertical-align:top}
.r{text-align:right;white-space:nowrap}
td.t{white-space:nowrap;font-weight:700}
.why{font-size:.72rem;font-style:italic;line-height:1.25}
ul{margin:0;padding-left:1.1em;font-size:.88rem;line-height:1.35}
li{margin-bottom:2px}
.small{font-size:.8rem;line-height:1.35}
i{font-style:italic;color:#000}
.foot{border-top:1px solid #000;margin-top:5px;padding-top:2px;font-size:.62rem;line-height:1.3}
</style></head><body>
<div class="bar">One-page print version · Letter · <a href="javascript:print()">Print</a> · <a href="${DATE}.pdf">PDF</a> · <a href="../?date=${DATE}">Full web version</a> · <span id="fitinfo"></span></div>
<div id="page"><div class="in">
<div class="mast"><div class="nm">BAY STREET UPDATES · Morning Brief</div>
<div class="dt"><b>${esc(fmtDate(snap.briefFor, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</b><br>${wk ? "Week to" : "Close of"} ${esc(fmtDate(DATE, { month: "short", day: "numeric" }))} · <span class="tone">${esc(T.tone || "")}</span> · ${esc(status)}</div></div>
<h1>${esc(T.h)}</h1><p class="deck">${esc(T.d)}</p>
<div class="cols">
<div>
<h2>${wk ? "Last week" : "Yesterday"} — what happened</h2><div class="c1">${clean(T.c1)}</div>
<h2>Equities</h2>${table(["", "Last", ...F.map((f) => f[1])], idx)}
<p class="small opt-mega"><b>Megacaps:</b> ${mega}${cad ? `<br><b>TSX heavyweights:</b> ${cad}` : ""}</p>
<p class="small opt-sectors">${secLine}</p>
${earn ? `<h2>Earnings &amp; company news</h2><ul class="small">${earn}</ul>` : ""}
</div>
<div>
<h2>Today's outlook</h2>${T.speak ? `<div class="speak"><b>20-second take</b>${clean(T.speak)}</div>` : ""}
${pm ? `${table([`N. American futures · ${esc(pm.asOfET.slice(11))} ET`, "Last", "Chg"], futRows("na"))}${table(["Rates, FX, commodities", "Last", "Chg"], futRows("cross"))}${overseas}` : ""}
<h2>Calendar (ET)</h2>${cal ? `<table><thead><tr><th>Time</th><th>Event</th><th class="r">Cons.</th><th class="r">Prior</th></tr></thead><tbody>${cal}</tbody></table>` : `<p class="small">No scheduled US data or major earnings.</p>`}
<h2>What to watch</h2>${clean(T.c4)}
</div></div>
<div class="cols3">
<div><h2>Rates &amp; credit</h2>${table(["", "Level", ...F.map((f) => f[1])], rates)}</div>
<div><h2>Fed funds futures</h2>${fed.length ? table(["Month", "Implied", "vs EFFR"], fed) : "<p class='small'>n/a</p>"}<p class="small">EFFR ${pm?.fed?.effr ?? "—"}% · negative = cuts priced</p></div>
<div><h2>FX &amp; commodities (1D)</h2>${table(["", "Last", "Chg"], cross)}<p class="small"><b>S&amp;P:</b> ${spxWin}</p></div>
</div>
${thesis ? `<div class="opt-thesis"><h2>Thesis log</h2><ul class="small">${thesis}</ul></div>` : ""}
<div class="foot">Closes ${esc(DATE)}: Treasury par curve; futures settlements; FRED for OAS/real/breakeven (may lag a day); pre-market as of ${esc(pm?.asOfET || "—")} ET (Yahoo Finance). Sources and full chains: web version. For information only, not investment advice.</div>
</div></div>
<script>
// 自动缩放到一页：Letter 11in − 2×0.45in 边距 = 10.1in
(function fit(){
  const page = document.querySelector("#page>.in"), H = 10.1 * 96, info = document.getElementById("fitinfo");
  const fits = () => page.scrollHeight <= H;
  let size = 10;
  for (const s of [10, 9.5, 9, 8.5, 8, 7.75, 7.5]) { document.documentElement.style.fontSize = s + "pt"; size = s; if (fits()) break; }
  const dropped = [];
  for (const sel of [".opt-why", ".opt-thesis", ".opt-sectors", ".opt-mega"]) { if (fits()) break; document.querySelectorAll(sel).forEach(e => e.style.display = "none"); dropped.push(sel.slice(5)); }
  document.body.dataset.fit = JSON.stringify({ size, dropped, fits: fits(), h: page.scrollHeight, max: H });
  if (info) info.textContent = \`font \${size}pt\${dropped.length ? ", hidden: " + dropped.join(", ") : ""}\${fits() ? "" : " — STILL OVER ONE PAGE"}\`;
})();
</script>
</body></html>`;
  mkdirSync(`${root}/print`, { recursive: true });
  writeFileSync(`${root}/print/${DATE}.html`, html);
  return `${root}/print/${DATE}.html`;
}

export async function buildPdf(DATE, { root = "." } = {}) {
  let chromium;
  // ESM import 不读 NODE_PATH；全局安装的 playwright 用 CJS require 兜底
  try { ({ chromium } = await import("playwright")); } catch { try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { chromium = null; } }
  if (!chromium) return { skipped: "playwright 未安装：只生成了 HTML（浏览器打开后 Ctrl/Cmd+P 即一页）" };
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    await p.goto(pathToFileURL(resolve(`${root}/print/${DATE}.html`)).href, { waitUntil: "load" });
    await p.emulateMedia({ media: "print" });
    await p.evaluate(() => document.fonts.ready);
    const fit = JSON.parse(await p.evaluate(() => document.body.dataset.fit || "{}"));
    const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: false });
    writeFileSync(`${root}/print/${DATE}.pdf`, pdf);
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) || []).length;
    return { pages, fit };
  } finally { await b.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DATE = process.argv[2];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE || "")) { console.error("用法: node scripts/print.mjs YYYY-MM-DD [--no-pdf]"); process.exit(2); }
  try { console.log("wrote", buildPrint(DATE)); } catch (e) { console.error(e.message); process.exit(1); }
  if (!process.argv.includes("--no-pdf")) {
    const r = await buildPdf(DATE);
    if (r.skipped) console.log(r.skipped);
    else {
      console.log(`wrote print/${DATE}.pdf: ${r.pages} page(s); font ${r.fit.size}pt${r.fit.dropped?.length ? "; hidden " + r.fit.dropped.join(",") : ""}`);
      if (r.pages !== 1) { console.error(`ERROR 打印版 ${r.pages} 页（应为 1 页）——缩短 c1/speak/c4/calendar`); process.exit(1); }
    }
  }
}
