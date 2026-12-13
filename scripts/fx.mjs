// 把 data/<DATE>.json 的 FX 序列注入 snapshots/<DATE>.json 的 FX 块。用法: node scripts/fx.mjs YYYY-MM-DD
// FX 卡片的数字全部来自这里（页面按档切片现算涨跌/高低），writer 不手填 FX 数字。
// v2 流程里 fill.mjs 已自动注入 FX（同一个 buildFX），这个脚本只在单独修 FX 时用。
import { readFileSync, writeFileSync, existsSync } from "fs";
import { buildFX } from "./lib/fxblock.mjs";

const DATE = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE || "")) { console.error("用法: node scripts/fx.mjs YYYY-MM-DD"); process.exit(2); }
const dataPath = `data/${DATE}.json`, snapPath = `snapshots/${DATE}.json`;
for (const f of [dataPath, snapPath]) if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(1); }

const d = JSON.parse(readFileSync(dataPath, "utf8"));
const fx = buildFX(d, DATE);
if (!fx) { console.error(`${dataPath} 没有 fx 数据——先跑 node scripts/fetch.mjs ${DATE}（Yahoo 不通时 FX 卡片留空，不要手填）`); process.exit(1); }

const raw = readFileSync(snapPath, "utf8");
const snap = JSON.parse(raw);
snap.FX = fx;
const ind = (raw.match(/\n( +)"/) || [, " "])[1].length;
writeFileSync(snapPath, JSON.stringify(snap, null, ind) + (raw.endsWith("\n") ? "\n" : ""));
for (const p of snap.FX.pairs) {
  const s = p.series, last = s[s.length - 1];
  console.log(`${p.name}: ${s.length} bars ${s[0][0]}→${last[0]}  last ${last[1].toFixed(p.dp)}`);
}
console.log(`\nFX 块已写入 ${snapPath}`);
