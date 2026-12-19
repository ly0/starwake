package sim

import (
	"slices"
	"testing"
)

func TestOrbitFieldSurveySettlement(t *testing.T) {
	r := berth(t)
	w, p := r.World, r.p
	submit := Command{Op: "submitChart", Origin: 1}
	r.do(submit)
	if len(p.Charts) != 0 || p.Standing != 0 {
		t.Fatal("unearned payout")
	}
	r.do(Command{Op: "undock"})
	transfer(t, w, p, 1)
	probe := Command{Op: "sample", Origin: 1, Item: 1, Target: "o1-port"}
	r.do(probe)
	steps(w, 30)
	if p.Action != "sample" || p.TaskTime == 0 || len(p.Charts) != 0 {
		t.Fatal("wrong time", p.Self)
	}
	r.do(Command{Op: "stop"})
	steps(w, 3)
	if p.TaskTime != 0 || len(p.Charts) != 0 {
		t.Fatal("cancel")
	}
	r.do(probe)
	steps(w, 20)
	if p.Action != "idle" || !slices.Equal(p.Charts, []uint32{1}) {
		t.Fatal(p.Self, p.Charts)
	}
	frozen := p.copyCareer()
	transfer(t, w, p, 2)
	r.do(probe)
	if p.Action != "idle" {
		t.Fatal("sampled from wrong grid")
	}
	r.do(Command{Op: "mine", Target: "o2-a2"})
	steps(w, 84)
	if p.Charts[0] != 3 || frozen.Charts[0] != 1 {
		t.Fatal("bad chart", p.Charts)
	}
	transfer(t, w, p, 3)
	g := p.grid
	if len(g.space.finds) != 3 {
		t.Fatal("missing derelicts")
	}
	c := g.space.finds[0]
	r.do(Command{Op: "salvage", Target: c.ID})
	steps(w, 48)
	if p.Charts[0] != 7 || g.find(c.ID) != nil {
		t.Fatal("salvage", p.Self)
	}
	steps(w, 81)
	if len(g.space.finds) != 3 {
		t.Fatal("lost drift field")
	}
	transfer(t, w, p, 4)
	s := p.grid
	siphon := Command{Op: "sample", Origin: 1, Item: 4, Target: "o4-array"}
	r.do(siphon)
	steps(w, 75)
	if p.Charts[0] != 15 || p.Items[cell] != 2 || p.SolarReady <= r.now {
		t.Fatal("missing data", p.Charts, p.Self)
	}
	r.do(siphon)
	if p.Action != "idle" {
		t.Fatal("unstable cooldown")
	}
	r.reload(t, 0)
	p = r.p
	r.do(siphon)
	if p.grid != s || p.Action != "idle" || p.Charts[0] != 15 {
		t.Fatal("reload")
	}
	r.do(submit)
	if p.Standing != 0 {
		t.Fatal("settled away from port")
	}
	r.do(Command{Op: "dock"})
	requireBerth(t, w, 168, p)
	if !p.Docked {
		t.Fatal("dock")
	}
	r.do(Command{Op: "submitChart", Origin: 2})
	if p.Standing != 0 {
		t.Fatal("stale origin")
	}
	before := p.Credits
	r.do(submit)
	r.do(submit)
	if p.Credits != before+codex.Orbits[0].Base || p.Standing != 4 || p.Charts[0] != 31 {
		t.Fatal("settlement", p.Self)
	}
	r.reload(t, 250)
	r.do(submit)
	if r.p.Credits != p.Credits || r.p.Standing != 4 || r.p.Charts[0] != 31 {
		t.Fatal("replay")
	}
	for _, v := range [][]uint32{{31, 1}, {17}, {0}, {1, 2}, {SectorCount<<5 | 2}, {34, 31}} {
		r.p.Charts = v
		if r.p.valid() {
			t.Fatal("invalid archive", v)
		}
	}
}

