// 文案 lint：拦截"复制昨天文件"带来的过期/自相矛盾表述。用法: node scripts/lint.mjs YYYY-MM-DD
// ERROR → exit 1，禁止 commit；WARN → 逐条修掉，或在 commit body 的 `lint-ack:` 段写明为何保留（reviewer 会核对）
import { readFileSync, existsSync, readdirSync } from "fs";

import { tradingDaysBetween, briefMode, nextTradingDay } from "./lib/calendar.mjs";
const DATE = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE || "")) { console.error("用法: node scripts/lint.mjs YYYY-MM-DD"); process.exit(2); }
const load = d => JSON.parse(readFileSync(`snapshots/${d}.json`, "utf8"));
const snap = load(DATE);
const idx = JSON.parse(readFileSync("snapshots/index.json", "utf8"));
const prevDates = idx.filter(d => d < DATE).sort().reverse(); // 最近的在前
const WIN = ["mtd", "qtd", "ytd"];
const errs = [], warns = [];
const E = (where, msg) => errs.push(`${where}: ${msg}`);
const W = (where, msg) => warns.push(`${where}: ${msg}`);
const cut = (s, n = 90) => (s.length > n ? s.slice(0, n) + "…" : s);

// 窗口档的"作者文字"（不含 news——news.fact 是来源原句）
function authored(p) {
  const out = [];
  for (const k of ["h", "d", "c1", "c4"]) if (p[k]) out.push([k, p[k]]);
  (p.badges || []).forEach((b, i) => out.push([`badges.${i}`, b]));
  (p.kpi || []).forEach((r, i) => out.push([`kpi.${i}`, r.slice(0, 3).join(" ")]));
  (p.chains || []).forEach((c, i) => {
    out.push([`chains.${i}.t`, c.t || ""]);
    out.push([`chains.${i}.d`, c.d || ""]);
    (c.steps || []).forEach((s, j) => out.push([`chains.${i}.steps.${j}`, s]));
  });
  return out.map(([k, s]) => [k, String(s).replace(/<[^>]+>/g, "")]);
}
const sentences = s => s.split(/(?<=[.;:!?])\s+|\s+—\s+/);

// ---------- 1. HEAT 第二列重复涨跌幅（应为水平值或 "—"） ----------
for (const [tier, groups] of Object.entries(snap.HEAT || {}))
  for (const g of groups) for (const it of g.items)
    if (it[1] !== "—" && String(it[1]).trim() === String(it[2]).trim())
      E(`HEAT.${tier}/${g.sec}/${it[0]}`, `第二列 "${it[1]}" 与涨跌幅相同——应填水平值（点位/价格/收益率）或 "—"`);

// ---------- 1b. 每条 chain 标题必须以 ①②③④⑤ 编号（review 2026-10-29 F6）----------
for (const tier of ["today", "mtd", "qtd", "ytd"])
  (snap.P[tier]?.chains || []).forEach((c, i) => {
    const want = "①②③④⑤"[i];
    const m = String(c.t || "").match(/^([①②③④⑤])/);
    if (!m) E(`${tier}.chains.${i}.t`, `标题缺编号——应在开头写 "${want} ${String(c.t || "").slice(0, 30)}…"`);
    else if (m[1] !== want) E(`${tier}.chains.${i}.t`, `标题编号 ${m[1]} 与数组顺序不符（应为 ${want}）`);
  });

// 窗口几何：交易日列表（不含基期）
const mtd = snap.P.mtd, qtd = snap.P.qtd, ytd = snap.P.ytd;
const winDays = mtd.labels.slice(1);
const year = +DATE.slice(0, 4);
const toDate = md => { const [m, d] = md.split("/").map(Number); return new Date(Date.UTC(m > +DATE.slice(5, 7) ? year - 1 : year, m - 1, d)); };
const weekKey = dt => { const x = new Date(dt); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const nWeeks = new Set(winDays.map(l => weekKey(toDate(l)))).size;
const sessions = { mtd: mtd.labels.length - 1, qtd: qtd.labels.length - 1 };
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, "twenty-one": 21, "twenty-two": 22, "twenty-three": 23 };
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
const num = w => (/^\d+$/.test(w) ? +w : NUM[w.toLowerCase()]);

// S&P 窗口内创纪录收盘：用 ytd 序列中基期及以前的最大值作前高
const baseLbl = mtd.labels[0], bi = ytd.labels.indexOf(baseLbl);
let spxRecords = null;
if (bi >= 0) {
  let hi = Math.max(...ytd.data.slice(0, bi + 1));
  spxRecords = [];
  mtd.data.slice(1).forEach((v, i) => { if (v > hi) { hi = v; spxRecords.push(winDays[i]); } });
}

for (const tier of WIN) {
  const p = snap.P[tier];
  for (const [k, s] of authored(p)) {
    const at = `${tier}.${k}`;
    // ---------- 2. 窗口档出现当日时间词（§2.3：不复述 today） ----------
    const tw = s.match(/\b(tonight|this morning|this afternoon|overnight|at the close today)\b/i);
    if (tw) E(at, `窗口档出现当日时间词 "${tw[0]}"——属于 today 档：「${cut(s)}」`);
    else if (/\btoday\b/i.test(s)) W(at, `窗口档出现 "today"，确认不是在复述当日：「${cut(s)}」`);

    // ---------- 2b. 窗口档禁用相对时间词（next week / this week / last week） ----------
    const rw = s.match(/\b(next|this|last)\s+week\b/i);
    if (rw) E(at, `窗口档出现相对时间词 "${rw[0]}"——改用绝对日期区间（如 10/26-30）：「${cut(s)}」`);

    // ---------- 3. "N sessions" 与窗口交易日数 ----------
    if (tier !== "ytd" || /Q4|quarter|October|month/i.test(s))
      for (const m of s.matchAll(/\b(\d+|[a-z]+(?:-[a-z]+)?) sessions\b/gi)) {
        const n = num(m[1]);
        // "N sessions left / remaining / to go / until X" 描述的是剩余交易日，不是窗口长度
        if (/^[\s,;—-]*(left|remaining|to go|until|before)\b/i.test(s.slice(m.index + m[0].length))) continue;
        if (n && n >= 3 && n !== sessions.mtd && n !== sessions.qtd)
          W(at, `"${m[0]}" 与窗口交易日数不符（MTD ${sessions.mtd} / QTD ${sessions.qtd}）——是否抄自前几天未更新？`);
      }

    // ---------- 4. "week two / week-plus" 与窗口所处周次 ----------
    for (const m of s.matchAll(/\bweek[- ](one|two|three|four|five|plus)\b|\b(first|second|third|fourth|fifth) week\b|\bweek-plus\b/gi)) {
      if (/\b(in|during|since|by)\s+(the\s+)?$/i.test(s.slice(0, m.index))) continue; // "came in week one" = 特指某周，放行
      const w = m[1] ? (m[1].toLowerCase() === "plus" ? 1.5 : num(m[1])) : m[2] ? ORD[m[2].toLowerCase()] : 1.5;
      if (w < nWeeks) W(at, `"${m[0]}"：窗口已进入第 ${nWeeks} 周。若在描述当前状态，这是过期标签；若特指某一周，请写出日期区间：「${cut(s)}」`);
    }

    // ---------- 5. 创纪录收盘计数必须点名指数且与序列一致 ----------
    for (const sen of sentences(s))
      for (const m of sen.matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight)\s+record(?:-high)? closes?\b/gi)) {
        const n = num(m[1]);
        const namesOther = /Nasdaq|Dow|Russell|Stoxx|Nikkei|Kospi/i.test(sen);
        if (spxRecords && !namesOther && n !== spxRecords.length)
          W(at, `"${m[0]}"，但 S&P 序列本窗口只有 ${spxRecords.length} 次创纪录收盘（${spxRecords.join(", ") || "无"}）。若指别的指数，必须在同一子句点名：「${cut(sen)}」`);
      }
  }

  // ---------- 5b. 预期概率的"回落/被消化"必须带对照基准 ----------
  for (const [k, s] of authored(p))
    if (/odds|FedWatch|probabilit/i.test(s) && /\b(fell|faded?|eased|dropped|retreated)\b/i.test(s) && !/\b(from|vs\.?|versus|pre-\w+|before|peak)\b/i.test(s))
      W(`${tier}.${k}`, `概率"回落/被消化"没有对照基准——写明相对窗口期初或事件前的净变化（如 22% pre-CPI → 29%），不能只对比事件后峰值：「${cut(s)}」`);

  // ---------- 6. 10Y "band" 断言 vs 本档自己写的 10Y 值 ----------
  const all = authored(p).map(x => x[1]).join(" \n ");
  const band = all.match(/(\d\.\d+)\s*[-–]\s*(\d\.\d+)%\s*(?:is the band|band)/i) || all.match(/band of (\d\.\d+)\s*[-–]\s*(\d\.\d+)%/i);
  if (band) {
    const lo = +band[1], hi = +band[2];
    const vals = [];
    const r10 = (p.tbl || []).find(r => r[0] === "10Y");
    if (r10) vals.push(parseFloat(r10[1]), parseFloat(r10[2]));
    for (const m of all.matchAll(/(?:touch\w*|high of|peak\w*|nea?r(?:ed)?)\D{0,30}?(\d\.\d{2,3})%/gi)) vals.push(+m[1]);
    const out = vals.filter(v => v > 3 && v < 7 && (v < lo - 1e-9 || v > hi + 1e-9));
    if (out.length) W(`${tier}`, `断言 "${band[0]}"，但本档自己写的 10Y 值 ${[...new Set(out)].join("/")}% 落在区间外——删掉 band 说法或改写区间`);
  }
}

