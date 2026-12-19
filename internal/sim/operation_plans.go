package sim

// Plan numbers are persistent. Scenario rules belong to the server. The
// browser receives the same brief, target and gates as the simulation.
type operationPlan struct {
	ID        int    `json:"id"`
	Family    string `json:"family"`
	Rule      string `json:"rule"`
	Name      string `json:"name"`
	Story     string `json:"story"`
	Objective string `json:"objective"`
	Advice    string `json:"advice"`
	Grade     int    `json:"grade"`
	Agent     int    `json:"agent"`
	Minutes   int    `json:"minutes"`
	Pay       int    `json:"pay"`
	LP        int    `json:"lp"`
	Team      int    `json:"team"`
	Waves     int    `json:"waves"`
}

const (
	opPatrol = 1 + iota
	opCache
	opFoundry
	opDuel
	opNest
	opStronghold
	opScoutContract
	opRescueContract
	opArchiveContract
	opBastionContract
	opSiegeContract
	opAid
	opTransfer
	opCode
	opFreight
	opVein
	opSample
	opAdvance
	opVanguard
	opAssault
	opCommand
	opMother
	opAnalysis
	opDrives
	opDampers
	opCustoms
)
const (
	opContactSeconds = 240
	opReleaseSeconds = 60
	opScanSeconds    = 600
	opContactPrice   = 78000
	opPayKM          = 45.
	opControlKM      = 6.
)

