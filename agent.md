# Agent — 每日 Morning Brief（Bay Street Updates）生成流程

> **目标**：每个交易日早上 **6:30（多伦多/纽约时间）前全部就绪**（网页 + 一页打印讲稿，已复审、期货已刷新）的晨报：
> ① **What Happened** —— 上一交易日（周一 = 上一整周）的股市 **40 秒**口播总结；
> ② **Today's Outlook** —— **20 秒**口播 + 股指期货与隔夜海外、今天的数据/财报日历、今天要盯的 3–5 件事；
> 其余（MTD/QTD/YTD 窗口、链、热力图、利率/信用/Fed 定价、因子/广度、thesis log）是支撑材料。
> 架构：**`shell.html` → `index.html` 是壳（不存数据）+ `snapshots/*.json` 是数据**。加新的一天 = 加一个 json，不改网页。
> **数字原则（2026-12 改版）**：正文里的数字一律写 `{{token}}`，由 `scripts/fill.mjs` 从 `data/` 填入；kpi/tbl/HEAT/序列写 `"auto"`。
> 写手只写文字和判断；data 里没有的数字（共识预期、盘中点位、公司指引）必须在同条 news / calendar 里给出处。

## 0. Repo 结构

```
shell.html                  # 页面模板（改样式/布局只改这里，再跑 build-shell）
index.html                  # 壳 + 内嵌最新快照（build-shell 生成）
drafts/TEMPLATE.json        # v2 草稿模板（复制成 drafts/<DATE>.json 再写）
drafts/YYYY-MM-DD.json      # 当天草稿：文字 + {{token}} + "auto"（这是 writer/fixer 编辑的源文件）
snapshots/YYYY-MM-DD.json   # fill.mjs 生成的成品（v2 不要手改；v1 历史文件照旧）
snapshots/index.json        # 快照清单（升序）
data/YYYY-MM-DD.json        # 收盘数据：closes/computed（核心 10 个）+ ext（板块/超大盘/加拿大/因子/信用 ETF、Treasury par、FRED）
data/YYYY-MM-DD.premarket.json  # 盘前：股指期货/跨资产/隔夜海外/联邦基金期货（premarket.mjs）
scripts/lib/calendar.mjs    # NYSE 交易日历；`node scripts/lib/calendar.mjs` 打印今天该写的 closeDate/briefFor/mode
scripts/lib/universe.mjs    # 扩展数据宇宙（加标的只改这里）
scripts/lib/tokens.mjs      # {{token}} 语法与格式化（看文件顶部注释）
scripts/fetch.mjs           # 拉收盘数（Yahoo + Treasury + FRED）；--ext-only / --extra=ORCL,ADBE / --prev-only
scripts/premarket.mjs       # 拉盘前数
scripts/fill.mjs            # drafts + data + premarket → snapshots（含 AUTO 块与 FX）
scripts/build.mjs           # 校准表（核对用）
scripts/lint.mjs            # 文案/数字/完整性 lint（ERROR 阻断 commit）
scripts/build-shell.mjs     # shell.html + 最新快照 → index.html
scripts/verify.mjs          # 校验 index.html
scripts/review-status.mjs   # ledger → review/status.json（页面的 Draft/Under revision 横幅读它），并重建最新一天的打印版
scripts/print.mjs           # 一页黑白讲稿：print/<DATE>.html + .pdf（Letter，按讲的顺序，自动缩放到一页）
print/YYYY-MM-DD.html|.pdf  # 晨会打印用；网页 "Print one-pager" 按钮打开它
scripts/fx.mjs              # 单独重注 FX 块（v2 里 fill 已自动做）
WRITING.md                  # 怎么写口播（c1 / speak / c4 / calendar）：预算、结构、include/exclude、怎么把信息串起来、好坏范例。writer/fixer/reviewer 每次必读
review/PRINCIPLES.md        # ≤30 条长期规则（写手与 reviewer 必读，先读这个）
review/LESSONS.md           # 逐条历史错误档案（查证用，不必每天通读）
review/ledger.json          # 每天的 review 记录
review/status.json          # 派生：每天 pass / fixed / revise
review/known-gaps.json      # 已知缺快照/缺 review 的日期（lint 规则 31 读）
```

## 0.1 晨报内容规格（v2，最重要的一节）

> **使用场景**：每天在晨会上口头做 market update。听众有 AVP、VP，也有固定收益、信用、商品、多资产等**其他资产类别**的同事。
> 所以：讲人话、给结论；用公司名而不只是 ticker；术语第一次出现给一句解释；每段至少一句"这对其他资产意味着什么"。
> **不看 Dow**：正文、自动表格、热力图、期货表都不放 Dow（lint 规则 28b 会提醒）；指数用 S&P 500、Nasdaq、Russell 2000、TSX。

> **怎么写以 [`WRITING.md`](WRITING.md) 为准**（结构、取舍、衔接、范例、自检清单）。本节只列"必须有什么"；两者冲突时以 WRITING.md 为准。

| 段落 | 时长 | 词数 | 数字 | lint |
|---|---|---|---|---|
| What Happened `c1` | **40 秒** | 日报 90–110，周报 90–115（>140 ERROR） | ≤8 个 | 28 / 28c |
| Outlook `speak` | **20 秒** | 40–55（>70 ERROR） | ≤4 个 | 28b / 28c |
| `c4` What to watch | 不念，被问到才用 | ≤3 条（>4 WARN） | — | 28c |
| `calendar` | 不念，看表 | ≤5 行，只放 tier 1/2 | — | 28c / 30 |

