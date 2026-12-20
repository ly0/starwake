package sim

import (
	"fmt"
	"slices"
	"strings"
)

// SW2 plans have one byte per socket. Catalogue IDs >= 5000 live in a
// parallel value array so old shares stay valid. Both planes reserve
// the same physical hardpoints and use the same resource calculation.
// Negative IDs denote offline equipment. Zero is an empty socket.
type meterRack [firstRig]int

type instrumentPanel struct {
	Pieces *prismRack `json:"pieces,omitempty"`
	rackUse
	Hull     int             `json:"hull"`
	Revision int64           `json:"revision"`
	Fitted   bool            `json:"fitted"`
	Base     [firstRig]uint8 `json:"base"`
	Slots    meterRack       `json:"slots"`
	Width    [3]int          `json:"width"`
	Total    int             `json:"total"`
}

func (p *pilot) inspectShip(v fittedShip, b neuralEffects) (rackUse, string) {
	return v.inspectSlots(p.Ranks, b, p, p.Equipment.Instruments[v.Hull])
}

func mounted(id int) *article {
	if id < 0 {
		id = -id
	}
	a := product(id)
	if a == nil || (a.Branch != "kit" && a.Group != "electronic" && a.Group != "capital") || a.n("rack") < 1 || a.n("rack") > 3 {
		return nil
	}
	return a
}

func (k meterRack) reserve(v fittedShip, p *pilot, use *rackUse) string {
	f := codex.Frames[v.Hull]
	antennas, scoops, shadows, samplers := 0, 0, 0, 0
	var surge, resolve bool
	for i, id := range k {
		if id == 0 {
			continue
		}
		a := mounted(id)
		if p != nil {
			a = p.projectedUnit(v.Hull, i, a)
		}
		if a == nil || a.n("rack") != position(i)+1 || i%8 >= f.Slots[position(i)] {
			return "请核对仪器和槽位"
		}
		if v.Slots[i] != 0 {
			return fmt.Sprintf("%s %d 已安装%s，请先卸下", []string{"高槽", "中槽", "低槽"}[position(i)], i%8+1, a.Name)
		}
		if a.Flight != nil {
			if !slices.Contains(a.Flight.Ships, v.Hull) {
				return a.Name + " 不适用于该舰型"
			}
			// A dark module still occupies its physical fitting, but
			// does not use CPU, grid, or an online command link.
			fitted, online := 1, 0
			if id > 0 {
				online++
			}
			for _, other := range k[:i] {
				if other == 0 {
					continue
				}
				if b := mounted(other); b != nil && b.Flight != nil && b.Flight.Family == a.Flight.Family {
					fitted++
					if other > 0 {
						online++
					}
				}
			}
			if q := max(int(a.Flight.Flags["maxGroupFitted"]), int(a.Flight.Flags["maxTypeFitted"])); q > 0 && fitted > q {
				return fmt.Sprintf("%s · 同系列只能安装 %d 件", a.Name, q)
			}
			q := int(a.Flight.Flags["maxGroupOnline"])
			if a.Branch == "commandHead" {
				q = harbors.Systems.Cells[v.Hull-8][3]
			}
			if q > 0 && online > q {
				return fmt.Sprintf("%s · 此舰型同系列只能上线 %d 件", a.Name, q)
			}
		}
		covert := v.Hull == 3 || v.Hull >= 208 && v.Hull <= 211
		if a.n("specialist") != 0 && !(v.Hull == 3 || a.Role == "shade" && covert) {
			return "该仪器限折镜舰型"
		}
		if heavyBattery(a) {
			if a.n("mount") == 2 {
				use.Launchers++
			} else {
				use.Turrets++
			}
		}
		switch a.Role {
		case nullifierRole, stabilizerRole:
			if id > 0 && v.Slots[droneSlot] != 0 && float64(f.Bandwidth)*k.counterMultiplier(v.Hull, "dronePenalty") < 15 {
				return a.Name + "上线后带宽不足 15 Mbit/s，请先卸下固定无人机组"
			}
		case "surge":
			if surge {
				return "每艘舰只可安装一台弧光微型折跃推进器"
			}
			surge = true
		case "resolve":
			if resolve {
				return "每艘舰只可安装一台澄空感应增强器"
			}
			resolve = true
		case "lunarRack":
			samplers++
			if samplers > 1 {
				return "仅可安装一台月面测样台"
			}
		case "shade":
			shadows++
			if shadows > 1 {
				return "仅可安装一台光隐装置"
			}
			if a.n("concealed") != 0 && !covert {
				return "潜行帷幕需要折镜或隐运舰"
			}
		case "deep", "scanner":
			antennas++
			if antennas > 1 {
				return "仅可安装一套探针发射装置"
			}
		case "gas":
			scoops++
			if scoops > p.subject(97) {
				return "每级云气采集可安装一台采集设备"
			}
			if a.n("heavyGas") == 0 {
				use.Turrets++
				if use.Turrets > f.Turrets {
					return "采气需要空闲的炮台挂点，请先卸下采矿激光器或其他炮台"
				}
			} else if v.Hull != 2 {
				return "重型采气机需要凿岩鲸级矿船"
			}
		}
		if id < 0 {
			continue
		}
		if why := p.unmet(a.Need); why != "" {
			return a.Name + " · " + why
		}
		cpu, power := a.Stats["cpu"], a.Stats["mw"]
		if heavyBattery(a) {
			cpu *= 1 - .05*float64(p.Ranks[18])
			power *= 1 - .02*float64(p.Ranks[19])
		}
		// Use the hull being fitted, even for an inactive dry dock.
		if a.Branch == "commandHead" {
			power *= (1 + harbors.Systems.Wing[v.Hull]["power"]*.01) * hullFactor(v.Hull, "burstPower", nil)
			cpu *= hullFactor(v.Hull, "burstCPU", nil)
		} else if a.Role == "armorRelay" {
			power *= hullFactor(v.Hull, "armorRelayPower", nil)
		}
		use.UsedCPU += cpu
		use.UsedPG += power
	}
	return ""
}

