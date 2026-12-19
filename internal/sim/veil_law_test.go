package sim

import (
	"encoding/json"
	"testing"
)

// Fly through an actual gate while being followed at the departure end.
// A marshal dispatch is local; public outlaw status is not. In particular,
// seeing a marshal pursue a neutral pilot never creates third-party rights.
func TestGateVeilPursuit(t *testing.T) {
	for _, row := range []struct {
		score     int
		tag       string
		liability string
		linger    bool
	}{
		{-495, "outlaw", "", false},
		{-494, "", criminal, false},
		{-500, "outlaw", "", true},
		{-400, "", criminal, true},
	} {
		w := New()
		now := justiceClock(w)
		p := ringPilot(t, w, 0, 16, "traveller", "s3")
		q := ringPilot(t, w, 16, 0, "witness", "")
		p.Law = justice{Standing: row.score, Response: *now}
		p.ship.X, p.ship.Y, p.ship.Z = gateX+2, gateY, 0
		w.Tick(nil)
		if p.escortGuard == nil || p.escortGuard.Flag != "marshal" {
			t.Fatal("start pursuit", row, p.Law)
		}
		w.Command(p.ID, gateOrderForTest(0, 16, false))
		w.Tick(nil)
		z := q.grid
		if p.grid != z || z.info.Security != .8 || p.escortGuard != nil || !p.receiving() || p.Law.Response != 0 || !z.factionPursuit(p) {
			t.Fatal("crossing", row, p.Law, p.sector, p.entry)
		}
		sample := func(visible, guard bool) {
			t.Helper()
			var s Scene
			w.Tick(func(id string, raw []byte) {
				if id != q.ID {
					return
				}
				var ss Scene
				if json.Unmarshal(raw, &ss) == nil && ss.Type == "scene" {
					s = ss
				}
			})
			if s.Type != "scene" || len(s.Local) != 2 || len(s.Reception) != 0 {
				t.Fatal("local", row, s.Type, len(s.Local), s.Reception)
			}
			ship, duty := false, false
			for _, e := range s.Entities {
				if e.ID == p.ID {
					ship = true
					if e.Flag != row.tag {
						t.Fatal("incorrect legal status", row, e.Flag)
					}
				}
				if e.Target == p.ID && e.Kind == "guard" {
					duty = true
					if e.Flag != "marshal" {
						t.Fatal("wrong authority", row, e.Flag)
					}
				}
			}
			if ship != visible || guard != duty || visible == p.receiving() || (p.escortGuard != nil) != guard {
				t.Fatal("visibility", row, ship, duty, p.Law, p.entry)
			}
			want := row.liability
			if !visible {
				want = forbidden
			}
			if got := z.liability(q, &p.ship, *now); got != want {
				t.Fatal("third-party rights", row, got, want)
			}
		}
		sample(false, false)
		*now += 35
		sample(false, false)
		if p.Law.Response != 0 {
			t.Fatal("hidden dispatch", p.Law)
		}
		if row.linger {
			*now += 25
		} else {
			w.Command(p.ID, unmaskOrder(p))
		}
		sample(true, false)
		if p.Law.Response != *now+5 {
			t.Fatal("local response not scheduled", p.Law)
		}
		*now += 4
		sample(true, false)
		*now++
		sample(true, true)
		if z.policeHere != 0 || w.sectors[p.sector].policeActive.Load() != 0 {
			t.Fatal("marshal counted as criminal response")
		}
	}
}

func TestGateVeilKeepsSentence(t *testing.T) {
	// A normal criminal cannot jump. Check the persistence/migration
	// boundary separately, including cases with expired public timers.
	for _, law := range []justice{
		{Response: 120, Intercept: 121000},
		{Criminal: 190, Response: 165},
		{Criminal: 180, Response: 135, Intercept: 136000},
	} {
		p := &pilot{}
		p.Law = law
		p.leaveJurisdiction(130)
		if p.Law != law {
			t.Fatal("criminal case lost", law, p.Law)
		}
	}
}

// One traveller, an observer in the same gate grid, a station observer,
// and three compact modes. A scope is resent for an offence transition,
// even when every ship in an observer's grid is unchanged.
func TestLocalTemporaryFlagAcrossGrids(t *testing.T) {
	w := New()
	now := justiceClock(w)
	station := join(t, w, "station", 16)
	viewers := []*pilot{station}
	for i, mode := range []string{"", "s1", "s2", "s3"} {
		viewers = append(viewers, ringPilot(t, w, 16, 0, "observer"+mode, mode))
		if i != 0 {
			id := "terminal" + mode
			if err := w.JoinSession(id, id, 16, nil, mode); err != nil {
				t.Fatal(err)
			}
			viewers = append(viewers, w.registry[id])
		}
	}
	p := arriveTogether(t, w, "s3")[0]
	viewers = append(viewers, p)
	p.Law.Standing = -495
	revision := w.sectors[16].localRevision
	check := func(flag string, transition bool) {
		t.Helper()
		seen := map[string]bool{}
		read := func(id string, data []byte) {
			if IsPackedSelf(data) || IsStreamFrame(data) {
				return
			}
			var raw struct {
				Type     string
				Local    []map[string]any
				Entities []Entity
				Base     []Entity
			}
			if json.Unmarshal(data, &raw) != nil || raw.Type != "scope" && raw.Type != "scene" {
				return
			}
			if len(raw.Local) != len(viewers) {
				t.Fatal("roster count", id, len(raw.Local))
			}
			for _, row := range raw.Local {
				want := ""
				if row["id"] == p.ID {
					want = flag
				}
				// A system lane may have already emitted its root snapshot
				// when a child grid changes a flag later in the same tick.
				if row["id"] == p.ID && (row["flag"] == flag || flag == "" && row["flag"] == nil) {
					seen[id] = true
				}
				for k := range row {
					if k != "id" && k != "name" && k != "flag" {
						t.Fatal("roster leak", row)
					}
				}
				if tag := row["flag"]; tag != nil && (tag != suspect && tag != criminal || want == "" && row["id"] != p.ID) {
					t.Fatal("non-public flag", row)
				}
			}
			for _, e := range append(raw.Base, raw.Entities...) {
				if id != p.ID && (e.ID == p.ID || e.Target == p.ID) {
					t.Fatal("concealed contact", id, e)
				}
			}
		}
		w.Tick(read)
		w.Tick(read)
		if transition || flag == "" && p.GateWait == handoffTicks-2 {
			for _, v := range viewers {
				if !seen[v.ID] {
					t.Fatalf("%s never saw public flag %q (%v)", v.ID, flag, seen)
				}
			}
		}
		if transition {
			revision++
		}
		if w.sectors[16].localRevision != revision || !p.receiving() {
			t.Fatal("revision or visibility", revision, w.sectors[16].localRevision, p.entry)
		}
	}
	check("", false)
	p.Law.Suspect = *now + 4
	check(suspect, true)
	*now += 1
	p.Law.Suspect = *now + 8
	check(suspect, false)
	p.Law.Criminal, p.Law.Suspect = *now+3, 0
	check(criminal, true)
	*now += 3
	check("", true)
	if p.Law.tag(*now) != "outlaw" {
		t.Fatal("temporary expiry erased permanent flag")
	}
}