func TestOrbitCoronaWarningAndLink(t *testing.T) {
	w := New()
	p := join(t, w, "captain", 0)
	q := join(t, w, "club", 0)
	v := join(t, w, "alone", 0)
	for _, u := range []*pilot{p, q, v} {
		w.Command(u.ID, Command{Op: "transferOrbit", Origin: 1, Value: 4})
	}
	steps(w, spoolTicks+flightTime(0, 0, 4))
	z := p.grid
	for _, u := range []*pilot{p, q} {
		u.ship.X, u.ship.Y = z.cells.X, z.cells.Y
		w.Command(u.ID, Command{Op: "sample", Origin: 1, Item: 4, Target: "o4-array"})
	}
	v.ship.X, v.ship.Y = z.port.X, z.port.Y
	steps(w, 14)
	if p.TaskTime != 28 || q.TaskTime != 28 || z.weather.Linked != 2 {
		t.Fatal("shared link", p.Self, q.Self)
	}
	steps(w, 1)
	if q.Items[cell] != 2 || p.Items[cell] != 2 || v.Items[cell] != 0 {
		t.Fatal("unstable last frame")
	}
	a := z.radiation()
	w.frame = uint64(a.Period - a.Warning - 1)
	steps(w, 1)
	if z.weather.Until != a.Warning {
		t.Fatal("warning")
	}
	w.frame = uint64(a.Period - 1)
	q.Barrier = 8
	steps(w, 1)
	if p.Shield != p.MaxShield-a.Damage || q.Shield != q.MaxShield || v.Shield != v.MaxShield || z.weather.Until != 0 {
		t.Fatal("flare damage", p.Self, q.Self, v.Self)
	}
	p.Hull, p.Shield = 1, 0
	q.ship.X, q.ship.Y = z.gate.X, z.gate.Y
	q.Barrier = 0
	w.frame = uint64(a.Period*2 - 1)
	steps(w, 1)
	if p.Docked || !p.inCapsule() || p.grid != z || q.Shield != q.MaxShield || p.History.Losses != 1 {
		t.Fatal("rescue")
	}
}

func TestOrbitSurveyAllSystems(t *testing.T) {
	p := &pilot{}
	for i := range SectorCount {
		p.sector = i * 317 % SectorCount
		p.plot(4)
		p.plot(1)
		p.plot(1)
	}
	if !p.validCharts() || len(p.Charts) != SectorCount {
		t.Fatal("incomplete sparse archive")
	}
	for i := range SectorCount {
		p.sector = i
		j, f := p.chart()
		if j != i || f != 9 {
			t.Fatal(i, j, f)
		}
	}
}

func TestSpectralHazardsAndRewards(t *testing.T) {
	w := New()
	for k, r := range codex.Radiation {
		id := slices.IndexFunc(geo.Stars, func(a starRecord) bool { return a.Star == k })
		p := join(t, w, "watch", id)
		transfer(t, w, p, 4)
		z := p.grid
		if z.radiation() != r {
			t.Fatal("wrong class", k)
		}
		p.Energy = 100
		p.Shield = 100
		p.ship.X, p.ship.Y = z.cells.X, z.cells.Y
		fire := uint64(r.Period - id*47%r.Period)
		z.phenomena(fire)
		if p.Energy != 100-r.Drain || p.Shield != 100-r.Damage || z.weather.Until != 0 {
			t.Fatal("missed exposure", k, p.Self)
		}
		p.Barrier = 5
		z.phenomena(fire + uint64(r.Period))
		if p.Energy != 100-r.Drain || p.Shield != 100-r.Damage {
			t.Fatal("shield failure", k)
		}
		w.Command(p.ID, Command{Op: "sample", Origin: id + 1, Item: 4, Target: z.cells.ID})
		for range codex.Orbits[4].Ticks {
			z.sample(p, z.cells)
		}
		if p.Items[cell] != r.Cells || len(p.Charts) != 1 || p.Charts[0] != uint32(id<<5|8) {
			t.Fatal("wrong yield", k)
		}
		w.Leave(p.ID)
	}
}
