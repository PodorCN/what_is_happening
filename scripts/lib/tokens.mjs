// 数字占位符：正文里写 {{spx.day}}，由 fill.mjs 用 data/<DATE>.json 现值替换——writer 不再手抄数字。
//
// 语法  {{<key>.<field>[|mod[|mod]]}}
//   key   data.closes 的键（spx dji ixic tnx wti brent gold btc dxy vix usdcad…）
//         或 data.ext.equity / ext.rates / ext.macro 的 id（rut tsx sox rsp spy xlk… nvda… ust2 ust10 hyoas real10 be10 effr…）
//         或 pm.<id>（盘前：pm.es pm.nq pm.cl pm.n225 …，来自 data/<DATE>.premarket.json）
//         或 rel.<a>.<b>（a 相对 b 的超额，单位 pp；例：{{rel.rsp.spy.day}} = 等权 − 市值加权）
//   field close | prev | day | wtd | mtd | qtd | ytd | pts（当日点数变动）| wtdpts | mtdpts | qtdpts | ytdpts
//         | wtdbase | mtdbase | qtdbase | ytdbase | asof（实际取值日期 m/d）| name
//         盘前 pm.*: last | ref | pct | chg | time
//   mod   abs（去符号，用于 "fell {{dji.day|abs}}"）| num（只要数字，不带 % / bp / $）| 0 | 1（小数位）
// 收益率/利差类（tnx ust* real10 be10 effr hyoas igoas）的变动自动用 bp；HY/IG OAS 水平也以 bp 显示。
const YIELD = /^(tnx|ust\w+|real10|be10|effr)$/;
const SPREAD = /^(hyoas|igoas)$/;
const INDEX = new Set(["spx", "dji", "ixic", "vix", "dxy", "rut", "tsx", "sox"]);

const comma = (n, dp) => Number(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : "");

