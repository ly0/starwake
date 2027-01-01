package sim

import (
	"fmt"
	"unicode/utf8"
)

// A ruined port is a landmark for the existing free escrow lots. It is
// not a second inventory, a survey wreck or a station with docking rights.
// The retired yard number is never reused, even after rebuilding on the pad.
type portRuin struct {
	Title  string     `json:"title"`
	Realm  int        `json:"realm"`
	Way    int        `json:"way"`
	Item   int        `json:"item"`
	Planet int        `json:"planet,omitempty"`
	Pad    [3]float64 `json:"pad"`
	Face   heading    `json:"face,omitzero"`
	Drop   int64      `json:"drop"`
}

func ruinID(id int64) string { return fmt.Sprintf("ruin-%x", id) }

func (r portRuin) valid() bool {
	if !validSector(r.Realm) || !validPosition(r.Realm, r.Way) || !fitsChart(r.Realm, r.Way, r.Pad[0], r.Pad[1], r.Pad[2]) ||
		r.Drop < 1 || r.Drop > 1<<52 || r.Title == "" || utf8.RuneCountInString(r.Title) > 30 ||
		(r.Face != (heading{}) && (!r.Face.valid() || r.Face[1] != 0 || r.Face[0]%100 != 0)) {
		return false
	}
	x := stead{Item: r.Item, Realm: r.Realm, Way: r.Way, Planet: r.Planet, Pad: r.Pad}
	return x.citadelSize() > 0
}

func (b safetyLot) matchesRuin(l *ledger) bool {
	// Legacy and non-port drops have no plotted wreck.
	if b.Ruin == 0 {
		return true
	}
	r, ok := l.Ruins[b.Ruin]
	return ok && b.Free && r.Drop == b.Drop && r.Realm == b.Realm && r.Way == b.Way && r.Title == b.Title
}

// Like gates and helm readouts, the range is a three-dimensional hull
// clearance in km. A location shared by two ruins is never a ticket to
// the other one's hold. Re-evaluate on both preview and signed commit.
const ruinLootKM = 2.5

func (z *sector) portWreck(e *Entity) bool {
	if e == nil || e.Kind != "wreck" {
		return false
	}
	for _, r := range z.ruins {
		if r == e {
			return true
		}
	}
	return false
}

func (t *workTx) nearRuin(b safetyLot) bool {
	p, z := t.p, t.z
	e := z.ruins[b.Ruin]
	return !p.Docked && p.Action != "slip" && !p.crossing() &&
		e != nil && z.objects[e.ID] == e && b.matchesRuin(&t.h.ledger) &&
		distance(&p.ship, e) <= ruinLootKM+1e-9
}

func (t *workTx) canSeeLot(b safetyLot) bool {
	if !b.Free {
		return b.entitled(t.h, t.p.ID)
	}
	return b.Drop+wreckLifetime > t.now && t.z.realm() == b.Realm && t.z.info.Orbit == b.Way &&
		(b.Ruin == 0 || t.nearRuin(b))
}

// A per-item preview, not a reservation. The ordinary signed yardRelease
// quote still checks quantity, location, expiry and the destination hold.
func (v *yardDetails) planRuinLoad(p *pilot, b safetyLot) {
	if !b.Free || b.Ruin == 0 || len(b.Sealed) == 0 {
		return
	}
	if v.RuinRoom == nil {
		v.RuinRoom = map[int]int{}
	}
	used := p.holdLitres(p.Load)
	free := p.room()*1000 + (1000-used%1000)%1000
	for id := range b.Sealed {
		a := product(id)
		capacity, n := free, p.Load[id]
		if p.Active == 5 && isBulk(a) {
			capacity, n = towLimit*1000-p.Truss.litres(), p.Truss[id]
		}
		space := maxDeposit - n
		if a.Volume > 0 {
			space = min(space, capacity/a.Volume)
		}
		v.RuinRoom[id] = max(0, space)
	}
}

// Called only for combat destruction under the sector and exchange locks.
// The wreck must be in the very same published scene as its loss receipt.
func (h *clearingHouse) leaveRuin(x *stead, now int64) string {
	if !x.built(now) || x.citadelSize() == 0 {
		return ""
	}
	if h.Ruins == nil {
		h.Ruins = make(map[int64]portRuin)
	}
	h.Ruins[x.ID] = portRuin{Title: x.Title, Realm: x.Realm, Way: x.Way, Item: x.Item, Planet: x.Planet, Pad: x.Pad, Face: x.installedFace(), Drop: now}
	return ruinID(x.ID)
}

// Inactive grids do not tick. Age the shared record independently of
// observers, without opening a grid or touching the protected deliveries.
func (h *clearingHouse) expireRuins(now int64) {
	expired := false
	for id, r := range h.Ruins {
		if r.Drop+wreckLifetime <= now {
			delete(h.Ruins, id)
			expired = true
		}
	}
	if expired {
		for k, b := range h.Safety {
			if b.Ruin != 0 && b.Free && b.Drop+wreckLifetime <= now {
				delete(h.Safety, k)
			}
		}
	}
}

func (z *sector) syncRuins(h *clearingHouse, now int64) {
	if len(h.Ruins) == 0 && len(z.ruins) == 0 || !dockGrid(z.info.Orbit) {
		return
	}
	for id, e := range z.ruins {
		if r, ok := h.Ruins[id]; !ok || r.Drop+wreckLifetime <= now {
			delete(z.objects, e.ID)
			delete(z.ruins, id)
			for _, p := range z.pilots {
				p.cease(e.ID)
			}
			z.fresh = true
		}
	}
	var stocked map[int64]bool
	for id, r := range h.Ruins {
		if r.Realm != z.realm() || r.Way != z.info.Orbit || r.Drop+wreckLifetime <= now {
			continue
		}
		e := z.ruins[id]
		if e == nil {
			if z.ruins == nil {
				z.ruins = make(map[int64]*Entity)
			}
			e = &Entity{ID: ruinID(id), Kind: "wreck", Variant: r.Item, Name: "废墟 · " + r.Title,
				X: r.Pad[0], Y: r.Pad[1], Z: r.Pad[2], Face: r.Face, RimM: installationRadius(r.Item), Immortal: true}
			z.ruins[id], z.objects[e.ID] = e, e
			z.fresh = true
		}
		e.Lifetime = int(r.Drop + wreckLifetime - now)
		// Scan the shared escrow once even when the fleet destroyed several
		// structures on this grid. Remote grids skip the scan entirely.
		if stocked == nil {
			stocked = make(map[int64]bool)
			for _, b := range h.Safety {
				if b.Ruin != 0 && b.Free && b.Realm == r.Realm && b.Way == r.Way {
					stocked[b.Ruin] = true
				}
			}
		}
		badge := "已拾空"
		if stocked[id] {
			badge = "有物资"
		}
		if e.Badge != badge {
			e.Badge = badge
			z.fresh = true
		}
	}
}