func (p *pilot) scienceView() instrumentPanel {
	if p.inCapsule() {
		return instrumentPanel{Hull: capsuleClass, Revision: p.Equipment.Order}
	}
	k := p.Equipment.Instruments[p.Active]
	v, ok := parseEquipment(p.Equipment.Ships[p.Active])
	f := codex.Frames[p.Active]
	x := instrumentPanel{Pieces: p.Equipment.Prismatic[p.Active], Hull: p.Active, Revision: p.Equipment.Order, Fitted: ok, Slots: k, Width: [3]int{f.Slots[0], f.Slots[1], f.Slots[2]}, Total: f.Turrets}
	if ok {
		x.rackUse, _ = p.inspectShip(v, p.mind)
		copy(x.Base[:], v.Slots[:firstRig])
	}
	return x
}

func (k meterRack) provides(role string) bool {
	for _, id := range k {
		if id <= 0 {
			continue
		}
		a := product(id)
		if a != nil && (a.Role == role || a.Role == "deep" && role == "scanner" || a.Role == "hybrid" && (role == "relic" || role == "data")) {
			return true
		}
	}
	return false
}
func (k meterRack) open(v fittedShip, rack int) int {
	for i := 0; i < codex.Frames[v.Hull].Slots[rack]; i++ {
		j := rack*8 + i
		if k[j] == 0 && v.Slots[j] == 0 {
			return j
		}
	}
	return -1
}

