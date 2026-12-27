package sim

import (
	"math"
	"slices"
)

// Colonies run a discrete event clock, independent of web requests. A
// wakeup recovers missed cycles in order, never ticks during idle gaps.
func (c *colony) needsTime(now int64) bool {
	for i := range c.Pins {
		if n := c.Pins[i].Next; n != 0 && n <= now {
			return true
		}
	}
	return slices.ContainsFunc(c.Launches, func(l containerOrbit) bool { return l.Until <= now })
}
func (c *colony) send(f *installationPin, n int) {
	// Output is distributed once. Processors and ECUs have no implicit buffer.
	item := f.Item
	for _, r := range c.Routes {
		if n <= 0 {
			break
		}
		if r.Item != item || r.Path[0] != f.ID {
			continue
		}
		d := c.pin(r.Path[len(r.Path)-1])
		delivered := min(n, r.Units, d.accepts(item))
		d.Store.add(item, delivered)
		f.Moved += int64(delivered)
		n -= delivered
	}
	f.Lost += int64(n)
}
func (c *colony) commission(now int64) {
	// First fill open input bins through routes from storage. Inputs for
	// a running batch were paid when it started, not on completion.
	feed := func() {
		for _, r := range c.Routes {
			a := c.pin(r.Path[0])
			if a.Item != 0 || a.Store[r.Item] == 0 || landWorks[a.Kind].Space == 0 {
				continue
			}
			d := c.pin(r.Path[len(r.Path)-1])
			n := min(r.Units, a.Store[r.Item], d.accepts(r.Item))
			if n > 0 {
				d.Store.add(r.Item, n)
				a.Store.add(r.Item, -n)
				a.Moved += int64(n)
			}
		}
	}
	feed()
	started := false
	for i := range c.Pins {
		f := &c.Pins[i]
		if f.Next != 0 || f.Item == 0 || f.Kind == "ecu" {
			continue
		}
		recipe := cookery[f.Item]
		if slices.ContainsFunc(recipe.Need, func(b [2]int) bool { return f.Store[b[0]] < b[1] }) {
			continue
		}
		for _, b := range recipe.Need {
			f.Store.add(b[0], -b[1])
		}
		f.Started = now
		f.Next = now + int64(recipe.Seconds)
		started = true
	}
	if started {
		feed()
	}
}
func (c *colony) advance(now int64) {
	c.Launches = slices.DeleteFunc(c.Launches, func(l containerOrbit) bool { return l.Until <= now })
	for {
		when := int64(0)
		for _, f := range c.Pins {
			if f.Next != 0 && f.Next <= now && (when == 0 || f.Next < when) {
				when = f.Next
			}
		}
		if when == 0 {
			return
		}
		for j := range c.Pins {
			f := &c.Pins[j]
			if f.Next != when {
				continue
			}
			if f.Kind == "ecu" {
				pct := float64(when-f.Started) / float64(f.End-f.Started)
				n := max(1, int(math.Round(float64(f.Rate)*(1-.48*pct))))
				c.send(f, n)
				f.Next += int64(f.Step)
				if f.Next > f.End {
					f.Next = 0
				}
			} else {
				c.send(f, cookery[f.Item].Units)
				f.Next = 0
			}
		}
		c.commission(when)
	}
}
func (h *clearingHouse) advanceLands(id string, now int64) {
	h.expireBonds(id, now)
	m := &h.Markets
	a := m.Investors[id]
	for _, c := range a.farms() {
		if c.needsTime(now) || c.Suspended != 0 && h.landOpen(c.Sector, c.Planet, now) {
			fresh := h.settleLand(c, now)
			if fresh == c {
				continue
			}
			a = m.account(id)
			a.putLand(c, fresh)
		}
	}
}
func (s stockpile) planetary(capacity int) bool {
	if !s.valid(maxDeposit) || s.litres() > capacity*1000 {
		return false
	}
	for k := range s {
		if product(k).Role != "product" {
			return false
		}
	}
	return true
}
func (a *holding) landsValid() bool {
	if len(a.Lands) > 6 || !a.validBonds() || !a.validCessions() {
		return false
	}
	for _, c := range a.Lands {
		if c == nil || !planetOK(c.Sector, c.Planet) || climate(c.Sector, c.Planet) == 9 || a.fieldAt(c.Sector, c.Planet) != c || c.Suspended < 0 || c.Suspended > 1<<52 || c.Level < 0 || c.Level > 5 || c.Serial < 1 || c.Serial > 1<<30 || len(c.Pins) < 1 || len(c.Pins) > 95 || len(c.Routes) > 192 || len(c.Links) > 160 || c.Pins[0].Kind != "center" || c.Pins[0].ID != 1 || !c.Office.planetary(35000) || c.Dispatch < 0 || c.Dispatch > 1<<52 || c.Express < 0 || c.Express > 1<<52 || len(c.Launches) > 48 {
			return false
		}
		keys := landMaterials(c.Sector, c.Planet)
		ids := map[int]bool{}
		for j := range c.Pins {
			f := &c.Pins[j]
			info, ok := landWorks[f.Kind]
			if !ok || j != 0 && f.Kind == "center" || f.ID <= 0 || f.ID > c.Serial || ids[f.ID] || !f.Point.valid() || f.Moved < 0 || f.Lost < 0 || f.Started < 0 || f.Started > 1<<52 || f.Next < 0 || f.Next > 1<<52 || f.End < 0 || f.End > 1<<52 || f.Next != 0 && f.Next <= f.Started {
				return false
			}
			ids[f.ID] = true
			if f.Kind != "ecu" && (len(f.Heads) > 0 || f.End != 0 || f.Step != 0 || f.Rate != 0) {
				return false
			}
			switch {
			case f.Kind == "ecu":
				if len(f.Store) != 0 || len(f.Heads) > 10 {
					return false
				}
				if f.Item == 0 {
					if len(f.Heads) != 0 || f.Step != 0 || f.Next != 0 || f.Rate != 0 {
						return false
					}
				} else {
					run := f.End - f.Started
					if !slices.Contains(keys[:], f.Item) || len(f.Heads) == 0 || run < 3600 || run > 14*86400 || f.Step != worksCycle(int(run/3600)) || f.Next > f.End || f.Rate <= 0 || f.Rate > maxDeposit {
						return false
					}
					for _, h := range f.Heads {
						if !h.valid() || c.dist(h, f.Point) > 2500 {
							return false
						}
					}
				}
			case info.Space > 0:
				if f.Item != 0 || !f.Store.planetary(info.Space) || f.Next != 0 {
					return false
				}
			default:
				if f.Kind == "tech" && climate(c.Sector, c.Planet) > 2 {
					return false
				}
				if f.Item == 0 {
					if len(f.Store) != 0 || f.Next != 0 {
						return false
					}
					continue
				}
				if !f.recipeFits(f.Item) || !f.Store.valid(maxDeposit) {
					return false
				}
				recipe := cookery[f.Item]
				if f.Next != 0 && f.Next-f.Started != int64(recipe.Seconds) {
					return false
				}
				for k, n := range f.Store {
					if !slices.ContainsFunc(recipe.Need, func(b [2]int) bool { return b[0] == k && b[1] >= n }) {
						return false
					}
				}
			}
		}
		for _, l := range c.Launches {
			v := product(l.Item)
			if v == nil || v.Role != "product" || l.ID <= 0 || l.ID > c.Serial || ids[l.ID] || l.Until <= 0 || l.Until > 1<<52 || l.Count < 1 || l.Count > maxDeposit || l.Count*v.Volume > 500000 {
				return false
			}
			ids[l.ID] = true
		}
		if _, why := c.budget(); why != "" {
			return false
		}
	}
	return true
}
