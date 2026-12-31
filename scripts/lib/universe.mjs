// 扩展数据宇宙：加标的只改这里，fetch.mjs / fill.mjs / 页面自动跟上。
// group 决定在页面/HEAT 里的位置；name 是页面显示名。
export const EQUITY = [
  // 指数
  { id: "rut", sym: "^RUT", name: "Russell 2000", group: "index" },
  { id: "tsx", sym: "^GSPTSE", name: "S&P/TSX", group: "index" },
  { id: "sox", sym: "^SOX", name: "PHLX Semis", group: "index" },
  // 等权 vs 市值加权
  { id: "spy", sym: "SPY", name: "SPY (cap-wt)", group: "breadth" },
  { id: "rsp", sym: "RSP", name: "RSP (equal-wt)", group: "breadth" },
  { id: "qqq", sym: "QQQ", name: "QQQ", group: "breadth" },
  // S&P 11 板块（SPDR）
  { id: "xlk", sym: "XLK", name: "Tech", group: "sector" },
  { id: "xlc", sym: "XLC", name: "Comms", group: "sector" },
  { id: "xly", sym: "XLY", name: "ConsDisc", group: "sector" },
  { id: "xlf", sym: "XLF", name: "Financials", group: "sector" },
  { id: "xlv", sym: "XLV", name: "Health", group: "sector" },
  { id: "xli", sym: "XLI", name: "Industrials", group: "sector" },
  { id: "xlp", sym: "XLP", name: "Staples", group: "sector" },
  { id: "xle", sym: "XLE", name: "Energy", group: "sector" },
  { id: "xlu", sym: "XLU", name: "Utilities", group: "sector" },
  { id: "xlb", sym: "XLB", name: "Materials", group: "sector" },
  { id: "xlre", sym: "XLRE", name: "RealEstate", group: "sector" },
  // 超大盘（"significant movers" 的候选池；earnings 名单外的个股用 fetch --extra 加）
  { id: "nvda", sym: "NVDA", name: "Nvidia", group: "mega" },
  { id: "msft", sym: "MSFT", name: "Microsoft", group: "mega" },
  { id: "aapl", sym: "AAPL", name: "Apple", group: "mega" },
  { id: "amzn", sym: "AMZN", name: "Amazon", group: "mega" },
  { id: "googl", sym: "GOOGL", name: "Alphabet", group: "mega" },
  { id: "meta", sym: "META", name: "Meta", group: "mega" },
  { id: "avgo", sym: "AVGO", name: "Broadcom", group: "mega" },
  { id: "tsla", sym: "TSLA", name: "Tesla", group: "mega" },
  { id: "brkb", sym: "BRK-B", name: "Berkshire", group: "mega" },
  { id: "jpm", sym: "JPM", name: "JPMorgan", group: "mega" },
  // 加拿大大盘（Bay Street 读者）
  { id: "ry", sym: "RY.TO", name: "RBC", group: "canada" },
  { id: "td", sym: "TD.TO", name: "TD", group: "canada" },
  { id: "shop", sym: "SHOP.TO", name: "Shopify", group: "canada" },
  { id: "enb", sym: "ENB.TO", name: "Enbridge", group: "canada" },
  { id: "cnq", sym: "CNQ.TO", name: "CNQ", group: "canada" },
  // 因子（ETF 代理，读相对 SPY 的超额）
  { id: "mtum", sym: "MTUM", name: "Momentum", group: "factor" },
  { id: "vlue", sym: "VLUE", name: "Value", group: "factor" },
  { id: "qual", sym: "QUAL", name: "Quality", group: "factor" },
  { id: "usmv", sym: "USMV", name: "Min Vol", group: "factor" },
  { id: "iwm", sym: "IWM", name: "Small Cap", group: "factor" },
  // 信用（ETF 价格，当日可得；FRED OAS 滞后一天）
  { id: "hyg", sym: "HYG", name: "HY bonds (HYG)", group: "credit" },
  { id: "lqd", sym: "LQD", name: "IG bonds (LQD)", group: "credit" },
  { id: "kre", sym: "KRE", name: "Regional banks", group: "credit" },
];

