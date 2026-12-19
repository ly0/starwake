package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"slices"
	"testing"
)

func TestTravelCommitAndReload(t *testing.T) {
	w := New()
	p := join(t, w, "voyager", 0)
	q := join(t, w, "observer", 0)
	initial := w.Snapshot()[p.ID]
	if p.Travel != nil {
		t.Fatal("pre-populated history")
	}
	gate := gateGrid(0, 16)
	c := Command{Op: "transferOrbit", Origin: 1, Value: gate}
	w.Command(p.ID, c)
	steps(w, spoolTicks-2)
	w.Command(p.ID, Command{Op: "stop"})
	steps(w, 120)
	if p.Travel != nil {
		t.Fatal("cancelled transfer logged")
	}
	w.Command(p.ID, c)
	steps(w, spoolTicks+flightTime(0, 0, gate)-1)
	if p.Travel != nil {
		t.Fatal("pending fold logged early")
	}
	w.Tick(nil)
	one := p.Travel
	if one == nil || !one.valid() || one.Folds != 1 || one.Jumps != 0 || one.First[orbitalPass] == nil || one.First[localCrossing] != nil || !slices.Equal(one.Seen, []uint16{0}) {
		t.Fatalf("wrong fold %+v", one)
	}
	if math.Abs(one.AU*kmAU-1727292779) > .51 || one.LY != 0 || one.Legs[0].At <= 0 || one.Legs[0].From != 0 || one.Legs[0].To != gate*SectorCount {
		t.Fatal(one)
	}
	since := w.Freeze()
	activation := Command{Op: "jump", Origin: 1, Value: 16, Target: gateID(0, 16)}
	w.sectors[16].population = SectorLimit
	w.Command(p.ID, activation)
	steps(w, 40)
	w.sectors[16].population = 0
	if p.sector != 0 || p.Travel != one {
		t.Fatal("refused gate counted")
	}
	w.Command(p.ID, activation)
	steps(w, 40)
	two := p.Travel
	if two == nil || two == one || !two.valid() || two.Jumps != 1 || two.Folds != 1 || two.First[localCrossing] == nil || math.Abs(two.LY-.894) > .0005 || two.AU != one.AU || !slices.Equal(two.Seen, []uint16{0, 16}) {
		t.Fatal("bad crossing", two)
	}
	if q.Travel != nil || !one.valid() || one.Jumps != 0 || len(one.Seen) != 1 {
		t.Fatal("log leaked or mutated")
	}
	if two.Legs[0].To != 16+SectorCount*gateGrid(16, 0) || two.Legs[0].From != one.Legs[0].To {
		t.Fatal("wrong gate pair")
	}
	data, _ := since()
	var frozen profile
	if err := json.Unmarshal(data[p.ID], &frozen); err != nil || !reflect.DeepEqual(frozen.Career.Travel, one) {
		t.Fatal("frozen log changed", err)
	}
	saved := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(w.registry[p.ID].Travel, two) {
		t.Fatal("reload lost or double counted")
	}
	if err := w.Join("older", "older", 0, initial); err != nil || w.registry["older"].Travel != nil {
		t.Fatal("legacy profile", err)
	}
}

func TestTravelMoonAndRescue(t *testing.T) {
	w := New()
	p := join(t, w, "test", 0)
	transfer(t, w, p, 18)
	if p.Travel == nil || p.Travel.First[moonCall] == nil || math.Abs(p.Travel.AU*kmAU-179311) > .5 {
		t.Fatal(p.Travel)
	}
	p.Energy = 100
	transfer(t, w, p, 35)
	before := p.Travel
	if before.First[outerPass] == nil || before.LongFold.To != SectorCount*35 || before.Jumps != 0 || before.Folds != 2 {
		t.Fatal(before)
	}
	z := p.grid
	if !z.hitPilot(p, p.MaxHull+p.Shield+10, &z.crew[2].Entity) {
		t.Fatal("no rescue")
	}
	w.Tick(nil)
	if p.Travel != before || p.grid != z || !p.inCapsule() || p.Docked {
		t.Fatal("ejection credited as voyage")
	}
	z.hitPilot(p, 999, &z.crew[2].Entity)
	w.Tick(nil)
	if p.Travel != before || p.grid.info.Orbit != 0 || !p.Docked || p.PodDeaths != 1 {
		t.Fatal("rescue credited as voyage")
	}
}