// ---------- 7. news 日期标签 vs 正文星期（四档） ----------
for (const tier of ["today", ...WIN]) {
  const p = snap.P[tier];
  (p.chains || []).forEach((c, i) => (c.news || []).forEach((n, j) => {
    const m = String(n.time || "").match(/^(\d{1,2})\/(\d{1,2})/);
    if (!m) return;
    const wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][toDate(`${m[1]}/${m[2]}`).getUTCDay()];
    const said = [...String(n.fact).matchAll(/\b(Monday|Tuesday|Wednesday|Thursday|Friday)\b/g)].map(x => x[1]);
    if (said.length && !said.includes(wd))
      W(`${tier}.chains.${i}.news.${j}`, `time "${n.time}" 是 ${wd}，但 fact 讲的是 ${[...new Set(said)].join("/")}——time 应标事件日期，不是文章 URL 日期`);
  }));
}

// ---------- 8. 窗口档论断连续多日基本未改（照抄昨天文件的典型症状） ----------
const norm = s => String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9%$.+-]+/g, " ").trim();
const prevSnaps = prevDates.slice(0, 8).filter(d => existsSync(`snapshots/${d}.json`)).map(load);
const STALE = { mtd: 3, qtd: 3, ytd: 6 }; // YTD 是年度叙事，变化慢，阈值放宽避免告警疲劳
const tokset = s => new Set(norm(s).split(" ").filter(w => w.length > 2));
const jacc = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };
// 只删/加一个尾巴子句也算"没改"：token Jaccard ≥ 0.75
const near = (ns, set) => { if (set.has(ns)) return true; const t = tokset(ns); for (const x of set) if (jacc(t, tokset(x)) >= 0.75) return true; return false; };
for (const tier of WIN) {
  const prevSets = prevSnaps.map(ps => new Set(authored(ps.P[tier] || {}).map(x => norm(x[1]))));
  for (const [k, s] of authored(snap.P[tier])) {
    if (!/^chains\.\d+\.(steps|d)/.test(k) || s.length < 40) continue;
    const ns = norm(s);
    let streak = 0;
    while (streak < prevSets.length && near(ns, prevSets[streak])) streak++;
    if (streak >= STALE[tier])
      W(`${tier}.${k}`, `已连续 ${streak} 份快照基本未改（最早见 ${prevDates[streak - 1]}）——用本窗口最新数据重新验证它是否仍成立，否则改写/删除：「${cut(s)}」`);
  }
}

// ---------- 9. 月=季同基期时，QTD 不得是 MTD 的复本 ----------
if (mtd.labels[0] === qtd.labels[0]) {
  // 整档词汇 Jaccard：不同基期的两档通常 <0.2，照抄改写的同基期两档 ≈0.4
  const toks = s => new Set(norm(s).split(" ").filter(w => w.length > 3));
  const whole = p => toks([p.c1, p.c4, ...p.chains.flatMap(c => [c.t, c.d, ...c.steps])].join(" "));
  const j = jacc(whole(mtd), whole(qtd));
  if (j > 0.3)
    W("qtd", `MTD 与 QTD 同基期，整档用词重合度 ${j.toFixed(2)}（>0.30）——QTD 应换视角（对比上季末、本季剩余关口），见 agent.md §2.3`);
}

// ---------- 10. 窗口档的金额/桶数必须能在 news 里找到出处 ----------
const factNums = new Set();
for (const ps of [snap, ...prevSnaps]) for (const t of ["today", ...WIN]) for (const c of ps.P[t]?.chains || []) for (const n of c.news || [])
  for (const m of String(n.fact).matchAll(/\$?(\d+(?:\.\d+)?)\s?(billion|bn|B|million barrels|M barrels)\b/g)) factNums.add(m[1]);
for (const tier of WIN) for (const [k, s] of authored(snap.P[tier])) {
  if (!k.startsWith("chains")) continue;
  for (const m of s.matchAll(/\$(\d+(?:\.\d+)?)\s?(?:B|bn|billion)\b|(\d+(?:\.\d+)?)M\+? barrels/g)) {
    const v = m[1] || m[2];
    if (!factNums.has(v)) W(`${tier}.${k}`, `"${m[0]}" 在本快照及前 ${prevSnaps.length} 份快照的 news[] 里都找不到出处——补来源 news 或删掉`);
  }
}

