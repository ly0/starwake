package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func acrossForVeil(t *testing.T, w *World, collapse bool) (*pilot, tunnel) {
	t.Helper()
	p := launchSurvey(t, w, "quietPassenger", 0)
	_ = sounding(t, w, p, Command{}, true)
	x := w.hub.Tunnels[0]
	if collapse {
		x.Left = 1
		w.hub.Tunnels[0] = x
	}
	w.shiftRealm(p, x.Ends[0], 4)
	m := p.launchMass()
	q := sounding(t, w, p, Command{Mode: "through", Ref: x.ID}, true)
	if !p.receiving() || !p.offGrid.Load() || p.GateWait != handoffTicks || p.entry.Passage != x.ID || (q.Hole == nil) != collapse || p.entry.MassKG != m || p.position().sub(p.entry.arrivalPad(p.ID)).length() > 1e-6 {
		t.Fatalf("unprotected arrival %+v %+v", p.entry, q.Hole)
	}
	return p, x
}
func TestPassageVeilWitnesses(t *testing.T) {
	w := New()
	now := justiceClock(w)
	x := w.hub.lanes(0, *now)[0]
	left := onSurvey(t, w, "inObserver", 0, x.Ends[0].Way)
	right := onSurvey(t, w, "outObserver", hostStar(x.Ends[1].Realm), x.Ends[1].Way)
	compact := onSurvey(t, w, "wireObserver", right.sector, right.grid.info.Orbit)
	compact.compact = true
	p, _ := acrossForVeil(t, w, false)
	if p.grid != right.grid || !right.grid.separate() {
		t.Fatal("witness placement")
	}
	found := map[string]bool{}
	w.Tick(func(id string, b []byte) {
		if IsPackedSelf(b) {
			return
		}
		if IsStreamFrame(b) {
			if id == compact.ID {
				if bytes.Contains(b, []byte(p.ID)) || bytes.Contains(b, []byte(`"reception"`)) {
					t.Fatal("private arrival in stream")
				}
				found[id] = true
			}
			return
		}
		var s Scene
		if err := json.Unmarshal(b, &s); err != nil || (s.Type != "scene" && s.Type != "scope") {
			return
		}
		if id != p.ID && bytes.Contains(b, []byte(p.ID)) {
			t.Fatal("private arrival in wire message", id, string(b[:min(100, len(b))]))
		}
		if s.Type == "scope" {
			return
		}
		found[id] = true
		seen := slices.ContainsFunc(s.Entities, func(e Entity) bool { return e.ID == p.ID })
		if (id == p.ID) != seen || (id == p.ID) != (s.Reception[p.ID] > 0) || len(s.Pulses) > 0 {
			t.Fatal("wrong reception scope", id, seen, s.Pulses, s.Reception)
		}
		if !slices.ContainsFunc(s.Entities, func(e Entity) bool { return e.Kind == "hole" && e.Livery&16 != 0 }) {
			t.Fatal("missing anonymous disturbance", id)
		}
	})
	if len(found) != 4 {
		t.Fatal(found)
	}
	if _, grid := w.Position(p.ID); grid != -1 {
		t.Fatal("leaking berth")
	}
	if _, grid, _, _ := w.FormationPosition(p.ID); grid != -1 {
		t.Fatal("leaking formation")
	}
	w.Command(right.ID, Command{Op: "lock", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: p.ID})
	if right.contactFor(p.ID) != nil || left.grid == p.grid {
		t.Fatal("hidden contact")
	}
	if r := readBeam(t, w, right, coneAt(right, 3600)); r.Problem != "" || signals(r, "ship") != 1 {
		t.Fatal("beam disclosed hidden pilot", r)
	}
	if r := readBeam(t, w, p, coneAt(p, 3600)); r.Problem != "" || !p.receiving() || signals(r, "ship") != 2 {
		t.Fatal("passive scan", r)
	}
	steps(w, 10)
	for _, v := range []*pilot{left, right} {
		if v.grid.riftBeacon.Livery&16 != 0 || v.grid.apertureUntil != 0 {
			t.Fatal("lingering ripple")
		}
	}
	bad := unmaskOrder(p)
	bad.Target = "aperture"
	bad.Ref -= 15
	w.Command(p.ID, bad)
	w.Command(p.ID, unmaskOrder(p))
	if !p.receiving() {
		t.Fatal("stale or unrelated order released arrival")
	}
	good := unmaskOrder(p)
	good.Target = "aperture"
	w.Command(p.ID, good)
	if p.receiving() || p.offGrid.Load() || p.GateWait == 0 || p.Action != "idle" {
		t.Fatal("manual reveal", p.entry, p.GateWait)
	}
	*now += 2
	w.Tick(nil)
	if r := readBeam(t, w, right, coneAt(right, 3600)); r.Problem != "" || signals(r, "ship") != 2 {
		t.Fatal("missing revealed ship", r)
	}
}
func TestPassageVeilTwoClocks(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, x := acrossForVeil(t, w, false)
	pulse := Command{Mode: "pulse", Work: &workRequest{Slot: 7, Mode: "focus"}}
	if s := sounding(t, w, p, pulse, false); !strings.Contains(s.Status, "抵达保护") || p.survey != nil {
		t.Fatal(s.Status)
	}
	through := Command{Mode: "through", Ref: x.ID}
	before := w.hub.Tunnels[x.Lane].Left
	sounding(t, w, p, Command{Mode: "save", Note: "返程"}, true)
	*now += 9
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.GateWait != 5 || p.entry.Steps != 255 || !p.offGrid.Load() {
		t.Fatal(p.GateWait, p.entry)
	}
	if a := sounding(t, w, p, through, false); !strings.Contains(a.Status, "交接") || before != w.hub.Tunnels[x.Lane].Left || len(p.Polar) != 1 {
		t.Fatalf("early return changed mass %s %d", a.Status, len(p.Polar))
	}
	*now++
	steps(w, 1)
	if p.GateWait != 0 || !p.receiving() {
		t.Fatal("handoff should expire first")
	}
	ensureReturnRange(t, w, p)
	a := sounding(t, w, p, through, true)
	if a.Hole.Lock != *now+290 || p.GateWait != 50 || p.entry.Steps != 300 {
		t.Fatal(a.Hole, p.entry)
	}
	*now += 59
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.GateWait != 0 || p.entry.Steps != 5 {
		t.Fatal(p.GateWait, p.entry)
	}
	steps(w, 5)
	if p.offGrid.Load() || p.receiving() {
		t.Fatal("never emerged")
	}
	sounding(t, w, p, pulse, true)
	if r := sounding(t, w, p, through, false); !strings.Contains(r.Status, "极化") {
		t.Fatal(r.Status)
	}
}
func TestPassageVeilCollapsedExit(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _ := acrossForVeil(t, w, true)
	*now += 3
	w = deckReload(t, w)
	p = w.registry[p.ID]
	steps(w, 2)
	if p.grid.riftBeacon != nil || !p.offGrid.Load() || p.entry.Steps != 283 {
		t.Fatal("collapsed", p.entry)
	}
	before := p.entry
	for _, f := range []func(*reception){
		func(r *reception) { r.Passage++ }, func(r *reception) { r.Pad = 1 }, func(r *reception) { r.MassKG = 0 },
		func(r *reception) { r.MassKG *= 3 }, func(r *reception) { r.Roll = 0 }, func(r *reception) { r.Roll++ }, func(r *reception) { r.SpreadM = 5999 }, func(r *reception) { r.RimM = 20 }, func(r *reception) { r.Until += 100 },
	} {
		f(&p.entry)
		if p.grid.resumeArrival(p) {
			t.Fatal("accepted mismatched crossing", p.entry)
		}
		p.entry = before
	}
	if p.grid.departSignal(p, p.grid.info.Orbit, 0) || !p.receiving() {
		t.Fatal("rejected order revealed ship")
	}
	if !p.grid.departSignal(p, farWay(p.grid.realm(), outerPlanet, 1, 0), 0) || p.receiving() || p.GateWait == 0 {
		t.Fatal("warp did not break protection", p.Action)
	}
}

