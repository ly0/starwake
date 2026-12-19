package sim

import (
	"slices"
	"testing"
)

func kitMoon(t *testing.T, w *World, p *pilot, two bool) {
	t.Helper()
	p.Credits = maxBalance / 2
	p.Ranks[14] = 1
	p.deliverHull(6)
	fitNow(t, w, p, fittedShip{Hull: 6})
	k := 7170
	if two {
		p.Institute = p.academyCopy(w.now())
		p.Institute.Bank = 10000000
		teachDeck(t, w, p, 94, 5)
		teachDeck(t, w, p, 78, 5)
		k++
	}
	doDeck(t, w, p, k, workRequest{Action: "rackMount", Slot: 0, Mode: "buy"})
	denyDeck(t, w, p, k, workRequest{Action: "rackMount", Slot: 1, Mode: "buy"})
	for id := 7172; id <= 7174; id++ {
		acquire(t, w, p, id, 4)
		doDeck(t, w, p, id, workRequest{Action: "load", Count: 4})
	}
	p.grid.command(p, Command{Op: "undock"})
}
func TestLunarFlight(t *testing.T) {
	for _, two := range []bool{false, true} {
		w := New()
		now := justiceClock(w)
		id, worlds := denWorld()
		p := slotPilot(t, w, "survey", id, 0)
		kitMoon(t, w, p, two)
		no := 1
		for ; no <= numWorlds(id) && moonCensus(id, no) < 2; no++ {
		}
		if no > numWorlds(id) {
			t.Fatal(id, worlds)
		}
		cmd := Command{Mode: "moonLaunch", Value: 7172}
		sounding(t, w, p, cmd, false)
		sounding(t, w, p, Command{Mode: "moonCourse", Value: no, Slot: moonCensus(id, no) + 1}, false)
		sounding(t, w, p, Command{Mode: "moonCourse", Value: no, Slot: 1}, true)
		finishReach(t, w, p, moonWay(id, no, 1))
		standAt(p, 2)
		report := sounding(t, w, p, Command{}, true).Lunar
		if report.Moon != 1 || report.Body != no || report.Aligned || report.Gap <= 0 || report.Gap > 100000 {
			t.Fatal("ray", report)
		}
		sounding(t, w, p, cmd, false)
		cmd.Slot = 1
		r := sounding(t, w, p, cmd, true).Lunar
		if len(r.Flights) != 1 || r.Flights[0].Done || r.Tubes[0] != 3 {
			t.Fatal("loss", r)
		}
		if r.Flights[0].Arrival-*now != map[bool]int64{true: 1080, false: 1200}[two] {
			t.Fatal("duration")
		}
		sounding(t, w, p, cmd, false)
		*now += 3
		cmd.Slot = 0
		cmd.Value = 7174
		sounding(t, w, p, Command{Mode: "moonAim"}, true)
		steps(w, 5)
		if !sounding(t, w, p, Command{}, true).Lunar.Aligned {
			t.Fatal("did not align")
		}
		if !two {
			sounding(t, w, p, cmd, false)
			cmd.Value = 7173
		}
		v := sounding(t, w, p, cmd, true).Lunar
		wait := map[bool]int64{true: 135, false: 300}[two]
		if len(v.Flights) != 2 || v.Flights[1].Arrival != *now+wait {
			t.Fatal("launch", v)
		}
		p.Energy = 100
		sounding(t, w, p, Command{Mode: "moonCourse", Value: no, Slot: 2}, true)
		finishReach(t, w, p, moonWay(id, no, 2))
		*now += wait - 1
		if v := sounding(t, w, p, Command{}, true).Lunar; len(v.Flights) != 2 || v.Flights[1].Done || len(v.Flights[1].Samples) != 0 {
			t.Fatal("early")
		}
		*now++
		data := sounding(t, w, p, Command{}, true).Lunar
		if !data.Flights[1].Done || !slices.Equal(data.Flights[1].Samples, lunarComposition(id, no, 1)) || data.Flights[0].Done {
			t.Fatal("assay", data)
		}
		*now += 1201
		steps(w, 6)
		if d := sounding(t, w, p, Command{}, true).Lunar.Flights; !d[0].Done || len(d[0].Samples) > 0 {
			t.Fatal("miss")
		}
		if len(sounding(t, w, p, Command{Mode: "moonClear"}, true).Lunar.Flights) != 0 {
			t.Fatal("clear")
		}
		sounding(t, w, p, Command{Mode: "moonAim"}, true)
		steps(w, 10)
		sounding(t, w, p, cmd, true)
		*now += 20
		w.shiftRealm(p, mouth{0, 0}, 5)
		if len(p.sampling.rows) != 0 {
			t.Fatal("left system")
		}
		w.shiftRealm(p, mouth{id, moonWay(id, no, 1)}, 5)
		cmd.Slot = 1
		sounding(t, w, p, cmd, true)
		w.shiftRealm(p, mouth{id, 0}, 2)
		p.grid.dock(p)
		if len(p.sampling.rows) != 0 {
			t.Fatal("docked")
		}
		w2 := deckReload(t, w)
		if len(w2.registry[p.ID].sampling.rows) != 0 || w2.registry[p.ID].Load[cmd.Value] != 1 {
			t.Fatal("probe replay")
		}
	}
}
