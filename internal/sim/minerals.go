package sim

import (
	"fmt"
	"math"
)

const (
	ordinaryRocks = 3
	beltRocks     = 12
	bargeCapacity = 24
	collectionKM  = 2.0
)

// Each occupied belt has one stock of ore and one local mining tender.
// The tender works only the extended seam and delivers to the local
// survey gantry. Cargo disappears into the gantry's industrial demand,
// never into any player's inventory or a remote station's order book.
type mineralField struct {
	encounter beltVisit
	last      orePulse
	primary   int
	work      int // index in rocks; rotate after each load
}

func (z *sector) prepareField() {
	z.field = nil
	for _, entry := range geo.Stars[z.info.ID].Belts {
		if entry[0] == z.info.Orbit {
			z.field = &mineralField{primary: entry[1], work: ordinaryRocks}
			z.rocks = make([]deposit, beltRocks)
			return
		}
	}
	z.rocks = nil
}

func (z *sector) seedField() {
	f := z.field
	star := &geo.Stars[z.info.ID]
	w := star.Ways[z.info.Orbit]
	// Align a tilted arc of outcrops with the planet's heliocentric
	// longitude. Search adjacent radii and bearings when the gantry or
	// a neighbouring outcrop interrupts the arc. All landings are clear of ore.
	az := math.Atan2(float64(w[1]), float64(w[0]))
	phase := float64(w[2])*0.39 + float64(w[3])*1.12 + float64(f.primary)*1.57
	clear := func(e *Entity, count int) bool {
		if distance(e, &z.port) < 7.1 || distance(e, &z.gate) < 5.3 {
			return false
		}
		for k := 0; k < count; k++ {
			if distance(e, &z.rocks[k].Entity) < 5.6 {
				return false
			}
		}
		return true
	}
	for j := range z.rocks {
		outcrop := j
		kind := f.primary
		if j == 1 || j == 2 {
			kind = (f.primary + j) % 3
			if f.primary == iridium {
				kind = j - 1
			}
		} else if j >= ordinaryRocks && j%3 == 2 {
			kind = (j/3 + 1) % 3
		}
		capacity := 220 + 40*((j+2*w[2]+w[3])%5)
		if kind == f.primary {
			capacity *= 3
		}
		if j < ordinaryRocks {
			// The first three seams belong to independent pilots. The tender
			// extracts from the industrial seams only.
			capacity = 800 + 200*j
			if z.info.Orbit == 2 {
				capacity *= 3
			} else if j == 0 && w[3] != 0 {
				capacity *= 2
			}
		}
		e := &z.rocks[j].Entity
		*e = Entity{
			ID:   z.localID(fmt.Sprintf("a%d", j+1)),
			Kind: "asteroid", Name: fmt.Sprintf("%s · %02d", codex.Goods[kind].Name, j+1),
			Variant: kind, MaxHP: capacity, HP: capacity,
		}
		for pass := 0; pass < 96; pass++ {
			// With five radii, one trial per bearing will usually do.
			r := [...]float64{24.5, 30.9, 18.1, 27.6, 21.2}[pass%5]
			r += 1.13 * math.Sin(phase+float64(j)*1.57)
			a := az + 0.288*(float64(outcrop)-5.5) + 0.021*math.Cos(phase+float64(j))
			if pass >= 5 {
				a += .126 * float64((pass/5+1)/2) * float64(1-2*((pass/5)%2))
			}
			e.X, e.Y = r*math.Cos(a), r*math.Sin(a)
			e.Z = (.22+.047*math.Sin(phase))*r*math.Sin(a-az+phase) + .79*math.Cos(phase+float64(j)*2.11)
			if clear(e, j) {
				break
			}
			if pass == 95 {
				panic(fmt.Sprintf("no deposit clearance %d/%d/%d", z.info.ID, z.info.Orbit, j))
			}
		}
		z.objects[e.ID] = e
	}
	barge := &z.crew[3]
	barge.Variant = 2 // industrial tender, separate from convoy traders
	barge.Name = [...]string{"采砂驳 · 流萤", "采掘驳 · 赤岩", "银霜采掘驳", "采掘驳 · 夜航"}[f.primary]
	barge.X, barge.Y, barge.Z = z.port.X+1.7, z.port.Y-1.5, 1.1
	barge.home = barge.Entity
}

// Called under the grid lock after a real three-dimensional range check.
// A depleted vein leaves the shared scene until it regenerates.
func (z *sector) extract(e *Entity, units int) int {
	if e == nil || e.Kind != "asteroid" || e.HP <= 0 || units <= 0 || moonLot(e) != 0 {
		return 0
	}
	if hasOre(z.info.Orbit) {
		h := &z.world.hub
		h.Lock()
		defer h.Unlock()
		s := h.stage(z.realm(), z.info.Orbit)
		now := z.world.now()
		if !s.live(now) || s.ID != z.pocketID {
			return 0
		}
		for j := range z.rocks {
			if &z.rocks[j].Entity == e {
				if j >= len(s.Hearts) {
					return 0
				}
				n := min(units, e.HP, s.Hearts[j])
				e.HP -= n
				s.Hearts[j] -= n
				s.Ore -= n
				if s.Ore == 0 && farKind(s.Way) != prismField {
					s.deplete(now)
				}
				h.setSite(s)
				return n
			}
		}
		return 0
	}
	taken := min(units, e.HP)
	e.HP -= taken
	if e.HP == 0 {
		for i := range z.rocks {
			if &z.rocks[i].Entity == e {
				z.rocks[i].refill = 90
				break
			}
		}
	}
	return taken
}

// Units carries the public load. The tender has no Offer and cannot trade.
// The tender works after players. A ship can take the last unit while it
// travels. Recheck depletion before each move and each extraction.
func (z *sector) mineField(a *npc) {
	f := z.field
	if a.Units >= bargeCapacity || a.Target == z.port.ID {
		a.Action, a.Target = "approach", z.port.ID
		if _, ok := z.guideBerth(&a.helm, &a.Entity, &z.port, npcDrive(2, 1650), 1.35); ok {
			a.Units = 0
			f.work++
			a.Action, a.Target = "idle", ""
			a.cooldown = 10
		}
		return
	}
	if a.Target == "" && a.cooldown > 0 {
		return
	}
	for tries := 0; tries < len(z.rocks)-ordinaryRocks; tries++ {
		if f.work >= len(z.rocks) {
			f.work = ordinaryRocks
		}
		r := &z.rocks[f.work]
		if r.HP == 0 || r.Variant != f.primary {
			f.work++
			continue
		}
		a.Action, a.Target = "approach", r.ID
		if _, ok := z.guideBerth(&a.helm, &a.Entity, &r.Entity, npcDrive(2, 1650), collectionKM); ok {
			a.Action = "mine"
			if a.cooldown == 0 {
				a.Units += z.extract(&r.Entity, min(3, bargeCapacity-a.Units))
				f.last = orePulse{Ship: a.ID, Rock: r.ID, At: z.world.frame}
				a.cooldown = miningPeriod
				if r.HP == 0 || a.Units >= bargeCapacity {
					a.Action, a.Target = "approach", z.port.ID
				}
			}
		}
		return
	}
	// Work resumes on regrowth even if every industrial vein was emptied.
	if a.Units > 0 {
		a.Action, a.Target = "approach", z.port.ID
	} else {
		a.Action, a.Target = "idle", ""
	}
}
