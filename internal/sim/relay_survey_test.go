package sim

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"math"
	"slices"
	"testing"
)

func TestRelayAtlas(t *testing.T) {
	// The browser test hashes the same ordered route samples. Include frame
	// counts and both steps even when they share an exact midpoint.
	digest := sha256.New()
	var record [28]byte
	total, trials, stars, ports := 0, 0, 0, 0
	nearest, farthest, clearance := 99., 0., 99.
	var cover []int
	for id := range geo.Stars {
		active := false
		for a := range geo.Stars[id].Ways {
			if !hasStation(id, a) {
				continue
			}
			available := false
			for _, b := range geo.Stars[id].Gates {
				if !relayLeg(id, a, b) {
					continue
				}
				d := orbitAU(id, a, b)
				if id == 0 && a == 0 {
					t.Logf("Dawn gate %d %s: %.9f AU / +%d", b, wayName(id, b), d, relayPay(id, a, b))
				}
				active, available = true, true
				nearest = min(nearest, d)
				farthest = max(farthest, d)
				total++
				q := relayPlan{System: id, Port: a, Gate: b}
				for hull := range vehicleCount {
					n := timetableTicks(id, a, b, hull)
					for _, step := range []int{n / 2, (n + 1) / 2} {
						site := flightMark(id, a, b, hull, step, n)
						for i, v := range [...]int{id, a, b, hull, step, n, site} {
							binary.LittleEndian.PutUint32(record[4*i:], uint32(v))
						}
						digest.Write(record[:])
						if !q.candidate(site) {
							t.Fatalf("auto mark unavailable: %d %d->%d hull %d step %d/%d", id, a, b, hull, step, n)
						}
						for _, way := range []int{a, b} {
							actual := orbitAU(id, site, way)
							clearance = min(clearance, actual-12, 24-actual)
						}
						trials++
					}
				}
			}
			if available {
				ports++
			}
		}
		if active {
			stars++
			cover = append(cover, id)
		}
	}
	if total == 0 || len(cover) == 0 || clearance < 1 {
		t.Fatalf("relay routes %d, minimum margin %.3f", total, clearance)
	}
	t.Logf("Relay samples SHA256 %x", digest.Sum(nil))
	t.Logf("%d orders, %d ports across %d systems, %d midpoints in [%.7f, %.7f] AU. Minimum margin %.6f AU", total, ports, stars, trials, nearest, farthest, clearance)
}

func requestRelay(p *pilot, mode string) Command {
	ref := p.Relay.Ref
	if mode == "book" || mode == "manual" {
		ref = p.Serial + 1
	}
	return Command{Op: "relaySurvey", Mode: mode, Ref: ref, Origin: 1, Item: 0, Value: 35}
}

func TestRelayFlight(t *testing.T) {
	w := New()
	p := join(t, w, "private", 0)
	for _, c := range []Command{
		{Op: "relaySurvey", Mode: "book", Value: 34, Origin: 1, Ref: 1},
		{Op: "relaySurvey", Mode: "book", Value: 35, Origin: 1, Ref: 0},
		{Op: "relaySurvey", Mode: "book", Value: 35, Origin: 1, Item: 18, Ref: 1},
		{Op: "relaySurvey", Mode: "book", Value: 35, Origin: 2, Item: 0, Ref: 1},
	} {
		w.Command(p.ID, c)
	}
	if p.Relay.Ref != 0 {
		t.Fatal("invalid offer", p.Relay)
	}
	order := requestRelay(p, "book")
	w.Command(p.ID, order)
	w.Command(p.ID, order)
	if !p.Relay.Auto || p.Relay.Ref != order.Ref {
		t.Fatal("booking", p.Relay, p.notices)
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: 35})
	frames := flightTime(0, 0, 35)
	steps(w, spoolTicks+(frames+1)/2)
	if len(p.Markers) != 1 || p.Relay.Auto || p.Relay.Site != p.Markers[0].Orbit || !p.validRelays() {
		t.Fatal("midpoint", p.Relay, p.Markers, p.notices)
	}
	b := p.Markers[0]
	fly := readBeam(t, w, p, beamAt(0, 0, 35, 120, 24))
	if fly.Ride == nil || p.Relay.ToGate != 0 {
		t.Fatal("flyby counted", p.Relay)
	}
	steps(w, frames/2-1)
	if p.grid.info.Orbit != 35 {
		t.Fatal("missed initial gate")
	}
	w.Command(p.ID, backToMark(b, 0, 35))
	steps(w, spoolTicks+flightTime(0, 35, b.Orbit))
	if p.grid.info.Orbit != b.Orbit {
		t.Fatal("missed mark", p.Self)
	}
	for _, cmd := range []Command{beamAt(0, b.Orbit, 35, 300, 24), beamAt(0, b.Orbit, 0, 120, 12), beamAt(0, b.Orbit, 34, 120, 24), beamAt(0, b.Orbit, 0, 3600, 24)} {
		readBeam(t, w, p, cmd)
		if p.Relay.ToGate != 0 || p.Relay.ToPort != 0 {
			t.Fatal("unsuitable survey recorded")
		}
		steps(w, sweepFrames)
	}
	file := requestRelay(p, "file")
	r := readBeam(t, w, p, beamAt(0, b.Orbit, 0, 120, 24))
	if !slices.Contains(r.Beacons, 0) || p.Relay.ToPort == 0 || p.Relay.complete() {
		t.Fatal("port bearing", p.Relay, r)
	}
	frozen := p.copyCareer()
	w.Command(p.ID, file)
	again := readBeam(t, w, p, beamAt(0, b.Orbit, 35, 120, 24))
	if again.Problem == "" || p.Relay.complete() || p.Relay.Ref == 0 || !p.validRelays() {
		t.Fatal("reset", again, p.Relay)
	}
	steps(w, sweepFrames)
	r = readBeam(t, w, p, beamAt(0, b.Orbit, 35, 40, 24))
	if !slices.Contains(r.Beacons, 35) || !p.Relay.complete() || !p.validRelays() || frozen.Relay.complete() {
		t.Fatal("gate bearing", p.Relay, r)
	}
	total := float64(p.Relay.ToPort + p.Relay.ToGate)
	if math.Abs(total-orbitAU(0, 0, 35)*kmAU) > 1.1 {
		t.Fatalf("triangle: %f", total)
	}
	t.Logf("site %d, port %d km, gate %d km, total %.9f AU", b.Orbit, p.Relay.ToPort, p.Relay.ToGate, total/kmAU)
	w.Command(p.ID, file)
	if p.Relay.Ref == 0 {
		t.Fatal("claimed outside port")
	}
	raw, err := json.Marshal(p.copyCareer())
	var state career
	if err != nil || json.Unmarshal(raw, &state) != nil || !state.valid() || state.Relay != p.Relay {
		t.Fatal("reload", err, p.Relay)
	}
	dockAt(t, w, p, 0)
	credits, rank := p.Credits, p.Standing
	w.Command(p.ID, file)
	w.Command(p.ID, file)
	w.Command(p.ID, requestRelay(p, "manual"))
	if p.Relay.Ref != 0 || !p.validRelays() || len(p.Markers) != 1 || !slices.Equal(p.Relays, []uint32{35}) || p.Credits != credits+1680 || p.Standing != rank+1 {
		t.Fatal("filing", p.Relay, p.Relays, p.Credits, credits, p.notices)
	}
	state = *p.copyCareer()
	state.Relays[0] = 34
	if state.validRelays() || !p.validRelays() {
		t.Fatal("ledger validation or alias")
	}
}

