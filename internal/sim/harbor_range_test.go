package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

func harborTrial(t *testing.T) *radioTrial {
	t.Helper()
	r := prepareTowers(t)
	x := r.hub.Yards[r.light]
	for i, p := range r.p[:2] {
		p.Docked = false
		visitHook(t, r.World, p, x, 33)
		p.stop()
		if i == 0 {
			p.ship.X, p.ship.Y, p.ship.Z = 1086.126, -515.238, 427.742
		} else {
			p.ship.X, p.ship.Y, p.ship.Z = 56, -11, 5
		}
	}
	steps(r.World, 6)
	return r
}

func TestHarborRange(t *testing.T) {
	r := harborTrial(t)
	p := r.p[0]
	x := r.hub.Yards[r.light]
	z := p.grid
	if z.limitKM() != harborLimitKM || !z.inside(1280, -1280, 1280) || z.inside(1280.000001, 0, 0) || z.inside(math.NaN(), 0, 0) || chartLimit(p.sector, 0) > localLimitKM || chartLimit(p.sector, farWay(p.sector, skirmish, 34, 0)) != closeEnvelope {
		t.Fatal("limit", z.limitKM())
	}
	if a := millimetres(axis3{-1280, 1280, -1280}); a != [3]int32{-1280000000, 1280000000, -1280000000} {
		t.Fatal(a)
	}
	if a := keelGrid(axis3{-1280, 1280, -1280}, 100); a != [3]int32{-128000, 128000, -128000} {
		t.Fatal(a)
	}
	stamp := p.position()
	r.update(t)
	p = r.p[0]
	z = p.grid
	x = r.hub.Yards[r.light]
	e := z.objects[postID(x.ID)]
	if e == nil || p.position().sub(stamp).length() > .00001 || distance(e, &p.ship) < 1200 {
		t.Fatal("reload", stamp, p.position(), e)
	}
	start := p.Energy
	// The facility desk goes through the same interdiction checks as the
	// selected-item control even though its request is routed via explore.
	blocker := &stead{ID: 999999, Item: 5044, Realm: z.realm(), Way: z.info.Orbit, Pad: [3]float64{p.ship.X, p.ship.Y, p.ship.Z}, Finish: *r.tm - 1, MaxAge: *r.tm + 120}
	r.hub.publishYard(blocker)
	if why := z.callOnYard(p, x.ID, *r.tm, 0); why == "" || p.Action == "align" || start != p.Energy {
		t.Fatal("took a blocked course")
	}
	r.hub.dismissPost(blocker, *r.tm)
	p.Energy = slipCost - 1
	if why := z.callOnYard(p, x.ID, *r.tm, 0); why == "" || p.Action == "align" || p.Energy != slipCost-1 {
		t.Fatal("reserve ignored")
	}
	p.Energy = start
	if why := z.callOnYard(p, x.ID, *r.tm, 0); why != "" || p.Action != "align" || p.Target != e.ID || start != p.Energy {
		t.Fatal(why, p.Action, p.Target, p.Energy)
	}
	phase := false
	for i := 0; i < 300 && p.Action != "idle"; i++ {
		steps(r.World, 1)
		if p.Action == "slip" {
			phase = true
		}
	}
	if !phase || p.Action != "idle" || math.Abs(distance(&p.ship, e)-2) > .001 {
		t.Fatal(p.Action, p.Target, phase, distance(&p.ship, e))
	}
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = 149.999+e.rim()+p.ship.rim()+e.X, e.Y, e.Z
	sig := Command{Op: "slip", Target: e.ID, Origin: z.info.ID + 1, Item: z.info.Orbit, RangeKM: 15}
	z.command(p, sig)
	if p.Action == "align" {
		t.Fatal("149.999 km")
	}
	p.ship.X += .002
	z.command(p, sig)
	if p.Action != "align" || p.slipStandOff != 15 {
		t.Fatal("150.001 km", p.Action, p.slipStandOff)
	}
}

func TestHarborTransmission(t *testing.T) {
	s := sectorStream{}
	a := Entity{ID: "field", Name: "外港", Kind: "habitat", X: -1280, Y: 1279.999, Z: 1280}
	b := Entity{ID: "ship", Name: "红帆", Kind: "player", X: 304.006, Y: -3.14159, Z: -755.127, Wake: wake{5, 0, 0, glanced}, Touch: [3]int32{71562, -126888, 41902}}
	scene := Scene{Sector: SectorInfo{ID: 63, Orbit: farWay(63, moored, 1, 0)}, Entities: []Entity{a, b}}
	first := s.encode(&scene)
	rev := s.version
	scene.Entities[0].X, scene.Entities[0].Y, scene.Entities[0].Z = -304, 304, 0
	scene.Entities[1].X, scene.Entities[1].Y, scene.Entities[1].Z = 1.268, 0, 0
	scene.Entities[1].Touch = [3]int32{}
	second := s.encode(&scene)
	if rev != s.version || !bytes.Contains(first, []byte("outskirts")) || bytes.Contains(second, []byte("outskirts")) {
		t.Fatal("extension lifetime")
	}
	packet, _ := json.Marshal([][]byte{s.descriptor, first, second})
	cmd := exec.Command("node", "../../tests/harborframe.mjs")
	cmd.Stdin = bytes.NewReader(packet)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}
