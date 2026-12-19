package sim

import (
	"bytes"
	"encoding/binary"
	"math"
	"os/exec"
	"testing"
)

// At every station and gate, check the nearest allowed drop for each
// bearing and one further range. Verify a continuous incoming track,
// the exact nominal radius, and independent cockpit coordinates.
func TestServiceRay(t *testing.T) {
	if testing.Short() {
		t.Skip("all physical landing directions")
	}
	var data bytes.Buffer
	put := func(v int32) { var b [4]byte; binary.LittleEndian.PutUint32(b[:], uint32(v)); data.Write(b[:]) }
	count, turned := 0, 0
	for id, a := range geo.Stars {
		for way := range a.Ways {
			var s structure
			h := radialAnchor(id, way)
			closest := 1
			if dest := exitAt(id, way); dest >= 0 {
				s = gateBody(id, way, dest)
				closest = 2
			} else if hasStation(id, way) {
				h.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
				s = portBody(id, way, &h)
			} else {
				continue
			}
			center := axis3{h.X, h.Y, h.Z}
			from := (way + 1) % len(a.Ways)
			for lane := 0; lane <= 4; lane++ {
				for _, km := range []int{closest, 3 + (id+lane)%4} {
					want, ok := radialPoint("North", id, from, way, &h, float64(km)+h.rim(), lane)
					if !ok {
						t.Fatal("missing nominal ray", id, way, lane)
					}
					point := landingPoint("North", id, from, way, &h, km, lane, nil)
					v := point.sub(center)
					if math.Abs(v.length()-h.rim()-float64(km)) > 1e-9 {
						t.Fatal("wrong arrival distance", id, way, km, point)
					}
					if s.occupied(point, padKM) || s.cast(point, v.direction().mul(7), padKM).hit() {
						t.Fatal("metal on inbound ray", id, from, way, km, lane, point)
					}
					if point != want {
						turned++
					}
					put(int32(id))
					put(int32(from))
					put(int32(way))
					put(int32(km))
					put(int32(lane))
					for _, q := range millimetres(point) {
						put(q)
					}
					count++
				}
			}
		}
	}
	t.Log("rays", count, "adjusted", turned)
	if count != 262940 || turned == 0 {
		t.Fatal("missed adjustment")
	}
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for arrival comparison")
	}
	cmd := exec.Command(node, "../../tests/serviceray.mjs")
	cmd.Stdin = &data
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %.1200s", err, out)
	}
	t.Log(string(out))
}

// Exercise every hull against one representative of each public structure
// in the chart. The preflight preview must follow both the service lane
// and the second, hull-specific clearance adjustment, even at the poles.
func TestFittedLandingRays(t *testing.T) {
	var data bytes.Buffer
	seen := map[int]bool{}
	redirects := 0
	count := 0
	p := pilot{Self: Self{ID: "North"}}
	for id, a := range geo.Stars {
		for way := range a.Ways {
			hub := radialAnchor(id, way)
			minKM, model := 1, 0
			var body structure
			if dest := exitAt(id, way); dest >= 0 {
				minKM = 2
				model = gateModelStart + gateGrade(id, dest)
				if seen[model] {
					continue
				}
				body = gateBody(id, way, dest)
			} else if hasStation(id, way) {
				hub.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
				model = portModel(id, way, hub.Variant)
				if seen[model] {
					continue
				}
				body = portBody(id, way, &hub)
			} else {
				continue
			}
			seen[model] = true
			from := (way + 1) % len(a.Ways)
			p.voyage = transit{To: way}
			for class, hull := range codex.Hulls {
				p.ship.RimM = (hull.RadiusMM + 999) / 1000
				for lane := 0; lane <= 4; lane++ {
					for _, km := range []int{minKM, 5, maxArrivalKM} {
						p.OrbitKM, p.Lane = km, lane
						pt := p.destination(id, from, &hub)
						const epsilon = 1e-8
						vector := pt.sub(axis3{hub.X, hub.Y, hub.Z})
						gap := vector.length() - p.ship.rim() - hub.rim()
						if math.Abs(gap-float64(km)) > epsilon {
							t.Fatal("standoff", class, id, way, lane, km, gap)
						}
						pad := p.ship.rim()
						if body.occupied(pt, pad) || body.cast(pt, vector.direction().mul(7), pad).hit() {
							t.Fatal("hull clipping", class, id, way, lane, km, pad)
						}
						initial := landingPoint(p.ID, id, from, way, &hub, km, lane, nil)
						if math.Abs(pt.sub(initial).length()-pad) > epsilon {
							redirects++
						}
						pos := millimetres(pt)
						row := [9]int32{int32(id), int32(from), int32(way), int32(km), int32(lane), pos[0], pos[1], pos[2], int32(class)}
						if err := binary.Write(&data, binary.LittleEndian, row); err != nil {
							t.Fatal(err)
						}
						count++
					}
				}
			}
		}
	}
	t.Log("models", len(seen), "total", count, "extra clearance", redirects)
	if len(seen) < 15 || redirects == 0 {
		t.Fatal("coverage", seen)
	}
	js, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for hull preview comparison")
	}
	cmd := exec.Command(js, "../../tests/serviceray.mjs", "--fitted")
	cmd.Stdin = &data
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v %.1400s", err, out)
	} else {
		t.Log(string(out))
	}
}