// ---------- 11. FX 块：必须是当天 fx.mjs 注入的，不能是复制昨天文件带过来的 ----------
const dataFx = existsSync(`data/${DATE}.json`) ? JSON.parse(readFileSync(`data/${DATE}.json`, "utf8")).fx : null;
const FX = snap.FX;
if (dataFx && Object.keys(dataFx.pairs || {}).length && !FX) E("FX", `data/${DATE}.json 有 FX 数据但快照没有 FX 块——跑 node scripts/fx.mjs ${DATE}`);
if (FX) {
  if (FX.asOf !== DATE) E("FX", `FX.asOf=${FX.asOf} ≠ ${DATE}——FX 块是从前一天文件复制来的，重跑 node scripts/fx.mjs ${DATE}`);
  // FX 基期标签必须是真实 bar 日（review 2026-11-03 F8：10/31 是周六，五个货币对都没有该 bar）
  for (const [tier, b] of Object.entries(FX.bases || {})) for (const p of FX.pairs || []) {
    if (!p.series.some(([d]) => d === b))
      E(`FX.bases.${tier}`, `${b} 不是 ${p.id} 的 bar 日——基期取上月/上季最后一个交易日，不要用日历月末`);
  }
  for (const p of FX.pairs || []) {
    const last = p.series[p.series.length - 1];
    if (last[0] !== DATE) E(`FX.${p.id}`, `序列最后一根是 ${last[0]}，不是 ${DATE}`);
    const dp = dataFx?.pairs?.[p.id];
    if (dp) { const dl = dp.series[dp.series.length - 1][1]; if (Math.abs(dl - last[1]) > Math.abs(dl) * 1e-6) E(`FX.${p.id}`, `快照末值 ${last[1]} ≠ data 末值 ${dl}——重跑 fx.mjs`); }
  }
  // 文中引用的货币对涨跌幅 vs FX 序列现算（today = 日环比；其余档 = 相对基期）
  const pctOf = (p, tier) => {
    const s = p.series, last = s[s.length - 1][1];
    let ref = s[s.length - 2]?.[1];
    if (tier !== "today") { const b = FX.bases[tier]; for (const [d, c] of s) if (d <= b) ref = c; }
    return (last / ref - 1) * 100;
  };
  for (const tier of ["today", ...WIN]) for (const [k, s] of authored(snap.P[tier] || {})) for (const p of FX.pairs) {
    const nm = p.name.replace("/", "\\/?");
    for (const m of s.matchAll(new RegExp(`\\b${nm}\\b[^.;%]{0,40}?([+−-]?\\d+(?:\\.\\d+)?)%`, "gi"))) {
      const v = parseFloat(m[1].replace("−", "-")), calc = pctOf(p, tier);
      if (Math.abs(Math.abs(v) - Math.abs(calc)) > 0.06 || (Math.sign(v) && /^[+−-]/.test(m[1]) && Math.sign(v) !== Math.sign(calc)))
        W(`${tier}.${k}`, `"${m[0]}" 与 FX 序列现算 ${calc >= 0 ? "+" : ""}${calc.toFixed(2)}%（${tier === "today" ? "日环比" : "相对 " + FX.bases[tier]}）不符`);
    }
  }
}

// ---------- 12. data 的日环比必须齐全；HEAT today 必须等于 data 当日涨跌（review 2026-10-26 F2/F3）----------
const DATA = existsSync(`data/${DATE}.json`) ? JSON.parse(readFileSync(`data/${DATE}.json`, "utf8")) : null;
if (DATA) {
  for (const k of ["spx", "dji", "ixic", "vix", "wti", "brent", "gold", "btc", "dxy"]) {
    if (DATA.closes?.[k] && DATA.computed?.[k]?.dayPct == null)
      E(`data.${k}`, `computed.dayPct=null（缺 prev）——取数失败，重拉或按 agent.md §4 manual 流程补齐后再写快照`);
  }
  if (DATA.closes?.tnx && DATA.computed?.tnx?.dayPct == null)
    W("data.tnx", `computed.dayPct=null（缺 prev）——10Y 日变动无法从 data 复核，tbl 的 bp 行另按 Treasury 核对`);
  const HEATMAP = { "S&P 500": "spx", "Dow": "dji", "Nasdaq": "ixic", "VIX": "vix", Brent: "brent", WTI: "wti", "Gold fut": "gold", DXY: "dxy", BTC: "btc" };
  for (const g of snap.HEAT?.today || []) for (const it of g.items || []) {
    const key = HEATMAP[String(it[0]).trim()];
    if (!key) continue;
    const v = DATA.computed?.[key]?.dayPct;
    const shown = parseFloat(String(it[2]).replace("−", "-"));
    if (v == null || !isFinite(shown) || /bp/i.test(String(it[2]))) continue;
    if (Math.abs(shown - v) > 0.06)
      E(`HEAT.today/${it[0]}`, `涨跌幅 ${it[2]} ≠ data 日环比 ${v > 0 ? "+" : ""}${v}%——同一数字只留 data 现值，c1/链文/HEAT 同步改`);
  }

  // 标题「N% Barrel」只指 Brent YTD（review 2026-11-03 F1：写成 49%，那是 XLE 的 YTD）
  const barrel = String(snap.P?.ytd?.h || "").match(/(\d+)%\s*Barrel/i);
  if (barrel && DATA.computed?.brent?.ytdPct != null) {
    const want = Math.round(Math.abs(DATA.computed.brent.ytdPct));
    if (Math.abs(Number(barrel[1]) - want) > 1)
      E("P.ytd.h", `标题「${barrel[1]}% Barrel」≠ Brent YTD ${DATA.computed.brent.ytdPct}%——Barrel 取 Brent，不是能源板块 ETF`);
  }

  // ---------- 13. 基线跨日漂移/回退（review 2026-10-28 F6：WTI 90.42 是 Nov 前月、88.42 才是 Dec）----------
  const dataFiles = readdirSync("data").filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  const prevDataFile = dataFiles.filter(f => f < `${DATE}.json`).pop();
  if (prevDataFile) {
    const PD = JSON.parse(readFileSync(`data/${prevDataFile}`, "utf8"));
    const earlier = dataFiles.filter(f => f < prevDataFile).slice(-30)
      .map(f => { try { return JSON.parse(readFileSync(`data/${f}`, "utf8")); } catch { return null; } })
      .filter(Boolean);
    for (const sym of Object.keys(DATA.closes || {})) {
      const a = DATA.closes[sym], b = PD.closes?.[sym];
      if (!a || !b) continue;
      for (const f of ["mtdBase", "qtdBase", "ytdBase"]) {
        if (a[f] == null || b[f] == null) continue;
        if (Math.abs(a[f] - b[f]) <= Math.abs(b[f]) * 1e-6) continue;
        const reverted = earlier.some(pd => pd.closes?.[sym] && pd.closes[sym][f] != null &&
          Math.abs(pd.closes[sym][f] - a[f]) <= Math.abs(a[f]) * 1e-6);
        const msg = `${sym}.${f} ${b[f]} -> ${a[f]}（vs ${prevDataFile}）`;
        if (reverted)
          E(`data.${sym}`, `基线回退到更早文件用过的值：${msg}——先按合约代码判错侧（CLZ26=Dec vs CL=F=前月；BZZ26 vs BZ=F），禁止把上一合约的基期价当本期`);
        else
          W(`data.${sym}`, `基线变更：${msg}——若是换月/换期，把合约口径写进 foot 并用同合约序列重算`);
      }
    }
  }
}

