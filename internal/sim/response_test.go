package sim

import (
	"bytes"
	"math"
	"testing"
)

// Drive the real simulation at 5 Hz from a non-integral wall second. Count
// contacts from actual shield changes, not the scheduler's private estimate.
func TestResponseFirstEffect(t *testing.T) {
	for _, row := range []struct {
		tier                      int
		ordinary, here, elsewhere int64
	}{
		{5, 19, 9, 24}, {6, 14, 8, 19}, {7, 10, 6, 15}, {8, 7, 4, 12}, {9, 6, 2, 11},
	} {
		system := -1
		for i, v := range geo.Stars {
			if int(math.Round(v.Security*10)) == row.tier && len(v.Ways) > 1 {
				system = i
				break
			}
		}
		if system < 0 {
			t.Fatal("no suitable jurisdiction")
		}
		for state, delay := range []int64{row.ordinary, row.here, row.elsewhere} {
			w := New()
			ms := int64(1928880000873)
			w.millis = func() int64 { return ms }
			w.now = func() int64 { return ms / 1000 }
			p := onSurvey(t, w, "case", system, 0)
			z := p.grid
			q := onSurvey(t, w, "witness", system, 0)
			q.ship.X, q.ship.Y, q.ship.Z = -20, 22, 4
			baseHP := q.Shield
			grid := 0
			if state == 2 {
				grid = 1
			}
			other := onSurvey(t, w, "other", system, grid)
			other.ship.X, other.ship.Y, other.ship.Z = 20, -22, 3
			other.Law.Standing = -475
			// Only the first case has an ordinary marshal present. The other
			// two start with a criminal response on this or a different grid.
			if state > 0 {
				other.Law.Criminal = w.now() + 300
				other.Law.Intercept = ms
				other.Law.Response = w.now()
			} else {
				other.Law.Response = w.now()
			}
			w.Tick(nil)
			if other.escortGuard == nil || (other.escortGuard.Flag == "police") != (state > 0) {
				t.Fatal("control", state, other.Law)
			}
			setSafetyForTest(t, p, safetyOff)
			p.ship.X, p.ship.Y, p.ship.Z = z.port.X, z.port.Y, z.port.Z+4
			acquireForTest(t, z, p, &z.port)
			w.Command(p.ID, actionOn(p, &z.port, criminal))
			w.Tick(nil)
			start := ms
			hp := p.Shield
			if p.Law.Intercept != start+delay*1000 || p.escortGuard != nil || p.Law.Criminal <= w.now() {
				t.Fatal(row, state, p.Law)
			}
			for ms-start < delay*1000 {
				ms += TickMS
				w.Tick(nil)
				elapsed := ms - start
				if (p.escortGuard != nil) != (elapsed >= delay*1000-1000) {
					t.Fatal("arrival", row, state, elapsed)
				}
				if (hp != p.Shield) != (elapsed >= delay*1000) {
					t.Fatal("effect", row, state, elapsed, hp, p.Shield)
				}
				if q.Shield != baseHP {
					t.Fatal("witness affected")
				}
			}
			if p.escortGuard.Target != p.ID || p.escortGuard.Flag != "police" || p.escortGuard.Immortal || p.escortGuard.Shield != officerShield {
				t.Fatal("invalid attribution")
			}
			for range 26 {
				ms += TickMS
				w.Tick(nil)
			}
			w.Leave(other.ID)
			if p.Docked || !p.inCapsule() || p.Law.Intercept != 0 || p.Law.Response != 0 || p.Law.tag(w.now()) != criminal ||
				z.policeHere != 0 || w.sectors[system].policeActive.Load() != 0 {
				t.Fatal("case settlement", row, state, p.Law, z.policeHere, w.sectors[system].policeActive.Load())
			}
			t.Logf("security=0.%d presence=%d first=%ds", row.tier, state, delay)
		}
	}
}

func TestResponseOfflineSettlement(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := join(t, w, "one", 0)
	q := join(t, w, "observer", 0)
	z := p.grid
	p.ship.X, p.ship.Y, p.ship.Z = -18, 20, 8
	z.offense(p, &q.ship, criminal, *now)
	*now += 5
	w.Tick(nil)
	if p.escortGuard == nil || z.policeHere != 1 {
		t.Fatal("absent")
	}
	save := w.Leave(p.ID)
	if z.policeHere != 0 || z.policeActive.Load() != 0 {
		t.Fatal("phantom officer")
	}
	*now += 901
	if err := w.Join(p.ID, p.ID, 0, save); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.Law.tag(*now) != "" || !p.Law.pending(*now) || !z.held(p, "dock", *now) || z.liability(q, &p.ship, *now) != criminal {
		t.Fatal("public timer and pending response merged", p.Law)
	}
	before := q.Shield
	n := 0
	w.Tick(func(id string, b []byte) {
		if id != q.ID || !bytes.Contains(b, []byte(`"type":"scene"`)) {
			return
		}
		n++
		for _, k := range []string{"intercept", "standing", "response", "safety"} {
			if bytes.Contains(b, []byte(`"`+k+`":`)) {
				t.Fatal("private value in public scene", k)
			}
		}
	})
	if n == 0 || p.escortGuard == nil || p.escortGuard.Target != p.ID {
		t.Fatal("pending case lost")
	}
	steps(w, 20)
	if p.Docked || !p.inCapsule() || p.History.Losses != 1 || p.Law.pending(*now) || q.Shield != before {
		t.Fatal("missing or extra settlement", p.Law)
	}
	w.Command(p.ID, Command{Op: "undock"})
	*now += 10
	w.Tick(nil)
	if p.escortGuard != nil || z.policeHere != 0 || p.Law.Response != 0 {
		t.Fatal("double dispatch")
	}
}
