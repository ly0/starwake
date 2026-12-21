package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"reflect"
	"testing"
)

func chartLeader(w *World, p *pilot) {
	p.Institute = p.academyCopy(w.now())
	p.dirty()
	for _, i := range []int{84, formationStudy, spacingStudy} {
		p.Institute.Injected[i], p.Institute.Points[i] = true, courseThreshold(i, 5)
	}
}

func TestWingBooks(t *testing.T) {
	for i, f := range []int{5, 8} {
		id := formationStudy + i
		c := harbors.Courses[id]
		a := product(c.Item)
		req := preflight{{84, 5}}
		if i > 0 {
			req = append(req, [2]int{formationStudy, 1})
		}
		if c.Item != 8716+i || c.Factor != f || c.Primary != 0 || c.Secondary != 4 ||
			!reflect.DeepEqual(c.Need, req) || a == nil || a.Price != 40000000 || a.Volume != 10 ||
			a.n("course") != id || a.Role != "manual" || a.Branch != "piloting" || !reflect.DeepEqual(a.Need, req) {
			t.Fatal(c, a)
		}
	}
	w := New()
	a := join(t, w, "director", 0)
	l := ConvoyLeg{41, 0, 0, 34}
	if err := w.EnrolFormation(a.ID, l, WingPlan{Shape: shellWing, Size: 10}, a.ID); err == nil || a.bound != 0 || a.Action != "idle" {
		t.Fatal("untrained offer", err)
	}
	chartLeader(w, a)
	for _, b := range []WingPlan{{-1, 0, 0}, {6, 0, 0}, {0, 0, 1}, {1, 0, 0}, {1, 100, 1}, {1, 51, 0}, {1, 60, 0}, {2, 10, -1}, {3, -1, 1}, {4, 20, 0}, {4, 30, 9}, {5, 10, 0}, {5, 0, 2}, {1, math.MaxInt, 0}} {
		if w.EnrolFormation(a.ID, l, b, a.ID) == nil || a.bound != 0 {
			t.Fatal("accepted", b)
		}
	}
	for lead := 0; lead <= 5; lead++ {
		for rank := 0; rank <= 5; rank++ {
			a.Institute.Points[formationStudy] = courseThreshold(formationStudy, lead)
			a.Institute.Points[spacingStudy] = courseThreshold(spacingStudy, rank)
			if (WingPlan{Shape: relativeWing}.allowed(a) == nil) != (lead == 5) {
				t.Fatal(lead)
			}
			for i, s := range formationScale {
				if (WingPlan{Shape: shellWing, Size: s * 10}.allowed(a) == nil) != (lead >= 1 && rank >= i) {
					t.Fatal(lead, rank, s)
				}
				for k, g := range formationScale {
					for kind := planeWing; kind <= wedgeWing; kind++ {
						b := WingPlan{kind, s * 10, g}
						if (b.allowed(a) == nil) != (lead >= kind && rank >= max(i, k)) {
							t.Fatal(lead, rank, b)
						}
					}
				}
			}
		}
	}
	// Advancing the catalogue must not change earlier character records.
	old := a.Institute.copy()
	var doc map[string]any
	raw, _ := json.Marshal(old)
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"points", "injected"} {
		doc[k] = doc[k].([]any)[:formationStudy]
	}
	raw, _ = json.Marshal(doc)
	var imported faculty
	if err := json.Unmarshal(raw, &imported); err != nil || !imported.valid() || imported.Points[84] != old.Points[84] || imported.Injected[formationStudy] || imported.Points[spacingStudy] != 0 {
		t.Fatal("legacy study record", err)
	}
	if err := w.Join("saved", "saved", 0, w.Save(a.ID)); err != nil {
		t.Fatal(err)
	}
	if w.registry["saved"].wingRanks() != [2]int{5, 5} {
		t.Fatal("lost training")
	}
}

