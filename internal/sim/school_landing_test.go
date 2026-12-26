package sim

import (
	"bytes"
	"maps"
	"testing"
)

func testHomeLanding(t *testing.T, w *World, p *pilot, s trainingStop, course string) {
	t.Helper()
	site := s.Landing
	want := map[string]struct {
		body, sample       string
		units, pad, target int
	}{
		"landfall": {"白鹿径 VI", "光藻簇", 173, 0, 8},
		"redsalt":  {"曙光星系 I", "地幔铁", 223, 0, 8},
		"blueice":  {"曙光星系 V", "盐水", 251, 1, 9},
		"cinder":   {"曙光星系 I-2", "硅酸岩浆", 156, 1, 11},
		"mare":     {"曙光星系 II", "镜银矿", 248, 1, 11},
		"coral":    {"曙光星系 III", "漂浮微群", 159, 2, 10},
		"ringmoon": {"天琴月 IV-1", "黑碳酯", 180, 1, 12},
	}[course]
	ports, marks := uint8(1)<<want.pad, uint16(1)<<(want.target-signalSlot)
	if site == nil || p.Docked || site.Way != p.grid.info.Orbit || p.sector != site.Sector || site.Sample.Name != want.sample || site.Name != want.body || site.Sample.Units != want.units || site.Pad != want.pad || site.Target != want.target || p.Load[site.Sample.ID] != 0 || len(p.atlas) > 0 || p.nearFlight != nil {
		t.Fatal("initial assignment", site)
	}
	launch := flightCmd(p, "launch", 0)
	launch.Pulse = 1
	launch.Slot = want.pad
	if v := w.Command(p.ID, launch); len(v) > 0 || p.nearFlight == nil {
		t.Fatalf("launch: %s", v)
	}
	flightArrives(t, w, p, "air", 176)
	radio(w, p, "gear")
	phaseBy(t, w, p, "ground", 30)
	if p.nearFlight.Surface.Site != want.pad {
		t.Fatal("wrong landing pad")
	}
	radio(w, p, "select", want.target)
	if want.pad != 0 {
		if p.nearFlight.Err == "" {
			t.Fatal("assigned sample should require a second leg")
		}
		if course == "ringmoon" {
			e := p.nearFlight
			d, _ := e.At.fix(e.world.Samples[4].At, e.world.Radius)
			last, _ := e.world.Sites[2].At.fix(e.world.Samples[4].At, e.world.Radius)
			if !e.world.Moon || e.world.Sector != 1073 || e.world.Body != 12 || d < 381825 || d >= 381835 || last < 5189.99 || last > 5190.01 {
				t.Fatalf("wrong moon or training distances: %s, %.2f, %.2f", e.world.Name, d, last)
			}
		}
		radio(w, p, "course")
		if e := p.nearFlight; course == "ringmoon" && (e.Phase != "lift" || e.mode != "climb" || !e.Auto) {
			t.Fatal("long transfer omitted orbital ascent")
		}
		flightArrives(t, w, p, "air", 270)
		if v := p.nearFlight; v.Candidate != want.target || v.Err != "" || v.Range > withinField(want.target) {
			t.Fatalf("wrong survey range %d %s %.1f", v.Candidate, v.Err, v.Range)
		}
	}
	radio(w, p, "scan")
	steps(w, readFrames)
	if v := p.nearFlight.Seen; v.Ports != ports || v.Seen != marks || v.Handed != 0 || p.Load[site.Sample.ID] != 0 || p.currentFootprint() != (fieldStamp{}) {
		t.Fatal("incomplete geology", v)
	}
	radio(w, p, "return")
	phaseBy(t, w, p, "", 160)
	mark := p.currentFootprint()
	if mark != (fieldStamp{site.Way, 1, ports, marks, marks}) || p.Load[site.Sample.ID] != site.Sample.Units {
		t.Fatal("not delivered", mark, p.Load)
	}
	q := Self{Type: "self", Footprint: mark}
	if !bytes.Contains(q.packet(true), []byte(`"footprint"`)) {
		t.Fatal("compact client lost delivery")
	}
	other := 1
	if course == "redsalt" {
		other = 2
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

func testSkySurvey(t *testing.T, w *World, p *pilot, s trainingStop, course string) {
	t.Helper()
	dest := s.Landing
	index, terrain, title, final := 4, 1, "曙光星系 IV", signalSlot
	if course == "jetstream" {
		index, terrain, title, final = 6, 6, "曙光星系 VI", signalSlot+1
	}
	if dest == nil || p.Docked || p.grid.info.Orbit != dest.Way || p.sector != dest.Sector || dest.Name != title || !dest.Orbital || dest.Pad != -1 || dest.Sample != nil || dest.Target != final || len(p.atlas) != 0 || p.nearFlight != nil {
		t.Fatal("unexpected survey seat", dest)
	}
	before := maps.Clone(p.Load)
	credits, pay := p.Credits, 0
	launch := flightCmd(p, "launch", 0)
	launch.Pulse = 1
	launch.Slot = signalSlot
	if v := w.Command(p.ID, launch); len(v) > 0 || p.nearFlight == nil {
		t.Fatalf("launch: %s", v)
	}
	flightArrives(t, w, p, "orbit", 138)
	e := p.nearFlight
	if e.world.solid() || e.world.Body != index || e.world.Terrain != terrain || e.Height != floatOrbit || e.Target != signalSlot || e.Seen.Seen != 0 {
		t.Fatal("wrong orbit", e.world.Name, e.Height, e.Target)
	}
	var seen uint16
	for slot := signalSlot; slot <= final; slot++ {
		if slot > signalSlot {
			radio(w, p, "select", slot)
			if e.Distance < 6615539 || e.Distance > 6615541 {
				t.Fatal("unexpected baseline", e.Distance)
			}
			radio(w, p, "course")
			if e.Phase != "coast" || e.Height != floatOrbit {
				t.Fatal("expected a transfer in orbit")
			}
			flightArrives(t, w, p, "orbit", 140)
		}
		if e.Candidate != slot || e.Range > withinField(slot) || e.Seen.Seen != seen || e.Err != "" {
			t.Fatal("wrong signal", e.Candidate, e.Range, e.Seen.Seen, e.Err)
		}
		radio(w, p, "scan")
		steps(w, readFrames-1)
		if e.Seen.Seen != seen {
			t.Fatal("credited before scan completed")
		}
		steps(w, 1)
		seen |= 1 << (slot - signalSlot)
		pay += surveyOffer(slot-signalSlot, e.world)
		if e.Seen.Seen != seen || e.Seen.Ports != 0 || e.Seen.Handed != 0 || p.currentFootprint() != (fieldStamp{}) {
			t.Fatal("wrong scan state", e.Seen)
		}
	}
	radio(w, p, "return")
	phaseBy(t, w, p, "", 218)
	m := p.currentFootprint()
	if m.Seen != seen || m.Way != dest.Way || m.Ports != 0 || m.Visits != 0 || m.Handed != seen || p.Credits != credits+pay || !maps.Equal(before, p.Load) {
		t.Fatal("wrong orbital receipt", m)
	}
}
