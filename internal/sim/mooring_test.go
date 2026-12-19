package sim

import (
	"bytes"
	"math"
	"testing"
)

func backToMark(m bookmark, index, from int) Command {
	return Command{Op: "returnMark", Origin: m.ID + 1, Value: index, Item: from, Slot: m.Orbit, Note: m.Name, X: m.X, Y: m.Y, Z: m.Z}
}

func TestMooringRoundTrip(t *testing.T) {
	w := New()
	p := ringPilot(t, w, 0, 16, "archivist", "s3")
	gate := gateGrid(0, 16)
	q := join(t, w, "observer", 0)
	// Save a non-axis position and exercise serialization before flying.
	p.ship.X, p.ship.Y, p.ship.Z = gateX-.003, gateY+1.24551378, 7.2085
	w.Command(p.ID, Command{Op: "bookmark", Mode: "add", Note: "回风顶点"})
	if len(p.Markers) != 1 {
		t.Fatal(p.Markers)
	}
	mark := p.Markers[0]
	vault := w.Leave(p.ID)
	if err := w.JoinSession(p.ID, p.ID, 0, vault, "s3"); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if len(p.Markers) != 1 || p.Markers[0] != mark {
		t.Fatal(p.Markers, mark)
	}
	// Reproduce the case where a trader or observer occupies the default
	// pad. Ordinary arrivals then get a three-dimensional diversion. The
	// personal bookmark below must still survive and remain exact.
	pad := trafficPad(p.ID, &q.grid.port)
	q.ship.X, q.ship.Y, q.ship.Z = pad.x, pad.y, pad.z
	home := Command{Op: "transferOrbit", Origin: 1, Item: gate, Value: 0}
	w.Command(p.ID, home)
	steps(w, spoolTicks)
	if !p.crossing() || p.Drop == nil || p.Fix != nil {
		t.Fatal("busy arrival not assigned", p.Drop, p.Action)
	}
	slot := p.Drop.point()
	hub := axis3{q.grid.port.X, q.grid.port.Y, q.grid.port.Z}
	if slot.sub(pad).length() < receivingGap || math.Abs(slot.sub(hub).length()-pad.sub(hub).length()) > 1e-8 {
		t.Fatal("invalid diversion", slot, pad)
	}
	steps(w, flightTime(0, gate, 0))
	if p.grid != q.grid || p.Drop != nil || (axis3{p.ship.X, p.ship.Y, p.ship.Z}) != slot {
		t.Fatal("home", p.ship, slot)
	}
	cmd := backToMark(mark, 0, 0)
	w.Command(p.ID, cmd)
	if p.Fix == nil || *p.Fix != mark || p.Fix == &p.Markers[0] || p.Action != "spool" || p.OrbitKM != 0 {
		t.Fatal(p.Self)
	}
	steps(w, spoolTicks-1)
	w.Command(p.ID, Command{Op: "stop"})
	if p.Fix != nil || p.Action != "idle" || p.Energy != 100 {
		t.Fatal("cancel", p.Self)
	}
	w.Command(p.ID, cmd)
	// Rename the original entry during spool. The already acknowledged fix
	// remains the same until the committed hand-off.
	change := cmd
	change.Op = "bookmark"
	change.Mode = "rename"
	change.Target = "新航标"
	w.Command(p.ID, change)
	if p.Markers[0].Name != "新航标" || p.Fix == nil || *p.Fix != mark {
		t.Fatal(p.Markers, p.Fix)
	}
	private := 0
	observe := func(id string, data []byte) {
		if bytes.Contains(data, []byte("回风顶点")) || bytes.Contains(data, []byte("新航标")) {
			if id != p.ID {
				t.Fatal("leaked private note", id)
			}
			private++
		}
	}
	if p.Alignment == nil || p.Alignment.Left != 1 {
		t.Fatal("lost retained velocity", p.Alignment)
	}
	for j := 0; j < 1; j++ {
		w.Tick(observe)
	}
	if !p.crossing() || p.Fix == nil || p.Fix.Z != mark.Z || p.Energy != 100-foldCost(0, 0, gate, p.Class) || private == 0 {
		t.Fatal("commit", p.Self, private)
	}
	w.Command(p.ID, Command{Op: "stop"})
	for j := 0; j < flightTime(0, gate, 0); j++ {
		w.Tick(observe)
	}
	if p.grid.info.Orbit != gate || p.Action != "idle" || p.Docked || p.Fix != nil || p.ship.X != mark.X || p.ship.Y != mark.Y || p.ship.Z != mark.Z {
		t.Fatal(p.Self, p.ship, mark)
	}
	// A second order on the same grid must consume local flight time, never
	// a cross-grid transfer or an implicit gate jump.
	p.ship.Z = -mark.Z
	local := backToMark(p.Markers[0], 0, gate)
	w.Command(p.ID, local)
	if p.Action != "move" || p.Fix != nil || p.point.Z != mark.Z || p.ship.Z == mark.Z {
		t.Fatal("move", p.Self, p.point)
	}
	steps(w, 180)
	if p.ship.Z != mark.Z || p.Action != "idle" || p.sector != 0 {
		t.Fatal(p.ship, p.Self)
	}
}

func TestMooringStale(t *testing.T) {
	w := New()
	p := join(t, w, "writer", 0)
	gate := gateGrid(0, 16)
	mark := bookmark{gate, 0, "同名", -7.8, 10.4, 8}
	old := mark
	old.Z = -8
	remote := mark
	remote.ID = 16
	remote.Orbit = gateGrid(16, 0)
	p.Markers = []bookmark{mark, old, remote}
	c := backToMark(mark, 0, 0)
	for _, change := range []func(*Command){
		func(d *Command) { d.Origin = 0 }, func(d *Command) { d.Item = 2 },
		func(d *Command) { d.Slot-- }, func(d *Command) { d.Note = "同名 ✖" },
		func(d *Command) { d.Value = -1 }, func(d *Command) { d.Value = 99 },
		func(d *Command) { d.Value = 1 }, func(d *Command) { *d = backToMark(remote, 2, 0) },
		func(d *Command) { d.X = math.Nextafter(d.X, -10) },
		func(d *Command) { d.Y = math.NaN() }, func(d *Command) { d.Z = 0 },
		func(d *Command) { d.RangeKM = 3 }, func(d *Command) { d.Lane = 3 },
	} {
		v := c
		change(&v)
		w.Command(p.ID, v)
		if p.Action != "idle" || p.Energy != 100 || p.Fix != nil {
			t.Fatal(v, p.Self)
		}
	}
	del := c
	del.Op = "bookmark"
	del.Mode = "remove"
	w.Command(p.ID, del)
	w.Command(p.ID, c)
	if len(p.Markers) != 2 || p.Markers[0] != old || p.Fix != nil || p.Action != "idle" {
		t.Fatal("substitution", p.Markers, p.Self)
	}
	correct := backToMark(old, 0, 0)
	p.Energy = foldCost(0, 0, gate, p.Class) - 1
	w.Command(p.ID, correct)
	if p.Fix != nil {
		t.Fatal("unpaid flight")
	}
	p.Energy = 100
	w.Command(p.ID, correct)
	if p.Fix == nil || *p.Fix != old {
		t.Fatal("not armed")
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: 1})
	if p.Fix != nil || p.Action != "spool" {
		t.Fatal("retarget", p.Self)
	}
	steps(w, spoolTicks+flightTime(0, 0, 1))
	if p.Fix != nil || p.grid.info.Orbit != 1 || p.ship.Z != 0 {
		t.Fatal(p.Self, p.ship)
	}
}
