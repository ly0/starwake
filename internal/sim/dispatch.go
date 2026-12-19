package sim

import "fmt"

// The registry paired to a particular lease never moves to a replacement
// built at the same hook. A detached site's public cache can still be looted.
type directive struct {
	Post   int64 `json:"post"`
	Serial int   `json:"serial"`
	Paid   bool  `json:"paid,omitempty"`
}

var caseNames = [...]string{"断线交接", "缄默船坞", "退潮时分"}
var caseWard = [...]int{wardPrivateer, wardFoundry, wardToll}

func (d directive) variant() int  { return int(riftMix(int(d.Post), d.Serial+5371) % 3) }
func (d directive) title() string { return "边卫 · " + caseNames[d.variant()] }
func (d directive) due(start int64) int64 {
	// Independent jitters give strictly ordered offers, never more than
	// three overlapping windows, with a long-run gap of exactly 72 hours.
	hours := int64(riftMix(d.Serial, int(d.Post)+287)%61) - 30
	return start + (int64(d.Serial)*allocationHours+hours)*hourDen
}
func (s surveySite) validDirective(l *ledger) bool {
	d := s.Mission
	if farKind(s.Way) != dispatchSite {
		return d == (directive{})
	}
	if d.Post <= 0 || d.Post >= s.ID || d.Serial < 1 || d.Serial > 1<<41 || !validSector(s.Realm) || nightClass(s.Realm) != 9 || s.Owner != "" || s.Rooms != 1 || s.Tier != 4 || s.Credential != 0 || s.ArrayID != 0 || s.Caches != 0 || s.Ore != 0 || s.Until > s.Born+dispatchSpan || s.Watch != 0 && (s.Watch < s.Born || s.Watch >= s.Until) || s.Clear == 0 && (d.Paid || s.Supplied != 0) || s.Clear == 1 && (s.Watch == 0 || s.Supplied != 2) {
		return false
	}
	if x := l.Yards[d.Post]; x != nil {
		start := d.due(x.Finish)
		return x.managedDen() && x.Realm == s.Realm && start <= s.Born && s.Until <= start+dispatchSpan
	}
	return true
}

type denTask struct {
	Serial  int    `json:"serial"`
	Title   string `json:"title"`
	Lineage string `json:"lineage"`
	From    int64  `json:"from"`
	Until   int64  `json:"until"`
	Code    string `json:"code,omitempty"`
	Public  bool   `json:"public,omitempty"`
	Changes [3]int `json:"changes"`
	place   surveySite
}
type denChart struct {
	Hook     int64     `json:"hook"`
	Growth   int       `json:"growth"`
	Disorder int       `json:"disorder"`
	Boost    int       `json:"boost"`
	Loss     int       `json:"loss"`
	Next     int64     `json:"next"`
	Income   int64     `json:"income"`
	Offer    int64     `json:"offer"`
	Bound    bool      `json:"bound"`
	CanClaim bool      `json:"canClaim"`
	Maximum  int       `json:"maximum"`
	Tasks    []denTask `json:"tasks"`
}

func (h *clearingHouse) denChart(x *stead, now int64) *denChart {
	d := x.Den
	v := &denChart{Hook: d.Host, Growth: d.Growth, Disorder: d.Disorder, Boost: yieldBonus(d.Growth), Loss: workforceLoss(d.Disorder), Maximum: x.capacityKeys(), Bound: !d.Detached, CanClaim: x.collecting(now)}
	if d.Detached {
		return v
	}
	v.Next = d.Tick
	v.Income = x.Finish + (d.Packed+1)*hourDen
	for n := max(1, int((now-x.Finish)/(hourDen*allocationHours))-1); ; n++ {
		a := directive{Post: x.ID, Serial: n}
		start := a.due(x.Finish)
		if start > now {
			v.Offer = start
			break
		}
		end := start + dispatchSpan
		if end <= now {
			continue
		}
		row := denTask{Serial: n, Title: a.title(), Lineage: lineages[caseWard[a.variant()]].name, From: start, Until: end, Changes: harbors.Dispatch[a.variant()]}
		if d.Records[n%len(d.Records)] >= n {
			for _, s := range h.Sites {
				if s.Mission.Post == x.ID && s.Mission.Serial == n && s.live(now) && s.Clear == 0 && s.occupied() {
					row.place = s
					row.Until = s.Until
					row.Public = s.Watch != 0
					if row.Public {
						row.Code = tagFor(s.ID, x.Realm)
					}
					break
				}
			}
			if row.place.ID == 0 {
				continue
			} // completed, looted or expired
		}
		v.Tasks = append(v.Tasks, row)
	}
	return v
}