// ---------- 14. today 档 tbl 期初/期末必须等于 data 的 prev/today，且行内 % 自洽（review 2026-10-30 F1）----------
const TBLMAP = { "S&P": "spx", Dow: "dji", Nasdaq: "ixic", "10Y": "tnx", WTI: "wti", Gold: "gold", Brent: "brent", VIX: "vix" };
const numOf = s => parseFloat(String(s).replace(/[,$%+]/g, "").replace("−", "-"));
if (DATA) for (const r of snap.P.today?.tbl || []) {
  const sym = TBLMAP[String(r[0]).trim()];
  const c = sym && DATA.closes?.[sym];
  if (!c) continue;
  const open = numOf(r[1]), close = numOf(r[2]);
  if (c.prev != null && isFinite(open) && Math.abs(open - c.prev) > Math.abs(c.prev) * 2e-4)
    E(`today.tbl/${r[0]}`, `期初 ${r[1]} ≠ data prev ${c.prev}——today 档期初必须是上一交易日定稿收盘（closes.${sym}.prev），不能沿用昨日文件的期初`);
  if (c.today != null && isFinite(close) && Math.abs(close - c.today) > Math.abs(c.today) * 2e-4)
    E(`today.tbl/${r[0]}`, `期末 ${r[2]} ≠ data today ${c.today}`);
  const shown = String(r[3] || "");
  if (!isFinite(open) || !isFinite(close) || !open) continue;
  if (/bp/i.test(shown)) {
    const bp = Math.round((close - open) * 100);
    const was = parseInt(shown.replace(/[^-\d]/g, ""), 10);
    if (isFinite(was) && bp !== was) E(`today.tbl/${r[0]}`, `行内 ${shown} ≠ 期末−期初 ${bp}bp`);
  } else {
    const pct = (close / open - 1) * 100;
    const was = numOf(shown);
    if (isFinite(was) && Math.abs(pct - was) > 0.02) E(`today.tbl/${r[0]}`, `行内 ${shown} ≠ 期末/期初−1 ${pct.toFixed(2)}%`);
  }
}

// ---------- 15. news.fact「closed at $A, (up|down) B% from … $C」价格与百分比必须自洽（review 2026-11-04 F2）----------
const CLOSE_RE = /^([A-Z][^.$]{0,80}?)\sclosed at \$([\d,]+(?:\.\d+)?),\s(up|down)\s([\d.]+)%\sfrom\s(?:its\s[\d/]+\sclose of\s)?\$([\d,]+(?:\.\d+)?)/;
for (const tier of ["today", ...WIN])
  for (const [ci, c] of (snap.P[tier]?.chains || []).entries())
    for (const [ni, n] of (c.news || []).entries()) {
      const m = String(n.fact || "").match(CLOSE_RE);
      if (!m) continue;
      const a = parseFloat(m[2].replace(/,/g, "")), b = parseFloat(m[5].replace(/,/g, "")), shown = parseFloat(m[4]);
      if (!a || !b) continue;
      const pct = Math.abs((a / b - 1) * 100);
      if (Math.abs(pct - shown) > 0.06)
        E(`${tier}.chains.${ci}.news.${ni}`, `「closed at $${m[2]} … ${m[3]} ${m[4]}% from $${m[5]}」自相矛盾：$${m[2]}/$${m[5]}−1 = ${pct.toFixed(2)}%——改百分比时必须同时用当日收盘重写价格与基期价`);
    }

// ---------- 16. HEAT 四档的 Brent/WTI/Gold/DXY/BTC 必须等于 data 同档 computed（review 2026-11-06 F2/F7）----------
if (DATA) {
  const HFIELD = { today: "dayPct", mtd: "mtdPct", qtd: "qtdPct", ytd: "ytdPct" };
  const HMAP = { Brent: "brent", WTI: "wti", "Gold fut": "gold", DXY: "dxy", BTC: "btc" };
  for (const [tier, field] of Object.entries(HFIELD)) {
    for (const g of snap.HEAT?.[tier] || []) for (const it of g.items || []) {
      const key = HMAP[String(it[0]).trim()];
      if (!key) continue;
      const v = DATA.computed?.[key]?.[field];
      const shown = parseFloat(String(it[2]).replace("−", "-"));
      if (v == null || !isFinite(shown)) continue;
      if (Math.abs(shown - v) > 0.06)
        E(`HEAT.${tier}/${it[0]}`, `${it[2]} ≠ data ${field} ${v}%——四档 HEAT 的价格与涨跌幅必须同源于 data（基期/合约错一天即报）`);
    }
  }
}

// ---------- 17. Brent QTD 换月回补字段必须完整（review 2026-11-09 F7）----------
if (DATA?.closes?.brent) {
  const b = DATA.closes.brent;
  if (b.qtdBaseRaw == null)
    E("data.closes.brent", `缺 qtdBaseRaw（应为 98.03）——无法复核 QTD 换月回补`);
  if (b.qtdBaseNote == null || !String(b.qtdBaseNote).trim())
    E("data.closes.brent", `缺 qtdBaseNote——应写 "roll-adjusted: Dec 98.03 x 113.43/117.64 …"`);
}

// ---------- 18. 窗口档「跌幅已收复 / fully recovered / rout is repaired」必须与序列端点自洽（review 2026-11-11 F1、2026-11-12 F2）----------
const RECOVER_RE = /\b(?:is|was|has been|had been)\s+(?:now\s+)?(?:fully\s+|completely\s+)?repaired\b|\bfully recovered\b|\bundid the [^.]{0,18}rout\b/i;
for (const tier of WIN) {
  const p = snap.P[tier];
  const series = (p.labels || []).map((l, i) => [l, p.data?.[i]]).filter(x => typeof x[1] === "number");
  if (series.length < 3) continue;
  let worst = { pct: 0, i: -1 };
  for (let i = 1; i < series.length; i++) {
    const pct = (series[i][1] / series[i - 1][1] - 1) * 100;
    if (pct < worst.pct) worst = { pct, i };
  }
  if (worst.i < 1) continue;
  const last = series[series.length - 1][1], before = series[worst.i - 1][1];
  const gap = (last / before - 1) * 100;
  for (const [k, s] of authored(p)) {
    if (!RECOVER_RE.test(s)) continue;
    W(`${tier}.${k}`, `「跌幅已收复」类断言：本档最大单日跌幅 ${worst.pct.toFixed(2)}%（${series[worst.i][0]}，前收 ${before}），期末 ${last} = ${gap >= 0 ? "+" : ""}${gap.toFixed(2)}% —— 未回正只能写 "the rout's hit to the month has been erased … still ${Math.abs(gap).toFixed(2)}% below its X close"`);
  }
}

// ---------- 19. 「most/highest/lowest since <月份>」必须在该档 news 里能找到该月份（review 2026-11-12 F3）----------
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SINCE_SRC = `\\b(?:most|highest|lowest|biggest|largest|fastest|smallest|fewest|strongest|weakest)\\b[^.]{0,40}\\bsince\\s+(${MONTHS.join("|")})\\b`;
for (const tier of ["today", ...WIN]) {
  const p = snap.P[tier];
  const allFacts = (p.chains || []).flatMap(c => (c.news || []).map(n => String(n.fact || ""))).join(" \n ");
  for (const [ci, c] of (p.chains || []).entries()) {
    const facts = (c.news || []).map(n => String(n.fact || "")).join(" \n ");
    for (const txt of [c.t || "", c.d || "", ...(c.steps || [])].map(s => String(s).replace(/<[^>]+>/g, ""))) {
      for (const m of txt.matchAll(new RegExp(SINCE_SRC, "g")))
        if (!new RegExp(m[1], "i").test(facts))
          W(`${tier}.chains.${ci}`, `「${cut(m[0], 60)}」——该链 news 里没有 "${m[1]}"，比较级无出处；改用 news 内的可比基准或补含该月份的静态来源`);
    }
  }
  for (const k of ["h", "d", "c1", "c4"]) {
    for (const m of String(p[k] || "").replace(/<[^>]+>/g, "").matchAll(new RegExp(SINCE_SRC, "g")))
      if (!new RegExp(m[1], "i").test(allFacts))
        W(`${tier}.${k}`, `「${cut(m[0], 60)}」——该档 news 里没有 "${m[1]}"，比较级无出处；改用 news 内的可比基准或补含该月份的静态来源`);
  }
}

