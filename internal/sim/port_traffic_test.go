package sim

import (
	"fmt"
	"math"
	"os"
	"testing"
)

// Check the full swept volume, including both ends, on the real models.
// This also catches a worker erroneously assigned to the jump aperture.
func TestPortWorkerLanes(t *testing.T) {
	w := New()
	full := os.Getenv("SW_PORT_WORKERS") == "full"
	stations, workers := 0, 0
	var ports [gateModelStart]bool
	var gates [3]bool
	check := func(z *sector, host *Entity) {
		t.Helper()
		z.staff(host)
		z.staff(host)
		if z.portShips == nil || len(z.portShips.docks) != 1 {
			t.Fatal("duplicate or missing port", host)
		}
		a := z.portShips.docks[0]
		want := workerCount(z, host)
		if len(a.runs) != want || len(z.portShips.live) != want {
			t.Fatal("berths", host, len(a.runs), want)
		}
		seen := map[string]bool{}
		hub := axis3{host.X, host.Y, host.Z}
		for i := range a.runs {
			r := &a.runs[i]
			inner, outer := r.inner, r.outer
			me := &r.Entity
			space := z.trafficSpace(me)
			if host.Kind == "station" {
				first, last := inner.sub(hub), outer.sub(hub)
				out := a.body.outbound()
				first = first.sub(out.mul(first.dot(out)))
				last = last.sub(out.mul(last.dot(out)))
				if math.Sqrt(laneDistance2(first, last, axis3{}))-space.radius < stationBoreM*.0005 {
					t.Fatal("service craft in the approach", z.info.ID, z.info.Orbit, i)
				}
				workers++
			}
			if !inVolume(outer.x, outer.y, outer.z) || !inVolume(inner.x, inner.y, inner.z) || outer.sub(inner).length() < .49 ||
				space.body.occupied(outer, space.radius) || space.body.cast(outer, inner.sub(outer), space.radius).hit() {
				t.Fatalf("route %s %d %d %d: %v -> %v", host.Kind, host.Variant, z.info.Orbit, i, inner, outer)
			}
			if host.Kind == "station" || host.Kind == "gate" {
				limit := trafficPad("", host).sub(hub).length() - 1.45
				if host.Kind == "gate" {
					limit = host.rim() + 4
				}
				if outer.sub(hub).length() > limit+1e-6 {
					t.Fatal("overruns receiving shell", host.Name, i)
				}
				if !a.body.cast(inner, inner.sub(outer).direction().mul(.4), space.radius).hit() {
					t.Fatal("not alongside the model", host.Name, r.Name, i)
				}
			}
			if seen[me.Name] || me.Immortal || me.Target != host.ID || r.HP <= 0 || z.objects[me.ID] != me || z.portShip(me) != r || portJob(me) != r.job || me.RimM <= 0 || me.RimM != int(math.Ceil((space.radius-hullPadding)*1000)) {
				t.Fatal("invalid worker", *me)
			}
			seen[me.Name] = true
			for j := 0; j < i; j++ {
				q := &a.runs[j]
				gap := math.Sqrt(laneSeparation2(r.inner, r.outer, q.inner, q.outer))
				if gap < space.radius+z.trafficSpace(&q.Entity).radius+.01 {
					t.Fatalf("unsafe lanes %s %d %d %d-%d %.3f", host.Kind, host.Variant, z.info.Orbit, i, j, gap)
				}
			}
		}
		z.unstaff(host)
		if len(z.portShips.live) != 0 || len(z.portShips.docks) != 0 {
			t.Fatal("host left contacts behind")
		}
	}
	for id := range w.sectors {
		root := &w.sectors[id]
		for way := range geo.Stars[id].Ways {
			if !hasStation(id, way) {
				continue
			}
			k := portModel(id, way, root.locale().PortClass)
			if ports[k] && !full {
				continue
			}
			stations++
			if ports[k] {
				// A fresh sector avoids retaining 15,206 active NPC grids.
				z := &sector{port: radialAnchor(id, way), objects: map[string]*Entity{}}
				z.info.ID, z.info.Orbit = id, way
				z.port.Kind, z.port.ID, z.port.Variant = "station", "port", root.locale().PortClass
				z.port.Name = fmt.Sprintf("%d/%d", id, way)
				check(z, &z.port)
				continue
			}
			ports[k] = true
			if way == 0 {
				root.init()
			}
			z := root.arrival(way)
			check(z, &z.port)
		}
		for _, dest := range geo.Stars[id].Links {
			tier := gateGrade(id, dest)
			if gates[tier] {
				continue
			}
			gates[tier] = true
			z := root.arrival(gateGrid(id, dest))
			check(z, &z.gate)
		}
	}
	t.Log("station addresses", stations, "worker lanes", workers)
	if full && stations != 15206 {
		t.Fatal("station coverage", stations)
	}
	for k, ok := range ports {
		if !ok {
			t.Error("missing station", k)
		}
	}
	for k, ok := range gates {
		if !ok {
			t.Error("missing gate", k)
		}
	}
	total := 0
	for key := 5332; key <= 5345; key++ {
		e := &Entity{ID: fmt.Sprintf("test-%d", key), Kind: "habitat", Variant: key, RimM: installationRadius(key)}
		z := &sector{objects: map[string]*Entity{e.ID: e}}
		check(z, e)
		total += workerCount(z, e) / 3
	}
	if total != 64 {
		t.Fatal("installation door count", total)
	}
}