func TestRelayManualAndRecovery(t *testing.T) {
	w := New()
	p := join(t, w, "manual", 0)
	w.Command(p.ID, requestRelay(p, "manual"))
	before := p.Relay
	if before.Auto || before.Ref == 0 {
		t.Fatal(before)
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: 35})
	n := flightTime(0, 0, 35)
	hit := Command{Op: "bookmark", Mode: "pass", Origin: 1, Value: 35, Note: "观测点"}
	steps(w, spoolTicks)
	middle := nearestFlightSample(p.Inbound, orbitAU(0, 0, 35), .5)
	early := nearestFlightSample(p.Inbound, orbitAU(0, 0, 35), .13)
	steps(w, early)
	w.Command(p.ID, hit)
	if len(p.Markers) != 1 || p.Relay.Site != 0 {
		t.Fatal("premature mark", p.Relay)
	}
	steps(w, middle-early)
	w.Command(p.ID, hit)
	steps(w, n-middle)
	if !p.validRelays() || len(p.Markers) != 2 || p.Relay.Site != p.Markers[1].Orbit {
		t.Fatal("valid mark ignored", p.Relay)
	}
	cancel := requestRelay(p, "cancel")
	w.Command(p.ID, cancel)
	if len(p.Markers) != 2 || p.Relay.Ref != 0 {
		t.Fatal("mark lost on cancellation")
	}
	dockAt(t, w, p, 0)
	w.Command(p.ID, requestRelay(p, "book"))
	w.Command(p.ID, cancel)
	if p.Relay.Auto || p.Relay.Site != p.Markers[1].Orbit || p.Relay.Ref <= before.Ref {
		t.Fatal("reuse failed", p.Relay)
	}
	q := p.Relay
	for _, mutate := range []func(*relayPlan){
		func(q *relayPlan) { q.Ref = 0 }, func(q *relayPlan) { q.Site = 1 << 26 },
		func(q *relayPlan) { q.Auto = true }, func(q *relayPlan) { q.System = -1 },
		func(q *relayPlan) { q.Gate = 0 }, func(q *relayPlan) { q.Port = 9999 }, func(q *relayPlan) { q.ToPort = sweepMaxKM },
		func(q *relayPlan) { q.ToGate = -1 }, func(q *relayPlan) { q.Site = p.Markers[0].Orbit },
	} {
		obj := p.copyCareer()
		mutate(&obj.Relay)
		if obj.valid() {
			t.Fatal("accepted invalid profile", obj.Relay)
		}
	}
	p.Relay.ToPort = int(math.Round(kmAU * orbitAU(0, 0, q.Site)))
	if !p.validRelays() {
		t.Fatal("bad measurement")
	}
	w.Command(p.ID, Command{Op: "bookmark", Mode: "remove", Item: 1, Note: p.Markers[1].Name})
	if len(p.Markers) != 1 || p.Relay.Site != 0 || p.Relay.ToPort != 0 || !p.validRelays() {
		t.Fatal("deleted mark", p.Relay, p.Markers)
	}
	w.Command(p.ID, requestRelay(p, "reserve"))
	if !p.Relay.Auto {
		t.Fatal("recovery failed", p.Relay)
	}
	w.Command(p.ID, requestRelay(p, "cancel"))
	for len(p.Markers) < bookmarkLimit {
		p.Markers = append(p.Markers, p.Markers[0])
	}
	w.Command(p.ID, requestRelay(p, "book"))
	if p.Relay.Ref != 0 || !p.validRelays() {
		t.Fatal("capacity")
	}
}