// ---------- 19b. 「worst/best … since <年份>」必须在该档 news 里能找到该年份（review 2026-11-30 F2）----------
const SINCE_YEAR = /\b(?:worst|best|most|highest|lowest|biggest|largest|fastest|smallest|fewest|strongest|weakest)\b[^.]{0,50}\bsince\s+(20\d{2})\b/g;
for (const tier of ["today", ...WIN]) {
  const p = snap.P[tier];
  if (!p) continue;
  const allFacts = (p.chains || []).flatMap(c => (c.news || []).map(n => String(n.fact || ""))).join(" \n ");
  for (const k of ["h", "d", "c1", "c4"]) {
    for (const m of String(p[k] || "").replace(/<[^>]+>/g, "").matchAll(new RegExp(SINCE_YEAR, "g")))
      if (!allFacts.includes(m[1]))
        W(`${tier}.${k}`, `「${cut(m[0], 60)}」——该档 news 里没有 "${m[1]}"，年份比较级无出处；换挂页内含该年份的静态来源或删掉比较级`);
  }
  for (const [ci, c] of (p.chains || []).entries()) {
    const facts = (c.news || []).map(n => String(n.fact || "")).join(" \n ");
    for (const txt of [c.t || "", c.d || "", ...(c.steps || [])].map(s => String(s).replace(/<[^>]+>/g, "")))
      for (const m of txt.matchAll(new RegExp(SINCE_YEAR, "g")))
        if (!facts.includes(m[1]))
          W(`${tier}.chains.${ci}`, `「${cut(m[0], 60)}」——该链 news 里没有 "${m[1]}"，年份比较级无出处；换挂页内含该年份的静态来源或删掉比较级`);
  }
}

// ---------- 20. 文中 2s10s 水平必须等于 HEAT 的 10Y − 2Y（review 2026-11-13 F3）----------
for (const tier of ["today", ...WIN]) {
  const lvl = {};
  for (const g of snap.HEAT?.[tier] || []) for (const it of g.items || []) {
    const name = String(it[0]).trim();
    if (name === "10Y" || name === "2Y") {
      const v = parseFloat(String(it[1]).replace("%", ""));
      if (isFinite(v)) lvl[name] = v;
    }
  }
  if (lvl["10Y"] == null || lvl["2Y"] == null) continue;
  const spread = Math.round((lvl["10Y"] - lvl["2Y"]) * 100);
  for (const [k, txt] of authored(snap.P[tier])) {
    for (const m of txt.matchAll(/2s10s[^.;]{0,60}?\+\s*(\d+)\s*bp/g)) {
      if (parseInt(m[1], 10) !== spread)
        E(`${tier}.${k}`, `2s10s 写作 +${m[1]}bp，但 HEAT ${lvl["10Y"]}% − ${lvl["2Y"]}% = ${spread >= 0 ? "+" : ""}${spread}bp——曲线水平与四档利率必须同源；改任一端后重算 2s10s 水平与 flatten/steepen bp`);
    }
  }
  // 2Y 的「Nbp lower/higher」= 该档净变动，必须等于该档 HEAT 的 2Y bp（本周变动用 "this week"，不在本规则内）
  let bp2 = null;
  for (const g of snap.HEAT?.[tier] || []) for (const it of g.items || []) {
    if (String(it[0]).trim() !== "2Y") continue;
    const m = String(it[2]).match(/^([+\-−]?\d+)\s*bp$/);
    if (m) bp2 = Math.abs(parseInt(m[1].replace("−", "-"), 10));
  }
  if (bp2 == null) continue;
  for (const [k, txt] of authored(snap.P[tier])) {
    for (const m of txt.matchAll(/2Y[^.;]{0,44}?(\d+)\s*bp\s+(?:lower|higher)/g)) {
      if (Math.abs(parseInt(m[1], 10)) !== bp2)
        E(`${tier}.${k}`, `该档 2Y 写作 ${m[1]}bp lower/higher，但 HEAT 同档 2Y 是 ${bp2}bp——2Y 改值后必须同步 c1/c4/d 与每条链的净变动表述`);
    }
  }
}

// ---------- 21. 单标的 Yahoo 页不得背书第二个标的（review 2026-10-29 / 2026-11-23 F5）----------
const YQ = /finance\.yahoo\.com\/quote\/([^/]+)\/history/;
const ETF_CODES = ["XLE", "XLF", "XLRE", "XLB", "XLI", "XLK", "XLY", "XLP", "XLV", "XLU", "XLC", "SPY", "RSP", "ANT", "CRWD", "NVDA", "MSFT", "AAPL", "AMZN", "GOOGL", "META", "TSLA", "MU", "DELL", "AMD", "SOXX", "DRAM"];
const INDEX_NAMES = { "^GSPC": "S&P 500", "^IXIC": "Nasdaq", "^DJI": "Dow", "^RUT": "Russell 2000", "^VIX": "VIX", "^SOX": "PHLX Semiconductor Index" };
for (const tier of ["today", ...WIN])
  for (const [ci, c] of (snap.P[tier]?.chains || []).entries())
    for (const [ni, n] of (c.news || []).entries()) {
      const m = String(n.u || "").match(YQ);
      if (!m) continue;
      let sym; try { sym = decodeURIComponent(m[1]).toUpperCase(); } catch { sym = m[1].toUpperCase(); }
      if (!/^\^?[A-Z.]+$/.test(sym)) continue;
      const fact = String(n.fact || "");
      const others = ETF_CODES.filter(t => t !== sym && new RegExp(`\\b${t}\\b`).test(fact));
      if (others.length)
        W(`${tier}.chains.${ci}.news.${ni}`, `Yahoo 单标的页 ${m[1]} 的 fact 还写了 ${others.join("/")} 的数字——一条 fact 只背书 URL 里的 symbol，并列标的拆成多条 news`);
      const alsoIndex = Object.entries(INDEX_NAMES).filter(([k, name]) => {
        if (k === sym) return false;
        return new RegExp(`\\b${name}\\b(?!\\s+(?:ETF|index|Index|Composite))[^.;]{0,40}?\\d`, "i").test(fact);
      }).map(([, name]) => name);
      if (alsoIndex.length)
        W(`${tier}.chains.${ci}.news.${ni}`, `Yahoo 单标的页 ${m[1]} 的 fact 还写了 ${alsoIndex.join("/")}——指数各挂自己的 /quote/<SYM>/history，或拆条`);
    }

