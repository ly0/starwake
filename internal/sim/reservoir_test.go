package sim

import (
	"strings"
	"testing"
)

func cloudbankPair(t *testing.T, w *World, ids []string, unstable bool) (*pilot, *pilot, surveySite) {
	t.Helper()
	var s surveySite
	realm := SectorCount + 12
	tier := 3
	if unstable {
		realm = 1
		for realm < SectorCount && nightClass(realm) != 9 {
			realm++
		}
		tier = 7
	}
	for range 200 {
		s = w.hub.createSite(realm, nebula, tier, w.now())
		if unstable && s.flashPower() > 0 || !unstable && s.Seam == 17 {
			break
		}
	}
	if s.Seam == 0 || s.Hearts[1] == 0 || unstable != (s.flashPower() > 0) {
		t.Fatal("seam unavailable", s.Seam)
	}
	w.hub.setSite(s)
	create := func(id string) *pilot {
		p := slotPilot(t, w, id, 0, 0)
		p.Ranks[6] = 4
		p.setStats()
		teachDeck(t, w, p, 97, 1)
		equipGas(t, w, p)
		doDeck(t, w, p, 0, workRequest{Action: "supplyScan"})
		p.grid.command(p, Command{Op: "undock"})
		w.shiftRealm(p, mouth{realm, s.Way}, 1.1)
		standAt(p, 1.1)
		return p
	}
	a, b := create(ids[0]), create(ids[1])
	steps(w, 6)
	if a.grid != b.grid || a.grid.gasNode(1) == nil {
		t.Fatal("two grids")
	}
	return a, b, s
}

