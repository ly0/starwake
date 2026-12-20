package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestWakeLevels(t *testing.T) {
	unpack := func(n int32) float64 {
		v := n & 31
		if v >= 16 {
			v -= 32
		}
		return math.Copysign(float64(v*v)/225, float64(v))
	}
	for i := -100; i <= 100; i++ {
		s := float64(i) / 100
		for dim := 0; dim < 3; dim++ {
			v := [3]float64{}
			v[dim] = s
			light := exhaust(axis3{v[0], v[1], v[2]}.mul(7.052), 7.052)
			if light&^32767 != 0 || (s != 0 && light == 0) {
				t.Fatal(s, light)
			}
			for k, expected := range v {
				q := unpack(light >> (5 * k))
				if math.Abs(expected-q) > .066 || expected*q < 0 {
					t.Fatal(s, dim, k, q)
				}
			}
		}
	}
	if exhaust(axis3{1, 1, 1}, 0) != 0 || exhaust(axis3{-3, 0, 0}, 1) != 17 {
		t.Fatal("envelope")
	}
	p := pilot{velocity: axis3{.06379, -1.17776, .00009}, lights: 15}
	p.BoostTicks = 8
	p.Action = "cruise"
	p.contact = [3]int32{2556789, -18765001, 43076}
	e := p.visibleMotion(Entity{Action: p.Action})
	if e.Wake != (wake{638, -11778, 1, 15 | litPulse | glanced}) || e.Touch != ([3]int32{256, -1877, 4}) {
		t.Fatal(e)
	}
	var stream sectorStream
	data := stream.encode(&Scene{Entities: []Entity{e}})
	if !bytes.Contains(data, []byte(`"contacts":[[0,256,-1877,4]]`)) || bytes.Contains(data, []byte("18765001")) {
		t.Fatal("coarse contact missing")
	}
	for _, e := range []Entity{{Docked: true}, {Action: "slip"}, {Action: "cross"}} {
		o := p.visibleMotion(e)
		if o.Wake != (wake{}) || o.Touch != ([3]int32{}) {
			t.Fatal(o)
		}
	}
	p.Action = "idle"
	p.BoostTicks = 0
	p.contact = [3]int32{}
	if p.visibleMotion(Entity{}).Wake != (wake{638, -11778, 1, 0}) {
		t.Fatal("coast lost motion or kept firing")
	}
	npc := npcHelm{velocity: p.velocity, lights: 128}
	if npc.visibleMotion(Entity{}).Wake != (wake{638, -11778, 1, 128}) {
		t.Fatal("missing crew motion")
	}
	p.velocity = axis3{}
	raw, err := json.Marshal(p.visibleMotion(Entity{}))
	if err != nil || bytes.Contains(raw, []byte("wake")) || bytes.Contains(raw, []byte("touch")) {
		t.Fatal(err, string(raw))
	}
}
func TestWakeAudience(t *testing.T) {
	w := New()
	p := join(t, w, "driver", 0)
	listeners := []string{"plain", "s1", "s2", "s3"}
	for _, id := range listeners {
		if err := w.JoinSession(id, id, 0, nil, id); err != nil {
			t.Fatal(err)
		}
	}
	w.Command(p.ID, Command{Op: "cruise", Origin: 1, Value: 37, Mode: "along", X: .36, Y: -.48, Z: .8})
	for tick := 0; tick < 24; tick++ {
		if tick == 14 {
			w.Command(p.ID, Command{Op: "stop"})
		}
		seen := map[string]bool{}
		w.Tick(func(id string, data []byte) {
			if id == p.ID {
				return
			}
			if IsStreamFrame(data) {
				if !bytes.Contains(data, []byte(`"wakes":[`)) || bytes.Contains(data, []byte(`"motion"`)) {
					t.Fatal("missing or private stream", id)
				}
				seen[id] = true
			}
			if id != "plain" || !bytes.Contains(data, []byte(`"type":"scene"`)) {
				return
			}
			var scene Scene
			if err := json.Unmarshal(data, &scene); err != nil {
				t.Fatal(err)
			}
			for _, e := range scene.Entities {
				if e.ID != p.ID {
					continue
				}
				if e.Target != "" || e.Wake == (wake{}) || (tick >= 14) != (e.Wake[3] == 0) {
					t.Fatal(tick, e)
				}
				xyz := [3]float64{e.X, e.Y, e.Z}
				for i, v := range []float64{p.velocity.x, p.velocity.y, p.velocity.z} {
					if math.Abs(float64(e.Wake[i])-v*10000) > .500001 || math.Abs(xyz[i]*100-math.Round(xyz[i]*100)) > 1e-7 {
						t.Fatal(tick, i, e, p.velocity)
					}
				}
				seen[id] = true
			}
		})
		if len(seen) != len(listeners) || tick < 14 && p.Target != "37" {
			t.Fatal(tick, p.Target, seen)
		}
	}
}

