package sim

import (
	"bytes"
	"testing"
)

func testHomeLanding(t *testing.T, w *World, p *pilot, s trainingStop, course string) {
	t.Helper()
	site := s.Landing
	name, sample, units, other := "白鹿径 VI", "光藻簇", 173, 1
	if course == "redsalt" {
		name, sample, units, other = "曙光星系 I", "地幔铁", 223, 2
	}
	if site == nil || p.Docked || site.Way != p.grid.info.Orbit || p.sector != site.Sector || site.Sample.Name != sample || site.Name != name || site.Sample.Units != units || p.Load[site.Sample.ID] != 0 || len(p.atlas) > 0 || p.nearFlight != nil {
		t.Fatal("initial assignment", site)
	}
	launch := flightCmd(p, "launch", 0)
	launch.Pulse = 1
	if v := w.Command(p.ID, launch); len(v) > 0 || p.nearFlight == nil {
		t.Fatalf("launch: %s", v)
	}
	phaseBy(t, w, p, "air", 176)
	radio(w, p, "gear")
	phaseBy(t, w, p, "ground", 30)
	radio(w, p, "select", 8)
	radio(w, p, "scan")
	steps(w, readFrames)
	if v := p.nearFlight.Seen; v.Ports != 1 || v.Seen != 32 || v.Handed != 0 || p.Load[site.Sample.ID] != 0 || p.currentFootprint() != (fieldStamp{}) {
		t.Fatal("incomplete geology", v)
	}
	radio(w, p, "return")
	phaseBy(t, w, p, "", 160)
	mark := p.currentFootprint()
	if mark != (fieldStamp{site.Way, 1, 1, 32, 32}) || p.Load[site.Sample.ID] != site.Sample.Units {
		t.Fatal("not delivered", mark, p.Load)
	}
	q := Self{Type: "self", Footprint: mark}
	if !bytes.Contains(q.packet(true), []byte(`"footprint"`)) {
		t.Fatal("compact client lost delivery")
	}
	b, ok := bodyAt(site.Sector, other)
	if !ok || b.orbit() == site.Way {
		t.Fatal("no other orbit for receipt check")
	}
	w.placeInRealm(p, mouth{site.Sector, b.orbit()}, axis3{x: 1})
	if p.currentFootprint() != (fieldStamp{}) {
		t.Fatal("wrong orbit")
	}
}
