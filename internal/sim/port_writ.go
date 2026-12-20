package sim

import (
	"fmt"
	"slices"
)

// The writ lists individual hulls in orbit on the tick a claim completed.
// A replacement at the very same planet never inherits another port's writ.
const orbitalLift = 6833

type disposition struct {
	Port        int64  `json:"port"`
	Planet      int    `json:"planet"`
	Prior       int64  `json:"prior"`
	Tag         string `json:"tag"`
	Status      string `json:"status,omitempty"`
	Closed      int64  `json:"closed,omitempty"`
	Beneficiary int64  `json:"beneficiary,omitempty"`
	Cost        int    `json:"cost,omitempty"`
}

func (h *clearingHouse) recordPorts(x *stead, now int64) {
	d := h.warGuard(x)
	if d == nil || now != d.Since || len(d.Ports) > 0 {
		return
	}
	for _, y := range h.Yards {
		if y.Item != orbitalLift || y.Realm != x.Realm || y.Corporation == x.Corporation || y.expired(now) || y.Born > now {
			continue
		}
		g := h.Network.Charters[y.Corporation]
		if g == nil || g.Alliance == d.League {
			continue
		}
		d.Ports = append(d.Ports, disposition{Port: y.ID, Planet: y.Planet, Prior: y.Corporation, Tag: g.Tag})
	}
	slices.SortFunc(d.Ports, func(a, b disposition) int { return a.Planet - b.Planet })
}
func (l *ledger) validPorts(i int, d *sectorWatch) bool {
	seen := map[int64]bool{}
	last := 0
	for _, r := range d.Ports {
		if seen[r.Port] || r.Port == d.Hub || r.Port < 1 || r.Port > l.Serial || r.Prior <= 0 || r.Prior > l.Serial || !validTag(r.Tag) || r.Planet <= last || !planetOK(i, r.Planet) {
			return false
		}
		seen[r.Port] = true
		last = r.Planet
		if x := l.Yards[r.Port]; x != nil && (x.Item != orbitalLift || x.Realm != i || x.Planet != r.Planet || x.Born > d.Since) {
			return false
		}
		switch r.Status {
		case "":
			if r.Closed != 0 || r.Beneficiary != 0 || r.Cost != 0 {
				return false
			}
		case "acquire", "scrap":
			if r.Closed < d.Since || r.Closed >= d.Since+sovDay || r.Beneficiary < 1 || r.Beneficiary > l.Serial || r.Cost > maxBalance || r.Cost < 0 {
				return false
			}
			if r.Status == "scrap" && (r.Cost != 0 || l.Yards[r.Port] != nil) || r.Status == "acquire" && r.Cost <= 0 {
				return false
			}
		default:
			return false
		}
	}
	return true
}

type portHandover struct {
	disposition
	Item     int    `json:"item"`
	Rev      int    `json:"rev,omitempty"`
	Way      int    `json:"way,omitempty"`
	Title    string `json:"title,omitempty"`
	Reason   string `json:"reason,omitempty"`
	Power    int    `json:"power,omitempty"`
	Workers  int    `json:"workers,omitempty"`
	Material int    `json:"material,omitempty"`
	Units    int    `json:"units,omitempty"`
	Interval int    `json:"interval,omitempty"`
	Ready    int64  `json:"ready,omitempty"`
	Attached bool   `json:"attached,omitempty"`
}
type portMandate struct {
	Hub      int64          `json:"hub"`
	Alliance int64          `json:"alliance"`
	Executor int64          `json:"executor"`
	Name     string         `json:"name"`
	Start    int64          `json:"start"`
	Expire   int64          `json:"expire"`
	Estimate int            `json:"estimate"`
	Balance  int            `json:"balance,omitempty"`
	Reason   string         `json:"reason,omitempty"`
	Ports    []portHandover `json:"ports"`
}
type portInvoice struct {
	Hub    int64          `json:"hub"`
	League int64          `json:"league"`
	Payer  int64          `json:"payer"`
	Expire int64          `json:"expire"`
	Fee    int            `json:"fee"`
	Name   string         `json:"name"`
	Mode   string         `json:"mode"`
	Funds  int            `json:"funds"`
	Sites  []portHandover `json:"sites"`
}

