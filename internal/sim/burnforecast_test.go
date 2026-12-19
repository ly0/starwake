package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

// Pass the browser the same rounded components the owner receives.
// The answer comes from actually driving a test pilot until it gets
// through the six-second window or the server cuts thrust on contact.
func TestBurnForecast(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required to run the helm preview")
	}
	var in bytes.Buffer
	encoder := json.NewEncoder(&in)
	push := func(row ...any) {
		if err := encoder.Encode(row); err != nil {
			t.Fatal(err)
		}
	}
	// Positions and orientations must also agree for every installed model.
	total := 0
	for id, a := range geo.Stars {
		for way := range a.Ways {
			var body structure
			var kind int
			if hasStation(id, way) {
				hub := radialAnchor(id, way)
				hub.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
				body = portBody(id, way, &hub)
				kind = portModel(id, way, hub.Variant)
			} else if dest := exitAt(id, way); dest >= 0 {
				body = gateBody(id, way, dest)
				for kind = gateModelStart; kind < structureCount && body.model != &portLibrary().models[kind]; kind++ {
				}
			} else {
				continue
			}
			push("axes", id, way, kind, millimetres(body.center), millimetres(body.x), millimetres(body.y), millimetres(body.z))
			total++
		}
	}
	if total != 26294 {
		t.Fatal(total)
	}
	samples, hits, gates, charged := 0, 0, 0, 0
	fixtures := physicalExamples(t, New())
	for kind, z := range fixtures {
		s := z.solid()
		if kind >= gateModelStart {
			id, way := z.info.ID, z.info.Orbit
			other := exitAt(id, way)
			d := heliocentric(id, other).add(waySpace(other, gateGrid(other, id)).sub(waySpace(id, way)))
			axis := axis3{d.x, -d.y, d.z}.direction()
			for h := 0; h < hullCount; h++ {
				r := portLibrary().radius[h] + hullPadding
				blocked := s.cast(s.center.sub(axis.mul(5)), axis.mul(10), r).hit()
				if blocked && h < legacyShips {
					t.Fatalf("blocked gate aperture %d hull %d", kind, h)
				}
				push("aperture", kind, h, id, way, blocked)
				gates++
			}
		}
		for h := 0; h < hullCount; h++ {
			for j := 0; j < 64; j++ {
				p := &pilot{grid: z}
				p.Level, p.Active = 1, h
				p.Installed[h] = []loadout{{}, {5}, {17}, {18}, {19}, {20}, {17, 18}, {17, 19}}[(j/3+h)%8]
				p.Ranks[12], p.Ranks[13] = j%5, (j+1)%4
				p.setStats()
				d := p.stats.Drive
				p.BoostTicks = []int{0, 0, 5, 12, 17, 24, 30, 0}[(j+h)%8]
				if p.BoostTicks > 0 {
					charged++
				}
				f := float64(j + h*37 + kind*83)
				dir := axis3{math.Sin(2.91 * f), math.Cos(.57 * f), math.Sin(.87*f + .9)}.direction()
				side := axis3{dir.y, -dir.x, 0}.direction()
				start := s.center.add(dir.mul(4.2 + p.ship.rim() + float64(j%7)*.41))
				point := vertexAt(s.model.faces[((31*j+103*h+9)*1777%s.model.count)*18:], s.model.unit)
				goal := s.center.add(s.world(point))
				if kind < len(stationRadii) {
					// Vary lead distance from the first visible surface, not
					// from the station origin deep inside the city.
					eye := s.center.add(dir.mul(s.model.reach + 10 + p.ship.rim()))
					delta := goal.sub(eye)
					hit := s.cast(eye, delta, p.flightSpace().radius)
					if !hit.hit() {
						t.Fatal("missing surface", kind, h, j)
					}
					lead := .013 + float64((37*j+h*13)%71)*.047
					start = eye.add(delta.mul(max(0., hit.fraction-lead/delta.length())))
				}
				if p.flightSpace().body.occupied(start, p.flightSpace().radius) {
					t.Fatal("fixture inside", kind, h, j)
				}
				aim := goal.sub(start).direction()
				order := aim
				base := d.cruise(false).limit
				speed := base * (.35 + .15*float64(j%5))
				v := aim.mul(speed)
				switch j % 8 {
				case 0:
					v = axis3{}
				case 1:
					v = aim.mul(-speed * .3)
				case 2:
					v = aim.mul(speed).add(side.mul(.07 * base))
				case 3:
					v = side.mul(.8 * speed)
				case 4:
					order = aim.mul(-1)
					v = aim.mul(base * 2)
				case 5:
					order = side
				case 6:
					order = aim.add(side.mul(.2)).direction()
				case 7:
					v = aim.mul(d.cruise(true).limit * .85)
				}
				p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
				p.course("cruise", "")
				p.throttle = []int{100, 100, 90, 50, 25, 1, 100, 66}[(j/2+h)%8]
				p.courseAxis = order
				p.velocityAt(v)
				p.demand = order.mul(p.drive().limit * float64(p.throttle) * .01)
				m := p.helmReading()
				hot, setting, speed0 := p.BoostTicks, p.throttle, p.Speed
				at, cutUntil := 0, 30
				if m.Strike.Until != 0 {
					cutUntil = -1
				}
				var location [3]int32
				for tick := 1; tick <= 30; tick++ {
					z.fly(p, nil)
					if p.bumps > 0 {
						if p.Action != "idle" {
							t.Fatal("no automatic cut", kind, h, j, tick, p.Action)
						}
						at, location = tick, p.contact
						cutUntil = min(cutUntil, tick-1)
						hits++
						break
					}
					if cutUntil == 30 && p.flightSpace().forecast(p.position(), p.velocity, d, p.BoostTicks).Until != 0 {
						cutUntil = tick - 1
					}
				}
				if at == 0 {
					location = millimetres(p.position())
				}
				push("burn", z.info.ID, z.info.Orbit, kind, h, j, d, m, setting, speed0, hot, at, location, cutUntil)
				samples++
			}
		}
	}
	t.Log("installations", total, "burns", samples, "contacts", hits, "gate passages", gates, "boosts", charged)
	cmd := exec.Command(node, "../../tests/burnforecast.mjs")
	cmd.Stdin = &in
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %.1600s", err, out)
	}
	t.Log(string(out))
}
