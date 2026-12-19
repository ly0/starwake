package sim

import (
	"fmt"
	"math"
	"slices"
	"testing"
)

const escortProjector = 7765

func TestEscortFieldRatings(t *testing.T) {
	a := product(escortProjector)
	if !slices.Equal(a.Flight.Ships, []int{48, 49, 50, 51}) || a.factor("mjdJumpRange") != 100000 || a.factor("mjfgRadius") != 6000 || a.factor("mjdShipJumpCap") != 24 || a.n("drawGJ") != 85 || a.n("cycleMS") != 9000 || a.n("recastMS") != 160000 {
		t.Fatal(a)
	}
	for i := 0; i <= capsuleClass; i++ {
		exempt := i == capsuleClass || i >= 136 && i <= 143 || i >= 150 && i <= 199 || i == 212 || i == 213
		if fieldPassenger(a, i) == exempt {
			t.Fatalf("invalid passenger %d", i)
		}
	}
	for i := 48; i <= 51; i++ {
		w, p, _ := systemHull(t, i)
		mountSystem(t, w, p, 8, escortProjector)
		costs := 0
		for head := 7672; head <= 7676; head++ {
			b := product(head)
			if !slices.Contains(b.Flight.Ships, i) {
				t.Fatal(i, b)
			}
			v := fittedShip{Hull: i}
			trial := meterRack{0: head}
			use := rackUse{}
			if why := trial.reserve(v, p, &use); why != "" || math.Abs(use.UsedPG-5) > 1e-8 {
				t.Fatal(i, b.Name, why, use)
			}
			_, _, steps, strength := p.broadcastStats(b, &systemRun{})
			if strength > 1 {
				costs++
				if math.Abs(strength-1.10) > 1e-9 || steps != int(math.Ceil(float64(b.early("buffDuration"))*1.65)) {
					t.Fatal(steps, strength)
				}
			}
		}
		if costs != 2 {
			t.Fatal("command hull schools", i, costs)
		}
		_, _, draw := p.systemBill(a, 0)
		if draw != 85 || p.systemLength(a) != 30 {
			t.Fatal(draw, p.systemLength(a))
		}
		p.Institute.Points[211] = 0
		p.Institute.Points[161] = courseThreshold(161, 1)
		if p.systemLength(a) != 45 {
			t.Fatal("spool", p.systemLength(a))
		}
		trial := meterRack{8: escortProjector, 9: -escortProjector}
		if trial.reserve(fittedShip{Hull: i}, p, &rackUse{}) == "" {
			t.Fatal("second projector fitted")
		}
	}
}
func TestEscortFieldFlight(t *testing.T) {
	w, p, _ := systemHull(t, 48)
	mountSystem(t, w, p, 8, escortProjector)
	systemsAway(t, w, p, -60, 65)
	q := systemsMate(t, w, p, "passenger", 8, 4)
	f := systemsMate(t, w, p, "industrial", 151, 5.9)
	start, at, stay := p.position(), q.position(), f.position()
	c := launchDevice(p, 8)
	c.Party = []string{p.ID, q.ID, f.ID}
	old := p.grid.info.Security
	p.grid.info.Security = .7
	w.Command(p.ID, c)
	p.grid.info.Security = old
	if p.systems != nil && !p.systems.idle() || p.Energy != 100 {
		t.Fatal("high security")
	}
	r := fireDevice(t, w, p, c)
	if p.systemBlock("cruise") == "" || p.systemBlock("stop") == "" || p.systemBlock("orbit") == "" {
		t.Fatal("unlocked flight")
	}
	steps(w, 29)
	if p.position() != start || r.Left != 1 {
		t.Fatal("premature", p.notices, r)
	}
	_, fields := p.grid.activeFields()
	if len(fields) != 1 || fields[0].Radius != 6000 || fields[0].Charge < 90 {
		t.Fatal(fields)
	}
	steps(w, 1)
	if math.Abs(p.position().sub(start).length()-100) > 1e-8 || math.Abs(q.position().sub(at).length()-100) > 1e-8 || f.position() != stay || r.Left != 0 || r.Cool != 800 || q.scrambled() || p.scrambled() {
		t.Fatal("escort field", p.notices, r, p.position(), q.position(), f.position())
	}
	if p.systemBlock("cruise") != "" {
		t.Fatal("helm held after field")
	}
}
func TestEscortFieldQuotaAndWings(t *testing.T) {
	w, p, clock := systemHull(t, 49)
	systemsAway(t, w, p, -60, 65)
	z := p.grid
	r := &systemRun{party: []string{p.ID}}
	var units []*pilot
	for i := 0; i < 28; i++ {
		q := systemsMate(t, w, p, fmt.Sprintf("participant-%02d", i), 8, 1+.1*float64(i))
		if i == 0 {
			q.controller().arrest = 5
		}
		if i == 1 {
			q.Tether.Active = true
		}
		if i == 2 {
			q.ship.X = p.ship.X + 6.001
		}
		units = append(units, q)
		r.party = append(r.party, q.ID)
	}
	// Drones and fighter squads use the same server-side launch path.
	for index, model := range []int{6713, harborsDrone(t)} {
		z.launchCraft(p, &airUnit{Model: model, Count: 1, Serial: index + 1, Ship: p.Active})
	}
	z.completeLeap(p, product(escortProjector), r, *clock)
	for i, q := range units {
		got := q.ship.X > 0
		if got != (i >= 3 && i < 27) {
			t.Fatal("escort passenger", i, got)
		}
	}
	for _, d := range p.air {
		if d.X < 0 || d.lastLeap != z.launchFrame+1 {
			t.Fatal("wing left behind", d.X)
		}
	}
	before := p.position()
	z.completeLeap(p, product(escortProjector), r, *clock)
	if p.position() != before {
		t.Fatal("same tick repeated")
	}
}
func harborsDrone(t *testing.T) int {
	for _, a := range harbors.Articles {
		if a.Branch == "patrol" {
			return a.ID
		}
	}
	t.Fatal("missing patrol drone")
	return 0
}
