// 从 review/ledger.json 派生 review/status.json（页面据此显示 Draft / Under revision 横幅）。
// reviewer 写完 ledger、fixer 置 resolved 后各跑一次：node scripts/review-status.mjs
//   pass  = 最终一轮 PASS（含 minor）；fixed = REVISE 后 resolved=true；revise = REVISE 未解决；无记录 = draft
import { readFileSync, writeFileSync } from "fs";
const L = JSON.parse(readFileSync("review/ledger.json", "utf8"));
const out = {};
for (const e of L.entries) {
  const last = e.rounds?.[e.rounds.length - 1]?.verdict || e.verdict;
  out[e.date] = e.verdict === "PASS" || (last === "PASS" && e.resolved) ? (e.verdict === "PASS" ? "pass" : "fixed") : e.resolved ? "fixed" : "revise";
}
writeFileSync("review/status.json", JSON.stringify(out, null, 1) + "\n");
const n = Object.values(out).reduce((a, v) => ((a[v] = (a[v] || 0) + 1), a), {});
console.log(`review/status.json: ${Object.keys(out).length} dates`, n);