func TestPortWorkerHelm(t *testing.T) {
	w := New()
	p := onSurvey(t, w, "inspector", 0, 0)
	z := p.grid
	w.Tick(nil)
	a := z.portShips.docks[0]
	start := make([]string, len(a.runs))
	left, back := 0, 0
	held := false
	for i := range a.runs {
		start[i] = a.runs[i].ID
	}
	for j := 0; j < 2200 && back < len(start); j++ {
		frame := z.launchFrame + 1
		z.launchFrame = frame
		z.movePortShips(frame)
		for i := range a.runs {
			r := &a.runs[i]
			if r.npc == nil {
				if start[i] != "" && z.objects[start[i]] != nil {
					t.Fatal("docked and still a contact")
				}
				if start[i] != "" && start[i] != "-" {
					left++
					start[i] = "-"
				}
				continue
			}
			me := &r.Entity
			pos := axis3{me.X, me.Y, me.Z}
			if laneDistance2(r.inner, r.outer, pos) > 1e-10 || r.helm.velocity.length() > float64(r.job.speed)/1000+1e-8 || z.movingMark(me).v != r.helm.velocity || r.helm.lights&glanced != 0 {
				t.Fatalf("off course %d %d %s %v", j, i, r.Name, pos)
			}
			if r.Action == "hold" {
				held = true
				if r.helm.velocity != (axis3{}) || pos != r.outer {
					t.Fatal("coasting on duty")
				}
			}
			if start[i] == "-" {
				if r.Action != "move" || pos != r.inner || r.helm.velocity != (axis3{}) {
					t.Fatal("new sortie didn't start from rest", i, pos, r.inner)
				}
				start[i] = ""
				back++
			}
		}
	}
	if !held || left != len(start) || back != left {
		t.Fatal("incomplete work cycle", held, left, back)
	}
	t.Logf("%d returned to their own berth and departed from rest", back)
}