func (t *workTx) instrumentPlan() string {
	if t.p.inCapsule() {
		return "请先换乘可装配设备的舰船"
	}
	p, q, r, a := t.p, t.q, t.req, t.item
	if p.runningSystems() {
		return "舰载系统正在工作，请先停止循环"
	}
	field := t.local < 0 && p.Citadel == 0
	if field && (r.Action == "supplyScan" || (r.Action == "rackDark" || r.Action == "rackMount") && r.Mode != "cargo") {
		return "现场仅能使用货舱内的设备，无法代购或调取机库"
	}
	release := func(i int) string {
		if field {
			q.Cargo.add(i, 1)
			return "随舰货舱"
		}
		q.Changes.add(i, 1)
		return "本站机库"
	}
	view := p.scienceView()
	legacy := !view.Fitted
	if legacy && (r.Action != "supplyScan" || p.Installed[p.Active] != (loadout{}) || p.Rack.Head[p.Active] != 0 || p.Rack.Lens[p.Active] != 0 || p.Rack.Order >= maxEquipmentOrder) {
		return "请在舰船装配中核对现有设备并启用槽位"
	}
	if view.Revision >= maxEquipmentOrder {
		return "整备流水已满"
	}
	v, _ := parseEquipment(p.Equipment.Ships[p.Active])
	var migration fitInvoice
	if legacy {
		// Only an empty legacy hull may opt into the standard civil fit here.
		// Any pre-existing part or non-standard lens needs the fitting editor.
		v = civilianFitting(p.Active, p.Fit)
		available := t.h.Markets.atPort(p.ID, t.local)
		bill, reason := p.priceLocalFitting(v, available)
		if reason != "" {
			return reason
		}
		if bill.cost != 0 || bill.destroy != 0 || bill.stock != available || p.fittedNumbers(v).hold < p.loaded() {
			return "请先核对机库及货舱，手动启用槽位"
		}
		migration = bill
		view.Fitted = true
		copy(view.Base[:], v.Slots[:firstRig])
	}
	k := view.Slots
	inspect := func(test meterRack) string {
		var issue string
		view.rackUse, issue = v.inspectSlots(p.Ranks, p.mind, p, test)
		return issue
	}
	obtain := func(id int, mode string) string {
		switch mode {
		case "vault":
			q.Changes.add(id, -1)
		case "cargo":
			q.Cargo.add(id, -1)
		case "buy":
			if product(id).Field {
				return "请先从市场购入该设备"
			}
			q.Charge += product(id).Price
		default:
			return "请选择设备来源"
		}
		return ""
	}
	if r.Action == "supplyScan" {
		var lines []string
		if legacy {
			lines = append(lines, "将为当前空白旧舰启用槽位并装入免费民用装备")
		}
		for _, role := range []string{"scanner", "data", "relic"} {
			if k.provides(role) {
				continue
			}
			id := pickArticle("kit", role)
			part := product(id)
			// Never replace or silently change the state of another module.
			index := k.open(v, part.n("rack")-1)
			why := "没有空闲" + []string{"高槽", "中槽", "低槽"}[part.n("rack")-1]
			next := k
			if index >= 0 {
				next[index] = id
				why = inspect(next)
			}
			if why != "" {
				if role == "scanner" {
					return part.Name + " · " + why
				}
				lines = append(lines, "未装"+part.Name+"（"+why+"）")
				continue
			}
			mode := "buy"
			if t.view.Stock[id] > 0 {
				mode = "vault"
			} else if p.Load[id] > 0 {
				mode = "cargo"
			}
			if why := obtain(id, mode); why != "" {
				return why
			}
			k = next
			lines = append(lines, part.Name+" · "+map[string]string{"vault": "取自机库", "cargo": "取自货舱", "buy": "新购"}[mode])
		}
		id := pickArticle("kit", "probe")
		if n := 8 - p.Load[id]; n > 0 {
			stock := min(n, t.view.Stock[id])
			q.Changes.add(id, -stock)
			q.Cargo.add(id, n)
			q.Charge += product(id).Price * (n - stock)
			lines = append(lines, fmt.Sprintf("核心探针 × %d 入舱（新购 %d）", n, n-stock))
		}
		if k == view.Slots && len(q.Cargo) == 0 {
			if len(lines) > 0 {
				return strings.Join(lines, " · ")
			}
			return "随舰勘探套装已完整"
		}
		q.Warning = strings.Join(lines, "，")
		q.Label = "补齐随舰勘探套装"
	} else {
		i := r.Slot
		if i < 0 || i >= len(k) || i%8 >= view.Width[position(i)] {
			return "请选择有效的高槽、中槽或低槽"
		}
		if a == nil || mounted(a.ID) == nil || a.n("rack") != position(i)+1 {
			return "此设备不适用于所选槽位"
		}
		if view.Base[i] != 0 {
			return "该槽位已有常规装备，请先在装配窗口卸下"
		}
		prior := mounted(k[i])
		if u := p.Equipment.Prismatic[p.Active].at(i); u.Serial > 0 && r.Action != "rackOff" && r.Action != "rackOn" {
			return "请在深渊重构中按序号卸下 " + u.name()
		}
		if w := p.Equipment.Wear[p.Active][i]; w > 0 && r.Action != "rackOff" && (r.Action != "rackOn" || w >= 100) {
			return "请先停靠维修该槽位的热损伤"
		}
		if p.magazine(i).ID != 0 && r.Action != "rackOff" && r.Action != "rackOn" {
			return "请先在舰载系统中卸下该武器的弹药"
		}
		if r.Action != "rackMount" && r.Action != "rackDark" && prior != a {
			return "设备已发生变化"
		}
		switch r.Action {
		case "rackMount", "rackDark":
			if prior == a {
				return "此槽位已安装该设备"
			}
			if prior != nil {
				q.Warning = prior.Name + " 将卸入" + release(prior.ID)
			}
			if why := obtain(a.ID, r.Mode); why != "" {
				return why
			}
			k[i] = a.ID
			q.Label = "安装并上线 · " + a.Name
			if r.Action == "rackDark" {
				k[i] = -a.ID
				q.Label = "离线安装 · " + a.Name
			}
		case "rackLeave":
			k[i] = 0
			q.Label = "卸入" + release(a.ID) + " · " + a.Name
		case "rackOff":
			if k[i] < 0 {
				return "设备已经离线"
			}
			k[i] = -a.ID
			q.Label = "离线 · " + a.Name
		case "rackOn":
			if k[i] > 0 {
				return "设备已经在线"
			}
			k[i] = a.ID
			q.Label = "上线 · " + a.Name
		}
	}
	if why := inspect(k); why != "" {
		return why
	}
	view.Slots = k
	q.Mounts = &view
	t.apply = func(_ *holding) {
		if legacy {
			p.Equipment, p.Rack = migration.store, migration.rack
			p.Rack.Order++
			p.setEquipment(v)
			p.Combat = monitor{}
		} else {
			p.Equipment.Order++
		}
		p.Equipment.Instruments[p.Active] = k
		p.setStats()
		if r.Action == "supplyScan" {
			p.primeTube()
		}
		if !field {
			p.restore()
		} else {
			p.Hull = min(p.Hull, p.MaxHull)
			p.Shield = min(p.Shield, p.MaxShield)
		}
		p.dirty()
	}
	return ""
}