### What Happened（`P.today.c1` + `tone`）
- 按 **40 秒口播**写（≈150 词/分钟 → 约 100 词）：日报 90–110 词，周报（周一）90–115 词（lint 规则 28）。一段，不用列表；5–7 句，每句 ≤22 词。
- **第一句定调**：`Risk-on` / `Risk-off` / `Mixed` + 一句为什么（同时把 `tone` 字段设成 risk-on / risk-off / mixed）。
- 必须覆盖（lint 规则 29 会提醒漏项）：
  1. **主驱动**：涨/跌的原因，一条主线（能同时解释股、债、油、美元的那条）；
  2. **指数**：S&P 500、Nasdaq、**TSX**（必提），Russell 2000 有分化时提；不写 Dow；
  3. **显著个股**：超大盘单日 |涨跌| ≥3%（周报 ≥5%）都要点名；财报股写反应（股价 move 用 `{{tkr.day}}`，财报要点写进 `earnings[]`）；
  4. **相对表现**：等权 vs 市值加权差 ≥0.5pp 时必须写（`{{rel.rsp.spy.day}}`）；小盘 vs 大盘、成长 vs 价值有意思时写；
  5. 一句跨资产（给其他资产类别的同事）：10Y（Treasury par）、信用利差、油、美元 / USD/CAD 里与主线有关的那个，说清方向和含义。
- 周报模式（briefFor 是周一或周首交易日，`calendar.mjs` 给出 mode=weekly）：讲整周，数字用 `.wtd`，按"周初→周中关键日→周五"顺序；KPI 自动切成 1W。
- 40 秒放不下全部 → 按 WRITING.md §3 的删减顺序砍；砍掉的数字留在页面表格里（自动生成），不进口播。
- 不写：没有结论的流水账、只有方向没有原因的句子、ticker（说公司名）、`up +1.2%` 这种双重符号、页面表格里已经有的长串数字（正文最多 8 个数）。

### Today's Outlook（`P.today.speak` + `calendar` + `c4`）
- **先是 20 秒口播 `speak`**（40–55 词，≤4 个数，3 句，lint 规则 28b）：① 期货怎么开（一句，最多 2 个数）② 今天最重要的一件事（带 ET 时间，以及什么结果算 surprise）③ 一个要盯的点位或接住 What Happened 的那条线。会上先念这一段，再看表。
- **只关注北美期货**：主表是 S&P 500 / Nasdaq 100 / Russell 2000 期货，下面是 10Y 国债期货、WTI、黄金、USD/CAD、DXY（TSX 开盘方向靠这几项判断，Yahoo 没有 TSX 60 期货）。
  亚洲、欧洲、Brent、比特币默认**折叠**；任何一项 |涨跌| ≥2% 页面会自动展开，或者 writer 把 `overseas` 设成 true（例如日本央行意外、欧洲银行危机）。海外只有在这种情况下才进 speak。
- **期货/隔夜/Fed 定价表全自动**（premarket.mjs），writer 不手填；正文引用用 `{{pm.es}}`、`{{pm.nq}}`、`{{pm.rty}}`、`{{pm.cl}}`、`{{pm.usdcad}}`。
- `calendar[]`：今天（ET）会动市场的事件，**最多 5 行**，只放 WRITING.md §6 的 tier 1/2（tier 3：预录讲话、短期国债拍卖、TIC 等不放）——美国数据（时间、共识、前值）、加拿大数据、Fed/BoC 讲话与会议、国债拍卖、重要财报（盘前/盘后）。每条 `{time, event, cons, prior, why, src, u}`，`why` 写"什么结果会改变今天的交易"。
  来源优先级：官方发布日程（BLS/BEA/Census/Statistics Canada/Fed/BoC）定时间；共识用 Reuters/Bloomberg/MarketWatch/Econoday 的日历；财报日用公司 IR 页或 Nasdaq 财报日历。没有共识写 "—"，不编。
- `c4`：**最多 3 条** "What to watch"，每条写成**条件 → 含义**，并给**关键点位**（如 "S&P Q4 low 6,910"、"Brent $80"）；最后一条可以是今天的风险点。不要复述昨天。
- 没有重要数据的日子，calendar 可以只写财报或空数组，c4 写清"今天由什么驱动"。

### 支撑材料
- **Rates, Credit & Fed Pricing**（自动）：Treasury 曲线、2s10s、10Y 名义变动 ≈ 实际利率 + 通胀预期的拆分、HY/IG OAS（FRED，常滞后一天，页面会标日期）、HYG/LQD/KRE、联邦基金期货隐含路径。股市讲"融资/信用出问题"时，正文必须拿这里的信用数据验证或证伪。
- **Under the Hood**（自动）：因子 ETF 相对 SPY 的超额、等权/市值/QQQ、11 个板块。
- **THESIS**（手写，顶层数组）：3–5 条正在交易的主线假设，每天标 `strengthened / weakened / unchanged / invalidated`，非 unchanged 必须写当天证据（lint 规则 32）。主线被证伪就标 invalidated 并在下一天删除。
- **VAL**（可选，手写）：`{asOf, rows:[["S&P 500 fwd P/E","21.3x","5y avg 19.9x"]], src, u}`——只填有出处的数（FactSet Earnings Insight、S&P DJI、Yardeni 等），每周更新一次即可。
- **板块对指数的贡献**：尚未实现——需要可靠的 S&P 板块权重来源（S&P DJI 月度 factsheet）。在拿到可核对的权重来源前不要用估算权重写贡献度。