export function makeResolver(data, pm) {
  const fxDp = Object.fromEntries(Object.values(data.fx?.pairs || {}).map((p) => [p.id, p.dp]));
  function rec(key) {
    const c = data.closes?.[key], cp = data.computed?.[key];
    if (c) {
      const kind = YIELD.test(key) ? "yield" : key in fxDp ? "fx" : INDEX.has(key) ? "index" : "usd";
      const r = { kind, close: c.today, prev: c.prev, asOf: data.date, base: { wtd: c.wtdBase, mtd: c.mtdBase, qtd: c.qtdBase, ytd: c.ytdBase }, pct: {}, dp: fxDp[key] };
      for (const f of ["day", "wtd", "mtd", "qtd", "ytd"]) r.pct[f] = cp?.[f + "Pct"] ?? (f === "day" ? pctOf(c.today, c.prev) : pctOf(c.today, r.base[f]));
      return r;
    }
    const e = data.ext?.equity?.[key] || data.ext?.rates?.[key] || data.ext?.macro?.[key];
    if (e && !e.error) {
      const kind = SPREAD.test(key) ? "spread" : YIELD.test(key) ? "yield" : INDEX.has(key) || e.group === "index" ? "index" : e.ccy === "CAD" ? "cad" : "usd";
      return { kind, name: e.name, close: e.close, prev: e.prev, asOf: e.asOf, base: { wtd: e.wtdBase, mtd: e.mtdBase, qtd: e.qtdBase, ytd: e.ytdBase }, pct: { day: e.day, wtd: e.wtd, mtd: e.mtd, qtd: e.qtd, ytd: e.ytd } };
    }
    return null;
  }
  const pctOf = (a, b) => (a == null || b == null || !b ? null : +((a / b - 1) * 100).toFixed(2));
  const sgn = (n, s) => (n > 0 ? "+" : n < 0 ? "-" : "") + s;
  function level(r, v, mods) {
    if (v == null) return null;
    const dp = mods.dp ?? (r.kind === "fx" ? r.dp : 2);
    if (mods.num) return r.kind === "spread" ? String(Math.round(v * 100)) : Number(v).toFixed(dp);
    switch (r.kind) {
      case "yield": return `${Number(v).toFixed(2)}%`;
      case "spread": return `${Math.round(v * 100)}bp`;
      case "fx": return Number(v).toFixed(dp);
      case "index": return comma(v, dp);
      case "cad": return `C$${comma(v, dp)}`;
      default: return `$${comma(v, dp)}`;
    }
  }
  function change(r, field, mods) {
    const bpKind = r.kind === "yield" || r.kind === "spread";
    let v;
    if (bpKind) {
      const b = field === "day" ? r.prev : r.base[field];
      v = r.close == null || b == null ? null : Math.round((r.close - b) * 100);
      if (v == null) return null;
      return mods.num ? String(mods.abs ? Math.abs(v) : v) : (mods.abs ? `${Math.abs(v)}bp` : `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v)}bp`);
    }
    v = r.pct[field];
    if (v == null) return null;
    const s = Math.abs(v).toFixed(mods.dp ?? 2);
    if (mods.num) return mods.abs ? s : sgn(v, s);
    return mods.abs ? `${s}%` : sgn(v, s) + "%";
  }
  function points(r, field, mods) {
    const b = field === "day" ? r.prev : r.base[field];
    if (r.close == null || b == null) return null;
    if (r.kind === "yield" || r.kind === "spread") return change(r, field, mods);
    const v = r.close - b, s = comma(Math.abs(v), mods.dp ?? 2);
    return mods.abs || mods.num ? s : sgn(v, s);
  }
  return function resolve(tok) {
    const [path, ...modList] = tok.split("|").map((s) => s.trim());
    const mods = {};
    for (const m of modList) { if (m === "abs") mods.abs = 1; else if (m === "num") mods.num = 1; else if (/^\d$/.test(m)) mods.dp = +m; else throw new Error(`未知修饰符 |${m}`); }
    const parts = path.split(".");
    if (parts[0] === "pm") {
      const [, id, f = "pct"] = parts;
      const x = [...(pm?.futures || []), ...(pm?.overnight || [])].find((q) => q.id === id);
      if (!x) throw new Error(`盘前无 ${id}（先跑 premarket.mjs）`);
      if (f === "pct") { const v = x.pct; if (v == null) return null; const s = Math.abs(v).toFixed(mods.dp ?? 2); return mods.abs ? s + "%" : sgn(v, s) + "%"; }
      if (f === "last" || f === "ref") return x[f] == null ? null : comma(x[f], mods.dp ?? 2);
      if (f === "chg") return x.chg == null ? null : (mods.abs ? "" : x.chg > 0 ? "+" : x.chg < 0 ? "-" : "") + comma(Math.abs(x.chg), mods.dp ?? 2);
      if (f === "time") return x.time;
      throw new Error(`盘前字段 ${f} 不支持`);
    }
    if (parts[0] === "rel") {
      const [, a, b, f = "day"] = parts;
      const ra = rec(a), rb = rec(b);
      if (!ra || !rb) throw new Error(`rel 缺 ${!ra ? a : b}`);
      const va = ra.pct[f], vb = rb.pct[f];
      if (va == null || vb == null) return null;
      const v = va - vb, s = Math.abs(v).toFixed(mods.dp ?? 2);
      return mods.num ? (mods.abs ? s : sgn(+v.toFixed(2), s)) : (mods.abs ? `${s}pp` : sgn(+v.toFixed(2), s) + "pp");
    }
    const [key, field] = parts;
    const r = rec(key);
    if (!r) throw new Error(`data 里没有 ${key}`);
    if (field === "close" || field === "prev") return level(r, r[field], mods);
    if (/^(wtd|mtd|qtd|ytd)base$/.test(field)) return level(r, r.base[field.slice(0, 3)], mods);
    if (["day", "wtd", "mtd", "qtd", "ytd"].includes(field)) return change(r, field, mods);
    if (field === "pts") return points(r, "day", mods);
    if (/^(wtd|mtd|qtd|ytd)pts$/.test(field)) return points(r, field.slice(0, 3), mods);
    if (field === "asof") return md(r.asOf);
    if (field === "name") return r.name || key;
    throw new Error(`未知字段 ${field}`);
  };
}

// 深度替换对象里所有字符串的 {{…}}，返回 { value, errors }
export function fillTokens(obj, resolve) {
  const errors = [];
  const walk = (v, path) => {
    if (typeof v === "string") return v.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, tok) => {
      try { const r = resolve(tok); if (r == null) { errors.push(`${path}: {{${tok}}} 取值为空`); return m; } return r; }
      catch (e) { errors.push(`${path}: {{${tok}}} ${e.message}`); return m; }
    });
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}.${i}`));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]));
    return v;
  };
  return { value: walk(obj, ""), errors };
}
