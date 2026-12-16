// 扩展数据：板块/超大盘/因子/信用 ETF（Yahoo）、美债 par curve（Treasury CSV）、OAS/实际利率/通胀预期/EFFR（FRED）。
// 全部按「同一条日线序列取 prev/基期」计算，保证日/周/月/季/年变动互相自洽。
import { EQUITY, UST, FRED } from "./universe.mjs";
import { addDays } from "./calendar.mjs";

const UA = { "User-Agent": "Mozilla/5.0" };
const FRED_UA = { "User-Agent": "market-wrap-fetch/1.0" }; // FRED 对浏览器/node 默认 UA 返回 503
const pct = (a, b) => (a == null || b == null || !b ? null : +((a / b - 1) * 100).toFixed(2));
const bp = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 100));
const onOrBefore = (s, d) => { let v = null; for (const r of s) if (r[0] <= d) v = r; return v; };
const before = (s, d) => { let v = null; for (const r of s) if (r[0] < d) v = r; return v; };

async function retry(fn, n = 3) {
  let e; for (let i = 0; i < n; i++) { try { return await fn(); } catch (x) { e = x; await new Promise((r) => setTimeout(r, 800 * (i + 1))); } }
  throw e;
}

// 日线序列，按交易所本地日期归日
export async function dailySeries(sym, from, to) {
  const p1 = Math.floor(new Date(from + "T00:00:00Z").getTime() / 1000);
  const p2 = Math.floor(new Date(to + "T23:59:59Z").getTime() / 1000) + 86400;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=${p1}&period2=${p2}&interval=1d`;
  return retry(async () => {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) throw new Error(`${sym} yahoo ${r.status}`);
    const res = (await r.json()).chart.result?.[0];
    if (!res?.timestamp) throw new Error(`${sym} no data`);
    const tz = res.meta.exchangeTimezoneName || "America/New_York";
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    const m = new Map();
    // Yahoo 当日最后一根日线的 close 偶尔为 null（盘中/结算前），用 meta.regularMarketPrice 顶上
    const metaDate = res.meta?.regularMarketTime ? fmt.format(new Date(res.meta.regularMarketTime * 1000)) : null;
    res.timestamp.forEach((t, i) => { let c = res.indicators.quote[0].close[i]; const d = fmt.format(new Date(t * 1000)); if (c == null && d === metaDate && res.meta?.regularMarketPrice != null) c = res.meta.regularMarketPrice; if (c != null && d <= to) m.set(d, +c.toFixed(4)); });
    return { series: [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), meta: res.meta };
  });
}

function windowStats(series, date, bases, { kind = "pct" } = {}) {
  const cur = onOrBefore(series, date), prv = cur && before(series, cur[0]);
  const at = (d) => onOrBefore(series, d)?.[1] ?? null;
  const ch = kind === "bp" ? bp : pct;
  const o = { asOf: cur?.[0] ?? null, close: cur?.[1] ?? null, prev: prv?.[1] ?? null, prevDate: prv?.[0] ?? null };
  for (const k of ["wtd", "mtd", "qtd", "ytd"]) o[k + "Base"] = at(bases[k]);
  o.day = ch(o.close, o.prev);
  for (const k of ["wtd", "mtd", "qtd", "ytd"]) o[k] = ch(o.close, o[k + "Base"]);
  if (o.asOf && o.asOf !== date) o.stale = true; // 当日无值（Treasury 未发布 / FRED 滞后 / 停牌）
  return o;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ error: e.message })); } }));
  return out;
}

async function treasury(date, bases) {
  const years = [...new Set([bases.ytd.slice(0, 4), date.slice(0, 4)])];
  const rows = [];
  for (const y of years) {
    const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`;
    const txt = await retry(async () => { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`treasury ${y} ${r.status}`); return r.text(); });
    const [head, ...lines] = txt.trim().split(/\r?\n/);
    const cols = head.split(",").map((s) => s.replace(/"/g, ""));
    for (const l of lines) {
      const v = l.split(","); const [m, d, yy] = v[0].split("/");
      rows.push([`${yy}-${m}-${d}`, Object.fromEntries(cols.map((c, i) => [c, v[i] === "" ? null : +v[i]]))]);
    }
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const out = {};
  for (const u of UST) {
    const s = rows.filter((r) => r[1][u.col] != null).map((r) => [r[0], r[1][u.col]]);
    out[u.id] = { name: u.name, src: "U.S. Treasury daily par yield curve", unit: "%", ...windowStats(s, date, bases, { kind: "bp" }) };
  }
  return out;
}

async function fred(date, bases) {
  const out = {};
  const from = addDays(bases.ytd, -14);
  for (const f of FRED) {
    try {
      const txt = await retry(async () => { const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${f.series}&cosd=${from}`, { headers: FRED_UA }); if (!r.ok) throw new Error(`fred ${f.series} ${r.status}`); return r.text(); });
      const s = txt.trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).filter(([, v]) => v && v !== "." && !isNaN(+v)).map(([d, v]) => [d, +v]);
      out[f.id] = { name: f.name, series: f.series, src: `FRED ${f.series}`, unit: "%", ...windowStats(s, date, bases, { kind: "bp" }) };
    } catch (e) { out[f.id] = { name: f.name, series: f.series, error: e.message }; }
  }
  return out;
}

export async function fetchExt(date, bases, extra = []) {
  const from = addDays(bases.ytd, -10);
  const list = [...EQUITY, ...extra.map((s) => ({ id: s.toLowerCase().replace(/[^a-z0-9]/g, ""), sym: s.toUpperCase(), name: s.toUpperCase(), group: "extra" }))];
  const eq = {};
  const res = await pool(list, 6, async (x) => ({ x, r: await dailySeries(x.sym, from, date) }));
  res.forEach((o, i) => {
    const x = list[i];
    if (o.error) { console.error(`WARN ext ${x.sym}: ${o.error}`); eq[x.id] = { sym: x.sym, name: x.name, group: x.group, error: o.error }; return; }
    const st = windowStats(o.r.series, date, bases);
    if (st.asOf !== date) console.error(`WARN ext ${x.sym}: 最后一根 bar ${st.asOf} != ${date}`);
    eq[x.id] = { sym: x.sym, name: x.name, group: x.group, ccy: o.r.meta.currency, ...st };
  });
  let spxSeries = [];
  try { spxSeries = (await dailySeries("^GSPC", from, date)).series.map(([d, c]) => [d, +c.toFixed(2)]); } catch (e) { console.error("WARN ext ^GSPC series:", e.message); }
  let rates = {};
  try { rates = await treasury(date, bases); } catch (e) { console.error("WARN treasury:", e.message); }
  const macro = await fred(date, bases);
  return { asOf: new Date().toISOString(), bases, equity: eq, rates, macro, spxSeries };
}