// The Chrome plotter checks every preset against the same cases through
// this opt-in file. No coordinate or test route is exposed in production.
func TestWingChart(t *testing.T) {
	var enc *json.Encoder
	if path := os.Getenv("STARWAKE_WING_CHART"); path != "" {
		file, err := os.OpenFile(path, os.O_EXCL|os.O_CREATE|os.O_WRONLY, 0600)
		if err != nil {
			t.Fatal(err)
		}
		defer file.Close()
		enc = json.NewEncoder(file)
	}
	var presets []WingPlan
	for _, s := range formationScale {
		presets = append(presets, WingPlan{shellWing, s * 10, 0})
		for _, g := range formationScale {
			for kind := planeWing; kind <= wedgeWing; kind++ {
				presets = append(presets, WingPlan{kind, s * 10, g})
			}
		}
	}
	for _, b := range presets {
		var out [FleetLimit][3]float64
		for i := range FleetLimit {
			v := b.offset(i)
			out[i] = [3]float64{v.x, v.y, v.z}
			if i == 0 && v != (axis3{}) || b.Shape == planeWing && v.y != 0 || b.Shape == wallWing && v.z != 0 || b.Shape == wedgeWing && v.z < 0 || b.Shape == shellWing && v.length() > float64(b.Size)/2+1e-9 {
				t.Fatal("shape", b, i, v)
			}
			for j := 0; j < i; j++ {
				if v.sub(b.offset(j)).length() < max(receivingGap, float64(b.Gap))-1e-8 {
					t.Fatal("spacing", b, j, i, v, b.offset(j))
				}
			}
		}
		if enc != nil {
			if err := enc.Encode([]any{b, out}); err != nil {
				t.Fatal(err)
			}
		}
	}
	// Body, chart boundary, natural drift and stable slot numbers.
	for star, sys := range geo.Stars {
		for to := range sys.Ways {
			if to == 0 || (!hasStation(star, to) && exitAt(star, to) < 0) {
				continue
			}
			l := ConvoyLeg{1, star, 0, to}
			z := sector{}
			z.info.ID = star
			plan := presets[(star*57+to)%len(presets)]
			line := wingLine{frame: l.axes(), count: FleetLimit}
			hub := radialAnchor(star, to)
			var body structure
			if dest := exitAt(star, to); dest >= 0 {
				body = gateBody(star, to, dest)
			} else {
				hub.Variant = codex.Sectors[star%len(codex.Sectors)].PortClass
				body = portBody(star, to, &hub)
			}
			var seats [FleetLimit]WingSeat
			for i := range seats {
				line.hulls[i] = wingHull{line.frame.grid(plan.offset(i)), .12, .14 + float64(i%3)*.06}
			}
			if err := z.placeWing(l, line, seats[:]); err != nil {
				t.Fatal(l, plan, err)
			}
			for i, q := range seats {
				h := line.hulls[i]
				p := q.point()
				run := axis3{hub.X, hub.Y, hub.Z}.sub(p).direction().mul(h.run)
				if p.sub(seats[0].point()).sub(h.offset).length() > 1e-7 || !fitsChart(star, to, p.x, p.y, p.z) ||
					body.occupied(p, h.size) || body.cast(p, run, h.size).hit() {
					t.Fatal(l, i, plan, p)
				}
			}
		}
	}
}

func TestWingPlanCommit(t *testing.T) {
	for k, b := range []WingPlan{{1, 20, 0}, {2, 10, 1}, {3, 40, 4}, {4, 100, 10}, {5, 0, 0}} {
		t.Run(formationNames[b.Shape], func(t *testing.T) {
			w := New()
			to := gateGrid(0, 16)
			if k%2 == 1 {
				to = 18
			}
			l := ConvoyLeg{1, 0, 0, to}
			var ids []string
			var ships []*pilot
			for i := range FleetLimit {
				p := join(t, w, fmt.Sprintf("crew-%d", i), 0)
				if i == 0 {
					chartLeader(w, p)
				}
				p.ship.X, p.ship.Y, p.ship.Z = float64(i%3)*4, float64(i/3)*3, 7
				ids = append(ids, p.ID)
				ships = append(ships, p)
				if err := w.EnrolFormation(p.ID, l, b, ids[0]); err != nil {
					t.Fatal(err)
				}
			}
			steps(w, readyTicks+10)
			var plot WingPlot
			if _, _, err := w.CheckFormation(l, ids, b, &plot, false); err != nil || plot.Problem != "" {
				t.Fatal(plot, err)
			}
			if b.Shape == relativeWing {
				if len(plot.Offsets) != FleetLimit {
					t.Fatal("missing briefing")
				}
				ships[1].ship.X += 1.4 // use latest position, not a replay of the briefing
			}
			line, err := ships[0].grid.lineWing(l, ids, b, ships[0].flightSpec(), nil)
			if err != nil {
				t.Fatal(err)
			}
			if _, _, err := w.CheckFormation(l, ids, b, nil, true); err != nil {
				t.Fatal(l, err)
			}
			wng := ships[0].Wing
			if wng == nil || wng.Formation != b || b.Shape == relativeWing && (wng.Plot == nil || wng.Plot.Offsets[1] == plot.Offsets[1]) {
				t.Fatal("missing / stale plan")
			}
			hub := radialAnchor(0, to)
			for i, q := range wng.Seats {
				p := ships[i]
				if !p.crossing() || p.Wing != wng || q.Pilot != ids[i] || q.point().sub(wng.Seats[0].point()).sub(line.hulls[i].offset).length() > 1e-7 ||
					p.Inbound.Gap != int(math.Round((q.point().sub(axis3{hub.X, hub.Y, hub.Z}).length()-hub.rim()-p.ship.rim())*1000)) {
					t.Fatal(i, p.Inbound, q)
				}
			}
			steps(w, ships[0].voyage.Frames)
			for i, p := range ships {
				if p.Wing != nil || p.Action != "idle" || p.grid.info.Orbit != to || p.position().sub(wng.Seats[i].point()).length() > 1e-5 || p.velocity.length() <= 0 {
					t.Fatal(i, p.Action, p.position(), wng.Seats[i], p.velocity)
				}
			}
		})
	}
}

