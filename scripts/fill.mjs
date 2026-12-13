// 草稿 → 快照：drafts/<DATE>.json（含 {{token}} 与 "auto" 占位）+ data/<DATE>.json + data/<DATE>.premarket.json
//            → snapshots/<DATE>.json（v2：数字全部来自 data，writer 只写文字）
// 用法: node scripts/fill.mjs YYYY-MM-DD
//
// 草稿里可写 "auto" 的字段（推荐全部 auto，只有确有理由才手填）：
//   P.<tier>.kpi / P.<tier>.tbl / P.<tier>.labels / P.<tier>.data   以及   HEAT（整块）
// 另外 fill 总会生成：
//   AUTO —— movers（指数/等权 vs 市值/板块/超大盘/加拿大/因子/财报股）、rates & credit、盘前期货/隔夜/Fed 定价
//   FX   —— 与 fx.mjs 同源（无需再单独跑 fx.mjs）
// 任何 token 取不到值 → exit 1，不写快照。
import { readFileSync, writeFileSync, existsSync } from "fs";
import { makeResolver, fillTokens } from "./lib/tokens.mjs";
import { buildFX } from "./lib/fxblock.mjs";
import { EQUITY, UST, FRED } from "./lib/universe.mjs";
import { nextTradingDay, briefMode } from "./lib/calendar.mjs";

const DATE = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE || "")) { console.error("用法: node scripts/fill.mjs YYYY-MM-DD"); process.exit(2); }
const draftPath = `drafts/${DATE}.json`, dataPath = `data/${DATE}.json`, pmPath = `data/${DATE}.premarket.json`;
for (const f of [draftPath, dataPath]) if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(1); }
const draft = JSON.parse(readFileSync(draftPath, "utf8"));
const D = JSON.parse(readFileSync(dataPath, "utf8"));
const PM = existsSync(pmPath) ? JSON.parse(readFileSync(pmPath, "utf8")) : null;
if (!PM) console.error(`WARN ${pmPath} 不存在——Today's Outlook 的期货/隔夜/Fed 表会是空的（先跑 node scripts/premarket.mjs ${DATE}）`);
if (!D.ext) console.error(`WARN data 无 ext 块——先跑 node scripts/fetch.mjs ${DATE}（或 --ext-only）`);

const briefFor = draft.briefFor || PM?.briefFor || nextTradingDay(DATE);
const mode = briefMode(DATE, briefFor);
const comma = (n, dp = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const sg = (v, dp = 2) => (v == null ? "—" : (v > 0 ? "+" : v < 0 ? "-" : "") + Math.abs(v).toFixed(dp));
const bpS = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 100));
const FIELD = { today: "day", mtd: "mtd", qtd: "qtd", ytd: "ytd" };
const BASEKEY = { today: "prev", mtd: "mtdBase", qtd: "qtdBase", ytd: "ytdBase" };
const C = D.closes, CP = D.computed, EQ = D.ext?.equity || {}, R = D.ext?.rates || {}, M = D.ext?.macro || {};

