package sim

import (
	"bytes"
	"math"
	"testing"
)

func slipToMark(q bookmark, i, from int) Command {
	c := backToMark(q, i, from)
	c.Op = "slipMark"
	return c
}

func TestMarkSlipPolarEndpoints(t *testing.T) {
	for _, mode := range []string{"s1", "s2", "s3"} {
		t.Run(mode, func(t *testing.T) {
			w := New()
			p := ringPilot(t, w, 0, 16, "north", mode)
			q := ringPilot(t, w, 0, 16, "south", mode)
			z := p.grid
			way := z.info.Orbit
			p.ship.X, p.ship.Y, p.ship.Z = gateX, gateY, 100
			w.Command(p.ID, Command{Op: "bookmark", Mode: "add", Note: "顶端独立坐标"})
			at := p.Markers[0]
			p.ship.Z = -100
			c := slipToMark(at, 0, way)
			w.Command(p.ID, c)
			if p.Action != "align" || p.Fix != nil || p.Target != localFix || z.objects[localFix] != nil {
				t.Fatal("mark is not a public actor", p.Self)
			}
			observed := 0
			tick := func() {
				w.Tick(func(id string, data []byte) {
					if id == q.ID {
						observed++
						for _, field := range []string{"顶端独立坐标", "已经改名", localFix} {
							if bytes.Contains(data, []byte(field)) {
								t.Fatal("published a private target", field)
							}
						}
					}
				})
			}
			for i := 0; i < alignTicks-1; i++ {
				tick()
			}
			if p.face[1] < 8700 || p.Alignment.Left != 1 || math.Abs(p.ship.Z+100-starterDistance(12)) > 1e-9 || p.Energy != 100 {
				t.Fatal("alignment", p.face, p.Energy, p.ship)
			}
			w.Command(p.ID, Command{Op: "stop"})
			if p.Action != "idle" || p.Target != "" || p.slipEnd != (Entity{}) {
				t.Fatal("cancel")
			}
			w.Command(p.ID, c)
			edit := c
			edit.Op, edit.Mode, edit.Item, edit.Target = "bookmark", "rename", 0, "已经改名"
			w.Command(p.ID, edit)
			if p.Markers[0].Name != edit.Target || p.slipEnd.Name != at.Name {
				t.Fatal("mark changed in flight")
			}
			if p.Alignment.Left != 1 {
				t.Fatal("lost momentum")
			}
			tick()
			launch := -100 + starterDistance(13)
			if p.Action != "slip" || p.Energy != 65 || p.Fix != nil {
				t.Fatal("launch", p.Self)
			}
			w.Command(p.ID, Command{Op: "bookmark", Item: 0, Mode: "remove", Note: edit.Target})
			if len(p.Markers) != 0 {
				t.Fatal("remove after launch", p.Markers)
			}
			f := p.Inbound
			for i := 1; i <= f.Ticks; i++ {
				w.Command(p.ID, Command{Op: "stop"})
				tick()
				d, v := localSample(t, f, i)
				if p.Speed != v {
					t.Fatal("incorrect speed", p.Speed, v)
				}
				if diff := p.ship.Z - (launch + d); math.Abs(diff) > 1e-9 || p.ship.X != gateX || p.ship.Y != gateY || p.grid != z || p.Docked {
					t.Fatal("position", i, diff, p.ship)
				}
			}
			if observed < 3 || p.Action != "idle" || p.ship.Z != 100 || p.Speed != 100 || p.Target != "" || p.slipEnd != (Entity{}) {
				t.Fatal("arrival", observed, p.Self, p.ship)
			}
		})
	}
}

func TestMarkSlipBoundary(t *testing.T) {
	w := New()
	p := join(t, w, "test", 0)
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	accept := func(q bookmark) Command {
		p.Markers = []bookmark{q}
		return slipToMark(q, 0, 0)
	}
	reject := func(c Command) {
		t.Helper()
		before := p.ship
		w.Command(p.ID, c)
		if p.Action != "idle" || p.ship != before || p.slipEnd != (Entity{}) {
			t.Fatal("accepted", c, p.Self)
		}
	}
	for _, d := range []float64{0, 7, 100, math.Nextafter(150, 0), math.Nextafter(p.grid.limitKM(), math.Inf(1)), math.NaN(), math.Inf(1)} {
		reject(accept(bookmark{Name: "x", Z: d}))
	}
	reject(accept(bookmark{Name: "q", Orbit: 34, Z: 180}))
	reject(accept(bookmark{Name: "s", ID: 1, Z: 180}))
	home := bookmark{Name: "threshold", X: 90, Y: 120}
	c := accept(home)
	for i := 0; i < 8; i++ {
		trial := c
		switch i {
		case 0:
			trial.X += .001
		case 1:
			trial.Note += "1"
		case 2:
			trial.Item++
		case 3:
			trial.Slot++
		case 4:
			trial.Origin++
		case 5:
			trial.Value++
		case 6:
			trial.Z = 1
		case 7:
			trial.RangeKM = 100
		}
		reject(trial)
	}
	p.Energy = 34
	reject(c)
	p.Energy = 100
	p.Docked = true
	reject(c)
	p.Docked = false
	w.Command(p.ID, c)
	steps(w, alignTicks-1)
	p.Energy = 25
	steps(w, 1)
	if p.Action != "idle" || p.slipEnd != (Entity{}) || p.ship.X <= 0 || p.Speed < 1350 {
		t.Fatal("depleted during alignment")
	}
	p.Energy = 100
	w.Command(p.ID, c)
	if p.Action != "idle" {
		t.Fatal("distance no longer 150 km after acceleration")
	}
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	w.Command(p.ID, c)
	completeSlip(t, w, p)
	if p.ship.X != 90 || p.ship.Y != 120 || p.Action != "idle" {
		t.Fatal("exactly 150", p.Self, p.ship)
	}
	// Using the original option still starts on thrust.
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	w.Command(p.ID, backToMark(home, 0, 0))
	if p.Action != "move" {
		t.Fatal("old command changed", p.Self)
	}
	w.Command(p.ID, c)
	p.grid.gate.Z = 155 // Test a public retarget on the far side of the same grid.
	w.Command(p.ID, Command{Op: "slip", Target: "beacon"})
	if p.Target == localFix || p.slipEnd != (Entity{}) {
		t.Fatal("retained private fix")
	}
	completeSlip(t, w, p)
	if math.Abs(distance(&p.ship, &p.grid.gate)-2) > .00001 {
		t.Fatal("public standoff", p.ship)
	}
}
