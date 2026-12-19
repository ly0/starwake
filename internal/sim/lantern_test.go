package sim

import (
	"strings"
	"testing"
)

func landmark(t *testing.T, w *World, form int) surveySite {
	t.Helper()
	target := SectorCount + 358
	for {
		if f, _ := nightField(target); f == 0 {
			break
		}
		target++
	}
	k := skirmish
	switch form {
	case 5, 6:
		k = dataVault
	case 7, 8:
		k = artifact
	case 9:
		k = derelict
	}
	for i := 0; i < 128; i++ {
		s := w.hub.createSite(target, k, 2, w.now())
		if s.Reef == form {
			w.hub.setSite(s)
			return s
		}
	}
	t.Fatal("missing landmark", form)
	return surveySite{}
}
func TestEnclaveMix(t *testing.T) {
	w := New()
	now := justiceClock(w)
	for _, realm := range []int{0, SectorCount, SectorCount + 358, SectorCount + 895, SectorCount + 1401, SectorCount + reachCount - 1} {
		cl := nightClass(realm)
		count := map[int]int{}
		for _, k := range []int{skirmish, dataVault, artifact, derelict} {
			for i := 0; i < 256; i++ {
				s := w.hub.createSite(realm, k, 2, *now)
				count[s.Reef]++
				if !s.validEnclave() || s.Reef != 0 && (!s.guards(s.Way) || !s.splitWatch() || !strings.Contains(s.title(), enclaves[s.Reef].Name)) {
					t.Fatal("inconsistent", cl, k, s.Reef, s.title())
				}
				if k == dataVault || k == artifact {
					if s.guards(s.Way) != (s.Reef > 0 || cl == 4) {
						t.Fatal("wrong detail", cl, k, s.Reef)
					}
				}
				if s.Reef > 0 {
					s.Reef = (s.Reef % 9) + 1
					if s.validEnclave() {
						t.Fatal("mutated landmark", cl, k, s.Reef)
					}
				}
			}
		}
		if cl < 1 || cl > 3 {
			if len(count) != 1 || count[0] == 0 {
				t.Fatal("unexpected", cl, count)
			}
			continue
		}
		if cl == 1 && count[6] != 0 {
			t.Fatal("C1 fourth wave")
		}
		for i := 0; i < 10; i++ {
			if count[i] == 0 && (cl > 1 || i != 6) {
				t.Fatal(cl, i, count)
			}
		}
	}
}

