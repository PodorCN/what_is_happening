// 一页黑白讲稿（speaker sheet）：snapshots/<DATE>.json（v2）→ print/<DATE>.html（+ print/<DATE>.pdf，若本机有 playwright/Chromium）
// 用法: node scripts/print.mjs YYYY-MM-DD [--no-pdf]
// 按讲的顺序排：① Yesterday / Last week —— 口播稿（大字、数字加粗、标注约几秒）+ 指数数字条 + 个股 + 板块；
//              ② Today —— 20 秒口播 + 北美股指期货数字条 + 关键时间 + "If asked" 观察点（小字）；
//              剩余空间给 Notes 横线（会上手写）。只看股票；利率/信用/FX/商品在网页版。
// 版面：Letter 竖版、纯黑白（▲▼ 与正负号）。加载时字号 11pt→8pt 自动缩到一页。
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
  const key = wk ? "wtd" : "day";
  const status = st === "pass" || st === "fixed" ? "Reviewed" : st === "revise" ? "Under revision" : "Draft";
  // 口播稿里的数字加粗，讲的时候一眼找到
  // 只加粗"像行情数字"的：带 % / bp / pp / $、有小数点或千分位；S&P 500、Russell 2000、2027、Q4、10-Q 这类整数不加粗
  const NUM_RE = /(?<![A-Za-z0-9.])([+\-−]?(?:C?\$)?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+(?:%|bp|pp|k)?|\d+(?:%|bp|pp))(?:-\d+(?:\.\d+)?%)?)(?![A-Za-z0-9])/g;
  const boldNums = (h) => clean(h).replace(/(^|>)([^<]+)/g, (m, a, txt) => a + txt.replace(NUM_RE, "<b>$1</b>"));
  const words = (h) => String(h || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const secs = (h) => Math.round(words(h) / 2.5); // ≈150 词/分钟

  // 数字条：主值 = 日报的当日 / 周报的整周；周报附周五
  const cell = (name, last, r) => `<div class="cell"><div class="n">${esc(name)}</div><div class="v">${chg(r[key])}</div><div class="s">${last ?? ""}${wk && r.day != null ? ` · Fri ${chg(r.day)}` : ""}</div></div>`;
  const idxCells = (M.index || []).filter((r) => r.id !== "sox").map((r) => cell(r.name, num(r.close), r));
  const rsp = (M.breadth || []).find((r) => r.id === "rsp"), spy = (M.breadth || []).find((r) => r.id === "spy");
  if (rsp && spy && rsp[key] != null && spy[key] != null) idxCells.push(`<div class="cell"><div class="n">Equal-wt vs cap-wt</div><div class="v">${chg(+(rsp[key] - spy[key]).toFixed(2), "pp")}</div><div class="s">RSP − SPY</div></div>`);
  const earnIds = new Set((T.earnings || []).map((e) => e.key));
  const tkrName = Object.fromEntries((T.earnings || []).map((e) => [e.key, e.name || e.tkr]));
  const stocks = [...(M.mega || []), ...(M.canada || []), ...(M.extra || [])].filter((r) => r[key] != null);
  const movers = [...stocks.filter((r) => earnIds.has(r.id)), ...stocks.filter((r) => !earnIds.has(r.id)).sort((a, b) => Math.abs(b[key]) - Math.abs(a[key]))].slice(0, 6)
    .map((r) => `${esc(tkrName[r.id] || r.name)}${earnIds.has(r.id) ? "*" : ""} ${chg(r[key])}`).join(" &nbsp;·&nbsp; ");
  const sec = [...(M.sector || [])].filter((r) => r[key] != null).sort((a, b) => b[key] - a[key]);
  const secLine = sec.length ? `<b>Best</b> ${sec.slice(0, 3).map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ")} &nbsp;&nbsp; <b>Worst</b> ${sec.slice(-3).reverse().map((r) => `${esc(r.name)} ${chg(r[key])}`).join(" · ")}` : "";
  const futCells = (pm?.futures || []).filter((f) => !f.error && (f.group || "na") === "na").map((f) => `<div class="cell"><div class="n">${esc(f.name.replace(" fut", " futures"))}</div><div class="v">${chg(f.pct)}</div><div class="s">${num(f.last)}${f.stale ? " · no trade" : ""}</div></div>`);
  const cal = (T.calendar || []).slice(0, 4).map((c) => `<li><b>${esc(c.time)}</b> ${esc(c.event)}${c.cons && c.cons !== "—" ? ` <span class="s">(cons. ${esc(c.cons)}${c.prior && c.prior !== "—" ? `, prior ${esc(c.prior)}` : ""})</span>` : ""}</li>`).join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Morning Update ${esc(snap.briefFor)} (print)</title>
<style>
@page{size:letter;margin:.55in .6in}
*{box-sizing:border-box}
html{font-size:11pt}
body{margin:0;color:#000;background:#fff;font-family:"Source Serif 4",Georgia,"Times New Roman",serif;-webkit-print-color-adjust:economy;print-color-adjust:economy}
@media screen{body{background:#ddd;padding:20px}#page{background:#fff;margin:0 auto;padding:.55in .6in;box-shadow:0 0 8px rgba(0,0,0,.3);width:8.5in}.bar{width:8.5in;margin:0 auto 10px;font:13px sans-serif}}
@media print{.bar{display:none}}
#page>.in{width:7.3in;display:flex;flex-direction:column}
.mast{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #000;padding-bottom:3px}
.mast .nm{font-weight:700;font-size:.95rem;letter-spacing:.14em;text-transform:uppercase}
.mast .dt{font-size:.95rem;font-weight:700}
.meta{font-size:.78rem;letter-spacing:.1em;text-transform:uppercase;margin:6px 0 0}
.tone{border:1.5px solid #000;padding:0 6px;margin-right:8px;font-weight:700}
.sec{margin-top:14px}
.sh{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #000;padding-bottom:2px;margin-bottom:6px}
.sh .t{font-size:.8rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase}
.sh .t .no{display:inline-block;width:1.4em;height:1.4em;line-height:1.4em;text-align:center;border:1.5px solid #000;border-radius:50%;margin-right:6px;letter-spacing:0}
.sh .cue{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase}
.hl{font-weight:700;font-size:1.05rem;margin:0 0 4px;line-height:1.3}
.script{font-size:1.12rem;line-height:1.55}
.script p{margin:0 0 5px}
.strip{display:flex;gap:0;margin:8px 0 4px;border-top:.5px solid #000;border-bottom:.5px solid #000}
.cell{flex:1;padding:4px 6px;border-left:.5px solid #999}
.cell:first-child{border-left:none;padding-left:0}
.cell .n{font-size:.62rem;letter-spacing:.08em;text-transform:uppercase}
.cell .v{font-size:1.05rem;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.cell .s{font-size:.68rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.line{font-size:.84rem;line-height:1.45;margin:3px 0}
.s{font-size:.8em}
ul{margin:2px 0 0;padding-left:1.1em;font-size:.88rem;line-height:1.4}
li{margin-bottom:2px}
.lbl{font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;font-weight:700;margin-top:7px}
.watch li b{font-weight:700}
.notes{flex:1;margin-top:12px;border-top:1px solid #000;padding-top:2px;font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;
  background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(.32in - 1px),#bbb calc(.32in - 1px),#bbb .32in);background-position:0 .3in;background-repeat:repeat-y}
@media print{.notes{background:none}.notes .rule{border-bottom:.5px solid #999;height:.32in}}
@media screen{.notes .rule{display:none}}
.foot{font-size:.6rem;border-top:.5px solid #000;padding-top:2px;margin-top:4px}
</style></head><body>
<div class="bar">Speaker sheet · Letter · <a href="javascript:print()">Print</a> · <a href="${DATE}.pdf">PDF</a> · <a href="../?date=${DATE}">Full web version</a> · <span id="fitinfo"></span></div>
<div id="page"><div class="in">
<div class="mast"><div class="nm">Bay Street Updates · Morning Update</div><div class="dt">${esc(fmtDate(snap.briefFor, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div></div>
<div class="meta"><span class="tone">${esc(T.tone || "")}</span>${wk ? "Week to" : "Close of"} ${esc(fmtDate(DATE, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(status)}</div>

<div class="sec">
<div class="sh"><div class="t"><span class="no">1</span>${wk ? "Last week" : "Yesterday"}</div><div class="cue">~${secs(T.c1)} sec · ${words(T.c1)} words · target 40</div></div>
<p class="hl">${esc(T.h)}</p>
<div class="script">${boldNums(T.c1)}</div>
<div class="strip">${idxCells.join("")}</div>
<p class="line"><b>Stocks</b> ${movers}${earnIds.size ? ` <span class="s">(* earnings / company news)</span>` : ""}</p>
<p class="line">${secLine}</p>
</div>

<div class="sec">
<div class="sh"><div class="t"><span class="no">2</span>Today</div><div class="cue">~${secs(T.speak)} sec · ${words(T.speak)} words · target 20</div></div>
<div class="script">${T.speak ? `<p>${boldNums(T.speak).replace(/<\/?p>/g, "")}</p>` : ""}</div>
${futCells.length ? `<div class="strip">${futCells.join("")}<div class="cell"><div class="n">As of</div><div class="v">${esc(pm.asOfET ? fmtDate(pm.asOfET.slice(0, 10), { weekday: "short", month: "short", day: "numeric" }) + " · " + pm.asOfET.slice(11) : "")} ET</div><div class="s">vs prior close</div></div></div>` : ""}
${cal ? `<div class="lbl">Key times (ET)</div><ul>${cal}</ul>` : ""}
${T.c4 ? `<div class="lbl">If asked — what we're watching</div><div class="watch">${clean(T.c4)}</div>` : ""}
</div>

<div class="notes" id="notes">Notes${Array.from({ length: 30 }, () => '<div class="rule"></div>').join("")}</div>
<div class="foot">Closes as of ${esc(DATE)}; futures vs prior close (Yahoo Finance). Rates, credit, FX, commodities and sources: web version. For information only, not investment advice.</div>
</div></div>
<script>
// 一页：Letter 11in − 2×0.55in = 9.9in。先缩字号让正文放下（Notes 至少留 0.9in），剩余空间全给 Notes 横线
(function fit(){
  const page = document.querySelector("#page>.in"), notes = document.getElementById("notes"), H = 9.9 * 96, MIN_NOTES = 0.9 * 96, info = document.getElementById("fitinfo");
  notes.style.flex = "none"; notes.style.height = MIN_NOTES + "px"; notes.style.overflow = "hidden";
  const fits = () => page.scrollHeight <= H;
  let size = 11;
  for (const s of [11, 10.5, 10, 9.5, 9, 8.5, 8]) { document.documentElement.style.fontSize = s + "pt"; size = s; if (fits()) break; }
  if (!fits()) notes.style.display = "none";
  else notes.style.height = (MIN_NOTES + H - page.scrollHeight - 2) + "px";
  document.body.dataset.fit = JSON.stringify({ size, dropped: fits() ? [] : ["notes"], fits: page.scrollHeight <= H, h: page.scrollHeight, max: H });
  if (info) info.textContent = \`font \${size}pt\${page.scrollHeight <= H ? "" : " — STILL OVER ONE PAGE"}\`;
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
