# Bay Street Update 写作指南

> writer 每天开工前必读（agent.md §5 第 2 步）。reviewer 按第 9 节的清单复审。
> 这份讲**写什么、怎么写、怎么把信息串起来**；数字怎么来、怎么校验，看 agent.md 和 review/PRINCIPLES.md。

---

## 0. 一句话

**这是一份会上念出来的稿子，不是一篇文章。**
06:30 前就绪，会上念：**Yesterday 40 秒 + Outlook 20 秒 = 1 分钟**。
听众是 AVP、VP 和其他资产类别（利率、信用、商品、多资产）的同事。他们听一遍就要知道三件事：
**昨天是 risk-on 还是 risk-off、为什么、今天开盘要盯什么。**

---

## 1. 时间与字数预算

按每分钟约 150 词（每秒 2.5 词）算。lint 规则 28 / 28b 会检查字数，打印讲稿上也会标出"约几秒"。

| 段落 | 字段 | 口播时长 | 字数 | 数字个数上限 | 句子 |
|---|---|---|---|---|---|
| Yesterday（日报） | `P.today.c1` | **40 秒** | **90–110 词** | ≤ 8 个 | 5–7 句，每句 ≤ 22 词 |
| Last week（周一周报） | `P.today.c1` | **40 秒** | **90–115 词** | ≤ 8 个 | 同上 |
| Outlook | `P.today.speak` | **20 秒** | **40–55 词** | ≤ 4 个 | 3 句 |

写超了不要靠加快语速解决，按第 3 节的"删减顺序"砍。

---

## 2. Yesterday：五拍结构

一段话，按下面五拍的顺序写。每一拍都要接住上一拍，这就是第 4 节讲的"链接"。

| 拍 | 内容 | 长度 | 必须有 |
|---|---|---|---|
| ① 定调 | `Risk-on` / `Risk-off` / `Mixed` 加上**一个**主驱动 | 1 句，≤ 15 词 | 与 `tone` 字段一致 |
| ② 记分牌 | S&P 500、Nasdaq、**TSX**；Russell 2000 与大盘分化时才写 | 1 句 | 不写 Dow |
| ③ 传导 | 主驱动怎么传到市场：哪些板块或个股带头、按什么顺序 | 1–2 句 | 点名 1–2 只领头股，说清原因 |
| ④ 例外与结构 | 反着走的东西（财报股、逆势板块）；等权与市值加权的差 | 1 句 | 超大盘涨跌 ≥3% 要点名；等权与市值差 ≥0.5pp 要写 |
| ⑤ 跨资产 / 收尾 | 一句给其他资产类别的话（利率、信用、汇率、油里与主线有关的那个），或者盘后的事，作为接到 Outlook 的引子 | 1 句 | 说清方向和含义，不只报数 |

**周报（周一）**仍然是这五拍，只是把"一天"换成"一周"：
- ① 写本周的一个主题，不写"周一……周二……"流水账；
- ③ 写 2–3 个"打击点"，用一句话串起来（"Three hits: …, … and …"）；
- ④ 写周五的反弹或回落属于什么性质；
- 数字用 `.wtd`。

---

## 3. 取舍：放什么、不放什么

### 一定要放（lint 会提醒）
- **定调**：`tone`，以及 c1 第一句的 risk-on / risk-off / mixed。
- **TSX**：Bay Street 的读者都看它。TSX 和美股方向不同时，要用一句说清原因：能源、银行、原材料权重，或者 USD/CAD。
- **超大盘大幅异动**：日报 ≥3%，周报 ≥5%。
- **等权 vs 市值加权**：差距 ≥0.5pp 时要写。
- **财报股**：只写有反应的，说一句结果（beat 或 miss，指引）加上股价反应；细节放进 `earnings[]`。

### 不要放
- **Dow**：不看。
- **ticker**：念出来别人听不懂。写 "the equal-weight S&P"，不写 "RSP"；写 "Broadcom"，不写 "AVGO"。只有 S&P、TSX、VIX 这类大家习惯口头说的可以留。
- **精确到分的点位和股价**：念的时候用整数或"just under 7,000"这种说法（见第 5 节）。
- **没有原因的涨跌**：说不出为什么动，就不写这一项。
- **和主驱动无关、又不算大的个股新闻**：比如 Tesla 涨 3.8% 却和当天主线无关，就不写，除非 ≥3% 而且你能用一个短语说清原因。
- **页面表格里已经有的数字串**：板块列表、所有指数的点位，会上看表格就行。