// Docked rigging uses the pilot's vault on this exact structure. A
// private warehouse never falls through to the NPC market on that orbit.
func rackOrder(action string) bool {
	switch action {
	case "rackMount", "rackDark", "rackOff", "rackOn", "rackLeave", "fieldFit":
		return true
	}
	return false
}
func (t *workTx) privateFitting() string {
	p, q, r := t.p, t.q, t.req
	home := t.h.yard(p.Citadel, t.now)
	if !t.atCitadel(home) || r.Ticket != p.Citadel || !home.built(t.now) || home.Reinforced > t.now || home.Retirement > 0 || !home.permitted(t.h, p.ID, "refit") {
		return "当前无法使用此设施的私人整备服务"
	}
	if r.Mode == "buy" {
		return "请通过设施市场购买，或从其他站点运入私仓"
	}
	q.Service = home.ID
	if r.Action == "fieldFit" {
		return t.mobileFit()
	}
	if why := t.instrumentPlan(); why != "" {
		return why
	}
	if q.Charge != 0 || q.Credit != 0 {
		return "城塞整备不能使用代购"
	}
	q.Scale = home.Rev
	if len(q.Changes) != 0 {
		x := home.clone()
		for id, n := range q.Changes {
			if !x.reserveFloor(p.ID, id, n, n < 0) {
				return "设备不在此地私仓，或私仓空间不足"
			}
		}
		q.Vault = q.Changes
		q.Changes = nil
		apply := t.apply
		t.apply = func(a *holding) { apply(a); t.h.publishYard(x) }
		q.Label = strings.ReplaceAll(q.Label, "本站机库", "设施私仓")
	}
	return ""
}
