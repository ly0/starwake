package sim

import (
	"fmt"
	"math"
	"testing"
)

func TestQuayLines(t *testing.T) {
	r, a, _ := precinctFixture(t)
	p := r.p[0]
	mouths, runs, points := 0, 0, 0
	for item := 5332; item <= 5345; item++ {
		rim := float64(installationRadius(item)) / 1000
		mouths += quayCount(item)
		for _, yaw := range []int{0, 1, 8300, 10700, 18000, 27100, 36000} {
			host := &Entity{ID: postID(a.ID), Kind: "habitat", Variant: item, RimM: installationRadius(item), Face: heading{yaw, 0}, X: 110, Y: -33, Z: 17}
			z := &sector{objects: map[string]*Entity{host.ID: host}}
			z.staff(host)
			if z.portShips == nil || len(z.portShips.live) != quayCount(item)*3 {
				t.Fatal("staff", item)
			}
			for _, run := range z.portShips.live {
				lane, ok := berthDoor(item, host.Face, rim, run.bay-1)
				offset := run.inner.sub(flightCenter(host)).sub(lane.sill)
				if !ok || math.Abs(offset.z) > 1e-8 || offset.dot(lane.out) <= 0 || run.outer.sub(run.inner).direction().dot(lane.out) < .96 {
					t.Fatal("boat", item, yaw, run.bay, offset)
				}
				runs++
			}
			for k := range quayCount(item) {
				l, ok := berthDoor(item, host.Face, rim, k)
				if !ok || l.number != k+1 || math.Abs(l.out.length()-1) > 1e-10 || l.out.z != 0 {
					t.Fatal("line", item, k)
				}
				for _, hull := range []float64{.002, .25, 3, 17} {
					d := rim + hull + .54
					at, ok := l.threshold(d)
					delta := at.sub(l.sill)
					if !ok || math.Abs(at.length()-d) > 1e-7 || delta.dot(l.out) < .54+hull-1e-6 || delta.cross(l.out).length() > 1e-7 {
						t.Fatal("axis", item, k, d, at, delta)
					}
					points++
				}
			}
			for i := range 2 * quayCount(item) {
				who := &pilot{sector: p.sector, ship: Entity{Kind: "player", RimM: 120, Class: 0}}
				who.ID = fmt.Sprintf("out-%d", i)
				ok, clear := releasePier(z, who, item, host.Face, flightCenter(host), rim, a.Way)
				if !clear || ok.reading.Out[1] != 0 || ok.reading.Total != quayCount(item) || ok.reading.Gap < 540 {
					t.Fatal("release", item, i, ok)
				}
				if !z.freeQuay(who, ok.spot, approachRadius(&who.ship)) {
					t.Fatal("occupied lane", item, yaw, i)
				}
				who.ship.X, who.ship.Y, who.ship.Z = ok.spot.x, ok.spot.y, ok.spot.z
				z.pilots = append(z.pilots, who)
			}
		}
	}
	if mouths != 64 {
		t.Fatal("mouths", mouths)
	}
	t.Log(mouths, "doors", runs, "routes", points, "thresholds")
}

func TestQuayShifts(t *testing.T) {
	r, a, b := precinctFixture(t)
	root := &r.sectors[a.Realm]
	z := root.arrival(a.Way)
	p := r.p[0]
	p.grid.remove(p)
	z.add(p)
	z.launchFrame = 120
	a, b = a.clone(), b.clone()
	for i, x := range []*stead{a, b} {
		x.Parts = []hardpoint{{Item: []int{5403, 5407}[i], On: true}}
		x.PaidTo = *r.tm + 3600
		if _, why := x.calculate(); why != "" {
			t.Fatal("service", i, why)
		}
	}
	z.syncPost(a, *r.tm)
	z.syncPost(b, *r.tm)
	z.movePortShips(120)
	if z.portShips == nil || len(z.portShips.docks) != 2 {
		t.Fatal("two live shifts")
	}
	// Keep a continuously simulated control group. A boat already on
	// short final can dock during the gap, and a replacement can appear.
	control := &sector{info: z.info, objects: map[string]*Entity{}, launchFrame: 120}
	for _, d := range z.portShips.docks {
		host := *d.host
		control.objects[host.ID] = &host
		control.staff(&host)
	}
	for f := uint64(120); f <= 134; f++ {
		control.launchFrame = f
		control.movePortShips(f)
	}
	before := control.portShips.live
	z.remove(p)
	if len(root.resting) != 1 {
		t.Fatal("no shift retained")
	}
	next := root.arrival(a.Way)
	next.add(p)
	next.launchFrame = 134
	next.syncPost(b, *r.tm)
	if len(next.portShips.live) != 3*quayCount(b.Item) {
		t.Fatal("resumed wrong pier")
	}
	next.syncPost(a, *r.tm)
	next.catchUpShift(134)
	next.movePortShips(134)
	if next.resuming != nil || len(next.portShips.live) != len(before) {
		t.Fatal("lost shifts", len(next.portShips.live), len(before))
	}
	for id, start := range before {
		e := next.objects[id]
		if e == nil || next.portShip(e) == nil || flightCenter(e).sub(flightCenter(&start.Entity)).length() > 1e-8 || e.Target != start.Target || e.Action != start.Action {
			t.Fatal("lost or frozen", id)
		}
	}
	next.remove(p)
	changed := a.clone()
	changed.Azimuth = 212
	again := root.arrival(a.Way)
	again.add(p)
	again.launchFrame = 140
	again.syncPost(changed, *r.tm)
	again.syncPost(b, *r.tm)
	again.catchUpShift(140)
	for id, r := range again.portShips.live {
		_, old := before[id]
		if old != (r.Target == postID(b.ID)) {
			t.Fatal("stale course", r.Name, r.Target, old)
		}
	}
}

func TestQuayFlight(t *testing.T) {
	r, a, b := precinctPilot(t)
	p := r.p[0]
	z := p.grid
	z.syncPost(a, *r.tm)
	z.syncPost(b, *r.tm)
	show := z.readDeparture(p)
	w := r.World
	w.Command(p.ID, Command{Op: "undock"})
	if show.Berth <= 0 || p.face != show.Out || p.face[1] != 0 || math.Abs(a.distance(z, p)-float64(show.Gap)*.001) > .001 {
		t.Fatal("wrong portal", show, p.face)
	}
	orderCitadel(w, p, b)
	for range 200 {
		if p.Action != "align" {
			break
		}
		steps(w, 1)
	}
	if p.Inbound == nil || p.Inbound.Pier.Berth == 0 {
		t.Fatal("no arrival lane", p.Action, p.Inbound)
	}
	dest := p.Inbound.Pier
	for range 200 {
		if p.Action != "slip" {
			break
		}
		steps(w, 1)
	}
	if p.Action != "dock" || p.landing.pier != dest || p.grid.readDeparture(p) != dest {
		t.Fatal("arrival", p.Action, p.landing.pier)
	}
	e := p.grid.posts[b.ID]
	end := p.dockingFix(&e.Entity)
	if math.Abs(end.z-p.ship.Z) > 1e-7 || end.sub(p.position()).direction().dot(dest.Out.vector()) > -.999999 {
		t.Fatal("elevator", p.position(), end)
	}
	untilMoored(t, w, p, b)
}
