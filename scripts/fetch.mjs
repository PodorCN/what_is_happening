// 用法: node scripts/fetch.mjs [YYYY-MM-DD]
// 不依赖任何 npm 包，Node 18+ 直接跑。
// 数据源: Yahoo Finance v8 chart (免 key) + FRED DGS10 (免 key, 需网络) + Stooq 兜底
// 输出: data/YYYY-MM-DD.json  { baselines, today, computed WTD/MTD/QTD/YTD, ext }
// 选项: --prev-only        只补 prev/dayPct
//       --ext-only         只重拉 ext 块（板块/超大盘/因子/信用/美债/FRED），不动 closes
//       --extra=ORCL,ADBE  把财报股/异动股加进 ext.equity（group "extra"），正文可用 {{orcl.day}} 引用
// 清晨 04:30 跑（DATE = 上一交易日）时，期货日线已修订为结算价、FX 的 DATE bar 已定稿——比 17:00 跑可靠。

import { writeFileSync, mkdirSync, readFileSync, existsSync, readdirSync } from "fs";
import { fetchExt } from "./lib/ext.mjs";
import { wtdBaseOf } from "./lib/calendar.mjs";

const SYMBOLS = {
  spx: "^GSPC",
  dji: "^DJI",
  ixic: "^IXIC",
  tnx: "^TNX",      // 10Y yield *10 (如 52.4 = 5.24%)
  wti: "CL=F",
  brent: "BZ=F",
  gold: "GC=F",
  btc: "BTC-USD",
  dxy: "DX-Y.NYB",
  vix: "^VIX",
};

// 货币对：报价方向 = 名字方向（USD/CAD +0.5% = 美元兑加元升值）。dp = 显示小数位。
// 加新货币对只改这里：元数据随 data/<DATE>.json 下发，fx.mjs / 页面 / lint 自动跟上。
const FX_PAIRS = [
  { id: "usdcad", name: "USD/CAD", sym: "CAD=X", dp: 4 },
  { id: "usdjpy", name: "USD/JPY", sym: "JPY=X", dp: 2 },
  { id: "usdeur", name: "USD/EUR", sym: "EUR=X", dp: 4, inv: "EUR/USD" }, // 市场惯例报 EUR/USD = 1/USD/EUR
  { id: "usdcny", name: "USD/CNY", sym: "CNY=X", dp: 4 },
  { id: "cadcny", name: "CAD/CNY", sym: "CADCNY=X", dp: 4 },
];

// Yahoo FX 日线 bar 的时间戳是伦敦午夜（BST 时为前一日 23:00Z），当日未完结 bar 的时间戳是最新成交时刻。
// 统一按伦敦本地日期归日，两种情况都落在正确的日期上。
const londonDate = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(ts * 1000));

