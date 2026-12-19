package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

// One stationary observer and one compressed client at each end.
// Never infer a launch from disconnecting, retargeting or docking.
func TestFoldIllumination(t *testing.T) {
	for _, stride := range []int{1, 2, 5} {
		t.Run(fmt.Sprint(stride), func(t *testing.T) {
			w := New()
			p := join(t, w, "voyager", 0)
			port := join(t, w, "port-watch", 0)
			if err := w.JoinSession("port-stream", "ps", 0, nil, "s3"); err != nil {
				t.Fatal(err)
			}
			gate := ringPilot(t, w, 0, 16, "arch-watch", "")
			ringPilot(t, w, 0, 16, "arch-stream", "s3")
			elsewhere := ringPilot(t, w, 0, 224, "unrelated", "")
			join(t, w, "next-system", 16)
			p.ship.X, p.ship.Y, p.ship.Z = .123, -.782, 1.9051
			c := Command{Op: "arrivalOrbit", Value: gate.grid.info.Orbit, Lane: laneAbove, Origin: 1, RangeKM: 15}
			w.Command(p.ID, c)
			first := p.turn.to.vector()
			steps(w, spoolTicks-1)
			w.Command(p.ID, Command{Op: "stop"})
			if len(port.grid.lights) != 0 || len(gate.grid.lights) != 0 || p.Action != "idle" {
				t.Fatal("cancel flashed")
			}
			w.Command(p.ID, c)
			track := port.grid.pilotTrack(p)
			if p.Alignment.Left != 1 {
				t.Fatal("lost prior acceleration")
			}
			exit := w.frame + 1
			aim := p.turn.to
			// Reissuing the order may select a different clear departure
			// tangent. Superpose the last tick's change in thrust over
			// the original constant acceleration and its residual drift.
			spot := axis3{.123, -.782, 1.9051}.add(first.mul(starterDistance(spoolTicks)))
			spot = spot.add(aim.vector().sub(first).mul(starterDistance(1)))
			at := func(x float64) float64 { return math.Round(x*100) / 100 }
			arrive := exit + uint64(p.voyage.Frames) + 1
			counts := map[string]int{}
			for w.frame < arrive+2*foldLightFrames {
				w.Step(func(id string, b []byte) {
					if id == p.ID || !bytes.Contains(b, []byte(`"lights":[`)) {
						return
					}
					inbound := id == "arch-watch" || id == "arch-stream"
					packed := id == "arch-stream" || id == "port-stream"
					if !inbound && id != "port-watch" && id != "port-stream" {
						t.Errorf("wrong grid %s", id)
						return
					}
					want := FoldLight{Ship: p.ID, Frame: exit, X: at(spot.x), Y: at(spot.y), Z: at(spot.z), Face: aim}
					if inbound {
						want = FoldLight{Ship: p.ID, Frame: arrive, X: -7.8, Y: 10.4, Z: at(15 + gate.grid.gate.rim()), Face: initialHeading.turned(foldDirection(track, true)), Arriving: true}
						// A vertical arrival retains the last measured bearing.
						want.Face[0] = aim[0]
					}
					if w.frame < want.Frame || w.frame-want.Frame >= foldLightFrames {
						t.Errorf("stale or premature %d %+v", w.frame, want)
					}
					content, _ := json.Marshal([]FoldLight{want})
					if packed != IsStreamFrame(b) || !bytes.Contains(b, content) {
						t.Errorf("bad receipt %s %s", id, content)
					}
					if !packed {
						var r Scene
						if json.Unmarshal(b, &r) != nil || len(r.Lights) != 1 || r.Lights[0] != want || len(r.Pulses) != 0 {
							t.Errorf("plain %s %+v", id, r.Lights)
						}
					}
					counts[id]++
				}, stride)
			}
			if len(counts) != 4 || len(elsewhere.grid.lights) != 0 || p.grid != gate.grid {
				t.Fatal("missing recipient", counts, p.Self)
			}
			if stride == 1 {
				for k, n := range counts {
					if n != foldLightFrames {
						t.Fatal(k, n)
					}
				}
			}
			if len(port.grid.lights) != 0 || len(gate.grid.lights) != 0 {
				t.Fatal("expired")
			}
			w.Leave(p.ID)
			steps(w, 1)
			if len(gate.grid.lights) != 0 {
				t.Fatal("disconnect cannot flash")
			}
		})
	}
}

func TestFoldLightBound(t *testing.T) {
	w := New()
	p := join(t, w, "lead", 0)
	z := p.grid
	z.traceFold(p, 3, true)
	if len(z.lights) != 0 {
		t.Fatal("alone")
	}
	join(t, w, "watch", 0)
	for i := 0; i < foldLightLimit+14; i++ {
		p.ship.X = float64(i)
		z.traceFold(p, 9, i%2 == 0)
	}
	if len(z.foldLights(10)) != foldLightLimit || z.lights[0].X != 14 {
		t.Fatal("burst", z.lights)
	}
	if len(z.foldLights(9+foldLightFrames)) != 0 {
		t.Fatal("late")
	}
}