// 美债 par curve（Treasury 官方 CSV 列名 → id）。收益率一律以此为准（^TNX 只做参考）
export const UST = [
  { id: "ust3m", col: "3 Mo", name: "3M" },
  { id: "ust2", col: "2 Yr", name: "2Y" },
  { id: "ust5", col: "5 Yr", name: "5Y" },
  { id: "ust10", col: "10 Yr", name: "10Y" },
  { id: "ust30", col: "30 Yr", name: "30Y" },
];

// FRED（免 key 的 fredgraph.csv）。单位都是 %，页面按 bp 报变动。ICE OAS 一般滞后 1 个交易日，asOf 会记录实际日期
export const FRED = [
  { id: "hyoas", series: "BAMLH0A0HYM2", name: "HY OAS" },
  { id: "igoas", series: "BAMLC0A0CM", name: "IG OAS" },
  { id: "real10", series: "DFII10", name: "10Y real (TIPS)" },
  { id: "be10", series: "T10YIE", name: "10Y breakeven" },
  { id: "effr", series: "EFFR", name: "EFFR" },
];

// 盘前（premarket.mjs）。group：na = 北美股指期货（Outlook 主表）；cross = 利率/汇率/商品（TSX 的盘前读数也靠它们）；
// other = 默认折叠。Dow 不看（用户要求）。TSX 60 期货（SXF，蒙特利尔交易所）Yahoo 无数据。
// root/exch = 月份合约代码的前缀与交易所后缀（如 BZ + H27 + .NYM = 2027 年 3 月 Brent），
// premarket.mjs 用它找报价当下真正跟踪的月份合约的上一结算（换月次日 ref 不能拿连续序列里旧合约的 bar）。
export const FUTURES = [
  { id: "es", sym: "ES=F", root: "ES", exch: "CME", name: "S&P 500 fut", group: "na" },
  { id: "nq", sym: "NQ=F", root: "NQ", exch: "CME", name: "Nasdaq 100 fut", group: "na" },
  { id: "rty", sym: "RTY=F", root: "RTY", exch: "CME", name: "Russell 2000 fut", group: "na" },
  { id: "zn", sym: "ZN=F", root: "ZN", exch: "CBT", name: "10Y note fut", group: "cross", note: "price; up = yields down" },
  { id: "cl", sym: "CL=F", root: "CL", exch: "NYM", name: "WTI", group: "cross" },
  { id: "gc", sym: "GC=F", root: "GC", exch: "CMX", name: "Gold", group: "cross" },
  { id: "usdcad", sym: "CAD=X", name: "USD/CAD", group: "cross" },
  { id: "dxy", sym: "DX-Y.NYB", name: "DXY", group: "cross" },
  { id: "bz", sym: "BZ=F", root: "BZ", exch: "NYM", name: "Brent", group: "other" },
  { id: "btc", sym: "BTC-USD", name: "Bitcoin", group: "other" },
];
export const OVERNIGHT = [
  { id: "n225", sym: "^N225", name: "Nikkei 225", region: "Asia" },
  { id: "kospi", sym: "^KS11", name: "Kospi", region: "Asia" },
  { id: "hsi", sym: "^HSI", name: "Hang Seng", region: "Asia" },
  { id: "sse", sym: "000001.SS", name: "Shanghai Comp", region: "Asia" },
  { id: "sx5e", sym: "^STOXX50E", name: "Euro Stoxx 50", region: "Europe" },
  { id: "dax", sym: "^GDAXI", name: "DAX", region: "Europe" },
  { id: "ftse", sym: "^FTSE", name: "FTSE 100", region: "Europe" },
];
// 联邦基金期货：未来 N 个月合约，隐含月均利率 = 100 − 价格
export const FED_MONTHS = 7;
