package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// Same site and hover height as the end of a guided entry. Vary only the
// starting bearing and held keys. In particular keep radio intervals where
// terrain protection stops horizontal progress but the aircraft climbs.
func exportCameraPasses(t *testing.T, path string) {
	body, ok := bodyAt(1, 6)
	if !ok {
		t.Fatal("missing training world")
	}
	c := airChart(body)
	start := c.Sites[0].At
	_, level, _ := c.floor(start)
	z := &sector{}
	const headings = 48
	var routes [][]landerState
	for heading := range headings {
		for pattern := range 4 {
			e := &nearFlight{world: c}
			e.At, e.Height = start, level+footHeight+86
			e.Yaw = 2 * math.Pi * float64(heading) / headings
			e.Phase, e.Tick, e.Tilt = "air", 300, 1
			z.landingRadio(e)
			trail := []landerState{e.landerState}
			for tick := range 64 {
				keys := advanceBit
				if pattern&1 != 0 {
					keys |= boostBit
				}
				if pattern >= 2 && tick >= 17 {
					switch {
					case tick < 25:
						keys |= starboardBit
					case tick < 40:
						keys |= portBit
					default:
						keys |= leftBit
					}
				}
				e.Tick++
				e.controls(keys)
				e.pilotage()
				z.landingRadio(e)
				trail = append(trail, e.landerState)
			}
			routes = append(routes, trail)
		}
	}
	data, err := json.Marshal(map[string]any{"chart": c, "routes": routes})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
}
