package sim

import (
	"fmt"
	"slices"
)

// A captured estate is the complete ground graph, including processor
// cycles, expedited routes and every pin store. Private manifests never
// enter this type, even temporarily during a read of the market.
type groundEstate struct {
	ID   int64   `json:"id"`
	Land *colony `json:"land"`
}
type estateInfo struct {
	ID     int64        `json:"id"`
	Pins   int          `json:"pins"`
	Routes int          `json:"routes"`
	Level  int          `json:"level"`
	Center surfacePoint `json:"center"`
}
type changeOfTitle struct {
	Realm    int   `json:"realm"`
	Planet   int   `json:"planet"`
	When     int64 `json:"when"`
	Acquirer int64 `json:"acquirer"`
}

func (d *planetDistrict) indexEstates() []estateInfo {
	out := make([]estateInfo, 0, len(d.Estates))
	for _, e := range d.Estates {
		c := e.Land
		out = append(out, estateInfo{e.ID, len(c.Pins), len(c.Routes), c.Level, c.Pins[0].Point})
	}
	return out
}
func (l *ledger) legalDistrict(d *planetDistrict, used map[int64]bool) bool {
	if d.Owner == 0 {
		if d.Claimed != 0 || d.Build != 0 || d.Port != 0 {
			return false
		}
	} else if d.Claimed <= 0 || d.Claimed > 1<<52 || l.Network.Charters[d.Owner] == nil ||
		d.Build < ownUse || d.Build > publicUse || d.Port < ownUse || d.Port > publicUse {
		return false
	}
	if len(d.Annexes) > 0 && slices.Contains(d.Stations[:], nil) {
		return false
	}
	for _, e := range d.Estates {
		c := e.Land
		if e.ID <= 0 || e.ID > l.Serial || used[e.ID] || l.Yards[e.ID] != nil || c == nil || c.Sector != d.Realm || c.Planet != d.Planet ||
			c.Suspended != 0 || len(c.Office) != 0 || len(c.Launches) != 0 || !(&holding{Lands: []*colony{c}}).landsValid() {
			return false
		}
		used[e.ID] = true
	}
	return true
}
func (a *holding) validCessions() bool {
	if len(a.Cessions) > 12 {
		return false
	}
	for _, v := range a.Cessions {
		if !stationWorld(v.Realm, v.Planet) || v.When <= 0 || v.When > 1<<52 || v.Acquirer <= 0 || v.Acquirer > 1<<52 {
			return false
		}
	}
	return true
}

// All transfers run under the workbench ledger lock. No sector, ship or
// logged-in pilot of the previous owners needs to be opened or changed.
func (t *workTx) takeDistrict(d planetDistrict, g *charter, proof districtReport) string {
	h, q := t.h, t.q
	realm, planet := d.Realm, d.Planet
	var owners []string
	pins := 0
	for id, a := range h.Markets.Investors {
		if c := a.fieldAt(realm, planet); c != nil {
			owners = append(owners, id)
			pins += len(c.Pins)
		}
	}
	if int64(len(owners)) >= 1<<52-100-h.Serial {
		return "登记流水已满"
	}
	slices.Sort(owners)
	name := outerName(realm, planet)
	q.Label = fmt.Sprintf("申领 %s · %s", name, g.Name)
	if d.Owner != 0 {
		q.Label = fmt.Sprintf("接管 %s · %s → %s", name, proof.Name, g.Name)
	}
	q.Warning = fmt.Sprintf("整星转交 %d 座登陆站、%d 条军团产线、%d 处已接管园区和 %d 处个人殖民地（含 %d 座设施），包括全部地面库存和在制品。私人海关仓、在轨发射箱和舰船仍归原主。接管后仅本军团可新建站，公共港默认开放。", proof.Sites, proof.Lines, len(d.Estates), len(owners), pins)
	if n := d.safeBatteries(); n > 0 {
		q.Warning += fmt.Sprintf(" %d 座近轨防御台及余弹随行星转交，自动转为待机。", n)
	}
	t.apply = func(_ *holding) {
		d.groundTitle = groundTitle{Owner: g.ID, Claimed: t.now, Build: ownUse, Port: publicUse}
		d.Annexes = slices.Clone(d.Annexes)
		b, _ := bodyAt(realm, planet)
		areas := airChart(b).Sites
		for i := range d.count() {
			area, s, m := d.lot(i)
			if s == nil {
				continue
			}
			v := *s
			if s.Corporation != g.ID {
				v.Former = true
			}
			v.InTrust = false
			v.Corporation = g.ID
			if m != nil {
				settled := m.settle(m.spec(realm, planet, siteGrid(areas[area])), t.now)
				m = &settled
			}
			if i < 3 {
				d.Stations[i], d.Works[i] = &v, m
			} else {
				d.Annexes[i-3] = annexStation{area, &v, m}
			}
		}
		// Stable IDs preserve pin references on the next change of control.
		d.Estates = slices.Clone(d.Estates)
		for _, id := range owners {
			a := h.Markets.account(id)
			old := a.fieldAt(realm, planet)
			c := h.settleLand(old, t.now)
			if c == old {
				c = old.copy()
			}
			a.putLand(old, nil)
			a.putBond(realm, planet, c.Office, c.Launches)
			c.Office, c.Launches = nil, nil
			if id != t.p.ID && a.Deals < maxEquipmentOrder {
				a.Deals++
			}
			a.Cessions = append([]changeOfTitle{{realm, planet, t.now, g.ID}}, a.Cessions[:min(len(a.Cessions), 11)]...)
			d.Estates = append(d.Estates, groundEstate{h.next(), c})
		}
		h.publishDistrict(&d)
		if former := h.Network.Charters[proof.Owner]; former != nil {
			former.note(t.now, t.p.sector, q.Label, 0)
		}
		g.note(t.now, t.p.sector, t.p.ship.Name+" · "+q.Label, 0)
	}
	return ""
}

// Temporarily project the operator's own customs property over the surface
// graph. Dispatch and ordinary PI planning then share recipes, taxes,
// routes and limits. A commit separates the two ledgers again.
func (t *workTx) projectEstate(d *planetDistrict, id int64) (*colony, int) {
	g := t.h.Network.member(t.p.ID)
	if d == nil || id <= 0 || g == nil || d.Owner != g.ID {
		return nil, -1
	}
	for j, e := range d.Estates {
		if e.ID != id {
			continue
		}
		c := t.h.settleLand(e.Land, t.now)
		if c == e.Land {
			c = e.Land.copy()
		}
		private := t.a.orbitCopy(d.Realm, d.Planet)
		c.Office, c.Launches = private.Office, private.Launches
		c.Serial = max(c.Serial, private.Serial)
		for _, b := range c.Launches {
			c.Serial = max(c.Serial, b.ID)
		}
		return c, j
	}
	return nil, -1
}
func (t *workTx) estateCommit(d planetDistrict, j int, c *colony) func(*holding) {
	return func(a *holding) {
		a.putOrbit(c)
		c.Office, c.Launches = nil, nil
		d.Estates = slices.Clone(d.Estates)
		d.Estates[j].Land = c
		t.h.publishDistrict(&d)
		g := t.h.Network.Charters[d.Owner]
		g.note(t.now, t.p.sector, fmt.Sprintf("%s · 园区 #%d · %s", t.p.ship.Name, d.Estates[j].ID, t.q.Label), 0)
	}
}
