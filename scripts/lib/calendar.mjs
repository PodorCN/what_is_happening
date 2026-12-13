// NYSE 交易日历（全日休市）。早收盘（半天）仍算交易日。
// 来源：NYSE "Holidays & Trading Hours" 公布的规则（周六假日 → 周五补休，元旦例外；周日假日 → 周一补休）。
// 2027 年的日期按规则推算，正式公布后请对照 https://www.nyse.com/markets/hours-calendars 核一次。
import { pathToFileURL } from "node:url";
export const NYSE_HOLIDAYS = new Set([
  // 2025
  "2025-01-01", "2025-01-09", "2025-01-20", "2025-02-17", "2025-04-18", "2025-05-26", "2025-06-19",
  "2025-07-04", "2025-09-01", "2025-11-27", "2025-12-25",
  // 2026
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19",
  "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  // 2027（按规则推算）
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18",
  "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

const iso = (d) => d.toISOString().slice(0, 10);
const at = (s) => new Date(s + "T12:00:00Z");
export const addDays = (s, n) => { const d = at(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const weekday = (s) => at(s).getUTCDay(); // 0 = Sun
export const isTradingDay = (s) => { const w = weekday(s); return w !== 0 && w !== 6 && !NYSE_HOLIDAYS.has(s); };
export const prevTradingDay = (s) => { let d = addDays(s, -1); while (!isTradingDay(d)) d = addDays(d, -1); return d; };
export const nextTradingDay = (s) => { let d = addDays(s, 1); while (!isTradingDay(d)) d = addDays(d, 1); return d; };
export function tradingDaysBetween(from, to) { // 含两端
  const out = []; for (let d = from; d <= to; d = addDays(d, 1)) if (isTradingDay(d)) out.push(d);
  return out;
}
// ISO 周一
export const weekStart = (s) => addDays(s, -((weekday(s) + 6) % 7));
// 简报日 briefFor 早上发，覆盖最近一个已收盘交易日 closeDate。两者不在同一周 → 周报模式（周一，或周一休市时的周二）
export const briefMode = (closeDate, briefFor) => (weekStart(closeDate) !== weekStart(briefFor) ? "weekly" : "daily");
// 周基期 = closeDate 所在周之前的最后一个交易日（上周五）
export const wtdBaseOf = (closeDate) => prevTradingDay(weekStart(closeDate));
// 在 now（多伦多/纽约本地日期）早上运行时，要写的 closeDate 与 briefFor
export function resolveBrief(todayET) {
  const briefFor = isTradingDay(todayET) ? todayET : nextTradingDay(todayET);
  const closeDate = prevTradingDay(briefFor);
  return { closeDate, briefFor, mode: briefMode(closeDate, briefFor) };
}
export const nowET = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === "24" ? "00" : p.hour}:${p.minute}` };
};

// CLI: node scripts/lib/calendar.mjs [YYYY-MM-DD]  → 打印今天该写哪一天
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = process.argv[2] || nowET().date;
  console.log(JSON.stringify({ today, ...resolveBrief(today), wtdBase: wtdBaseOf(resolveBrief(today).closeDate) }));
}
