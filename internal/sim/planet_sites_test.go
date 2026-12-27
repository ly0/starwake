package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func TestSurfaceBuildingOperators(t *testing.T) {
	w, p, now := fleetOwner(t)
	const no = 3
	guest := slotPilot(t, w, "landholder", 0, 0)
	guest.Credits = maxBalance / 2
	z := p.grid
	x := customsLanding(t, w, p, now, no)
	openLanding(t, w, p, now, x, 0)
	raw := landMaterials(0, no)[0]
	center := matchCenter(climate(0, no))
	acquire(t, w, guest, center, 1)
	b, _ := bodyAt(0, no)
	world := flightChart(b)
	empty := z.approachChart(world, p.ID, *now)
	if len(empty.Buildings) != 0 {
		t.Fatal("empty lot has buildings")
	}
	doDeck(t, w, guest, center, workRequest{Action: "piStart", Planet: no, X: 5000, Y: 5000})
	doDeck(t, w, guest, raw, workRequest{Action: "piPreset", Planet: no, Count: 24})
	chart := z.approachChart(world, guest.ID, *now)
	if len(chart.Buildings) != 3 {
		t.Fatal("missing private pins", chart.Buildings)
	}
	if chart.Ports.SurfaceVersion != 1 {
		t.Fatal("layout revision")
	}
	if z.approachChart(chart, guest.ID, *now) != chart {
		t.Fatal("unchanged chart rebuilt")
	}
	before := map[int]globePoint{}
	for _, a := range chart.Buildings {
		if a.Pin == 0 || a.Estate != 0 || a.Mine != 0 || !a.At.good() {
			t.Fatal(a)
		}
		before[a.Pin] = a.At
		s := chart.surveyLanding(a.At, .2)
		if s.Site >= 0 || s.Ceiling < a.H+buildingRise || s.Block == "" {
			t.Fatalf("roof ignored %#v %#v", a, s)
		}
	}
	if len(before) != 3 {
		t.Fatal("duplicate pin")
	}
	data, err := json.Marshal(chart.Buildings)
	if err != nil || strings.Contains(string(data), "landholder") || strings.Contains(string(data), "store") || strings.Contains(string(data), "item") || strings.Contains(string(data), "moved") {
		t.Fatal("private factory contents exposed")
	}
	owned := z.approachChart(world, p.ID, *now)
	if len(owned.Buildings) > 0 {
		t.Fatal("other pilot received private directory")
	}
	observer := &nearFlight{world: owned}
	observer.At = chart.Buildings[0].At
	observer.Height = chart.Buildings[0].H + 120
	local := owned.parcels.visible(owned, p.ID, w.hub.Network.member(p.ID).ID, observer)
	if len(local) == 0 || local[0].knowsAddress() || local[0].Estate != 0 {
		t.Fatal("physical roof should be visible without inventory", local)
	}
	observer.Height = 18000
	if len(owned.parcels.visible(owned, p.ID, 0, observer)) != 0 {
		t.Fatal("external operator read chart from orbit")
	}
	spot := siteGrid(world.Sites[0])
	xpit := spot[0] + 5
	if xpit > 10000 {
		xpit = spot[0] - 5
	}
	base := w.hub.district(0, no).Stations[0]
	order := workRequest{Page: "planet", Action: "plantBuild", Ticket: base.ID, Planet: no, Mode: "kit", Aim: "mine", X: xpit, Y: spot[1]}
	doDeck(t, w, p, raw, order)
	active := z.approachChart(owned, p.ID, *now)
	if len(active.Buildings) != 1 || active.Buildings[0].Mine != 1 || active.Buildings[0].Kind != "mine" {
		t.Fatal(active.Buildings)
	}
	mine := active.Buildings[0]
	if !active.hasBuilding(mine.At) || active.hasBuilding(chart.Buildings[0].At) {
		t.Fatal("wrong approach list")
	}
	if delta, _ := mine.At.fix((surfacePoint{xpit, spot[1]}).coordinates(), world.Radius); delta > 151 {
		t.Fatal("mine not in survey cell", delta)
	}
	observer.world = owned
	observer.At = mine.At
	observer.Height = mine.H + 2
	observer.Phase = "settle"
	z.syncStations(p, observer, *now)
	if !observer.construction || observer.Phase == "settle" || len(observer.world.Buildings) != 0 {
		t.Fatal("new drill overlaps lander")
	}
	observer.Height = mine.H + 100
	z.syncStations(p, observer, *now)
	if observer.construction || len(observer.world.Buildings) != 1 {
		t.Fatal("clear site did not update")
	}
	*now += 3600
	doDeck(t, w, p, 0, workRequest{Page: "planet", Action: "planetClaim", Ticket: x.ID, Planet: no})
	after := z.approachChart(active, p.ID, *now)
	if len(after.Buildings) != 4 || after.Ports.SurfaceVersion <= active.Ports.SurfaceVersion {
		t.Fatal("missing claimed sites", after.Buildings)
	}
	for _, a := range after.Buildings {
		if a.Kind == "mine" {
			if a.At != mine.At {
				t.Fatal("mine shifted on claim")
			}
			continue
		}
		if a.Estate <= 0 || a.At != before[a.Pin] {
			t.Fatal("installation moved during transfer", a)
		}
	}
	revoked := z.approachChart(chart, guest.ID, *now)
	if len(revoked.Buildings) > 0 || revoked.Ports.SurfaceVersion <= chart.Ports.SurfaceVersion {
		t.Fatal("stale private waypoint")
	}
	if world.Ports != nil || len(world.Buildings) != 0 || world.parcels != nil {
		t.Fatal("mutated shared descent chart")
	}
}