## 1. 思路：我是怎么收集的

定位是 **Bloomberg 编辑视角**，只回答四个问题：发生了什么、为什么（传导链）、数据怎么走、我该怎么办。
收集顺序固定，先框架后细节，避免被单条新闻带偏：

0. **先查今天的日历**：今天 ET 的数据发布（时间/共识/前值）、Fed/BoC 讲话、国债拍卖、盘前盘后财报——写 Today's Outlook 用。
1. **先定涨跌**：搜 `stock market today <date> S&P 500 Nasdaq`，拿到三大指数涨跌幅、VIX，确认今天是 risk-on 还是 risk-off。
2. **再找导火索**：搜 `Bloomberg market news <date>`，找日内主线（9/28 就是 Trump 拒伊朗方案）。主线必须能解释股债汇商的**联动**，解释不了联动的不是主线。
3. **再挖分化**：读收盘细节帖，找指数内部的分裂——涨的板块/个股是谁、跌得最惨的是谁、反常的是谁（9/28：能源独涨、NVDA 独涨、黄金反常跌）。分裂处就是第 2、3、4 条链。
4. **最后找缓释**：什么因素让今天没更糟（沙特复供、中美关税清单），这是反转触发器，单列一条链。

来源分级（按信任度排序，高优先级对不上就降级采用）：

| 级别 | 来源 | 用途 |
|---|---|---|
| 收盘帖 | Investopedia 当日帖、Barron's Live | 指数/收益率/个股/板块/商品全量数字，一天只读这两篇基本够 |
| 通讯社 | Reuters、AP | 导火索事实（拒案、美元、油价），写进 Facts 首选 |
| 大报 | WSJ、NYT、CNBC | 补充细节（FAA、回购金额、Fed 措辞） |
| 数据 | Yahoo `^GSPC/history`、WSJ DJIA historical、FRED DGS10 | MTD/QTD/YTD 基线，交叉核对收盘帖数字 |
| 日历 | BLS/BEA/Census/StatCan/Fed/BoC 发布日程；Reuters/MarketWatch/Econoday 经济日历；公司 IR 页、Nasdaq 财报日历 | Today's Outlook 的时间、共识、前值 |
| 平替 | Bloomberg 同源 wrap 的转载（swissinfo、FinancialJuice） | Bloomberg 原文常付费墙，用同文转载代替，不编 URL |

核对铁律：**关键数字至少两个来源对上才写**（如 S&P 收盘点位：Yahoo 历史表 vs Investopedia 收盘帖）；
**URL 必须是搜出来或读过的真链接**，绝不凭记忆编；拿不到的数据记 `null` / 写约数并标注 `~`。

来源纪律：Yahoo 的 `/quote/.../history` 页是**数据**，只用来给收盘数背书，不算新闻来源；事实句优先通讯社与一线财经媒体，聚合站/内容农场（Wisevoter、First Feed News 之类）不用。

## 2. 思路：我是怎么整理的

### 2.1 四问即四节
v2 today 档：`What Happened`（40 秒定调）→ `Today's Outlook`（期货/日历/要盯什么）→ 利率信用与 Fed 定价 → 结构（因子/广度/板块）→ thesis → 热力图 → 链（因果证据）。窗口档沿用：`1·发生了什么` → `2·热力图` → `3·多链+Facts` → `4·怎么办`。
顺序是刻意的：先给结论，再给证据，最后给动作。

### 2.2 Chain 设计原则
- **一条主链 + N 条辅链**，主链标 `MAIN`，解释当日 60% 左右波动；辅链解释分裂和反常。
- `steps` 只放传导节点（5~6 个，箭头连接），每个节点是事实不是观点。
- 每条链下挂 `news[]`，每条事实 = **时间 + Fact（一句话）+ 来源直链**，让读者自己能验算因果。
- 链的数量按信息量定，不套模板：9/28 是 5 链（主链/AI分化/个股雷/美元绞杀/缓释），平淡的日子 3 链也行。
- 个股只收录**拖累指数或异动最大**的 2~3 只（如 BA -7% 拖 Dow、MDB -18%），妖股（KOD +180%）一笔带过。

### 2.3 四个周期的叙事分工（不重复）
- **today**：讲日内传导，动词是"证伪/熄火/绞杀"，颗粒度到个股和基点。
- **MTD**：讲月内 regime 变化，动词是"反转/切换"（9 月：从 price-cut 到 price-hike），点出月内最高点和反转日。
- **QTD**：讲季度三段论（7 月吃财报 → 8 月滞涨 → 9 月回吐），回答"季度涨幅保住了吗"。
- **YTD**：讲年度双引擎和最大变量（AI+盈利 vs 利率+战争），回答"基本盘坏没坏"。
- MTD/QTD/YTD 的 chains 是**增量视角**，不复述 today 的日内细节。
- **季度首月（1/4/7/10 月）MTD 与 QTD 同基期、数字完全相同**：QTD 不得是 MTD 的改写版。MTD 讲"这个月发生了什么"；
  QTD 讲"这个季度相对上季末站在哪、还剩哪些关口"（对比上季末的格局、季内剩余的 FOMC/财报季/数据日程、季度涨幅的风险点）。
  `lint.mjs` 用整档用词重合度检测（>0.30 告警）。