// ---------- auto 生成器 ----------
const lvl = {
  spx: (v) => comma(v), dji: (v) => comma(v), ixic: (v) => comma(v), vix: (v) => comma(v),
  tnx: (v) => `${(+v).toFixed(2)}%`, wti: (v) => `$${comma(v)}`, brent: (v) => `$${comma(v)}`, gold: (v) => `$${comma(v)}`,
};
function tblRow(name, key, tier) {
  const c = C[key]; if (!c) return null;
  const a = c[BASEKEY[tier]], b = c.today; if (a == null || b == null) return null;
  const chg = key === "tnx" ? `${sg(bpS(b, a), 0)}bp` : `${sg((b / a - 1) * 100)}%`;
  return [name, lvl[key](a), lvl[key](b), chg];
}
const autoTbl = (tier) => [["S&P", "spx"], ["Dow", "dji"], ["Nasdaq", "ixic"], ["10Y", "tnx"], ["WTI", "wti"], ["Brent", "brent"], ["Gold", "gold"]].map(([n, k]) => tblRow(n, k, tier)).filter(Boolean);
function autoKpi(tier) {
  // 周报（周一）today 档 KPI 显示整周变动，与 "Last Week" 叙事一致；tbl/HEAT 仍是周五单日（lint 规则 12/14 按日核对）
  const wk = tier === "today" && mode === "weekly";
  const f = wk ? "wtd" : FIELD[tier], out = [], sfx = wk ? " · 1W" : "";
  const base = wk ? "wtdBase" : BASEKEY[tier];
  const pctOf = (k) => (f === "day" ? CP[k]?.dayPct : CP[k]?.[f + "Pct"]);
  for (const [n, k, short] of [["S&P", "spx", false], ["Nasdaq", "ixic", true]]) {
    const v = pctOf(k); if (v == null) continue;
    out.push([n + sfx, short ? comma(C[k].today, 0) : comma(C[k].today), `${sg(v)}%`, v >= 0 ? 1 : 0]);
  }
  const t = C.tnx; if (t) { const b = bpS(t.today, t[base]); out.push(["10Y" + sfx, `${t.today.toFixed(2)}%`, `${sg(b, 0)}bp`, b <= 0 ? 1 : 0]); }
  if (tier === "today") { const v = pctOf("vix"); if (v != null) out.push(["VIX" + sfx, comma(C.vix.today), `${sg(v)}%`, v <= 0 ? 1 : 0]); }
  else { const v = CP.brent?.[f + "Pct"]; if (v != null) out.push(["Brent", `$${comma(C.brent.today)}`, `${sg(v)}%`, v >= 0 ? 1 : 0]); }
  return out;
}
function autoSeries(tier) {
  const s = D.ext?.spxSeries || [];
  if (!s.length) return null;
  let pts;
  if (tier === "today") pts = s.slice(-21);
  else if (tier === "mtd") pts = s.filter(([d]) => d >= D.bases.mtdBase);
  else if (tier === "qtd") pts = s.filter(([d]) => d >= D.bases.qtdBase);
  else {
    const y = D.bases.ytd, q = D.bases.qtdBase;
    const pre = s.filter(([d]) => d >= y && d < q);
    const anchors = new Map();
    if (pre.length) anchors.set(pre[0][0], pre[0][1]);
    for (const qe of ["-03-31", "-06-30", "-09-30"]) { const last = pre.filter(([d]) => d <= DATE.slice(0, 4) + qe).pop(); if (last) anchors.set(last[0], last[1]); }
    const mx = pre.reduce((a, r) => (r[1] > (a?.[1] ?? -1) ? r : a), null); if (mx) anchors.set(mx[0], mx[1]);
    pts = [...[...anchors.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), ...s.filter(([d]) => d >= q)];
  }
  return { labels: pts.map(([d]) => md(d)), data: pts.map(([, v]) => v) };
}
function autoHeat(tier) {
  const f = FIELD[tier];
  const cp = (k) => (f === "day" ? CP[k]?.dayPct : CP[k]?.[f + "Pct"]);
  const eqv = (id) => EQ[id]?.[f];
  const idx = [["S&P 500", comma(C.spx.today, 0), cp("spx")], ["Dow", comma(C.dji.today, 0), cp("dji")], ["Nasdaq", comma(C.ixic.today, 0), cp("ixic")]];
  if (EQ.rut?.close) idx.push(["Russell 2K", comma(EQ.rut.close, 0), eqv("rut")]);
  if (EQ.tsx?.close) idx.push(["S&P/TSX", comma(EQ.tsx.close, 0), eqv("tsx")]);
  if (EQ.rsp?.close && EQ.spy?.close && eqv("rsp") != null && eqv("spy") != null) idx.push(["Equal-wt vs Cap-wt", "RSP − SPY", `${sg(eqv("rsp") - eqv("spy"))}pp`]);
  if (C.vix) idx.push(["VIX", comma(C.vix.today), cp("vix")]);
  const secs = EQUITY.filter((x) => x.group === "sector" && EQ[x.id]?.close != null).map((x) => [x.name, "—", eqv(x.id)]);
  const green = secs.filter((s) => s[2] > 0).length;
  const rates = UST.filter((u) => ["ust2", "ust10", "ust30"].includes(u.id) && R[u.id]?.close != null)
    .map((u) => [u.name, `${R[u.id].close.toFixed(2)}%`, `${sg(R[u.id][f], 0)}bp`]);
  const credit = FRED.filter((x) => x.id !== "effr" && M[x.id]?.close != null).map((x) => {
    const m = M[x.id], spread = /oas/.test(x.id);
    return [x.name, spread ? `${Math.round(m.close * 100)}bp${m.asOf !== DATE ? ` (${md(m.asOf)})` : ""}` : `${m.close.toFixed(2)}%${m.asOf !== DATE ? ` (${md(m.asOf)})` : ""}`, `${sg(m[f], 0)}bp`];
  });
  const com = [["Brent", `$${comma(C.brent.today)}`, cp("brent")], ["WTI", `$${comma(C.wti.today)}`, cp("wti")], ["Gold fut", `$${comma(C.gold.today, 0)}`, cp("gold")], ["DXY", comma(C.dxy.today), cp("dxy")], ["BTC", `$${(C.btc.today / 1000).toFixed(1)}k`, cp("btc")]];
  const fmt = (rows) => rows.filter((r) => r[2] != null).map(([n, l, v]) => [n, l, typeof v === "number" ? sg(v) : v]);
  const out = [{ sec: "US & Canada Indexes", items: fmt(idx) }];
  if (secs.length) out.push({ sec: `S&P Sectors (11: ${green} green)`, items: fmt(secs) });
  if (rates.length) out.push({ sec: "Bonds & Rates", items: rates });
  if (credit.length) out.push({ sec: "Credit & Inflation", items: credit });
  out.push({ sec: "Commodities / Global / Crypto", items: fmt(com) });
  return out;
}

