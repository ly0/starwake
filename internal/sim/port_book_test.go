package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"reflect"
	"testing"
)

func portVisits(t *testing.T, w *World, id string) *portBook {
	t.Helper()
	var msg struct {
		Type string    `json:"type"`
		Book *portBook `json:"book"`
	}
	if err := json.Unmarshal(w.Details(id, Command{Mode: "portbook"}), &msg); err != nil || msg.Type != "portbook" || !msg.Book.valid() {
		t.Fatal("private port history", err)
	}
	return msg.Book
}
func TestPortBookPrivate(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "approach-book", 1, 0)
	second := slotPilot(t, w, "nearby", 1, 0)
	x := openHaven(t, w, p)
	p.deliverHull(152)
	w.Command(p.ID, Command{Op: "board", Item: 152})
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	steps(w, 5)
	if p.calls != nil || portVisits(t, w, p.ID) != nil {
		t.Fatal("premature log")
	}
	for i := 0; i < 2000 && p.Action == "spool"; i++ {
		w.Tick(nil)
	}
	if !p.crossing() {
		t.Fatal("did not cross")
	}
	incoming := *p.Inbound
	steps(w, incoming.Ticks)
	if p.Action != "dock" || p.calls == nil || p.calls.Entries[0].Kind != "requested" {
		t.Fatal("pending clearance", p.Action, p.calls)
	}
	prior := w.Freeze()
	pending := p.calls
	// Compare every sample to the simulation that supplied it, including
	// the coarse transponder readings immediately before each step.
	start := w.frame
	var measured [][4]int
	for j := 0; j < 2000 && !p.Docked; j++ {
		e := p.grid.objects[p.Target]
		measured = append(measured, [4]int{int(math.Round(distance(&p.ship, e) * 1000)), p.Speed, p.face[0], p.face[1]})
		w.Tick(nil)
	}
	if !p.Docked || p.DockEntry == nil {
		t.Fatal("not docked", p.Action)
	}
	if pending == p.calls || pending.Entries[0].Kind != "requested" || len(pending.Entries[0].Path) != 0 {
		t.Fatal("mutated publication")
	}
	frozen, _ := prior()
	var snapshot profile
	if json.Unmarshal(frozen[p.ID], &snapshot) != nil || !reflect.DeepEqual(snapshot.PortCalls, pending) {
		t.Fatal("inconsistent save")
	}
	b := portVisits(t, w, p.ID)
	if b == nil || len(b.Entries) != 1 || b.Serial != 2 {
		t.Fatal("double counting", b)
	}
	row, r := b.Entries[0], p.DockEntry
	n := len(row.Path)
	if row.Kind != "auto" || !row.Citadel || row.Name != x.Title || row.Model != x.Item || row.RimM != int(math.Round(x.rim()*1000)) || row.Pier != [3]int{} || row.Hull != 152 || row.To != x.Way || row.From != 0 || row.Gap != r.Gap || row.Speed != r.Speed || row.Ticks != int(w.frame-start) || row.Align != r.AlignTicks || row.Warp != r.WarpTicks || n < 12 || n > approachPoints+1 || row.Path[n-1][1] != r.Final {
		t.Fatal("port history", row, r)
	}
	for _, a := range row.Path[:n-1] {
		if measured[a[0]] != [4]int{a[1], a[2], a[6], a[7]} {
			t.Fatal("incorrect sample", a, measured[a[0]])
		}
		pos := axis3{float64(a[3]), float64(a[4]), float64(a[5])}
		if math.Abs((pos.length()-1000*(x.rim()+p.ship.rim()))-float64(a[1])) > 1.5 {
			t.Fatal("relative position", a)
		}
	}
	steps(w, 12)
	if p.DockEntry != nil || !reflect.DeepEqual(portVisits(t, w, p.ID), b) {
		t.Fatal("receipt should expire without losing history")
	}
	view := w.Details(second.ID, Command{Mode: "portbook", Target: p.ID})
	if !bytes.Contains(view, []byte(`"book":null`)) || portVisits(t, w, second.ID) != nil || len(w.Details("absent", Command{Mode: "portbook"})) > 0 {
		t.Fatal("cross-pilot read")
	}
	for _, raw := range [][]byte{w.Details(second.ID, Command{Mode: "inspect", Target: p.ID}), w.Details(p.ID, Command{}), p.Self.packet(false), p.Self.packet(true)} {
		if bytes.Contains(raw, []byte(`"portCalls"`)) || bytes.Contains(raw, []byte(`"path":[[`)) || bytes.Contains(raw, []byte(`"kind":"requested"`)) {
			t.Fatal("detailed path leaked")
		}
	}
	if !bytes.Contains(w.Details(p.ID, Command{}), []byte(`"portSerial":2`)) {
		t.Fatal("missing owner index")
	}
	w = checkpointPress(t, w, clock)
	if !reflect.DeepEqual(portVisits(t, w, p.ID), b) {
		t.Fatal("lost port record on save")
	}
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "undock"})
	if !reflect.DeepEqual(portVisits(t, w, p.ID), b) {
		t.Fatal("lost record after undock")
	}
	t.Logf("exit %dm, %dm/s · approach %d ticks · %d original samples", row.Gap, row.Speed, row.Ticks, n)
}