func TestWingRecall(t *testing.T) {
	w := New()
	a, b := join(t, w, "one", 0), join(t, w, "two", 0)
	l := ConvoyLeg{5, 0, 0, 34}
	chartLeader(w, a)
	plan := WingPlan{Shape: relativeWing}
	if err := w.EnrolFormation(a.ID, l, plan, a.ID); err != nil {
		t.Fatal(err)
	}
	a.ship.X, a.ship.Y, a.ship.Z = 0, 0, 0
	b.ship.X, b.ship.Y, b.ship.Z = 200.001, 0, 0
	if err := w.EnrolFormation(b.ID, l, plan, a.ID); err != errOutsideWing || b.bound != 0 {
		t.Fatal(err)
	}
	b.ship.X = 200
	if err := w.EnrolFormation(b.ID, l, plan, a.ID); err != nil {
		t.Fatal(err)
	}
	steps(w, readyTicks+10)
	for _, x := range []float64{200.001, .0001, 5} {
		b.ship.X, b.ship.Y, b.ship.Z = a.ship.X+x, a.ship.Y, a.ship.Z
		if x == 5 {
			a.Institute.Points[formationStudy] = 0
		}
		var plot WingPlot
		ids := []string{a.ID, b.ID}
		_, _, err := w.CheckFormation(l, ids, plan, &plot, false)
		if err == nil && plot.Problem == "" {
			t.Fatal(x, plot)
		}
		beforeA, beforeB := a.Energy, b.Energy
		_, _, err = w.CheckFormation(l, ids, plan, nil, true)
		if err == nil || a.Energy != beforeA || b.Energy != beforeB || a.crossing() || b.crossing() {
			t.Fatal("partial departure", x, err)
		}
	}
}

func TestWingSlotWithdrawal(t *testing.T) {
	w := New()
	l := ConvoyLeg{40, 0, 0, 34}
	ids := []string{"lead", "left", "right", "reserve"}
	plan := WingPlan{wallWing, 30, 3}
	for i, id := range ids {
		p := join(t, w, id, 0)
		if i == 0 {
			chartLeader(w, p)
		}
		if i < 3 {
			if err := w.EnrolFormation(id, l, plan, ids[0]); err != nil {
				t.Fatal(err)
			}
		}
	}
	wrong := WingPlan{planeWing, 30, 3}
	if w.EnrolFormation(ids[3], l, wrong, ids[0]) == nil {
		t.Fatal("changed layout on enrolment")
	}
	w.WithdrawWing(ids[1], l.Ref)
	if err := w.EnrolFormation(ids[3], l, plan, ids[0]); err != nil {
		t.Fatal(err)
	}
	rest := []string{ids[0], ids[2], ids[3]}
	steps(w, readyTicks+10)
	if _, _, err := w.CheckFormation(l, rest, wrong, nil, true); err == nil {
		t.Fatal("changed layout on commit")
	}
	if _, _, err := w.CheckWing(l, rest, true); err == nil {
		t.Fatal("downgraded consent")
	}
	if _, _, err := w.CheckFormation(l, []string{ids[2], ids[0]}, plan, nil, false); err == nil {
		t.Fatal("replaced leader")
	}
	members, _, err := w.CheckFormation(l, rest, plan, nil, true)
	if err != nil {
		t.Fatal(err)
	}
	for i, num := range []int{1, 3, 2} {
		seat := w.registry[ids[0]].Wing.Seats[i]
		if members[i].Number != num || seat.Number != num || seat.Pilot != rest[i] {
			t.Fatal(i, seat, members)
		}
		offset := seat.point().sub(w.registry[ids[0]].Wing.Seats[0].point())
		if offset.sub(l.axes().grid(plan.offset(num-1))).length() > 1e-7 {
			t.Fatal("renumbered", seat)
		}
	}
	if w.registry[ids[1]].crossing() {
		t.Fatal("withdrew but launched")
	}
}

