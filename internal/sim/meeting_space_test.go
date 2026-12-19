package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// One set of distances for both the pilot's invitation and the independent
// camera projection test. Sample every public position before accepting it.
func TestMeetAllShips(t *testing.T) {
	var radius [hullCount]float64
	var spans [hullCount][hullCount]int
	for i, h := range codex.Hulls {
		radius[i] = approachRadius(&Entity{Kind: "player", Class: i, RimM: (h.RadiusMM + 999) / 1000})
	}
	base := bookmark{Orbit: 33832974, X: -.42, Y: .59, Z: 2.56, Name: "白鹿径"}
	var count int
	var next [hullCount][FleetLimit]axis3
	least := math.Inf(1)
	for a, r := range radius {
		for b, s := range radius {
			m := meetingSpacingM(r, s)
			spans[a][b] = m
			offer := PinOffer{original: base, point: base, spacingM: m}
			if m < 2000 || m%100 != 0 || a < legacyShips && b < legacyShips && m != 2000 {
				t.Fatal("distance", a, b, m)
			}
			for i := range FleetLimit {
				pad, ok := offer.Wing(i + 1)
				if !ok || !pinValid(pad.point) {
					t.Fatal("slot", a, b, i, pad)
				}
				off := axis3{pad.point.X - base.X, pad.point.Y - base.Y, pad.point.Z - base.Z}
				if math.Abs(off.length()-float64(m)/1000) > 1e-6 || off.length() < r+s+.06 {
					t.Fatal("spacing", a, b, i, off)
				}
				next[b][i] = off
				count++
			}
		}
		// Other guests can be in any of the 200 hulls. Every second seat is
		// above the formation, so test every angular separation on the ring.
		for b, s := range radius {
			for c, u := range radius {
				for i := 1; i < FleetLimit; i++ {
					gap := next[b][0].sub(next[c][i]).length() - s - u
					if gap < .06 {
						t.Fatal("intersection", a, b, c, i, gap)
					}
					least = min(least, gap)
				}
			}
		}
	}
	t.Log("reserved", count, "minimum hull separation", least, "km")
	if path := os.Getenv("STARWAKE_MEET_SPAN"); path != "" {
		data, err := json.Marshal(spans)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
}

// A formation invitation belongs to its original spacing. A refit or
// a ship change can only make an unaccepted slot unsafe, never move it.
func TestMeetLargeReplacement(t *testing.T) {
	w := New()
	a, b := join(t, w, "host", 0), join(t, w, "guest", 1)
	mark := bookmark{Orbit: 33832974, X: -.42, Y: .59, Z: 2.56, Name: "远航"}
	a.Markers = []bookmark{mark}
	invite := func() PinOffer {
		q, err := w.OfferPin(a.ID, b.ID, backToMark(a.Markers[0], 0, 0))
		if err != nil {
			t.Fatal(err)
		}
		return q
	}
	q := invite()
	slot, ok := q.Wing(2)
	if !ok || q.WingMetres() != 2000 {
		t.Fatal("light pair")
	}
	b.ship.Class = 199
	b.ship.RimM = (codex.Hulls[199].RadiusMM + 999) / 1000
	if _, _, err := w.AcceptPin(a.ID, b.ID, slot); err != ErrMeetHull || len(b.Markers) != 0 {
		t.Fatal("stale fit", err)
	}
	q = invite()
	slot, ok = q.Wing(2)
	if !ok || q.WingMetres() <= 20000 {
		t.Fatal("missing wide berth", q)
	}
	if _, fresh, err := w.AcceptPin(a.ID, b.ID, slot); err != nil || !fresh || b.Markers[0] != slot.point {
		t.Fatal("wide berth", err)
	}
	a.Markers[0].X = 45
	edge := invite()
	if _, ok := edge.Wing(2); ok {
		t.Fatal("formation outside usable area")
	}
	if _, fresh, err := w.AcceptPin(a.ID, b.ID, edge); err != nil || !fresh || b.Markers[1] != a.Markers[0] {
		t.Fatal("unaltered bookmark", err)
	}
}
