package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strconv"
	"sync"
	"testing"
)

func TestPacketNetwork(t *testing.T) {
	seen := map[string]bool{}
	local, cross := 0, 0
	for id, s := range geo.Stars {
		for _, b := range s.Links {
			if findLine(id, b) == nil {
				t.Fatal("unserved link", id, b)
			}
		}
		for j := 1; j < len(s.Ways); j++ {
			if hasStation(id, j) && findLine(id, id+SectorCount*j) == nil {
				t.Fatal("unserved port", id, j)
			}
		}
		for _, l := range sailings()[id] {
			if l.A%SectorCount != id {
				continue
			}
			if seen[l.ship] || l.Fare <= 0 || l.Duration < 80 {
				t.Fatal(l)
			}
			seen[l.ship] = true
			if l.B%SectorCount == id {
				local++
			} else {
				cross++
			}
			for _, from := range []int{l.A, l.B} {
				tick := int64(8_937_652_149)
				when := l.next(from, tick)
				if when-tick < 5 || when-tick >= int64(l.Duration*2+5) || l.phase(when).stage != castOff || l.phase(when).from != from || l.phase(when-1).stage != sortFreight {
					t.Fatal("wrong departure", l)
				}
				if l.next(from, when-4) != when+int64(2*l.Duration) {
					t.Fatal("late ticket")
				}
				due := l.delivery(when)
				if l.phase(due-1).stage != makeFast || l.phase(due).from == from || l.phase(due).stage != sortFreight {
					t.Fatal("missing delivery")
				}
				one, two := 0, 0
				// Compare each direction with the actual player's orbital flight model.
				a, b := l.phase(when).from, l.phase(when).to
				if a%SectorCount == b%SectorCount {
					one = timetableTicks(id, a/SectorCount, b/SectorCount, carrierHull)
				} else {
					one = timetableTicks(a, 0, gateGrid(a, b), carrierHull)
					two = timetableTicks(b, gateGrid(b, a), 0, carrierHull)
				}
				if q := l.phase(when + int64(l.Span[castOff])); q.stage != outboundLeg || q.total != one {
					t.Fatal("outbound duration", l)
				}
				if two > 0 {
					if q := l.phase(due - 1 - int64(l.Span[makeFast])); q.stage != inboundLeg || q.total != two {
						t.Fatal("inbound duration", l)
					}
				}
			}
		}
	}
	if local != 11390 || cross != 5544 {
		t.Fatal(local, cross)
	}
	t.Logf("%d distinct vessels across %d local, %d interstellar routes", len(seen), local, cross)
}

func TestPacketOneShipFourObservers(t *testing.T) {
	w := New()
	a, b := join(t, w, "one", 0), join(t, w, "two", 16)
	g, h := join(t, w, "three", 0), join(t, w, "four", 16)
	transfer(t, w, g, gateGrid(0, 16))
	transfer(t, w, h, gateGrid(16, 0))
	line := findLine(0, 16)
	tick := line.next(0, 8_912_345_678)
	w.millis = func() int64 { return tick * TickMS }
	start := tick
	seen := map[int]bool{}
	current := -1
	states := []int{}
	check := func(id string, buf []byte) {
		var s Scene
		if json.Unmarshal(buf, &s) != nil || s.Type != "scene" {
			return
		}
		n := slices.IndexFunc(s.Entities, func(e Entity) bool { return e.ID == line.ship })
		p := w.registry[id]
		if p.grid == nil {
			t.Fatal("no observer")
		}
		if (p.grid.objects[line.ship] != nil) != (n >= 0) {
			t.Fatal("ghost contact")
		}
		if n < 0 {
			return
		}
		if current >= 0 {
			t.Fatal("duplicate hull", current, id, tick)
		}
		current = s.Sector.ID + SectorCount*s.Sector.Orbit
		e := s.Entities[n]
		if e.Name != line.name || e.Kind != "trader" || s.Sampled != tick*TickMS {
			t.Fatal("wrong ID")
		}
		step := line.phase(tick)
		seen[step.stage] = true
		// JSON rounds each axis to .01 km. Check simulation and wire precision separately.
		atRadius := func(km float64) bool {
			return math.Abs(distance(p.grid.objects[e.ID], &p.grid.gate)-km) < 1e-9 && math.Abs(distance(&e, &p.grid.gate)-km) <= math.Sqrt(3)*.005
		}
		if step.stage == leaveGate && step.ticks == 0 && !atRadius(gateArrivalKM) {
			t.Fatal("wrong receiving radius")
		}
		if step.stage == enterGate && step.ticks == 0 && !atRadius(gateDropKM) {
			t.Fatal("wrong arrival radius")
		}
	}
	for ; tick < start+int64(2*line.Duration); tick++ {
		current = -1
		w.Tick(check)
		if tick == start {
			w.Command(a.ID, Command{Op: "approach", Target: line.ship})
		}
		if current < 0 {
			s := line.phase(tick)
			if s.stage != outboundLeg && s.stage != inboundLeg {
				t.Fatal("lost vessel", tick, s)
			}
			if a.Target == line.ship {
				t.Fatal("stale local target")
			}
			seen[s.stage] = true
		}
		if len(states) == 0 || current != states[len(states)-1] {
			states = append(states, current)
		}
	}
	if a.grid == b.grid || len(seen) != stageCount {
		t.Fatal(seen)
	}
	x, y := gateGrid(0, 16)*SectorCount, gateGrid(16, 0)*SectorCount+16
	if !slices.Equal(states, []int{0, -1, x, y, -1, 16, -1, y, x, -1, 0}) {
		t.Fatal(states)
	}
	t.Log(line.Code, states, float64(line.Duration)*TickMS/1000)
}

