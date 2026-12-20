package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func TestPrecinctFootprints(t *testing.T) {
	for k := 5332; k <= 5345; k++ {
		f := &stead{Item: k}
		if f.portPlot() != (k <= 5343) {
			t.Fatal(k)
		}
		if k > 5343 {
			continue
		}
		if f.plotGap() != 1000 || f.plotGate() != 1000 || int(f.rim()*1000) != installationRadius(k) {
			t.Fatal(k, "radius", f.rim())
		}
		if f.rim()+float64(f.plotFence())+maxArrivalKM+25 > harborLimitKM {
			t.Fatal(k, "margin")
		}
	}
	r, gate := charterPlot(t, false)
	p := r.p[0]
	stageOrder(r.World, p, p.sector, stockpile{5332: 2, 5333: 1, 5334: 1, 5341: 1, 5342: 1, 5343: 1, 5344: 1, 5345: 1})
	for _, kind := range []int{5332, 5333, 5334, 5341, 5342, 5343} {
		// Exactly 1 km less than the required clearance plus 999 m.
		offset := 1000000 + int(gate.rim()*1000) + installationRadius(kind)
		edge := &sitePlan{Way: gate.Way, Ref: gate.ID, East: offset - 1, Bearing: 31}
		probe := r.plotView(t, p, kind, gate.Planet, edge)
		if probe.Chart.Rim != installationRadius(kind) || probe.Chart.Limit != 1000 {
			t.Fatal(kind, probe.Chart)
		}
		if offset <= probe.Chart.Fence*1000 {
			if probe.Chart.Nearest == nil || probe.Chart.Nearest.Gap != 999999 || probe.Checks[0].Why == "" {
				t.Fatal("submetre", kind, probe.Chart)
			}
			edge.East++
		} else {
			if probe.Chart.Site == "" {
				t.Fatal("fence")
			}
			edge.East = 920000
			edge.North = 900000
		}
		q := r.plotView(t, p, kind, gate.Planet, edge)
		if q.Chart.Site != "" || q.Chart.Arrival == nil || q.Checks[0].Why != "" {
			t.Fatal(kind, q.Chart, q.Checks)
		}
		at := metrePoint(*q.Chart.Arrival)
		span := at.sub(metrePoint([3]int{edge.East, edge.North, edge.Up})).length() - float64(installationRadius(kind))/1000 - approachRadius(&p.ship)
		if math.Abs(span-62.5) > .001 {
			t.Fatal("inside shell", kind, span)
		}
		req := workRequest{Action: "yardDeploy", Page: "stead", Mode: "corp", Planet: gate.Planet, Site: edge}
		cmd, _ := deckPreview(t, r.World, p, kind, req)
		if cmd.Target == "" {
			t.Fatal("no quote", kind)
		}
		edge.Bearing++
		badDeck(t, r.World, p, cmd)
		for _, f := range []int{5344, 5345} {
			denyDeck(t, r.World, p, f, req)
		}
	}
}