### 2.5 窗口档每日重写协议（"复制昨天文件"的边界）

§3 允许复制昨天的快照做起点——这只适用于**结构和数字骨架**。窗口档（mtd/qtd/ytd）的文字是累积错误的主要来源
（10/15 复盘：S&P "两次新高"其实是 Nasdaq 的、"Week Two" 在第三周、10/9 的广度警告原样挂了五天、"Warsh tonight" 进了 YTD）。
每天对窗口档的**每一句** `h/d/c1/c4/kpi/chains[].t/d/steps` 过下面五问，任何一问答不上就改写或删除：

1. **时间词还对吗？** "week two / first week / eleven sessions / this month's first …" 按今天的窗口重新数（交易日数 = `labels.length-1`）。
   描述当前状态的标签必须随日推进；特指某一周时写日期区间（"10/5-9"）。
2. **是当日内容吗？** "tonight / this morning / 今天的板块涨跌 / 当日事件" 只属于 today 档。窗口档只写窗口级的计数、区间、对比。
3. **主语对吗？** "record close / fastest since / highest since" 类断言必须在**同一子句**点名指数或口径（S&P vs Nasdaq、m/m vs y/y、收盘 vs 盘中），
   并与 `data`/`labels` 序列可核对（`lint.mjs` 自动比对 S&P 序列的新高次数）。
4. **还成立吗？** 连续 ≥3 天没改的论断（`lint.mjs` 会列出来），用**今天的窗口数据**重验一次：
   当时的论据（如"广度最窄"）是否已被新数据推翻？区间/上下限（"5.2-5.35% is the band""ceiling held"）是否已被本档自己写的数字突破？
   只要本档任何一处数字落在区间外，区间断言就不能留。
5. **基准写清了吗？** 概率/预期类变化（FedWatch、共识）必须写**相对窗口期初或事件前**的净变化（"22% pre-CPI → 37% peak → 29%"），
   不能只拿事件后峰值作对照然后说"faded/fell"。

另外两条硬规则：
- `news[].time` 标**事件发生日**，不是文章 URL/发布日期（周一的文章回顾周五 → `10/9 close`）。
- 改写时删掉的具体内容，替换句必须仍含**可核对的对象/数字/日期**；"escalation kept coming — another round of the same fight" 这类空话等于删除，宁可直接删掉该 step。

### 2.4 热力图取舍
只放 `名字 + return`，颜色二值（`+`绿/`-`红），不要深浅、不要横条——扫一眼只分涨跌。
v2 由 fill.mjs 自动生成（`"HEAT": "auto"`）：US & Canada 指数（含 TSX、等权−市值差）/ S&P 板块 / Treasury 利率 / 信用与通胀（OAS、实际利率、breakeven）/ 商品全球加密。v1 手写时分组固定四组，板块注明"11 仅 N 红"交代广度。
货币对不进热力图（DXY 仍留在商品组做美元总览），单独放在 Currencies 卡片，见 §2.6。

### 2.6 货币对（Currencies 卡片）
- **数据全自动**：`fetch.mjs` 拉 USD/CAD、USD/JPY、USD/EUR、USD/CNY、CAD/CNY 的 YTD 日线 → `fx.mjs` 注入快照 `FX` 块 →
  页面按档切片：Today 档 = 近 ~2 周走势 + 日环比；MTD/QTD/YTD = 基期起走势 + 窗口涨跌 + 区间高低。**writer 不手填任何 FX 数字。**
- **报价方向 = 名字方向**：USD/CAD +0.5% = 美元兑加元升 0.5%（加元贬）。USD/EUR 是按用户要求的方向；市场惯例报 EUR/USD，
  卡片同时显示倒数。正文提到欧元时写清是哪个方向，不要把 EUR/USD 的涨写成 USD/EUR 的涨。
- **叙事**：货币对只在它是当日/窗口驱动因素时进 chains（例：日元干预或 BOJ、油价 → 加元、人民币中间价、美元随收益率走），
  数字从 `build.mjs` 校准表的 FX 行抄（或 `fx.mjs` 输出）；`lint.mjs` 会把文中 "USD/JPY +x%" 与序列现算比对。
- 加新货币对：只改 `scripts/fetch.mjs` 顶部的 `FX_PAIRS`（Yahoo 代码、显示名、小数位），下游自动跟上。

## 3. 快照 schema（v2 草稿，写文件前对照 drafts/TEMPLATE.json）

```json
{
  "date": "2026-12-11",            // closeDate：覆盖的那个收盘日
  "briefFor": "2026-12-14",        // 发布日（早上）；省略时 fill 取下一交易日
  "label": "2026-12-11 Morning Brief",
  "foot": "…出处与口径…",
  "THESIS": [{ "id": "…", "thesis": "…", "since": "2026-10", "status": "weakened", "evidence": "…{{brent.wtd}}…" }],
  "VAL": { "asOf": "…", "rows": [["…","…","…"]], "src": "…", "u": "https://…" },
  "P": {
    "today": { "h": "…", "d": "…", "tone": "risk-off", "badges": ["S&P {{spx.close}} {{spx.day}}"],
      "c1": "<p>40 秒口播，90–110 词，见 WRITING.md…</p>",
      "speak": "20 秒 Outlook 口播，40–55 词…{{pm.es}}…",
      "overseas": false,
      "earnings": [{ "tkr": "AVGO", "name": "Broadcom", "key": "avgo", "when": "12/10 after close", "note": "…", "src": "Reuters", "u": "https://…" }],
      "calendar": [{ "time": "8:30", "event": "US CPI (Nov)", "cons": "+0.3% m/m", "prior": "+0.2%", "why": "…", "src": "…", "u": "https://…" }],
      "c4": "<ul class='play'><li>…</li></ul>",
      "kpi": "auto", "tbl": "auto", "labels": "auto", "data": "auto",
      "chains": [{ "t": "① …", "main": 1, "steps": ["…"], "d": "…", "news": [{ "time": "12/11", "fact": "…", "src": "Reuters", "u": "https://…" }] }] },
    "mtd": { "h": "…", "d": "…", "badges": [], "c1": "…", "c4": "…", "kpi": "auto", "tbl": "auto", "labels": "auto", "data": "auto", "chains": [] },
    "qtd": { … }, "ytd": { … }
  },
  "HEAT": "auto"
}
```

