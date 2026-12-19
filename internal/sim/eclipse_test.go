package sim

import (
	"testing"
)

func TestSkyDistribution(t *testing.T) {
	by := [7]int{}
	strong := 0
	bands := map[[2]int]bool{}
	for id := SectorCount; id < SectorCount+reachCount; id++ {
		e, m := nightField(id)
		if e == 0 && m != 0 || e != 0 && (m < 30 || m > 100) {
			t.Fatal(id, e, m)
		}
		by[e]++
		if nightClass(id) == 13 && (m != 100 || e != 6) {
			t.Fatal("small ship field", id, e, m)
		}
		if nightClass(id) == 4 && m == 100 {
			strong++
		}
		if nightClass(id) == 2 || nightClass(id) == 4 {
			bands[[2]int{laneDestination(id, 0, 318), laneDestination(id, 1, 320)}] = true
		}
	}
	if by != [7]int{1566, 148, 181, 154, 182, 176, 192} || strong != 2 {
		t.Fatal(by, strong)
	}
	if len(bands) != 18 {
		t.Fatal(bands)
	}
	for _, pair := range distantPairs {
		if !bands[pair] {
			t.Fatal(pair)
		}
	}
	for _, pair := range shoalPairs {
		if !bands[pair] {
			t.Fatal(pair)
		}
	}
	t.Log(by, strong, bands)
}
func TestSkyReplacements(t *testing.T) {
	h := clearingHouse{}
	variations := map[int]int{}
	for realm := SectorCount; realm < SectorCount+reachCount; realm++ {
		for j := range laneCount(realm) {
			old := h.seedTunnel(realm, j, 999)
			next := h.seedTunnel(realm, j, 1500)
			if !old.valid(old.Lane, h.Serial) || !next.valid(next.Lane, h.Serial) || next.ID == old.ID || next.Ends[0].Way == old.Ends[0].Way || next.Profile != old.Profile || old.title(0) != next.title(0) {
				t.Fatal("static profile drift", realm, j, old, next)
			}
			a := harbors.Passages[old.Profile]
			if nightClass(realm) == 1 && j == 0 && a[4] > 62000000 {
				t.Fatal("large C1 route", old)
			}
			if old.Ends[1].Realm != next.Ends[1].Realm {
				variations[nightClass(realm)]++
			}
		}
	}
	if len(variations) != 8 {
		t.Fatal("no changing destinations", variations)
	}
	t.Log("replaced exits", h.Serial/2)
}
func TestSkyFlight(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "eclipse-test", 0)
	base := p.stats
	shield, hull := p.MaxShield, p.MaxHull
	for k := 1; k <= 6; k++ {
		realm := SectorCount
		for ; realm < SectorCount+reachCount; realm++ {
			e, m := nightField(realm)
			if e == k && m == 100 {
				break
			}
		}
		if realm == SectorCount+reachCount {
			t.Fatal("no maximum modifier", k)
		}
		w.shiftRealm(p, mouth{realm, farWay(realm, outerPlanet, 1, 0)}, 5)
		p.changeSky()
		if p.skyShift(k) != 1 {
			t.Fatal("no effect", k)
		}
		switch k {
		case 1:
			if p.MaxShield != 2*shield || p.stats.Energy != 2*base.Energy || p.stats.Receiver.Signature != base.Receiver.Signature*2 {
				t.Fatal(k, p.MaxShield)
			}
		case 2:
			if p.stats.Drive.Cruise != base.Drive.Cruise*2 || p.transitFrames(18) != 12 || p.stats.Drive.Inertia != base.Drive.Inertia*1.5 {
				t.Fatal(k)
			}
		case 3:
			if p.stats.Damage != 2*base.Damage || p.stats.Receiver.Range != adjusted(base.Receiver.Range, .5) || p.stats.Receiver.Resolution != base.Receiver.Resolution {
				t.Fatal(k)
			}
		case 4:
			if p.moduleCost(48) != 24 || p.adjustPulse(40) != 20 || p.stats.Link != 2*base.Link || p.stats.Repair != adjusted(base.Repair, .5) {
				t.Fatal(k)
			}
		case 5:
			if p.ecoRepair(100) != 130 || p.stats.Repair != base.Repair || p.stats.Link != base.Link || p.heatGain(50) != 100 {
				t.Fatal(k)
			}
		case 6:
			if p.MaxHull != 2*hull || p.stats.Receiver.Signature != adjusted(base.Receiver.Signature, .5) {
				t.Fatal(k)
			}
		}
		if p.moduleCost(0) != 0 || p.adjustPulse(0) != 0 {
			t.Fatal("zero became nonzero")
		}
		before := p.MaxHull
		p.changeSky()
		if before != p.MaxHull {
			t.Fatal("stacking modifier", k)
		}
	}
	w.shiftRealm(p, mouth{0, 4}, 5)
	p.changeSky()
	if p.MaxHull != hull || p.MaxShield != shield || p.moduleCost(40) != 40 || p.stats.Drive.Cruise != base.Drive.Cruise {
		t.Fatal("leak")
	}
}