func TestPortBookStayOutside(t *testing.T) {
	for _, choice := range []string{"withdraw", "coast", "station", "abort"} {
		t.Run(choice, func(t *testing.T) {
			w := New()
			justiceClock(w)
			id := 1
			if choice == "station" {
				id = 0
			}
			p := slotPilot(t, w, "observer", id, 0)
			w.Command(p.ID, Command{Op: "undock"})
			var x *stead
			if choice == "station" {
				w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: 18})
			} else {
				x = openHaven(t, w, p)
				if choice == "coast" {
					sounding(t, w, p, Command{Mode: "yard", Ref: x.ID, RangeKM: 30}, true)
				} else {
					orderCitadel(w, p, x)
				}
			}
			for i := 0; i < 1500 && !p.crossing(); i++ {
				w.Tick(nil)
			}
			if !p.crossing() || p.Inbound == nil {
				t.Fatal("departure", p.notices)
			}
			f := *p.Inbound
			if choice == "withdraw" || choice == "station" {
				steps(w, f.Ticks-1)
				w.Command(p.ID, Command{Op: "stayOutside", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.voyage.To, Ref: f.Order})
				w.Tick(nil)
			} else {
				steps(w, f.Ticks)
			}
			if choice == "abort" {
				w.Command(p.ID, Command{Op: "stop"})
			}
			b := portVisits(t, w, p.ID)
			if p.Docked || b == nil || len(b.Entries) != 1 || p.Action != "idle" {
				t.Fatal("missing arrival", p.Action, b)
			}
			v := b.Entries[0]
			want := map[string]string{"station": "withdraw", "withdraw": "withdraw", "coast": "coast", "abort": "requested"}[choice]
			if v.Kind != want || v.Gap != f.Gap || v.Speed != int(math.Round(f.Exit)) || v.Ticks != 0 || v.Warp != f.Ticks || v.Stand != f.Stand || len(v.Path) != 0 || v.Citadel == (choice == "station") {
				t.Fatal("false admission", v)
			}
			if choice != "coast" && choice != "station" {
				orderCitadel(w, p, x)
				untilMoored(t, w, p, x)
				rows := portVisits(t, w, p.ID).Entries
				if len(rows) != 2 || !reflect.DeepEqual(rows[1], v) || rows[0].Kind != "local" || rows[0].Align != 0 || rows[0].Warp != 0 || rows[0].From != rows[0].To {
					t.Fatal("distinct command merged", rows)
				}
			}
		})
	}
}