fill.mjs 输出的快照另含：`v: 2`、`mode`（daily/weekly）、`AUTO`（movers/rates/macro/credit/premarket，页面直接渲染）、`FX`。
- `earnings[].key` 必须是 data 里有的 id：超大盘/加拿大大盘已在宇宙里，其他公司在 fetch 时加 `--extra=TKR`。
- 窗口档（mtd/qtd/ytd）文字规则不变（§2.3、§2.5）；数字同样用 `{{spx.mtd}}` 之类 token。
- v1 历史快照（无 `v` 字段）保持原样，页面照旧渲染。

## 4. 每日流程 + 推 GitHub（照抄）

> **先定日期**：`node scripts/lib/calendar.mjs` → `{closeDate, briefFor, mode}`。DATE = closeDate。
> - `snapshots/DATE.json` 已存在且是 v2（有 `"v": 2`）→ **已发过：跳过并说明**（正常情况，不是失败）。
> - 已存在但是 v1（17:00 旧流程写的，例如 2026-12-11）→ 升级：以旧快照的窗口档与链为底稿写 `drafts/DATE.json`，data 用 `--ext-only` 补齐，其余照下面跑。
> - 不存在 → 照下面跑。
> 清晨跑的好处：期货日线已修订成结算价、FX 的 DATE bar 已定稿、Treasury par curve 已发布——17:00 流程的大部分取数错误不会再出现。

```bash
eval "$(node scripts/lib/calendar.mjs | node -e 'const j=JSON.parse(require("fs").readFileSync(0));console.log(`DATE=${j.closeDate}; BRIEF=${j.briefFor}; MODE=${j.mode}`)')"

# 1) 收盘数（已有 data/$DATE.json 说明人工定稿过 → 只补 ext，不覆盖结算价/换月基期）
[ -f data/$DATE.json ] && node scripts/fetch.mjs $DATE --ext-only --extra=TKR1,TKR2 || node scripts/fetch.mjs $DATE --extra=TKR1,TKR2
node scripts/build.mjs $DATE        # 校准表；dayPct=null → fetch.mjs $DATE --prev-only
# 2) 盘前（04:00–09:30 ET 之间跑，表头显示取数时间；06:00 的 fixer 任务会再刷新一次）
node scripts/premarket.mjs $DATE
# 3) 读新闻（§1）+ 查今天的日历（§0.1），写 drafts/$DATE.json（复制昨天的草稿或 drafts/TEMPLATE.json）
#    snapshots/index.json 末尾追加 "$DATE"（升序、不重复）
# 4) 生成 + 校验
node scripts/fill.mjs $DATE         # token 有一个取不到就 exit 1
node scripts/print.mjs $DATE        # 一页股票打印版；PDF 超过 1 页会 exit 1（缩短 c1/speak）
node scripts/lint.mjs $DATE         # ERROR 清零；WARN 修掉或在 commit body 写 lint-ack
node scripts/build-shell.mjs $DATE
node scripts/verify.mjs
```

推 GitHub（本 repo：`origin`，分支 `main`）：

```bash
git add drafts/$DATE.json snapshots/ data/$DATE.json data/$DATE.premarket.json index.html print/$DATE.html print/$DATE.pdf
git commit -m "brief($DATE→$BRIEF): <一句话主线>"
git push origin main
```

- **打印版 = 会上用的讲稿（speaker sheet）**：Letter 竖版、黑白、一页，按讲的顺序排——
  ① Yesterday / Last week：标题、c1 口播稿（大字，行情数字自动加粗，标注约几秒/几词）、指数数字条（S&P、Nasdaq、Russell、TSX、等权 vs 市值）、个股一行（`earnings[]` 优先，可加 `name` 字段显示公司名）、板块最好/最差各 3 个；
  ② Today：speak 口播稿（大字）、北美股指期货数字条（含取数时间）、关键时间（calendar 前 4 条）、"If asked" 观察点（c4，小字）；
  剩余空间是 Notes 横线，会上手写。只看股票，利率/信用/FX/商品在网页版——所以 c1 和 speak 要能直接照着念。字号 11pt→8pt 自动缩，PDF 必须 1 页。没装 playwright 的机器只生成 HTML，浏览器 Ctrl/Cmd+P 也是一页。
  页眉印着 Draft / Reviewed；reviewer、fixer 跑 `review-status.mjs` 时会自动重建，会前打印的就是最终版。
