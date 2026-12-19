package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

// Use the *unquantized* in-game Three.js meshes as an independent ruler
// for the packed collision surface. Positions use km in server axes.
func TestSurfaceComparison(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for independent mesh survey")
	}
	var in bytes.Buffer
	send := json.NewEncoder(&in)
	push := func(v any) {
		if err := send.Encode(v); err != nil {
			t.Fatal(err)
		}
	}
	count := 0
	for id, a := range geo.Stars {
		for way := range a.Ways {
			var s structure
			var k int
			if hasStation(id, way) {
				hub := radialAnchor(id, way)
				hub.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
				s = portBody(id, way, &hub)
				k = portModel(id, way, hub.Variant)
			} else if dest := exitAt(id, way); dest >= 0 {
				s = gateBody(id, way, dest)
				for k = gateModelStart; k < structureCount && s.model != &portLibrary().models[k]; k++ {
				}
			} else {
				continue
			}
			push([]any{"axes", id, way, k, s.model.scale, millimetres(s.center), millimetres(s.x), millimetres(s.y), millimetres(s.z)})
			count++
		}
	}
	if count != 26294 {
		t.Fatal("site count", count)
	}
	w := New()
	for k, z := range physicalExamples(t, w) {
		s := z.solid()
		for i := 0; i < 4; i++ {
			size := portLibrary().radius[[4]int{0, 7, 1, 5}[i]] + hullPadding
			angle := .32 + float64(i)*1.574
			dir := axis3{math.Cos(angle), math.Sin(angle), .3*float64(i) - .4}.direction()
			start := s.center.add(dir.mul(max(6., s.model.reach+1)))
			// A specific point on a triangle guarantees a physical hit
			// even if the centre itself is the clear hole in a gate.
			vertex := vertexAt(s.model.faces[(i+1)*s.model.count/5*18:], s.model.unit)
			aim := s.center.add(s.world(vertex))
			h := s.cast(start, aim.sub(start), size)
			if !h.hit() {
				t.Fatalf("missed %d, ray %d", k, i)
			}
			point := start.add(aim.sub(start).mul(h.fraction))
			push([]any{"hit", z.info.ID, z.info.Orbit, k, millimetres(point), size})
		}
	}
	z := &w.sectors[0]
	p := &pilot{grid: z}
	p.Level = 1
	p.setStats()
	// Oblique strike across two facets of the lower freight deck.
	body := z.solid()
	ahead := body.outbound()
	u, v := body.x, ahead.cross(body.x)
	sn, cs := math.Sincos(.65)
	along := func(x, y, z float64) axis3 {
		return u.mul(cs*x + sn*y).add(v.mul(-sn*x + cs*y)).add(ahead.mul(z))
	}
	begin := flightCenter(&z.port).add(along(3.77, 0, -7.617))
	p.ship.X, p.ship.Y, p.ship.Z = begin.x, begin.y, begin.z
	p.velocityAt(along(-.29, .314, -.94))
	p.stop()
	initial := p.helmReading()
	strike := initial.Strike
	if strike.Until == 0 || strike.Last == ([3]int32{}) {
		t.Fatal("no deflection", strike)
	}
	push([]any{"drive", p.stats.Drive, portLibrary().radius[0]})
	steps := 0
	var track float64
	for {
		h := p.helmReading()
		if h.Position == ([3]int32{}) {
			h.Position = millimetres(p.position())
		}
		push([]any{"frame", h, p.Speed})
		if p.velocity == (axis3{}) {
			break
		}
		step := p.flightSpace().step(p.position(), p.velocity, p.drive(), axis3{})
		track += step.travel
		z.fly(p, nil)
		steps++
		if steps > 100 {
			t.Fatal("failed to stop")
		}
		if step.pos != p.position() || step.v != p.velocity {
			t.Fatal("preview and flight diverged")
		}
	}
	if steps != strike.Steps || millimetres(p.position()) != strike.End || int(math.Round(track*1e6)) != strike.Distance || p.bumps != 2 {
		t.Fatal(steps, p.position(), track, strike, p.bumps)
	}
	t.Log(steps, "steps", track, "km, final centre", p.position())
	cmd := exec.Command(node, "../../tests/metalcheck.mjs")
	cmd.Stdin = &in
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %.1500s", err, out)
	}
	t.Log(string(out))
}