### 超字数时的删减顺序（从先删到后删）
1. ④ 里的第二个例外；
2. ③ 里的第二只个股；
3. ② 里的 Russell（除非它和大盘分化 ≥0.5pp）；
4. ⑤ 跨资产句压缩成一个短语；
5. ① 和"TSX 一句"**不能删**。

---

## 4. 怎么把信息"链接"起来

这是这份稿子和一串数字的区别。一共四种链接。

### 4.1 句子之间：因果链，不是清单
每一句都要回答"所以呢"或"为什么"，接住上一句。常用的接法：

| 用途 | 句式 |
|---|---|
| 原因 | `on …`、`after …`、`because …`、`as …` |
| 传导 | `which …`、`and that pulled …`、`led by …` |
| 证据 | `the tell is …`、`credit confirms it: …`、`you can see it in …` |
| 对照 | `while …`、`but …`、`the exception was …` |
| 结论 | `so …`、`that makes it a … not a …` |

**Bad（清单）**：
> Nvidia fell 3.07%. Meta fell 4.10%. Tesla rose 3.84%. Banks fell 2.3%. The 10-year fell 2bp.

**Good（链）**：
> Nvidia led the drop on export-control worries, and Meta lost 4% on a target cut. Banks kept sliding. The average stock held up better than the megacaps, **so** the selling was concentrated, not broad.

### 4.2 股票与其他资产：给其他资产类别的同事一句翻译
⑤ 拍要回答：**这件事在利率、信用、汇率、商品上看得到吗？是确认了，还是矛盾？**
- 确认：`Credit confirms the worry: high-yield spreads widened 21bp while the 10-year fell 13. That's a growth scare, not an inflation scare.`
- 矛盾：`Stocks sold off, but credit didn't follow: spreads were flat, which says positioning, not fundamentals.`
- 加拿大：`The TSX held up better because energy rose with oil; the loonie barely moved.`

不要只报数（`the 10-year fell 2bp`），要说出含义（`yields fell, so this wasn't a rates story`）。

### 4.3 Yesterday 和 Outlook：一条线串下来
Yesterday 的最后一拍要**递话**给 Outlook 的第一拍：
- 昨天盘后有财报 → Yesterday 最后一句写盘后反应 → Outlook 第一句写期货跟着动了没有。
- 昨天卡在一个关口 → Outlook 最后一句写这个关口。

Outlook 里的事件，要和昨天的主驱动有关系。今天的 CPI 之所以重要，是因为昨天的主题是 Fed 2027 的加息路径。

### 4.4 稿子和证据：每一句都能追到出处
会上有人问"哪来的？"，要能在网页上一步找到。
- **c1 的主驱动 = 主链（`main: 1`）**。c1 里每个事实性分句，都要在某条链的 `steps` 里有对应的一步，那一步的 `news[]` 里有一条带 URL 的出处。
- **数字**：data 里有的一律用 token；data 里没有的（盘后涨跌、共识、指引、纪录高点）要在 `earnings[]`、`calendar[]` 或链的 `news[]` 里有出处。
- **写完自查**：把 c1 和 speak 一句一句对着链和日历过一遍，找不到出处的句子，要么补出处，要么删掉。
- **来源层级**：通讯社和一线财经媒体（Reuters、Bloomberg、AP、WSJ、CNBC、Globe and Mail、BNN）＞ 官方（BLS、StatCan、Fed、BoC、Treasury、公司 IR）＞ 其他。不用博客、聚合站、个人 newsletter（实际出现过的：Bent Pine、Helious、Cedar、Swingfolio、MarketBeat、Meyka）。

---

## 5. 口语化规则：写给耳朵听的

| 规则 | Bad | Good |
|---|---|---|
| 指数涨跌保留 1 位小数 | `fell 1.15%` | `fell 1.2%`（`{{spx.day\|abs\|1}}`） |
| 个股涨跌用整数 | `fell 3.07% to $123.62` | `down 3%`（`{{nvda.day\|abs\|0}}`） |
| 点位说整数或"关口" | `to 6,984.58` | `below 7,000` 或 `{{spx.close\|0}}` |
| 方向词后面不再带正负号 | `up +1.46%` | `up {{x.day\|abs}}`（lint 会查） |
| 不说 ticker | `RSP fell 0.79% against 1.11% for SPY` | `the average stock held up better than the megacaps` |
| 日期说成星期几 | `on 12/17` | `on Wednesday` |
| 收益率保留 2 位小数，变动用 bp | `4.86%`、`fell 2bp` | 同左，可以念成 "two basis points" |
| 少用分号、括号、破折号嵌套 | `(+10.60%)`、`— but of the mega-caps only…` | 拆成两句 |
| 一句 ≤ 22 词，一个分句里只放一个数 | `fell 1.18% to 23,308.75, the Russell 0.97% and the TSX 0.92% to 34,394` | `the Nasdaq fell 1.2% and the TSX 0.9%` |
| 主语在前，主动语态 | `A sell-off was seen in…` | `Chip stocks sold off…` |

