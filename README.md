# 星潮 · STARWAKE

[在线手册](https://ly0.github.io/starwake/)　·　[首战图解](https://ly0.github.io/starwake/read/operations-171/#首战图解)　·　[互动图鉴](https://ly0.github.io/starwake/atlas/)　·　[实飞影像](https://ly0.github.io/starwake/films/)　·　[源码](https://github.com/ly0/starwake)

《星潮》是一款原创中文多人太空沙盒。由四种出身之一启航，沿星门穿行于 4,096 个常规星系，或靠探针寻找通往 2,599 个渊海星系的虫洞。临时通道会坍缩，战利品可能被取走。返航前记得在两端留下航标。

[本机驾驶舱](http://127.0.0.1:8787/)　·　[出港灯带](docs/castoff.md)　·　[早期离港记录](https://ly0.github.io/starwake/docs/castoff.html)

## 从源码启航

准备 Go 1.24 或更新版本和 Chrome。项目自带运行所需的模型与贴图。在项目根目录运行 `go run ./cmd/server -addr 127.0.0.1:8787`，打开 [本机驾驶舱](http://127.0.0.1:8787/)。在终端按 Ctrl+C 存档并关闭。Mac 也可双击 `start.command`。

要体验 26 场独立演习，请安装 Node.js 22.4 或更新版本，在项目根目录运行以下命令，然后打开 [作战训练](http://127.0.0.1:8793/)。演习仅使用临时角色。网页上的本机链接需要对应的服务已启动。

```sh
npm ci
node output/作战训练/start.mjs --source --terminal
```

[在线手册](https://ly0.github.io/starwake/) 可直接浏览图解、战术回放和实飞记录。历史影片保存在 [GitHub Releases](https://github.com/ly0/starwake/releases)，运行游戏无需下载。需要在本机离线观看或制作便携包时，可[按文件名恢复原片](site/README.md#恢复历史录像)。

## 现在就玩 PvE

[单人首战 · 失联的巡灯艇](http://127.0.0.1:8793/?plan=1)　·　[带 15 艘僚舰打母舰](http://127.0.0.1:8793/?plan=22)　·　[全部 26 场](http://127.0.0.1:8793/)　·　[启动方法](output/作战训练/说明.md)

用 Chrome 打开演习。若本机入口已关闭，双击 `output/启动作战训练.command`。第一次选「失联的巡灯艇」，点「进入演习舱」→「离港」→ 顶部「行动」，保留 **0 m** 落点，点「跃迁至信号」。到场后等巡游艇出现。选近处的敌舰，点行动卡里的「攻击」。打完两波后留在中心 45 km 内等回执。[查看首战实机操作](docs/operations-171.md#首战图解)

演习使用临时角色，预配舰、战损和收益仅在本场有效。[用自己的舰船出击](http://127.0.0.1:8791/?pilots=1&pve=patrol) 时可保留所得，也可能损失舰船。已经登录的驾驶员可按 **Shift + Y** 打开「作战行动」。

## 0.183.0 行动目标与防护

[锁住了，为什么还不能开火？](docs/order-183.md)　·　[进入母舰战演习](http://127.0.0.1:8793/?plan=22)

右键点母舰，从菜单直接选中存活的供能节点。指令旁会更新扫描进度、距离和开火条件。选中行动敌舰后，按数字键 **1** 指挥主组，按 **F1** 控制第一高槽。遇到限时破解目标时，右上角会显示还能攻击多久。

## 0.182.0 追踪同一个目标

[从炮组反查目标](docs/pointer-182.md)　·　[进入母舰战演习](http://127.0.0.1:8793/?plan=22)

在作战行动中，把鼠标停在敌舰、锁定肖像、总览、来袭记录或已指派的武器上。同一艘船在各处同时亮起。白色四角标记指向你正在看的对象。已分配的炮组继续执行原来的命令。目标被窗口挡住或飞出画面时，沿箭头找它的方位。

## 0.181.0 选中对象与机动距离

[从锁定到环绕的实机操作](docs/subject-181.md)　·　[开始第 3 场演习](http://127.0.0.1:8793/?plan=3)

行动中，右上角的「行动建议」可以单独锁定或选中。选中后，在同一处看扫描进度、通道号和目标防御。右键「环绕」或「保持」，可临时使用一个距离，或只保存默认值。

## 0.180.0 炮组读数

[看炮组实机读数](docs/racks-180.md)　·　[演习里试一次](http://127.0.0.1:8793/?plan=3)

把鼠标停在装备图标上，核对这组炮的目标、射程、弹舱、周期和每轮耗电。行动中默认收起空槽，点装备旁的调节图标可以恢复。读数随目标和弹药变化，悬停不会锁定或开火。

## 0.179.0 左侧作战栏

[两种布局实拍](docs/watch-179.md)　·　[进母舰战试一试](http://127.0.0.1:8793/?plan=22)

在左侧「任务追踪」看行动阶段、锁定时间和来袭火力。橙色箭头表示这艘敌舰在过去 5 秒击中过你。点标题旁的小窗口图标，可将行动卡移回底部。切换时，正在扫描的目标和炮组指向会保留。

## 0.178.0 先按 F1，再点敌舰

[火控指向图解](docs/director-178.md)　·　[用三门炮练习](http://127.0.0.1:8793/?plan=3)

作战行动中没有火控目标时，先按 **F1**，指向敌舰看距离和射程，再单击下令。按 **Esc** 取消。切换查看对象时，留意锁定肖像上的蓝白准星和已经分配的炮组。

## 0.177.0 框选锁定与通道切换

[练习一次锁住六个目标](docs/box-177.md)　·　[进入母舰战](http://127.0.0.1:8793/?plan=22)

在「全场」按住 **Ctrl** 或 **⌘** 拖框，总览和行动卡会标亮准备锁定的对象。松手开始独立扫描，按 **Shift + 数字** 切换，再决定何时开火。加按 **Shift** 拖框可以批量解锁。

## 0.176.0 来火与穿透

[看一轮齐射怎样打穿护盾](docs/deflection-176.md)　·　[第三场演习](http://127.0.0.1:8793/?plan=3)

护盾沿着舰体迎弹面泛起波纹。主炮的脉冲、连续光束和动能曳光各有节奏，弹道掠过时能看出未命中。按 **Shift + K** 展开战斗记录，核对每层损伤。

## 0.175.0 从轮廓认出星港

[25 种站型与实机外景](docs/stations-175.md)　·　[钛湾六座站同尺并排](https://ly0.github.io/starwake/output/星潮-空间站尺度.html#2/17/PX-32/map)

同一个常规星系里的空间站各有轮廓。到钛湾可以看回流冶炼环和日珥双炉，到曙光可以比较岚港和经纬学宫。在机库打开「检视」后按 **B**，选择另一座站，拖动旋转。原来的站址、服务和停靠规则都保留。

## 0.174.0 多目标锁定与分组开火

[实机操作图解](docs/targeting-174.md)　·　[在第三场演习试射](http://127.0.0.1:8793/?plan=3)

在总览、太空标记、行动目标和受击记录上按住 **Ctrl** 点击可以追加锁定。**Ctrl + Shift** 点击解除锁定。不同目标的扫描时间和武器分组分别显示。点锁定栏上的武器图标可单独停止该组。左侧受击记录按攻击者汇总作战行动中最近五秒的实伤。

## 0.173.0 交战取景

[看交战与全场的实机对照](docs/engagement-173.md)　·　[单舰首战](http://127.0.0.1:8793/?plan=1)　·　[母舰战](http://127.0.0.1:8793/?plan=22)

作战行动中，行动卡可切换「交战」「全场」「自由」。目标过多时，用箭头逐个查看。看清节点、友舰或敌舰后再下达指令。等待锁定时可以「取消攻击」，开火后可以「停火」。取景和浏览目标不会改变航向、发起锁定或自动开火。

## 0.172.0 星港分级

[在 Chrome 选择驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[直接打开第一场 PvE 简报](http://127.0.0.1:8791/?pilots=1&pve=patrol)　·　[对照星港与本舰](docs/harbours-172.md)　·　[试飞说明](output/星港试飞/说明.md)

曙光的轨道学宫跨度从 57,240 米降至 30,681 米，岚港仍有 52,486 米。停靠后选「检视 → 同尺并排」或在设施检视中按 B，可同步旋转两个模型。离港后右键远程站点，可先看「坞口剖面与净空」，再决定是否前往。15,206 座常规站中有 2,169 座分站启用五种较小的结构，主港、角色资产和停靠许可不变。

## 0.171.0 作战行动

[驾驶员入口](http://127.0.0.1:8791/?pilots=1)　·　[行动手册和现场条件](docs/operations-171.md)　·　[26 场战术回放](https://ly0.github.io/starwake/docs/operations-171/index.html)　·　[先看第一场](https://ly0.github.io/starwake/docs/operations-171/index.html#op-01-0)　·　[深空探索](docs/field-145.md)

按 **Shift + Y** 查看「作战行动」。第一次可在「信号清剿」选择「失联的巡灯艇」。带好武器、弹药，离港后选落点跃迁，清除两波敌舰，保持在现场中心 45 km 以内领取个人结算。保存回收坐标再离开。战斗可能损失舰船。

可以单独做安保委托，也可按 **F** 招募队员，查看五跳内的公开舰队。三人行动适合去高安星系药师。白鹿径可做低安委托、星座入侵和旗舰信标。护航、输电、破解、开采、运送与打捞都计入有效贡献。安保委托需要返港交付，星座战役的暂存 LP 要等母舰覆灭后领取。

战术回放可离线打开。选一艘舰船，点「尺度」查看包围球和最近友舰的边缘间隙。每场都可逐帧查看目标、增援、范围攻击与结算变化。回放使用独立测试舰队，不会操作你的驾驶员。

## 0.170.0 白鹿径的旗舰泊位

[打开白鹿径](http://127.0.0.1:8791/?pilots=1)　·　[直接看 XD-53 进坞](http://127.0.0.1:8791/showroom.html?scale=cut#XD-53/NPC/ship/0/0/home)　·　[舰港图鉴](https://ly0.github.io/starwake/docs/terminal-170.html)　·　[进出港实录](https://ly0.github.io/starwake/films/harbor/)　·　[停靠表与尺寸说明](docs/terminal-170.md)

白鹿径的白鹿庭医研院最大跨度 **65,072 米**，约为「荆棘花」舰长的 **16.39 倍**。在机库选「坞口」可看纵剖面。站外右键空间站，菜单会并排给出本站与本舰的尺度，先选「本舰与空间站同尺对照」，再选「坞口剖面」可手动推进，或切到「正视坞口」。展厅和离线图鉴都不需要动用自己的船。

同名站点可能有不同站型和安等。白鹿径安等 0.2，可接纳普通旗舰。超级航母和泰坦需要有权停靠的 XL 城塞。总览显示的是引航标距离，需用「同尺」查看船身与站体的实际大小。

## 0.169.0 工业舰与舰队压缩

[回到白鹿径](http://127.0.0.1:8791/?pilots=1)　·　[免登录工业演练](http://127.0.0.1:8791/foundry.html#CI-11/host/gas)　·　[离线舰册与配载计算](https://ly0.github.io/starwake/docs/foundry-169.html#CI-11)　·　[装备、技能与配队](docs/foundry-169.md)

误关标签页后，在原 Chrome 个人资料按 **⌘ ⇧ T**。也可双击 `output/白鹿径.html` 打开指定驾驶员。如果提示仍在线，按 **⌘ ⇧ A** 搜索 `8791` 或驾驶员呼号。

从「熔潮工场」选一艘工业舰，或驾驶驳船使用同队平台。演练货物与原角色分开。实飞时按 **F** 组队，**Shift + F** 打开舰载系统，选「采矿与压缩」。可从矿物舱右键交单。开启工业核心后推进锁定，仍会惯性滑行。

## 0.168.0 辅助旗舰与舰队支援

[回到白鹿径](http://127.0.0.1:8791/?pilots=1)　·　[单人救援演练](http://127.0.0.1:8791/clinic.html)　·　[离线舰册和分诊动画](https://ly0.github.io/starwake/docs/clinic-168.html)　·　[操作与燃料](docs/clinic-168.md)

误关窗口时，在原 Chrome 个人资料中按 **⌘ ⇧ T**。也可以打开项目的 `output/白鹿径.html`，选择原来的驾驶员。若提示已在线，用 **⌘ ⇧ A** 搜索 `8791` 切回原标签页。

单人演练「潮线救援」提供六种辅助旗舰。先试分步引导，启动分诊，锁定雁回与飞霜并施救。限时挑战要求在 90 秒内完成四轮共八次有效支援。演练使用独立世界，不消耗正式角色的船和燃料。

与队友练习时按 **F** 组队，**⇧ J** 打开支援监看。用 **⌘ 或 Ctrl + 单击** 请求锁定。接手呼叫后，仍要自行选择目标并启动远程设备。实战分诊持续 300 秒，启动之前先确认位置和滑行余程。

## 0.167.0 无畏舰与会战

[选择驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[16 艘无畏舰离线舰册](https://ly0.github.io/starwake/docs/siege-167.html)　·　[恢复窗口和操船指南](docs/siege-167.md)　·　[免登录巡览抛物线](http://127.0.0.1:8791/showroom.html#LC-74/5334/ship/0/0/tour)

在原来的 Chrome 个人资料中按 **⌘ ⇧ T** 恢复窗口，也可以打开「选择驾驶员」。若提示已在线，按 **⌘ ⇧ A** 搜索呼号或 `8791`，选中原标签页。确认已经关闭原窗口后，在提示框点「重新连接」。

在展厅里按 **G** 看热翼开合，按 **T** 巡览。实战时按 **Shift + F** 查看高槽的会战模块。先看航向与预计滑行距离，确认启用后按 **⌥ A** 查看本轮倒计时和惯性停点。

误关窗口后，航行中的船按最后保存的三维速度收油滑行。接回原驾驶员时，服务端结算离线期间已生效的质量、机动增益和站壁碰撞。重新确认航线后再下令。详见[断线恢复](docs/siege-167.md#回来时舰船在哪里)。

## 0.166.0 独立总览与舰型识别

[选择驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[离线总览手册与四套方案](https://ly0.github.io/starwake/docs/overview-166.html)　·　[关窗恢复、分享和舰型对照](docs/overview-166.md)

关掉窗口后，在原 Chrome 个人资料中按 **⌘ ⇧ T**，或从上方「选择驾驶员」回到原来的角色。出港后，点空间总览的 **＋**，用「分享与备份」导入星港、矿带、星门或旗舰方案。想看航母和泰坦实际相差多大，选中目标后打开「舰型识别」，用「同一比例」比较两舰，并查阅各级设施的泊位限制。

## 0.165.0 航母飞行甲板

[选择驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[操作指南和关窗恢复](docs/flightdeck-165.md)　·　[离线配队](https://ly0.github.io/starwake/docs/squadrons-165.html)　·　[免登录近看无垠雪原](http://127.0.0.1:8791/showroom.html#SC-74/5334/ship/2/0/tour)　·　[十四艘航母实机图鉴和 Blender 工程](https://ly0.github.io/starwake/output/Starwake-165/index.html)

按 **Shift + A** 查看机舱、技能和各管的在外中队。出港后选择中队，按住 **Q** 先点方向和距离，再调仰角并点击确认。跃迁前记得召回。关掉 Chrome 后，用原来的个人资料回到「选择驾驶员」。远处失联的中队可在两小时内回原航区接回。

## 0.164.0 八舰巡览

[选择驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[免登录近看泰坦](http://127.0.0.1:8791/showroom.html#XT-74/5334/ship/0/0/tour)　·　[八舰离线图鉴和 Blender 工程](https://ly0.github.io/starwake/output/Starwake-164/index.html)　·　[操作与尺寸](docs/titans-164.md)

在舰船整备里选中泰坦，点「巡览」。展厅中按 **T** 暂停或继续，按 **E** 点火、**V** 换视角、**F** 切全景。想看不同船型的实际大小，按 **C** 打开同尺对照。关掉驾驶舱时，回原 Chrome 个人资料按 **⌘ ⇧ T**，也可以从上方的驾驶员列表选回角色。

## 0.163.0 航迹盘与定点飞行

[找回驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[操作指南](docs/tactical-163.md)　·　[实机演练](https://ly0.github.io/starwake/output/Starwake-163/index.html)

出港后按 **Ctrl + D** 或 **Shift + G** 打开航迹盘。悬停装备看最佳距离和失准，选中目标看高差、命中预报或在途弹体。按住 **Q** 在空白处点一次定方位和距离，上下移鼠标调整仰角，再点一次启航。第二次点击前松开 Q 会取消。

## 0.162.0 军团驻地与舰船同尺对照

[继续本机试玩服的驾驶员](http://127.0.0.1:8791/?pilots=1)　·　[免登录舰港展厅](http://127.0.0.1:8791/showroom.html)　·　[港口与舰船尺寸](docs/yardscale-162.md)　·　[同尺图集](https://ly0.github.io/starwake/output/Starwake-162/index.html)

在「舰船整备 → 停靠指南」选择舰型和设施，点 **同尺对照**。在太空中可以右键白鹿天垒，选 **本舰与设施同尺对照**。标尺和泊位预报不会发出航行指令。主图以同一比例显示舰体和建筑，左侧特写单独标出倍率。

[关闭浏览器后怎样继续](docs/yardscale-162.md)　·　[找回驾驶员与安全离舰演练](https://ly0.github.io/starwake/output/Starwake-return.html)　·　[无垠雪原建模文件](tools/ship/hangar/SC-74.blend)　·　[太阳熔炉建模文件](tools/ship/hangar/CI-11.blend)

在探针界面，装填倒计时结束后会显示「确认发射中」。收到服务端回执后才计入在外探针。

## 0.161.0 本舰特性与后勤预报

[专业技能与机群](docs/specialties-161.md)　·　[舰型对照与训练计划](https://ly0.github.io/starwake/docs/traits-161.html)　·　[特性明细](docs/traits-161.csv)　·　[实机操作图](https://ly0.github.io/starwake/output/Starwake-161/index.html)

按 **Shift + F → 本舰特性**，查看 26 艘指挥、航母、工业和后勤舰的固定与技能加成。点击 0 至 V 级试算，把需要的技能加入训练队列。已锁定受援舰时，可在远程维修设备右侧查看预计修复量。按 **Shift + A** 检查机群读数。

## 0.160.0 旗舰火控与独立弹仓

[旗舰武器操作](docs/armament-160.md)　·　[火力与备弹试算](https://ly0.github.io/starwake/docs/ballistics-160.html)　·　[武器及弹药表](docs/ballistics-160.csv)　·　[实机图集](https://ly0.github.io/starwake/output/Starwake-160/index.html)　·　[试玩服驾驶员列表](http://127.0.0.1:8791/?pilots=1)

用 **Shift + F** 选择高槽和武器，在「操作与补给」采购匹配弹药、装进随舰货舱并装填。**Alt + F → 炮位近看** 可查看实装的舰背与舰腹炮座。锁定目标后查看命中率和预计到达时间。每个高槽独立处理装填、射击、停火与晶体磨损。

## 0.159.0 舰载系统与舰队投送

[试玩服驾驶员列表](http://127.0.0.1:8791/?pilots=1)　·　[从白鹿径出航](docs/shipboard-159.md)　·　[可搜索的舰载系统图鉴](https://ly0.github.io/starwake/docs/systems-159.html)　·　[设备与物资表](docs/systems-159.csv)　·　[30 张 Chrome 实机画面](https://ly0.github.io/starwake/output/Starwake-159/index.html)

误关窗口时，在原 Chrome 个人资料里按 **⌘ ⇧ T**，也可以从驾驶员列表选择已保存的角色。按 **Shift + F** 打开舰载系统。选择槽位、核对技能和资源，在「操作与补给」把燃料装船。跳桥、集群跳跃、移动克隆、维护舱和矿物压缩各有独立操作入口。定向武器需持续锁定，范围武器会在释放前显示射界与倒计时。

## 0.158.0 船台与专用舱

[船台与回港手册](docs/shipyards-158.md)　·　[按舰型查泊位和用料](https://ly0.github.io/starwake/docs/ports-158.html)　·　[214 种舰船数据表](docs/fleet-158.csv)　·　[试玩服驾驶员列表](http://127.0.0.1:8791/?pilots=1)

在「舰船整备 → 停靠指南」查普通空间站、城塞、工程坞和精炼厂的泊位。黄色上箭头表示只能把刚在当地造好的舰船开出去。超级航母和泰坦请预先选好回港的 XL 城塞。用「舰船货舱 → 专用舱」装运整舰、工业设施、舰队物资或采集物。

## 0.157.0 港务船与到港记录

[Chrome 试玩服](http://127.0.0.1:8791/?v=157)　·　[三段船流实录](https://ly0.github.io/starwake/output/Starwake-157-traffic.html)　·　[港务船与到港记录指南](docs/harbor-157.md)　·　[超级航母与空间站同尺对照](output/Starwake-157-scale.jpg)

在空间站、启用的城塞和星门外直接点船，或展开 **空间总览 → 全部 → 港务船**。按 **V** 查看该船，右键可查母港、泊位和当前航速。服务器处理出港、减速作业、返泊、受击撤离与损毁。高安区攻击民船会触发执法，主动锁定还会中断自己的城塞系留。

按 **Alt + M** 打开 **航迹簿 → 到港记录**，或从机库的 **入港记录** 进入。可回看最近 12 条个人记录，包括自动接近、仅折航、撤销停靠和客运。低功耗模式使用二维航迹图。

## 0.156.0 选择城塞落点与装配电子战设备

[Chrome 试玩服](http://127.0.0.1:8791/?v=156)　·　[三趟进港对照](https://ly0.github.io/starwake/output/Starwake-156-approach.html)　·　[白鹿天垒实飞](https://ly0.github.io/starwake/output/Starwake-156-landing.html)　·　[双舰交战实录](https://ly0.github.io/starwake/output/Starwake-156-spectrum.html)

**想在白鹿天垒外看城塞**，离港后在同星系的另一处航区选中白鹿天垒，点右上角 **落点**，保留 30 km，点 **仅折航**。视角可以拖动，距离从城塞外缘算起。校准前可在 10 到 100 km 之间按 1 km 调整，右键菜单也提供六档常用距离。船会带着退出速度在太空中滑行。详见[城塞进场指南](docs/stand-156.md)。

**要进机库**，选 **折航并停靠**。如果退出时已在 1 km 停靠圈内并获准靠泊，最快 0.2 秒就能入港。已经在折航途中时，点 **留在站外** 可以撤销停靠申请，落点不变。在机库打开 **入港记录** 可查看本次自动进港的校准、折航和最后接近分别花了多久。

**只想换船**，在私人机库选中已停在另一座港口的自有舰，点 **站间客运**。船票写明预计用时，班次只载驾驶员。到站后看 **客运到站**，可核对原舰的停放地点和当前载具。

**要装电子战设备**，停靠后从舰船整备进入 **电子战**。十类设备各有三款，购买、替换、上下线和转卖都经过服务端。离港后，点击中槽或按 **Alt + F1** 至 **Alt + F8** 启动对应设备，右键可只运行一轮。详见[电子战与反制指南](docs/spectrum-156.md)。

## 0.155.0 进港记录、站外系留与舰体损管

[Chrome 试玩服](http://127.0.0.1:8791/?v=155)　·　[白鹿天垒三次进港实录](https://ly0.github.io/starwake/output/Starwake-155-docking.html)　·　[太阳熔炉维修实录与泰坦对照](https://ly0.github.io/starwake/output/Starwake-155-repairs.html)　·　[舰况与告警指南](docs/damage-155.md)

进库后可打开 **入港记录**，查看退出折航时的距离、航速和实际接近用时。若落点已经在停靠圈内，预先申请的停靠最快只需 0.2 秒。入库镜头期间就能使用服务，拖动视角可随时接管。

想停在白鹿天垒外修船，右键城塞选 **仅折航**。如果已经点了 **折航并停靠**，在退出前点 **留在站外**。距外缘 10 km 内可在满足条件时系留，距外缘 1 km 内可申请停靠。确认出现「系留维修」或「系留保护」后再停留。主动锁定会中断系留。

按 **Alt + S** 或右键护盾条，查看损伤位置、维修进度和预计用时，分别设置护盾、装甲、结构与电容告警。修复结构后继续补装甲，其他维修项目可以同时进行。想进机库时选中城塞按 **D**。

## 0.154.0 进港前改变决定

[Chrome 试玩服](http://127.0.0.1:8791/?v=154)　·　[原速实飞与航迹图](https://ly0.github.io/starwake/output/Starwake-154-flight.html)　·　[白鹿天垒驾驶指南](docs/approach-154.md)

想看站外景色，右键白鹿天垒，选 **仅折航**。已经选了 **折航并停靠**，可以在折航途中点 **留在站外**。它保留本次航程和落点，只取消自动进港。等看完后选中城塞，按 **D** 申请停靠。

表盘倒计时指向退出折航的时刻。航迹图按距离移动，下面的速度曲线按时间移动。降速后仍会惯性滑行。预定落点已在城塞停靠圈内时，自动停靠可直接入库。普通站、城塞和星门的进场动作各自独立，途中航标可以从存档恢复。

## 0.153.0 白鹿天垒进港、战损报告与残骸回收

[白鹿天垒实飞与操作图解](https://ly0.github.io/starwake/output/Starwake-153-arrival.html)　·　[折航与站间客运](docs/arrival-153.md)

**想在城塞外看看，选「仅折航」。** 离港后，在总览右键同星系远处的白鹿天垒。选「折航并停靠」时，飞船会退出跃迁，再按剩余距离自行接近和停靠。想把舰船留在原港，可以在私人机库中选择目的港的船，打开站间客运，选「仅到站」或「到站后登上」。

[独立试玩服](http://127.0.0.1:8791/?v=153)　·　[实飞图解与泰坦解体回放](https://ly0.github.io/starwake/output/Starwake-153.html)　·　[回收与交战规则](docs/flight-wrecks-153.md)

**开泰坦去普通站办事，先在城塞私人机库离舰。** 主动在站外弹射会留下可被他人登舰或摧毁的无人舰。爆船后先用太空舱脱险，有时间再右键残骸保存位置。按 **Shift + K → 战损报告** 查看参战记录、舰体和物资去向。用有货舱的舰船接近残骸，选中后按 **A**，在 2.5 km 内按需取货。未经授权取走他人物资可能获得 15 分钟嫌疑标记。

## 0.152.0 太空舱与医疗克隆

[本机独立试玩服](http://127.0.0.1:8791/?v=152)　·　[实飞图解和三维舱体](https://ly0.github.io/starwake/output/Starwake-152.html)　·　[操作、风险与复苏](docs/capsule-152.md)

泰坦可以留在白鹿天垒。在私人机库点 **离舰 · 进入太空舱**，确认并等 10 秒，按 **D** 离港。用分号键打开星系航点，选择 **空间站 → 白鹿庭医研院 → 折航并停靠**。返回白鹿天垒后点 **登舰 · 永昼王座**。停在其他地点时按 **I** 查看泊位。旧标签页请在 Chrome 按 **⌘⇧R** 加载新界面。

**太空中右键速度表的站外弹射存在丢船风险。** 原舰会留在太空，可被其他玩家登舰或击毁。常规战斗爆船后可立即驾驶太空舱跃迁。太空舱被击毁后，驾驶员在医疗母港复苏。按 **Shift + N → 医疗母港** 查看当前登记地点和复苏记录。

## 0.151.0 舰体、城塞与光照

[本机独立试玩服](http://127.0.0.1:8791/?v=151)　·　[原版与新版三维对照](https://ly0.github.io/starwake/output/Starwake-151-3D.html)　·　[机库与站外实拍](https://ly0.github.io/starwake/output/Starwake-151.html#exterior-1)　·　[建模记录和画质排查](docs/sculpture-151.md)

旧标签页重新连上服务器后可能仍保留原来的立体模型。首次升级请在 Chrome 按 **⌘⇧R**。打开齿轮 → **界面与声音**，检查版本、三维画布尺寸和本舰模型状态。以后重连时检测到新版本，齿轮会显示一个金色圆点。可以等到安全停靠后再确认刷新。

离港后，点系留标记或在总览选中城塞，按 **V** 观察。按 **Control + F9** 可以隐藏和恢复界面。选择目标无需锁定。锁定会中断系留保护。

## 0.151.0 火力与损管

[双人实战图解](https://ly0.github.io/starwake/output/Starwake-151.html)　·　[火力与损管手册](docs/gunnery-151.md)　·　[本机独立试玩服](http://127.0.0.1:8791/)

在装配窗口 **Alt + F** 预览本舰炮座。在太空按 **L** 锁定目标，等读条完成后查看护盾、装甲和结构。按对应高槽键开火，按 **Shift + K** 查看分层命中、弹体飞行时间和有效维修量。战斗记录可以搜索、暂停滚动和导出。

民用装甲维修器在周期结束时补甲，护盾回充设备在周期开始时补盾。装甲可以修复，结构损伤仍需单独处理。老角色的合计耐久保留。

## 0.150.0 城塞系留与驻港管理

[白鹿天垒操作图解与城塞图鉴](https://ly0.github.io/starwake/output/Starwake-150.html)　·　[驻港手册](docs/shore-150.md)　·　[本机独立试玩服](http://127.0.0.1:8791/)

按 **G → 军团建筑**，团长和执行官可直接点城塞名旁的 **改名**。右键菜单仍可改名或申请停靠。更名保留舰船、仓库、泊位和通行名单。

九种城塞各有独立模型。持有停靠权且符合舰级等条件时，飞到距城塞泊位边界 10 km 内可自动系留。留意航速表上方的保护状态，主动锁定目标会立即断开系留。按 **T** 看保护范围，选中城塞后按 **V** 查看外景。

## 0.149.3 驾驶舱、城塞停靠与改名

驾驶舱会根据窗口宽度为舰名、安全按钮、航速控制和装备留出空间。窄窗口显示不下一整排装备时，把指针移到要查看的那一排，滚动鼠标滚轮或用触控板横滑，就能查看其余槽位。

[舰船选用指南](docs/fleet-148.md)　·　[200 款舰船基础参数](docs/fleet-148.csv)　·　[本机独立试玩服](http://127.0.0.1:8791/)

停靠后按 **I → 机库与采购**。搜索舰名、型号、船厂或停靠地，按舰级和所在站点筛选。点 **同尺对照**，把一艘 48 米的「逐电」和一艘 17,460 米的「初始奇点」放到同一标尺上。用 **舰船涂装** 预览外观，异地整装舰可直接规划航线。

现有 29 款战列系列、34 款旗舰和 14 款超级旗舰，后者包含 8 款泰坦。战斗和工业旗舰使用低安或零安泊位，泰坦和超级航母需要有访问权限的 XL 城塞。大型舰船离港时会避让定班货船的航道。跃迁到星门和下令过门是两种操作，观察距离和所需的接近过程见[进场说明](docs/fleet-148.md#星门进场)。

离港后，右键空间总览「全部」或「设施」里的城塞。同一星系的远处目标选 **折航并停靠**，只想停在外面选 **仅折航**。已经在附近时，右键城塞模型或太空标记选 **停靠**。也可以右键太空空白处，打开 **城塞** 分页。服务端会在接单和进港时复核舰型、设施状态和停靠许可。

M 城塞接纳常规舰船和货舰，L 还接纳普通旗舰，XL 还接纳泰坦和超级航母。城塞是否能交易取决于交易服务。泊位分级参考 [CCP 建筑停靠表](https://support.eveonline.com/hc/en-us/articles/213021829-Upwell-Structures)，总览可见范围参考 [EVE University 的设施检索说明](https://wiki.eveuniversity.org/Upwell_structure#Finding_Structures)。

按 **G → 军团建筑** 可查看建筑和授权。右键城塞名可以停靠，团长和执行官还可选 **城塞改名**。也可以按 **Shift + O → 远港设施 → 管理**，输入 1 至 24 个字符的新名称，点击 **更改名称 → 确认执行**。私人城塞由所有者改名。更名保留原有舰船、仓库、权限与航行目标。军团记录会写入经办人和更名前后的名称。军团建筑的业主收入进入军团金库，团长可在总部查看记录和办理提取。

同星系两港中至少一端要是城塞，目的港要有自己的船。停靠后清空货舱，打开 **I → 机库与采购**，选中停在目的港的自有舰船，点 **站间客运 · 选择到站方式**。选 **仅到站** 会在目的港进入太空舱。选 **到站后登上** 会在那里换乘选中的舰船。船体和装配都留在原泊位，途中可取消。

[查看站间客运选择](output/Starwake-153/flight/03-ferry.jpg)　·　[查看城塞右键菜单](output/Starwake-153/flight/04-orders.jpg)

0.149.1 修正接驳抵达后泊位和管理入口可能仍指向出发港的问题，补齐 200 款舰船的采矿光束挂点，并统一整备窗口和动力试装的剩余功率显示。

## 0.146 私人机库与装填

停靠后按 **I**，切到 **私人机库**。打包船、整装合同和随舰货物各自保留实际交割地点。选择有“待组装”或“整装寄存”标记的船，核对交割站，确认入库后再点“换乘”。异地交付可从同一卡片规划航线。已成交的卖家不再持有该船。详见[购船到出港的操作图](https://ly0.github.io/starwake/output/Starwake-boarding.html)。

同型舰的独立封存记录显示在对应的机库卡片。点击 **管理封存舰** 查看保管站和装备数量。在保管站可以交换两艘同型船，原有装备、改装件、损伤、涂装和机体随各自船体保留，常规耗材先退回共用库存。出港前可以换回。若旧船已转让，可直接提取。另一艘已组装的同型船停在外站时，请先飞回或在原站打包。初始舰遇难补发仍遵循原站保管规则。

按 **Shift + X** 打开扫描。探针装填栏可指定数量、切换自动补装、单独发射、收回或卸载。深空发射器的 8 m³ 容量可装 80 枚 0.1 m³ 的探针或 8 枚 1 m³ 的追踪探针，一次最多发射 8 枚。太空换装用时 10 秒，阵列展开、转场与分析分段计时。货舱预留回收空间，装填和在外的探针不能同时卖出。旧版满仓存档中受体积变化影响的探针可随舰保留，卸货后按现行体积计算。数据和取舍见后续航行说明。

## 0.145 深空航行

[深空航行手册](https://ly0.github.io/starwake/docs/field-145.html)　·　[随身单文件版](https://ly0.github.io/starwake/docs/field-145.html)　·　[全品类 CSV](docs/field-145.csv)　·　[规则、数据和验证范围](docs/field-145.md)

用 Chrome 打开本机的[主服](http://127.0.0.1:8787/)或[独立试玩服](http://127.0.0.1:8791/)。两个端口独立保存角色、资产和订单。服务切换后原窗口会尝试重连，收到更新提示时刷新同一标签页。既有角色可从头像里的档案新建另一位飞行员体验出身选择。

**第一次进洞**　在站内按 **Shift+X**，购齐勘探套装。若仍在归航学区，在探针阵列页查看「前往」后面的星系和跳数，先飞出学区。用 8 枚探针从大范围向内收敛，把虫洞信号定位到 100%。跃迁后记录入口，在 5 km 内穿越，再到另一侧记录返程点。抵达时有 60 秒隐形保护和独立的 10 秒交接计时。落点可能在通行距离外，同一端每 5 分钟只能通过一次。

| 想做什么 | 驾驶舱入口 | 操作参考 |
|---|---|---|
| 选择出身，了解初始技能和学籍 | 登录页或头像 | [文明与学院](https://ly0.github.io/starwake/docs/field-145.html#origins) |
| 探针定位、定向扫描、测量与共享航标 | Shift+X、Shift+D、Shift+L | [扫描与测量](https://ly0.github.io/starwake/docs/field-145.html#guide/survey) |
| 检查极化、天象和已走过的虫洞 | M → 虫洞航图 | [天象与遗址](https://ly0.github.io/starwake/docs/field-145.html#outer) |
| 通过加速门与受限房间 | Shift+X → 现场 | [死亡空间与远征](https://ly0.github.io/starwake/docs/field-145.html#guide/dead) |
| 使用引线，三层限时返航 | Shift+X → 深渊 | [深渊三层航程](https://ly0.github.io/starwake/docs/field-145.html#guide/abyss) |
| 处理守卫残骸、货权与打捞 | Shift+X → 残骸 | [回收作业](https://ly0.github.io/starwake/docs/field-145.html#guide/reclaim) |
| 查看物品属性、货源、先修和挂牌条件 | B、Shift+R | [2,585 种商品](https://ly0.github.io/starwake/docs/field-145.html#items) |
| 注入专业教材、安装植入体和使用增效剂 | K → 专业技能、Shift+N | [克隆与训练](https://ly0.github.io/starwake/docs/field-145.html#guide/body) |
| 编组无人机、调度舰载机 | Shift+A | [随舰设备](https://ly0.github.io/starwake/docs/field-145.html#guide/mining) |
| 部署建筑与改装、开通服务 | Shift+O | [远港设施](https://ly0.github.io/starwake/docs/field-145.html#guide/base) |
| 勘探卫星，管理月岩开采和自动月井 | Shift+X、Shift+O | [月面取样](https://ly0.github.io/starwake/docs/field-145.html#guide/moon) |
| 部署行星设施、采集、管线、生产与海关进出 | Shift+P | [配方试算](https://ly0.github.io/starwake/docs/field-145.html#planet) |

下文的早期实飞记录可能使用旧版岚港出生点、舰体初值和历史报价。当前玩法以深空航行手册和服务端确认页为准。

## 星港市场

[基础市场交易方式](https://ly0.github.io/starwake/docs/market-142.html)　·　[看 EVE 分类和交易规则对照](docs/market-142.md)　·　[下载 245 种商品表](docs/market-142.csv)

按 **B → 区域行情 → 全部商品**，按名称、型号、类别或势力找商品。玩家卖价、玩家收购和 NPC 现货分列。勾选「有玩家报价」只看本星域其他玩家的挂单。点「出售指南」可查看本港库存、待整理物品和合同入口。

- **B → 舰船市场** 可以交易包装船。先买一艘雨燕，组装后到机库换乘。保留装配转卖时选择整装合同，重新包装会销毁已装改装件。
- **U → 蓝图库 → 打包交付** 可批量制造同型舰船。完工后到开工站取货，再到市场挂单。
- **Shift+U → 持有** 可检查蓝图状态。原封原件能转入包装库存，副本及使用过的原件可以签合同。
- 货物限价卖单可选随舰货舱或本港仓库。异地买到的货物留在成交站，卖家在市场提取待清算货款。

[查看两名玩家从挂单到结清的 15 步实拍](https://ly0.github.io/starwake/docs/market-142.html#examples)。若使用[独立试玩服](http://127.0.0.1:8791/)，请在原来的 Chrome 窗口刷新。它和 [8787 服](http://127.0.0.1:8787/) 分开保存角色、钱包和订单。

<details>
<summary>查看 0.142 基础商品目录的历史构建说明</summary>

在项目目录运行以下命令。最后一条使用本机 Chrome 和临时存档，逐项核对市场中的商品编号、名称、交割站基准价和势力兑换标识。

```sh
node docs/market-142-build.mjs --check
node docs/market-142-export.mjs
node docs/market-142-check.mjs --portable
```

单文件手册位于 `output/Starwake-142-market.html`。完整目录和成交回放都可以离线打开，跳转到参考资料时才需要网络。修改本版说明后可用 `node docs/market-142-build.mjs` 重新生成页面和 CSV。

</details>

## 岚港首单

[看两名飞行员完成首单](https://ly0.github.io/starwake/docs/first-order-141.html)　·　[查装备和技能](https://ly0.github.io/starwake/docs/first-order-141.html#desk)　·　[算采购和制造成本](https://ly0.github.io/starwake/docs/first-order-141.html#budget)　·　[图文步骤](docs/first-order-141.md)

按 **Shift+U** 打开装备蓝图。选「蜂巢附甲板 I → 装舰预览 → 低槽 2」，切换科技 II 和砧星，观察巡光者的质量、对齐时间和 CPU 余量。可以先试装，决定后再花钱。**B → 舰船装备** 可以直接买成品。

[![岚港工业服务，装配台正在制造两件导流加力燃烧器](docs/first-order-141-heads.jpg)](https://ly0.github.io/starwake/docs/first-order-141.html)

第一次制造可从导流加力燃烧器 I 开始。先点装舰技能旁的「规划训练」，再购买原件。设数量为 2，勾选「补购缺料」，核对确认单。按 **U → 生产队列** 查看进度。完工后回开工站交付，选择「模拟装配」自用或「挂卖单」出售。

## 先试装，再决定买哪一种

[分段看「鹞风首航」实录](https://ly0.github.io/starwake/docs/helm-140.html)　·　[同槽对比、技能排队与实飞操作](docs/helm-140.md)　·　[直接播放 MP4](https://ly0.github.io/starwake/films/helm-140/)

在 **B → 舰船装备 → 衍生型 → 属性比较** 里，把两件中槽装备放到同一艘船上试算。点「双件检视」，拖动同步旋转，点「拆解」查看内部构造。「技能」显示当前等级、训练进度和还需追加的时间。「货源」可以分开看本港玩家卖单、供应处和对应机构的兑换价。

[![巡光者的中槽一，左侧为科技 II 型，右侧为鹞风](docs/helm-140-pair.jpg)](https://ly0.github.io/starwake/docs/helm-140.html#pair)

**Alt+W** 打开忠诚点钱包。选「环港重工 → 砧星 · 蜂巢附甲板」，可直接安排损管 II 的训练、找代理人接委托或查看本港订单。[看一个新角色如何用首笔 160 LP 换装](https://ly0.github.io/starwake/docs/loyalty-140.html)　·　[对比自用和转卖](https://ly0.github.io/starwake/docs/loyalty-140.html#orders)

选中目标后长按总览行，向外拖动可以临时调节航行距离。也可以按 **反引号 → S → ↑ / ↓ → Enter** 设置本次折航落距。**Esc** 取消未提交的指令。

[打开装配图鉴](https://ly0.github.io/starwake/docs/fitting-139.html)　·　[查看装配、市场与技能书指南](docs/fitting-139.md)

按 **B → 舰船装备** 搜「导流」，在「衍生型」里比较同系列的六个型号。接着点「装配效果」，查看装船后的质量、对齐时间、CPU 和能量栅格。点击图中的速度曲线进入动力试航。

[![比较同一中槽可以安装的六种加力燃烧器](docs/fitting-139-family.jpg)](https://ly0.github.io/starwake/docs/fitting-139.html)

**Alt+F** 打开装配。旧版舰船先停靠，在这里检查已映射的设备并确认启用槽位。**F1 至 F8** 控制高槽，搭配 **Alt** 控制中槽，搭配 **Ctrl** 控制低槽。**数字 2** 采矿，**数字 5** 返港。右键或长按槽位可单独停用和启用。

**K** 打开技能书与训练队列。试装时点「规划所需技能」，核对前置要求、书费和用时。停靠后点装配页底部报价，可在本星系多个交割站比较整套缺件。**Alt+C → 装备机库** 存取实物。势力型可用所属机构忠诚点加星币兑换，也能在玩家市场购买。

**装配页怎么看数量**　「已装 1 · 机库 0」表示唯一的一件已经装上。试装两件时只需补一件。点装备搜索框旁的筛选按钮，勾选「本舰已装」和「本港机库」，可以找出还有备件的已装型号。

离线图鉴可比较 8 艘舰体、124 件装备。在游戏内的 **Alt+F → 装配方案 → 导入 / 导出** 粘贴图鉴生成的 SW2 方案码，点「导入并模拟」核对自己已有的技能与库存。

## 有警察，为什么还有红名

先看[岚港实录与星门两端](https://ly0.github.io/starwake/docs/circuit-137.html)，也可打开[一分钟视频](https://ly0.github.io/starwake/films/circuit-137/)或[图文说明](docs/circuit-137.md)。按 **Alt+I** 打开本地名单，切换「全星系」和「同场」。进港后还有「同站」，可查看在本站停靠的其他人。点身份标签可查明标记来源和当前许可。

[![岚港执法到场，涉事者还在现场](docs/circuit-137-contact.jpg)](docs/circuit-137.md)

在曙光按左上角 **0.9**，选「治安回放 → 高安出警」。逐帧看第 12 秒和第 15 秒。前者能同时看到涉事舰与执法舰，后者只有长衡在值守。实际飞行中，当事人回港后，刑事标记仍可能显示在本地名单里。**交战前看目标的许可**，颜色也可能来自你自己的私人标记。

通过星门后，本舰停在接收门外缘 12 km。点上方「离门保护」看两个独立倒计时，返跳等待 10 秒，隐匿最长 60 秒。观察同伴来船时可以看到星门亮起，等对方显形才能看见舰船。详见[在门区接人](docs/receiving.md)。

## 在岚港看一场巡缉

[离线治安回放](https://ly0.github.io/starwake/docs/circuit-137-replay.html)允许逐帧查看，也可试验私人标记和辖区对照。

点左上角安等数字，打开 **治安回放**。先在「双舰巡缉」选择两艘折羽，观察它们各自追踪谁。按「全景」查看航迹关系，再从「高安出警」对比锁定、刑事标记和执法到场。演示用独立模拟记录，不改变角色状态。线上航行仍会继续。

[![两艘巡缉舰同时追踪，只有一人公开通缉](docs/circuit-duty.jpg)](docs/jurisdiction.md)

**Alt+O** 可从「治安」预设添加交战许可、追缉和对我动作。**Alt+Shift+S** 查看交战保护（旧版舰船用 **Alt+F1**），默认拦截会引发嫌疑或刑事标记的指令。放宽设置后需重新下令。请以本舰对目标的许可为准。

选中同场飞行员后按 **P**，在档案里设置[私人标记](docs/circuit-private-mark.jpg)。按 **N** 进入通讯录的「联系人」页管理标记。虚线「私·避让」只代表你的判断，让名字变红也不会授权交战。详情见[交战许可与颜色](docs/jurisdiction.md)。

按 **M** 选定目的地，展开[沿途治安](docs/jurisdiction.md#进星门前看一眼沿途治安)。出发地和每一跳分别显示当地巡缉线、矿带风险与本舰预报。点警示或列表项只查看，不改变航线。

在源码目录可执行 `node tools/lookout/build.mjs output/lookout.html`，将四段回放、独立的安等对照和两位观察者的标记练习打包成一份离线网页。用 `node tools/lookout/verify.mjs output/lookout.html` 检查本地 3D 画面与触屏俯视图。构建程序只新建文件，已有同名文件时请使用其他输出名。

## 第一趟远行

先试试[岚港初航 · 13 步交互练习](https://ly0.github.io/starwake/docs/flight-school.html)。用浏览器打开本地 HTML，保留同目录中的 [两分钟录像](https://ly0.github.io/starwake/films/flight-school/)。可以慢放、逐段练习或直接跳到采矿，不会改变存档。

离开曙光的岚港后，按 **2** 选中星砂矿带，按 **S** 飞过 37.57 AU。抵达后从「资源」选星砂矿，按 **2** 锁定、接近、采矿。按 **5** 返港。矿带、星门和空间站各有自己的航区。

[![在空间站从总览选择远方矿带](docs/circuit-directory.jpg)](docs/jurisdiction.md)

**星门**　[手动与自动进场](docs/gate-flight.md)有不同的落点。10 km 可以是落点到门的距离。本地滑跃要求起航距离至少 150 km。想一次过门按 **D**，只到门口按 **S**。

**总览**　点击左上角的安等数字，查看当前目标受到的保护、警察正在追踪谁，以及本地矿带风险。[锁定、警察与红名](docs/jurisdiction.md)有不同含义。金色尖角表示对方已锁定你，红色尖角表示正在交战。港务巡缉也可能追踪中立玩家。右击同区飞行员可以约定 5 分钟演练。

**整备**　停靠后按 **Alt+F**，查看高槽、中槽、低槽、改装件和无人机舱。在太空右键或长按已装的交战装备可选择主组。早期舰船的[主回路](docs/circuit-mirror.jpg)可在停靠后迁至独立槽位。高安区对受保护目标启用回路会招来执法舰。

[![六种主回路的独立模型](docs/circuit-cores.png)](docs/jurisdiction.md)

以下旧版操作影片保留录制时的港区景物。当前版本请先折航至矿带。　·　[泊位货梯](docs/stowage.md)　·　[返航灯列](docs/berthing.md)　·　[进港实飞](https://ly0.github.io/starwake/films/berthing/)　·　[岚港外的第一炉玻璃](docs/assay.md)　·　[航迹盘与四路锁定](docs/ranging.md)　·　[越过三十公里](docs/overrun.md)　·　[双舰支援实飞](https://ly0.github.io/starwake/films/overrun/)　·　[失联观测站](docs/abyss.md)　·　[站门距离实测](docs/scale.md#从海洋行星到绿洲高轨)　·　[推进与装配](docs/propulsion.md)

**试一趟星门**　离港后按分号，点「星门 → 信风」。按 **D** 直通，按 **S** 停在门前，星图自动导航会从 **10 km** 处向通行线推进。已在门前 10 km 时，可按 **Q** 接近或 **D** 继续过门。本地滑跃至少需要 **150 km**。[查看三舰实测与操作说明](docs/gate-flight.md)

**试一趟出港**　如果已经在太空，先按 **5** 停靠。看右侧「引导离港」下方的预计秒数，按 **Shift+E** 出发。看着空间站逐渐远去，再按一次切到舰尾视角。飞完 3.8 km 后会在港外停稳。途中按 **空格** 可以解除引导，观察舰船继续滑行。**D** 仍可直接离港。

[![出港的巡光者与岚港外环](docs/castoff-hull.jpg)](https://ly0.github.io/starwake/docs/castoff.html)

打开 [交互飞行记录](https://ly0.github.io/starwake/docs/castoff.html)，点「锁定」，用左右键逐次核对速度、剩余锁定时间与录像。也可以直接看[完整的 34.5 秒实飞](https://ly0.github.io/starwake/films/castoff/)。

**试用货梯**　停靠后按 **Alt+C**，选中货物并「存入本港」。点工具栏的「货梯」，跟随本次装卸，或切换全景看货箱从舰腹落到轨道。新角色空舱时，可先离港，按 **2**、**S** 抵达矿带再采集。按 **Alt+Shift+C** 可把随舰货舱放到市场旁边。

[![岚港货梯接下巡光者的第一箱钛辉石](docs/stowage-hoist.jpg)](https://ly0.github.io/starwake/films/stowage/)

**试飞返港**　离港后选中出港引航标，点 **接近**，按 **空格** 收油观察惯性。按 **5** 返港，点顶部 **镜头**。蓝灯指往泊位，琥珀色表示正在制动。转动或缩放视角退出镜头，按空格中止进港。

[![岚港外正在进港的巡光者和往来星舰](docs/berthing-clear.jpg)](https://ly0.github.io/starwake/films/berthing/#t=22.866)

**定量采集**　在矿带选中星砂矿后按 **Shift+M**，选「按蓝图 → 折光玻璃」，填 **3** 批。确认采集后观察速度和锁定进度。进入 5 km 后，点「全景」看同伴开采。备齐 60 份星砂后采集器会自动停机。按 **5** 返港，在停靠服务里开工。

**在矿带看距离**　按 **2**、**S** 到达矿带，选中星砂矿，按 **Shift+G** 看采集圈。按 **2** 起步，再点「停点」看现在收油会滑到哪里。按 **空格** 断推。回到舰外视角后，按 **Shift+C** 从本舰跟随一艘过港商船。用 **L** 锁定，**Shift+1** 至 **Shift+4** 切换通道。

**第一次出港**　按 **Alt+X** 或点「任务追踪 → 随航」。点「折航至星砂矿带」，抵达再点「采集」，试着按空格收油，看左侧的滑行余程。采够 20 份先领第一章报酬，再按 5 进港。触屏可在任务中心的当前章节接通随航。

<details>
<summary>更多驾驶手册与实飞录像</summary>

**航行手册**　[交会后](docs/keel.md)　·　[随航的第一天](docs/airwaves.md)　·　[港外试航](docs/runway.md)　·　[设备剖视](docs/mechanism.md)　·　[整套配装](docs/designs.md)　·　[全域搜索](docs/search.md)　·　[黑洞观测](docs/lensing.md)　·　[总览与近点监视](docs/watch.md)

**驾驶与协作**　[三波实飞](https://ly0.github.io/starwake/films/abyss/)　·　[双舰实飞与第三人视角](https://ly0.github.io/starwake/films/keel/)　·　[前五章实飞](https://ly0.github.io/starwake/films/airwaves/)　·　[岚港三科实飞](https://ly0.github.io/starwake/films/runway/)　·　[双环试车](https://ly0.github.io/starwake/films/mechanism/)　·　[轻装快线实飞](https://ly0.github.io/starwake/films/dispatchfit/)　·　[去凝霜冰库](https://ly0.github.io/starwake/films/coldchain/)　·　[烬海的光](https://ly0.github.io/starwake/films/embersea/)　·　[三舰搜救实录](https://ly0.github.io/starwake/films/whalelight/)　·　[与焚星并航](https://ly0.github.io/starwake/films/parallel/)　·　[岚港前的两次收油选择](https://ly0.github.io/starwake/films/helm-burn/)　·　[跟拍岚港商船](https://ly0.github.io/starwake/films/helm-crew/)　·　[岚港的最后三公里](https://ly0.github.io/starwake/films/helm-contact/)　·　[反推与双舰试飞](https://ly0.github.io/starwake/films/helm-twins/)

**天体与航线**　[起步、反推与停车实录](https://ly0.github.io/starwake/films/drive/)　·　[墨玉要塞换门实飞](https://ly0.github.io/starwake/films/feeder/)　·　[从岚港窗带量到信风月港](https://ly0.github.io/starwake/films/foundry/)　·　[同月两港与远方的星门](https://ly0.github.io/starwake/films/sisterports/)　·　[两座月港的舷窗](https://ly0.github.io/starwake/films/twoharbors/)　·　[从风筝座飞到落灰峡](https://ly0.github.io/starwake/films/skybridge/)　·　[旋转星图再过门](https://ly0.github.io/starwake/films/depthpass/)　·　[去行星背后的深空门](https://ly0.github.io/starwake/films/beyondlimb/)　·　[从空间站飞向高轨门](https://ly0.github.io/starwake/films/estuary/)

[双队会合](https://ly0.github.io/starwake/films/flightpath/)　·　[一把尺 · 从模型到实飞](https://ly0.github.io/starwake/films/lengths/)　·　[归阵 · 过门与返港](https://ly0.github.io/starwake/films/homeward/)　·　[雁灯 · 57 秒跟飞](https://ly0.github.io/starwake/films/guide-lights/)　·　[追星者 · 十二舰同行](https://ly0.github.io/starwake/films/squadron/)　·　[穿环 · 45 秒实飞](https://ly0.github.io/starwake/films/ringpass/)　·　[八次过门 · 2 分 58 秒实飞](https://ly0.github.io/starwake/films/eightgates/)　·　[全部录像](docs/flights.md)

</details>

![岚港与曙光 III，最近的星门还在 11.55 AU 外](docs/dolly-bow.jpg)

## 起步与锁定

到达星砂矿带后选中一片矿脉，按 **Q** 接近，观察速度表的实速和金色推力指针。按 **空格** 断推后仍会滑行。再按 **L** 观察目标卡倒计时，或直接按 **2**，舰船会自动靠近，锁定完成且进入 2 km 以内才会采集。

[实测数据与操作说明](docs/propulsion.md#起步制动和锁定)　·　[巡光者和矿脉同时锁定](docs/helm-sensors-pair.jpg)　·　[第一批矿砂入舱](docs/helm-sensors-yield.jpg)

## 越过三十公里

**支援舰只修护盾，也能拿到整份报酬。** 让同航区的队友打开裂隙，点速度表上方的「贡献」。离队友 16 km 内，离观测站 26 km 内，替已参战的队友投射护盾。每补回一点护盾就记一点贡献。

[![观测站的发光残环与第三波的守望者](docs/overrun-eye.jpg)](https://ly0.github.io/starwake/films/overrun/)

**停车也要算路程。** 结算要求至少 24 点贡献，清场时在观测站 30 km 内。试着加速离站，按 **空格** 收油。点「贡献」看接下来六秒的滑行轨迹。越过外圈后点「接近观测站」，飞船会带着刚才的速度转向。

[双舰支援与结算](docs/overrun.md)　·　[越界前的收油预报](docs/overrun-readout.jpg)　·　[手机回航](docs/overrun-outside.jpg)　·　[从高处返回](docs/overrun-under.jpg)　·　[另一条航迹的结局](docs/overrun-unpaid.jpg)

## 裂隙里的 4.2 秒

离港后按 **6** 发射探针，点「扫描 → 裂隙行动」。先看本舰以当前配装从静止出发，4.2 秒能飞多远。一级预警半径 4.7 km，初始巡光者全速还差 66 米。进入第三波前先保留一点速度。

[![观测站的破损经线环与两条交叉的发光带](docs/abyss-array.jpg)](docs/abyss.md)

点速度表上方的舰名可以切换目标，原来的总览筛选保持不变。第三波出现橙色预警时，点「向外全速」替换航向，需要增压再按 **3**，按 **空格** 收油。预警球会固定在本次脉冲锁定的位置。离场后仍有惯性，最后一波结束时记得留在观测站 30 km 内。

[图解和实飞数据](docs/abyss.md)　·　[守望者与预警球](https://ly0.github.io/starwake/films/abyss/#t=40.07)　·　[动力学](docs/propulsion.md)

## 启动与第一次飞行

点空间站里的「试航」，或在港外按 **Alt+U**。选「初灯」全推力出发，让白色的预计停点靠近金线，按 **空格** 收油。停稳后点「航速记录」，看看早一秒断推会差多远。[驾驶说明](docs/runway.md)　·　[三科实飞](https://ly0.github.io/starwake/films/runway/)

按 **Ctrl+K** 或 **⌘K**，手机点导航栏的放大镜。搜「惯性」看设备和技能，搜「本星系 星门」看门在哪一侧。试试「跳数≤2 类型:空间站」和「仓库:蓝冰」。[检索语法与一次往返](docs/search.md)

按 **I → 装配模拟 → 惯性调节鳍 → 拆解预览**，拖动分解滑块，选横滚环单独查看。换到分段装甲，看看同样全速推进六秒后还要滑多远。[设备剖视与停船实测](docs/mechanism.md)

按 **I → 整套配装 → 方案库 → 轻装快线**，对照起步和停车距离。第一个角色从零起步时，在 2.0 秒达到 75% 极速，原装要 2.6 秒。点「动力试航」看双舰模拟，停靠后可核对新增授权再换装。[分享配装与两人实飞](docs/designs.md)

按 **I**，选择分段装甲，点 **动力试航 → 双舰试飞**。两艘巡光者从同一点起步，第 2.6 秒会相差 369 米。切到断推试试看哪一艘停得更早。[双舰试飞操作](docs/propulsion.md#双舰试飞)　·　[巡光者与焚星同尺度对照](docs/helm-dual-bridge-hull-7.jpg)

在手动飞行时按 **Alt+A**，点 **预报**。左边看实速，右边看 6 秒后的预计航速。拖动滑杆可以先试调，松手才生效。[实船预报演示](https://ly0.github.io/starwake/films/helm-forecast/)　·　[图例与操作](docs/propulsion.md#试调推力和六秒预报)

接近空间站或星门时，按住滑杆或速度表外圈看航迹，**Esc** 取消试调。橙色叹号标示可能发生擦碰的位置，青色刻线标示预计还有多久可以断推避开。按 **Ctrl+空格** 收油，船会继续滑行。留出操作和通信时间。[看一次提前收油和一次擦碰](https://ly0.github.io/starwake/films/helm-burn/)　·　[读懂收油余量](docs/propulsion.md#离站壁还有多少余量)　·　[停点与偏转](docs/propulsion.md#最后三公里)

出港后点击或拖动速度表外圈设定推力。**双击星空**沿镜头方向巡航，**Shift + 双击**在当前高度飞到指定点。按 **I** 选中一件设备，点「[动力试航](docs/propulsion.md#动力试航)」比较五种操纵动作。可看[手动操舵和试航实录](https://ly0.github.io/starwake/films/helm-trial/)。

在深空按 **H** 隐藏仪表，拖动镜头到舰体侧面。按空格断推，看喷口熄灭后仍从身边掠过的微尘。[31 秒实飞](https://ly0.github.io/starwake/films/helm-drift/)　·　[判断滑行方向](docs/propulsion.md#在深空看出滑行方向)

选中另一艘飞船，按 **Shift+V** 看双舰，**E** 保持间距，**W** 环绕。总览速度列可切到「航速」和「变速」。[僚舰视角的反推和增压](https://ly0.github.io/starwake/films/helm-wake/)　·　[追不上时如何调速](docs/propulsion.md#跟随移动目标)

在岚港附近选中一艘商船，按 **V** 跟拍。观察它减速绕过栈桥、点亮舰首反推、停稳交货，再转向引航标。[跟拍操作](docs/propulsion.md#跟拍岚港商船)　·　[反推瞬间](docs/helm-crew-brake.jpg)　·　[总览里的变速读数](docs/helm-crew-rate.jpg)

选中岚港，按 **W** 环绕，再用 **Alt+A** 把限速调到 **25%**。初始巡光者会在 5 km 轨道上逐渐稳定到约 427 m/s。点面板底部的距离按钮可以[试算其他环绕半径](docs/propulsion.md#带着速度进弯)。[播放环绕和收油实录](https://ly0.github.io/starwake/films/helm-orbit/)。

按 **Alt+A** 或点航速环旁的「推力」，设为 **100%**。看蓝线抬升，巡光者从静止到达校准门槛要 **2.6 秒**。切到 **50%**、试试反推，再按 **空格** 看滑行余程。按 **I** 试装惯性调节鳍和分段装甲，比较两种[起步曲线](docs/propulsion.md)。

macOS 用户双击 `start.command`。从源码启动需要 Go 1.24 或更新版本，命令为 `go run ./cmd/server`。打开 [127.0.0.1:8787](http://127.0.0.1:8787/)。使用现代桌面浏览器，所有游戏素材随项目提供。关闭服务时按 Ctrl+C 以保存角色。

按 **M** 搜「墨玉要塞 新旧门址」，回车后点「外景」。**A** 切换[深空原址](docs/feeder-before.jpg)和[行星高轨现址](docs/feeder-after.jpg)，空格去空间站看距离。生态园到门前要飞 **8.08 AU**，再去同颗行星上的另一座门只需 **33,738 km**。详见[两座门在同一颗行星上空](docs/scale.md#两座门在同一颗行星上空)。

按 **M** 搜「跨影界」，回车后点「外景」，按 **L** 看[船坞上的明暗分界](docs/sundial-edge.jpg)，按 **H** 看[自然光](docs/sundial-deck.jpg)。从这座船坞到最近的星门要飞 **37.1140 AU**。可以看[从云雀渡口飞到止水桥的录像](https://ly0.github.io/starwake/films/sundial/)或查看[站门距离与轨道位置](docs/scale.md#从船坞的阴影到另一颗主星)。

停靠时点 **外景**，按空格在[岚港](docs/zenith-dawn.jpg)和[信风门](docs/zenith-wind.jpg)之间比较。按 **M** 量两端距离。想看低轨，回到星图搜「静水岛 中心港高度」，回车点「外景」，按 **A** 看[原址和现址](docs/scale.md#在同一机位看两条轨道)。[玉簪座 70 秒实飞](https://ly0.github.io/starwake/films/zenith/)包括离港、过门、进港和航迹簿。

在岚港外点 **星系速查 → 信风门 → 长焦**。先看[行星和门址同框](docs/long-host.jpg)，再点「只到门前」飞过 11.55 AU，抵达后[回望岚港](docs/long-reverse.jpg)。[操作与尺度](docs/scale.md#从岚港看信风门)　·　[往返实录](https://ly0.github.io/starwake/films/longlook/)

按 **M** 搜「曙光 信风门 环距」并回车。点 **环距** 放大到[星门与环缘](docs/equator-signal.jpg)，再搜「云雀原 环距」看距环面只有 43.4 公里的[双泽自由港](docs/equator-clearance.jpg)。[区分站门航程、距地高度和环距](docs/scale.md#看清星环旁的站与门)

按 **M** 搜「狮心渡口 环影」并回车，点「环影 → IV 星环」。从门前看[环面剖面](docs/annuli-meridian.jpg)，再点潮镜光学城，从 6.43 AU 外看同一颗行星。[两座光学城间的实飞](https://ly0.github.io/starwake/films/annuli/)　·　[站门位置与操作](docs/scale.md#星环两侧的两座城)

按 **M** 搜「朝雾洲 邻港」并回车。两座空间站都绕 IV-1，间距 **1,259 公里**。最近的云海灯门在另一颗行星上空，相隔 **15.32 AU**。打开[等比轨道图和实飞记录](docs/scale.md#在同一颗卫星上空换港)或查看[两份星表的距离分布](https://ly0.github.io/starwake/docs/distances.html#station-to-nearest-gate-AU)。

停靠在岚港时，点 **外景**，按 **F** 近摄舱壁，滚轮变焦。空格切到 **11.5462 AU** 外的信风门，**M** 看两端轨道。选「只到门前」才会离港。[查看实飞和读数](docs/scale.md#从岚港窗带量到信风月港)

停靠在岚港时，点 **舷窗 → 舷窗测距**。窗外的曙光 III 表面离准线起点 34,480 km，最近的信风门在 11.55 AU 外，信风主星还远在 0.8939 光年外。[查看三行读数](docs/scale.md#在泊位从舷窗测距)　·　[看两座月港的实飞](https://ly0.github.io/starwake/films/twoharbors/)

按 **M → 直达星门 → 站门航程**。星图按每个星系的[最短或最长站门航程](docs/scale.md#按站门航程选港)着色。点「跨星域」和「< 5」会亮起三个星系。选出发港、点航段，就能检查两端航程和预计电容消耗。

按 **M → 星系轨道 → 站门表**，可以对照曙光的全部 42 条站门航段。点「到门前」只飞到门区。到达后点「进港」查最近的空间站。[站门表操作](docs/scale.md#站门航程表)　·　[曙光实机图](docs/pg-first.jpg)

右键曙光 III，选「岚港空间站 → [轨道高度](docs/scale.md#沿半径升降)」，可沿半径升降。到星门再按 **Alt+Z → 轨道高度**，分别飞到[航标外侧](docs/nadir-outer.jpg)和[内侧](docs/nadir-inner.jpg)，比较门后的天体。

第一次走星门航线，在岚港外按 **Alt+P**，点「呼叫并跟飞」。[雁灯领航](docs/pilotage.md)会带你去曙光 VI 的信风门。过门后，确认下一站再继续飞往信风 IV-1。

在触屏上，点星系名旁的下拉箭头，选 **星门 → 信风门 → 只到门前**。到达后再选信风门，点「过门」。可以[单船量一次门距](docs/receiving.md#用触屏飞到信风)。

从[岚港站外](docs/rangeview-harbour.jpg)试飞一趟，按 **Shift+H** 打开[航程简报](docs/scale.md#航程简报)。再按 **Alt+H** 或点三角取景框，开启[航行镜头](docs/camera.md)。

| 飞行指令 | 沿途看什么 |
| --- | --- |
| 只到门前 | 折航 **11.55 AU**，离开曙光 III，停在[曙光 VI 高轨的信风门外](docs/dolly-gate.jpg)。 |
| 过门至信风 | 接近至 **2.5 km** 以内，[从信风 IX 的接收门出来](docs/dolly-receiving.jpg)。两颗主星相距 **0.894 光年**。 |
| 只到站外 | 再飞 **30.29 AU**，到达[信风 IV-1 凝霜冰库](docs/dolly-berth.jpg)。按 **H** 返回驾驶舱，按 **D** 进站。 |

在岚港，**24.2 km** 处是出港引航标。**最近星门在曙光 VI 高轨**，离岚港 **1,727,292,779 km**。可对照[离港前的站门表](docs/pg-first.jpg)和[四个固定倍率的观测视角](docs/scale.md#从海洋行星到绿洲高轨)。

<details>
<summary>进阶操作与录像　天体观测、站门航程、编队与返航</summary>

[同一颗主星，月面港与深空门](docs/scale.md#同一颗主星的两种大小)　·　[63 秒连续实飞](https://ly0.github.io/starwake/films/sunpass/)。按 **句号**，选一座站的「全照」，按 **C** 用相同倍率比较两处视点，按 **R** 重新取景。

[同一座门与两座空间站](docs/scale.md#同一座星门与两座空间站)　·　[62 秒连续实飞](https://ly0.github.io/starwake/films/eclipse-pass/)。曙光 VIII 远洋船坞到信风门要飞 **39.06 AU**，同一道门回岚港只要 **11.55 AU**。右键「月面精炼所」选「航程观测」，按 **B** 查看卫星截面。按 **Alt+J** 可回看最近一段折航。

在岚港按 **/** 打开天体观测，按 **N** 看[岚港正下方的夜景](docs/landfall-lights.jpg)，再按一次切到天梯。点「全盘」量[两处星下点的弧长](docs/landfall-arc.jpg)。按 **R** 回到整颗行星。也可从「轨道高度 → 星下点」按本舰位置观测。[实飞到信风门](https://ly0.github.io/starwake/films/landfall/) · [各个读数的含义](docs/scale.md#航标正下方)

在岚港按 **/** 打开天体观测，点「站门对照」或按 **C**。从岚港和信风门用同一倍率看曙光 III，切到 B 后按 **R** 重新取景。点「航标间距」可直接在轨道图量出 **11.55 AU**。[操作与实测](docs/scale.md#站门对照) · [看一次完整飞行](https://ly0.github.io/starwake/films/planetshine/)。

在总览选「月面精炼所」「信风」或「长夜之冠」，点目标栏的「电容」。巡光者从岚港到这三处分别消耗 **6、28、54** 点。按 **Alt+M** 查看上次折航的实扣与抵达读数。[计算和操作](docs/scale.md#折航电容) · [64 秒往返实飞](https://ly0.github.io/starwake/films/foldcharge/)。

先在总览点「出港引航标」。左侧公里数是本舰到港区接驳处的距离，右侧「最近星门」会打开岚港至信风门的测距图。右键另一座门「长夜之冠」选「只到门前」，折航中按 **Shift+D**。在[沿程测向](docs/scale.md#沿程测向)里看岚港信号消失，再看星门进入量程。[48 秒实飞](https://ly0.github.io/starwake/films/near-and-far/)

想过门再飞到另一座空间站，照着[岚港到凝霜冰库](docs/scale.md#从岚港飞到凝霜冰库)走。先飞 **39.71 AU** 到曙光的深空门，按 **D** 穿过星门，再飞 **18.25 AU** 到长夜之冠 IV 的第一颗卫星。[62 秒实飞](https://ly0.github.io/starwake/films/along-the-axis/)在第 26 秒同时显示两座星门。

在岚港按 **J → [中继选址](docs/scale.md#中继选址)**。选「长夜之冠」并预约留标，直飞星门后折回私人航标，在同一点向两端测量，再返港交付。[看完整的实飞过程](https://ly0.github.io/starwake/films/relay-survey/)。

站外按 **Alt+V** 进入[航区全景](docs/quay.md)。按 **4** 量本舰距停靠信标的公里数，点右上角「最近星门」在轨道图看 **11.55 AU** 的航程。量距过程中本舰会保持原来的飞行指令。

在「舰船整备 → 装配模拟」点[同尺对照](docs/loft.md)，切到「站门」可看岚港与信风门的模型。点「轨道图」看两处设施实际相隔的 **1,727,292,779 公里**，选「只到门前」飞到曙光 VI。

要看清星门在远处的大小，按分号，选「星门 → 信风门 → 落点 → 正上」，把滑杆拖到 **100 km** 并折航。到达后按 **Shift+B** 保存[门顶观察点](docs/outerrange.md)。[观看实飞](https://ly0.github.io/starwake/films/outerrange/)。按 **Alt+V → 5** 从本舰位置使用[舷窗](docs/quay.md#站在原处看清目标)，按 **B** 对比原视角和变焦。从 100 km 处可按 **Q** 接近。至少相隔 **150 km** 时才可按 **S** 滑跃到距门缘约 **2 km** 处。

在信风门正上和正下各保存一个 100 km 航标。按 **Shift+B** 选对面的航标，点「定点滑跃」，初始巡光者从静止约用 6.0 秒[飞过 200 km](docs/outerrange.md#从门底飞到门顶)。[两端观测录像](https://ly0.github.io/starwake/films/polarflight/)里，本舰始终留在同一座星门的航区内。

与同伴在岚港外按 **F → 编队折航**，选择同一座星门。遇到[两队一起到门](docs/squadron.md#两支编队飞往同一座门)时，航程栏会显示本舰的落点避让距离。

把鼠标移到左上角的 **风筝座**，再移到 **曙光环区**。试着找到[直距只有 0.69 光年却要飞 4 跳的邻星](docs/cartography.md#最近的星系要飞几跳)。点旁边的 **III 中心港** 就能回到岚港所在的行星轨道。

[观看实机航行](https://ly0.github.io/starwake/films/shortway/)。完成航行后按 **Alt+M → 行程复盘**，用「起」「止」选定几段，再点[规划返航](docs/scale.md#实飞复盘和返航)。

</details>

想先查航程，可以[离线比较站门距离](https://ly0.github.io/starwake/docs/distances.html)，或在游戏里按 **M** 搜「星落堡」，点「比较直距与星门航程」。[沿八跳路线逐段测量](docs/starcourse.md)，到[浅滩穹顶的两座高轨门](docs/starrun-apex.jpg)时，换门只要飞 **298,087 km**。

![飞过浅滩穹顶 VI 的两座星门之间](docs/starrun-pass.jpg)

[距离与测量](docs/scale.md)　·　[星图与轨道](docs/cartography.md)　·　[航行手册](docs/expansion.md)　·　[舰船图鉴](docs/fleet.png)　·　[原创美术](docs/art.md)　·　[画面调研](docs/visual-study.md)

### 去烬海看一圈光

从曙光岚港出发，按 **Alt+B** 打开黑洞观测。点「频移」，在谱线上挑一束光，看它从吸积盘的哪个位置发出。切到「回返像」，观察绕过黑洞后抵达的光。手机可从「星图 → 双点测距」打开。

点「选择测点」接着做一次[烬海测距](docs/lensing.md)。沿两处观测点的指引实飞，回港提交后结算。也可以点「星图定位」规划到烬海的航线，去[主星内侧观测区](docs/embersea-ring.jpg)看采集环。观测台不会自动下达飞行指令。

### 接应鲸灯的最后一班值更

在任意港口按 **Alt+K**，也可从「任务 → 鲸灯搜救」进入。点「接听求救」，然后点「并航 · 3 km」。鲸灯在移动，接近之后还要追平速度。第一趟可以从值更舱开始，等按钮变成绿色的「接驳」再点。返港后需要亲自点「移交」才会结算。

[看三舰实飞](https://ly0.github.io/starwake/films/whalelight/)　·　[如何配速和撤回](docs/rescue.md)　·　[战术图中的侧视窗](docs/whalelight-chart.jpg)

![长风、晚星和澄海从三个舱口接应十二名船员](docs/whalelight-three.jpg)

### 先判断两舰会在哪里交会

在岚港外按 **Alt+O**，从「追踪」新建方案，把「最近距离」加到数据列。按住 **Ctrl** 或 **⌘** 可在排序变化时固定行位，点选一艘本地舰船后按 **Alt+R**。选一条预报，点「航迹」看两舰未来六秒的位置。拖动游标只改预览，点下方带百分比的「并航」才发令。要持续保持间距请按 **E**。

[看双人实飞](https://ly0.github.io/starwake/films/parallel/)　·　[比较两套预报](docs/watch.md)　·　[避开站体](docs/parallel-contact.jpg)

![岚港外的两条航迹，紫色表示目标，青绿色表示本舰试算](docs/parallel-forecast.jpg)

## 选一条航线

- 按 **逗号 → 全天**，从舷窗[看风筝座的 9 颗主星和 12 对星门](docs/cartography.md#从舰上看星座)。选「直达 → 烬海」。六边形指向本地门址，菱形指向远方主星。过门后看左上角「最近港」，由此可[前往烬海 IV-1 的凝霜冰库](docs/scale.md#从风筝座到落灰峡)。

<details>
<summary>舰队、会合、定向和途中留标</summary>

- 头像菜单可开一个临时飞行员窗口，两个窗口按 **F** 输入同一舰队代号。常驻身份使用当前站点的本地凭证。临时身份只在标签页中保留。建议在头像菜单导出加密凭证。恢复身份时需回到同一台游戏服务器。
- 在总览的「星系 → 星门」选信风，按 **Shift+W** [定向待命](docs/orient.md)。点「折航」飞到门前，按 **D** 才过门。[双舰离港实录](https://ly0.github.io/starwake/films/bow/)
- 在 **F** 的名册里点队友旁的「星图」，[从港外看队友过门](docs/crewchart.md)。选「侧视两地」按比例量站门距离，选「近轨」看门心离行星表面有多高。
- 按 **F** 查看[队友在港外、门前或邻星的距离](docs/lookout.md)。两艘船在同一航区时可选中对方，离场后改看编组里的航段。[两端 · 三视角实录](https://ly0.github.io/starwake/films/lookout/)
- 从岚港折航去信风门，途中按 **Shift+B** [保存经过的位置](docs/midcourse.md)。飞到门口后再按一次，选择「折航到航标」，就能[回到两者之间的深空](https://ly0.github.io/starwake/films/lantern/)。
- 折航到星门前按 **Alt+G → 来船**，查看[门缘外 12 km 处已显形的来船](docs/receiving.md)。选「近看」跟拍，选「门距」对照 2.5 km 通行范围和 12 km 接收位置。
- 在同港或同一星门外按 **F → 编队折航**，[和队友一起飞一程](docs/squadron.md)。每人确认后由领航员启动倒计时。全队按最慢舰型同步，落在各自距目标 7.8 km 的位置，再自行过门或进站。
- 两艘船要在站和门之间会合，按 **F → 会合航标** 选队友发送。对方选择「接收编队位」后可自行起航。抵达后选中队友，按 **Shift+V** 看[双舰同框](docs/meeting.md)。[银帆 · 过门后赴约](https://ly0.github.io/starwake/films/silver-sails/)
- 想飞回自己的位置，选中本地星门按 **Alt+Z**，飞到门上方。**Shift+B** 保存位置，以后能从空间站或[另一星系返回门顶](docs/scale.md#回到信风门上方八公里)。
- 在岚港外按 **Shift+D** 打开[长波测向](docs/scale.md#从信风门传来的信号)。看信风门在 [12 AU 的波束里](docs/wave-volume.jpg)，把量程降到 [6 AU](docs/wave-six.jpg) 再测一次。选择「24 AU、全向」能收到烬海门，仍收不到 39.71 AU 外的长夜之冠门。
- 按 **Alt+Z** 打开[升降航仪](docs/scale.md#立体进场)。在信风门前选「飞到上方」，比较平距、高差和直距。按 **D** 从上方接近至 2.5 km 时才会过门。
- 在本地星门按 **Alt+G** 看[星门动态](docs/scale.md#在门区等一艘船)。点两端的星系名，沿[门轴](docs/scale.md#门环朝向哪里)观察。点观测镜看[接收门与行星的远近](docs/scale.md#从曙光看信风接收门)。点「接收区」看[星门启动与来船显形](docs/circuit-137.md)，点「班轮航道」等定期班轮，点最近港查看从星门到空间站的航程。
- 按 **Shift+T** 在三维空间里[标记落点](docs/scale.md#两次掠过)。试着从门外升高 3 km 再点「掠过」，调整落点高度，观察到信标的最近距离。预览不会直接开船。

</details>

<details>
<summary>星门、空间站和跨星域航线</summary>

- 在岚港按 **Shift+V** 看[空间站和本地行星](docs/scale.md#看清本地的行星)。飞到信风门后，选中门按 **V** 看冰封行星的对侧投影，再按 **Shift+V** 看[本地带环的曙光 VI](docs/pairview-ring-clear.jpg)。[四处同框实飞](https://ly0.github.io/starwake/films/orbital-homes/)
- 按 **M**，选择[视线纵深](docs/cartography.md#看清主星的前后关系)。在曙光点直尺，搜「信风」，点测距条的「正侧」看两地的实际间距。按 **M → 直达星门 → 站门航程**。星图按每个星系的[最短或最长站门航程](docs/scale.md#按站门航程选港)着色。点「跨星域」和「< 5」会亮起三个星系。选出发港、点航段，就能检查两端航程和预计电容消耗。

按 **M → 星系轨道 → 站门表** 量[到星门和目的港的两段折航](docs/scale.md#从曙光到信风)。
- 按 **M → 星系 → 两端**。从[全星域放大到信风门](docs/scale.md#星座之下)，点「查看对侧」看从接收门到港口还要飞多远。滚轮或双指缩放，右键旋转。只看地图时舰船保持原指令。
- 在 **M** 左下点「船位」[跟随本舰或班轮](docs/scale.md#星图上的船位)。在岚港按 **Alt+L** 选 T0003 寄件，点运单上的「追踪」能看到[货物如何穿过星门](https://ly0.github.io/starwake/films/bill-of-lading/)，再飞 **31.94 AU** 到信风中心港。
- 在岚港打开 **分号 → 星门 → 信风 → 落点**，选「正上 10 km」出发。按 **M → 船位 → 落点** 看[金色十字和过门范围](docs/scale.md#折航落点与门心)。[实飞录像](https://ly0.github.io/starwake/films/approach-arc/)
- 星系名旁的[最近星门](docs/scale.md#左上角的距离)显示所在轨道、目的地和距离。把鼠标停在 **VI 信风 11.55 AU** 上看等比航线。点一下在星图里复核。到达门区后，同一处显示最近空间站的距离。
- 看一趟[空间站和星门之间的航程](docs/scale.md)。按 **分号** 打开星系总览，选择星门 **信风**，点「只到门前」。离港后飞过 **11.55 AU**，仍在曙光星系。选中本地门按 **D** 进入信风星系。到接收门后，最近的一座港口仍在 **30.29 AU** 外。
- 在太空空白处按右键或按 **Shift+F10** 打开[星系速查](docs/scale.md#星系速查)。展开「行星 → III → 月面精炼所」，点「最近星门」从这座港量到信风门。查看距离不会启动引擎。
- 起飞后按 **T** 打开[折航战术图](docs/scale.md#折航中看距离)。离港时能看到母行星，巡航时显示整段航线，进场时能看清星门与同轨天体的间距。再按一次 **T** 回到舰外视角。
- 按 **M** 搜「双门」，看[孤灯之冠 IV](docs/scale.md#孤灯双门)上空相隔 **16,511 km** 的两座门。按 **Alt+Y** 选「孤灯双门」前往起点。到了门区可按 **Alt+G** 直接换门。
- 想了解地图，查看[距离统计与参考来源](docs/scale.md#距离参考)，或按 **.** 切到本地轨道，在空间站和星门之间切换。**M** 打开星域航线，用于跨星系规划。
- 在岚港按 **分号 → 星门 → 信风 → 落点**，保持 10 km，切换「来向」与「对门」。[两条进场航线](docs/scale.md#同一座门的两个来向)分别落在门心上方 570 米和下方 4.25 公里。抵达后仍在曙光星系。
- 简报里的 **← →** 按远近切换航点。**↑** 看其他星门，**↓** 看其他空间站，在门区也能直接飞向另一座门。[三种门架与实飞路线](docs/scale.md#三座门)
- 按 **M** 搜「晨星湾 落帆门」。看[直达](docs/race-one.jpg)和[经落帆](docs/race-two.jpg)的两条线。选「用时较短」再点「导航至门前」，走两跳比一跳能省约 10 秒。也能点任一航道，在两边各选「站外」或「门前」。[两位飞行员的实测](docs/scale.md#在同一座星门会合)
- **M → 信风旁的量距 → 轨道对照**。在[同一比例尺](docs/link-pairs.jpg)下看两边的站门航程，中心港各距当地星门 **11.55 AU** 和 **31.94 AU**。点「最近港」会换成 **9.50 AU** 和 **30.29 AU**。也可以直接点击星图上的[航道](docs/cartography.md#点一条航道)。
- **分号** 切到本星系星门、空间站与天体目录。按 **.** 查看天体轨道，选一处地点折航。**M** 搜索星域、星座、星系或空间站。试试从曙光去「落帆 IV-1」，中途在信风停留。详见[三趟试飞](docs/cartography.md#先飞这三趟)。
- 在岚港选「星门 · 信风」，点「折航」飞到门外，再按 **D**。抵达后看[航行日志](docs/path-log.jpg)，分别点「出发端」和「抵达端」，就能看见两地距星门最近的空间站。[接着飞去雁归](docs/scale.md#三次过门到雁归)
- 选远方的星门或空间站，点「落点」。在[落点视野](docs/lane-plan.jpg)选要观测的天体或设施，移动滑杆查看月缘，按「折航」出发。抵达后在[航行日志](docs/lane-report.jpg)中点「抵达视野」。详见[冰库外的一公里](docs/scale.md#冰库外的一公里)。
- 选远处的站或门，点「落点」选择距离。比较从岚港飞 11.55 AU 后停在[20 公里](docs/final-far.jpg)和[2 公里](docs/final-near.jpg)的不同视野。两次都停在本侧，按 **D** 才过门。[操作与读数](docs/scale.md#用一座门比较两种落点)
- 按 **M** 搜索「信风」，点星图右下角「航线巡览」。从[岚港出发](docs/survey-port.jpg)，按空格播放，左右键逐段查看，按 **C** 比较[星座内的真实距离](docs/survey-cluster.jpg)。预览时飞船保持原来的指令，操作见[巡览说明](docs/scale.md#从泊位到星座)。
- 停靠后看右上方的「最近星门」，点击可直接测量到本地门址的航程。从[岚港](docs/pier-departure.jpg)去信风门是 11.55 AU。到[远洋船坞](docs/pier-yard.jpg)停靠，最近的换成长夜之冠门，离站 21.26 AU。点「舷窗」看所在行星的地平线，**R** 回到舰台。
- 按 **.**，点「立体」，拖动星系看航段的高度差。点「正侧」让目标和起点之间的[三维距离](docs/spin-side.jpg)完整投影到屏幕上。点详情里的「轨道高度」放大[星门与母行星](docs/spin-gate.jpg)，点图上的数字展开[重叠航点](docs/spin-list.jpg)。
- 在岚港按 **.**，选「星门 → 长夜之冠」，点[剖面](docs/section-long.jpg)，可以量出 39.71 AU 的直距。点「设施」查看远处门体的静态图，点「近场」看[本舰周围的港区](docs/near-port.jpg)。点近场底部的名称放大跟随，左右箭头换目标，点测距图标可固定起点。

</details>

<details>
<summary>行星、天象与远距观测</summary>

- 在总览的「折航航点」中点选长夜之冠门，按 **Alt+N** 再按 **↓**，就能[朝 39.71 AU 外看](docs/helm-long.jpg)。点击「测距」能看[两处设施间的直线](docs/helm-chart.jpg)。
- 在岚港按 **Alt+N** 看[远距航标](docs/scale.md#远距航标)。点「观测」查看 [11.55 AU 外的行星与信风门址](docs/beacon-outer.jpg)。按 **B** 放大[门体](docs/beacon-detail.jpg)，**Esc** 返回。选「只到门前」会飞到门区，停在出发侧。
- 按 **逗号 → 信风 → 星云 → 视差**。比较从岚港和星门观察[同一片星云](docs/scale.md#从燧海到黑曜柱)，再切换「穿过星门」看另一端。
- 在岚港，**右键蓝色行星**或在触屏上轻点它。选「晨昏线 · 天梯」，点「折航」。留意同一颗行星从一面圆盘变成横贯舷窗的地平线。再点一次行星，可从[轨道设施](docs/globe-family.jpg)选择「III-1 月面精炼所」。[四段实飞说明](docs/scale.md#从舷窗选择航点)
- 按 **M** 搜「夕岚巢月影」，选结果，点轨道图中的「看月影」，再打开「星环」。在[高轨星门](docs/moon-lens.jpg)和[凝霜冰库](docs/moon-far.jpg)间切换。点「定位星门」可查看这段 **25.05 AU** 的[航程](docs/scale.md#月影之下)。
- 想看[能源站外的偏食](docs/lightfall-crescent.jpg)，按 **. → 空间站 → 近日能源站 → 偏食**。按 **M** 搜「执灯凌日」「星门偏食」，可以远程查看[卫星剪影](docs/lightfall-transit.jpg)和[门外的地平线](docs/lightfall-snow.jpg)。详见[同一颗主星的三种光照](docs/scale.md#同一颗主星的三种光照)。
- 按 **.**，在空间站或星门详情中点「设施检视」。看[本舰与岚港的尺寸](docs/caliper-dawn.jpg)，点最近星门再看[接收门](docs/caliper-receiving.jpg)。点「定位」回到轨道图，**Esc** 直接返回。设置里的「航行学院」有三节[跟着当前港口变化的练习](docs/scale.md#从身边的港口开始练习)。
- 在岚港外按 **Alt+L**，选 T0003，点[本地航迹](docs/scale.md#两端观测同一班轮)。紫线沿着去信风门的航道。到门后按 **Alt+G → 航迹**，可以从另一侧观察这艘船。
- **Alt+T** 打开[双点测距](docs/scale.md#两座星门和一颗主星)。先在岚港看信风主星，飞往信风门或长夜之冠门停船，做第二次观测。回港提交可赚取信用点与声望。对比 [11.55 AU](docs/plate-angle.jpg) 和 [39.71 AU](docs/arc-turn.jpg) 的星心位置。
- 右键行星，分别读出舰船和本地航标离地表的高度。点「观测镜」后按 **P** 切换视点。试试从[鹿鸣草甸 IV-1 的冰库](docs/shadow-station.jpg)看向流萤塔门，**L** 观测卫星边缘，视线通畅时 **B** 放大门体。详见[本舰与航标](docs/scale.md#本舰与航标)。
- 在总览里右键远处的港口或星门，选「航程观测」。折航中按 **Alt+J** 跟随本舰。抵达后，在[航行日志](docs/course-dawn-book.jpg)中选「回看航程」。试着把信风门前的[最后一百万公里](docs/course-dawn-approach.jpg)放慢，找到[最接近曙光 VI 的时刻](docs/course-dawn-near.jpg)。[图解与控制](docs/scale.md#回看最后一百万公里)。
- 在总览里右键信风门，选「只到门前」。选中本地门按 **V** 看[接收门的星表投影](docs/relay-gate.jpg)，点门旁标注可预览进港航程。关闭航图，按 **D** 接近并过门，抵达后仍须飞 31.94 AU 才能到信风中心港。详见[在门外看对侧](docs/scale.md#在门外看对侧)。
- 选中远方的「星门 · 信风」，点目标图标上的「对准」或按 **V**。驾驶舱会转向[11.55 AU 外的门址](docs/watch-gate.jpg)。点「只到门前」完成折航。在[信风门前](docs/watch-inbound.jpg)，点击上方星表的准星，能看见曙光 VI。按**反斜杠**切换星表视角与电影镜头。
- 按 **/** 以当前航点观测天空。选「星门 → 信风」看到第六颗行星旁的[导航信标](docs/resolution-parent.jpg)，按 **B** 从这个方位[放大门体](docs/resolution-detail.jpg)，再按一次回到原来的天空。点「从此观测」可[回望岚港](docs/resolution-dawn.jpg)。[星表重建](docs/scale.md#为什么看得见信标却看不见门体)只显示固定设施。按 **Esc** 返回，观测不会发出飞行指令。

</details>

<details>
<summary>采矿、配送、交易、竞速与长期任务</summary>

- 在港外按 **2**、**S** 到达星砂矿带，选中星砂矿，按 **2** 接近并采矿，按 **3** 加速。采集 20 单位后在左上角查看进度。**J** 结算第一章，按 **5** 返回星港。**U** 查看蓝图，**I** 模拟装配，**B** 查看行情，**K** 安排研习。
- 停靠岚港后按 **J**，在「星港委托」选择[站间配送或外港急件](docs/scale.md#按收件站交货)。月面精炼所离这里只有 **179,311 km**，不需要过门。送到[信风 IV-1 凝霜冰库](docs/post-outer.jpg)则要折航两次，穿过一座星门。点航段可以检查两端的位置。
- 按 **Alt+M** 看[个人航迹簿](docs/scale.md#航迹簿)。选「高轨引航」，从岚港查看信风门的距离。抵达门前算一次折航，穿门后才计入光年。点「星图足迹」回看真实到访过的星系。
- 按 **5** 在岚港停靠，打开 **B → 星际商路**。比较同一批夜铱卖给北极滨不同港口的到港时间。选凝霜冰库，点「分段图」，再选中信风的两座门查看 61.77 AU 的直距。[航程与实际账单](docs/scale.md#夜铱商路)　·　[实飞录像](https://ly0.github.io/starwake/films/bullion/)
- 按 **Alt+Y** 参加[折光杯](docs/scale.md#折光杯)。在岚港选「栈桥试翼」，飞到 11.55 AU 外的信风门。试试落在 [23 公里外](docs/cup-line.jpg)，点「俯视」看计时线。和朋友一起飞可以选[晨星折线](docs/cup-meet.jpg)，看看谁先通过同一座门外的计时线。
- **Alt+L** 打开[班轮时刻表](docs/packet-trunk.jpg)。选 T0003，点击「航段跟踪」看它从哪座星门通过。想亲自走一趟，可以停靠岚港，将 4 份星砂矿交给 C000B，再去曙光 III-1 月面精炼所收件。
- **P** 查看选中 NPC 的[舰影档案](docs/fieldguide.jpg)或其他玩家的资料。**V** 聚焦所选目标，**R** 回到本舰。拖动旋转，滚轮缩放。**T** 切换战术视图，**H** 隐藏界面。右键目标打开动作菜单。设置中的「航行学院」介绍操作、任务与协作。
- 按 **[** 进入长夜公约，前三章结束后就能参与。按 **]** 打开勋章陈列室，在 **I → 舰船涂装** 预览、换装和检视舰体。

</details>

<details>
<summary>早期实飞录像</summary>

[霜环作业 · 从港口到矿带再飞月港](https://ly0.github.io/starwake/films/frost-run/)　·　[星座之下 · 从全星域放大到门体再实飞](https://ly0.github.io/starwake/films/continuum/)　·　[同向三处 · 从港口到门前](https://ly0.github.io/starwake/films/parade/)　·　[航迹簿 · 一分钟实飞](https://ly0.github.io/starwake/films/logflight/)　·　[从行星到接收门 · 51 秒实飞](https://ly0.github.io/starwake/films/wayfinder/)　·　[折航跟飞](https://ly0.github.io/starwake/films/transits/)　·　[孤灯双门 · 45 秒实飞](https://ly0.github.io/starwake/films/gatelight/)　·　[从燧海到黑曜柱 · 两次过门](https://ly0.github.io/starwake/films/intertide/)　·　[从岚港越过星门 · 41 秒](https://ly0.github.io/starwake/films/bluehour/)　·　[回到门顶 · 实飞](https://ly0.github.io/starwake/films/returnpoint/)　·　[从信风门传来的信号 · 双舰实飞](https://ly0.github.io/starwake/films/longwave/)　·　[全部录像](docs/flights.md)

</details>

## 世界与进度

| 玩法 | 已接入的内容 |
| --- | --- |
| 舰队 | 8 种可驾驶舰体、124 种装备、21 项技能、分槽装配、装配模拟、训练计划、装备订单与忠诚商店 |
| [总览与并航](docs/watch.md) | 20 套个人方案、21 种可选读数、图标与航点筛选、六秒交会预报、双舰航迹取景 |
| [设施检视](docs/scale.md#用本舰全长量空间站) | 13 种空间站外形、3 级星门。检视表列出本舰长度、结构跨度与正投影尺寸，可沿航线检视对侧星系的接收门与中心港 |
| [月影之下](docs/moon-gate.jpg) | 241 个星系、251 处天体投影。切换星环、聚焦影心，在不同空间站和星门比较同一颗行星 |
| [天体观测](docs/glass-pair.jpg) | 按星表方位和视直径绘制日月，比较不同航点的视线，标记被遮挡的星门与空间站 |
| [班轮寄件](docs/scale.md#跟着一艘班轮飞) | 5,544 条跨星系班轮和 11,390 条站间接驳。按同一时刻表装卸、折航、过门、进港。可在码头托运与提货 |
| [停靠与换港](docs/scale.md#换港后哪座门最近) | 按舰体长度安排泊位。六类空间站各有作业区，港内电子牌随班轮时刻更新。可从舷窗查看所在轨道的母行星或卫星 |
| [星门近场](docs/scale.md#从轨道到近场) | 从星系整体缩放到本地航区，查看三维航段剖面、门区通行圈、港口停靠点和本地舰船的移动轨迹 |
| [天体测距](docs/scale-linear.jpg) | 星门和空间站分居不同航区，先折航再过门。星系内可切换等比投影、聚焦母行星或任选两点测距 |
| [星图](docs/atlas-galaxy.jpg) | 16 星域、448 星座、4,096 星系、5,544 对双向星门、逐跳标线、航点排序、自动停靠 |
| [航程对照](docs/journey-quick.jpg) | 以跳数或航时选路。点逐跳行的直尺看两门之间的折航，切换目的港重算航程。可在星图中独立测量主星间直距和方位 |
| [寻星镜](docs/scale.md#看清本地门址和远处主星) | 按逗号，**↑** 对准主星，**↓** 对准门址。点「同屏」看[两条视线](docs/beam-dawn.jpg)，按 **/** 放大观测 |
| [双视点观测](docs/scale.md#同名的星门和主星) | 在邻星详情中选第二处航标，检查方位变化和行星遮挡。**L** 切换原取景 |
| [星域地貌](docs/atlas-landscape.jpg) | 16 种区域星云、三维相对星位、不同布局的星港，以及接近星门时逐渐点亮的门环 |
| [轨道探索](docs/orbit-survey.jpg) | 七种主星、八种表面、28,685 颗行星、55,011 颗卫星、15,206 座空间站、四类测绘作业和恒星天气 |
| [守护航路](docs/convoy.jpg) | O 打开护航，3 趟航班、编队随行、拦截、护盾投射、贡献结算与星港补给 |
| [矿带](docs/minerals.md) | 14,108 处轨道矿带、四种主矿、共享储量、独立采掘驳与装卸航线 |
| [鲸灯搜救](docs/rescue.md) | 三个舱口可同步作业，按实际间距、相对速度和持续时间判定，各船独立移交 |
| 舰影 | 14 种 NPC 舰体、分级网格、实时巡弋与交战状态、可旋转检视和本舰尺寸对照 |
| 故事 | 15 章寂海航篇、9 名委托人、循环工作、时限委托、信号解码、打捞、3 档裂隙行动 |
| [长夜公约](docs/night-first.jpg) | 九次抉择、21 项提案、3 个互斥终幕、全港共享快递津贴、保费减免、生产加速 |
| [勋章](docs/badge-wall.jpg)与[涂装](docs/inks-orbit.jpg) | 16 枚勋章、18 款舰船涂装、三组灯光、分舰体保存和[玩家间可见](docs/inks-observer.jpg) |
| 经济 | 18 类物资、19 项生产配方、区域行情、星港仓库、全额托管限价单、同港交易和钱包记录 |
| 行星开发 | 每个星系的指定开发行星有 12 个勘测点、4 套采集加工链、供能、扩建、离线生产、属地仓储 |
| 星际货运 | 玩家委托、军团专单、保证金、封装货舱、目的港入库、失败赔付 |
| 协作 | 12 人临时舰队、80 人军团、军团项目、边境中继争夺、跨区频道、信件与联系人 |

模拟器在服务器推进运动、NPC 决策、交战、采矿、生产和结算。星系、折航航标与门前舰位均用三维坐标。近场判定取舰船到目标信标的空间直距。星港装饰交通不参与战斗。无 WebGL 2 时可使用战术视图。交战由服务端复核目标状态、辖区和许可。星港周围没有统一的 5 km 免战区。

[行星勘测](docs/survey.jpg)　·　[离线生产](docs/production.jpg)　·　[玩家运单](docs/dispatch.jpg)　·　[两名飞行员的实测](docs/bench/freight.txt)

![蔚洲环农城](docs/gardens.jpg)

## 存档与联机

默认地址只供本机游玩。测试受信任局域网时，可运行 `go run ./cmd/server -addr 服务器内网地址:8787`，其他电脑访问同一地址。当前版本处于本地开发与验证阶段。尚未对公网开放。面向公网的发布还需加密接入、身份和滥用治理、冗余恢复及长期运营验证。

角色与共享账本每 30 秒保存到 `data/pilots.jsonl`，上一代存档保留为 `data/pilots.previous.jsonl`。同一目录只供一个服务进程写入。请将存档置于网页目录之外。用 `go run ./cmd/vault -file data/pilots.jsonl` 逐个检查角色与账本。查看[备份与恢复流程](docs/expansion.md#存档与恢复)。

## 容量与验证边界

本轮优先验证美术、航行与玩法，以下记录为旧版结果。目标是十万角色分布在同一世界。每个星系同时容纳 128 名在线玩家。服务端的目标模拟步长为 200 毫秒，常规场景下发频率随总人数降低，超过三千人时每 400 毫秒一次，操作和部分事件会追加更新。测试客户端在隔离的 Linux 虚拟机内通过回环 TCP 与单个游戏服务进程通信。十万脚本客户端的结果仅适用于记录的场景，不代表十万台公网电脑、单场十万人战斗或商业运营可用性。

两次 S2 长测各连续保持 100,000 个连接 30 分钟。每次停服后 100,000 份角色档案均成功重载。目标 9,000 步，分别完成 8,629 和 8,075 步。第二轮玩家相邻两次更新的间隔 P99 为 1,152 毫秒。0.8 增加 S3 座舰协议、分户写入账本和分段计时。

[多轮 TCP 记录与复现](docs/tcp.md)　·　[早期测试](docs/load.md)　·　[会话协议](docs/protocol.md)

## 开发

```sh
go vet ./...
go test -race -cover -timeout 4h ./...
npm ci
npm run test:all

# 定量采集、双束落点、多人共享矿脉与多原料制造
npm run test:stowage
npm run test:castoff
npm run test:berthing
npm run test:assay
# 双舰支援、三维越界、收油预报与回航结算
npm run test:overrun
# 观测站模型、三波实飞、手动避险、手机和战术视图
npm run test:abyss
# 移动船体接触、质量与惯性、驾驶员及旁观视角、手机与战术视图
npm run test:keel
# 随航任务和港外三科试航
npm run test:airwaves
npm run test:light-run
# 全星表地址、中文和拼音、面板入口、手机、蓝冰寄存和返航
npm run test:designs
npm run test:search
# 配装、技能书、学习计划、装备交易、动力试航与跨站采购
npm run test:outfit
# 同槽比较、成对检视、忠诚商店和航行轮盘
npm run test:compare
npm run test:gallery
npm run test:loyalty
npm run test:rose
# 两组实时时钟验证，分别约六分钟和九分钟
npm run test:first-loyalty
npm run test:qualification
# 两件设备的新角色实时时钟训练，约六分钟
node tests/fitpath.mjs --wait
# 离线图鉴回读、屏幕适配、与实舰模拟互导
node docs/fitting-139-src/check.mjs chrome
# 黑洞光路与频移、显卡读回、触屏、真实双点测距和主星航程
npm run test:lensing
# 三人同步接应、撤回、切换设备视图、重新进入和移交
npm run test:rescue
# 计时锁定、三种自动起步、断推和采集门槛
npm run test:targeting
npm run test:belts
npm run test:jurisdiction
# 离门双计时、接应与显形、出警值守、本地名单和停靠访客
npm run test:veil
npm run test:resonance

# 自定义总览、多人锁定、触屏、离场、过门和重连
npm run test:overview
# 预报、站体阻挡、实际双人交会、取景和惯性断推
npm run test:passing
# 单独复测舰体、装配、三维操舵、环绕、停点及浏览器速度仪表
npm run test:inertia
# 比对 8,192 组推力和滑行预报，实飞进港、穿门与取消试调
npm run test:burn

# 对照试调、反推和增压结束后六秒的预报与实速
npm run test:response
# 检查近场微尘与实际航迹、遮挡及触屏设置
npm run test:drift
npm run test:handflight
npm run test:governor
npm run test:steering
npm run test:twins
# 复测联机速度、移动编队、环绕试算与旁观画面
npm run test:wakes
# 复测商船、巡逻艇、领航艇与整张星图的进港净空
npm run test:traffic
# 复测惯性滑行、近港净空、镜头避让、航标与进场落点
npm run test:harbour
# 校验 16 种设施的材质、顶点上传、近摄和到港实飞
npm run test:foundry
# 打印站门、行星与星座的距离分布
npm run chart:distances
# 按航道范围统计高轨门占比，并验证同星系换门
python3 tools/lane_distances.py
npm run test:interchange
# 核对星系速查的多级目录、间距和按键，再飞一趟停靠、离港、抵门和过门
npm run test:skyindex
# 复算所有航区的最近目标，检查窄屏、停靠、折航与过门显示
npm run test:vicinity
npm run test:neighborhood
npm run test:logreview
# 从全部航区复算远距航标。实测遮挡、三处同向、站门分离和独立过门
npm run test:wayglass
# 从站门航标复算环距并比对轨道图和天体观测镜
npm run test:equators
# 核对环面距离、星环透过率与两座高轨门之间的一次跳跃
npm run test:annuli
# 从真实视线复算站体角宽，核对长焦像素、同框、遮挡和站门往返
npm run test:longlook
# 总览航点与航标联动、标签避让、窄屏和满配舰实操
npm run test:bridge
# 对照本舰与航标取景，核验遮挡、门体大小、无 WebGL 时的菜单与飞行输入
npm run test:optical-address
# 站间配送和跨星系快件，核对轨道、货舱、错误港口、返程与重连
npm run test:dispatch
# 连续缩放、等比投影、门的两侧、预览与实飞，含手势与弱动效
npm run test:continuum
# 在星图上跟随本舰、真实班轮和运单，核对三维读数、换门和收件港
npm run test:shipmap
# 对照服务器与星图的三维航迹，检查缩放跟随、手机进场与实际落点
npm run test:approaches
# 从岚港飞到月面、高轨门、深空门和接收端，复算所有设施与天体的取景
npm run test:local-orbit
# 核对七类航段的最少跳数、门心与主星间距。实际折航并过门，检查角色隔离与重载
npm run test:travel
# 在舰外、战术视图和手机上测试跟飞，飞经两座港和三处门区
npm run test:flightfield
# 从岚港去各星系中心港，比较高安与不限安全等级的航时
npm run chart:times

# 复算每站的母体、站高、舷窗朝向和最近门距，然后实飞两段
node tests/piercharts.mjs
npm run test:piers
npm run test:armillary
# 复算门对与星座跨度，逐段巡览并手动过门，比较预览位置与服务端回传的落点
node tests/lightyear.mjs
npm run test:voyage
# 核对天球投影、显卡采样、环带和触摸选星，实飞一次跨星座航程
npm run test:heavens
# 比较主星与门址在舷窗中的方向，检查遮挡和观测镜交接
npm run test:bearings
# 从不同方向查看星图的纵深与发光星云
npm run test:depth
# 核对三维尺寸和全部设施间距，在浏览器里检视各类港口并完成航行学院测距练习
npm run test:harbours
# 检查 705,014 条观测视线，再从浏览器采样实际投影和天体遮挡
npm run test:baseline
# 检验全部星系内的三维航段、航点位置、九段实飞、日志、回看与截面
npm run test:course
# 复核对侧天体、停止接近、离门重连和两端空间站间的手动飞行
npm run test:relay
# 复核飞行天景、真实显卡投影与遮挡、触屏、从行星选站和门及四段实飞
npm run test:exterior
# 比对每个星门和空间站的可选落点，实飞验证取消、低安提示、停靠和过门
npm run test:landing
# 检查本舰和航标的视差、地貌边缘与门体取景，实飞穿过遮挡边界
npm run test:observer
# 核对邻星方位、两地视差、门址与主星，实飞 39.71 AU 后重新观测
npm run test:stellar
# 逐点核验视线和预报，检查遮挡像素、软件绘图和两次不同距离的实飞记录
npm run test:horizon
# 对照两端观测、遮挡与定级，实飞两次，核对档案、补差和重连
npm run test:astrolabe
# 核验门址距离、进出场、航行日志、换门航段和三段实飞
npm run test:gates
# 三名玩家分处两个门区，核对进出和掉线，再追踪一艘实际班轮
npm run test:witness
# 核对到球心和表面的距离，沿半径实飞，检查同高和内外两侧
npm run test:radialheight
# 校验星下点、弧长、云顶与前景遮挡，从岚港飞到信风门
npm run test:subpoint
# 从静水港 III 飞到静水港 V，核对相同倍率的视直径、云层投影和门前落点
npm run test:weather
# 核对双向站门航程、同尺投影与跨星域航道交互
npm run test:atlas
# 计算天象并从岚港经近日能源站实飞到信风门
npm run test:daylight
# 比较全图站门间距、近轨反照光、远近视直径，并实飞到信风门复测
npm run test:sunlight
npm run test:portgrid
npm run test:bodypass
npm run test:drives
npm run test:planetshine
# 检查影锥相交、显卡着色和观测点，用实飞对照两个地点的视角
npm run test:shadows
# 单独检查星表与轨道实飞
node tools/cartography.mjs --check
npm run test:orbits
# 核对远方落点、两舰同门完赛、分段成绩、计时触发和重连
npm run test:destinations
npm run test:regatta
# 简报、三类门架的尺度和航线，连续飞访三座门再跨越星域
npm run test:flyby
npm run test:portals
npm run test:merchant
npm run test:altitude
npm run test:soundings
npm run test:fairways
npm run test:radials
# 选中港区设施比较站门距离，检验移动测向、途中航标和取样回看
npm run test:moving

# 核对所有测向轴、公开班轮、三处同时在线的测试角色与双舰往返
npm run test:longwave
# 本地三维航标、离港返航、门区最后一段、另一艘船的可见范围
npm run test:pins
# 核对全星域航路中段的坐标，实飞留标、跨星门返航及重连
npm run test:midcourse
# 核对双舰镜头与遮挡，三个隔离角色试收两份邀请，实飞过门、编队与环绕
npm run test:meeting
# 航行镜头与简报，验证设施投影、舰船姿态、按键、触屏布局和实际过门
npm run test:reel
# 逐段测量主星、门心与折航里程，再实飞八跳核对服务端航迹
npm run test:starcourse
npm run test:eightgates
# 舰队星图、公开航段、舰首方向、定向加速和航点切换
npm run test:markslip
npm run test:longglass
npm run test:outerrange
npm run test:quay
npm run test:loft
npm run test:shipfocus
npm run test:receiving
npm run test:pilotage
npm run test:wing
npm run test:crewmap
npm run test:formation
npm run test:standby
# 双舰实测跳数与航时，再由浏览器执行整条五跳路线
npm run test:postroute
npm run test:sailing
npm run test:optics
npm run test:skywatch
npm run test:packets
npm run test:local
npm run test:campaign
npm run test:accord
npm run test:convoy
# 轻量飞行包包括完整运行时、离港至卸货的交互实录和图文手册。
# 改用 --play 可附加这十篇的全部录像。省略选项会同时附带历史资料库。
./tools/package.sh --lite
npm run test:release
(cd dist && shasum -a 256 -c SHA256SUMS)
```

护航测试分别使用[三名网络角色](docs/bench/convoy.txt)和[两台浏览器](docs/bench/escort.txt)，覆盖贡献、掉线、返航、结算和重启。见[集结实机](docs/escort-assembly.jpg)与[交战实机](docs/escort-cockpit.jpg)。

长夜公约的三次独立测试均从新角色起步。前往不同的终幕，签署、换装并重启两次校验。可查看[领航局](docs/bench/journey-0.txt)、[救助会](docs/bench/journey-1.txt)、[回声学会](docs/bench/journey-2.txt)的操作记录。另有单元测试遍历 1,728 种决策组合。

完整主线测试从零建号，只通过 WebSocket 推进所有 15 章，期间重启两次并校验进度。上一次 [试玩记录](docs/bench/first-campaign.txt) 用时 216 秒，时间随路线和战斗变化。测试需要支持全局 WebSocket 的 Node.js 22.4 以上、Playwright 和 Chrome。可通过 `CHROME_PATH` 指定 Chromium。浏览器测试使用独立临时存档。设置 `SW_TEST_ARTIFACTS` 可保存截图。

| 路径 | 内容 |
| --- | --- |
| `cmd/server`、`internal/transport` | HTTP 与 WebSocket、会话、舰队、档案 |
| `internal/sim` | 共享世界、NPC、交战、合约、交易与军团 |
| `web/` | 三维场景、驾驶舱、人物、星图与各功能面板 |
| [tools/ship](tools/ship/README.md) | 可编辑的 Blender 文件、建模脚本和导出器 |
| `cmd/load`、`tools/vmtest` | 本机压测客户端与隔离 Linux 复现实验 |
| `cmd/vault` | 一致性校验与存档恢复 |

三个版本的游戏内容一致。轻量包把早期录像的链接换成对应的实飞截图。打包测试会逐项比对三个压缩包内的网页、并航指南和随包手册链接，在本机匹配的平台上启动服务并用一个临时角色验证存档。分发包不包含玩家数据。

0.8 发布包已解压并分别使用内置服务和校验器测试。[macOS ARM64](docs/bench/darwin-08.txt) 启动 8 个测试角色，[Linux ARM64](docs/bench/linux-arm64-08.txt) 启动 400 个，[Linux AMD64](docs/bench/linux-amd64-08.txt) 在隔离容器中启动 64 个。每组角色均成功重载。可查阅[包摘要](docs/bench/archives-08.sha256)及[自动化实测记录](docs/bench/browser-08.txt)。

[Three.js 许可证](web/vendor/three.LICENSE)随浏览器资源分发。发行包还包含 Go 和 Gorilla WebSocket 许可证。打包仅收录服务、页面、说明和许可证。

