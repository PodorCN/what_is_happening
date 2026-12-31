// 盘前快照：股指期货、跨资产、隔夜海外、联邦基金期货隐含利率。writer（04:30）跑一次，fixer（06:00）会前再刷新一次。
// 用法: node scripts/premarket.mjs [CLOSE_DATE] [--brief-for=YYYY-MM-DD]
//   CLOSE_DATE 缺省 = 按今天（ET）推算的上一交易日（lib/calendar.mjs resolveBrief）
// 输出: data/<CLOSE_DATE>.premarket.json —— 页面 "Today's Outlook" 的期货/隔夜/Fed 定价表全部来自这里，writer 不手填。
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "fs";
import { FUTURES, OVERNIGHT, FED_MONTHS } from "./lib/universe.mjs";
import { dailySeries } from "./lib/ext.mjs";
import { resolveBrief, briefMode, nowET, addDays, nextTradingDay } from "./lib/calendar.mjs";

const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=")[1];
const pos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const now = nowET();
const auto = resolveBrief(now.date);
const closeDate = pos[0] || auto.closeDate;
const briefFor = arg("brief-for") || (pos[0] ? nextTradingDay(closeDate) : auto.briefFor);
const pct = (a, b) => (a == null || b == null || !b ? null : +((a / b - 1) * 100).toFixed(2));
const etTime = (t) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t * 1000));
const MC = "FGHJKMNQUVXZ"; // 月份代码 Jan..Dec

// Yahoo 的连续合约（BZ=F 等）在换月次日，closeDate 那根日线仍是已到期旧合约的结算（12/30 BZ=F=87.03 是二月，
// 而报价已是三月 84.32→88.90）。找出报价当下真正跟踪的月份合约：候选月份里日线最后一根与连续序列同日同价的那个。
async function trackedContract(f, refDate, tail) {
  if (!f.root || !f.exch || !tail) return null;
  const [y0, m0] = refDate.split("-").map(Number);
  for (let i = -1; i <= 5; i++) {
    const mm = m0 - 1 + i, y = y0 + Math.floor(mm / 12), m = ((mm % 12) + 12) % 12;
    const csym = `${f.root}${MC[m]}${String(y).slice(2)}.${f.exch}`;
    try {
      const { series } = await dailySeries(csym, addDays(refDate, -12), addDays(briefFor, 1));
      const t = series[series.length - 1];
      if (t && t[0] === tail[0] && Math.abs(t[1] - tail[1]) < 0.0115) {
        const bar = series.filter(([d]) => d <= refDate).pop();
        if (bar) return { sym: csym, ref: bar[1], refDate: bar[0] };
      }
    } catch { /* 已到期合约 404，试下一个月 */ }
  }
  return null;
}

async function quote(sym, refDate, fut = null) {
  const { series, meta } = await dailySeries(sym, addDays(refDate, -10), addDays(briefFor, 1));
  const ref = series.filter(([d]) => d <= refDate).pop();
  const last = meta.regularMarketPrice, t = meta.regularMarketTime;
  // 换月：Yahoo 的连续日线在换月日仍把旧合约的收盘留在 closeDate（如 ES=F 12/15=6,899 是 12 月合约，报价已是 3 月合约）。
  // 期货的 ref 用 meta.fulldayChange 反推「当前合约」的上一结算（last − fulldayChange），refDate 记 closeDate。
  if (meta.instrumentType === "FUTURE" && last != null && meta.fulldayChange != null) {
    const prev = last - meta.fulldayChange;
    return { ref: +prev.toFixed(4), refDate, last, time: etTime(t), ts: t, pct: pct(last, prev), series };
  }
  // fulldayChange 缺失（Yahoo 现已多数不给）：用报价实际跟踪的月份合约在 closeDate 的收市价做 ref；
  // 与连续序列的 closeDate bar 不同（换月）才替换，避免拿已到期旧合约的结算当分母。
  if (meta.instrumentType === "FUTURE" && fut && last != null) {
    const tail = series[series.length - 1];
    const c = await trackedContract(fut, refDate, tail);
    if (c && c.refDate === refDate && (ref == null || Math.abs(c.ref - ref[1]) > 0.0115)) {
      return { ref: c.ref, refDate, last, time: etTime(t), ts: t, pct: pct(last, c.ref), series, contract: c.sym };
    }
  }
  return { ref: ref?.[1] ?? null, refDate: ref?.[0] ?? null, last, time: etTime(t), ts: t, pct: pct(last, ref?.[1]), series };
}

// closeDate 的日线缺失（如 DX-Y.NYB 12/15）时，用 data/<closeDate>.json 里已定稿的 close 当 ref
const DATA = existsSync(`data/${closeDate}.json`) ? JSON.parse(readFileSync(`data/${closeDate}.json`, "utf8")) : null;
const dataClose = (id) => DATA?.closes?.[id]?.today ?? null;