func TestCloudbankFormation(t *testing.T) {
	w := New()
	now := justiceClock(w)
	var seen [26]bool
	for realm := 0; realm < SectorCount+reachCount; realm++ {
		band := nightClass(realm)
		for i := range 8 {
			s := w.hub.createSite(realm, nebula, fieldTier(realm, nebula, i), *now)
			if !s.validSeam() {
				t.Fatal("bad seed", realm, s.Seam)
			}
			seen[s.Seam] = true
			if s.Seam == 0 {
				continue
			}
			if band == 7 && (s.Seam > 8 || s.flashPower() != 0) || band == 8 && s.flashPower() != 0 || s.Seam >= 24 && (band != 5 && band != 6) {
				t.Fatal("gas escaped region", band, s.Seam)
			}
			if !strings.Contains(s.title(), "气") && !strings.Contains(s.title(), "雾") {
				t.Fatal(s.title())
			}
			invalid := s
			invalid.Hearts[0]++
			invalid.Ore++
			if invalid.validSeam() {
				t.Fatal("injected cloud units")
			}
			invalid = s
			invalid.Hearts[3] = 20
			if invalid.validSeam() {
				t.Fatal("phantom cloud")
			}
			s.withdrawGas(0, s.Hearts[0])
			if !s.validSeam() || s.Ore != s.Hearts[1] {
				t.Fatal("double draw")
			}
		}
	}
	for i, ok := range seen {
		if !ok {
			t.Fatal("unreachable cloud", i)
		}
	}
	for k := cloudFirst; k < cloudPress; k++ {
		a, b := product(k), product(k+gasGrades)
		if a == nil || b == nil || !a.Field || !b.Field || a.Volume != 10*b.Volume || a.n("twin") != b.ID || b.n("twin") != k || !storesKit(miningStore, a) || !storesKit(miningStore, b) {
			t.Fatal("bad cargo relation", k)
		}
	}
}
func TestCloudbankExtraction(t *testing.T) {
	w := New()
	justiceClock(w)
	a, b, s := cloudbankPair(t, w, []string{"bottle", "retort"}, false)
	z := a.grid
	q := sounding(t, w, a, Command{}, true).Room
	if q == nil || len(q.Clouds) != 2 || q.Clouds[0].Units != 12000 || q.Clouds[1].Units != 6000 || q.Clouds[0].Gap > 1.5 || q.Clouds[1].Gap <= 1.5 || q.Clouds[0].Locked || q.Clouds[0].Product == q.Clouds[1].Product {
		t.Fatal("cloud survey", q)
	}
	if q.Clouds[0].Object != q.Object || q.Clouds[1].Object == q.Object {
		t.Fatal("one object")
	}
	start := Command{Mode: "gas", Ref: s.ID, Target: q.Object, Pulse: 1, Slot: 2}
	sounding(t, w, a, start, false)
	for _, p := range []*pilot{a, b} {
		lockSurvey(t, w, p)
	}
	wrong := start
	wrong.Target = "spoof"
	sounding(t, w, a, wrong, false)
	wrong.Target = q.Clouds[1].Object
	sounding(t, w, a, wrong, false)
	wrong = start
	wrong.Slot = 9
	sounding(t, w, a, wrong, false)
	s = w.hub.stage(s.Realm, s.Way)
	s.withdrawGas(0, s.Hearts[0]-13)
	w.hub.setSite(s)
	for _, p := range []*pilot{a, b} {
		panel := sounding(t, w, p, start, true).Room
		if panel.Collectors[0].Target != q.Object || panel.Collectors[0].Yield != 10 || panel.Drift != 30 {
			t.Fatal("missing cycle", panel.Collectors)
		}
		energy, due := p.Energy, p.intakes
		sounding(t, w, p, start, true)
		if p.intakes != due || energy != p.Energy {
			t.Fatal("duplicate start reserved capacitor twice")
		}
	}
	steps(w, 149)
	first, second := q.Clouds[0].Product, q.Clouds[1].Product
	if a.minedUnits(first)+b.minedUnits(first) != 0 {
		t.Fatal("instant draw")
	}
	steps(w, 1)
	s = w.hub.stage(s.Realm, s.Way)
	if s.Hearts[0] != 0 || s.Ore != 6000 || s.Hearts[1] != 6000 || !s.occupied() || z.riftBeacon != nil || z.secondaryCloud == nil ||
		a.minedUnits(first)+b.minedUnits(first) != 13 || a.minedUnits(second) != 0 || b.minedUnits(second) != 0 {
		t.Fatal("last share", s.Hearts, a.Load, b.Load)
	}
	w = deckReload(t, w)
	a = w.registry[a.ID]
	s = w.hub.stage(s.Realm, s.Way)
	if s.Ore != 6000 || s.Hearts[0] != 0 || !s.validSeam() {
		t.Fatal("restore")
	}
	steps(w, 8)
	z = a.grid
	e := z.secondaryCloud
	if e == nil || z.riftBeacon != nil {
		t.Fatal("regenerated a primary")
	}
	standAt(a, e.X)
	a.ship.Y, a.ship.Z = e.Y, e.Z
	a.Energy = 100
	start.Target = e.ID
	w.Command(a.ID, Command{Op: "lock", Target: e.ID, Origin: a.sector + 1, Item: z.info.Orbit})
	for i := 0; i < 250 && !z.hasFix(a, e); i++ {
		steps(w, 1)
	}
	sounding(t, w, a, start, true)
	steps(w, 90)
	a.ship.Z += 1.6
	steps(w, 2)
	if a.intakes != (intakeTimers{}) || a.minedUnits(second) != 0 {
		t.Fatal("out of range")
	}
	a.ship.Z = e.Z
	sounding(t, w, a, start, true)
	steps(w, 150)
	if a.minedUnits(second) != 10 {
		t.Fatal("wrong cloud after relock", a.Load)
	}
	stop := start
	stop.Pulse = 2
	sounding(t, w, a, stop, true)
	sounding(t, w, a, stop, true)
	steps(w, 155)
	if a.minedUnits(second) != 10 || a.intakes != (intakeTimers{}) {
		t.Fatal("stop restarted")
	}
	s = w.hub.stage(s.Realm, s.Way)
	s.withdrawGas(1, s.Hearts[1]-3)
	w.hub.setSite(s)
	sounding(t, w, a, start, true)
	steps(w, 150)
	s = w.hub.stage(s.Realm, s.Way)
	if s.occupied() || s.Ore != 0 || z.secondaryCloud != nil || a.minedUnits(second) != 13 {
		t.Fatal("not exhausted", s.Hearts, a.Load)
	}
	deckReload(t, w)
}

func TestCloudbankIgnition(t *testing.T) {
	w := New()
	justiceClock(w)
	a, b, s := cloudbankPair(t, w, []string{"spark", "outside"}, true)
	r := sounding(t, w, a, Command{}, true).Room
	if r.Clouds[0].Flash == 0 || r.Clouds[0].Radius != 6 || r.Caution {
		t.Fatal("missing warning", r.Clouds)
	}
	standAt(b, 6.1)
	lockSurvey(t, w, a)
	before := b.Shield + b.Hull
	prev := a.Shield + a.Hull
	z := a.grid
	seed := int(pilotPhase(a.ID)) + int(s.ID) + 1
	for riftMix(seed+71, int(z.launchFrame+150))%100 >= 6 {
		steps(w, 1)
	}
	sounding(t, w, a, Command{Mode: "gas", Pulse: 1, Ref: s.ID, Target: z.riftBeacon.ID, Slot: 2}, true)
	steps(w, 150)
	if b.Shield+b.Hull != before {
		t.Fatal("long range flash")
	}
	if a.Shield+a.Hull >= prev && !a.inCapsule() {
		t.Fatal("no flash", a.Shield, a.Hull)
	}
	if s.Ore-w.hub.stage(s.Realm, s.Way).Ore != 1 {
		t.Fatal("ten cubic metres")
	}
	deckReload(t, w)
}
