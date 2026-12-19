package sim

import "fmt"

// The overview and compact tactical ribbon consume this same projection.
// No pilot id, contribution, ship fitting or balance enters the shared scene.
type operationGoal struct {
	ID          int64           `json:"id"`
	Plan        int             `json:"plan"`
	Family      string          `json:"family"`
	Rule        string          `json:"rule"`
	Instruction string          `json:"instruction"`
	Phase       string          `json:"phase"`
	Limit       int64           `json:"limit"`
	Count       int             `json:"count"`
	Total       int             `json:"total"`
	Wave        int             `json:"wave"`
	Waves       int             `json:"waves"`
	Next        int             `json:"next,omitempty"`
	Contact     int             `json:"contact,omitempty"`
	Keyed       bool            `json:"keyed,omitempty"`
	Window      int             `json:"window,omitempty"`
	Owner       bool            `json:"owner,omitempty"`
	Module      bool            `json:"module,omitempty"`
	Meters      int             `json:"meters,omitempty"`
	Held        int             `json:"held,omitempty"`
	Points      int             `json:"points,omitempty"`
	Influence   int             `json:"influence,omitempty"`
	Outcome     string          `json:"outcome,omitempty"`
	Marks       []operationMark `json:"marks,omitempty"`
}
type operationMark struct {
	ID    string `json:"id"`
	Role  string `json:"role"`
	Act   string `json:"act,omitempty"`
	Step  int    `json:"step,omitempty"`
	Pulse int    `json:"pulse,omitempty"`
	Key   int    `json:"key,omitempty"`
	Units int    `json:"units,omitempty"`
}

