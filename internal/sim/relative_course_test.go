package sim

import (
	"encoding/json"
	"math"
	"testing"
)

// A point is relative to the authenticated hull when the server accepts
// the command. It is not relative thereafter and is never a public lock.
func TestOffsetSteering(t *testing.T) {
	w, p := fittingDock(t)
	systemsAway(t, w, p, 20, 10)
	p.ship.Z = 4
	order := Command{Op: "move", Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: "offset", Value: p.Active, X: 4, Y: 3, Z: -2}
	w.Command(p.ID, order)
	if p.Action != "move" || p.point.X != 24 || p.point.Y != 13 || p.point.Z != 2 || p.Target != "" {
		t.Fatalf("bad move %+v %v", p.point, p.notices)
	}
	fix := p.helmReading()
	if fix.Point.At != ([3]int32{24000000, 13000000, 2000000}) || fix.Point.Gap != int32(math.Round(math.Sqrt(29)*1e6)) {
		t.Fatal(fix.Point)
	}
	steps(w, 3)
	if p.velocity.length() == 0 || p.ship.X <= 20 || p.ship.Y <= 10 || p.ship.Z >= 4 || p.helmReading().Point.At != fix.Point.At {
		t.Fatal("wrong motion", p.position(), p.velocity, p.helmReading().Point)
	}
	for _, invalid := range []func(*Command){
		func(c *Command) { c.Origin = 0 },
		func(c *Command) { c.Origin++ },
		func(c *Command) { c.Item++ },
		func(c *Command) { c.Value++ },
		func(c *Command) { c.Z = 10000 },
		func(c *Command) { c.Target = "spoof" },
		func(c *Command) { c.X = math.Inf(1) },
		func(c *Command) { c.Y = math.NaN() },
	} {
		bad := order
		invalid(&bad)
		w.Command(p.ID, bad)
		if p.Action != "move" || p.helmReading().Point.At != fix.Point.At {
			t.Fatal("bad offset replaced course", bad)
		}
	}
	before := p.position()
	w.Command(p.ID, order)
	if p.helmReading().Point.At != millimetres(before.add(axis3{4, 3, -2})) {
		t.Fatal("moving ship tied to old origin")
	}
	for i := 0; i < 520 && p.Action == "move"; i++ {
		steps(w, 1)
	}
	if p.Action != "idle" || p.helmReading().Point != (coursePoint{}) || p.velocity.length() > 1e-8 || p.position().sub(before.add(axis3{4, 3, -2})).length() > .0005 {
		t.Fatal("did not brake at point", p.Action, p.position(), p.velocity)
	}
}
func TestOffsetOriginAndEnvelope(t *testing.T) {
	w, p := fittingDock(t)
	systemsAway(t, w, p, 4, 5)
	p.ship.Z = 6
	c := Command{Op: "move", Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: "offset", Value: p.Active, X: -4, Y: -5, Z: -6}
	w.Command(p.ID, c)
	p.Helm = p.helmReading()
	data := p.Self.packet(true)
	if IsPackedSelf(data) {
		t.Fatal("compact wire loses destination")
	}
	var owner Self
	if err := json.Unmarshal(data, &owner); err != nil || owner.Helm.Point.Gap <= 0 || owner.Helm.Point.At != [3]int32{} {
		t.Fatal("zero point lost", err, owner.Helm.Point)
	}
	// Inclusive bounds are applied after adding the moving origin.
	c.X = p.grid.limitKM() - p.ship.X
	w.Command(p.ID, c)
	if p.point.X != p.grid.limitKM() {
		t.Fatal("valid edge rejected", p.point, p.notices)
	}
	c.X += .000001
	w.Command(p.ID, c)
	if p.point.X != p.grid.limitKM() {
		t.Fatal("outside chart", p.point)
	}
}
