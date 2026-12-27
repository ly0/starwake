package sim

import (
	"fmt"
	"slices"
)

type customsPolicy struct {
	NPC    int     `json:"npc"`
	Owner  string  `json:"owner,omitempty"`
	Fee    float64 `json:"fee"`
	Open   bool    `json:"open"`
	source *stead
}

func (t *workTx) taxPolicy(id, no int) customsPolicy {
	pol := customsPolicy{Open: id < SectorCount && territorySecurity(id) != 0}
	if territorySecurity(id) >= .5 {
		pol.NPC = 10
	} else {
		if pol.Open {
			pol.Fee = 17
		}
	}
	for ref, base := range t.h.Yards {
		if base.Realm == id && base.Planet == no && base.model().Branch == "orbit" {
			y := t.h.yard(ref, t.now)
			if y.built(t.now) {
				if territorySecurity(id) >= .5 {
					pol.NPC = 10 - t.p.subject(59)
				}
				pol.Owner = y.Title
				pol.source = y
				rule := y.access(t.h, t.p.ID, "customs")
				pol.Open = rule.Granted
				pol.Fee = float64(rule.Basis) / 100
			}
			break
		}
	}
	return pol
}
func (t *workTx) dispatch(c *colony, f *installationPin) string {
	p, r, q, x := t.p, t.req, t.q, t.item
	n := r.Count
	if x == nil || x.Role != "product" || n <= 0 || n > maxDeposit {
		return "请选择行星物资与可交付数量"
	}
	k := x.ID
	atStation := t.local >= 0 && t.z.realm() == c.Sector
	orbit := !p.Docked && t.z.realm() == c.Sector && (t.z.info.Orbit == mainLane(c.Sector, c.Planet) || r.Action == "piCollect" && t.overPlanet(c.Sector, c.Planet)) && !p.crossing() && p.Action != "slip"
	load := func(number int) {
		if atStation {
			q.Changes = stockpile{k: number}
			q.Charge += max(25, (x.Volume*n+49999)/50000)
			q.Warning = "委托星系内驳船往返海关与本港，含运输费用"
		} else {
			q.Cargo = stockpile{k: number}
		}
	}
	label := fmt.Sprintf("%s × %d", x.Name, n)
	switch r.Action {
	case "piReceive":
		idx := slices.IndexFunc(c.Launches, func(l containerOrbit) bool { return l.ID == r.Node && l.Until > t.now && l.Item == k && l.Count >= n })
		if idx < 0 {
			return "发射箱已被取走或已衰变"
		}
		if !orbit {
			return "请先跃迁到该行星的主轨道拾取发射箱"
		}
		q.Cargo = stockpile{k: n}
		c.Launches[idx].Count -= n
		if c.Launches[idx].Count == 0 {
			c.Launches = slices.Delete(c.Launches, idx, idx+1)
		}
		q.Label = "取回发射箱 · " + label
	case "piCollect", "piConsign":
		if r.Action == "piConsign" && !t.taxPolicy(c.Sector, c.Planet).Open {
			return "此处缺少可用的轨道海关"
		}
		if !atStation && !orbit {
			return "请到目标行星主轨道或停靠本星系空间站"
		}
		if r.Action == "piCollect" {
			if c.Office[k] < n {
				return "海关中可提取的数量不足"
			}
			c.Office.add(k, -n)
			load(n)
			q.Label = "海关提货 · " + label
		} else {
			if c.Office.litres()+x.Volume*n > 35_000_000 {
				return "轨道海关已满"
			}
			c.Office.add(k, n)
			load(-n)
			q.Label = "送入海关 · " + label
		}
	case "piMove":
		dest := c.pin(r.Link)
		if f == nil || f.Store[k] < n || landWorks[f.Kind].Space <= 0 || dest == nil || dest.accepts(k) < n {
			return "原仓库库存不足或目的地无法接收"
		}
		path := c.route(r.Node, r.Link)
		if path == nil {
			return "没有可用链路"
		}
		if c.Express > t.now {
			return "上一次加急运输仍处于冷却期"
		}
		rate := 1250000 << 10
		for i := 1; i < len(path); i++ {
			rate = min(rate, 1250000<<c.Links[c.pair(path[i-1], path[i])].Level)
		}
		q.Wait = max(300, (n*x.Volume*3600+rate-1)/rate)
		f.Store.add(k, -n)
		dest.Store.add(k, n)
		c.Express = t.now + int64(q.Wait)
		q.Label = "加急运输 · " + label
	case "piExport", "piImport", "piLaunch":
		if t.z.realm() != c.Sector {
			return "请先返回殖民地所在星系"
		}
		if f == nil || !(r.Action == "piLaunch" && f.Kind == "center" || r.Action != "piLaunch" && f.Kind == "pad") {
			return "请选择指挥中心发射，或通过发射台进出口"
		}
		pol := t.taxPolicy(c.Sector, c.Planet)
		ownerBasis := int(pol.Fee*100 + .5)
		percent := pol.NPC*100 + ownerBasis
		if !pol.Open && r.Action != "piLaunch" {
			return "没有可用海关或海关所有者不允许通行"
		}
		// Tax reference schedule is denominated in hundredths of a credit.
		reference := [5]int64{5, 400, 7200, 60000, 1200000}[x.n("level")] * int64(n)
		scale := 2
		switch r.Action {
		case "piLaunch":
			if c.Dispatch > t.now {
				return "指挥中心发射冷却中"
			}
			if f.Store[k] < n || x.Volume*n > 500000 || len(c.Launches) >= 48 {
				return "库存不足、超过 500 m³ 或发射箱已满"
			}
			c.Dispatch = t.now + 60
			c.Serial++
			c.Launches = append(c.Launches, containerOrbit{c.Serial, k, n, t.now + 5*86400})
			f.Store.add(k, -n)
			q.Label = "指挥中心发射 · " + label
			q.Warning = "发射箱在主轨道保留 5 天，需亲自驾驶舰船取回"
			percent = 1000
			scale = 3
			pol.source = nil
		case "piImport":
			if c.Office[k] < n || f.accepts(k) < n {
				return "海关库存不足或发射台空间不足"
			}
			c.Office.add(k, -n)
			f.Store.add(k, n)
			q.Label = "进口至发射台 · " + label
			scale = 1
		case "piExport":
			if f.Store[k] < n || c.Office.litres()+x.Volume*n > 35_000_000 {
				return "发射台库存不足或海关仓库已满"
			}
			f.Store.add(k, -n)
			c.Office.add(k, n)
			q.Label = "出口至海关 · " + label
		}
		q.Charge = int((reference*int64(percent*scale) + 1999999) / 2000000)
		if pol.source != nil && pol.Fee > 0 {
			pay := int(reference * int64(ownerBasis*scale) / 2000000)
			if why := pol.source.checkIncome(t.h, pay); why != "" {
				return why
			}
			prior := t.apply
			t.apply = func(a *holding) {
				prior(a)
				t.payFacility(pol.source, "行星海关税", pay, &receipt{t.h.next(), t.now, c.Sector, k, n, 0, "customs", pay})
			}
		}
	default:
		return "未知的行星业务"
	}
	return ""
}
