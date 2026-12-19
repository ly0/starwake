package sim

import (
	"math"
	"os"
	"testing"
)

type shippingSurvey struct {
	sites, spawns, steps, bends, tight, arrivals, launches int
}

func TestTrafficHulls(t *testing.T) {
	cases := [...]Entity{
		{Kind: "warden"}, {Kind: "guard"}, {Kind: "trader"}, {Kind: "pirate", ID: "p1"}, {Kind: "pirate", ID: "o9-p2"},
		{Kind: "raider"}, {Kind: "raider", Variant: 2}, {Kind: "raider", Variant: 3}, {Kind: "trader", Variant: 2}, {Kind: "trader", Variant: 3}, {Kind: "trader", Variant: rescueVariant},
		{Kind: "guard", Flag: "sentry"}, {Kind: "guard", Flag: "marshal"}, {Kind: "guard", Flag: "police"},
	}
	if len(cases) != len(portLibrary().traffic) {
		t.Fatal("incomplete NPC hull coverage")
	}
	for i, a := range cases {
		if trafficHull(&a) != i || portLibrary().traffic[i] <= .01 {
			t.Fatal("unmatched hull", i, a)
		}
	}
	if trafficHull(&Entity{Kind: "pirate", ID: "p2"}) != 4 {
		t.Fatal("second hull at home station")
	}
}

// Re-sweep actual published paths with the hull radius, independently of
// routing decisions. If a cargo job changes leg, it must first be at rest
// inside the correct service sphere. A bend is never a delivery.
func (s *shippingSurvey) visit(t *testing.T, z *sector, phase uint64, survey bool) {
	t.Helper()
	s.sites++
	body := z.solid()
	var radii [4]float64
	for j, a := range z.crew {
		if a.HP <= 0 {
			continue
		}
		r := portLibrary().traffic[trafficHull(&a.Entity)] + hullPadding
		radii[j] = r
		s.spawns++
		if body.occupied(axis3{a.X, a.Y, a.Z}, r) || body.occupied(axis3{a.home.X, a.home.Y, a.home.Z}, r) {
			t.Fatal(z.info, j, "spawn or respawn obstructed")
		}
	}
	trips := 0
	for k := 0; k < 1200; k++ {
		before := z.crew
		z.runCrew(phase + uint64(k))
		for j, a := range z.crew {
			if a.HP <= 0 {
				continue
			}
			s.steps++
			b := &before[j]
			old := axis3{b.X, b.Y, b.Z}
			d := axis3{a.X, a.Y, a.Z}.sub(old)
			if a.helm.lights&glanced != 0 || body.cast(old, d, radii[j]).hit() || body.occupied(old, radii[j]) {
				t.Fatal("unexpected contact", z.info, j, k, old, d)
			}
			if a.Kind != "trader" {
				continue
			}
			if b.helm.lane == nil && a.helm.lane != nil && a.helm.lane.bend {
				if len(a.helm.lane.orders) > 0 {
					s.bends++
				} else {
					s.tight++
				}
			}
			if a.helm.velocity.length() > 1.200001 {
				t.Fatal("thrust limit", z.info, k, a.helm.velocity)
			}
			if b.Target == "" || b.Target == a.Target {
				continue
			}
			if a.helm.velocity.length() > 1e-8 || distance(&a.Entity, z.objects[b.Target]) > 1.000001 {
				t.Fatal("premature cargo exchange", z.info, b.Target, a.Target, a.helm.velocity)
			}
			s.arrivals++
			trips++
		}
		// No permanent pirate ships are parked at stations or secure gates.
		// Observe the real population for at least 66 simulated seconds per
		// site to keep the swept-volume check above 16 million live steps.
		if survey && k+1 >= 330 && (trips >= 3 || z.port.Kind != "station") {
			break
		}
	}
	if z.port.Kind == "station" && trips < 3 {
		t.Fatal("stranded", z.info, trips)
	}
}

func TestTrafficAtEveryModel(t *testing.T) {
	w := New()
	var s shippingSurvey
	for _, z := range physicalExamples(t, w) {
		s.visit(t, z, 0, false)
		s.boat(t, z)
	}
	t.Logf("%+v", s)
	if s.sites != structureCount || s.spawns != 2*gateModelStart+3 || s.steps != s.spawns*1200 || s.bends == 0 {
		t.Fatal("missing coverage", s)
	}
	// Separately retain collision coverage for incursion ships near all
	// station hull layouts without making them permanent residents.
	var incursions shippingSurvey
	for _, z := range physicalExamples(t, New()) {
		if z.port.Kind == "station" {
			drillAtBerth(t, z)
		}
		incursions.visit(t, z, 0, false)
	}
	if incursions.steps != (4*gateModelStart+3)*1200 {
		t.Fatal("lost incursion coverage", incursions)
	}
}