func (h *clearingHouse) portState(y *stead, entry disposition, d *sectorWatch, now int64) string {
	switch {
	case entry.Status == "scrap":
		return "已拆毁"
	case entry.Status == "acquire":
		return "已接收"
	case y == nil || y.Item != orbitalLift || y.expired(now):
		return "原吊港已离场"
	case y.Corporation != entry.Prior || h.Network.Charters[y.Corporation] == nil:
		return "所有者已变更"
	case h.Network.Charters[y.Corporation].Alliance == d.League:
		return "已是友方资产"
	case !y.built(now):
		return "等待吊港建成"
	}
	return ""
}
func (h *clearingHouse) alliedHub(p *pilot, x *stead) bool {
	if d := h.warGuard(x); d != nil {
		g := h.Network.member(p.ID)
		return g != nil && g.Alliance == d.League
	}
	return false
}
func (h *clearingHouse) portMandate(p *pilot, x *stead, now int64) *portMandate {
	d := h.warGuard(x)
	if d == nil {
		return nil
	}
	a := h.Network.Alliances[d.League]
	me := h.Network.member(p.ID)
	if a == nil || me == nil || me.Alliance != a.ID {
		return nil
	}
	g := h.Network.Charters[a.Executor]
	r := &portMandate{Hub: x.ID, Alliance: a.ID, Start: d.Since, Expire: d.Since + sovDay, Executor: a.Executor, Estimate: (product(orbitalLift).Price + 1) / 2, Ports: []portHandover{}}
	if g != nil {
		r.Name = g.Name
		if me == g && g.Members[p.ID] >= 2 {
			r.Balance = g.Bank
		}
	}
	switch {
	case now < r.Start || now >= r.Expire:
		r.Reason = "取得主权后的 24 小时处置期已结束"
	case g == nil || me != g || g.Members[p.ID] < 2:
		r.Reason = "仅联盟执行军团的团长或执行官可签发处置单"
	case p.grid.realm() != x.Realm:
		r.Reason = "需抵达中枢所在星系"
	case p.Citadel != 0:
		r.Reason = "请先离开城塞"
	case p.veiled():
		r.Reason = "请先解除光隐"
	case p.SlingMS > 0 || p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "spool":
		r.Reason = "请先结束航程"
	}
	for _, entry := range d.Ports {
		band := planetFlux(x.Realm, entry.Planet)
		b := portHandover{disposition: entry, Item: orbitalLift, Power: band.Power, Workers: band.People, Material: band.Material, Units: band.Output, Interval: band.Interval}
		y := h.Yards[entry.Port]
		b.Reason = h.portState(y, entry, d, now)
		if b.Reason != "" && y != nil && entry.Status == "" && !y.built(now) {
			b.Ready = max(y.Ready, y.Finish)
		}
		if y != nil && y.Item == orbitalLift {
			b.Title, b.Rev, b.Way = y.Title, y.Rev, y.Way
			if b.Workers > 0 {
				b.Workers, _ = h.headcount(y, now)
			}
			for _, m := range h.Yards {
				if m.Den.Host == entry.Port && !m.Den.Detached {
					b.Attached = true
					break
				}
			}
		}
		r.Ports = append(r.Ports, b)
	}
	return r
}
func (t *workTx) decidePorts(x *stead) string {
	h, z, p, req, q, now := t.h, t.z, t.p, t.req, t.q, t.now
	m := h.portMandate(p, x, now)
	if m == nil {
		return "只能管理本联盟有主权的星系"
	}
	if m.Reason != "" {
		return m.Reason
	}
	take := req.Mode == "acquire"
	if !take && req.Mode != "scrap" {
		return "选择接收或拆毁"
	}
	if len(req.Path) == 0 || len(req.Path) > len(m.Ports) {
		return "请勾选可处置的原吊港"
	}
	office := h.Network.Charters[m.Executor]
	receipt := &portInvoice{Hub: m.Hub, League: m.Alliance, Payer: office.ID, Expire: m.Expire, Name: office.Name, Mode: req.Mode, Funds: office.Bank}
	chosen := map[int64]bool{}
	for _, v := range req.Path {
		key := int64(v)
		if v <= 0 || chosen[key] {
			return "吊港登记号无效或重复"
		}
		chosen[key] = true
	}
	for _, row := range m.Ports {
		if !chosen[row.Port] {
			continue
		}
		if row.Reason != "" {
			return fmt.Sprintf("行星 %d · %s", row.Planet, row.Reason)
		}
		receipt.Sites = append(receipt.Sites, row)
	}
	if len(receipt.Sites) != len(chosen) {
		return "不在本次接管清单中"
	}
	if take {
		count := 0
		for _, b := range h.Yards {
			if b.Corporation == office.ID && !b.expired(now) && !b.Indoor {
				count++
			}
		}
		if count+len(chosen) > 128 {
			return "接收后超过本军团的设施登记上限"
		}
		receipt.Fee = m.Estimate * len(chosen)
		if receipt.Fee > office.Bank {
			return fmt.Sprintf("执行军团账户还差 %d CR", receipt.Fee-office.Bank)
		}
	}
	q.Office = receipt
	q.Host = x.Title
	q.Label = fmt.Sprintf("拆毁 %d 座轨道吊港", len(chosen))
	q.Warning = "永久拆毁所选吊港并清空海关寄存、库存试剂。相连栖舱将失去供给。此操作无法撤销。"
	if take {
		q.Label = fmt.Sprintf("接收 %d 座轨道吊港", len(chosen))
		q.Warning = fmt.Sprintf("由执行军团 %s 支付 %d CR。保留海关寄存、试剂和挂载关系，通行改为本军团，税率清零。", office.Name, receipt.Fee)
	}
	d := h.Watches[x.Realm]
	t.apply = func(*holding) {
		h.meterGrid(x.Realm, now)
		for i, row := range d.Ports {
			if !chosen[row.Port] {
				continue
			}
			raw := h.yard(row.Port, now)
			b := raw.clone()
			original := h.Network.Charters[row.Prior]
			row.Status, row.Closed, row.Beneficiary = req.Mode, now, office.ID
			what := "已被拆毁"
			if take {
				row.Cost = m.Estimate
				if f := h.Permits.Profiles[b.Profile]; f != nil {
					f.record(now, p.ID, "主权交接 · 解除 "+b.Title)
				}
				b.Owner, b.Corporation, b.Policy, b.Fee, b.Profile, b.Guests = p.ID, office.ID, "corp", 0, 0, nil
				h.publishYard(b)
				what = "已由 " + office.Name + " 接收"
			} else {
				for _, v := range h.Yards {
					if v.Den.Host == b.ID {
						h.yard(v.ID, now)
					}
				}
				h.loseCustoms(b)
				h.dismissPost(b, now)
			}
			d.Ports[i] = row
			original.note(now, x.Realm, fmt.Sprintf("行星 %d · %s · %s", b.Planet, b.Title, what), 0)
			z.world.bulletin(original)
		}
		h.meterGrid(x.Realm, now)
		office.note(now, x.Realm, q.Label, -receipt.Fee)
		a := h.Network.Alliances[d.League]
		a.note(now, realmName(x.Realm)+" · "+q.Label, 0)
		z.world.alertAssembly(a)
	}
	return ""
}
