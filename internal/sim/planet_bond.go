package sim

import (
	"maps"
	"slices"
)

// A pilot can have customs property without a surface colony. A bonded
// manifest takes no colony slot and carries neither buildings nor routes.
// When that pilot settles again there is one shared customs capacity.
type orbitalBond struct {
	Sector   int              `json:"sector"`
	Planet   int              `json:"planet"`
	Office   stockpile        `json:"office,omitempty"`
	Launches []containerOrbit `json:"launches,omitempty"`
}

// A customs receipt remains discoverable after the ground plot disappears.
func (a *holding) bondIndex() [][2]int {
	if a == nil || len(a.Bonds) == 0 {
		return nil
	}
	rows := make([][2]int, 0, len(a.Bonds))
	for _, key := range slices.Sorted(maps.Keys(a.Bonds)) {
		v := a.Bonds[key]
		rows = append(rows, [2]int{v.Sector, v.Planet})
	}
	return rows
}
func (a *holding) bondAt(realm, planet int) *orbitalBond {
	if a == nil {
		return nil
	}
	return a.Bonds[districtKey(realm, planet)]
}
func (a *holding) validBonds() bool {
	for k, v := range a.Bonds {
		if v == nil || !planetOK(v.Sector, v.Planet) || k != districtKey(v.Sector, v.Planet) ||
			a.fieldAt(v.Sector, v.Planet) != nil || len(v.Office)+len(v.Launches) == 0 || !v.Office.planetary(35000) || len(v.Launches) > 48 {
			return false
		}
		ids := map[int]bool{}
		for _, box := range v.Launches {
			p := product(box.Item)
			if p == nil || p.Role != "product" || box.ID < 2 || box.ID > 1<<30 || ids[box.ID] || box.Count <= 0 || box.Count > maxDeposit ||
				box.Count*p.Volume > 500000 || box.Until <= 0 || box.Until > 1<<52 {
				return false
			}
			ids[box.ID] = true
		}
	}
	return true
}
func (a *holding) putBond(realm, planet int, office stockpile, launches []containerOrbit) {
	k := districtKey(realm, planet)
	if len(office)+len(launches) == 0 {
		delete(a.Bonds, k)
		return
	}
	if a.Bonds == nil {
		a.Bonds = map[int]*orbitalBond{}
	}
	a.Bonds[k] = &orbitalBond{realm, planet, office, slices.Clone(launches)}
}
func (a *holding) orbitCopy(realm, planet int) *colony {
	if c := a.fieldAt(realm, planet); c != nil {
		return c.copy()
	}
	c := &colony{Sector: realm, Planet: planet}
	if v := a.bondAt(realm, planet); v != nil {
		c.Office = v.Office.copy()
		c.Launches = slices.Clone(v.Launches)
		for _, b := range c.Launches {
			c.Serial = max(c.Serial, b.ID)
		}
	}
	return c
}
func (a *holding) putOrbit(c *colony) {
	if old := a.fieldAt(c.Sector, c.Planet); old != nil {
		next := *old
		next.Office, next.Launches = c.Office, c.Launches
		for _, b := range next.Launches {
			next.Serial = max(next.Serial, b.ID)
		}
		a.putLand(old, &next)
	} else {
		a.putBond(c.Sector, c.Planet, c.Office, c.Launches)
	}
}
func (h *clearingHouse) expireBonds(id string, now int64) {
	a := h.Markets.Investors[id]
	if a == nil {
		return
	}
	for _, v := range a.Bonds {
		expired := func(b containerOrbit) bool { return b.Until <= now }
		if !slices.ContainsFunc(v.Launches, expired) {
			continue
		}
		a = h.Markets.account(id)
		a.putBond(v.Sector, v.Planet, v.Office, slices.DeleteFunc(slices.Clone(v.Launches), expired))
	}
}
func (t *workTx) collectBond() string {
	r := t.req
	c := t.a.orbitCopy(r.Sector, r.Planet)
	if why := t.dispatch(c, nil); why != "" {
		return why
	}
	t.apply = func(a *holding) { a.putOrbit(c) }
	return ""
}