func TestSurfaceBuildingCoordinates(t *testing.T) {
	for _, no := range []int{2, 3} {
		b, _ := bodyAt(0, no)
		c := flightChart(b)
		for i := 0; i <= 10000; i += 37 {
			p := surfacePoint{i, 10000 - i}
			if siteGrid(fieldPoint{At: p.coordinates()}) != p {
				t.Fatal("survey mismatch", p)
			}
		}
		rows := []parcelAddress{}
		for _, a := range []surfacePoint{{0, 0}, {0, 10000}, {10000, 10000}, {5000, 5000}, siteGrid(c.Sites[0])} {
			for j := 1; j <= 7; j++ {
				rows = append(rows, parcelAddress{cell: a, site: surfaceBuilding{Pin: j, Kind: "advanced"}})
			}
		}
		var first, second surfaceDistrict
		first.place(c, rows)
		slices.Reverse(rows)
		second.place(c, rows)
		if !slices.Equal(first.lots, second.lots) || len(first.lots) != len(rows) {
			t.Fatal("unstable overlapping lots")
		}
		for i, s := range first.lots {
			a := s.site
			if !a.At.good() || !a.cellValid(c) {
				t.Fatal("invalid footing", a)
			}
			for _, v := range first.lots[:i] {
				gap, _ := v.site.At.fix(a.At, c.Radius)
				if gap < buildingRadius*2 || math.IsNaN(gap) {
					t.Fatal("colliding survey addresses")
				}
			}
		}
	}
}

func (b surfaceBuilding) cellValid(c *descentChart) bool {
	_, h, i := c.floor(b.At)
	return i < 0 && b.H > h && b.H-b.Skirt < h
}

func TestSurfaceBuildingSecondClaim(t *testing.T) {
	w, p, now := fleetOwner(t)
	const planet = 3
	other := slotPilot(t, w, "secondfleet", 0, 0)
	found(t, w, other, "PINE")
	other.Credits = maxBalance / 2
	p.Credits = maxBalance / 2
	first := customsLanding(t, w, p, now, planet)
	openLanding(t, w, p, now, first, 0)
	firstRun(t, w, p, 0, planet)
	center := matchCenter(climate(0, planet))
	start := workRequest{Action: "piStart", Planet: planet, X: 5000, Y: 5000}
	acquire(t, w, p, center, 2)
	doDeck(t, w, p, center, start)
	*now += 3600
	order := workRequest{Action: "planetClaim", Planet: planet, Ticket: first.ID}
	doDeck(t, w, p, 0, order)
	body, _ := bodyAt(0, planet)
	c := flightChart(body)
	read := func(owner *pilot) map[int64]globePoint {
		t.Helper()
		chart := p.grid.approachChart(c, owner.ID, *now)
		points := map[int64]globePoint{}
		for _, site := range chart.Buildings {
			if site.Kind == "center" {
				points[site.Estate] = site.At
			}
		}
		return points
	}
	d := w.hub.district(0, planet)
	older := d.Estates[0].ID
	original := read(p)[older]
	doDeck(t, w, p, center, start)
	before := read(p)
	if len(before) != 2 || before[0] == before[older] {
		t.Fatal("missing second foundation", before)
	}
	w.hub.dismissPost(first, *now)
	second := customsLanding(t, w, other, now, planet)
	openLanding(t, w, other, now, second, 1)
	firstRun(t, w, other, 1, planet)
	*now += 3600
	order.Ticket = second.ID
	doDeck(t, w, other, 0, order)
	after := read(other)
	newer := w.hub.district(0, planet).Estates[1].ID
	if before[older] != original || len(after) != 2 || after[older] != before[older] || after[newer] != before[0] {
		t.Fatalf("overlapping survey cells must retain both foundations: %v, %v, %v", original, before, after)
	}
}
