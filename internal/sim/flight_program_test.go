package sim

import "testing"

// Match the instructions shown on the flight deck to the authoritative
// result of an abort, including a command arriving exactly at 8,100 m.
func TestDescentAbortAltitude(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "flare", 7)
	e := rollOut(t, w, p)
	for _, phase := range []string{"entry", "climb"} {
		for _, alt := range []float64{8099.99, 8100, 8100.01} {
			e.leg(phase, e.At, 300, 60)
			e.Height = alt
			e.Auto = phase == "entry"
			e.Recall = phase == "climb"
			radio(w, p, "input", advanceBit|boostBit)
			if e.keys != 0 || e.Throttle != 0 {
				t.Fatal("throttle during leg", phase, alt)
			}
			radio(w, p, "brake")
			if e.Auto || e.Recall || e.Height != alt || e.keys != 0 {
				t.Fatal("retained order or changed altitude", phase, alt)
			}
			if alt > 8100 {
				if e.Phase != "climb" || e.Legs == 0 || e.goal != floatOrbit {
					t.Fatal("expected a powered return", phase, e.Phase, alt)
				}
			} else if e.Phase != "air" || e.Legs != 0 || e.Tilt != 1 {
				t.Fatal("expected hover", phase, e.Phase, alt)
			}
		}
	}
	for _, phase := range []string{"depart", "board", "coast", "lift", "settle"} {
		e.leg(phase, e.At, 1000, 60)
		radio(w, p, "brake")
		expected := map[string]string{"depart": "depart", "board": "board", "coast": "orbit", "lift": "air", "settle": "air"}
		if e.Phase != expected[phase] {
			t.Fatal(phase, e.Phase)
		}
	}
}