func TestPortWorkerWarrant(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSurvey(t, w, "violator", 0, 0)
	q := onSurvey(t, w, "traffic-control", 0, 0)
	z := p.grid
	steps(w, 4)
	r := &z.portShips.docks[0].runs[0]
	e := &r.Entity
	before := *e
	for _, u := range []*pilot{p, q} {
		u.ship.X, u.ship.Y, u.ship.Z = e.X, e.Y, e.Z+2
		acquireForTest(t, z, u, e)
	}
	if !z.hasFix(q, e) || !z.hasFix(p, e) || r.leg != 0 {
		t.Fatal("missing contact")
	}
	w.Command(p.ID, actionOn(p, e, ""))
	if p.Fire != "" || p.Sensors.Fire != "" || p.Law != (justice{}) {
		t.Fatal("safety failed")
	}
	setSafetyForTest(t, p, safetyOff)
	v := r.helm.velocity
	w.Command(p.ID, actionOn(p, e, "criminal"))
	w.Tick(nil)
	if p.Law.Criminal != *now+900 || e.Shield >= before.Shield || e.Action != "dock" || r.leg != 2 || v.dot(r.helm.velocity) <= 0 || !z.hasFix(q, e) {
		t.Fatal("expected criminal attack and withdrawal with inertia", p.Law, *e, v, r.helm.velocity, p.notices)
	}
	money := p.Credits
	if !z.resolveCivil(p, e, 99999, "pulse", &p.ship) {
		t.Fatal("hit lost")
	}
	if r.npc != nil || z.objects[before.ID] != nil || z.portShip(e) != nil || p.contactFor(e.ID) != nil || q.contactFor(e.ID) != nil || p.Credits != money {
		t.Fatal("destroyed worker remained a target or paid bounty", r.npc != nil, p.contactFor(e.ID), q.contactFor(e.ID), money, p.Credits)
	}
	found := false
	for _, s := range z.space.finds {
		if s.Kind == "wreck" && centerDistance(&s.Entity, e) < .001 {
			found = true
		}
	}
	if !found {
		t.Fatal("no salvage at last known position")
	}
	*now += 15
	steps(w, 2)
	if p.escortGuard == nil {
		t.Fatal("no police response", p.Law)
	}
	ready := r.next
	z.launchFrame = ready - 1
	z.movePortShips(ready - 1)
	if r.npc != nil {
		t.Fatal("immediate respawn")
	}
	z.launchFrame = ready
	z.movePortShips(ready)
	if r.npc == nil || r.ID == before.ID || r.Name == before.Name || r.HP != r.MaxHP || p.contactFor(r.ID) != nil || q.contactFor(r.ID) != nil {
		t.Fatal("bad relief hull")
	}
}

func TestPortWorkerCitadel(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "yard-boss", 1, 0)
	x := openHaven(t, w, p)
	z := w.sectors[x.Realm].arrival(x.Way)
	post := z.syncPost(x, *now)
	if z.portShips == nil || len(z.portShips.live) != 18 {
		t.Fatal("missing XL traffic", post.Name)
	}
	e := &z.portShips.docks[0].runs[0].Entity
	x.Title = "东陆港"
	z.syncPost(x, *now)
	if z.portShip(e) == nil || z.objects[e.Target].Name != x.Title {
		t.Fatal("renaming reset the live flight")
	}
	x.Reinforced = *now + 4800
	z.syncPost(x, *now)
	if len(z.portShips.live) != 0 || z.objects[e.ID] != nil {
		t.Fatal("reinforced port still dispatching")
	}
	x.Reinforced = 0
	z.syncPost(x, *now)
	if len(z.portShips.live) != 18 || z.portShip(e) != nil {
		t.Fatal("bad restart")
	}
	z.removePost(x.ID)
	if len(z.portShips.live) != 0 || len(z.portShips.docks) != 0 {
		t.Fatal("orphan fleet")
	}
}

func BenchmarkPortWorkers(b *testing.B) {
	w := New()
	z := onSurvey(b, w, "observer", 0, 0).grid
	z.staffPort()
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		z.launchFrame++
		z.movePortShips(z.launchFrame)
	}
}