// No signal is exposed while merely aligning. Wake the public beacon in
// enterFold, the same committed transition as the energy debit.
func (h *clearingHouse) dispatch(p *pilot, c Command, now int64) string {
	z := p.grid
	x := h.yard(c.Ref, now)
	if !x.managedDen() || x.Owner != p.ID || !x.built(now) || x.Den.Detached {
		return "请从本人在线的边卫栖舱选择委托"
	}
	if p.Docked || z.realm() != x.Realm || farKind(z.info.Orbit) == abyss {
		return "请先在栖舱所在星系出港"
	}
	for _, row := range h.denChart(x, now).Tasks {
		if row.Serial != c.Value {
			continue
		}
		s := row.place
		way := s.Way
		if s.ID == 0 {
			// A wrapped address still used by a live area must not be overwritten.
			for tries := 0; ; tries++ {
				if tries == tokenMod {
					return "本星系委托区域已满"
				}
				way = farWay(x.Realm, dispatchSite, int(h.Serial+1), 0)
				if !h.stage(x.Realm, way).live(now) {
					break
				}
				h.next()
			}
		}
		if !z.pathAllowed(p, way) || !z.departSignal(p, way, c.RangeKM) {
			return "无法前往边卫委托入口"
		}
		if s.ID == 0 {
			s = h.createSite(x.Realm, dispatchSite, 4, now)
			s.Mission = directive{Post: x.ID, Serial: row.Serial}
			s.Until = row.Until
			y := x.clone()
			y.Den.Records[row.Serial%len(y.Den.Records)] = row.Serial
			h.publishYard(y)
			h.setSite(s)
		}
		if s.Watch == 0 {
			p.notice("跃迁启动后，本星系所有舰长均可看到委托信标")
		}
		return ""
	}
	return "委托已到期或已经结算"
}
func (h *clearingHouse) finishOrder(s *surveySite, z *sector, r *encounter, now int64) {
	m := s.Mission
	if m.Post == 0 || m.Paid || s.Clear != s.Rooms || s.Watch == 0 {
		return
	}
	x := h.yard(m.Post, now)
	if !x.managedDen() || x.Den.Detached || x.Den.Records[m.Serial%len(x.Den.Records)] != m.Serial {
		return
	}
	var owner *pilot
	for _, u := range z.pilots {
		if u.ID == x.Owner {
			owner = u
			break
		}
	}
	if owner == nil || r.credit[x.Owner]+r.restored[x.Owner] == 0 {
		z.announce("委托被其他舰队完成 · 栖舱指数未改变")
		return
	}
	impact := harbors.Dispatch[m.variant()]
	y := x.clone()
	y.Den.Disorder = clamp(x.Den.Disorder+impact[0], 0, 100)
	result := ""
	if x.Den.Growth >= 100 {
		bonus := min(impact[2], x.capacityKeys()-x.Locker[archiveKey])
		y.Locker.add(archiveKey, bonus)
		result = fmt.Sprintf("密存凭证 +%d", bonus)
	} else {
		y.Den.Growth = min(100, x.Den.Growth+impact[1])
		result = fmt.Sprintf("发展 %d → %d", x.Den.Growth, y.Den.Growth)
	}
	h.publishYard(y)
	s.Mission.Paid = true
	owner.notice(fmt.Sprintf("边卫结算 · 动荡 %d → %d · %s", x.Den.Disorder, y.Den.Disorder, result))
}

func (s surveySite) caseCargo() stockpile {
	var pack stockpile
	relic := pickArticle("prize", "rune")
	// Local CR denominations. Re-reading a cache never rerolls its value.
	pack.add(relic, 12+int(riftMix(int(s.ID), 1117)%3))
	pack.add(pickArticle("prize", "permit"), 1)
	return pack
}