// One live launch per site. Compare its route forecast with the exact
// tick of arrival, and sweep all eleven possible arrival bands.
func (s *shippingSurvey) boat(t *testing.T, z *sector) {
	t.Helper()
	id, i := z.info.ID, z.info.Orbit
	hub := z.launchHub()
	// The helm steers to a centre radius. The operations display and
	// jump envelope use clearance to the gate. Check both independently.
	wantGap := 1.48
	if hub.Kind == "gate" {
		wantGap = 2.12
	}
	r := launchCenterRange(hub)
	if math.Abs(r-(wantGap+float64(hub.RimM)/1000)) > 1e-12 {
		t.Fatal("launch service radius", z.info, r, wantGap, hub.RimM)
	}
	m := npcDrive(launchClass, 1400)
	for k := 1; k <= 11; k++ {
		l := ConvoyLeg{Ref: 1, System: id, To: i}
		q := l.seat("survey", k).point()
		b := &pilotBoat{Entity: Entity{Kind: "trader", Variant: 3, X: q.x, Y: q.y, Z: q.z}}
		f := z.trafficSpace(&b.Entity)
		land := f.serviceLane(q, axis3{hub.X, hub.Y, hub.Z}, r)
		if land.bend || f.body.cast(q, land.stop.sub(q), f.radius).hit() || k == id%11+1 {
			s.launches++
			ticks := z.launchTicks(b, hub, m, r)
			for j := 1; j <= ticks; j++ {
				start := axis3{b.X, b.Y, b.Z}
				_, done := z.guideBerth(&b.helm, &b.Entity, hub, m, r)
				if b.helm.lights&glanced != 0 || f.body.cast(start, axis3{b.X, b.Y, b.Z}.sub(start), f.radius).hit() {
					t.Fatal("launch contact", z.info, k)
				}
				if done != (j == ticks) {
					t.Fatal("arrival clock", z.info, k, j, ticks)
				}
			}
			center, gap := centerDistance(&b.Entity, hub), distance(&b.Entity, hub)
			if math.Abs(center-r) > 1e-7 || math.Abs(gap-wantGap) > 1e-7 || b.helm.velocity.length() > 1e-8 {
				t.Fatal("incorrect standby", z.info, k, center, r, gap, wantGap, b.helm.velocity)
			}
		}
	}
}

func TestTrafficAcrossMap(t *testing.T) {
	if os.Getenv("STARWAKE_TRAFFIC_LANES") == "" {
		t.Skip("full flight survey available with STARWAKE_TRAFFIC_LANES=1")
	}
	w := New()
	var s shippingSurvey
	for id, star := range geo.Stars {
		host := &w.sectors[id]
		host.init()
		for i := range star.Ways {
			if !hasStation(id, i) && exitAt(id, i) < 0 {
				continue
			}
			z := host.arrival(i)
			atStation := hasStation(id, i)
			if atStation != (z.port.Kind == "station") || (!atStation && z.gate.Kind != "gate") {
				t.Fatal("wrong service volume", id, i)
			}
			// Check the two idle slots as well as the visible scene. A
			// dormant timer should never recreate a pirate at a quiet port.
			for j := 0; j < 2; j++ {
				a := &z.crew[j]
				if atStation || z.info.Security >= .5 {
					if a.ID != "" || a.HP != 0 || a.home.ID != "" || a.respawn != 0 {
						t.Fatal("permanent outlaw at protected site", id, i, j)
					}
				} else if a.Kind != "pirate" || a.HP <= 0 || z.objects[a.ID] != &a.Entity {
					t.Fatal("missing frontier patrol", id, i, j)
				}
			}
			if z.crew[2].Kind != "guard" || z.crew[2].HP <= 0 || (z.crew[3].Kind == "trader" && z.crew[3].HP > 0) != atStation {
				t.Fatal("incorrect local traffic", id, i)
			}
			s.visit(t, z, uint64(id%811), true)
			s.boat(t, z)
			if i != 0 {
				host.outer[i-1] = nil
			}
		}
	}
	t.Logf("%+v", s)
	if s.sites != 26294 || s.spawns != 50814 || s.launches < s.sites || s.steps < 16_000_000 || s.bends < 1000 || s.tight == 0 {
		t.Fatal("incomplete survey", s)
	}
}