func TestPortWorkerReturnAfterVacancy(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "harbor-master", 1, 0)
	x := openHaven(t, w, p)
	root := &w.sectors[x.Realm]
	z := root.arrival(x.Way)
	p.grid.remove(p)
	z.add(p)
	z.launchFrame = 100
	z.syncPost(x, *now)
	z.movePortShips(100)
	a := z.portShips.docks[0]
	lost := &a.runs[0]
	e := &lost.Entity
	ref := &a.runs[2]
	before := ref.Entity
	if !z.resolveCivil(p, e, 99999, "pulse", &p.ship) || lost.npc != nil {
		t.Fatal("no loss")
	}
	ready := lost.next
	z.remove(p)
	if root.deep[x.Way] != nil || len(root.resting) != 1 {
		t.Fatal("empty sector was not reclaimed")
	}
	next := root.arrival(x.Way)
	if next == z || len(root.resting) != 0 || next.portShips != nil || next.objects[e.ID] != nil {
		t.Fatal("building not yet present")
	}
	next.add(p)
	next.launchFrame = 130
	next.syncPost(x, *now)
	next.catchUpShift(130)
	next.movePortShips(130)
	recalled := next.portShips.docks[0]
	if next.objects[e.ID] != nil || recalled.runs[0].npc != nil || recalled.runs[0].next != ready {
		t.Fatal("grid reload erased replacement delay")
	}
	after := next.objects[before.ID]
	if after == nil || centerDistance(after, &before) < .01 || next.portShip(after) == nil {
		t.Fatal("unobserved boat stood still or was replaced")
	}
	next.launchFrame = ready
	next.catchUpShift(ready)
	if recalled.runs[0].npc != nil {
		t.Fatal("returned too early")
	}
	next.movePortShips(ready)
	if lost.npc == nil || lost.ID == e.ID || lost.Name == e.Name || lost.helm.velocity != (axis3{}) {
		t.Fatal("replacement missing or inherited identity")
	}
	next.remove(p)
	old := root.arrival(x.Way)
	old.launchFrame = ready + maxShiftPause + 1
	old.syncPost(x, *now)
	if old.portShips == next.portShips || old.objects[lost.ID] != nil {
		t.Fatal("stale fleet restored after idle limit")
	}
}

func TestPortWorkerInterference(t *testing.T) {
	w := New()
	p := onSurvey(t, w, "intercept", 0, 0)
	z := p.grid
	z.staffPort()
	a := z.portShips.docks[0]
	r := &a.runs[0]
	start := axis3{r.X, r.Y, r.Z}
	z.spectra = map[*Entity]*signalField{&r.Entity: {web: .35}}
	z.launchFrame = 1
	z.movePortShips(1)
	m := npcDrive(r.job.drive, float64(r.job.speed)*.35)
	want, speed := m.advance(axis3{}, r.outer.sub(start).direction().mul(m.limit), flightStep)
	if !r.disrupted || r.helm.velocity.sub(speed).length() > 1e-6 || start.add(want).sub(axis3{r.X, r.Y, r.Z}).length() > 1e-6 {
		t.Fatal("web ignored", r.helm.velocity, speed)
	}
	delete(z.spectra, &r.Entity)
	z.launchFrame = 2
	z.movePortShips(2)
	if r.helm.velocity.length() <= speed.length() {
		t.Fatal("release failed")
	}
	// A real lateral impulse must not be rectified by the scheduled path.
	r.helm.velocity = r.helm.velocity.add(normalTo(r.outer.sub(r.inner).direction()).direction().mul(.3))
	r.disrupted = false
	r.helm.lights = glanced
	z.launchFrame = 3
	z.movePortShips(3)
	if !r.disrupted || laneDistance2(r.inner, r.outer, axis3{r.X, r.Y, r.Z}) < 1e-7 {
		t.Fatal("impact suppressed")
	}
	for f := uint64(4); f <= 650 && r.leg == 0; f++ {
		z.launchFrame = f
		z.movePortShips(f)
	}
	if r.npc == nil || r.leg != 1 || r.disrupted || r.helm.velocity != (axis3{}) {
		t.Fatal("no recovery")
	}
}
