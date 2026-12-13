// 从 review/ledger.json 派生 review/status.json（页面据此显示 Draft / Under revision 横幅）。
// reviewer 写完 ledger、fixer 置 resolved 后各跑一次：node scripts/review-status.mjs
//   pass  = 最终一轮 PASS（含 minor）；fixed = REVISE 后 resolved=true；revise = REVISE 未解决；无记录 = draft
import { readFileSync, writeFileSync, existsSync } from "fs";
import { buildPrint, buildPdf } from "./print.mjs";
const L = JSON.parse(readFileSync("review/ledger.json", "utf8"));
const out = {};
for (const e of L.entries) {
  const last = e.rounds?.[e.rounds.length - 1]?.verdict || e.verdict;
  out[e.date] = e.verdict === "PASS" || (last === "PASS" && e.resolved) ? (e.verdict === "PASS" ? "pass" : "fixed") : e.resolved ? "fixed" : "revise";
}
writeFileSync("review/status.json", JSON.stringify(out, null, 1) + "\n");
const n = Object.values(out).reduce((a, v) => ((a[v] = (a[v] || 0) + 1), a), {});
console.log(`review/status.json: ${Object.keys(out).length} dates`, n);
// 打印版页眉印着 Draft / Reviewed：复审或修复后重建最新 v2 晨报的打印版，让会前打印的是最终状态
const idx = JSON.parse(readFileSync("snapshots/index.json", "utf8"));
const last = idx[idx.length - 1];
if (existsSync(`print/${last}.html`)) {
  buildPrint(last);
  const r = await buildPdf(last);
  console.log(`print/${last} refreshed (${out[last] || "draft"})${r.skipped ? "；" + r.skipped : `，PDF ${r.pages} 页`}`);
}
