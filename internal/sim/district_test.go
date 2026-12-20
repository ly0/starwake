package sim

import (
	"math"
	"testing"
)

func TestDistrictSurface(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	r := charterField(t, w, tm, 80)
	p := r.p[0]
	z := p.grid
	e := r.hubTarget()
	body := z.solid()
	if e == nil || e.RimM != 45000 || z.signature(e) != 4000 || body.model == nil || body.model.reach != e.rim() || body.model.count != 85986 || body.center != flightCenter(e) {
		t.Fatal("district geometry or lock signature", e)
	}
	if math.Abs(distance(&p.ship, e)-14) > .002 {
		t.Fatal("expected 14 km from wall envelope", distance(&p.ship, e))
	}
	// Sweep through the thick wall from both sides. A ray between the
	// roof and the upper edge of the navigation sphere must pass freely.
	for _, s := range []float64{-1, 1} {
		delta := axis3{y: s * 98}
		start := body.center.sub(delta.mul(.5))
		q := body.cast(start, delta, .061)
		if !q.hit() || q.fraction <= 0 || q.fraction >= .5 || q.normal.dot(delta) >= 0 {
			t.Fatal("crossing", s, q)
		}
		if body.cast(start.add(axis3{z: 41}), delta, .061).hit() {
			t.Fatal("envelope acted as a solid")
		}
		end := start.add(delta.mul(q.fraction))
		if body.occupied(end.add(q.normal.mul(.21)), .049) || !body.occupied(end, .067) {
			t.Fatal("incorrect contact", s, end, q)
		}
	}
	// The grid may lose its hub to an administrative order or a campaign.
	z.removePost(r.yard)
	if z.district != nil || z.solid().model != nil {
		t.Fatal("district debris remained solid")
	}
}
func TestDistrictArrival(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	r := charterField(t, w, tm, 80)
	p := r.p[0]
	x := w.hub.Yards[r.yard]
	w.shiftRealm(p, mouth{x.Realm, 0}, 4)
	p.stop()
	if err := p.grid.callOnYard(p, x.ID, *tm, 0); err != "" {
		t.Fatal(err)
	}
	if p.Fix == nil || p.Fix.Orbit != x.Way {
		t.Fatal("no marked approach", p.Fix)
	}
	mark := axis3{p.Fix.X, p.Fix.Y, p.Fix.Z}
	finishAtExit(t, w, p, x.Way)
	at := p.position()
	if at.sub(mark).length() > .001 || math.Abs(x.distance(p.grid, p)-2) > .001 {
		t.Fatal("planned clearance", mark, at, x.distance(p.grid, p))
	}
	// The ship keeps its closing velocity. The enclosure and the live
	// object must still agree after the receiving sector has published.
	steps(w, 4)
	e := r.hubTarget()
	if e == nil || distance(&p.ship, e) >= 2 || distance(&p.ship, e) < 1.90 || math.Abs(distance(&p.ship, e)-x.distance(p.grid, p)) > .001 || p.grid.solid().occupied(p.position(), approachRadius(&p.ship)) {
		t.Fatal("unexpected landing", p.position(), e)
	}
	if err := p.grid.callOnYard(p, x.ID, *tm, 0); err != "" || p.Target != e.ID || p.Action != "approach" {
		t.Fatal("local approach", err, p.Target, p.Action)
	}
}
