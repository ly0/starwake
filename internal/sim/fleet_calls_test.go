package sim

import (
	"sync"
	"testing"
)

func TestFleetPlotVisibility(t *testing.T) {
	w := New()
	p, q, m, x := join(t, w, "caller", 0), join(t, w, "mark", 0), join(t, w, "wing", 0), join(t, w, "away", 16)
	z := p.grid
	crew := []string{p.ID, m.ID, x.ID}
	check := func(id string, reg, orbit int, visible bool) FleetBearing {
		t.Helper()
		b, near := w.FleetPlot(p.ID, id, reg, orbit, crew)
		if visible {
			if b.grid != z || b.object != z.objects[id] || len(near) != 2 || b.Name == "" {
				t.Fatalf("missing %s %+v %+v", id, b, near)
			}
			if _, ok := near[x.ID]; ok {
				t.Fatal("distant listener")
			}
		} else if near != nil || b != (FleetBearing{}) {
			t.Fatal("hidden", id, b, near)
		}
		return b
	}
	check(q.ID, 1, 0, false)
	w.Tick(func(string, []byte) {})
	check("unknown", 1, 0, false)
	check(p.ID, 1, 0, false)
	check(q.ID, 2, 0, false)
	check(q.ID, 1, 1, false)
	check(z.port.ID, 1, 0, true)
	saved := check(q.ID, 1, 0, true)
	q.Tether.Active = true
	check(q.ID, 1, 0, true)
	if p.contactFor(q.ID) != nil || p.Fire != "" || z.scannable(p, &q.ship) {
		t.Fatal("pointing bypassed protection")
	}
	q.Tether.Active = false
	for _, u := range []*pilot{p, q} {
		action, hull := u.Action, u.Hull
		u.Action = "cross"
		check(q.ID, 1, 0, false)
		u.Action = "slip"
		check(q.ID, 1, 0, false)
		u.Action = action
		u.Optics.Device = 1
		check(q.ID, 1, 0, false)
		u.Optics.Device = 0
		u.Hull = 0
		check(q.ID, 1, 0, false)
		u.Hull = hull
		u.Docked = true
		check(q.ID, 1, 0, false)
		u.Docked = false
	}
	m.Optics.Device = 1
	if _, near := w.FleetPlot(p.ID, q.ID, 1, 0, crew); len(near) != 1 {
		t.Fatal("hidden listener", near)
	}
	m.Optics.Device = 0
	old := &z.port
	first := check(old.ID, 1, 0, true)
	replacement := *old
	z.objects[old.ID] = &replacement
	if check(old.ID, 1, 0, true) == first {
		t.Fatal("bearing followed recycled ID")
	}
	replacement.MaxHP, replacement.HP = 8, 0
	check(old.ID, 1, 0, false)
	z.objects[old.ID] = old
	if saved != check(q.ID, 1, 0, true) {
		t.Fatal("stale sight")
	}
	// Two instances with the same address are not the same volume.
	another := &sector{}
	another.info = z.info
	m.grid = another
	if _, near := w.FleetPlot(p.ID, q.ID, 1, 0, crew); len(near) != 1 {
		t.Fatal("crossed instances")
	}
}

func TestFleetPlotConcurrent(t *testing.T) {
	w := New()
	p, q := join(t, w, "leader", 0), join(t, w, "escort", 0)
	crew := []string{p.ID, q.ID}
	var wg sync.WaitGroup
	wg.Add(3)
	go func() {
		defer wg.Done()
		for range 60 {
			w.Tick(func(string, []byte) {})
		}
	}()
	go func() {
		defer wg.Done()
		for range 150 {
			w.FleetPlot(p.ID, q.ID, 1, 0, crew)
		}
	}()
	go func() {
		defer wg.Done()
		for range 100 {
			w.FleetRadio([FleetLimit + 1]string{1: p.ID, 2: q.ID})
		}
	}()
	wg.Wait()
}
