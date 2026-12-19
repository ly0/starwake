# 星潮 0.145 · 深空航行

[带图航行手册](field-145.html)　[单文件离线版](https://ly0.github.io/starwake/docs/field-145.html)　[商品 CSV](field-145.csv)

## 第一次出航

1. 用 Chrome 打开[试玩服](http://127.0.0.1:8791/)。新建角色时先看各文明的航行和工业技能，再选家系与学院。已有角色点头像查档案。在同一个端口和浏览器档案中继续游戏，两台服务各自存档。
2. 在站内按 **Shift+X**，从勘探面板购置套装，确认身上有发射器和探针。在归航学区按「前往」指引先出学区。常规异常可直接前往，未知信号需要用探针定位。每轮调整阵心与半径，直到定位到 100%。[扫描图解](field-145.html#guide/survey)
3. 选择路线前先查看现场类别。死亡空间的加速门可能要求特定舰型、钥匙或已清理本层。穿越虫洞前按 **Shift+L** 记录入口，核对剩余质量与寿命。穿过去后在另一侧再存一条，按 **M** 查看已探索的通路。超时或总质量耗尽会失去通路。深渊引线开启的是有倒计时的三层航程，进入之前备好补给。
4. 战利品和打捞分开处理。先确认货权与货舱空间，再决定是取货、打捞还是留下航标换船回来。想找买家按 **B** 查本星域的收购单。站内仓库与随舰货舱分别记账，挂牌前查看本港可用数量、打包条件与报价来源。

## 可以核对哪些数字

本版参考 [CCP 静态数据说明](https://developers.eveonline.com/docs/services/static-data/) 的公开结构，保留用于游戏设计的数值样本。样本版本为 `20261216T110833Z`，构建号 `3851707`。原始商品名、原作星图和美术未作为本游戏的内容包。星潮使用自己的编号、文明、学院、模型、区域、经济与剧情。公开字段能帮助确定尺度，未公开的服务器逻辑无法由静态表还原。

| 范围 | 0.145 对应内容 | 可复核边界 |
|---|---|---|
| 太空建筑、装备、改装 | 350、74、175 件 | 映射槽位、体积、训练要求、适用数值和专用能力 |
| 植入体与增效剂 | 987 件 | 映射植入位、影响项、用量和风险等已收录字段 |
| 无人机与舰载机 | 239 件 | 含 239 项飞控记录 |
| 行星基础设施 | 10 件 | 与 68 条加工配方分开计数 |
| 培训 | 108 条对照课程，另有 20 条本地扩展 | 展开等级、属性和前置关系。已有课程共用教材，进阶技能书共 119 种 |
| 供给与深空 | 271 件供给品、115 件勘探相关商品 | 上述市场扩展合计 2,340 件，再加基础目录 245 件。目录可查不保证本港有货 |
| 渊海 | 2,599 个独立星系、21,754 颗行星、107,519 颗卫星 | 按分布生成本地空间，航道参数为 89 个样本合并出的 57 组，实际连通关系随游戏变化 |

前五类装备和设施共 1,835 件，复用 1,552 个数值模板。`measurements.mjs` 比对其中 11,805 个已映射属性值，另查体积、装备位、门槛和风险。17 条辅助类型的细分资料有限。九种专用装置按具体设施表取值，包含两种代理驻地、自动月井和六种月岩改装。单项校验通过仅说明对应字段一致，不能由此推定各物品的所有特殊交互、随机掉落和报价都与外部游戏相同。

## 设计资料

- [角色创建](https://wiki.eveuniversity.org/Character_Creator)、[起始技能](https://wiki.eveuniversity.org/Starting_skills)与[声望](https://wiki.eveuniversity.org/NPC_standings)用于区分出身记录、初始训练、故乡和当前空间站。星潮的四个文明各设三个家系和三所学院，新角色与各方的关系从无往来开始，学区按人数分配初次停靠站。
- [扫描](https://support.eveonline.com/hc/en-us/articles/203209902-Scanning)、[虫洞](https://support.eveonline.com/hc/en-us/articles/203209772-Wormholes)、[交接计时](https://support.eveonline.com/hc/en-us/articles/205294121-Session-Change)和[通行与极化](https://wiki.eveuniversity.org/Wormholes)分别用于定位、质量与寿命、连续通行限制。两端共享通道状态，每个飞行员另计极化。
- [死亡空间](https://wiki.eveuniversity.org/Deadspace)、[远征](https://wiki.eveuniversity.org/Escalations)、[深渊](https://support.eveonline.com/hc/en-us/articles/360000852629-Abyssal-Deadspace)和[打捞](https://support.eveonline.com/hc/en-us/articles/213014209-Salvaging)分别用于受限房间、后续线索、限时航程和残骸收益。守卫与环境由星潮服务端结算。
- [建筑](https://wiki.eveuniversity.org/Upwell_structures)、[无人机](https://wiki.eveuniversity.org/Drones)、[行星生产](https://wiki.eveuniversity.org/Planetary_Industry)和[海关](https://support.eveonline.com/hc/en-us/articles/203269921-Customs-Offices)用于设施与物流设计。各阶段的更多资料见[章节索引](field-145/routes.mjs)。

## 本地复核

在项目根目录执行。用系统 Chrome 的临时配置打开离线手册即可检查图文链接与计算器，无需接触试玩存档。

```sh
python3 tools/territory/design.py --check
python3 tools/territory/nuages.py --check
node docs/field-145/measurements.mjs
node docs/field-145/build.mjs --check
node docs/field-145/check.mjs
```

手册有 16 条路线、86 个操作阶段、129 张游戏实拍。离线版内嵌图片，可以单独带走。计算器复核覆盖 68 种配方的整数批次、跨级原料和已有库存。手册中的报价、计时和距离属于拍摄时的现场记录，实际操作以前台提示和服务端确认结果为准。