func TestWakePowerLimit(t *testing.T) {
	w := New()
	p := join(t, w, "engine", 0)
	p.ship.X, p.ship.Y, p.ship.Z = 37, 32, 12
	p.Action = "hold"
	p.throttle = 25
	p.guide.phase = 1 // after the launch ramp has reached the selected ceiling
	for _, hot := range []bool{false, true} {
		m := p.localDrive(p.stats.Drive.cruise(hot))
		p.BoostTicks = 0 // last interval still receives the hot envelope
		p.thrust(m, axis3{100, 0, 0})
		light := p.visibleMotion(Entity{}).Wake[3]
		if light&32767 != 8 || (light&litPulse != 0) != hot {
			t.Fatal(hot, light)
		}
	}
	p.BoostTicks = 8
	p.Action = "idle"
	p.thrust(p.drive(), axis3{})
	if p.visibleMotion(Entity{}).Wake[3] != 0 {
		t.Fatal("active capacitor cannot imply primary thrust while coasting")
	}
}

func TestWakeDeflection(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	join(t, w, "observer", 0)
	if err := w.JoinSession("stream", "stream", 0, nil, "s3"); err != nil {
		t.Fatal(err)
	}
	// Aim at a surveyed face of the apron. Drive 15 ticks,
	// then let residual inertia carry the hull into that face.
	f := p.flightSpace()
	out := f.body.outbound()
	at := flightCenter(&p.grid.port).add(out.mul(6)).add(f.body.x.mul(4.1))
	// Where the apron is open, the first solid face is the freight deck.
	down := out.mul(-(6 + (stationLeadM+stationDepthM)*.001 + 2))
	touch := f.body.cast(at, down, f.radius)
	if !touch.hit() {
		t.Fatal("missing apron")
	}
	at = at.add(down.mul(touch.fraction)).add(out.mul(4.5))
	p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
	w.Command(p.ID, Command{Op: "cruise", Value: 100, Mode: "along", Origin: 1, X: -out.x, Y: -out.y, Z: -out.z})
	hits := 0
	for i := 0; i < 105; i++ {
		if i == 15 {
			w.Command(p.ID, Command{Op: "stop"})
		}
		var packet, legacy bool
		// A 1 Hz audience must hear the transient even between normal updates.
		w.Step(func(id string, data []byte) {
			if id == p.ID || p.contact == ([3]int32{}) {
				return
			}
			if id == "stream" && IsStreamFrame(data) {
				if !bytes.Contains(data, []byte(`"contacts":[`)) {
					t.Fatal("lost contact in stream", i)
				}
				packet = true
			}
			if id != "observer" || !bytes.Contains(data, []byte(`"type":"scene"`)) {
				return
			}
			var scene Scene
			if err := json.Unmarshal(data, &scene); err != nil {
				t.Fatal(err)
			}
			for _, e := range scene.Entities {
				if e.ID != p.ID {
					continue
				}
				if e.Wake[3]&glanced == 0 || e.Wake[3]&32767 != 0 {
					t.Fatal("impact or coast flag", e.Wake)
				}
				for a, c := range e.Touch {
					if d := math.Abs(10000*float64(c) - float64(p.contact[a])); d > 5000 {
						t.Fatal(i, c, p.contact, d)
					}
				}
				legacy = true
			}
		}, 5)
		if p.contact != ([3]int32{}) {
			if !packet || !legacy {
				t.Fatal("missing contact snapshot", i, packet, legacy)
			}
			hits++
			t.Log("impact", i+1, p.contact, p.Speed)
		}
	}
	if hits == 0 || p.Speed != 0 {
		t.Fatal(hits, p.Speed)
	}
}