func TestWingSharedCorridor(t *testing.T) {
	const count = 10 * FleetLimit
	for _, to := range []int{34, 18} {
		w := New()
		var ids [count]string
		plan := WingPlan{wallWing, 30, 3}
		flight := func(i int) ConvoyLeg { return ConvoyLeg{int64(i/FleetLimit) + 1, 0, 0, to} }
		for i := range ids {
			ids[i] = fmt.Sprintf("hull%d", i)
			p := join(t, w, ids[i], 0)
			p.Energy = 100
			if i%FleetLimit == 0 {
				chartLeader(w, p)
			}
			if err := w.EnrolFormation(ids[i], flight(i), plan, ids[i-i%FleetLimit]); err != nil {
				t.Fatal(i, err)
			}
		}
		steps(w, readyTicks+10)
		for i := 0; i < count; i += FleetLimit {
			if _, _, err := w.CheckFormation(flight(i), ids[i:i+FleetLimit], plan, nil, true); err != nil {
				t.Fatal(i, err)
			}
			seats := w.registry[ids[i]].Wing.Seats
			for k, s := range seats {
				if (i != 0 && s.ShiftM == 0) || s.ShiftM != seats[0].ShiftM ||
					s.point().sub(seats[0].point()).sub(flight(i).axes().grid(plan.offset(k))).length() > 1e-8 {
					t.Fatal("non-rigid arrival", i, k, s)
				}
			}
		}
		steps(w, w.registry[ids[0]].voyage.Frames)
		for frame := 0; frame <= 35; frame++ {
			for i, id := range ids {
				p := w.registry[id]
				if p.grid.info.Orbit != to || p.crossing() || p.Docked {
					t.Fatal("transfer", id)
				}
				for _, other := range ids[:i] {
					q := w.registry[other]
					if gap := centerDistance(&p.ship, &q.ship); gap+1e-7 < clearance(&p.ship, &q.ship, receivingGap) {
						t.Fatal("braking", frame, id, other, gap)
					}
				}
			}
			steps(w, 1)
		}
	}
}

func TestWingBooksAndQueue(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "student", 0, 0)
	p.Credits = maxBalance / 2
	before := p.Credits
	for _, i := range []int{formationStudy, spacingStudy} {
		k := harbors.Courses[i].Item
		acquire(t, w, p, k, 1)
		doDeck(t, w, p, k, workRequest{Action: "inject", Course: i})
		denyDeck(t, w, p, k, workRequest{Action: "inject", Course: i})
		denyDeck(t, w, p, k, workRequest{Action: "train", Course: i, Slot: 1})
	}
	if before-p.Credits != 80000000 {
		t.Fatal("unexpected total price", before-p.Credits)
	}
	teachDeck(t, w, p, 84, 0)
	for i := p.subject(84) + 1; i <= 5; i++ {
		doDeck(t, w, p, 6910, workRequest{Action: "train", Course: 84, Slot: i})
	}
	denyDeck(t, w, p, 8717, workRequest{Action: "train", Course: spacingStudy, Slot: 1})
	for _, i := range []int{formationStudy, spacingStudy} {
		doDeck(t, w, p, harbors.Courses[i].Item, workRequest{Action: "train", Course: i, Slot: 1})
	}
	if err := (WingPlan{Shape: shellWing, Size: 20}).allowed(p); err == nil {
		t.Fatal("queue is not approval")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*clock += 14 * 86400
	p.academicTime(w.now())
	if p.subject(formationStudy) != 1 || p.subject(spacingStudy) != 1 || (WingPlan{Shape: shellWing, Size: 20}).allowed(p) != nil ||
		(WingPlan{Shape: shellWing, Size: 30}).allowed(p) == nil {
		t.Fatal("queue did not train after save", p.subject(formationStudy), p.subject(spacingStudy))
	}
}

func TestWingSchoolGate(t *testing.T) {
	trial, err := NewWingSchool()
	if err != nil {
		t.Fatal(err)
	}
	home := trial.members[0].grid
	plain := New()
	ordinary := &plain.sectors[home.info.ID]
	if ordinary.objects == nil {
		ordinary.init()
	}
	live := ordinary.arrival(31)
	quiet := home.arrival(31)
	if live.gate.Kind != "gate" || live.crew[0].Kind != "pirate" || quiet.crew[0].ID != "" || quiet.crew[1].ID != "" || quiet.crew[2].Kind != "guard" || len(quiet.objects) != 2 {
		t.Fatal("pirate suppression must be confined to the isolated lesson", home.info.ID, live.info.Security)
	}
}
