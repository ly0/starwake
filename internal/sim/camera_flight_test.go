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
func exportCameraPasses(t *testing.T, path, scene string) {
	t.Helper()
	// Cover both the primary aprons and the outlying survey fields.
	field, ok := map[string]struct{ realm, body, pad, bearings int }{
		"cameraProof": {1, 6, 0, 48},
		"redsalt":     {0, 1, 0, 48},
		"lava":        {0, 10, 0, 12},
		"ice":         {0, 5, 0, 12},
		"ocean":       {0, 3, 0, 12},
		"terminal":    {0, 3, 0, 1},
		"rock":        {0, 2, 0, 12},
		"valley":      {1, 6, 1, 12},
		"coast":       {1, 6, 2, 12},
		"blueice":     {0, 5, 1, 12},
		"iceShelf":    {0, 5, 2, 12},
		"cinder":      {0, 10, 1, 12},
		"mare":        {0, 2, 1, 12},
		"coral":       {0, 3, 2, 12},
	}[scene]
	if !ok {
		t.Fatalf("unknown camera scene %q", scene)
	}
	body, ok := bodyAt(field.realm, field.body)
	if !ok {
		t.Fatal("missing training world")
	}
	c := flightChart(body)
	if !c.solid() || field.pad >= len(c.Sites) {
		t.Fatalf("missing landing field for %q", scene)
	}
	if scene == "terminal" {
		c.Terminal = freightTerminal(c)
		c.Ports = &landingPermit{Built: 1, Open: 1, Mills: [3]uint16{1<<13 | 1<<10 | 1<<11 | 1<<12 | 341}}
	}
	start := c.Sites[field.pad].At
	_, level, _ := c.floor(start)
	z := &sector{}
	var routes [][]landerState
	for heading := range field.bearings {
		for pattern := range 4 {
			e := &nearFlight{world: c}
			e.At, e.Height = start, level+footHeight+86
			e.Yaw = 2 * math.Pi * float64(heading) / float64(field.bearings)
			if scene == "terminal" {
				e.Yaw = c.Terminal.Bearing
			}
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