func TestTravelSealsAndRetention(t *testing.T) {
	w := New()
	p := join(t, w, "sampler", 0)
	var stamp int64
	log := func(a, i, b, j int) {
		stamp += 500
		for _, id := range []int{a, b} {
			if w.sectors[id].objects == nil {
				w.sectors[id].init()
			}
		}
		p.recordPassage(w.sectors[a].arrival(i), w.sectors[b].arrival(j), stamp)
		if !p.Travel.valid() {
			t.Fatal(a, i, b, j, p.Travel)
		}
	}
	log(0, 0, 0, 18)
	log(0, 18, 0, 34)
	log(0, 0, 0, 35)
	log(160, 19, 160, 20)
	for _, a := range geo.Stars {
		for k, b := range a.Links {
			v := travelLeg{From: a.ID + a.Gates[k]*SectorCount, To: b + gateGrid(b, a.ID)*SectorCount}
			if p.Travel.First[v.seal()] == nil {
				log(a.ID, a.Gates[k], b, gateGrid(b, a.ID))
			}
		}
	}
	old := p.Travel
	for i, v := range old.First {
		if v == nil || v.seal() != i {
			t.Fatal("missing", i)
		}
	}
	for k := 0; k < recentPassages+4; k++ {
		log(0, 0, 0, 18)
	}
	now := p.Travel
	if len(now.Legs) != recentPassages || now.Legs[0].At != stamp || now.First != old.First || now.LongJump != old.LongJump || now.LongFold != old.LongFold || !old.valid() {
		t.Fatal("retention policy")
	}
	for _, bad := range []func(*travelBook){
		func(v *travelBook) { v.Seen = []uint16{0, 0} },
		func(v *travelBook) { v.Seen = []uint16{0, SectorCount} },
		func(v *travelBook) { v.Legs = nil },
		func(v *travelBook) { v.LongJump = nil },
		func(v *travelBook) { v.First[twinPass] = v.First[regionCrossing] },
		func(v *travelBook) { v.AU = math.NaN() },
		func(v *travelBook) { v.Legs[0].To = -1 },
		func(v *travelBook) { v.Legs[0].From = SectorCount * 48 },
		func(v *travelBook) { v.Legs[0].LY = 0.001 },
		func(v *travelBook) { v.Legs[0].AU += 1e-7 },
		func(v *travelBook) { v.Legs[0].To = 16 + gateGrid(16, 0)*SectorCount },
		func(v *travelBook) { v.Legs[0].Hull = vehicleCount },
		func(v *travelBook) { v.Folds = 0; v.AU = 0; v.LongFold = nil },
	} {
		modified := *now
		modified.Legs = slices.Clone(now.Legs)
		bad(&modified)
		if modified.valid() {
			t.Fatal("malformed history accepted", modified)
		}
	}
}

func TestTravelAllJumpsAndDistances(t *testing.T) {
	var jumps, folds int
	for _, a := range geo.Stars {
		for n, b := range a.Links {
			way := a.Gates[n]
			j := gateGrid(b, a.ID)
			v := travelLeg{From: a.ID + way*SectorCount, To: b + j*SectorCount, LY: heliocentric(a.ID, b).length() / lightYearKM}
			t1 := travelBook{Seen: includeSystem([]uint16{uint16(a.ID)}, b), Legs: []travelLeg{v}, LongJump: &v, LY: v.LY, Jumps: 1}
			t1.First[v.seal()] = &v
			if !t1.valid() {
				t.Fatal(v)
			}
			jumps++
			for i, w := range a.Ways {
				if w[5] == 0 {
					continue
				}
				g := a.Ways[way]
				km := math.Hypot(math.Hypot(float64(w[0]-g[0]), float64(w[1]-g[1])), float64(w[6]-g[6]))
				f := travelLeg{From: a.ID + i*SectorCount, To: a.ID + way*SectorCount, AU: km / kmAU, CurrentHub: i == 0 && a.FormerHub != nil, CurrentGate: relocatedGate(a.ID, way)}
				t2 := travelBook{Seen: []uint16{uint16(a.ID)}, Legs: []travelLeg{f}, LongFold: &f, AU: f.AU, Folds: 1}
				t2.First[f.seal()] = &f
				if !t2.valid() || f.seal() != orbitalPass && f.seal() != outerPass {
					t.Fatal(f)
				}
				folds++
			}
		}
	}
	if jumps != 11088 || folds != 42990 {
		t.Fatal(jumps, folds)
	}
}
