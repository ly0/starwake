package sim

import (
	"fmt"
	"math"
	"slices"
)

type facilityLoad struct {
	Carry       int            `json:"carry,omitempty"`
	Plant       *stationOutput `json:"plant,omitempty"`
	Fire        *wallSpec      `json:"fire,omitempty"`
	Slots       [6]int         `json:"slots"` // empty index 0 then lower, middle, upper, services, rigs
	Used        [6]int         `json:"used"`
	CPU         int            `json:"cpu"`
	Power       int            `json:"power"`
	Cap         int            `json:"cap"`
	Grid        int            `json:"grid"`
	Calibration int            `json:"calibration"`
	Budget      int            `json:"budget"`
	Hard        int            `json:"hard"`
	Limit       int            `json:"limit"`
	Signal      int            `json:"reach"`
	Ward        int            `json:"ward"`
	Fabrication int            `json:"fabrication"`
	Speed       float64        `json:"speed"`
	Gain        float64        `json:"gain"`
	Fuel        int            `json:"fuel"`
}

func (x *stead) service(k string, now int64) bool {
	if x.has(k, now) {
		return true
	}
	if !x.starbase() {
		return false
	}
	switch k {
	case "forge", "yard":
		return x.has("assemble", now) || x.has("press", now)
	case "serum", "alloy", "polymer":
		return x.has("react", now)
	case "library", "invent":
		return x.has("labs", now)
	case "clones":
		return x.has("suite", now)
	case "passage":
		return x.has("bridge", now)
	}
	return false
}
func (x *stead) accepts(a *article) string {
	base := x.model()
	if a == nil {
		return "需要先选择要安装的设备"
	}
	if base.Role == "tower" {
		if a.Branch != "moon" || a.Role == "tower" {
			return "控制塔仅接受卫星基地组件"
		}
		if l := a.Stats["limit"]; l > 0 && x.security() > l {
			return "本地安等不符合卫星基地组件的限制"
		}
		return ""
	}
	if base.Role == "hub" {
		if a.Branch != "frontier" || a.deployable() {
			return "辖区中枢仅接受主权枢件"
		}
		return ""
	}
	if x.regional() {
		if a.Branch != "service" || a.Role != base.Role && base.Role != "derrick" || base.Role == "derrick" && a.Role != "drill" {
			return "请安装与中继建筑相匹配的服务模块"
		}
		return ""
	}
	if !x.fixed() {
		return "此设施没有装配机架"
	}
	if a.Group != "module" && a.Group != "rig" || a.Slot < 1 || a.Slot > 5 {
		return "请选择建筑装备或改装件"
	}
	if a.Slot == 5 {
		if a.n("size") != base.n("size") {
			return "改装件规格与建筑不兼容"
		}
		if a.Branch == "yield" && a.Role == "lunar" && base.Branch != "foundry" {
			return "月岩改装件需要精炼环厂"
		}
	}
	if a.n("wild") != 0 && x.security() > 0 {
		return "该设备只允许在零安或未建制航区安装"
	}
	switch a.Role {
	case "passage", "barrier", "beacon":
		return "该模块需要对应的独立中继建筑"
	case "exchange":
		if base.n("size") < 3 {
			return "区域交易所需要大型或超大型建筑"
		}
	case "drill":
		if base.Branch != "foundry" || x.security() > .5 {
			return "月岩钻机要求安等不高于 0.5 的精炼环厂"
		}
	case "serum", "alloy", "polymer":
		if base.Branch != "foundry" || x.security() >= .5 {
			return "反应炉仅能安装在高安以外的精炼环厂"
		}
	case "yard", "drydock":
		if base.Branch != "works" || base.n("size") < 3 || a.Role == "drydock" && base.n("size") < 4 || x.security() >= .5 {
			return "需要高安以外符合舰级的造船坞"
		}
	case "star":
		if base.Branch != "haven" || base.n("size") < 4 {
			return "需要超大型驻港城塞"
		}
	}
	return ""
}
func (x *stead) calculate() (facilityLoad, string) { return x.calculateAt(fireEdition) }
func (x *stead) calculateAt(edition int) (facilityLoad, string) {
	b := x.model()
	u := facilityLoad{Slots: [6]int{0, b.n("low"), b.n("mid"), b.n("high"), b.n("services"), b.n("rigs")}, Cap: b.n("cpu"), Grid: b.n("mw"), Budget: b.n("cal"), Limit: b.n("hard"), Signal: b.n("reach"), Gain: 1, Speed: 1}
	if b.Role == "hub" {
		// Hub upgrades have no service slot cap. Family exclusivity is checked on installation.
		u.Slots[4] = 0
	}
	if x.starbase() {
		u.Slots[4] = 128
	}
	if x.Pump != nil {
		u.Used[4] = 1
		if x.warm() {
			u.CPU = u.Cap
			u.Power = u.Grid
		}
	}
	legacyCPU, legacyGrid := u.Cap, u.Grid
	cpuCapacity, gridCapacity := float64(u.Cap), float64(u.Grid)
	var trim trimInputs
	used := map[string]int{}
	for _, part := range x.Parts {
		a := product(part.Item)
		if why := x.accepts(a); why != "" {
			return u, why
		}
		slot := a.Slot
		if b.Role == "hub" || x.starbase() {
			slot = 4
		}
		u.Used[slot]++
		if b.Role != "hub" && u.Used[slot] > u.Slots[slot] {
			return u, "当前类别的建筑槽位不足"
		}
		key := a.Branch + "." + a.Role
		if a.Slot == 5 {
			key = fmt.Sprintf("%s.%d", key, a.n("domain"))
		}
		maximum := a.n("max")
		if a.Branch == "service" {
			maximum = 1
		}
		used[key]++
		if maximum != 0 && used[key] > maximum {
			return u, "同一设备系列或改装领域超过安装上限"
		}
		if a.Role == "picket" || a.Role == "bastion" || a.Role == "rampart" {
			u.Hard++
		}
		if a.Slot == 5 {
			u.Calibration += a.n("cal")
			if !part.On {
				return u, "改装件不可离线"
			}
		}
		if !part.On {
			continue
		}
		u.CPU += a.n("cpu")
		u.Power += a.n("mw")
		if a.Role == "grid" && a.Branch == "power" {
			legacyGrid = int(math.Floor(float64(legacyGrid) * a.Stats["grid"]))
			gridCapacity *= a.Stats["grid"]
		}
		if a.Role == "grid" && a.Branch == "sensors" {
			if a.ID == 5370 {
				legacyCPU = legacyCPU * 115 / 100
			} else {
				legacyCPU = legacyCPU * 105 / 100
			}
			cpuCapacity *= a.Stats["cpuFactor"]
		}
		trim.add(a)
		if a.Branch == "guard" || a.Branch == "control" || a.Role == "garrison" || a.Branch == "moon" && slices.Contains([]string{"bastion", "light", "static", "picket", "rim", "drain", "halt", "shell", "shroud", "snarepost", "mute", "lookout"}, a.Role) {
			u.Ward++
		}
		if a.Branch == "service" || a.Role == "assemble" || a.Role == "labs" || a.Role == "press" || a.Role == "extract" {
			u.Fabrication++
		}
	}
	u.Cap = int(math.Floor(cpuCapacity + 1e-7))
	u.Grid = int(math.Floor(gridCapacity + 1e-7))
	if edition < 4 {
		u.Cap, u.Grid = legacyCPU, legacyGrid
	} else {
		u.Carry = max(0, min(x.CarriedCPU, legacyCPU-u.Cap, u.CPU-u.Cap))
	}
	u.Signal = min(siteLockLimit, int(math.Round(float64(u.Signal)*stacking(trim.distance, 1))))
	u.Gain, u.Speed = stacking(trim.damage, 1), stacking(trim.interval, -1)
	if u.Calibration > u.Budget {
		return u, "改装校准点数不足"
	}
	if u.Hard > u.Limit && x.fixed() {
		return u, "建筑挂点不足"
	}
	if u.CPU > u.Cap+u.Carry || u.Power > u.Grid {
		return u, fmt.Sprintf("装配超载 · CPU %d / %d · 电网 %d / %d MW", u.CPU, u.Cap, u.Power, u.Grid)
	}
	u.Fuel = x.rate()
	return u, ""
}