func TestPacketAccounting(t *testing.T) {
	r := berth(t)
	tick := int64(8_945_223_431)
	r.World.millis = func() int64 { return tick * TickMS }
	p := r.p
	p.adjust(ice, 10)
	target := 18 * SectorCount
	l := findLine(0, target)
	credits := p.Credits
	parcel := Command{Op: "postPacket", Origin: 0, Slot: target, Target: strconv.FormatInt(l.next(0, tick), 10), Ref: p.Serial + 1, Item: ice, Value: 5, Price: l.tariff(ice, 5)}
	for i := 0; i < 8; i++ {
		forged := parcel
		switch i {
		case 0:
			forged.Price--
		case 1:
			forged.Ref--
		case 2:
			forged.Slot = 99999
		case 3:
			forged.Value = 13
		case 4:
			forged.Item = -1
		case 5:
			forged.Target = "17"
		case 6:
			forged.Value = 11
			forged.Price = l.tariff(ice, 11)
		case 7:
			forged.Origin = target
		}
		r.do(forged)
		if len(p.Packets) != 0 || p.Credits != credits || p.balance(ice) != 10 {
			t.Fatal("accepted stale or invalid quotation", forged)
		}
	}
	p.Credits = parcel.Price - 1
	r.do(parcel)
	if p.Credits != parcel.Price-1 || len(p.Packets) != 0 || p.balance(ice) != 10 {
		t.Fatal("accepted over budget")
	}
	p.Credits = credits
	r.do(parcel)
	if len(p.Packets) != 1 {
		t.Fatal("booking")
	}
	r.do(Command{Op: "recallPacket", Ref: parcel.Ref})
	if len(p.Packets) != 0 || p.balance(ice) != 10 || p.Credits != credits {
		t.Fatal("refund")
	}
	parcel.Ref++
	var wg sync.WaitGroup
	dupe := func(cmd Command) {
		for i := 0; i < 8; i++ {
			wg.Add(1)
			go func() { defer wg.Done(); r.do(cmd) }()
		}
		wg.Wait()
	}
	dupe(parcel)
	if len(p.Packets) != 1 || p.balance(ice) != 5 || p.Credits != credits-parcel.Price {
		t.Fatal("replay")
	}
	v := p.Packets[0]
	tick = v.Depart
	r.do(Command{Op: "recallPacket", Ref: v.ID})
	r.do(Command{Op: "takePacket", Ref: v.ID})
	if len(p.Packets) != 1 {
		t.Fatal("double spend")
	}
	snap := p.profile()
	snap.Career.Packets[0].Units++
	if snap.Career.valid() || !p.career.valid() {
		t.Fatal("ticket snapshot")
	}
	saved := r.World.Leave(p.ID)
	if !bytes.Contains(saved, []byte(l.Code)) {
		t.Fatal("missing ticket in checkpoint")
	}
	w := New()
	w.millis = r.World.millis
	if err := w.Join(p.ID, p.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	other := join(t, w, "Mira", 0)
	if bytes.Contains(w.Details(other.ID, Command{}), []byte(l.Code)) {
		t.Fatal("leaked bill")
	}
	dockAt(t, w, p, 18)
	claim := Command{Op: "takePacket", Ref: v.ID}
	tick = v.Due - 1
	w.Command(p.ID, claim)
	if len(p.Packets) != 1 {
		t.Fatal("early claim")
	}
	tick = v.Due
	fill := p.room()
	p.adjust(ore, fill)
	w.Command(p.ID, claim)
	if len(p.Packets) != 1 {
		t.Fatal("consignment lost with full hold")
	}
	p.adjust(ore, -fill)
	for range 3 {
		w.Command(p.ID, claim)
	}
	if len(p.Packets) != 0 || p.balance(ice) != 10 || p.Credits != credits-v.Paid {
		t.Fatal("claim not idempotent")
	}
	t.Log(fmt.Sprintf("%s %d ticks %d CR", v.Code, v.Due-v.Depart, v.Paid))
}

func TestPacketHeliocentricAlignment(t *testing.T) {
	checked := 0
	for id, service := range sailings() {
		for _, l := range service {
			origin := l.A / SectorCount
			out := l.course(id, origin)
			other := l.B
			if id == l.B {
				other = l.A
			}
			dest := gateGrid(id, other)
			if l.B/SectorCount > 0 {
				dest = l.B / SectorCount
			}
			in := l.course(id, dest)
			if out.add(in).length() > 1e-9 {
				t.Fatal("not reciprocal", id, l.Code)
			}
			x, y, z := orbitPoint(id, origin)
			u, v, w := orbitPoint(id, dest)
			delta := axis3{u - x, y - v, w - z}
			if math.Abs(out.length()-1) > 1e-10 || out.cross(delta).length() > 1e-8 || out.dot(delta) <= 0 {
				t.Fatal("off course", l.Code)
			}
			checked++
		}
	}
	if checked != 22478 {
		t.Fatal(checked)
	}
}