- 推上去后页面会显示 **Draft** 横幅，直到 reviewer PASS 或 fixer 修完（`review/status.json` 更新）——读者知道哪些数字还没复核。
- commit 信息格式：`brief(closeDate→briefFor): 主线一句话`；v1 历史 commit 是 `wrap(...)`。
- `lint.mjs` 有 ERROR 时**禁止 commit**。WARN 要么修掉，要么在 commit body 加 `lint-ack:` 段逐条写理由。
- 若 `fetch.mjs` 拉不到数：用收盘帖原文数字手填 `data/$DATE.json`，缺失记 `null`，commit 信息加 `(manual)`；token 取不到时 fill 会报错，对应句子改写成不含该数字。
- 改了 data（结算价修订、换月基期）后必须重跑 `fill → lint → build-shell → verify`，不要直接改 snapshots。

## 5. 三个定时任务的执行步骤

Hermes 里每个任务的 prompt 只写一句"按 agent.md §5 的 <writer|reviewer|fixer> 任务执行"，具体步骤以这里为准（改流程只改这一节，不用动 Hermes）。

### writer（04:30）
1. `node scripts/lib/calendar.mjs` → today / closeDate / briefFor / mode。briefFor ≠ today（休市）→ 回复"今天休市"结束；`snapshots/<closeDate>.json` 已是 v2 → 回复"已发过"结束；是 v1 → 按 §4 升级。下文 DATE = closeDate。
2. 读 `WRITING.md` 和 `review/PRINCIPLES.md`。按 §1 收集上一交易日（weekly = 整周）的新闻：主驱动、显著个股、财报股；以及今天 ET 的数据/财报/Fed·BoC 讲话（时间、共识、前值、出处）。
3. 拉数：`data/DATE.json` 已存在 → `fetch.mjs DATE --ext-only --extra=<财报股>`，否则 `fetch.mjs DATE --extra=<财报股>`；再跑 `build.mjs DATE`、`premarket.mjs DATE`。
4. **第一阶段：先写会上要念的东西**（复制上一份草稿或 TEMPLATE 成 `drafts/DATE.json`）：tone、c1（40 秒）、speak（20 秒）、calendar（≤5 行）、c4（≤3 条）、earnings（含 name）、today 档主链。照 WRITING.md 的结构写，写完按 WRITING.md §9 自检。数字全用 `{{token}}`，表格写 `"auto"`；不编 URL 不编数字。
5. `snapshots/index.json` 追加 DATE → `fill` → `print`（必须 1 页）→ `lint`（0 ERROR；WARN 修掉或写 lint-ack）→ `build-shell` → `verify`。
6. 按 §4 的 git 命令提交 `brief(DATE→briefFor): 主线一句话` 并 push，**目标 05:05**——讲稿先上线，后面出问题也有东西可打印。
6b. **第二阶段（时间允许）**：THESIS、窗口档按 §2.5 重写、额外的链。改完重跑第 5 步，提交 `brief(DATE): support sections` 并 push，**最晚 05:25**。到 05:20 还没做完就停，未做的写进给 reviewer 的输出。
7. 输出给 reviewer：DATE、briefFor、mode、commit、WARN/ack、最没把握的 1–3 处。

### reviewer（05:30）
writer 跳过 → 回复"无需复审"结束。只读不写业务文件（drafts/、snapshots/、data/）。
1. `lint.mjs DATE`：ERROR 记 major；WARN 没有成立的 lint-ack → 记 finding。
2. 按 §7 必查项和 `WRITING.md` §9 自检清单复审，时间优先给：定调 vs 数据方向 → 主驱动能否解释股债油汇 → 是否漏掉重大事件或超大盘大幅异动 → c1/speak 能否在 40/20 秒内照念（结构、衔接、数字个数、有没有 ticker）→ Outlook 日历时间/共识/出处 → 无 data 来源的数字是否有出处 → 窗口档 §2.5 → `print/DATE.pdf` 是否 1 页可读。
3. 按 §7 重要性门槛定 severity；只有 minor → PASS。
4. 在 `review/ledger.json` 追加记录（resolved:false），跑 `node scripts/review-status.mjs`，提交 `review(DATE): PASS|REVISE (N findings, M major)`（只 add review/ 与 print/），push。
5. 输出给 fixer：verdict 与每条 finding 的位置和应改值。

### fixer（06:00，每个交易日都跑：先修 REVISE，再刷新期货）
writer 跳过（休市/已发过）→ 回复"无需处理"结束。**06:25 前必须 push**——6:30 要能直接打印。
0. **不管 PASS 还是 REVISE，都刷新盘前**：`node scripts/premarket.mjs DATE`。writer 04:30 拉的期货到会前已过时。
   speak / c4 里描述期货方向的措辞（"flat" "higher" "lower"）如果与新数字不符，就改 `drafts/DATE.json` 里的措辞（数字本身是 token，会自动更新）。
   reviewer 判 PASS 时：跳过下面的 1、2、4、5，只做 3，然后 `git add drafts/DATE.json data/DATE.premarket.json snapshots/ index.html print/`，commit `premarket(DATE): refresh HH:MM ET` 并 push（不动 ledger）。