// ---------- AUTO 块（页面 movers / rates & credit / outlook 表全部读它） ----------
function row(id, e) { return { id, name: e.name, sym: e.sym, group: e.group, ccy: e.ccy, close: e.close, day: e.day, wtd: e.wtd, mtd: e.mtd, qtd: e.qtd, ytd: e.ytd }; }
const core = (k, name) => C[k] && { id: k, name, close: C[k].today, day: CP[k]?.dayPct, wtd: CP[k]?.wtdPct, mtd: CP[k]?.mtdPct, qtd: CP[k]?.qtdPct, ytd: CP[k]?.ytdPct };
const byGroup = (g) => Object.entries(EQ).filter(([, e]) => e.group === g && !e.error).map(([id, e]) => row(id, e));
const AUTO = {
  v: 2, closeDate: DATE, briefFor, mode,
  movers: {
    index: [core("spx", "S&P 500"), core("ixic", "Nasdaq"), core("dji", "Dow"), ...byGroup("index")].filter(Boolean),
    breadth: byGroup("breadth"),
    sector: byGroup("sector"),
    mega: byGroup("mega"),
    canada: byGroup("canada"),
    factor: byGroup("factor"),
    extra: byGroup("extra"),
  },
  rates: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, { name: v.name, asOf: v.asOf, close: v.close, day: v.day, wtd: v.wtd, mtd: v.mtd, qtd: v.qtd, ytd: v.ytd }])),
  macro: Object.fromEntries(Object.entries(M).filter(([, v]) => !v.error).map(([k, v]) => [k, { name: v.name, asOf: v.asOf, close: v.close, day: v.day, wtd: v.wtd, mtd: v.mtd, qtd: v.qtd, ytd: v.ytd }])),
  credit: byGroup("credit"),
  premarket: PM ? { asOf: PM.asOf, asOfET: PM.asOfET, src: PM.src, futures: PM.futures, overnight: PM.overnight, fed: PM.fed } : null,
};

// ---------- 组装 ----------
const snap = JSON.parse(JSON.stringify(draft));
delete snap.FX;
snap.v = 2; snap.date = DATE; snap.briefFor = briefFor; snap.mode = mode;
snap.updatedAt = new Date().toISOString();
const autoNote = [];
for (const tier of ["today", "mtd", "qtd", "ytd"]) {
  const p = snap.P?.[tier]; if (!p) continue;
  if (p.kpi === "auto") { p.kpi = autoKpi(tier); autoNote.push(`${tier}.kpi`); }
  if (p.tbl === "auto") { p.tbl = autoTbl(tier); autoNote.push(`${tier}.tbl`); }
  if (p.labels === "auto" || p.data === "auto") { const s = autoSeries(tier); if (s) { p.labels = s.labels; p.data = s.data; autoNote.push(`${tier}.series`); } }
}
if (snap.HEAT === "auto") { snap.HEAT = Object.fromEntries(["today", "mtd", "qtd", "ytd"].map((t) => [t, autoHeat(t)])); autoNote.push("HEAT"); }

const resolve = makeResolver(D, PM);
const { value, errors } = fillTokens(snap, resolve);
if (errors.length) { for (const e of errors) console.error("ERROR " + e); console.error(`\n${errors.length} 个 token 未解析，未写快照`); process.exit(1); }
value.AUTO = AUTO;
const fx = buildFX(D, DATE); if (fx) value.FX = fx;
writeFileSync(`snapshots/${DATE}.json`, JSON.stringify(value, null, 1) + "\n");
const nTok = (JSON.stringify(draft).match(/\{\{/g) || []).length;
console.log(`snapshots/${DATE}.json ← ${draftPath}（${nTok} 个 token；auto: ${autoNote.join(", ") || "无"}；mode ${mode}，brief for ${briefFor}${fx ? "；FX 已注入" : ""}）`);
