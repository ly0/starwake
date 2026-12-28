package sim

import (
	"cmp"
	"math"
	"slices"
)

// A chart exposes machinery, never bills of materials or stockpiles. Only
// the operator can address an installation outside visual range. A visitor
// flying up to it sees the same foundation without the registration data.
type surfaceBuilding struct {
	At     globePoint `json:"at"`
	H      float64    `json:"h"`
	Skirt  float64    `json:"skirt"`
	Afloat bool       `json:"afloat,omitempty"`
	Kind   string     `json:"kind"`
	Pin    int        `json:"pin,omitempty"`
	Estate int64      `json:"estate,omitempty"`
	Mine   int        `json:"mine,omitempty"` // one-based line index
}
type parcelAddress struct {
	operator    string
	corporation int64
	cell        surfacePoint
	site        surfaceBuilding
}
type surveyBlock struct {
	parcelAddress
	center axis3
}
type surfaceDistrict struct {
	key      int
	revision int
	lots     []surveyBlock
}

const buildingRadius = 16.
const buildingRise = 24.

// This is the inverse of siteGrid. Distances in a production contract
// remain freight tariffs on the old chart, not great-circle distances.
func (cell surfacePoint) coordinates() globePoint {
	return globePoint{float64(5000-cell[1]) * math.Pi / 10000, float64(cell[0]-5000) * math.Pi / 5000}
}

func (s surfaceBuilding) knowsAddress() bool { return s.Pin > 0 || s.Mine > 0 }

func (c *descentChart) hasBuilding(point globePoint) bool {
	for _, site := range c.Buildings {
		if site.knowsAddress() && site.At == point {
			return true
		}
	}
	return false
}

// Snapshot only the addressable lots under the ledger lock. Terrain work
// is sector-local and takes place after releasing the lock. publishDistrict
// advances the same revision for private construction and for a transfer.
func (z *sector) groundLots(h *clearingHouse, c *descentChart, now int64) (*surfaceDistrict, []parcelAddress) {
	if c.Moon {
		return nil, nil
	}
	d := h.district(c.Realm, c.Body)
	if d == nil || d.firstOpening() == 0 || d.firstOpening() > now {
		return nil, nil
	}
	key := districtKey(c.Realm, c.Body)
	if z.parcels != nil && z.parcels.key == key && z.parcels.revision == d.Revision {
		return z.parcels, nil
	}
	var rows []parcelAddress
	add := func(land *colony, id string, corp, estate int64) {
		if land == nil {
			return
		}
		for _, f := range land.Pins {
			rows = append(rows, parcelAddress{operator: id, corporation: corp, cell: f.Point,
				site: surfaceBuilding{Pin: f.ID, Estate: estate, Kind: f.Kind}})
		}
	}
	for who, a := range h.Markets.Investors {
		add(a.fieldAt(c.Realm, c.Body), who, 0, 0)
	}
	for _, a := range d.Estates {
		add(a.Land, "", d.Owner, a.ID)
	}
	for i := range d.count() {
		pad, base, m := d.lot(i)
		if base == nil || m == nil || m.Levels[drillBay] == 0 || m.Site == siteGrid(c.Sites[pad]) {
			continue
		}
		rows = append(rows, parcelAddress{corporation: base.Corporation, cell: m.Site, site: surfaceBuilding{Mine: i + 1, Kind: "mine"}})
	}
	return &surfaceDistrict{key: key, revision: d.Revision}, rows
}

func (b *surfaceDistrict) place(c *descentChart, rows []parcelAddress) {
	// When survey cells coincide, a new private lot must not displace an
	// existing estate. takeDistrict assigns increasing estate IDs in sorted
	// operator order, so the same lots win the same footings after a claim.
	priority := func(a parcelAddress) int64 {
		if a.operator != "" {
			return math.MaxInt64
		}
		return a.site.Estate
	}
	slices.SortFunc(rows, func(a, b parcelAddress) int {
		return cmp.Or(cmp.Compare(priority(a), priority(b)), cmp.Compare(a.operator, b.operator),
			cmp.Compare(a.site.Mine, b.site.Mine), cmp.Compare(a.site.Pin, b.site.Pin),
			cmp.Compare(a.cell[0], b.cell[0]), cmp.Compare(a.cell[1], b.cell[1]),
			cmp.Compare(a.site.Kind, b.site.Kind))
	})
	bare := *c
	bare.Buildings = nil
	bare.parcels = nil
	b.lots = make([]surveyBlock, 0, len(rows))
	// Reserve the same survey envelopes before and after construction.
	// Never change the logical cell, resource yield or owner of a colony.
	var plots [9]globePoint
	for i := range plots {
		plots[i] = c.monumentPlot(i).At
	}
	for _, p := range rows {
		if !b.foundation(&bare, &p, plots) {
			continue
		}
		b.lots = append(b.lots, surveyBlock{p, p.site.At.up().mul(c.Radius)})
	}
}

