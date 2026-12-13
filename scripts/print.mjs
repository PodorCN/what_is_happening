// 一页黑白打印版（只看股票）：snapshots/<DATE>.json（v2）→ print/<DATE>.html（+ print/<DATE>.pdf，若本机有 playwright/Chromium）
// 用法: node scripts/print.mjs YYYY-MM-DD [--no-pdf]
// 内容：标题与定调、Yesterday/Last week 总结、指数（含等权 vs 市值）、S&P 板块、个股（财报股优先 + 涨跌最大的超大盘/TSX 权重股）、
//      20 秒开盘口播与北美股指期货。利率/信用/FX/商品/日历只在网页版。
// 版面：Letter 竖版、0.6in 边距、纯黑白（▲▼ 与正负号）。加载时字号 11pt→8pt 自动缩到一页。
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
  const T = snap.P.today, A = snap.AUTO || {}, M = A.movers || {}, pm = A.premarket;
  const wk = snap.mode === "weekly";
  const F = wk ? [["day", "Fri"], ["wtd", "Week"]] : [["day", "Chg"]];
  const key = F[F.length - 1][0];
  const status = st === "pass" || st === "fixed" ? "Reviewed" : st === "revise" ? "Under revision" : "Draft";
  const tr = (cells) => `<tr>${cells.map((c, i) => `<td${i ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`;
  const table = (head, rows) => `<table><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;

  // 指数（含等权 − 市值加权）
  const idx = (M.index || []).map((r) => tr([esc(r.name), num(r.close), ...F.map((f) => chg(r[f[0]]))]));
  const rsp = (M.breadth || []).find((r) => r.id === "rsp"), spy = (M.breadth || []).find((r) => r.id === "spy");
  if (rsp && spy) idx.push(tr(["Equal-wt vs cap-wt", "", ...F.map((f) => (rsp[f[0]] != null && spy[f[0]] != null ? chg(+(rsp[f[0]] - spy[f[0]]).toFixed(2), "pp") : "—"))]));
  // 个股：超大盘 + TSX 权重股 + 财报/异动股，按 |涨跌| 取前 8
  const earnIds = new Set((T.earnings || []).map((e) => e.key));
  const stocks = [...(M.mega || []), ...(M.canada || []), ...(M.extra || [])].filter((r) => r[key] != null);
  const movers = [...stocks.filter((r) => earnIds.has(r.id)), ...stocks.filter((r) => !earnIds.has(r.id)).sort((a, b) => Math.abs(b[key]) - Math.abs(a[key]))].slice(0, 8)
    .map((r) => tr([`${esc(r.name)}${earnIds.has(r.id) ? " *" : ""}`, ...F.map((f) => chg(r[f[0]]))]));
  // 板块：11 个按涨跌排序
  const secs = [...(M.sector || [])].filter((r) => r[key] != null).sort((a, b) => b[key] - a[key]).map((r) => tr([esc(r.name), ...F.map((f) => chg(r[f[0]]))]));
  // 北美股指期货
  const fut = (pm?.futures || []).filter((f) => !f.error && (f.group || "na") === "na").map((f) => tr([esc(f.name.replace(" fut", " futures")), num(f.last), chg(f.pct)]));

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Equity Brief ${esc(snap.briefFor)} (print)</title>
<style>
@page{size:letter;margin:.6in}
*{box-sizing:border-box}
html{font-size:11pt}
body{margin:0;color:#000;background:#fff;font-family:"Source Serif 4",Georgia,"Times New Roman",serif;-webkit-print-color-adjust:economy;print-color-adjust:economy}
@media screen{body{background:#ddd;padding:20px}#page{background:#fff;margin:0 auto;padding:.6in;box-shadow:0 0 8px rgba(0,0,0,.3);width:8.5in}.bar{width:8.5in;margin:0 auto 10px;font:13px sans-serif}}
@media print{.bar{display:none}}
#page>.in{width:7.3in}
.mast{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #000;padding-bottom:4px}
.mast .nm{font-weight:700;font-size:1.05rem;letter-spacing:.12em;text-transform:uppercase}
.mast .dt{font-size:.9rem}
h1{font-size:1.45rem;line-height:1.2;margin:14px 0 4px}
.meta{font-size:.82rem;letter-spacing:.1em;text-transform:uppercase;margin-bottom:10px}
.meta b{border:1.5px solid #000;padding:0 6px;margin-right:8px}
h2{font-size:.75rem;letter-spacing:.16em;text-transform:uppercase;margin:16px 0 4px;padding-bottom:2px;border-bottom:1px solid #000}
.c1 p{margin:0 0 6px;font-size:1rem;line-height:1.5}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:.4in}
table{border-collapse:collapse;width:100%;font-size:.9rem;font-variant-numeric:tabular-nums}
th{font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;font-weight:400;text-align:left;padding:2px 0}
td{padding:2.5px 0;border-top:.5px solid #bbb}
.r{text-align:right;white-space:nowrap;padding-left:10px}
.speak{font-size:.95rem;line-height:1.45;margin:0 0 8px}
.note{font-size:.72rem;margin-top:3px}
.foot{margin-top:18px;font-size:.66rem;border-top:.5px solid #000;padding-top:3px}
</style></head><body>
<div class="bar">Equity one-pager · Letter · <a href="javascript:print()">Print</a> · <a href="${DATE}.pdf">PDF</a> · <a href="../?date=${DATE}">Full web version</a> · <span id="fitinfo"></span></div>
<div id="page"><div class="in">
<div class="mast"><div class="nm">Bay Street Updates · Equities</div><div class="dt">${esc(fmtDate(snap.briefFor, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div></div>
<h1>${esc(T.h)}</h1>
<div class="meta"><b>${esc(T.tone || "")}</b>${wk ? "Week to" : "Close of"} ${esc(fmtDate(DATE, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(status)}</div>
<h2>${wk ? "Last week" : "Yesterday"}</h2><div class="c1">${clean(T.c1)}</div>
<div class="cols">
<div>
<h2>Indexes</h2>${table(["", "Last", ...F.map((f) => f[1])], idx)}
<h2>S&amp;P sectors</h2>${table(["", ...F.map((f) => f[1])], secs)}
</div>
<div>
<h2>Stocks</h2>${movers.length ? table(["", ...F.map((f) => f[1])], movers) : ""}${earnIds.size ? `<div class="note">* earnings or company news</div>` : ""}
<h2>Today's open</h2>${T.speak ? `<p class="speak">${clean(T.speak).replace(/<\/?p>/g, "")}</p>` : ""}
${fut.length ? table([`Futures · ${esc((pm.asOfET || "").slice(11))} ET`, "Last", "Chg"], fut) : ""}
</div></div>
<div class="foot">Closes as of ${esc(DATE)}; futures vs prior close (Yahoo Finance). Rates, credit, FX, commodities, calendar and sources: web version. For information only, not investment advice.</div>
</div></div>
<script>
// 自动缩放到一页：Letter 11in − 2×0.6in 边距 = 9.8in
(function fit(){
  const page = document.querySelector("#page>.in"), H = 9.8 * 96, info = document.getElementById("fitinfo");
  const fits = () => page.scrollHeight <= H;
  let size = 11;
  for (const s of [11, 10.5, 10, 9.5, 9, 8.5, 8]) { document.documentElement.style.fontSize = s + "pt"; size = s; if (fits()) break; }
  document.body.dataset.fit = JSON.stringify({ size, dropped: [], fits: fits(), h: page.scrollHeight, max: H });
  if (info) info.textContent = \`font \${size}pt\${fits() ? "" : " — STILL OVER ONE PAGE"}\`;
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
