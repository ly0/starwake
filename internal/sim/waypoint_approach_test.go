package sim

import (
	"math"
	"testing"
)

// Use the same approach, throttle and terrain as the server. In
// particular, inspect the undercarriage between the 200 ms updates.
func TestDescentWaypointClearance(t *testing.T) {
	type course struct {
		name                         string
		system, body, site           int
		east, north                  float64
		bearing, span, turn          float64
		speed, side, rise, clearance float64
		flat                         bool
	}
	// The lake is level between the two overlooks. The cliff beyond the
	// second one should be outside the approach even at peak speed.
	lake := course{name: "lake", system: 1, body: 6, east: 1432, north: -544,
		bearing: math.Atan2(280, -169), span: math.Hypot(280, 169), clearance: 91, flat: true}
	turn := lake
	turn.name, turn.turn = "lake from a turn", math.Pi
	for _, trip := range []course{lake, turn,
		{name: "drifting toward shore", system: 1, body: 6, bearing: math.Pi / 4, span: 1512,
			turn: math.Pi / 7, speed: 86, side: -29, clearance: 91},
		{name: "ridge across the route", body: 2, bearing: 29 * math.Pi / 16, span: 2430,
			turn: math.Pi, clearance: 91},
		{name: "fast turn above a shelf", body: 1, site: 2, east: -936.266, north: 645.116,
			bearing: -2.616368, span: 691, turn: 1.18, speed: 280, side: -28, rise: 4, clearance: 111},
	} {
		t.Run(trip.name, func(t *testing.T) {
			body, ok := bodyAt(trip.system, trip.body)
			if !ok {
				t.Fatal("missing chart")
			}
			c := flightChart(body)
			z := &sector{}
			e := &nearFlight{world: c}
			e.At = c.Sites[trip.site].At.offsetMeters(trip.east, trip.north, c.Radius)
			sn, cs := math.Sincos(trip.bearing)
			e.Mark = e.At.offsetMeters(sn*trip.span, cs*trip.span, c.Radius)
			e.Yaw = wrapped(trip.bearing + trip.turn)
			e.Speed, e.Side, e.GroundSpeed = trip.speed, trip.side, math.Hypot(trip.speed, trip.side)
			e.VSpeed = trip.rise
			e.Height = c.surveyLanding(e.At, e.Yaw).Ceiling + trip.clearance
			e.Phase, e.Auto, e.Tick, e.Target, e.Tilt = "air", true, 300, markSlot, 1
			z.landingRadio(e)
			peak, lowest, fastest, high := e.Height, e.Skids, 0., 0.
			for i := 0; i < 180 && e.Auto; i++ {
				before, h, yaw := e.At, e.Height, e.Yaw
				e.Tick++
				e.guide(nil)
				e.pilotage()
				e.guide(nil)
				z.landingRadio(e)
				if e.Message == "地形防撞 · 限速爬升" {
					t.Fatalf("late braking at step %d, %.1f m from point", i, e.Distance)
				}
				peak = max(peak, e.Height)
				fastest = max(fastest, e.VSpeed)
				high = max(high, e.Surface.Ceiling)
				dist, heading := before.fix(e.At, c.Radius)
				n := max(3, int(math.Ceil(dist/8)))
				for k := 1; k <= n; k++ {
					fraction := float64(k) / float64(n)
					at := before.offsetMeters(dist*fraction*math.Sin(heading), dist*fraction*math.Cos(heading), c.Radius)
					support := c.surveyLanding(at, yaw+fraction*wrapped(e.Yaw-yaw)).Ceiling
					lowest = min(lowest, h+(e.Height-h)*fraction-footHeight-support)
				}
			}
			t.Logf("highest %.1f, rise %.1f, clearance %.1f, terrain %.1f, remaining %.1f", peak, fastest, lowest, high, e.Distance)
			if e.Auto || !(e.Distance <= 11 && lowest >= 15) {
				t.Fatal("failed to approach the waypoint safely")
			}
			if trip.flat && (peak > 128 || fastest > 22 || high > 2) {
				t.Fatal("climbing for terrain beyond the waypoint")
			}
			if trip.body == 2 && !(high > 1750 && peak > high) {
				t.Fatal("did not clear the intervening ridge")
			}
		})
	}
}