func TestPortBookPassenger(t *testing.T) {
	for _, choice := range []string{"pod", "board"} {
		t.Run(choice, func(t *testing.T) {
			w := New()
			clock := justiceClock(w)
			p := slotPilot(t, w, "passenger", 1, 0)
			x := openHaven(t, w, p)
			p.deliverHull(199)
			w.Command(p.ID, Command{Op: "board", Item: 199})
			w.Command(p.ID, Command{Op: "undock"})
			orderCitadel(w, p, x)
			untilMoored(t, w, p, x)
			port := p.berth()
			original := p.calls
			route := p.Travel
			money := p.Credits
			trip := Command{Op: "passenger", Mode: choice, Slot: p.Active + 1, Origin: port + 1, Item: 0, Value: 1}
			w.Command(p.ID, trip)
			if p.Shuttle.Total == 0 {
				t.Fatal("missing scheduled trip", p.notices)
			}
			w.Tick(nil)
			w.Command(p.ID, Command{Op: "shuttle", Mode: "cancel"})
			if p.calls != original || p.Active != 199 || p.Citadel != x.ID || p.Shuttle.Total != 0 {
				t.Fatal("cancelled trip was filed")
			}
			w.Command(p.ID, trip)
			ticks := p.Shuttle.Total
			steps(w, ticks-1)
			if p.calls != original {
				t.Fatal("premature passenger arrival")
			}
			w.Tick(nil)
			if p.Travel != route || p.Berths[199] != port+1 || p.Credits != money || !p.Docked || p.berth() != 1 || p.Citadel != 0 {
				t.Fatal("passenger changed navigation statistics or moved a ship")
			}
			b := portVisits(t, w, p.ID)
			if b == nil || len(b.Entries) != 2 {
				t.Fatal("history", b)
			}
			result := 0
			if choice == "pod" {
				result = capsuleClass
			}
			row := b.Entries[0]
			if row.Kind != "passenger" || row.From != x.Way || row.To != 0 || row.Origin != x.Title || row.Hull != 199 || row.Boarded != result+1 || row.Ticks != ticks || len(row.Path) != 0 || row.Warp != 0 || row.Name != stationName(1, 0) || row.Citadel || p.Active != result {
				t.Fatal("passenger receipt", row, p.Active)
			}
			if !reflect.DeepEqual(b.Entries[1:], original.Entries) {
				t.Fatal("history rewritten")
			}
			w = checkpointPress(t, w, clock)
			p = w.registry[p.ID]
			if !reflect.DeepEqual(b, portVisits(t, w, p.ID)) {
				t.Fatal("lost passenger receipt")
			}
			if !p.inCapsule() {
				w.Command(p.ID, Command{Op: "passenger", Mode: "board", Slot: p.Active + 1, Origin: 2, Item: 199, Value: port, Ref: x.ID})
				if p.Shuttle.Total == 0 {
					t.Fatal("return rejected", p.notices)
				}
				steps(w, p.Shuttle.Total)
				page := portVisits(t, w, p.ID)
				r := page.Entries[0]
				if !r.Citadel || r.Origin != stationName(1, 0) || r.Name != x.Title || r.Hull != 0 || r.Boarded != 200 || len(page.Entries) != 3 {
					t.Fatal("return", r)
				}
			}
		})
	}
}