func precinctFixture(t *testing.T) (*relayTrial, *stead, *stead) {
	t.Helper()
	r := buildRelaysAt(t, 2, 2*sovDay)
	g := r.hub.Yards[r.post[0]]
	p := r.p[0]
	stageOrder(r.World, p, p.sector, stockpile{5332: 1, 5341: 1, 5333: 2, 5334: 1, 5343: 1})
	pair := make([]int64, 0, 2)
	for i, name := range []string{"海岬前港", "浮云船坞"} {
		kind := []int{5332, 5341}[i]
		site := &sitePlan{Way: g.Way, Ref: g.ID, East: []int{-1100000, 1100000}[i], North: []int{292000, 340000}[i], Bearing: []int{83, 271}[i]}
		req := workRequest{Action: "yardDeploy", Page: "stead", Mode: "public", Planet: g.Planet, Site: site, Aim: name, Slot: 13}
		x := authorizeYard(t, r.World, p, kind, req)
		pair = append(pair, x.ID)
		if x.Way != g.Way || x.Azimuth != site.Bearing || !x.preciseOrbit() {
			t.Fatal("port fixture", x)
		}
	}
	*r.tm += 900 + sovDay
	for _, id := range pair {
		x := r.hub.Yards[id]
		core := matchArticle("heart", func(c article) bool { return c.n("key") == x.coreType() })
		stageOrder(r.World, p, p.sector, stockpile{core: 1})
		doDeck(t, r.World, p, core, workRequest{Action: "yardCore", Page: "stead", Ticket: id})
	}
	*r.tm += sovDay - 900
	r.update(t)
	return r, r.hub.Yards[pair[0]], r.hub.Yards[pair[1]]
}
func precinctPilot(t *testing.T) (*relayTrial, *stead, *stead) {
	r, a, b := precinctFixture(t)
	p := r.p[0]
	// Park a purchased frigate in one port and leave it there, while the
	// other hull is active at the opposite quay on the same orbital grid.
	p.grid.command(p, Command{Op: "undock"})
	orderCitadel(r.World, p, a)
	untilMoored(t, r.World, p, a)
	p.deliverHull(3)
	p.Berths[3], p.Quays[3] = p.berth()+1, b.ID
	r.update(t)
	return r, r.hub.Yards[a.ID], r.hub.Yards[b.ID]
}
func TestPrecinctPassenger(t *testing.T) {
	r, a, b := precinctPilot(t)
	p := r.p[0]
	if p.Citadel != a.ID || p.berth() != p.Berths[3]-1 || p.Quays[3] != b.ID || p.Active != 0 {
		t.Fatal("berths")
	}
	r.Command(p.ID, Command{Op: "board", Item: 3})
	if p.Active != 0 {
		t.Fatal("borrowed neighboring hangar")
	}
	goThere := Command{Op: "passenger", Mode: "board", Item: 3, Value: p.berth(), Origin: p.berth() + 1, Slot: 1, Trade: a.ID, Ref: b.ID}
	for i := range 4 {
		c := goThere
		switch i {
		case 0:
			c.Trade = 0
		case 1:
			c.Trade = b.ID
		case 2:
			c.Ref = a.ID
		case 3:
			c.Op = "shuttle"
			c.Mode = ""
		}
		r.Command(p.ID, c)
		if p.Shuttle.Total != 0 {
			t.Fatal("wrong endpoint", i)
		}
	}
	r.Command(p.ID, goThere)
	if p.Shuttle.Total < spoolTicks+15 || p.Shuttle.OriginQuay != a.ID {
		t.Fatal("no trip", p.Shuttle, p.notices)
	}
	steps(r.World, p.Shuttle.Total+3)
	if p.Citadel != b.ID || p.Active != 3 || p.Quays[0] != a.ID || p.position() != b.plotCenter() {
		t.Fatal("passage", p.position(), p.Citadel, p.Active, p.Quays[0], p.notices)
	}
	last := p.calls.Entries[0]
	if !last.valid() || last.Kind != "passenger" || last.OriginQuay != a.ID || last.ArrivalQuay != b.ID || last.From != last.To || last.Name != b.Title || last.Origin != a.Title {
		t.Fatal(last)
	}
	r.update(t)
	p = r.p[0]
	if p.Citadel != b.ID || p.Quays[0] != a.ID || p.calls == nil || p.calls.Entries[0].OriginQuay != a.ID {
		t.Fatal("reopened")
	}
	back := Command{Op: "passenger", Mode: "pod", Item: 0, Origin: p.berth() + 1, Value: p.berth(), Slot: 4, Trade: b.ID, Ref: a.ID}
	r.Command(p.ID, back)
	steps(r.World, p.Shuttle.Total+3)
	if p.Citadel != a.ID || !p.inCapsule() || p.Quays[0] != a.ID || p.Quays[3] != b.ID {
		t.Fatal("pod", p.notices, p.Active, p.Citadel)
	}
}
func TestPrecinctFlight(t *testing.T) {
	r, a, b := precinctPilot(t)
	p := r.p[0]
	w := r.World
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, 8)
	for range 10 {
		if q, why := p.grid.selectCitadel(p, 0, *r.tm); why != "" || q.ID != a.ID {
			t.Fatal("closest")
		}
	}
	for _, x := range []*stead{a, b} {
		actor := p.grid.posts[x.ID]
		if actor == nil || actor.Face != x.installedFace() || flightCenter(&actor.Entity) != x.plotCenter() {
			t.Fatal("posed", x.Title)
		}
	}
	orderCitadel(w, p, b)
	if p.Action != "align" || p.slipDock != b.ID {
		t.Fatal("no alignment", p.Action, p.notices)
	}
	w.Command(p.ID, Command{Op: "stop"})
	if p.slipDock != 0 {
		t.Fatal("stale intent")
	}
	orderCitadel(w, p, b)
	untilMoored(t, w, p, b)
	if p.position() != b.plotCenter() {
		t.Fatal("wrong port", p.position())
	}
}