var operationPlans = []operationPlan{
	{},
	{opPatrol, "alert", "sweep", "失联的巡灯艇", "季岚收到两次无应答的识别信号。劫掠艇正拆解巡灯艇的导航组件。", "消灭两批轻型掠袭者。", "护卫舰可独立完成。先选中近处的巡游艇，靠近并开火。", 1, 3, 9, 4800, 8, 1, 2},
	{opCache, "alert", "head", "最后一笔运费", "离线货柜还在发送运费凭据。劫掠船队的领航员每隔几分钟会来一次。", "消灭前哨，优先击毁领航舰。其余护航舰随之撤离。", "驱逐舰。领航舰会召来增援，集中火力能提前结束战斗。", 2, 4, 12, 11200, 13, 1, 3},
	{opFoundry, "alert", "relay", "焊花中的回声", "铸潮工程团在废厂分拆失踪舰船。掩体后两座电枢正轮流给母机供电。", "拆除两座电枢，再击毁拆解母机。", "巡洋舰。维修舰会抢修电枢。先压制维修舰，留意范围脉冲。", 3, 1, 15, 24800, 24, 1, 2},
	{opDuel, "alert", "duel", "逆向截击", "灰烬王牌把拦截线藏进信标的回波里。大船会先一步触发他的预警。", "仅限护卫舰级，击毁精英截击手和后勤僚机。", "高速护卫舰。僚机会远程维修，近身后敌舰会扰乱推进。", 3, 3, 12, 38000, 28, 1, 1},
	{opNest, "alert", "swarm", "空壳繁殖场", "旧日探针组成了蜂群。它们沿着武器辐射寻敌，重聚后会修补外壳。", "清剿四批合成舰，阻止母体播种。", "战列舰。蜂群护甲自修，会转火输出舰和后勤舰。", 4, 2, 19, 61300, 50, 2, 4},
	{opStronghold, "alert", "bastion", "沉锚城寨", "私掠者拖来一座移动船坞，三处外接散热器维持要塞的封锁场。", "摧毁三个外接节点，击毁移动船坞。", "低安或零安。推荐战列舰队或无畏舰。优先打掉中和舰。", 5, 3, 26, 189000, 120, 5, 3},

	{opScoutContract, "agent", "head", "消失的接头人", "一名巡检员叛逃了。季岚从被篡改的记录里定位到他乘坐的联络船。", "消灭警戒艇再击毁联络船，返回受理星系交差。", "I 级 · 护卫舰。摧毁指定目标后可以提前返航。", 1, 3, 12, 6300, 14, 1, 2},
	{opRescueContract, "agent", "guard", "红色拖缆", "民用拖轮挂上了故障的救生筏。获救者无法承受第二次跃迁。", "保住拖轮，击退三批追击者。", "II 级 · 驱逐舰或巡洋舰。跟上向前线移动的拖轮，锁定后可在 6 km 内紧急维修。", 2, 3, 15, 16400, 27, 1, 3},
	{opArchiveContract, "agent", "hack", "一份假航图", "有人把避难坐标换成了雷区。中继塔轮流提供相位保护。", "破解两个中继，在防护失效期间摧毁发报舰。", "III 级 · 战列巡洋舰。提前锁定发报舰，准备好分析装置。", 3, 3, 18, 35300, 42, 1, 2},
	{opBastionContract, "agent", "relay", "引水员的债", "两座电枢把熄火的军舰挂在航道旁，假扮成遇险船。", "切断电枢，消灭伪装军舰。", "IV 级 · 战列舰。多个维修组会交替接应，重炮有利于快速集火。", 4, 3, 23, 73500, 77, 2, 3},
	{opSiegeContract, "agent", "bastion", "雪原封锁线", "边防总队需要有人打开被封锁的补给线。空间站正在接收大批撤离的工程师。", "击毁三座节点及封锁旗舰，返回受理星系。", "V 级 · 仅低安受理。推荐无畏舰或战列舰队。", 5, 3, 30, 205000, 155, 5, 4},

	{opAid, "rescue", "guard", "折翼护航", "运载医院无法再次加速。它需要守住最后一段转移窗口。", "保护医院船 150 秒。清理围攻者，维修受损友舰。", "后勤与火力。先锁定医院船，使用远程维修器或紧急维修通道。", 2, 5, 9, 26500, 28, 5, 4},
	{opTransfer, "rescue", "charge", "借来的雷霆", "友方无畏舰炮闩已闭合，但敌方中和舰抽干了它的主电容。", "击退中和舰，为友方主炮充能至 100%，保护它完成射击。", "供电与反压制。使用电容传输器，或在 6 km 内通过应急通道输电。", 3, 3, 12, 32500, 35, 5, 3},
	{opCode, "rescue", "hack", "伪光号令", "整条航道都能听见伪造的集合命令。我们只知道发报舰最后停留的位置。", "分别入侵两座发射器，在 60 秒内摧毁暴露的发报舰。", "分析与火力。错误接线会招来援军。分析装置能延长窗口。", 2, 2, 11, 28900, 31, 5, 2},
	{opFreight, "rescue", "haul", "无名货单", "一支走私船队正把急需的药物运往外环，护送舰会掩护两艘货轮先走。", "拦截运货舰，抢回 24 m³ 物资并送至接收船。", "拦截与运输。运货舰一旦越界便带走货物。确认货舱有足够空间。", 2, 4, 12, 28600, 30, 5, 2},
	{opVein, "rescue", "mine", "逆潮采掘", "彗核只在这一带停留片刻。它的表层富含附近船厂最紧缺的矿物。", "在 180 秒内采完三处矿体，并保护回收船。", "采矿与护卫。需要矿机和货舱。能用无人机帮助开采。", 2, 1, 3, 27900, 29, 5, 3},
	{opSample, "rescue", "recover", "星砂里的信函", "漂流舱被裹进了矿壳。里面的航行记录能告诉我们前方哪里还有生还者。", "采开两处矿壳，分别取回记录盒并运至回收船。", "采掘、回收与掩护。预留装矿空间及 8 m³ 空舱。", 2, 5, 10, 30700, 33, 5, 3},

	{opAdvance, "front", "head", "侦察区 · 无光斥候", "无光舰队的定位艇正向整个星座广播掠夺坐标。", "击毁侦察队长，压低星座敌方控制率。", "侦察舰组。先摧毁队长可以阻止后续增援。", 2, 0, 12, 17300, 25, 3, 3},
	{opVanguard, "front", "charge", "前锋区 · 侧翼电站", "入侵者正驱逐维护星门的工程队。守军炮艇急需电力。", "夺回电站，为主炮提供足够的电容。", "先锋舰队。低能量时先击毁中和舰，留一艘船持续输电。", 3, 0, 16, 41900, 48, 5, 4},
	{opAssault, "front", "hack", "突击区 · 火控盲点", "两台解算仪引导敌方重炮齐射。切断它们让旗舰暴露在火力下。", "破解解算仪，击毁火控旗舰。", "突击编队。保护分析舰，准备集中火力。", 4, 0, 20, 87500, 94, 8, 3},
	{opCommand, "front", "bastion", "指挥区 · 夜幕长墙", "无光舰队调来三座相位反射器，企图把附近航道永久隔断。", "拆除反射器，击毁指挥站，暴露母舰。", "重型编队。优先中和舰与后勤舰，保持机动。", 5, 0, 26, 144000, 135, 12, 4},
	{opMother, "front", "mother", "决战 · 黯星母舰", "指挥站崩解，母舰的尾迹终于可以追踪。消灭母舰可结束本轮星座入侵。", "摧毁三个充能节点，再摧毁母舰。警戒两轮紧急增援。", "旗舰与舰队后勤。母舰在半损时加强范围打击。胜利后可领取整个战役的暂存 LP。", 5, 0, 35, 296000, 252, 16, 5},
	{opAnalysis, "beacon", "research", "极光分析信标", "在低安或零安架设独立信标，捕获无主蜂群的指令序列。广播会暴露友方位置。", "部署、连接，保护信标完成 600 秒有效扫描，击退靠近信标的蜂群。", "无畏舰、航母、超级航母或泰坦连接。连接 240 秒并冷却 60 秒，期间禁止转场及隐形。", 5, 2, 35, 397000, 280, 1, 5},
	{opDrives, "rescue", "drives", "逆光航迹", "八艘测绘艇撞入碎星带。记录仪仍保存在龙骨里，掠夺者正动手抹掉它们。", "从八具测绘艇残骸中打捞六份记录。击退来销毁证据的敌舰。", "高安。装配高槽打捞器或打捞无人机。任务只计入测绘艇，开货柜无法提取记录。", 2, 2, 16, 33500, 34, 3, 4},
	{opDampers, "rescue", "balance", "偏振陷阱", "引航浮标正在发出失真的着陆许可。三条储能回路互相供电，让错误信号反复重播。", "同时将三座储能器的功率压至 20% 以下，保持 8 秒。", "高安。分头锁定储能器，在 6 km 内反向放电。先消灭为回路供电的中继舰。", 3, 1, 14, 43700, 43, 3, 4},
	{opCustoms, "rescue", "inspect", "零号舱单", "同一张通关单出现了四个副本。海关只授权拦截载有失窃燃芯的船只。", "查验两列船队的全部货舱。拦截确认走私的船只，放行守法商船。", "高安。在 10 km 内锁定后查验，每次需要连续 4 秒。仅可攻击红色通缉目标。船队离境前完成查验。", 2, 0, 12, 35400, 38, 3, 2},
}