func TestPortBookLocalAndExpired(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "dock-book", 0, 0)
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 1, Item: 0, Value: 18})
	for j := 0; j < 2400 && !p.Docked; j++ {
		w.Tick(nil)
	}
	if !p.Docked || p.calls == nil || len(p.calls.Entries) != 1 || p.calls.Entries[0].Kind != "auto" || p.calls.Entries[0].Citadel {
		t.Fatal("station", p.calls, p.Action)
	}
	saved := p.calls
	row := saved.Entries[0]
	frozen := w.Freeze()
	for i := 0; i < rememberedPorts+4; i++ {
		row.At++
		p.fileCall(row, 0)
	}
	b := portVisits(t, w, p.ID)
	if len(b.Entries) != rememberedPorts || b.Entries[0].At != row.At || b.Entries[rememberedPorts-1].At != row.At-rememberedPorts+1 {
		t.Fatal("retention")
	}
	f, _ := frozen()
	var state profile
	if json.Unmarshal(f[p.ID], &state) != nil || !reflect.DeepEqual(state.PortCalls, saved) {
		t.Fatal("frozen retention changed")
	}
	good := p.profile().encode()
	if len(good) > 128*1024 {
		t.Fatal("unbounded history", len(good))
	}
	for i, corrupt := range []func(*portBook){
		func(b *portBook) { b.Entries = append(b.Entries, b.Entries[0]) },
		func(b *portBook) { b.Entries[0].From = -1 },
		func(b *portBook) { b.Entries[0].To = 1 << 44 },
		func(b *portBook) { b.Entries[0].Hull = vehicleCount },
		func(b *portBook) { b.Entries[0].Boarded = 4 },
		func(b *portBook) { b.Entries[0].Path[0][0] = 2 },
		func(b *portBook) { b.Entries[0].Path[1][4] = -999999999 },
		func(b *portBook) { b.Entries[0].Path[0][6] = -2 },
		func(b *portBook) { b.Entries[0].Path[0][7] = 9001 },
		func(b *portBook) { b.Entries[0].Livery = -1 },
		func(b *portBook) { b.Entries[0].RimM = -1 },
		func(b *portBook) { b.Entries[0].Pier[1] = 1000001 },
		func(b *portBook) { b.Entries[0].Path = nil },
		func(b *portBook) { b.Entries[0].Ticks = -1 },
		func(b *portBook) { b.Entries[0].Gap++ },
		func(b *portBook) { b.Entries[0].Kind = "invented" },
		func(b *portBook) { b.Entries[0].Name = string(bytes.Repeat([]byte("a"), 85)) },
		func(b *portBook) { b.Serial = 0 },
	} {
		var edited profile
		if json.Unmarshal(good, &edited) != nil {
			t.Fatal("cannot decode original")
		}
		corrupt(edited.PortCalls)
		if edited.PortCalls.valid() {
			t.Fatal("accepted invalid record", i)
		}
		if err := New().Join(p.ID, "review", -1, edited.encode()); err == nil || err.Error() != "到港记录无效" {
			t.Fatal("unsafe profile", i, err)
		}
	}
	w = checkpointPress(t, w, clock)
	if !reflect.DeepEqual(portVisits(t, w, p.ID), b) {
		t.Fatal("retention not persisted")
	}
	p = w.registry[p.ID]
	before := p.portSerial()
	p.grid.dock(p)
	if p.portSerial() != before {
		t.Fatal("administrative dock logged as a player operation")
	}
}

// Produce real completed journeys for the Chrome replay test. Every
// recorded point is made by the same flight controller as the public
// server. Advancing the test clock doesn't skip any simulation steps.
func portBookChart(t *testing.T, w *World, path string, ids []string, clock *int64) {
	t.Helper()
	p := slotPilot(t, w, ids[0], 1, 0)
	q := slotPilot(t, w, ids[1], 1, 0)
	x := openHaven(t, w, p)
	x.Title = "白鹿天垒"
	base := *clock
	w.millis = func() int64 { return base*1000 + int64(w.frame)*200 }
	w.now = func() int64 { return w.millis() / 1000 }
	for _, to := range []int{5, 0} {
		w.Command(p.ID, Command{Op: "undock"})
		w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 2, Item: p.grid.info.Orbit, Value: to})
		for i := 0; i < 3000 && !p.Docked; i++ {
			w.Tick(nil)
		}
		if !p.Docked || p.grid.info.Orbit != to {
			t.Fatal("station dock", to, p.Action, p.notices)
		}
		steps(w, p.PortClock.Hold)
	}
	p.deliverHull(152)
	p.deliverHull(1)
	w.Command(p.ID, Command{Op: "undock"})
	sounding(t, w, p, Command{Mode: "yard", Ref: x.ID, RangeKM: 30}, true)
	for i := 0; i < 2400 && p.grid.info.Orbit != x.Way; i++ {
		w.Tick(nil)
	}
	if p.Docked || p.grid.info.Orbit != x.Way || p.calls.Entries[0].Kind != "coast" {
		t.Fatal("standoff", p.Action, p.notices)
	}
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	w.Command(p.ID, Command{Op: "passenger", Mode: "board", Origin: p.berth() + 1, Slot: p.Active + 1, Item: 152, Value: 1})
	steps(w, p.Shuttle.Total)
	if p.Active != 152 || !p.Docked || p.Citadel != 0 {
		t.Fatal("arrival", p.Active, p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	if p.calls == nil || len(p.calls.Entries) != 6 || p.calls.Entries[0].Kind != "auto" || p.calls.Entries[0].Hull != 152 {
		t.Fatal("incorrect port book", p.calls)
	}
	saveChartFixture(t, w, path, p, q)
}
