# Principles — 写手与 reviewer 必读（≤30 条）

`LESSONS.md` 是 9 月底以来 380 多条 finding 的逐条档案（145KB），用来查具体品种、口径和先例，不必每天通读。
这份是从中提炼的长期规则。每条后面的 `[lint]` 表示 `scripts/lint.mjs` 已自动检查，`[auto]` 表示 v2 流程已经从结构上消除了这类错误（数字由 fill 从 data 生成）。
新规则先看能不能并进已有条目；这里保持 ≤30 条。

## A. 数字从哪里来

1. **正文数字只写 token**。凡是 data 里有的数（收盘、涨跌、bp、基期），一律写 `{{key.field}}`，不手抄。data 里没有的数（共识、盘中价、指引、纪录高点）必须在同链 news 或 calendar 里给出处。`[auto]`
2. **一个数只有一个来源、一个值**。同一标的、同一天、同一口径，全文件只出现一个值；必须引用另一个口径时（Bloomberg 10Y 和 Treasury par），在同一句写明两个口径和差值。
3. **收益率以 Treasury par curve 为准**，^TNX 只做盘中参考；OAS、实际利率与 breakeven 取 FRED，注明 as-of 日期。`[auto]`
4. **期货以官方结算价为准**（通讯社 "settled at" 句，或结算窗 1m VWAP），不用电子盘最后一笔或 Yahoo 未修订的日线。写完用"前结算 + 变动 = 今结算"倒推核对。盘前涨跌的 ref 也必须是同一合约的前结算（换月日不能拿连续序列里的旧合约收盘）；closeDate 日线缺失时用 data 的定稿收盘。`[lint]`
5. **百分比的分母要和基期同口径**：日变动用上一交易日定稿收盘；换月品种的窗口变动用回补后的连续基期，raw 基期配 raw 百分比，adjusted 基期配 adjusted 百分比；"roll-adjusted"只用于确实经过比例回补的基期。`[lint]`
6. **换月和基期一旦定稿就继承**，不得回退到更早的合约价。fetch 会自动沿用上一交易日的 `*BaseNote` 基期；真正换月时，在 data 里写 raw、回补值和算式三项。`[lint][auto]`
7. **修订上一交易日的数时三处同步**：`data/<prev>`、`drafts`/`snapshots/<prev>`、当日 prev。改完 grep 旧值应为 0。v2 流程改 data 后重跑 fill 即可。
8. **算出来的数要现算**，不抄来源：个股 YTD/QTD、回撤幅度、"回吐一半"类比例、连涨天数、区间均值。来源与现算差 >1pp 时用现算值，或注明来源口径。

## B. 论断要和数据对得上

9. **定调必须和数据同向**。Risk-on/off 要和指数、VIX、收益率、信用的方向一致；如果股涨而信用走阔，就写 mixed 并说明原因。
10. **主语点名**。"record / highest since / first since"在同一子句点名指数和口径（S&P 还是 Nasdaq，收盘还是盘中，m/m 还是 y/y），并且要能在序列里核对。`[lint]`
11. **"only / never / first / all"类全称断言**，先把同档的所有对象数一遍（11 个板块、4 个商品、窗口内全部收盘）。标题也适用。概率类：<99% 不写 fully priced（写 priced / firmly in play）。
12. **阈值、区间、计数断言**（"held below 5%"、"three times"、"five-day run"）要用全时段极值或收盘序列逐日核对；本档任何一个数落在区间外，区间断言就不能留。
13. **前一天已经说过的状态不能写成今天的新事件**（例：熊市已经确认，第二天又写"entered a bear market"）。写 first / entered 前先 grep 上一份快照。
14. **窗口档每天重写**：时间词按今天的窗口重新数；"tonight / this morning"只属于 today 档；连续 ≥3 天没改过的论断，用今天的数据重新验证。`[lint]`
14b. **价格主因按原文的 pressure 列表逐项归类**。通讯社首句列了 inventories / slowing demand / Fed·dollar 就不能写 "not a demand call"；供应收紧（IEA 下调供应展望、OPEC 减产）不是价格下跌的原因，只能写成 "even as …" 的对照。

## C. 结构

15. **一条主链解释股债油汇的联动**，辅链只写主链没有的增量（分化、反常、缓释），不重复主链的事实。
16. **What Happened 是晨会上的 40 秒口播**，听众有 AVP、VP 和其他资产类别的同事：日报 90–110 词，周报 90–115 词，≤8 个数、不念 ticker；照 `WRITING.md` 的五拍结构写；第一句定调；必须提 TSX，不写 Dow；|超大盘涨跌| ≥3%（周报 ≥5%）要点名；等权与市值加权差 ≥0.5pp 要写；至少一句讲对其他资产的含义。`[lint]`
17. **Today's Outlook 先是 20 秒口播**（40–55 词，≤4 个数，3 句；c4 ≤3 条，calendar ≤5 行只放 tier 1/2，见 `WRITING.md` §6），只讲北美期货，海外除非有 ≥2% 的大事；然后写条件 → 含义，并给出点位。日历每条写时间、共识、前值和来源；没有共识就写"—"，不编。长假前最后交易日的提前收市（NYSE 1:00 p.m. / SIFMA 2:00 p.m.）与休市安排，必须写进 calendar 或 Outlook 链并挂官方出处。期货表格全自动，不手填。`[lint][auto]`
18. **Thesis log 要有证据**：状态不是 unchanged 时必须写今天的证据；主线被证伪就标 invalidated，下一天删除。`[lint]`
19. **MTD/QTD/YTD 不复述 today 的细节**。季度首月 QTD 换视角写：相对上季末站在哪、季内还剩哪些关口。`[lint]`

## D. 出处

20. **URL 必须是搜到或读过的真链接**，fact 原句要能在该页面找到。一条 URL 只给它自己的标的背书，Yahoo history 页不能替第二个标的作证。`[lint]`
21. **`news.time` 标事件发生日**，不是文章发布日；fact 里出现星期几时先核对。`[lint]`
22. **来源分级**：通讯社和一线财经媒体优先；Yahoo 行情页是数据，不是新闻；聚合站和内容农场不用。
23. **删掉 news 前先跑差集**：steps 里出现的数字减去 news.fact 里出现的数字，差集非空就不能删。历史锚点（纪录高点、前高日期）每次出现都要有挂出处的 fact。

## E. 交付

24. **收尾顺序固定**：fill → print（一页）→ lint 0 error → build-shell → verify → git add 当天文件 → commit → push → `git log` 确认。`git status` 里不能有 untracked 的当天文件，调试脚本不进仓库。
25. **WARN 不能沉默**：要么修掉，要么在 commit body 写 `lint-ack: <字段> — <理由 + 用什么数据核过>`。
26. **每个交易日都要有快照，每份快照都要有 review**；缺了先补，补不了写进 `review/known-gaps.json` 并说明原因。`[lint]`
27. **reviewer 按重要性定级**（agent.md §7 表格）：只有 minor 不触发 REVISE。时间先花在定调、主驱动、Outlook 有没有遗漏上，小数位放在后面。