// ---------- 22. 链内板块数字必须有同板块 ETF close fact（review 2026-11-12 / 2026-11-23 F6）----------
const SECTOR_ETF = [["technology", "XLK"], ["tech", "XLK"], ["energy", "XLE"], ["staples", "XLP"], ["consumer discretionary", "XLY"], ["industrials", "XLI"], ["real estate", "XLRE"], ["health", "XLV"], ["utilities", "XLU"], ["financials", "XLF"], ["materials", "XLB"], ["communications", "XLC"], ["comms", "XLC"]];
for (const tier of ["today", ...WIN])
  for (const [ci, c] of (snap.P[tier]?.chains || []).entries()) {
    const steps = (c.steps || []).join(" ");
    const facts = (c.news || []).map(n => String(n.fact || "")).join(" ");
    const missing = new Set();
    for (const [name, etf] of SECTOR_ETF) {
      if (!new RegExp(`\\b${name}\\b[^.;]{0,50}?[+\\-−]?\\d`, "i").test(steps)) continue;
      if (!new RegExp(`\\b${etf}\\b`).test(facts)) missing.add(`${name}→${etf}`);
    }
    if (missing.size)
      W(`${tier}.chains.${ci}`, `step 写了 ${[...missing].join("、")} 的数字，但本链 news 没有对应 ETF close fact——把 fact 移到本链或补一条`);
  }

// ---------- 22b. 档级 c1/c4 点名的板块数字必须在该档 news 有同板块 ETF close fact（review 2026-11-30 F7）----------
for (const tier of ["today", ...WIN]) {
  const p = snap.P[tier];
  if (!p) continue;
  const facts = (p.chains || []).flatMap(c => (c.news || []).map(n => String(n.fact || ""))).join(" ");
  const missing = new Set();
  for (const k of ["c1", "c4"]) {
    const txt = String(p[k] || "").replace(/<[^>]+>/g, " ");
    for (const [name, etf] of SECTOR_ETF) {
      if (!new RegExp(`\\b${name}\\b[^.;]{0,50}?[+\\-−]?\\d`, "i").test(txt)) continue;
      if (!new RegExp(`\\b${etf}\\b`).test(facts)) missing.add(`${name}→${etf}`);
    }
  }
  if (missing.size)
    W(`${tier}.c1/c4`, `c1/c4 点名 ${[...missing].join("、")} 的数字，但该档 news 没有对应 ETF close fact——补同板块 Yahoo close fact 或删掉该板块数字`);
}

