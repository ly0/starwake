package sim

import "sync"

// The far mouth is a signature only after transit, or when an armed
// connection passes a late-life exposure check. Sampling slots by timestamp
// allows for long periods with no clients and avoids a roll on every scan.
func (x tunnel) visibleSide(now int64) bool {
	if x.remaining(now) <= 0 {
		return false
	}
	if x.Revealed {
		return true
	}
	if x.Awakened == 0 {
		return false
	}
	start := max(x.Awakened, x.Until-15*3600)
	if now <= start {
		return false
	}
	// The five-minute cadence and probability are local tuning. A series of
	// 24 independent 18% checks gives about a 99% chance within two hours.
	for i := 1; i <= int((now-start)/300); i++ {
		if riftMix(int(x.ID)^x.Lane, 37700+i)%100 < 18 {
			return true
		}
	}
	return false
}
func resourceSite(way int) bool {
	k := farKind(way)
	return k == nebula || k == outcrop || k == frostField
}
func (h *clearingHouse) alertSite(realm, to int, now int64) {
	switch farKind(to) {
	case dispatchSite:
		s := h.stage(realm, to)
		if s.live(now) && s.Watch == 0 && s.occupied() {
			s.Watch = now
			h.setSite(s)
		}
	case aperture:
		if x, side := h.tunnelAt(realm, to, now); side == 0 && !x.Revealed && x.Awakened == 0 {
			x.Awakened = now
			h.Tunnels[x.Lane] = x
		}
	case nebula, outcrop, frostField:
		s := h.stage(realm, to)
		if s.live(now) && s.occupied() && s.Watch == 0 && s.guards(to) {
			s.Watch = now + 900 + int64(riftMix(int(s.ID), realm)%301)
			h.setSite(s)
		}
	}
}
func (z *sector) wakePassage(to int) {
	if farKind(to) != aperture && !resourceSite(to) && farKind(to) != dispatchSite {
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	h.alertSite(z.realm(), to, z.world.now())
}
func (s surveySite) defended(way int, now int64) bool {
	if !s.guards(way) {
		return false
	}
	switch farKind(way) {
	case nebula, outcrop, frostField:
		return s.Watch > 0 && now >= s.Watch
	}
	return true
}

// Only orbital research offices assay recovered cores. Each physical
// station keeps its own inventory. The graph stores the nearest buyer, not
// the nearest system's default berth.
type assayDesk struct {
	Port  int `json:"port"`
	Hops  int `json:"hops"`
	Price int `json:"price"`
}

func assayNetwork() [SectorCount]assayDesk {
	var desks [SectorCount]assayDesk
	var q []int
	for i, s := range geo.Stars {
		desks[i].Port = -1
		for j, b := range s.Ways {
			if b[5] == 6 {
				desks[i].Port = i + j*SectorCount
				q = append(q, i)
				break
			}
		}
	}
	for at := 0; at < len(q); at++ {
		v := q[at]
		for _, i := range geo.Stars[v].Links {
			if desks[i].Port < 0 {
				desks[i] = assayDesk{Port: desks[v].Port, Hops: desks[v].Hops + 1}
				q = append(q, i)
			}
		}
	}
	return desks
}

var assayOffices = sync.OnceValue(func() *[SectorCount]assayDesk { v := assayNetwork(); return &v })

func (t *workTx) coreQuote() {
	v, p := t.view, t.p
	v.Reclaim = 0
	if !t.z.separate() && validSector(p.sector) {
		d := assayOffices()[p.sector]
		if d.Port >= 0 {
			d.Price = t.item.Price
			v.Assay = &d
			if p.Docked && validPort(v.Port) && p.specialty() == 6 {
				d.Port, d.Hops = v.Port, 0
				v.Reclaim = d.Price
			}
		}
	}
}