func ensureReturnRange(t *testing.T, w *World, p *pilot) {
	t.Helper()
	if p.position().length() <= 5 {
		return
	}
	if p.grid.riftBeacon == nil {
		steps(w, 5)
	}
	if p.grid.riftBeacon == nil || p.grid.riftBeacon.Kind != "hole" {
		t.Fatal("missing return aperture")
	}
	w.Command(p.ID, Command{Op: "approach", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: p.grid.riftBeacon.ID})
	if p.receiving() {
		t.Fatal("cannot approach without becoming visible")
	}
	for i := 0; i < 1800 && p.position().length() > 5; i++ {
		steps(w, 1)
	}
	if p.position().length() > 5 {
		t.Fatal("outside passage", p.position(), p.Action)
	}
}
func TestPassageDispersion(t *testing.T) {
	if exitRadius(1280000) != 5500 || exitRadius(14300000) != 6900 || exitRadius(101000000) != 8800 || exitRadius(250000000) != 10100 || exitRadius(1120000000) != 13500 || exitRadius(1240000000) != 13800 {
		t.Fatal("unexpected mass samples")
	}
	prev := 0
	for kg := 1; kg < 6000000000; kg = kg*11/10 + 1 {
		n := exitRadius(kg)
		if n < prev || n > 14000 {
			t.Fatal("mass curve", kg, prev, n)
		}
		prev = n
	}
	lane := tunnel{ID: 512, Allowance: 1000000000}
	for _, r := range []struct {
		left  int64
		bound int
	}{{1000000000, 2000}, {500000000, 3500}, {50000000, 4850}, {0, 5000}, {-1000, 5000}} {
		lane.Left = r.left
		sample := lane.receiver(1280000)
		if sample.SpreadM != r.bound {
			t.Fatal("wear", sample, r)
		}
		near, far := 0., 0.
		lo, hi := 100., -1.
		sum := axis3{}
		for i := int64(1); i <= 4096; i++ {
			sample.Roll = i
			a := sample.arrivalPad("receiver")
			d := a.length()
			if d < 2.5-1e-9 || math.Abs(d-5.5) > float64(r.bound)/1000+1e-6 {
				t.Fatal(d)
			}
			sum = sum.add(a.direction())
			if d > 5 {
				far++
			} else {
				near++
			}
			lo = min(lo, d)
			hi = max(hi, d)
		}
		if sum.length() > 200 || near < 500 || far < 500 || lo > 3.55 || hi < 5.46+float64(r.bound)/1000 {
			t.Fatal("biased distribution", near, far, lo, hi, sum)
		}
	}
}