func (v *operationRecord) commandPulse(j int) int {
	return 1 + int(riftMix(int(v.ID), 1947+67*j+7*v.Errors+v.Codes[j])%3)
}
func (g *operationGrid) jamming() bool {
	if g.ally == nil || g.raid == nil {
		return false
	}
	for _, u := range g.raid.units {
		if u.HP > 0 && distance(&u.Entity, g.ally) <= 35 {
			return true
		}
	}
	return false
}
func (g *operationGrid) goal(p *pilot, now int64) *operationGoal {
	v := g.record
	a := v.plan()
	q := &operationGoal{ID: v.ID, Plan: v.Plan, Family: a.Family, Rule: a.Rule, Limit: v.Limit, Wave: v.Wave, Waves: a.Waves, Next: v.Next, Influence: g.influence}
	if v.Finish != 0 || g.raid == nil {
		q.Phase = "回收中"
		q.Instruction = v.Outcome
		q.Outcome = v.Outcome
		q.Limit = v.Finish + 60
		return q
	}
	if p != nil {
		q.Owner = p.ID == v.Originator
		q.Meters = int(1000*distance(&p.ship, &g.raid.source.Entity) + .999999)
		q.Points = v.Crew[p.ID].Points
		if a.Rule == "hack" {
			q.Module = (surveySite{}).readerModule(p) != nil
		}
		item, _ := v.freight()
		if item > 0 {
			q.Held = p.available(item)
		}
	}
	q.Phase, q.Instruction = "交战", a.Objective
	q.Count, q.Total = v.Wave, a.Waves
	if v.Next > 0 && v.Wave == 0 {
		q.Phase = "接敌"
	}
	switch a.Rule {
	case "head":
		if v.Wave >= 2 {
			q.Instruction = "优先击毁领航舰，迫使剩余舰船撤退"
			if a.ID == opScoutContract {
				q.Instruction = "击毁联络船，带回接头人的航行资料"
			}
		} else {
			q.Instruction = "清理警戒舰逼出目标"
		}
	case "relay", "mother", "bastion":
		n := 2
		if a.Rule != "relay" {
			n = 3
		}
		q.Phase, q.Count, q.Total = "断开节点", 0, n
		if v.Wave > 0 {
			q.Count = n - g.counts("node")
		}
		if q.Count == n {
			q.Phase = "总攻"
			q.Instruction = "防护场已断开，集火主目标，规避脉冲"
		}
	case "guard":
		if a.ID == opAid {
			q.Phase, q.Count, q.Total = "护航", min(150, v.Elapsed/5), 150
			q.Instruction = "保住医院船，先消灭破袭舰"
		} else {
			q.Phase = "清除追兵"
			q.Instruction = "跟随拖轮，清除三批追兵。紧急维修须在 6 km 内锁定"
		}
	case "charge":
		q.Phase, q.Count, q.Total = "为主炮充能", v.Energy, 100
		q.Instruction = "压制中和舰，锁定友军无畏舰输电"
		if v.Repairing > 0 {
			q.Phase = "主炮预热"
			q.Instruction = "保护主炮，保持满电 5 秒"
		}
	case "research":
		q.Count, q.Total = v.Scan/5, opScanSeconds
		q.Contact = max(0, int(v.Start+60-now))
		if v.Linked == 0 {
			q.Phase = "信标就位"
			q.Instruction = "部署者停稳在信标 2,500 m 内，连接密钥"
			if q.Contact > 0 {
				q.Phase = "锚定中"
				q.Instruction = fmt.Sprintf("锚定剩余 %d 秒，接近信标并停车", q.Contact)
			}
		} else if left := opContactSeconds - v.Synced; left > 0 {
			q.Keyed = true
			q.Phase, q.Contact = "连接中", left+opReleaseSeconds
			q.Count, q.Total = opContactSeconds-left, opContactSeconds
			q.Instruction = fmt.Sprintf("信标同步 · %d 秒后解除舰体固定", left+opReleaseSeconds)
			if g.carrierAbsent {
				q.Phase, q.Instruction, q.Contact = "连接暂停", "等待连接舰重新上线，行动时限仍在倒计时", 0
			}
		} else {
			q.Keyed = true
			q.Contact = max(0, int(v.Release-now))
			q.Phase, q.Instruction = "采集信号", "保持在 45 km 内，保护信标并拦截蜂群"
			if g.jamming() {
				q.Phase, q.Instruction = "扫描暂停", "清除信标 35 km 内的蜂群，恢复扫描"
			}
		}
	case "haul", "recover":
		_, units := v.freight()
		q.Phase, q.Count, q.Total = "物资交付", v.Delivered, units
		if v.Picked > v.Delivered {
			q.Instruction = "靠近接收船，在 2,500 m 内交付"
		}
		if v.Lots[0]+v.Lots[1] > 0 {
			q.Instruction = "靠近转运箱，在 2,500 m 内取回货物"
		}
		if g.counts("runner") > 0 {
			q.Instruction = "拦截走私运输舰，勿让其越过 45 km 界线"
		}
	case "mine":
		q.Phase, q.Count, q.Total = "开采", v.Spent[0]+v.Spent[1]+v.Spent[2], 3*opRockLot
		q.Instruction = "锁定矿壳并开采，保护回收船"
	case "hack":
		q.Phase, q.Count, q.Total = "破解发射器", v.Codes[0]+v.Codes[1], 6
		q.Instruction = "锁定蓝线和金线发射器，在 6 km 内匹配频段"
		q.Window = (v.Window + 4) / 5
		if v.Window > 0 {
			q.Phase = "保护失效"
			q.Instruction = fmt.Sprintf("集火发报舰，%d 秒后防护恢复", q.Window)
		}
	}
	if a.coastal() {
		g.coastalGoal(q)
	}
	if g.ally != nil && g.ally.HP > 0 {
		action := "repair"
		switch a.Rule {
		case "charge":
			action = "charge"
		case "research":
			if v.Linked == 0 {
				action = "link"
			}
		case "haul", "recover":
			if v.Picked > v.Delivered {
				action = "deliver"
			}
		}
		q.Marks = append(q.Marks, operationMark{ID: g.ally.ID, Role: "ally", Act: action})
	}
	for j, e := range g.relays {
		if e == nil {
			continue
		}
		m := operationMark{ID: e.ID, Role: "relay", Step: v.Codes[j]}
		if m.Step < 3 {
			m.Act = "decode"
			m.Key = v.commandPulse(j)
			m.Pulse = v.Errors*4 + m.Step + 1
		}
		q.Marks = append(q.Marks, m)
	}
	for j, e := range g.crates {
		if e != nil {
			q.Marks = append(q.Marks, operationMark{ID: e.ID, Role: "crate", Act: "load", Units: v.Lots[j]})
		}
	}
	if v.mine() {
		for j, e := range g.deposits {
			if e.HP > 0 {
				q.Marks = append(q.Marks, operationMark{ID: e.ID, Role: "ore", Act: "mine", Units: opRockLot - v.Spent[j]})
			}
		}
	}
	for _, u := range g.raid.units {
		if u.HP <= 0 {
			continue
		}
		m := operationMark{ID: u.ID, Role: g.meta[&u.Entity].Role, Act: "attack"}
		if m.Role == "cargo" {
			m.Act = "inspect"
			m.Step = g.meta[&u.Entity].ReadTicks
		}
		if m.Role == "clear" {
			m.Act = ""
		}
		if m.Role == "core" && !g.exposed() {
			m.Act = ""
		}
		q.Marks = append(q.Marks, m)
	}
	return q
}
