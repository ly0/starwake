package sim

import "slices"

// A pilot's notebook is a record of completed passages. Entries are not
// refreshed from a remote opening. They cannot substitute for a scan or
// navigation bookmark, even if another pilot has found the same exit.
type soundingNote struct {
	ID      int64  `json:"id"`
	Ends    [2]int `json:"ends"`
	Profile int    `json:"profile"`
	Side    int    `json:"side"`
	Mass    int    `json:"mass"`
	Life    int    `json:"life"`
	Stamp   int64  `json:"stamp"`
	Trips   int    `json:"trips"`
}
type routeObservation struct {
	soundingNote
	Names   [2]string `json:"names"`
	Codes   [2]string `json:"codes"`
	Classes [2]int    `json:"classes"`
	Polar   [2]int64  `json:"polar"`
	Size    int       `json:"size"`
}

func (c *career) validNotebook() bool {
	if len(c.Passbook) > 64 {
		return false
	}
	for i, n := range c.Passbook {
		if n.ID < 1 || n.ID > 1<<52 || n.Stamp <= 0 || n.Stamp > 1<<52 || n.Profile < 0 || n.Profile >= len(harbors.Passages) || n.Side < 0 || n.Side > 1 || n.Trips < 1 || n.Trips > 1<<30 || n.Mass < 0 || n.Mass > 3 || n.Life < 0 || n.Life > 2 || !knownRealm(n.Ends[0]) || !knownRealm(n.Ends[1]) || n.Ends[0] == n.Ends[1] {
			return false
		}
		for _, other := range c.Passbook[:i] {
			if other.ID == n.ID {
				return false
			}
		}
	}
	return true
}
func (p *pilot) annotate(x tunnel, side int, now int64) {
	m, l := x.condition(now)
	if x.Left <= 0 {
		m = 3
	}
	note := soundingNote{ID: x.ID, Ends: [2]int{x.Ends[0].Realm, x.Ends[1].Realm}, Profile: x.Profile, Side: side, Mass: m, Life: l, Stamp: now, Trips: 1}
	if i := slices.IndexFunc(p.Passbook, func(n soundingNote) bool { return n.ID == x.ID }); i >= 0 {
		note.Trips = min(1<<30, p.Passbook[i].Trips+1)
		p.Passbook = slices.Delete(p.Passbook, i, i+1)
	}
	if len(p.Passbook) >= 64 {
		p.Passbook = slices.Delete(p.Passbook, 0, 1)
	}
	p.Passbook = append(p.Passbook, note)
}
func (p *pilot) routeSurvey(now int64) []routeObservation {
	if len(p.Passbook) == 0 {
		return nil
	}
	out := make([]routeObservation, 0, len(p.Passbook))
	for i := len(p.Passbook) - 1; i >= 0; i-- {
		n := p.Passbook[i]
		f := routeObservation{soundingNote: n, Size: harbors.Passages[n.Profile][4]}
		for side, id := range n.Ends {
			f.Codes[side] = tagFor(n.ID, id)
			f.Names[side] = realmName(id)
			f.Classes[side] = nightClass(id)
			f.Polar[side] = p.polarFor(n.ID, side, now)
		}
		out = append(out, f)
	}
	return out
}