Token 修饰符可以连写：`{{nvda.day|abs|0}}` 输出 `3%`，`{{spx.close|0}}` 输出 `6,985`。

---

## 6. Outlook（20 秒）：三拍

| 拍 | 内容 | 例句骨架 |
|---|---|---|
| ① 开盘 | 北美期货的方向和幅度；如果有原因，一个短语带过 | `Futures are up about {{pm.es\|abs\|1}}, led by …` |
| ② 今天的一件事 | 时间、预期，以及"什么结果会改变交易" | `The test is US CPI at 8:30: core is expected up 0.3%, and anything hotter …` |
| ③ 关口 | 一个点位，加上破了意味着什么 | `The line that matters is the S&P's November low, near 6,910.` |

- **只讲北美**。海外只在出现 ≥2% 的大事时写，而且要替换掉 ① 或 ②，不能是额外加的一句。
- **一件事**：今天有好几件事时，挑和昨天主驱动最相关的那件，其他的放进 `calendar` 和 `c4`。
- 期货描述用 token。不要写死 "flat"、"higher"：fixer 06:00 会重新拉期货，方向词要和新数字一致（见 agent.md §5 fixer 第 0 步）。

### `c4`（What to watch，打印讲稿里是 "If asked"）
- **3 条**（最多 4 条），每条都是"**粗体标签。** 条件 → 含义（点位）"。
- 第一条对应 Outlook 的"一件事"，第二条对应昨天的主驱动，第三条是关口或风险点。

范例（12/15，原稿第 1、3 条，写得好）：
> **PPI, 8:30 ET.** Consensus −0.1% m/m headline and +0.2% core; a core print at +0.3% or hotter revives the 2027 hike trade and lifts the 2-year from 4.72%.
> **The 11/20 low of 6,910.39.** The S&P closed at 6,984.58, 1.07% above it — a close below would reopen the October gap and force another de-risking in AI beta.

### `calendar`（今天的日历）
- **≤ 5 行，按时间排序**。打印讲稿只印前 4 行。
- 分三档，从第一档往下取，第三档不进日历：
  - **第一档**：美国 CPI、PPI、非农、零售、PCE、GDP；FOMC 和 BoC 决议；加拿大 CPI 和就业；超大盘或加拿大大盘的财报。
  - **第二档**：ISM、初请、消费者信心；有新信息的 Fed 或 BoC 讲话（投票委员、议题和利率有关）；10 年期或 30 年期国债拍卖；重要行业的财报。
  - **第三档（不进）**：预录讲话、短期国库券拍卖、TIC、地区联储小指标。除非当天有特别理由，而且要写进 `why`。
- 每条 `why` 写一句：什么结果会改变交易。没有共识就写 "—"，不编。

---

## 7. 范例：改写前和改写后（真实稿子）

### 7.1 日报 Yesterday：2026-12-14（briefFor 12/15）

**原稿：154 词，约 62 秒**
> Risk-off: AI stocks sold off again and the S&P 500 fell 1.15% to 6,984.58, its first close below 7,000 since 11/20. The Nasdaq fell 1.18% to 23,308.75, the Russell 2000 0.97% and the TSX 0.92% to 34,394. Nvidia, the biggest drag, fell 3.07% to $123.62 as doubts over its export controls persisted ahead of Commerce Secretary Howard Lutnick's Senate hearing on 12/17; the PHLX semis index fell 3.07%. Meta fell 4.10% after Wells Fargo cut its price target. Tesla rose 3.84% after adding China to its FSD subscription list. Banks extended their slide — the S&P 500 bank index fell 2.3% after confirming a bear market — while the average stock did better: RSP fell 0.79% against 1.11% for SPY. The 10-year fell 2bp to 4.86%, the dollar rose 0.40% and gold fell 1.45% as St. Louis Fed President Musalem called for 'a few more' hikes. After the bell, Oracle rose 2.6% on a cloud-revenue beat.