const futures = [];
for (const f of FUTURES) {
  try {
    const q = await quote(f.sym, closeDate, f);
    const stale = q.ts * 1000 < Date.now() - 6 * 3600e3; // 6 小时没成交 = 休市/未开盘
    let ref = q.ref, refDate = q.refDate;
    if (refDate !== closeDate && dataClose(f.id) != null) { ref = dataClose(f.id); refDate = closeDate; }
    const chg = ref == null ? null : +(q.last - ref).toFixed(4);
    const p = pct(q.last, ref);
    futures.push({ id: f.id, name: f.name, sym: f.sym, group: f.group, ...(f.note ? { note: f.note } : {}), last: q.last, ref, refDate, chg, pct: p, time: q.time, ...(q.contract ? { contract: q.contract } : {}), ...(stale ? { stale: true } : {}) });
    console.log(`${f.name.padEnd(16)} ${q.last} vs ${refDate} ${ref} → ${p}% @ ${q.time} ET${q.contract ? ` [${q.contract}]` : ""}${stale ? " (stale)" : ""}`);
  } catch (e) { console.error(`WARN ${f.sym}: ${e.message}`); futures.push({ id: f.id, name: f.name, sym: f.sym, group: f.group, error: e.message }); }
}

const overnight = [];
for (const o of OVERNIGHT) {
  try {
    const { series, meta } = await dailySeries(o.sym, addDays(closeDate, -10), addDays(briefFor, 1));
    const last = series[series.length - 1], prev = series[series.length - 2];
    const today = last[0] > closeDate; // 已有 briefFor 当地交易日的 bar
    const live = Date.now() / 1000 - meta.regularMarketTime < 1800;
    overnight.push({ id: o.id, name: o.name, region: o.region, date: last[0], last: today ? meta.regularMarketPrice : last[1], prev: prev[1], pct: pct(today ? meta.regularMarketPrice : last[1], prev[1]), state: !today ? "no session yet" : live ? "trading" : "closed", time: etTime(meta.regularMarketTime) });
  } catch (e) { console.error(`WARN ${o.sym}: ${e.message}`); overnight.push({ id: o.id, name: o.name, region: o.region, error: e.message }); }
}
for (const o of overnight) if (!o.error) console.log(`${o.name.padEnd(14)} ${o.date} ${o.pct}% (${o.state})`);

// Fed：联邦基金期货（30 天 FF 合约，隐含 = 月均 EFFR）。合约代码 ZQ{月码}{yy}.CBT
let effr = null, effrAsOf = null;
try {
  const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=EFFR&cosd=${addDays(closeDate, -20)}`, { headers: { "User-Agent": "market-wrap-fetch/1.0" } });
  const rows = (await r.text()).trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).filter(([, v]) => v && v !== ".");
  [effrAsOf, effr] = rows.length ? [rows[rows.length - 1][0], +rows[rows.length - 1][1]] : [null, null];
} catch (e) { console.error("WARN EFFR:", e.message); }
const months = [];
const y0 = +briefFor.slice(0, 4), m0 = +briefFor.slice(5, 7) - 1;
for (let i = 0; i < FED_MONTHS; i++) {
  const y = y0 + Math.floor((m0 + i) / 12), m = (m0 + i) % 12;
  const sym = `ZQ${MC[m]}${String(y).slice(2)}.CBT`;
  try {
    const q = await quote(sym, closeDate);
    const implied = +(100 - q.last).toFixed(3), prevImplied = q.ref == null ? null : +(100 - q.ref).toFixed(3);
    months.push({ month: `${y}-${String(m + 1).padStart(2, "0")}`, sym, price: q.last, implied, dayBp: prevImplied == null ? null : Math.round((implied - prevImplied) * 100), vsEffrBp: effr == null ? null : Math.round((implied - effr) * 100) });
  } catch (e) { months.push({ month: `${y}-${String(m + 1).padStart(2, "0")}`, sym, error: e.message }); }
}
for (const m of months) console.log(`FF ${m.month} implied ${m.implied}% (${m.vsEffrBp}bp vs EFFR ${effr}; day ${m.dayBp}bp)${m.error ? " " + m.error : ""}`);

const out = {
  closeDate, briefFor, mode: briefMode(closeDate, briefFor),
  asOf: new Date().toISOString(), asOfET: `${now.date} ${now.hm}`,
  src: "Yahoo Finance (futures last trade vs the close-date daily bar; overnight indexes vs prior local close); FRED EFFR; CME 30-day fed funds futures via Yahoo",
  futures, overnight,
  fed: { effr, effrAsOf, note: "implied = 100 − price = market-expected average EFFR over that calendar month; vs EFFR < 0 = cuts priced, > 0 = hikes priced. The current month blends days already fixed, so read the path from the next contract on", months },
};
mkdirSync("data", { recursive: true });
const fp = `data/${closeDate}.premarket.json`;
writeFileSync(fp, JSON.stringify(out, null, 2));
console.log(`\nwrote ${fp} (brief for ${briefFor}, ${out.mode}, as of ${out.asOfET} ET)`);
