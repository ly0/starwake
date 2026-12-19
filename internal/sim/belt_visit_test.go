package sim

import (
	"math"
	"testing"
)

func TestSettledGridsAndBelts(t *testing.T) {
	w := New()
	ports, fields, atRisk, grids := 0, 0, 0, 0
	closest := math.Inf(1)
	for id, a := range geo.Stars {
		home := &w.sectors[id]
		if home.objects == nil {
			home.init()
		}
		for i := range a.Ways {
			grids++
			z := home.arrival(i)
			if i > 0 {
				home.outer[i-1] = nil
			}
			registered := false
			for _, q := range a.Belts {
				if q[0] == i {
					registered = true
				}
			}
			if z.port.Kind == "station" {
				ports++
			}
			rocks := 0
			for key, e := range z.objects {
				if e.ID == "" || e.ID != key {
					t.Fatal("incorrect registration", id, i, key, e)
				}
				if e.Kind == "pirate" && (z.port.Kind == "station" || a.Security >= .5) {
					t.Fatal("outlaw resident", id, i, key)
				}
				if e.Kind == "asteroid" {
					if !registered || z.port.Kind == "station" || z.gate.Kind == "gate" {
						t.Fatal("rock at wrong address", id, i, e)
					}
					rocks++
					if id == 0 && (i == 14 || i == 30) && e.Variant == ore || id == 0 && i == 14 && e.Variant == ice {
						t.Logf("%s variant=%d hp=%d (%.9f,%.9f,%.9f)", e.ID, e.Variant, e.HP, e.X, e.Y, e.Z)
					}
					for k, u := range a.Ways {
						if u[5] == 0 {
							continue
						}
						v := a.Ways[i]
						// Exact absolute coordinates including both local offsets.
						port := Entity{X: firstPierX, Y: firstPierY}
						h := harbourAt(id, k)
						if h.pattern >= 0 {
							h.place(&port, geo.Anchorages[h.pattern][0])
						}
						port.X += float64(u[0] - v[0])
						port.Y += float64(u[1] - v[1])
						port.Z += float64(u[6] - v[6])
						closest = min(closest, distance(&port, e))
					}
				}
			}
			if registered {
				fields++
				if a.Security >= .5 && a.Security < .9 {
					atRisk++
				}
				if rocks != beltRocks || z.field == nil {
					t.Fatal("missing belt", id, i, rocks)
				}
			} else if len(z.rocks) != 0 || z.field != nil {
				t.Fatal("unregistered stock", id, i)
			}
		}
	}
	if ports != 15206 || fields != 14108 || closest < 100000 || atRisk == 0 {
		t.Fatal(ports, fields, closest, atRisk)
	}
	t.Logf("%d grids; %d stations; %d belts; %d protected belts with occasional encounters; nearest station to any deposit %.3f km", grids, ports, fields, atRisk, closest)
}

func TestBeltVisitors(t *testing.T) {
	w := New()
	var checked [10]bool
	for id, star := range geo.Stars {
		tier := int(math.Round(star.Security * 10))
		if tier < 5 || checked[tier] {
			continue
		}
		checked[tier] = true
		home := &w.sectors[id]
		if home.objects == nil {
			home.init()
		}
		z := home.arrival(2)
		actor := &pilot{}
		actor.ID = "demo"
		actor.ship = z.rocks[1].Entity
		z.pilots = []*pilot{actor}
		for i := uint64(0); i < 900; i++ {
			z.traceMiners(i)
		}
		if z.crew[0].HP != 0 || z.field.encounter.next != 0 {
			t.Fatal("idle observer caused a visit", tier)
		}
		actor.Action = "mine"
		actor.Sensors.Extracting = true
		z.traceMiners(900)
		eta := z.field.encounter.next
		if tier == 9 {
			z.traceMiners(2000)
			if eta != 0 || z.crew[0].ID != "" {
				t.Fatal("quiet system", tier)
			}
			continue
		}
		if eta < 1000 || eta > 1350 {
			t.Fatal(tier, eta)
		}
		z.traceMiners(eta - 1)
		if z.crew[0].HP != 0 {
			t.Fatal("early visit")
		}
		z.traceMiners(eta)
		ship := &z.crew[0]
		key := ship.ID
		if ship.Kind != "pirate" || z.objects[key] != &ship.Entity || ship.Target != actor.ID || z.crew[2].Kind != "guard" {
			t.Fatal(tier, ship)
		}
		z.traceMiners(eta + 450)
		if z.objects[key] != nil || ship.ID != "" || z.field.encounter.next < eta+900 {
			t.Fatal("resident trespasser", tier)
		}
	}
	for tier := 5; tier <= 9; tier++ {
		if !checked[tier] {
			t.Fatal(tier)
		}
	}
}