问题：
- 有 22 个数字，点位和股价都精确到分；
- Tesla 和当天主线无关；
- "RSP … SPY" 是 ticker；
- 最后一句的跨资产只是报数，没说含义。

**改写：98 词，约 39 秒**
> Risk-off again, and again it was AI. The S&P 500 fell 1.2% and closed below 7,000 for the first time since November 20th; the Nasdaq fell 1.2% and the TSX 0.9%. Nvidia led the drop, down 3%, on export-control worries ahead of Commerce Secretary Lutnick's hearing Wednesday, and Meta lost 4% on a Wells Fargo target cut. Banks kept sliding. The average stock held up better than the megacaps, so the selling was concentrated, not broad. For other desks: the 10-year eased to 4.86% and the dollar firmed. After the close, Oracle beat on cloud and rose 2.6%.

草稿里的写法（token）：
```text
Risk-off again, and again it was AI. The S&amp;P 500 fell {{spx.day|abs|1}} and closed below 7,000 for the first time since November 20th; the Nasdaq fell {{ixic.day|abs|1}} and the TSX {{tsx.day|abs|1}}. Nvidia led the drop, down {{nvda.day|abs|0}}, on export-control worries ahead of Commerce Secretary Lutnick's hearing Wednesday, and Meta lost {{meta.day|abs|0}} on a Wells Fargo target cut. Banks kept sliding. The average stock held up better than the megacaps, so the selling was concentrated, not broad. For other desks: the 10-year eased to {{tnx.close}} and the dollar firmed. After the close, Oracle beat on cloud and rose 2.6%.
```
（"rose 2.6%" 是盘后价格，data 里没有，所以出处挂在 `earnings[]` 的 Oracle 那条。）

### 7.2 周报 Last week：2026-12-11（briefFor 12/14）

**原稿：225 词，约 90 秒**。问题：周一到周五逐日流水；超过 25 个数字；"Adobe and Costco also …" 是补丁句。

**改写：96 词，约 38 秒**
> Risk-off week, and the problem was financing, not AI demand. The S&P 500 lost 3.2%, the Nasdaq 2.5%, the Russell 4.6% and the TSX 2.1%. Three hits: Nvidia disclosed government investigations, and the Fed hiked and pencilled in two more for 2027. Then on Thursday a $45 billion data centre was paused for lack of funding, which took every sector down. Friday's bounce was narrow: Broadcom on a bigger AI outlook, plus cheaper oil. Credit confirms the worry: high-yield spreads widened 21 basis points while the 10-year fell 13. That's a growth scare, not an inflation scare.

做法：
- 一个主题（financing），三个打击点用一句话串起来；
- 周五单独一句，讲清楚它的性质；
- 最后两句给其他资产的同事：信用和利率互相印证，得出一个结论。

### 7.3 Outlook

**12/15 原稿：59 词**
> Futures point higher: S&P +1.26%, Nasdaq 100 +1.39%, Russell 2000 +1.01%, as Oracle's cloud beat lifts the AI complex. The first test is US November PPI at 8:30 ET — core seen up 0.2% on the month; a hot print revives the 2027 hike trade. Watch the S&P's 11/20 low of 6,910.39: a close below it reopens the October gap.

**改写：42 词，约 17 秒**
> Futures are up about 1.3%, led by Oracle's cloud beat. The test is US PPI at 8:30: core is expected up 0.2%, and anything hotter brings the 2027 hike talk back. The line that matters is the S&P's November low, near 6,910.

做法：
- 三个期货数字合成一个；
- "11/20 low of 6,910.39" 改成 "November low, near 6,910"；
- 每一拍一句。

**12/14（周一）改写：47 词**
> Futures are up about 1.1%. The first test is Canadian CPI at 8:30, with 2.6% expected; a hotter print hits Toronto's banks and utilities. Oracle reports after the close, the next read on who is still funding AI. The line is the S&P's November low near 6,910.

---

## 8. 不同类型日子的骨架

方括号是你要填的事实，花括号是 token。字数都按 Yesterday 约 100 词、Outlook 约 45 词设计。

### A. 数据日（例：CPI 超预期）
> Risk-off: a hot [CPI] pushed yields up and hit the rate-sensitive end of the market. The S&P fell {{spx.day|abs|1}}, the Nasdaq {{ixic.day|abs|1}} and the TSX {{tsx.day|abs|1}}. Core prices rose [0.4%] against [0.3%] expected, and the 2-year jumped {{ust2.day|abs}}. [Homebuilders and small caps] took the worst of it; the Russell fell {{rut.day|abs|1}}. [Banks] were the exception, up on the steeper curve. For other desks: [rate-cut pricing for March dropped], and the loonie weakened as the US dollar rose.