// ---------- 23. Treasury CSV 路径年份必须与 fact 年份一致（review 2026-11-23 F11 / 2026-11-24 F4）----------
const TR_URL = /daily-treasury-rates\.csv\/(\d{4})\/all\?[^"]*field_tdr_date_value=(\d{4})/;
for (const tier of ["today", ...WIN])
  for (const [ci, c] of (snap.P[tier]?.chains || []).entries())
    for (const [ni, n] of (c.news || []).entries()) {
      const m = String(n.u || "").match(TR_URL);
      if (!m) continue;
      if (m[1] !== m[2])
        E(`${tier}.chains.${ci}.news.${ni}`, `Treasury CSV 路径年份 ${m[1]} ≠ field_tdr_date_value=${m[2]}——两者必须同为该 fact 的年份`);
      const yrs = new Set();
      for (const y of String(n.fact || "").matchAll(/\b(20\d{2})\b/g)) yrs.add(y[1]);
      for (const y of String(n.fact || "").matchAll(/\b\d{1,2}\/\d{1,2}\/(\d{2})\b/g)) yrs.add("20" + y[1]);
      if (yrs.size === 1 && !yrs.has(m[1]))
        E(`${tier}.chains.${ci}.news.${ni}`, `fact 年份 ${[...yrs][0]} 与 URL 路径年份 ${m[1]} 不符——跨年锚点（12/31/2025）挂 /2025/ CSV`);
    }

// ---------- 24. 「N points better/worse than the index」同句不得再列第二个基准（review 2026-11-27 F4；2026-11-23 同型）
const spxPctOf = tier => {
  const r = (snap.P[tier]?.tbl || []).find(x => String(x[0]).trim() === "S&P");
  if (!r) return null;
  const o = numOf(r[1]), c = numOf(r[2]);
  return isFinite(o) && isFinite(c) && o ? (c / o - 1) * 100 : null;
};
for (const tier of ["today", ...WIN]) {
  const spx = spxPctOf(tier);
  if (spx == null) continue;
  for (const [k, txt] of authored(snap.P[tier])) {
    for (const sen of sentences(txt)) {
      const m = sen.match(/(\d+(?:\.\d+)?)\s+points?\s+(better|worse)\s+than\s+(?:the\s+index|the\s+S&P(?:\s+500)?)/i);
      if (!m) continue;
      const named = [...sen.matchAll(/\b(SPY|RSP|Russell 2000|Dow|Nasdaq)\b[^.%;]{0,24}?([+\-−]?\d+(?:\.\d+)?)%/gi)].map(x => x[1].toLowerCase());
      const uniq = [...new Set(named)];
      if (uniq.length < 2) continue; // 只有一个基准（句首主语）时 "the index" 无歧义
      W(`${tier}.${k}`, `同句既写 ${uniq.join("/")} 的百分比又写「${m[1]} points ${m[2]} than the index」——「the index」= S&P ${spx >= 0 ? "+" : ""}${spx.toFixed(2)}%，两个基准不可混用；改成「N points ${m[2]} than SPY」或「than the S&P 500」并只留那一个基准：「${cut(sen)}」`);
    }
  }
}

// ---------- 25. 「rose X% off a Y% drawdown」把当日涨幅与一周前的回撤幅度并置（review 2026-11-27 F1）
const MIXED_DD = /\b(?:rose|gained|advanced|added|rebounded|rallied)\s+(\d+(?:\.\d+)?)%\s+(?:off|from|out\s+of)\s+(?:a|its|the)\s+(\d+(?:\.\d+)?)%\s+drawdown/i;
for (const tier of ["today", ...WIN]) for (const [k, txt] of authored(snap.P[tier])) for (const sen of sentences(txt)) {
  const m = sen.match(MIXED_DD);
  if (m) W(`${tier}.${k}`, `「${cut(m[0], 60)}」把当日涨幅 ${m[1]}% 与回撤幅度 ${m[2]}% 并置：${m[1]}% 的分母是前一交易日收盘，必须在同句写明基期价，回撤另起一句「the rebound from the low is +x%, still y% below the record」：「${cut(sen)}」`);
}


// ======================= v2 早报规则（snap.v >= 2）+ 交易日完整性 =======================
// ---------- 26. 占位符必须全部解析（fill.mjs 的产物里不得残留 {{…}}）----------
{
  const left = JSON.stringify(snap.P || {}).match(/\{\{[^}]*\}\}/g);
  if (left) E("P", `残留 ${left.length} 个未解析占位符（如 ${left[0]}）——快照必须由 node scripts/fill.mjs ${DATE} 生成，不要手改 snapshots/`);
}
// ---------- 31. 交易日完整性：每个 NYSE 交易日都要有快照，已发布的日子都要有 review 记录 ----------
{
  const gapsFile = existsSync("review/known-gaps.json") ? JSON.parse(readFileSync("review/known-gaps.json", "utf8")) : { gaps: {}, unreviewed: {} };
  const have = new Set(idx);
  for (const d of tradingDaysBetween(idx[0], DATE))
    if (!have.has(d) && !gapsFile.gaps?.[d])
      E("snapshots/index.json", `交易日 ${d} 没有快照——先补写；确实无法补，才在 review/known-gaps.json 写明原因`);
  if (!have.has(DATE)) E("snapshots/index.json", `${DATE} 不在 index.json`);
  if (existsSync("review/ledger.json")) {
    const reviewed = new Set(JSON.parse(readFileSync("review/ledger.json", "utf8")).entries.map(e => e.date));
    for (const d of idx.filter(d => d < DATE))
      if (!reviewed.has(d) && !gapsFile.unreviewed?.[d]) W("review/ledger.json", `${d} 已发布但没有 review 记录`);
  }
}
if (snap.v >= 2) {
  const T = snap.P.today, A = snap.AUTO || {};
  const plain = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  // ---------- 27. 早报元数据 ----------
  if (!["risk-on", "risk-off", "mixed"].includes(T.tone)) E("today.tone", `必须是 risk-on / risk-off / mixed（现为 ${T.tone}）`);
  const wantMode = briefMode(DATE, snap.briefFor || nextTradingDay(DATE));
  if (snap.mode !== wantMode) E("mode", `briefFor ${snap.briefFor} 对应 ${wantMode}（周一/周首交易日 = weekly），快照写的是 ${snap.mode}`);
  if (snap.briefFor !== nextTradingDay(DATE)) W("briefFor", `${snap.briefFor} ≠ ${DATE} 的下一交易日 ${nextTradingDay(DATE)}`);
  // ---------- 28. Yesterday = 40 秒口播（≈150 词/分钟 → ~100 词；WRITING.md §1）----------
  const words = plain(T.c1).split(" ").filter(w => /[A-Za-z0-9]/.test(w)).length;
  const [lo, hi] = snap.mode === "weekly" ? [90, 115] : [90, 110];
  if (words > 140) E("today.c1", `${words} 词 ≈ ${Math.round(words / 2.5)} 秒，远超 40 秒——按 WRITING.md §3 的删减顺序砍到 ${lo}-${hi} 词`);
  else if (words < lo || words > hi) W("today.c1", `${words} 词 ≈ ${Math.round(words / 2.5)} 秒，40 秒口播建议 ${lo}-${hi} 词（平淡日可更短，写 lint-ack）`);
  // ---------- 29. What Happened 必须覆盖：基调、TSX、显著的等权/市值分化、超大盘大幅异动 ----------
  const c1 = plain(T.c1), key = snap.mode === "weekly" ? "wtd" : "day";
  if (!/risk[- ]?(on|off)|risk appetite|defensive|mixed/i.test(c1)) W("today.c1", "没有点明 risk-on / risk-off 基调");
  if (!/TSX/.test(c1)) W("today.c1", "没有提 TSX（Bay Street 读者）");
  const M = A.movers || {};
  const rsp = (M.breadth || []).find(r => r.id === "rsp"), spy = (M.breadth || []).find(r => r.id === "spy");
  if (rsp && spy && rsp[key] != null && spy[key] != null && Math.abs(rsp[key] - spy[key]) >= 0.5 && !/equal[- ]weight|RSP/i.test(c1))
    W("today.c1", `等权 vs 市值加权差 ${(rsp[key] - spy[key]).toFixed(2)}pp（≥0.5pp）但正文没提`);
  const big = snap.mode === "weekly" ? 5 : 3;
  for (const m of M.mega || []) if (m[key] != null && Math.abs(m[key]) >= big && !new RegExp(`\\b(${m.name}|${m.sym})\\b`, "i").test(c1))
    W("today.c1", `${m.name} ${m[key] > 0 ? "+" : ""}${m[key]}%（≥${big}%）未在 What Happened 里提到`);
  // ---------- 28b. Outlook 20 秒口播（40–55 词）；晨报不看 Dow ----------
  const sw = plain(T.speak).split(" ").filter(w => /[A-Za-z0-9]/.test(w)).length;
  if (!sw) E("today.speak", "缺 20 秒 Outlook 口播（speak）");
  else if (sw > 70) E("today.speak", `${sw} 词 ≈ ${Math.round(sw / 2.5)} 秒，20 秒口播上限 55 词`);
  else if (sw < 40 || sw > 55) W("today.speak", `${sw} 词 ≈ ${Math.round(sw / 2.5)} 秒，20 秒口播建议 40–55 词`);
  // ---------- 28c. 口语化（WRITING.md §5）：双重正负号、ticker、数字密度、长句 ----------
  const DOUBLE = /\b(up|down|rose|fell|gained|lost|higher|lower|added|dropped|climbed|slid|jumped|advanced|declined|rallied)\s+(by\s+)?[+\-−]\s?\$?\d/i;
  const dbl = [];
  if (DOUBLE.test(plain(T.speak))) dbl.push("today.speak");
  for (const tier of ["today", ...WIN]) for (const [k, txt] of authored(snap.P[tier])) if (DOUBLE.test(txt)) dbl.push(`${tier}.${k}`);
  if (dbl.length) W("双重正负号", `方向词后面又带了 +/−（如 "up +1.46%"）：${dbl.slice(0, 8).join(", ")}——token 加 |abs，例 up {{x.day|abs}}`);
  // ---------- 28c-2. 带 |abs 的句子必须有方向词（否则负号悄悄消失：review 12-15 F2 / 12-22 F8 / 12-30 F1）----------
  const DIRW = /\b(fell|fall|falls|falling|dropped|drop|drops|declined|decline|declines|declining|lost|lose|loses|lower|down|below|slid|slide|slides|slipped|slip|slipping|gained|gain|gains|rose|rise|rises|rising|higher|up|above|added|adds|climbed|climb|jumped|jump|advanced|advance|rallied|rally|rallies|surged|surge|tumbled|tumble|plunged|plunge|sank|sink|sinks|eased|ease|eases|firmed|firm|weakened|strengthened|pushed|pulled|cut|cuts|retreated|rebounded|bounce|bounced|grew|grow|increased|increase|decreased|decrease|shrank|widened|narrowed|flattened|steepened|led|lagged|behind|worst|best)\b/i;
  const absMiss = [];
  for (const tier of ["today", ...WIN]) for (const [k, txt] of authored(snap.P[tier])) for (const s of String(txt).split(/(?<=[.!?])\s+/))
    if (/\|abs/.test(s) && !DIRW.test(s.replace(/\{\{[^}]+\}\}/g, " "))) absMiss.push(`${tier}.${k}「${cut(s.replace(/\{\{[^}]+\}\}/g, "X"), 50)}」`);
  if (absMiss.length) W("|abs 缺方向词", `${[...new Set(absMiss)].slice(0, 8).join(", ")}——带 |abs 的句子必须有 fell/lower/down 之类方向词；比较句用带符号 token（against {{spx.qtd}}）`);
  const SAYABLE = new Set(["TSX", "VIX", "AI", "US", "UK", "EU", "CPI", "PPI", "GDP", "PCE", "ISM", "PMI", "FOMC", "Fed", "BoC", "ECB", "BoJ", "BoE", "OPEC", "IEA", "ET", "CEO", "CFO", "EPS", "SEC", "DOJ", "ETF", "IPO", "WTI", "LNG", "EV", "IBM", "AMD", "GE", "HP", "GM", "UPS", "AT&T", "NYSE", "PHLX", "OK", "YTD"]);
  for (const [k, txt] of [["c1", T.c1], ["speak", T.speak]]) {
    const t = plain(txt).replace(/\b(rating to|rated)\s+(?:AAA|AA[+-]?|A[+-]?|BBB[+-]?|BB[+-]?|B[+-]?|CCC[+-]?|CC|C|D)(?![A-Za-z])/g, "$1");
    const tick = [...new Set((t.match(/\b[A-Z]{2,5}\b/g) || []).filter(x => !SAYABLE.has(x)))];
    if (tick.length) W(`today.${k}`, `口播稿里有 ticker/缩写：${tick.join(", ")}——念出来听不懂，换成公司名或说法（RSP → the equal-weight S&P）`);
    // 只数"行情数字"：去掉 S&P 500、Russell 2000、10-year、8:30 这类名字/时间，年份不算
    const tn = t.replace(/S&P 500|Russell 2000|Nasdaq 100|S&P\/TSX 60/g, "").replace(/\b\d+-(year|week|month|day)\b/gi, "").replace(/\b\d{1,2}:\d{2}\b/g, "");
    const nums = (tn.match(/(?<![A-Za-z\d])[+\-−]?\$?\d{1,3}(?:,\d{3})*(?:\.\d+)?(?!\d|,\d|st|nd|rd|th)/g) || []).filter(n => !/^(19|20)\d\d$/.test(n.replace(/[+\-−$]/g, "")));
    const cap = k === "c1" ? 8 : 4;
    if (nums.length > cap) W(`today.${k}`, `${nums.length} 个数字（上限 ${cap}）——听众记不住；表格里有的数不用念`);
    const longS = t.split(/(?<=[.!?])\s+(?=[A-Z])/).map(x => [x, x.split(" ").filter(w => /[A-Za-z0-9]/.test(w)).length]).filter(([, n]) => n > 30);
    for (const [x, n] of longS) W(`today.${k}`, `一句 ${n} 词（建议 ≤22）——念不完一口气，拆开：「${cut(x, 70)}」`);
  }
  // 讲稿只留一个盘前时间：引用单个期货的 quote time 会与页眉的 fetch time 打架
  if (/\{\{pm\.[a-z0-9]+\.time\}\}/.test(T.speak)) W("today.speak", "speak 引用了单个期货的 quote time——与 print/网页的 as-of fetch time 不一致，删掉时间或统一用页眉时间");
  const dowHits = [];
  if (/\bDow\b/.test(plain(T.speak))) dowHits.push("today.speak");
  for (const tier of ["today", ...WIN]) for (const [k, txt] of authored(snap.P[tier])) if (/\bDow\b/.test(txt)) dowHits.push(`${tier}.${k}`);
  if (dowHits.length) W("Dow", `晨报不看 Dow，${dowHits.length} 处提到：${dowHits.slice(0, 8).join(", ")}${dowHits.length > 8 ? " …" : ""}——删掉或换成 S&P / Nasdaq / Russell / TSX（news.fact 原句不算）`);
  // ---------- 30. Today's Outlook：盘前数据要新鲜，日历要可核对 ----------
  const pm = A.premarket;
  if (!pm) E("AUTO.premarket", `缺盘前数据——先跑 node scripts/premarket.mjs ${DATE} 再 fill`);
  else {
    const [d, hm] = String(pm.asOfET || "").split(" ");
    if (d !== snap.briefFor) W("AUTO.premarket", `盘前取数日期 ${d} ≠ briefFor ${snap.briefFor}（补发/回填可忽略，否则重跑 premarket.mjs）`);
    else if (hm < "04:00" || hm > "09:30") W("AUTO.premarket", `盘前取数时间 ${hm} ET 不在 04:00–09:30`);
    // ref 必须是 closeDate 当天、同一合约的前结算：refDate 落后说明日线缺 bar 或换月拿了旧合约
    for (const f of pm.futures || []) {
      if (f.refDate && f.refDate !== snap.date) W("AUTO.premarket", `${f.id}: refDate ${f.refDate} ≠ closeDate ${snap.date}（换月或日线缺 bar——ref 要同一合约前结算，或回退 data 定稿收盘）`);
      if (f.last != null && f.ref != null && f.pct != null) { const p = (f.last / f.ref - 1) * 100; if (Math.abs(p - f.pct) > 0.02) E("AUTO.premarket", `${f.id}: pct ${f.pct}% ≠ last/ref−1 ${p.toFixed(2)}%`); }
    }
  }
  if (!plain(T.c4)) E("today.c4", "What to watch 为空");
  const c4n = (String(T.c4).match(/<li/g) || []).length;
  if (c4n > 4) W("today.c4", `${c4n} 条，What to watch 建议 3 条（最多 4 条，WRITING.md §6）`);
  if ((T.calendar || []).length > 5) W("today.calendar", `${T.calendar.length} 行，日历最多 5 行；第三档事件（预录讲话、短期 bill、TIC）不进（WRITING.md §6）`);
  const TIER3 = /pre-?recorded|6-week|8-week|4-week|13-week|26-week|\bbills?\b|TIC|Treasury International Capital/i;
  (T.calendar || []).forEach((c, i) => { if (TIER3.test(c.event || "")) W(`today.calendar.${i}`, `「${cut(c.event, 50)}」属第三档事件，除非 why 写明特别理由，否则删掉`); });
  const th = snap.THESIS || [];
  if (th.length >= 3 && th.every(t => t.status === "strengthened")) W("THESIS", `${th.length} 条全部 strengthened——只有今天出了新证据的才改状态，其余写 unchanged`);
  (T.calendar || []).forEach((c, i) => {
    if (!c.time || !c.event) E(`today.calendar.${i}`, "缺 time 或 event");
    if (!c.u) W(`today.calendar.${i}`, `${c.event}: 缺来源链接（经济日历/公司 IR 页）`);
    if (/CPI|PPI|payroll|jobs|PCE|GDP|retail sales|ISM|claims|PMI|sentiment|housing|durable/i.test(c.event || "") && (c.cons == null || c.cons === "—"))
      W(`today.calendar.${i}`, `${c.event}: 数据发布应给出市场共识（cons）`);
    // 时间必须升序（05:00 的 OPEC 不能排在 16:05 之后；print Key Times 照抄此顺序）
    const mins = (s) => { const m = String(s || "").match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
    const p = T.calendar[i - 1], a = mins(p && p.time), b = mins(c.time);
    if (a != null && b != null && b < a) W(`today.calendar.${i}`, `${c.time} ${c.event} 排在 ${p.time} 之后——calendar/print Key Times 按时间升序`);
  });
  // ---------- 33. 一页打印版 ----------
  if (!existsSync(`print/${DATE}.html`)) W("print", `缺 print/${DATE}.html——跑 node scripts/print.mjs ${DATE}`);
  // ---------- 32. 财报股与 thesis log ----------
  const pool = [...(M.extra || []), ...(M.mega || []), ...(M.canada || [])];
  (T.earnings || []).forEach((e, i) => {
    if (!pool.find(r => r.id === e.key)) E(`today.earnings.${i}`, `${e.tkr}: data 里没有 ${e.key}——fetch 时加 --extra=${e.tkr}`);
    if (!e.u) W(`today.earnings.${i}`, `${e.tkr}: 缺来源链接`);
  });
  (snap.THESIS || []).forEach((t, i) => {
    if (!["strengthened", "weakened", "unchanged", "invalidated"].includes(t.status)) E(`THESIS.${i}`, `status 必须是 strengthened/weakened/unchanged/invalidated`);
    if (t.status !== "unchanged" && !String(t.evidence || "").trim()) E(`THESIS.${i}`, `${t.status} 必须写今天的证据（evidence）`);
  });
}

for (const e of errs) console.log("ERROR " + e);
for (const w of warns) console.log("WARN  " + w);
console.log(`\nlint ${DATE}: ${errs.length} error(s), ${warns.length} warning(s)`);
if (errs.length) process.exit(1);