func TestEnclaveRelief(t *testing.T) {
	w := New()
	justiceClock(w)
	a := launchSurvey(t, w, "argonaut", 0)
	b := launchSurvey(t, w, "beagle", 0)
	s := landmark(t, w, 6)
	for i, p := range []*pilot{a, b} {
		w.shiftRealm(p, mouth{s.Realm, s.Way}, float64(4+i))
	}
	z := a.grid
	for i := 0; i < 30 && (z.space.raid == nil || z.space.raid.Next > 0); i++ {
		steps(w, 1)
	}
	r := z.space.raid
	if r == nil || r.Reef != 6 || r.Waves != 4 || len(r.units) < 2 || r.ward == nil || !r.ward.split {
		t.Fatal("wrong watch", r)
	}
	start := w.frame
	steps(w, 1)
	var low uint64
	marks := map[*pilot]int{}
	for _, u := range r.units {
		if u.HP <= 0 || u.field.primary == nil || u.field.acquired <= w.frame || u.Action != "approach" {
			t.Fatal("instant targeting", u.field, u.Action)
		}
		marks[u.field.primary]++
		if low == 0 || low > u.field.acquired {
			low = u.field.acquired
		}
	}
	if marks[a] == 0 || marks[b] == 0 {
		t.Fatal("concentration", marks)
	}
	for w.frame < low-1 {
		steps(w, 1)
	}
	for _, u := range r.units {
		if u.Action == "attack" {
			t.Fatal("early", w.frame-start)
		}
	}
	steps(w, 1)
	count := 0
	for _, u := range r.units {
		if u.Action == "attack" {
			count++
		}
	}
	if count == 0 {
		t.Fatal("no contacts", w.frame-start)
	}
	for i := 1; i <= 3; i++ {
		if r.Wave != i || r.Next != 0 || r.Remaining != len(r.units) {
			t.Fatal(i, r.raidState)
		}
		if i == 3 {
			if r.Remaining != 1 || r.units[0].Kind != "warden" {
				t.Fatal(r.units)
			}
			u := r.units[0]
			z.hitInvader(a, &u.Entity, u.HP-1)
			if r.Next != 0 || r.Remaining != 1 || u.HP != 1 {
				t.Fatal("advanced before elimination")
			}
		}
		for _, u := range r.units {
			z.hitInvader(a, &u.Entity, 10000)
		}
		s = w.hub.stage(s.Realm, s.Way)
		if r.Next != 20 || s.Wave != i || s.clearing(s.Way) {
			t.Fatal("premature clear", i, r.Next, s)
		}
		if i < 3 {
			steps(w, 20)
		}
	}
	w = deckReload(t, w)
	a, b = w.registry[a.ID], w.registry[b.ID]
	z = a.grid
	if b.grid != z {
		t.Fatal("separated")
	}
	steps(w, 17)
	r = z.space.raid
	if r == nil || r.Wave != 4 || r.Remaining != 4 || r.Reef != 6 {
		t.Fatal("missing last wave after snapshot", r)
	}
	if d := sounding(t, w, b, Command{}, true).Room; d.Open || d.Waves != 4 || d.Objective == "" {
		t.Fatal(d)
	}
	beatSurvey(t, w, a)
	w = deckReload(t, w)
	steps(w, 22)
	for _, p := range []*pilot{w.registry[a.ID], w.registry[b.ID]} {
		d := sounding(t, w, p, Command{}, true).Room
		if p.grid.space.raid != nil || d == nil || !d.Open || d.Reef != 6 {
			t.Fatal("progress lost", d)
		}
	}
	t.Logf("first lock after %d ticks, %d independent pilots, 4th wave and clearance reloaded", low-start, len(marks))
}
func TestEnclaveSensor(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := launchSurvey(t, w, "obsidian", 0)
	s := landmark(t, w, 6)
	w.shiftRealm(a, mouth{s.Realm, farWay(s.Realm, outerPlanet, 1, 0)}, 5)
	for _, f := range []surveySite{s, w.hub.createSite(s.Realm, nebula, 1, *now), func() surveySite {
		for {
			v := w.hub.createSite(s.Realm, artifact, 1, *now)
			if v.Reef == 0 {
				return v
			}
		}
	}()} {
		expected := map[int]string{dataVault: "guard", nebula: "delayed", artifact: "archive"}[farKind(f.Way)]
		for _, level := range []int{0, 2499, 2500, 7499, 7500, 10000} {
			a.Readings = []fixRecord{{Realm: f.Realm, Way: f.Way, ID: f.ID, Percent: level}}
			q := a.scanRow(f, false)
			if (q.Group != "") != (level >= 2500) || (q.Title != "") != (level >= 7500) || q.Known != (level == 10000) || level >= 7500 && q.Danger != expected || level < 7500 && q.Danger != "" {
				t.Fatal(level, q)
			}
			cleared := f
			cleared.Clear = 1
			if r := a.scanRow(cleared, false); r.Danger != q.Danger || r.Title != q.Title {
				t.Fatal("activity leaked from unvisited grid", level, q, r)
			}
		}
	}
}
func TestDelayedSeam(t *testing.T) {
	for _, kind := range []int{outcrop, frostField} {
		w := New()
		now := justiceClock(w)
		a := launchSurvey(t, w, "ruby", 0)
		b := launchSurvey(t, w, "mica", 0)
		realm := SectorCount
		if kind == frostField {
			for !shattered(realm) {
				realm++
			}
		}
		s := w.hub.createSite(realm, kind, 2, *now)
		w.hub.setSite(s)
		w.shiftRealm(a, mouth{realm, farWay(realm, outerPlanet, 1, 0)}, 5)
		steps(w, 6)
		standAt(a, 1)
		a.Energy = 100
		if !a.grid.departSignal(a, s.Way, 0) {
			t.Fatal("warp")
		}
		w.Command(a.ID, Command{Op: "stop"})
		deadline := w.hub.stage(realm, s.Way).Watch
		if deadline < *now+900 || deadline > *now+1200 {
			t.Fatal("first alignment did not trigger", kind, deadline-*now)
		}
		*now = deadline - 1
		for _, p := range []*pilot{a, b} {
			w.shiftRealm(p, mouth{realm, s.Way}, 3)
		}
		w = deckReload(t, w)
		a, b = w.registry[a.ID], w.registry[b.ID]
		steps(w, 12)
		if q := sounding(t, w, b, Command{}, true).Room; !q.Caution || !q.Open || q.Ore != s.Ore || b.grid.space.raid != nil {
			t.Fatal(q)
		}
		*now = deadline
		steps(w, 18)
		if r := a.grid.space.raid; r == nil || r.Waves != 1 || r.Wave != 1 || r.Remaining < 1 {
			t.Fatal(kind, r)
		}
		beatSurvey(t, w, b)
		*now += 600
		w = deckReload(t, w)
		a = w.registry[a.ID]
		steps(w, 18)
		if q := sounding(t, w, a, Command{}, true).Room; q.Caution || !q.Open || q.Ore != s.Ore || a.grid.space.raid != nil {
			t.Fatal("seam rerolled", q)
		}
		quiet := w.hub.createSite(0, outcrop, 2, *now)
		w.hub.setSite(quiet)
		w.hub.alertSite(0, quiet.Way, *now)
		if w.hub.stage(0, quiet.Way).Watch != 0 {
			t.Fatal("armed local seam")
		}
	}
}