### B. 财报主导的日子
> Risk-on, and it was one stock: [Nvidia] rose {{nvda.day|abs|0}} after [a beat and a raise on data-centre revenue], which carried the Nasdaq up {{ixic.day|abs|1}} and the S&P {{spx.day|abs|1}}. The TSX gained {{tsx.day|abs|1}} on [Shopify and Celestica]. The rally was narrow: the equal-weight S&P lagged by {{rel.rsp.spy.day|abs|1}}. [Software] lagged as money rotated into chips. Credit was quiet, so this was earnings, not macro.

### C. 分化 / 轮动日（指数平，内部在动）
> Mixed: the S&P barely moved, {{spx.day|1}}, but underneath it was a rotation out of [megacap tech] into [energy and banks]. The Nasdaq fell {{ixic.day|abs|1}} while the equal-weight S&P rose — a {{rel.rsp.spy.day|abs|1}} gap, the widest in [a month]. The TSX outperformed, up {{tsx.day|abs|1}}, because of exactly that mix. The trigger was [higher yields]: the 10-year rose {{ust10.day|abs}} to {{tnx.close}}.

### D. 平淡的日子（少说昨天，多说今天）
> A quiet session ahead of [tomorrow's payrolls]: the S&P {{spx.day|1}}, the Nasdaq {{ixic.day|1}}, the TSX {{tsx.day|1}}. Nothing moved more than [1%] among the megacaps, and volume was light. [The one real move was in oil, down 3% on …, which pulled the TSX's energy names.] The setup into Friday is a market waiting for one number.

（平淡日写 60–80 词就够了，省下的时间留给 Outlook。lint 的下限是警告，平淡日可以在 commit 里写 lint-ack 说明。）

### E. TSX 和美股走反的日子
> Mixed across the border: the S&P fell {{spx.day|abs|1}} on [tech], but the TSX rose {{tsx.day|abs|1}} because [oil jumped {{wti.day|abs|0}} on …] and energy is [a sixth] of the index. …

### Outlook 骨架
- **数据日**：`Futures are {{pm.es}} … The test is [CPI] at 8:30: [core] is expected [0.3%]; [hotter] means … The line is …`
- **Fed 或 BoC 决议日**：`Futures are … into the [Fed] at 2:00. A [hold] is priced; what matters is [the 2027 dots]. …`
- **盘后有大财报**：`… [Oracle] reports after the close: the read is [whether cloud growth can fund the capex]. …`
- **隔夜大跳空（期货 ≥1% 或海外 ≥2%）**：第一拍就讲跳空和原因：`Futures are down {{pm.es|abs|1}} after [Japan's market fell 4% on a surprise BoJ hike] …`
- **没有安排的日子**：`No major data today, so the open trades [yesterday's AI story]. Watch [Nvidia at the open] and the S&P's [7,000].`

---

## 9. 提交前自查（writer 自查，reviewer 按这个复审）

1. 第一句有 risk-on / risk-off / mixed，和 `tone` 一致，和指数、VIX、信用的方向一致。
2. Yesterday 90–110 词（周报 ≤115），Outlook 40–55 词；打印讲稿上的秒数在 40 和 20 附近。
3. 写了 TSX；没有 Dow；没有 ticker（S&P、TSX、VIX 除外）；没有 "up +"、"down −" 这种双重正负号。
4. 每一句都接住上一句（第 4.1 节）；有一句给其他资产的同事（第 4.2 节）；Yesterday 的结尾能接到 Outlook（第 4.3 节）。
5. c1 和 speak 的每个事实，都能在链、`earnings[]` 或 `calendar[]` 里找到带 URL 的出处（第 4.4 节）。
6. 超大盘涨跌 ≥3%（周报 ≥5%）都点名了；等权与市值差 ≥0.5pp 写了；财报股写了结果和反应。
7. Outlook 只讲北美，只有一件事、一个关口；期货方向用 token，不写死。
8. `calendar` ≤ 5 行、按时间排序、没有第三档事件、来源合规；`c4` 3 条，都是条件 → 含义。
9. THESIS 不要每条都是 strengthened：只有今天出了**新证据**的才改状态，其余写 unchanged。
10. 大声读一遍 c1 和 speak。读不顺、需要换气的句子就拆开。