func TestPrecinctRecall(t *testing.T) {
	r, a, b := precinctFixture(t)
	p := slotPilot(t, r.World, "harbor-guest", a.Realm, 0)
	r.Command(p.ID, Command{Op: "undock"})
	visitHook(t, r.World, p, a, a.rim()+9)
	p.grid.syncPost(a, *r.tm)
	p.grid.syncPost(b, *r.tm)
	orderCitadel(r.World, p, b)
	for range 1000 {
		if p.Action != "align" {
			break
		}
		steps(r.World, 1)
	}
	if p.Action != "slip" || p.slipDock != b.ID {
		t.Fatal("slip", p.Action, p.notices)
	}
	deny := b.clone()
	deny.Policy = "corp"
	r.hub.Yards[b.ID] = deny
	steps(r.World, 150)
	if p.Docked || p.Citadel != 0 || p.slipDock != 0 || p.Action == "dock" || deny.distance(p.grid, p) > 50 {
		t.Fatal("recalled", p.Action, p.Docked, p.Citadel, p.notices)
	}
	r.hub.Yards[b.ID] = b
	orderCitadel(r.World, p, a)
	untilMoored(t, r.World, p, a)
	p.deliverHull(3)
	p.Berths[3], p.Quays[3] = p.berth()+1, b.ID
	for i := range 3 {
		r.Command(p.ID, Command{Op: "passenger", Mode: "board", Item: 3, Value: p.berth(), Origin: p.berth() + 1, Slot: 1, Trade: a.ID, Ref: b.ID})
		duration := p.Shuttle.Total
		if duration != 29 {
			t.Fatal(duration, p.notices)
		}
		steps(r.World, duration-1)
		switch i {
		case 0:
			r.Command(p.ID, Command{Op: "shuttle", Mode: "cancel"})
		case 1:
			r.hub.Yards[b.ID] = deny
		case 2:
			delete(r.hub.Yards, b.ID)
		}
		steps(r.World, 2)
		// Destruction starts asset safety at the local station. A revoked
		// pass or a voluntary cancellation leaves the hull in its old berth.
		quay, where := b.ID, p.berth()+1
		if i == 2 {
			if p.Citadel != a.ID || p.Active != 0 || p.Shuttle.Total != 0 {
				t.Fatal("passenger was not recalled upon arrival")
			}
			// Asset protection is inspected every five simulation steps.
			// The preceding route may finish at any phase of that cycle.
			steps(r.World, 5)
			quay, where = 0, p.sector+1
		}
		if !p.Docked || p.Citadel != a.ID || p.Active != 0 || p.Shuttle.Total != 0 || p.Quays[3] != quay || p.Berths[3] != where {
			t.Fatal(i, p.Docked, p.Citadel, p.Active, p.Quays[3], p.Berths[3], p.Shuttle, p.notices)
		}
		r.hub.Yards[b.ID] = b
	}
}
func TestPrecinctInvalidAddress(t *testing.T) {
	_, a, _ := precinctFixture(t)
	for i := range 6 {
		x := a.clone()
		switch i {
		case 0:
			x.Pad[0] = math.NaN()
		case 1:
			x.Pad[1] = float64(x.plotFence()) + .001
		case 2:
			x.Pad[2] = 0.0003
		case 3:
			x.Way = 0
		case 4:
			x.Planet++
		case 5:
			x.Indoor = true
		}
		if x.preciseOrbit() {
			t.Fatal("invalid port", i)
		}
	}
}