async function yahooSeries(symbol, fromStr, toStr) {
  const start = new Date(fromStr + "T00:00:00Z").getTime() / 1000 - 86400 * 7;
  const end = new Date(toStr + "T23:59:59Z").getTime() / 1000 + 86400;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${Math.floor(start)}&period2=${Math.floor(end)}&interval=1d`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${symbol} yahoo ${r.status}`);
  const res = (await r.json()).chart.result?.[0];
  if (!res) throw new Error(`${symbol} no result`);
  const byDate = new Map();
  // Yahoo 当日最后一根日线的 close 偶尔为 null（盘中/结算前），用 meta.regularMarketPrice 顶上
  const metaDate = res.meta?.regularMarketTime ? londonDate(res.meta.regularMarketTime) : null;
  res.timestamp.forEach((t, i) => {
    let c = res.indicators.quote[0].close[i]; const d = londonDate(t);
    if (c == null && d === metaDate && res.meta?.regularMarketPrice != null) c = res.meta.regularMarketPrice;
    const wd = new Date(d + "T12:00:00Z").getUTCDay();
    if (c != null && d <= toStr && wd !== 0 && wd !== 6) byDate.set(d, c); // 同日多根取最后一根
  });
  return [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
const lastOnOrBefore = (series, d) => { let v = null; for (const [k, c] of series) if (k <= d) v = c; return v; };

// 基期标签必须是真实交易日：上月/上季末落在周末或假日时，日历日期没有 bar
// （2026-10-31 是周六，实际最后一根 bar 是 10/30，FX 卡片基期标签因此错位；review 2026-11-03 F8）。
const shiftDays = (d, n) => {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
async function resolveTradingDay(label) {
  try {
    const s = await yahooSeries("^GSPC", shiftDays(label, -12), shiftDays(label, 2));
    const bars = s.map(([d]) => d).filter((d) => d <= label);
    return bars.length ? bars[bars.length - 1] : label;
  } catch (e) {
    console.error(`WARN resolveTradingDay(${label}): ${e.message}，保留日历日期`);
    return label;
  }
}

async function yahooClose(symbol, dateStr) {
  // 取 date 前后 5 天的日线，找 <= date 的最后一个收盘
  const end = new Date(dateStr + "T23:59:59Z").getTime() / 1000 + 86400 * 2;
  const start = end - 86400 * 12;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${Math.floor(start)}&period2=${Math.floor(end)}&interval=1d`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${symbol} yahoo ${r.status}`);
  const j = await r.json();
  const res = j.chart.result?.[0];
  if (!res) throw new Error(`${symbol} no result`);
  const ts = res.timestamp, closes = res.indicators.quote[0].close;
  const target = new Date(dateStr + "T16:00:00-04:00").getTime() / 1000;
  const nyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
  const metaDate = res.meta?.regularMarketTime ? nyFmt.format(new Date(res.meta.regularMarketTime * 1000)) : null;
  let best = null;
  // 取 <= target（date 当天收盘时刻）的最后一根 bar。勿加 +86400 余量：
  // 会过冲到次一交易日的 bar（MTD/QTD 基线因此差一天，9/29 修复）。
  for (let i = 0; i < ts.length; i++) {
    let c = closes[i];
    if (c == null && metaDate && nyFmt.format(new Date(ts[i] * 1000)) === metaDate && res.meta?.regularMarketPrice != null) c = res.meta.regularMarketPrice;
    if (ts[i] <= target && c != null) best = { t: ts[i], c };
  }
  if (!best) throw new Error(`${symbol} no close <= ${dateStr}`);
  return best.c;
}

// 上一交易日：data/ 目录里最后一个 < DATE 的文件（data 文件只存在于已收盘交易日）。
// 没有历史文件时回退到上一个工作日。
function prevTradingDate(date) {
  try {
    const files = readdirSync("data").filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)).sort();
    const p = files.filter((d) => d < date).pop();
    if (p) return p;
  } catch { /* data/ 还不存在 */ }
  const d = new Date(date + "T12:00:00Z");
  do { d.setUTCDate(d.getUTCDate() - 1); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

// 上一交易日的定稿收盘：优先读 data/<prevDate>.json 的 closes[k].today —— 那天已按结算价（期货）/
// 4pm ET（加密）定稿；Yahoo 日线对期货是未修订值、对加密是 UTC bar，直接拿来当分母会造出假涨跌幅
// （review 2026-10-26 F2/F3）。只有缺历史文件时才回退 Yahoo。
function prevCloseFromData(key, prevDate) {
  const fp = `data/${prevDate}.json`;
  if (!existsSync(fp)) return null;
  try {
    const j = JSON.parse(readFileSync(fp, "utf8"));
    return j.closes?.[key]?.today ?? null;
  } catch { return null; }
}

function periodEnds(dateStr) {
  const d = new Date(dateStr + "T12:00:00Z");
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (n) => String(n).padStart(2, "0");
  const mtd = `${y}-${pad(m)}-01`;
  // 上月最后交易日近似: 本月1号往前推到上月末 (周末由 yahooClose 自动回退)
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  const qtd = `${y}-${pad(qStartMonth)}-01`;
  const ytd = `${y - 1}-12-31`;
  // MTD基线要用上月最后一个交易日，这里返回上月末日期，调用方再 yahooClose 回退
  const prevMonthEnd = new Date(Date.UTC(y, m - 1, 0));
  const mtdBase = `${prevMonthEnd.getUTCFullYear()}-${pad(prevMonthEnd.getUTCMonth() + 1)}-${pad(prevMonthEnd.getUTCDate())}`;
  const qPrevEnd = new Date(Date.UTC(y, qStartMonth - 1, 0));
  const qtdBase = qStartMonth === 1 ? `${y - 1}-12-31`
    : `${qPrevEnd.getUTCFullYear()}-${pad(qPrevEnd.getUTCMonth() + 1)}-${pad(qPrevEnd.getUTCDate())}`;
  return { mtdBase, qtdBase, ytd, _mtdFirst: mtd, _qtdFirst: qtd, _lastDay: lastDay };
}

const pct = (a, b) => (a - b) / b * 100;

// 只补 prev/dayPct，不动 today/bases（用于 data 已写入但缺日环比的日子）：
//   node scripts/fetch.mjs 2026-10-26 --prev-only
function backfillPrev(date) {
  const fp = `data/${date}.json`;
  if (!existsSync(fp)) { console.error(`missing ${fp}`); process.exit(1); }
  const j = JSON.parse(readFileSync(fp, "utf8"));
  const prevDate = prevTradingDate(date);
  let n = 0;
  for (const k of Object.keys(SYMBOLS)) {
    const c = j.closes?.[k];
    if (!c || c.today == null) continue;
    const prev = prevCloseFromData(k, prevDate);
    if (prev == null) { console.error(`WARN ${k}: 找不到 ${prevDate} 的定稿值，保留原状`); continue; }
    let t = c.today;
    if (k === "tnx") t = t > 20 ? t / 10 : t; // prev 来自历史 data，已是 % 口径
    j.closes[k] = { today: c.today, prev, mtdBase: c.mtdBase, qtdBase: c.qtdBase, ytdBase: c.ytdBase };
    j.computed[k] = { ...(j.computed[k] || {}), dayPct: +pct(t, prev).toFixed(2) };
    console.log(`${k}: today=${t} prev=${prev} dayPct=${j.computed[k].dayPct}%`);
    n++;
  }
  writeFileSync(fp, JSON.stringify(j, null, 2));
  console.log(`\nbackfilled prev/dayPct for ${n} symbols in ${fp} (prevDate=${prevDate})`);
}

// 期货换月回补基期（qtdBaseNote 等）是人工定稿的：同一基期日内从上一交易日 data 继承，避免每天被 Yahoo 原值覆盖
// （Brent/WTI 基期回退是 review 反复出现的错误：2026-10-07、10-28、11-06）。
function carryRollBases(out, prevDate) {
  const fp = `data/${prevDate}.json`;
  if (!existsSync(fp)) return;
  const p = JSON.parse(readFileSync(fp, "utf8"));
  const same = { mtd: p.bases?.mtdBase === out.bases.mtdBase, qtd: p.bases?.qtdBase === out.bases.qtdBase, ytd: (p.bases?.ytd ?? p.bases?.ytdBase) === out.bases.ytd };
  for (const k of ["wti", "brent", "gold"]) {
    const a = out.closes[k], b = p.closes?.[k];
    if (!a || !b) continue;
    for (const w of ["mtd", "qtd", "ytd"]) {
      if (!same[w] || !b[w + "BaseNote"]) continue;
      a[w + "Base"] = b[w + "Base"]; a[w + "BaseRaw"] = b[w + "BaseRaw"]; a[w + "BaseNote"] = b[w + "BaseNote"];
      out.computed[k][w + "Pct"] = +pct(a.today, a[w + "Base"]).toFixed(2);
      console.log(`carry ${k}.${w}Base = ${a[w + "Base"]}（${b[w + "BaseNote"]}）→ ${w} ${out.computed[k][w + "Pct"]}%`);
    }
  }
  console.log("⚠ 期货 today 仍是 Yahoo 前月合约：若 DATE 当天发生换月（日变动异常大），按 agent.md §6 Brent/WTI 换月规则更新基期与 note");
}

// 收益率统一用 Treasury par curve（review 2026-10-19/10-20/10-22：^TNX 与 Treasury 口径混用）
function applyTreasury(out) {
  const u = out.ext?.rates?.ust10;
  if (!u || u.close == null || u.stale) { console.error("WARN 10Y: Treasury par 当日未取到，closes.tnx 仍是 ^TNX——写快照前必须换成 Treasury 值"); return; }
  if (out.closes.tnx) out.closes.tnxYahoo = { ...out.closes.tnx };
  out.closes.tnx = { today: u.close, prev: u.prev, wtdBase: u.wtdBase, mtdBase: u.mtdBase, qtdBase: u.qtdBase, ytdBase: u.ytdBase, src: "Treasury par" };
  const c = out.closes.tnx;
  out.computed.tnx = { dayPct: +pct(c.today, c.prev).toFixed(2), wtdPct: +pct(c.today, c.wtdBase).toFixed(2), mtdPct: +pct(c.today, c.mtdBase).toFixed(2), qtdPct: +pct(c.today, c.qtdBase).toFixed(2), ytdPct: +pct(c.today, c.ytdBase).toFixed(2) };
  console.log(`tnx ← Treasury par 10Y ${c.today}% (prev ${c.prev}, day ${Math.round((c.today - c.prev) * 100)}bp)`);
}

const extraArg = () => (process.argv.find((a) => a.startsWith("--extra=")) || "").slice(8).split(",").filter(Boolean);

async function extOnly(date) {
  const fp = `data/${date}.json`;
  if (!existsSync(fp)) { console.error(`missing ${fp}`); process.exit(1); }
  const j = JSON.parse(readFileSync(fp, "utf8"));
  j.bases.wtdBase = j.bases.wtdBase || wtdBaseOf(date);
  // 已定稿的 data（结算价/换月基期已人工核过）只补周基期，不重拉 today/prev
  for (const [k, sym] of Object.entries(SYMBOLS)) {
    const c = j.closes?.[k]; if (!c || c.today == null || c.wtdBase != null) continue;
    let wb = prevCloseFromData(k, j.bases.wtdBase);
    if (wb == null) { try { wb = await yahooClose(sym, j.bases.wtdBase); if (k === "tnx" && wb > 20) wb /= 10; } catch (e) { console.error(`WARN ${k} wtdBase: ${e.message}`); } }
    if (wb != null) { c.wtdBase = wb; j.computed[k] = { ...(j.computed[k] || {}), wtdPct: +pct(k === "tnx" && c.today > 20 ? c.today / 10 : c.today, wb).toFixed(2) }; }
  }
  j.ext = await fetchExt(date, { wtd: j.bases.wtdBase, mtd: j.bases.mtdBase, qtd: j.bases.qtdBase, ytd: j.bases.ytd }, extraArg());
  applyTreasury(j);
  writeFileSync(fp, JSON.stringify(j, null, 2));
  console.log(`ext refreshed in ${fp}`);
}

async function main() {
  const date = process.argv[2] || new Date().toISOString().slice(0, 10);
  if (process.argv.includes("--prev-only")) return backfillPrev(date);
  if (process.argv.includes("--ext-only")) return extOnly(date);
  const { mtdBase: mtdCal, qtdBase: qtdCal, ytd } = periodEnds(date);
  // 日历月末/季末若落在周末或假日，标签回退到最后一根真实 bar 的日期（review 2026-11-03 F8）
  const [mtdBase, qtdBase] = await Promise.all([resolveTradingDay(mtdCal), resolveTradingDay(qtdCal)]);
  const prevDate = prevTradingDate(date);
  const wtdBase = wtdBaseOf(date);
  const out = { date, symbols: SYMBOLS, bases: { wtdBase, mtdBase, qtdBase, ytd }, closes: {}, computed: {} };
  for (const [k, sym] of Object.entries(SYMBOLS)) {
    try {
      const [t, m, q, y, yPrev, w] = await Promise.all([
        yahooClose(sym, date), yahooClose(sym, mtdBase),
        yahooClose(sym, qtdBase), yahooClose(sym, ytd),
        yahooClose(sym, prevDate), yahooClose(sym, wtdBase),
      ]);
      const prev = prevCloseFromData(k, prevDate) ?? yPrev;
      const wb = prevCloseFromData(k, wtdBase) ?? w; // 周基期同样优先取定稿值
      out.closes[k] = { today: t, prev, wtdBase: wb, mtdBase: m, qtdBase: q, ytdBase: y };
      out.computed[k] = {
        dayPct: prev ? +pct(t, prev).toFixed(2) : null, // 日环比 = 今日 ÷ 上一交易日定稿收盘
        wtdPct: wb ? +pct(t, wb).toFixed(2) : null,
        mtdPct: +pct(t, m).toFixed(2),
        qtdPct: +pct(t, q).toFixed(2),
        ytdPct: +pct(t, y).toFixed(2),
      };
      console.log(k, sym, `today=${t.toFixed(2)} day=${out.computed[k].dayPct}% mtd=${pct(t, m).toFixed(2)}% qtd=${pct(t, q).toFixed(2)}% ytd=${pct(t, y).toFixed(2)}%`);
    } catch (e) {
      console.error("WARN", k, e.message);
      out.closes[k] = null;
    }
  }
  // dayPct 缺值 = 取数失败（review 2026-10-26 F3：null 会让校准表核不了任何当日涨跌幅）
  for (const k of Object.keys(SYMBOLS)) {
    if (out.closes[k] && out.computed[k]?.dayPct == null)
      console.error(`WARN ${k} 缺 prev，dayPct=null —— 重拉或按 agent.md §4 manual 流程补`);
  }
  // TNX 换算成 %：Yahoo 有时返回 ×10 报价（52.4），有时已是百分数（5.24）。
  // 判别：>20 时除以 10。（原先无条件 /10 会把 5.24 变成 0.52，9/29 修复）
  if (out.closes.tnx) {
    for (const k of ["today", "prev", "wtdBase", "mtdBase", "qtdBase", "ytdBase"]) {
      const v = out.closes.tnx[k];
      if (v != null) out.closes.tnx[k] = +(v > 20 ? v / 10 : v).toFixed(2);
    }
  }
  // FX：拉 YTD 基期到 DATE 的完整日线序列（页面走势图用），期初/期末/日变动都从同一序列取，保证自洽
  out.fx = { src: "Yahoo Finance daily close (London-date bars; DATE's bar = quote at fetch time ≈ NY close)", pairs: {} };
  for (const p of FX_PAIRS) {
    try {
      let series = await yahooSeries(p.sym, ytd, date);
      const y0 = series.reduce((k, [d], i) => (d <= ytd ? i : k), 0);
      series = series.slice(y0); // 从 YTD 基期 bar 起（请求时多拉的 7 天余量丢掉）
      const last = series[series.length - 1];
      if (!last || last[0] !== date) throw new Error(`last bar ${last?.[0]} != ${date}（未收盘或无数据）`);
      const t = last[1], prev = series[series.length - 2]?.[1];
      const m = lastOnOrBefore(series, mtdBase), q = lastOnOrBefore(series, qtdBase), y = lastOnOrBefore(series, ytd);
      out.fx.pairs[p.id] = { ...p, series: series.map(([d, c]) => [d, +c.toFixed(6)]) };
      out.closes[p.id] = { today: t, prev, mtdBase: m, qtdBase: q, ytdBase: y };
      out.computed[p.id] = {
        dayPct: prev ? +pct(t, prev).toFixed(2) : null,
        mtdPct: +pct(t, m).toFixed(2), qtdPct: +pct(t, q).toFixed(2), ytdPct: +pct(t, y).toFixed(2),
      };
      console.log(p.id, p.sym, `today=${t.toFixed(p.dp)} day=${out.computed[p.id].dayPct}% mtd=${out.computed[p.id].mtdPct}% ytd=${out.computed[p.id].ytdPct}%`);
    } catch (e) {
      console.error("WARN fx", p.id, e.message);
      out.closes[p.id] = null;
    }
  }
  // 交叉盘由两条腿现算（review 2026-12-02 F6）：Yahoo CADCNY=X 的当日 bar 偶尔偏离 USD/CNY ÷ USD/CAD >0.1%，
  // 直接采用会让 FX 面板的日环比与同页两条腿自相矛盾。CAD/CNY 一律按同日的 USD/CNY ÷ USD/CAD 重建。
  const cadLeg = out.fx.pairs.usdcad?.series, cnyLeg = out.fx.pairs.usdcny?.series;
  if (cadLeg?.length && cnyLeg?.length) {
    const cadByDate = new Map(cadLeg);
    const cross = cnyLeg.filter(([d]) => cadByDate.has(d)).map(([d, c]) => [d, +(c / cadByDate.get(d)).toFixed(6)]);
    if (cross.length > 1 && cross[cross.length - 1][0] === date) {
      const t = cross[cross.length - 1][1], prev = cross[cross.length - 2][1];
      const m = lastOnOrBefore(cross, mtdBase), q = lastOnOrBefore(cross, qtdBase), y = lastOnOrBefore(cross, ytd);
      out.fx.pairs.cadcny = { ...(out.fx.pairs.cadcny || FX_PAIRS.find((p) => p.id === "cadcny")), series: cross };
      out.closes.cadcny = { today: t, prev, mtdBase: m, qtdBase: q, ytdBase: y };
      out.computed.cadcny = {
        dayPct: prev ? +pct(t, prev).toFixed(2) : null,
        mtdPct: +pct(t, m).toFixed(2), qtdPct: +pct(t, q).toFixed(2), ytdPct: +pct(t, y).toFixed(2),
      };
      console.log("cadcny derived from usdcny/usdcad", `today=${t} day=${out.computed.cadcny.dayPct}%`);
    }
  }
  carryRollBases(out, prevDate);
  try {
    out.ext = await fetchExt(date, { wtd: wtdBase, mtd: mtdBase, qtd: qtdBase, ytd }, extraArg());
    applyTreasury(out);
  } catch (e) { console.error("WARN ext:", e.message); }
  mkdirSync("data", { recursive: true });
  writeFileSync(`data/${date}.json`, JSON.stringify(out, null, 2));
  console.log(`\nwrote data/${date}.json`);
}
main();