func (a *operationPlan) coastal() bool {
	return a.ID == opDrives || a.ID == opDampers || a.ID == opCustoms
}

func planFor(id int) *operationPlan {
	if id < 1 || id >= len(operationPlans) {
		return nil
	}
	return &operationPlans[id]
}
func (a *operationPlan) solo() bool  { return a.Family == "agent" }
func (a *operationPlan) siege() bool { return a.Family == "front" }
func (a *operationPlan) requirement() int {
	if !a.solo() {
		return 0
	}
	return [...]int{0, 0, 100, 300, 500, 700}[a.Grade]
}
func (a *operationPlan) combatLink() bool { return a.ID == opAnalysis }
func (a *operationPlan) index() int {
	switch a.Family {
	case "alert":
		return 0
	case "agent":
		return 1
	case "rescue":
		return 2
	case "front":
		return 3
	default:
		return 4
	}
}
func beaconPilot(i int) bool {
	if i < 0 || i >= hullCount {
		return false
	}
	switch codex.Hulls[i].Line {
	case "DN", "ND", "XD", "LC", "CV", "CC", "SC", "XC", "TT", "XT":
		return true
	}
	return false
}
func duelPilot(i int) bool {
	if i < 0 || i >= hullCount {
		return false
	}
	h := codex.Hulls[i]
	switch h.Line {
	case "KF", "KR", "IN", "AF", "LF", "WF", "FB", "PF":
		return true
	}
	return i == 0 || i == 1 || i == 3
}