1. 读 ledger 里 DATE 未 resolved 的 findings，按类修（grep 全草稿同一模式一次修完）。
2. 只改 `drafts/DATE.json` 或 `data/DATE.json`，不直接改 snapshots/；替换句必须仍带可核对的对象/数字/日期。改 c1/speak 时按 WRITING.md 的预算写，改完不能超时。
3. `fill` → `print` → `lint` → `build-shell` → `verify`（0 ERROR、1 页）。
4. 每条 rule 追加进 `review/LESSONS.md`；同类第二次出现评估写进 lint；判断类规则并进 PRINCIPLES（≤30 条）。
5. ledger 追加一轮 PASS、resolved:true，跑 `review-status.mjs`，`git add drafts/ data/ snapshots/ index.html print/ review/ scripts/`，提交 `fix(DATE): F1-Fn 一句话` 并 push，`git log --oneline -1` 确认。

## 6. 坑

> 这份清单是**症状级**的。累积的**防错规则**（每次 review 抓到的真实错误）单独维护在
> `review/LESSONS.md` —— 写快照前必须逐条对照，那里才是长期记忆。

- `^TNX`（10Y）：Yahoo 报价可能是 ×10（52.4）、也可能已是百分数（5.24）；`fetch.mjs` 自动判别（>20 才 ÷10），手工取数先看数量级。
- **Brent 换月陷阱**：Yahoo `BZ=F` 在换月日会切到下一合约——9/29 序列从 105.28 直接跳到 95.76（-9% 是换月假象，不是真实跌幅）。写快照时 Brent 用新闻口径的前月价并标 `~`（如 `~$102.6`），或注明 most-active；**不要**直接引用 Yahoo 的 Brent 日环比 / MTD%。
- **清晨流程**：fetch 在次日 04:30 左右跑，DATE 的期货 bar 一般已修订为结算价，但仍要与通讯社 settled 句核一次（换月日尤其）。
- **周基期**：`bases.wtdBase` = 上周最后一个交易日（`calendar.mjs wtdBaseOf`），周报的 `.wtd` token 都以它为分母。
- **FRED 滞后**：HY/IG OAS 与 TIPS 实际利率通常比 DATE 晚一天，页面标 as of；正文引用时写日期。
- **未收盘日期 fetch 会返回旧数据**：`today` = 上一交易日收盘（期货/加密等 24h 品种 = 进行中的部分 bar）；生成任何快照前先按 §4 判定 DATE，拿不准就看 Yahoo 日线最后一根 bar 的日期是否 = DATE。
- MTD 基线 = 上月最后**交易日**（不是 1 号），周末 `yahooClose` 自动回退；周一的 today 对比的是上周五。
  `fetch.mjs` 现在还会把 `bases.mtdBase/qtdBase` 的**标签**回退到 ≤ 月末/季末的最后一根真实 bar（2026-10-31 周六 → 10/30），
  FX 卡片的基期标签直接跟 data 的 bases 走；`lint.mjs` 会断言每个货币对序列都含这三个基期日期，标签写成日历月末就报 ERROR。
- Gold 区分期货/现货，本 repo 用期货并注明口径。
- **FX 收盘口径**：外汇 24 小时交易，没有"收盘价"。Yahoo FX 日线按伦敦日期归档；清晨流程里 DATE 那根 bar 已在伦敦午夜定稿（旧 17:00 流程取的是 fetch 时点报价），
  之后 Yahoo 还会继续更新到伦敦午夜——所以**次日重拉时昨天的 FX 值会略有漂移（通常 <0.1%）**，属正常，不算跨日不连续。
  正文写 FX 数字以当天 data 为准，注明 "~NY close" 口径即可。
- FX 序列只保留周一至周五；美股休市日（感恩节等）外汇照常有 bar，所以 FX 交易日数可能比 S&P 多一天。
- Yahoo v8 偶发 429，加 `User-Agent` + 重试；失败走 §4 的 manual 流程。
- **日环比的分母**：`fetch.mjs` 的 `prev` 取**上一交易日 `data/<prevDate>.json` 里的定稿 `today`**，不是 Yahoo 当天的日线 bar——
  期货的 Yahoo 日线是未修订值（Brent 还会串合约，10/26 给 110.24 vs 结算 115.81），BTC 的日线是 UTC bar（与 4pm ET 差 −1.80% vs −1.98%）。
  拿 Yahoo 日线当分母会造出假涨跌幅；缺历史文件时才回退 Yahoo 并打 WARN。
- 改样式只改 `shell.html`，改完必跑 `build-shell`，否则 `index.html` 还是旧的。
- 本机无 python，用 node（v22 已验证）；`file://` 双击只能看内嵌快照，切日期必须 http 服务。

## 7. 复审流程（writer 之后的闭环）

快照不是生成完就算完。每天的自动流程是 **04:30 writer → 05:30 reviewer → 06:00 fixer（修 REVISE + 刷新期货）**，06:30 前全部就绪，见 §5.1。

```
review/
  LESSONS.md          # 累积的防错规则（跨日期累积，唯一长期记忆）
  ledger.json         # 每天的 review 记录：verdict、findings、是否已修
```

**职责边界（三者互不越权）**：

- **writer**（04:30）：只生成 + push 快照。开工前读 `review/PRINCIPLES.md`（LESSONS.md 是档案，查具体品种/口径时再翻）。
- **reviewer**（05:30）：**只读不写业务文件**。独立复审当天快照，找数据漏洞和前后逻辑错误。
  - `PASS` → 在 ledger 记一条，结束。
  - `REVISE` → 把每条 finding 写进 ledger（id/severity/category/symptom/evidence/rule），**不改快照**。
