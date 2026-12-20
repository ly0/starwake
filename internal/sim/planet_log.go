package sim

import (
	"fmt"
	"maps"
	"math/bits"
	"slices"
)

// The book belongs to the pilot, not the ship. A bit is a signed-off
// survey, a second bit is the separate, one-shot physical handover. Thus
// a full hold, interrupted link or a repeated request cannot create cargo.
type fieldReport struct {
	First    int64      `json:"first,omitempty"`
	Last     int64      `json:"last,omitempty"`
	Ports    uint8      `json:"ports,omitempty"`
	Visits   int        `json:"visits,omitempty"`
	Field    globePoint `json:"field,omitzero"`
	FieldSet bool       `json:"fieldSet,omitempty"`
	Seen     uint16     `json:"seen,omitempty"` // five orbital + five geology + six living
	Handed   uint16     `json:"handed,omitempty"`
}
type flightSave struct {
	Key    int        `json:"key"`
	At     globePoint `json:"at"`
	Height float64    `json:"height"`
	Yaw    float64    `json:"yaw"`
	Landed bool       `json:"landed,omitempty"`
	Target int        `json:"target"`
	Mark   globePoint `json:"mark,omitzero"`
	Heat   float64    `json:"heat,omitempty"`
}
type surveyAtlas struct {
	Entries map[int]fieldReport `json:"entries,omitempty"`
	Flying  *flightSave         `json:"flying,omitempty"`
}
type cargoSample struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Units int    `json:"units"`
}

func (c *descentChart) key() int { return c.Realm*tokenMod + c.Body }
func surveyOffer(i int, c *descentChart) int {
	if i < 5 {
		return 1450 + 250*i
	}
	if i >= 10 {
		return 3100 + 550*(i-10)
	}
	return 0
}
func (c *descentChart) tray() (a [5]cargoSample) {
	if !c.solid() {
		return
	}
	// A physical sample uses the local industry catalog. No command
	// centre or remotely accessible customs office is implied by a moon.
	for i, x := range harbors.RawSet[climateKey[c.Terrain]-1] {
		id := byBranch["raw"][x]
		a[i] = cargoSample{id, product(id).Name, 75 + int(c.seed(400+i)*180)}
	}
	return
}
func (c *descentChart) grants() (out [16]int) {
	for i := range out {
		out[i] = surveyOffer(i, c)
	}
	return
}
func (c *descentChart) surveySet() uint16 {
	if !c.solid() {
		return 31
	}
	result := uint16(1023)
	return result | c.speciesSet()<<10
}
func (p *pilot) packField() *surveyAtlas {
	if p.nearFlight == nil && len(p.atlas) == 0 {
		return nil
	}
	b := &surveyAtlas{Entries: maps.Clone(p.atlas)}
	if e := p.nearFlight; e != nil {
		b.Flying = &flightSave{Key: e.world.key(), At: e.At, Height: e.Height, Yaw: e.Yaw, Landed: e.Phase == "ground", Target: e.Target, Mark: e.Mark, Heat: e.Heat}
	}
	return b
}
func atlasChart(k int) *descentChart {
	if k <= 0 {
		return nil
	}
	b, ok := bodyAt(k/tokenMod, k%tokenMod)
	if !ok {
		return nil
	}
	return airChart(b)
}
func (b *surveyAtlas) valid() bool {
	if b == nil {
		return true
	}
	for k, v := range b.Entries {
		c := atlasChart(k)
		if c == nil || v.Ports > 7 || v.First <= 0 || v.Last < v.First || v.Last > 1<<52 || v.Visits < 0 || !v.Field.good() || v.Seen&^c.surveySet() != 0 || v.Handed&^v.Seen != 0 {
			return false
		}
		if (!c.solid() && (v.FieldSet || v.Visits != 0 || v.Ports != 0)) || (v.Visits == 0 && (v.Ports != 0 || v.FieldSet)) {
			return false
		}
	}
	if v := b.Flying; v != nil {
		if _, ok := b.Entries[v.Key]; !ok || !v.At.good() || !v.Mark.good() || !(v.Heat >= 0 && v.Heat <= 100) || !(v.Yaw >= -3.142 && v.Yaw <= 3.142) || v.Target < 0 || v.Target > markSlot {
			return false
		}
		c := atlasChart(v.Key)
		if !(v.Height >= -5000 && v.Height <= c.Start+4) || v.Landed && !c.solid() {
			return false
		}
	}
	return true
}