// Move within the survey cell to keep the landing beacons, specimen
// outcrops and existing buildings clear. Raised piers follow steep banks.
// The product and ore readings stay at the player's exact map coordinate.
func (b *surfaceDistrict) foundation(c *descentChart, p *parcelAddress, plots [9]globePoint) bool {
	origin := p.cell.coordinates()
	for _, at := range plots {
		if r, az := at.fix(origin, c.Radius); r < 3040 {
			origin = at.offsetMeters(3040*math.Sin(az), 3040*math.Cos(az), c.Radius)
		}
	}
	best := math.Inf(1)
	const radius = buildingRadius
	const golden = 2.399963229728653
	var sample [8]globePoint
	for k := 0; k < 12 || k < 256+6*len(b.lots) && math.IsInf(best, 1); k++ {
		at := origin
		if k > 0 {
			u, v := math.Sincos(float64(k) * golden)
			n := 39 * math.Sqrt(float64(k))
			at = origin.offsetMeters(n*u, n*v, c.Radius)
		}
		pos := at.up().mul(c.Radius)
		interferes := func() bool {
			for _, at := range plots {
				d := pos.sub(at.up().mul(c.Radius))
				if d.dot(d) < 2950*2950 {
					return true
				}
			}
			for _, a := range c.Sites {
				d := pos.sub(a.At.up().mul(c.Radius))
				if d.dot(d) < 162*162 {
					return true
				}
			}
			for _, a := range c.Samples {
				d := pos.sub(a.At.up().mul(c.Radius))
				if d.dot(d) < 71*71 {
					return true
				}
			}
			for i := range b.lots {
				d := pos.sub(b.lots[i].center)
				if d.dot(d) < 40*40 {
					return true
				}
			}
			return false
		}
		if interferes() {
			continue
		}
		_, level, _ := c.floor(at)
		hi, lo := level, level
		land, water := c.reliefWater(pos)
		lake := c.liquid() && water > land+.3
		for j := range sample {
			u, v := math.Sincos(float64(j) * math.Pi / 4)
			sample[j] = at.offsetMeters(radius*u, radius*v, c.Radius)
			_, h, _ := c.floor(sample[j])
			hi = max(hi, h)
			lo = min(lo, h)
		}
		// A tree or outcrop can stand higher than all nine ground probes.
		c.obstacles(at, radius+21, func(f solidFeature) {
			d := pos.sub(f.At.up().mul(c.Radius))
			if d.dot(d) < (radius+f.Width)*(radius+f.Width) {
				hi = max(hi, f.H+f.Rise)
			}
		})
		// Reserve the footing before concrete arrives. Do not move a
		// legacy plot on each subsequent change of ownership or access.
		if f := c.Terminal; f != nil {
			p0 := f.local(c, at, hi-4)
			p1 := f.local(c, at, hi+buildingRise+165)
			if f.sweep(p0, p1, buildingRadius+flightSpan) < 1 {
				continue
			}
		}
		rank := hi - lo + .065*float64(k)
		if rank < best {
			best = rank
			p.site.H = hi + 1.64
			p.site.At = at
			p.site.Skirt = hi - lo + 3.8
			p.site.Afloat = lake
			if hi-lo < 1.5 {
				break
			}
		}
	}
	return !math.IsInf(best, 1)
}

// Visibility is recomputed even for stationary craft so a handover or a
// change of membership takes effect on the next station refresh. No route,
// operator, deposit or recipe is copied to the network description.
func (b *surfaceDistrict) visible(c *descentChart, who string, corp int64, e *nearFlight) []surfaceBuilding {
	if b == nil {
		return nil
	}
	var list []surfaceBuilding
	low := e != nil && e.world != nil && e.world.key() == c.key() && e.Height < 14000
	var pos axis3
	if low {
		pos = e.At.up().mul(c.Radius)
	}
	for i := range b.lots {
		lot := &b.lots[i]
		site := lot.site
		if (who == "" || who != lot.operator) && (corp == 0 || corp != lot.corporation) {
			delta := pos.sub(lot.center)
			if !low || delta.dot(delta) > 7500*7500 {
				continue
			}
			site.Pin = 0
			site.Estate = 0
			site.Mine = 0
		}
		list = append(list, site)
	}
	return list
}

func (c *descentChart) buildingRoofs(center axis3, reach float64, visit func(solidFeature)) {
	if c.parcels == nil {
		return
	}
	for i := range c.parcels.lots {
		lot := &c.parcels.lots[i]
		d := center.sub(lot.center)
		if d.dot(d) <= reach*reach {
			p := lot.site
			visit(solidFeature{p.At, 5, p.H, buildingRise, buildingRadius, uint32(i) + 1000})
		}
	}
}

// Defer only *new* geometry under a hovering ship. An operating plant
// changing hands cannot keep a stale personal waypoint alive.
func (c *descentChart) pendingRoof(old *descentChart, e *nearFlight) bool {
	if c.parcels == nil || c.parcels == old.parcels {
		return false
	}
	for i := range c.parcels.lots {
		lot := &c.parcels.lots[i]
		if e.Height > lot.site.H+buildingRise+flightSpan {
			continue
		}
		d := e.At.up().mul(c.Radius).sub(lot.center)
		if d.dot(d) > math.Pow(flightSpan+buildingRadius+2, 2) {
			continue
		}
		if old.parcels == nil || !slices.ContainsFunc(old.parcels.lots, func(f surveyBlock) bool {
			return f.site.At == lot.site.At && f.site.H >= lot.site.H
		}) {
			return true
		}
	}
	return false
}
