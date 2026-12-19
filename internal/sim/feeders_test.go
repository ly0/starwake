package sim

import (
	"encoding/json"
	"math"
	"testing"
)

// Deliberately reconstruct waypoints independently of orbitEpoch and
// current lenses. In particular, many originGates predate the first
// persistent midcourse address and must NOT be read for an old itinerary.
func controlGrid(id, i, revision int) (axis3, axis3) {
	s := &geo.Stars[id]
	w := s.Ways[i]
	if revision < 2 {
		for _, k := range s.FeederSurvey {
			if k == i {
				w = s.OriginGates[k]
			}
		}
	}
	p := axis3{float64(w[0]), float64(w[1]), float64(w[6])}
	if revision == 0 && i == 0 && s.FormerHub != nil {
		f := *s.FormerHub
		p = axis3{float64(f[0]), float64(f[1]), float64(f[2])}
	}
	anchor := radialAnchor(id, i)
	return p, p.add(offsetAtGrid(axis3{}, &anchor))
}
func TestFeederFixes(t *testing.T) {
	systems, sites, readings, unchanged := 0, 0, 0, 0
	for id, s := range geo.Stars {
		if len(s.FeederSurvey) == 0 {
			continue
		}
		systems++
		for _, i := range s.FeederSurvey {
			sites++
			if exitAt(id, i) < 0 || s.OriginGates[i][2] != 0 || s.Ways[i][2] <= 0 {
				t.Fatal("not a deep to orbital move", id, i)
			}
			for k := range s.Ways {
				if k == i {
					continue
				}
				a, b := min(i, k), max(i, k)
				for revision := 0; revision < 3; revision++ {
					if revision == 1 && (a != 0 || s.FormerHub == nil) {
						continue
					}
					p, x := controlGrid(id, a, revision)
					q, y := controlGrid(id, b, revision)
					au := math.Hypot(math.Hypot(p.x/kmAU-q.x/kmAU, p.y/kmAU-q.y/kmAU), p.z/kmAU-q.z/kmAU)
					for hull, speed := range geo.WarpSpeed {
						frames := driveTicks(au, hull)
						if frames >= 1024 {
							t.Fatal("too many ticks", frames)
						}
						if revision == 2 && exitAt(id, a) >= 0 && exitAt(id, b) >= 0 && s.Ways[a][2] != 0 && s.Ways[a][2] == s.Ways[b][2] {
							speed = min(speed, au/1.92)
						}
						for _, tick := range []int{1, frames / 2, frames - 1} {
							expected := driveFraction(au, float64(frames)*.2, speed, float64(tick)/float64(frames))
							if tick*2 == frames {
								expected = .5
							}
							addr := encodeMidpoint(a, b, hull, tick, frames)
							if revision == 1 {
								addr += 63 * 64 * 8192
							}
							if revision == 2 {
								addr = flightMark(id, a, b, hull, tick, frames)
								if addr != flightMark(id, b, a, hull, frames-tick, frames) || ((addr&^fleetPage)-midBase)>>19 != b || ((addr-midBase)>>13)&63 != a {
									t.Fatal("noncanonical new address", id, a, b, addr)
								}
							}
							m, ok := readMidpoint(id, addr)
							if !ok || m.a != a || m.b != b || math.Abs(m.u-expected) > 1e-14 || m.point.sub((foldTrack{from: x, to: y}).at(expected)).length() > 1e-5 {
								t.Fatal("restored wrong flight", id, a, b, revision, hull, tick, addr, m)
							}
							readings++
						}
					}
				}
			}
		}
		// An arbitrary reversed address remains illegal on untouched routes.
		if _, ok := readMidpoint(id, midBase+64*8192); ok {
			t.Fatal("unrelated route alias")
		}
		for _, w := range s.Gates {
			if _, wasMoved := s.OriginGates[w]; !wasMoved || relocatedGate(id, w) {
				continue
			}
			_, p := controlGrid(id, 1, 0)
			_, q := controlGrid(id, w, 0)
			mark := encodeMidpoint(1, w, 0, 5, 10)
			if m, ok := readMidpoint(id, mark); !ok || m.point.sub((foldTrack{from: p, to: q}).at(.5)).length() > 1e-5 {
				t.Fatal("earlier optics used by itinerary", id, w)
			}
			unchanged++
		}
	}
	if systems != 484 || sites != 623 || unchanged == 0 {
		t.Fatal(systems, sites, unchanged)
	}
	t.Log("feeders", sites, "systems", systems, "fixes", readings, "older optical epochs", unchanged)
}
func TestFeederPassages(t *testing.T) {
	reloaded, changed, twins := 0, 0, 0
	for id, s := range geo.Stars {
		for _, way := range s.FeederSurvey {
			for revision := 0; revision < 3; revision++ {
				if s.FormerHub == nil && revision == 1 {
					continue
				}
				p, _ := controlGrid(id, 0, revision)
				q, _ := controlGrid(id, way, revision)
				au := p.sub(q).length() / kmAU
				debit := driveSpec(0).cost(int64(math.Round(au * kmAU)))
				if debit > 100 {
					t.Fatal("unreachable feeder", id, way, debit)
				}
				leg := travelLeg{From: id, To: id + SectorCount*way, At: 1234000, AU: au, CurrentHub: s.FormerHub != nil && revision > 0, CurrentGate: revision == 2, Meter: foldMeter{Version: 1, Spent: debit, Reserve: 100 - debit, Arrival: 100}}
				seal := outerPass
				if revision == 2 {
					seal = orbitalPass
				}
				ledger := travelBook{Folds: 1, AU: au, Seen: []uint16{uint16(id)}, Started: leg.At, Legs: []travelLeg{leg}, LongFold: &leg}
				ledger.First[seal] = &leg
				data, err := json.Marshal(ledger)
				if err != nil {
					t.Fatal(err)
				}
				var restored travelBook
				if json.Unmarshal(data, &restored) != nil || !restored.valid() || restored.Legs[0].seal() != seal || restored.Legs[0] != leg {
					t.Fatal("reload", id, way, revision, string(data))
				}
				reloaded++
				wrong := leg
				wrong.CurrentGate = !leg.CurrentGate
				if restored.validLeg(wrong) {
					t.Fatal("wrong gate epoch", id, way)
				}
				wrong = leg
				wrong.Meter.Spent++
				if restored.validLeg(wrong) {
					t.Fatal("wrong capacitor debit", id, way)
				}
				if revision < 2 && debit != foldCost(id, 0, way, 0) {
					changed++
				}
			}
			var p pilot
			var a, b, c sector
			a.info.ID, b.info.ID = id, id
			b.info.Orbit = way
			c.info.ID = exitAt(id, way)
			c.info.Orbit = gateGrid(c.info.ID, id)
			p.recordPassage(&a, &b, 1500)
			p.recordPassage(&b, &c, 1600)
			p.recordPassage(&c, &b, 1700)
			if !p.Travel.valid() || p.Travel.First[orbitalPass] == nil || p.Travel.First[localCrossing] == nil {
				t.Fatal("new itinerary", id, way)
			}
			for _, leg := range p.Travel.Legs {
				if !leg.CurrentGate {
					t.Fatal("omitted arrival or departure", id, way)
				}
			}
			for _, other := range s.Gates {
				if other == way || s.Ways[other][2] != s.Ways[way][2] {
					continue
				}
				before := travelLeg{From: id + SectorCount*way, To: id + SectorCount*other}
				if before.seal() != -1 {
					t.Fatal("retroactive twin seal", id, way, other)
				}
				before.CurrentGate = true
				if before.seal() != twinPass {
					t.Fatal("twin pass", id, way, other)
				}
				twins++
			}
		}
	}
	if reloaded < 1246 || changed == 0 || twins < 210 {
		t.Fatal(reloaded, changed, twins)
	}
	t.Log("restored", reloaded, "changed charge", changed, "twin endpoints", twins)
}