func (t *workTx) adjustPlant(x *stead) string {
	q, r, now, v := t.q, t.req, t.now, t.item
	if x.signalTower() {
		if why := t.radioControls(x); why != "" {
			return why
		}
	}
	if x.Item == relayItem {
		if x.Drive.Builtin && (r.Action == "yardRemove" || r.Action == "yardFit") {
			return "内置桥接服务随建筑交付，不可单独更换"
		}
		if r.Action == "yardEnable" {
			if x.Reinforced != 0 {
				return "请等强化防护结束，再用舰船修满护盾或装甲"
			}
			if x.Drive.Bearing == 0 {
				return "请先校准跃桥目标星系"
			}
			if why := t.h.relaySupport(x, now); why != "" {
				return why
			}
		}
	}
	if x.well() && (x.Pump != nil || r.Action == "yardFit" || r.Action == "yardEnable") {
		return "月井使用内置采集服务，不允许更换组件"
	}
	if !x.built(now) || x.Retirement > 0 || x.Reinforced > now || x.Recover > now {
		return "当前建筑状态不能更改装备"
	}
	if v == nil {
		return "请选择具体的建筑设备"
	}
	if why := t.p.unmet(v.Need); why != "" {
		return why
	}
	if x.fixed() && (engineeringPanel(v) || combatRig(v) || wallRack(v)) {
		load, _ := x.calculate()
		q.Plant = &fitChange{Before: x.checkTrim(t.p, now, load)}
	}
	var before stationCell
	adjustCell := v.Branch == "power" && (v.Role == "feed" || v.Role == "cell") && x.fixed()
	if adjustCell {
		before = x.readStationCell(t.z.world.gateTime())
	}
	if r.Action == "yardFit" {
		// Apply location restrictions on insertion. Buildings that already
		// contain an old installation can still be loaded and dismantled.
		if v.n("outsideLaw") > 0 && (x.security() >= .5 || x.model().Branch != "foundry") {
			return "反应改装仅能安装在高安以外的精炼环厂"
		}
		if rippleMount(v) && x.hasRipple(v.ID) {
			return "每座建筑只能安装一台同种涟波投射器"
		}
		if wallRack(v) && (r.Mode != "offline" || x.model().n("size") < 3) {
			if why := x.wallRestriction(v); why != "" {
				return why
			}
		}
		if why := x.accepts(v); why != "" {
			return why
		}
		online := v.Branch != "service" && r.Mode != "offline" && x.model().Role != "hub"
		if v.Slot == 5 {
			online = true
		}
		if why := x.upgradeConflict(v); why != "" {
			return why
		}
		if len(x.Parts) >= 256 {
			return "设施设备数量已满"
		}
		x.Parts = append(x.Parts, hardpoint{Item: v.ID, On: online, Done: now + int64((v.n("anchor")+999)/1000)})
		if why := t.fitSupply(x, -1, wallMagazine{}); why != "" {
			return why
		}
		q.Label = "装配 · " + v.Name
		if v.Slot == 5 {
			q.Warning = "改装件会永久绑定到当前建筑，拆除即损毁"
		}
	} else {
		if r.Node < 0 || r.Node >= len(x.Parts) || x.Parts[r.Node].Item != v.ID {
			return "机架内容已变化"
		}
		part := &x.Parts[r.Node]
		if part.Done > now {
			return "设备尚未完成锚定"
		}
		switch r.Action {
		case "yardRemove":
			retired := part.Clip
			if r.Bin != "" && (v.Slot == 5 || !x.fixed()) {
				return "此组件不支持卸入建筑仓库"
			}
			if wallRack(v) {
				if why := x.secureMagazine(r.Node, t.z.world.gateTime()); why != "" {
					return why
				}
			}
			if v.Branch == "service" && part.On {
				return "请先让服务离线"
			}
			q.Label = "拆卸 · " + v.Name
			if x.model().Role == "hub" {
				if r.Mode != "destroy" {
					return "已安装的中枢升级只能自毁，无法回收"
				}
				q.Label = "自毁中枢升级 · " + v.Name
				q.Warning = "升级件和已投入的启动试剂不返还。依赖该升级的设施可能停机。"
			} else if v.Slot == 5 {
				q.Warning = "此改装件将损毁，无法回收"
			} else if why := t.fitSupply(x, 1, retired); why != "" {
				return why
			}
			x.Parts = slices.Delete(x.Parts, r.Node, r.Node+1)
			if x.Locker.space() > x.room() {
				return "请先移出储物舱中的物品"
			}
		case "yardEnable", "yardDisable":
			next := r.Action == "yardEnable"
			if next && wallRack(v) {
				if why := x.wallRestriction(v); why != "" {
					return why
				}
			}
			if part.enabled() == next || v.Slot == 5 {
				return "无需变更或此设备不可离线"
			}
			if next && v.Role == "drydock" {
				if reason := t.h.superYard(x.Realm, now); reason != "" {
					return reason
				}
			}
			part.On = next
			part.Cut = ""
			part.Arrears = false
			if next {
				if v.Branch == "service" {
					fuel := x.fuelNeed(v, true)
					if x.Fuel < fuel {
						return fmt.Sprintf("启用需要 %d 块燃料，燃料舱还缺 %d 块", fuel, fuel-x.Fuel)
					}
					x.burnBlocks(fuel)
					q.Warning = fmt.Sprintf("启用立即消耗 %d 块燃料，此后每小时消耗 %d 块", fuel, x.fuelNeed(v, false))
					if x.signalTower() {
						q.Warning += x.radioTerms()
					}
					if x.PaidTo == 0 {
						x.PaidTo = now + 3600
					}
					x.Cold = 0
				}
				q.Label = "上线 · " + v.Name
			} else {
				if !x.warm() && x.PaidTo != 0 {
					x.powerOff(now)
				}
				if x.Locker.space() > x.room() {
					return "离线后储物空间不足"
				}
				q.Label = "离线 · " + v.Name
			}
		default:
			return "无法识别装配操作"
		}
	}
	load, why := x.calculate()
	if q.Plant != nil {
		q.Plant.After = x.checkTrim(t.p, now, load)
	}
	if why != "" {
		return why
	}
	if q.Plant != nil && q.Plant.Before.Armor != q.Plant.After.Armor {
		x.refitArmor(q.Plant.Before.Armor)
	}
	x.CarriedCPU = load.Carry
	if adjustCell {
		x.refitStationCell(before)
	}
	for user := range x.Vault {
		if !x.tenantFits(user) {
			return "请先清空受影响的个人仓库"
		}
	}
	for _, sale := range x.Stalls {
		if !x.tenantFits(sale.Pilot) {
			return "请先撤下受影响的挂牌"
		}
	}
	x.pauseJobs(now)
	return t.powerUpgrade(x, v)
}