func (p *pilot) addField(e *nearFlight, v fieldReport, now int64) {
	if p.atlas == nil {
		p.atlas = make(map[int]fieldReport)
	}
	if v.First == 0 {
		v.First = max(1, now)
	}
	v.Last = max(now, v.First, v.Last)
	p.atlas[e.world.key()] = v
	p.fresh = true
}

func (p *pilot) landRecord(e *nearFlight, now int64) {
	v := p.atlas[e.world.key()]
	if e.Surface.Site >= 0 {
		v.Ports |= 1 << e.Surface.Site
	} else {
		v.Field = e.At
		v.FieldSet = true
	}
	v.Visits = min(v.Visits+1, 100000000)
	p.addField(e, v, now)
}

// Transfer only on a successful rendezvous, never on hit or disconnect.
func (p *pilot) deliverField(e *nearFlight, now int64) {
	c := e.world
	v := p.atlas[c.key()]
	n, fees := 0, 0
	tray := c.tray()
	due := v.Seen &^ v.Handed
	for i := 0; i < 16; i++ {
		mask := uint16(1) << i
		if due&mask == 0 {
			continue
		}
		if i >= 5 && i < 10 {
			item := tray[i-5]
			if !p.rewardCargo(item.ID, item.Units) {
				continue
			}
			n++
		} else {
			fee := surveyOffer(i, c)
			if p.Credits+fees > maxBalance-fee {
				continue
			}
			fees += fee
		}
		v.Handed |= mask
	}
	if fees != 0 {
		p.Credits += fees
		p.write(now, "近地勘测 · "+c.Name, fees)
		p.dirty()
	}
	if fees != 0 || n != 0 {
		p.notice(fmt.Sprintf("考察交接 · %s · %d CR · 样品 %d 份", c.Name, fees, n))
	}
	if v.Seen != v.Handed {
		p.notice("货舱或账户已满 · 未结算项目保留在当地，下次返舰时交接")
	}
	p.addField(e, v, now)
}

// A paged list permits large exploration histories without including them
// in every 5 Hz flight packet. Titles come only from the pilot's own log.
func (p *pilot) fieldDirectory(page int) any {
	type row struct {
		Key     int    `json:"key"`
		Name    string `json:"name"`
		Realm   int    `json:"realm"`
		Body    int    `json:"body"`
		Terrain int    `json:"terrain"`
		Total   int    `json:"total"`
		fieldReport
	}
	keys := make([]int, 0, len(p.atlas))
	total, visits := 0, 0
	for k, x := range p.atlas {
		keys = append(keys, k)
		total += bits.OnesCount16(x.Seen)
		visits += x.Visits
	}
	slices.SortFunc(keys, func(a, b int) int {
		if t, u := p.atlas[a].Last, p.atlas[b].Last; t != u {
			if t > u {
				return -1
			}
			return 1
		}
		return a - b
	})
	page = clamp(page, 0, max(0, (len(keys)-1)/15))
	rows := []row{}
	for _, key := range keys[page*15 : min(len(keys), page*15+15)] {
		if c := atlasChart(key); c != nil {
			rows = append(rows, row{key, c.Name, c.Realm, c.Body, c.Terrain, bits.OnesCount16(c.surveySet()), p.atlas[key]})
		}
	}
	return map[string]any{"type": "fieldDirectory", "page": page, "count": len(keys), "total": total, "visits": visits, "rows": rows}
}

// Only the owner at this body's beacon needs the results. Never send
// the atlas, or the identity of a pilot who explored another world.
type fieldStamp struct {
	Way    int    `json:"way"`
	Visits int    `json:"visits,omitempty"`
	Ports  uint8  `json:"ports,omitempty"`
	Seen   uint16 `json:"seen,omitempty"`
	Handed uint16 `json:"handed,omitempty"`
}

func (p *pilot) currentFootprint() fieldStamp {
	if p.nearFlight != nil || p.grid == nil || len(p.atlas) == 0 || p.Docked {
		return fieldStamp{}
	}
	way := p.grid.info.Orbit
	if b, ok := bodyOrbit(p.sector, way); ok && b.Index > 0 {
		v := p.atlas[b.Realm*tokenMod+b.Index]
		if v.Visits > 0 || v.Seen != 0 {
			return fieldStamp{way, v.Visits, v.Ports, v.Seen, v.Handed}
		}
	}
	return fieldStamp{}
}