func TestPrecinctAudiences(t *testing.T) {
	r, a, b := precinctPilot(t)
	w, p := r.World, r.p[0]
	z := p.grid
	var seats []*pilot
	for i, port := range []*stead{a, a, b, b, nil} {
		q := slotPilot(t, w, fmt.Sprintf("berth-watch-%d", i), a.Realm, 0)
		w.Command(q.ID, Command{Op: "undock"})
		visitHook(t, w, q, a, a.rim()+12)
		if port != nil {
			z.dock(q)
			q.occupyCitadel(port)
		}
		q.compact = i%2 == 1
		seats = append(seats, q)
	}
	p.compact = true
	view := map[string][]signature{}
	check := func() {
		t.Helper()
		packets := map[string]int{}
		z.publish(func(id string, raw []byte) {
			if IsPackedSelf(raw) {
				return
			}
			if IsStreamFrame(raw) {
				packets[id]++
				return
			}
			var msg struct {
				Type     string
				Base     []signature
				Entities []Entity
			}
			if err := json.Unmarshal(raw, &msg); err != nil {
				t.Fatal(err)
			}
			switch msg.Type {
			case "scope":
				view[id] = msg.Base
			case "scene":
				packets[id]++
				view[id] = nil
				for i := range msg.Entities {
					view[id] = append(view[id], signatureOf(&msg.Entities[i]))
				}
			}
		}, true)
		for _, u := range append(seats, p) {
			if packets[u.ID] != 1 || view[u.ID] == nil {
				t.Fatal("missing scene", u.ID, packets[u.ID])
			}
			for _, q := range append(seats, p) {
				want := !q.Docked || u.Docked && u.Citadel == q.Citadel
				got := false
				for _, row := range view[u.ID] {
					if row.ID == q.ID {
						got = true
					}
				}
				if want != got {
					t.Fatal("wrong audience", u.ID, u.Citadel, q.ID, q.Citadel, want, got)
				}
			}
		}
	}
	check()
	check()
	p.occupyCitadel(b)
	// Force both dictionaries to the same numeric revision on this transfer.
	p.dictionary = z.quayHalls[b.ID].feed.stream.version + 1
	check()
	p.occupyCitadel(a)
	check()
	for _, q := range seats[2:4] {
		w.Command(q.ID, Command{Op: "undock"})
	}
	check()
	if len(z.quayHalls) != 1 || z.quayHalls[b.ID] != nil {
		t.Fatal("unused pier still visible")
	}
	for _, q := range append(seats[:2:2], p) {
		w.Command(q.ID, Command{Op: "undock"})
	}
	check()
	if len(z.quayHalls) != 0 {
		t.Fatal("empty pier")
	}
}

func TestPrecinctSecurity(t *testing.T) {
	w, p, tm := fleetOwner(t)
	*tm += anchorWeek
	h := &w.hub
	for _, kind := range []int{5334, 5340, 5343, 5332, 5341} {
		x := &stead{Item: kind, Realm: p.sector, Planet: 1, Owner: p.ID, Corporation: h.Network.Rosters[p.ID]}
		if !h.placeStead(x, *tm) {
			t.Fatal("independent orbit")
		}
		plan := &sitePlan{Way: x.Way, East: 500000, North: 100000, Up: -50000, Bearing: 0}
		req := workRequest{Action: "yardDeploy", Page: "stead", Mode: "private", Planet: 1, Site: plan}
		if kind == 5334 || kind == 5340 || kind == 5343 {
			denyDeck(t, w, p, kind, req)
			continue
		}
		acquire(t, w, p, kind, 1)
		port := authorizeYard(t, w, p, kind, req)
		if port.Azimuth != 360 || !port.preciseOrbit() || port.Way != plan.Way || port.Pad != [3]float64{500, 100, -50} {
			t.Fatal(kind, port)
		}
	}
}