- **fixer**（06:00，每天都跑；有 REVISE 才改内容，否则只刷新期货）：读 ledger 里未 resolved 的 findings → 改快照/脚本 →
  **把每条 finding 的 rule 追加进 `review/LESSONS.md`**（这是"记住反馈"的唯一落点）→ 重跑 lint + build-shell + verify → push。
  - **按类修，不按点修**：finding 指出的是一个位置，但同类问题通常在四档里各有一份。修之前先 grep 全文件（四档 + HEAT + news）
    找出同一模式的所有出现，一次修完，并在 commit 里列出额外修到的位置。只修 reviewer 点名的那一处 = 半修。
  - **替换句必须带信息**（§2.5）：删掉的具体内容不能换成空话。
  - **改 `drafts/<DATE>.json` 或 `data/`，然后重跑 fill**——不直接改 snapshots（v2）。
  - **能机械检查的规则写进 `scripts/lint.mjs`，不只写进 LESSONS**；判断类的新规则先看能否并进 `review/PRINCIPLES.md` 已有条目，PRINCIPLES 保持 ≤30 条：LESSONS 是给人读的长清单，越长越容易被跳过；
    同一类错误第二次出现时，fixer 必须评估能否加一条 lint 规则（加了就在 LESSONS 那一行注明 `[lint]`）。

**reviewer 必查项**（不限于此）：

0. **先跑 `node scripts/lint.mjs <DATE>`**：有 ERROR 直接记 major；每条 WARN 对照 writer commit body 的 `lint-ack:`，
   没有 ack 或 ack 理由不成立 → 记 finding。lint 只覆盖机械可检的部分，§2.5 五问的语义部分仍需人工逐句过窗口档。
1. **数字对得上** —— 每个 kpi/tbl/heatmap 数字 vs `data/<DATE>.json` 的 `computed`；四档百分比 vs 基线手算；同档跨日连续性（今天 MTD 起点应等于昨天 MTD 的基线附近）。
2. **schema 完整** —— 四档齐全、`chains[].news[].u` 是真 URL 且非占位、四档 `labels.length == data.length == tbl` 对得上、heatmap 板块数与说明一致。
3. **前后逻辑**（最容易出问题的）：
   - `badges` 里的涨跌幅与 `kpi` 不矛盾；
   - `tbl` 的期初/期末与 `data` 序列首尾一致；
   - 主链 `main:1` 恰好一条，且它的 steps 能解释 tbl 里的主要涨跌；
   - **辅链不能与主链重复叙述同一件事**（today 档尤其）；
   - `d`（一句话推导）不能与 `steps` 矛盾；
   - mtd/qtd/ytd 的 chains 不复述 today 的日内细节（§2.3）；
   - 窗口档逐句过 §2.5 五问（时间词 / 当日内容 / 主语 / 是否仍成立 / 基准），尤其是从前几天沿用下来的句子。
4. **渲染** —— `build-shell` 后 `verify` 过；http 打开 `?date=<DATE>` 四档/热力图/链都出得来。

**reviewer 不能做的事**：不自己修、不改 `snapshots/*.json`、不碰 `index.html` 样式。发现问题只记录，
让 fixer 改 —— 避免"审的人顺手改了"导致 review 失去独立性。

**verdict 判定**：任何 `critical` 或 `major` → `REVISE`；只有 `minor` → `PASS`（但仍写进 ledger 的 findings，
下次 review 顺手回看有没有恶化）。不允许 reviewer 放宽标准求 PASS。

**重要性门槛（2026-12 改版）**——severity 按对读者决策的影响定，不按偏差有没有：

| severity | 标准 | 例 |
|---|---|---|
| critical | 结论或方向错；读者会据此做反向判断 | 涨写成跌；主驱动事实不存在；risk-on/off 定调与数据相反 |
| major | 关键数字错到会改变解读；事实无出处；漏掉当天最大的事件；日历时间/共识错 | 指数涨跌差 ≥0.10pp；收益率差 ≥3bp；超大盘 ±5% 没提；CPI 时间写错 |
| minor | 不改变解读的精度/措辞/引用格式问题 | 0.01–0.09pp；1–2bp；期货差几美分；标题措辞；同 URL 重复 |

只有 minor 不触发 REVISE、不叫 fixer，记进 ledger 由次日 writer 顺手处理。reviewer 的时间优先花在：定调对不对、主驱动是否能解释股债油汇的联动、Outlook 是否漏掉今天的重要事件、thesis 的判断有没有证据。

**review 完成后**：`node scripts/review-status.mjs` 更新 `review/status.json`（页面横幅据此消失），与 ledger 一起 push。

## 5.1 排期（多伦多 = 纽约时间）

| 时间 | job | 作用 |
|---|---|---|
| 04:30 | `morning-brief-writer` | 生成 DATE（上一交易日）的晨报并 push（页面显示 Draft），最晚 05:25 |
| 05:30 | `morning-brief-reviewer` | 独立复审，PASS/REVISE，只写 review/，最晚 05:55 |
| 06:00 | `morning-brief-fixer` | 修 REVISE（如有）+ 刷新期货 + 重建网页和打印版，**最晚 06:25 push**；6:30 可打印 |

三个 job 在 Hermes cron 里配置（不在本 repo），时区 America/Toronto，周一至周五；用 `context_from` 把 writer 的输出注入 reviewer、reviewer 的输出注入 fixer。
每个 job 的 prompt 只写"按 agent.md §5 的 <writer|reviewer|fixer> 任务执行"；休市日由 writer 第 1 步判断并跳过。
