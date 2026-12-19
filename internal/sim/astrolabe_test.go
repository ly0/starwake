package sim

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"testing"
)

func atInstrument(p *pilot, mode string, n int) Command {
	ref := p.Exposure.Ref
	if mode == "first" {
		ref = p.Serial + 1
	}
	return Command{Op: "parallax", Origin: p.sector + 1, Item: p.grid.info.Orbit + 1, Mode: mode, Value: n + 1, Ref: ref}
}
func TestAstrolabeWorkingRun(t *testing.T) {
	r := berth(t)
	start := r.p.Credits
	first := atInstrument(r.p, "first", 16)
	expose := func(c Command) {
		t.Helper()
		if r.p.Speed > 0 {
			r.do(c)
			if r.p.Action != "idle" {
				t.Fatal("moving observer allowed to expose")
			}
			for i := 0; i < 50 && r.p.Speed > 0; i++ {
				r.Tick(nil)
			}
		}
		r.do(c)
		if r.p.Action != "parallax" {
			t.Fatalf("refused %+v %+v", c, r.p.notices)
		}
		steps(r.World, exposureTicks-1)
		if r.p.Action != "parallax" || r.p.TaskTime != exposureTicks-1 || r.p.Phase != 15.0/16 {
			t.Fatal("early commit", r.p.Self)
		}
		steps(r.World, 1)
		if r.p.Action != "idle" || r.p.Phase != 0 || r.p.TaskTime != 0 {
			t.Fatal("not released", r.p.Self)
		}
	}
	r.do(first)
	if r.p.Action != "docked" {
		t.Fatal("took a reading in dock")
	}
	r.do(Command{Op: "undock"})
	r.do(first)
	steps(r.World, exposureTicks-1)
	r.do(Command{Op: "stop"})
	steps(r.World, 5)
	if r.p.Exposure.Ref != 0 || r.p.TaskTime != 0 || r.p.Phase != 0 {
		t.Fatal("cancelled scan persisted")
	}
	first.X, first.Y, first.Price = 500, -500, 9000000
	expose(first)
	a := r.p.Exposure
	if a.Ref <= 0 || a.System != 0 || a.Star != 16 || a.A != (fieldFix{1, 100, 100}) || a.B != (fieldFix{}) {
		t.Fatal("first exposure", a)
	}
	for _, c := range []Command{first, atInstrument(r.p, "second", 16), atInstrument(r.p, "file", 16)} {
		r.do(c)
	}
	if r.p.Action != "idle" || r.p.Exposure != a || r.p.Credits != start {
		t.Fatal("same site")
	}
	r.reload(t, 1800)
	if r.p.Exposure != a {
		t.Fatal("lost first reading")
	}
	transfer(t, r.World, r.p, 34)
	second := atInstrument(r.p, "second", 16)
	bad := second
	bad.Item = 1
	r.do(bad)
	r.do(atInstrument(r.p, "second", 26))
	if r.p.Action != "idle" || r.p.Exposure != a {
		t.Fatal("mixed stars")
	}
	expose(second)
	pair := r.p.Exposure
	if pair.A != a.A || pair.B[0] != 35 || !pair.valid(true) || pair.angle() != 27660 {
		t.Fatal("bad result", pair, pair.angle())
	}
	r.do(atInstrument(r.p, "file", 16))
	if r.p.Credits != start || len(r.p.Plates) != 0 {
		t.Fatal("paid from gate")
	}
	r.reload(t, 4)
	if r.p.Exposure != pair {
		t.Fatal("lost pair")
	}
	dock := func() {
		r.do(Command{Op: "dock"})
		steps(r.World, 65)
		if !r.p.Docked {
			t.Fatal("not docked")
		}
	}
	transfer(t, r.World, r.p, 0)
	dock()
	file := atInstrument(r.p, "file", 16)
	r.do(file)
	r.do(file)
	r.do(first)
	if r.p.Credits != start+1200 || len(r.p.Plates) != 1 || r.p.Standing != 2 || r.p.Exposure != (openPlate{}) || r.p.Plates[0] != pair.plate {
		t.Fatal("file", r.p.Credits, r.p.Plates)
	}
	r.reload(t, 900)
	p := r.p
	if p.Credits != start+1200 || len(p.Plates) != 1 || p.Plates[0] != pair.plate {
		t.Fatal("lost file")
	}
	saved := p.copyCareer()
	r.do(Command{Op: "undock"})
	r.do(first)
	if p.Action != "idle" {
		t.Fatal("stale sheet started")
	}
	transfer(t, r.World, p, 35)
	expose(atInstrument(p, "first", 16))
	transfer(t, r.World, p, 0)
	expose(atInstrument(p, "second", 16))
	if p.Exposure.angle() != 144811 {
		t.Fatal("second baseline", p.Exposure.angle())
	}
	dock()
	r.do(file)
	if p.Credits != start+1200 || p.Exposure.Ref == 0 {
		t.Fatal("accepted stale filing")
	}
	r.do(atInstrument(p, "file", 16))
	if p.Credits != start+2100 || p.Standing != 4 || len(p.Plates) != 1 || p.Plates[0].A[0] != 36 || saved.Plates[0] != pair.plate || len(p.Journal) != 2 || p.Journal[1].Delta != 900 {
		t.Fatal("incorrect improvement", p.Credits, p.Plates, p.Journal)
	}
	// A repeated or inferior record can be discarded, never paid twice.
	p.Exposure = pair
	r.do(file)
	if p.Exposure != pair || p.Credits != start+2100 {
		t.Fatal("duplicate payout")
	}
	discard := atInstrument(p, "discard", 16)
	bad = discard
	bad.Ref++
	r.do(bad)
	if p.Exposure != pair {
		t.Fatal("discarded wrong record")
	}
	r.do(discard)
	if p.Exposure != (openPlate{}) || len(p.Plates) != 1 || p.Plates[0] == pair.plate {
		t.Fatal("discard affected archive")
	}
}

func TestAstrolabeFieldLimits(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(Command{Op: "undock"})
	before := p.Exposure
	origin := atInstrument(p, "first", 16)
	for _, op := range []Command{atInstrument(p, "first", 0), atInstrument(p, "first", SectorCount), atInstrument(p, "first", 26), atInstrument(p, "second", 16)} {
		r.do(op)
		if p.Action != "idle" {
			t.Fatal("failed to reject", op)
		}
	}
	// No sight through local planets. Neither the gate address nor another
	// craft's course can be used to claim a measurement at a different site.
	if q := obstruction(0, 26, r.z.surveyFix(p)); q != 7 {
		t.Fatal("expected planet III", q)
	}
	p.ship.X = r.z.port.X + 41
	r.do(origin)
	if p.Action != "idle" {
		t.Fatal("outside site")
	}
	p.ship.X = r.z.port.X + 40
	r.do(origin)
	steps(r.World, 12)
	p.ship.X += 1
	steps(r.World, 4)
	if p.Action != "idle" || p.Exposure != before {
		t.Fatal("left the survey area")
	}
	transfer(t, r.World, p, 1)
	r.do(atInstrument(p, "first", 16))
	if p.Action != "idle" {
		t.Fatal("tether counted as station")
	}
	transfer(t, r.World, p, 0)
	r.do(origin)
	steps(r.World, 10)
	r.reload(t, 2)
	if r.p.Action != "idle" || r.p.TaskTime != 0 || r.p.Exposure != before {
		t.Fatal("partial exposure survived")
	}
	for _, coords := range [][2]int{{4002, 0}, {0, -4002}, {1500, 3200}} {
		if !(fieldFix{1, coords[0], coords[1]}).valid(0) {
			t.Fatal("near", coords)
		}
	}
	c := career{Serial: 2}
	a := plate{System: 0, Star: 16, A: fieldFix{1, 100, 100}, B: fieldFix{35, 120, 150}}
	if !a.valid(true) {
		t.Fatal(a)
	}
	for _, bad := range []plate{
		{}, {System: -1}, {Star: -1}, {System: SectorCount}, {Star: SectorCount},
		{System: 0, Star: 0, A: a.A, B: a.B},
		{System: 0, Star: 26, A: a.A, B: a.B},
		{System: 0, Star: 16, A: fieldFix{math.MaxInt, 0, 0}, B: a.B},
		{System: 0, Star: 16, A: fieldFix{1, -4003, 0}, B: a.B},
		{System: 0, Star: 16, A: fieldFix{1, 0, math.MinInt}, B: a.B},
		{System: 0, Star: 16, A: a.A, B: fieldFix{0, 1, 1}},
		{System: 0, Star: 16, A: a.A, B: fieldFix{19, 0, 0}},
		{System: 0, Star: 16, A: a.B, B: fieldFix{36, 0, 0}},
	} {
		c.Plates = []plate{bad}
		if c.validPlates() {
			t.Fatal("invalid archive", bad)
		}
		c.Plates = nil
		c.Exposure = openPlate{plate: bad, Ref: 1}
		if c.validPlates() {
			t.Fatal("invalid pending", bad)
		}
		c.Exposure = openPlate{}
	}
	c.Plates = []plate{a, a}
	if c.validPlates() {
		t.Fatal("duplicate archive")
	}
	c.Plates = []plate{a}
	c.Exposure = openPlate{plate: a, Ref: 3}
	if c.validPlates() {
		t.Fatal("future serial")
	}
	c.Exposure = openPlate{plate: a, Ref: 2}
	if !c.validPlates() {
		t.Fatal("failed valid file")
	}
}

// Independently compare the results with the client picker for every
// legitimate station x gate x target combination. Also cover a nonzero
// ship fix whose direction is independent of our navigation predictions.
func TestAstrolabeCatalog(t *testing.T)     { verifyCatalog(t, false, false, true) }
func TestInterimSurveyCatalog(t *testing.T) { verifyCatalog(t, false, true, false) }

func TestOriginalSurveyCatalog(t *testing.T) { verifyCatalog(t, true, true, false) }

func TestBeforeFeedersSurveyCatalog(t *testing.T) { verifyCatalog(t, false, false, false) }
func verifyCatalog(t *testing.T, historical, foundingHub, liveFeeders bool) {
	h := sha256.New()
	var trials, clear, usable, home, shifted int
	var book career
	for id, s := range geo.Stars {
		targets := slices.Clone(s.Links)
		for _, j := range geo.Groups[s.Group].Members {
			if j != id && !slices.Contains(targets, j) {
				targets = append(targets, j)
			}
		}
		slices.Sort(targets)
		local := false
		best := plate{}
		peak := 0
		for _, star := range targets {
			if !surveyStar(id, star) {
				t.Fatal(id, star)
			}
			for i := range s.Ways {
				if !hasStation(id, i) || historical && i >= s.Gates[0] {
					continue
				}
				for _, k := range s.Gates {
					for delta := 0; delta < 4; delta++ {
						a, b := [4]fieldFix{{i + 1}, {i + 1, 1935, -2756}, {i + 1, 1935, -2756, 1765}, {i + 1, 0, 0, -4000}}, [4]fieldFix{{k + 1}, {k + 1, -3132, 124}, {k + 1, -3132, 124, -2241}, {k + 1, 0, 0, 4000}}
						f := plate{System: id, Star: star, A: a[delta], B: b[delta], Revised: !historical && b[delta].moved(id) && (liveFeeders || !relocatedGate(id, k)), CurrentHub: !foundingHub && i == 0 && s.FormerHub != nil}
						mask := 0
						if obstructionAt(id, star, f.sight(f.A)) >= 0 {
							mask |= 1
						}
						if obstructionAt(id, star, f.B.placeAt(id, f.Revised)) >= 0 {
							mask |= 2
						}
						angle := f.angle()
						grade := gradePlate(angle)
						var row [13]byte
						binary.LittleEndian.PutUint16(row[0:], uint16(id))
						binary.LittleEndian.PutUint16(row[2:], uint16(star))
						row[4], row[5], row[6], row[7] = byte(i), byte(k), byte(delta), byte(mask)
						binary.LittleEndian.PutUint32(row[8:], uint32(angle))
						row[12] = byte(grade)
						h.Write(row[:])
						if delta > 0 {
							if mask == 0 && grade > 0 {
								shifted++
							}
							continue
						}
						trials++
						if mask == 0 {
							clear++
							if grade > 0 {
								usable++
								if i == 0 {
									local = true
								}
								if angle > peak {
									best = f
									peak = angle
								}
							}
						}
					}
				}
			}
		}
		if local {
			home++
		}
		if peak == 0 || !local {
			t.Fatalf("system %v is inaccessible", id)
		}
		book.Plates = append(book.Plates, best)
	}
	raw, err := json.Marshal(book)
	if err != nil || !book.validPlates() || len(raw) > 512<<10 {
		t.Fatal("full book", len(raw), err)
	}
	var restored career
	if err = json.Unmarshal(raw, &restored); err != nil || !slices.Equal(restored.Plates, book.Plates) {
		t.Fatal("full restore", err)
	}
	trialCount := 379738
	expected := [3]int{317779, 316288, 948888}
	if liveFeeders {
		expected = [3]int{317323, 315408, 946246}
		if fmt.Sprintf("%x", h.Sum(nil)) != "0ac765243a8bf3d6259ef1afc974406b7f97fc71eae406120b883677edf70b6d" {
			t.Errorf("local feeder observations differ, computed %x", h.Sum(nil))
		}
	}
	if !foundingHub && !liveFeeders && fmt.Sprintf("%x", h.Sum(nil)) != "5e2ab5f6a1bd346d4d11a54a57078ce2e711bfe2333c7a66edc49c99e238c42f" {
		t.Fatal("pre-feeder sky differs from v103")
	}
	if foundingHub && !historical {
		expected = [3]int{321586, 320067, 960258}
		// Frozen sweep of v0.100.0, after the gate survey and 448 extra ports.
		if fmt.Sprintf("%x", h.Sum(nil)) != "c58e845486c4f3f8bec993e7c15216ceb837a02c14dfc0eba2a70dcb903fb5ce" {
			t.Fatal("pre-altitude observations changed")
		}
	}
	if historical {
		trialCount = 366184
		expected = [3]int{313072, 311856, 935623}
		// Full pre-rechart server sweep. Includes every mask, angle in
		// milliarcseconds and payment band, in canonical catalogue order.
		if fmt.Sprintf("%x", h.Sum(nil)) != "f4cbac5eb9398638d986579ad9cb20b6c8a01445c441e2b53fc0fbcd3dce01fc" {
			t.Fatal("historical observations changed")
		}
	}
	if trials != trialCount || [3]int{clear, usable, shifted} != expected || home != SectorCount {
		t.Fatal("unexpected plate counts", trials, clear, usable, home, shifted, fmt.Sprintf("%x", h.Sum(nil)))
	}
	t.Logf("sightlines %d %d %d %d %d bytes=%d", trials, clear, usable, home, shifted, len(raw))
	t.Logf("MERIDIAN-CHECK %x", h.Sum(nil))
}

func TestAstrolabeReceivingAndPrivacy(t *testing.T) {
	w := New()
	p := freshlyArrived(t, w, "transit")
	if !p.receiving() {
		t.Fatal("no protection")
	}
	other := atExit(t, w, p.grid, "another", "s3")
	rejected := atInstrument(p, "first", 0)
	rejected.Item = 1
	w.Command(p.ID, rejected)
	if !p.receiving() {
		t.Fatal("refusal changed arrival state")
	}
	active := atInstrument(p, "first", 0)
	w.Command(p.ID, active)
	if p.receiving() || p.Action != "parallax" {
		t.Fatal("read did not clear gate protection", p.Action)
	}
	steps(w, exposureTicks)
	if p.Exposure.Ref != 1 || p.Exposure.Star != 0 || p.Exposure.A != p.grid.surveyFix(p) {
		t.Fatal("did not use measured coordinates", p.Exposure)
	}
	var first, second brief
	if json.Unmarshal(w.Details(p.ID, Command{}), &first) != nil || first.Career.Exposure != p.Exposure {
		t.Fatal("private record missing")
	}
	if json.Unmarshal(w.Details(other.ID, Command{}), &second) != nil || second.Career.Exposure.Ref != 0 {
		t.Fatal("cross-owner plate")
	}
}

// A previously clear sightline is now occulted by a planet. Verify that
// old books, partially completed surveys and current pointings stay distinct.
func TestGateRechartDuringExposure(t *testing.T) {
	const id = 28
	const star = 204
	gate := fieldFix{36, 0, 0, 800}
	port := fieldFix{1, 100, 0}
	f := plate{System: id, Star: star, A: gate, B: port}
	if !gate.moved(id) || !f.valid(true) || f.angle() != 114875 {
		t.Fatalf("old gate moved in archive: %+v", f)
	}
	raw, err := json.Marshal(f)
	if err != nil || string(raw) != `{"system":28,"star":204,"a":[36,0,0,800],"b":[1,100,0]}` {
		t.Fatal("old plate format changed", string(raw))
	}
	committed := career{Plates: []plate{f}}
	if _, band := committed.plateAt(id); band != 4 {
		t.Fatal("old rank", band)
	}
	f.Revised = true
	if f.valid(true) {
		t.Fatal("occluded gate accepted")
	}
	started := openPlate{Ref: 5, plate: plate{System: id, Star: star, A: gate}}
	if !started.valid(false) || checkPoint(started, id, star, port) != "" {
		t.Fatal("cannot complete old exposure")
	}
	started.record(port)
	if started.Revised || started.angle() != 114875 || !started.valid(true) {
		t.Fatal("old gate bearing lost")
	}
	started = openPlate{Ref: 5, plate: plate{System: id, Star: star, A: port}}
	if checkPoint(started, id, star, gate) == "" {
		t.Fatal("current occlusion ignored on second reading")
	}
	started.record(gate)
	if !started.Revised || started.valid(true) {
		t.Fatal("missing chart revision")
	}
	current := plate{System: id, Star: star}
	current.record(gate)
	if !current.Revised || current.valid(false) {
		t.Fatal("current occlusion ignored on first reading")
	}
	invalid := plate{System: id, Star: star, A: port, Revised: true}
	if invalid.valid(false) {
		t.Fatal("no gate for revised record")
	}
}

// Quantised three-axis coordinates remain centre-relative, while the
// acquisition limit is a surface gap for all three installation sizes.
func TestAstrolabeGateEnvelope(t *testing.T) {
	seen := map[int]bool{}
	for id := range geo.Stars {
		for _, dest := range geo.Stars[id].Links {
			rim := gateRim(id, dest)
			if seen[rim] {
				continue
			}
			seen[rim] = true
			way := gateGrid(id, dest)
			last := (instrumentLimit*10 + rim) / 10
			for axis := 1; axis <= 3; axis++ {
				for _, sign := range []int{-1, 1} {
					in := fieldFix{way + 1}
					in[axis] = sign * last
					out := in
					out[axis] += sign
					if !in.valid(id) || out.valid(id) {
						t.Fatal("edge", id, dest, rim, in, out)
					}
					if l := in.place(id).sub((fieldFix{way + 1}).place(id)).length(); math.Abs(l-float64(last)/100) > 0.001 {
						t.Fatal("origin shifted", id, dest, rim, in, l)
					}
				}
			}
			if !(fieldFix{way + 1, 2400, 0, -3200}).valid(id) || (fieldFix{way + 1, 3000, 2000, 3000}).valid(id) {
				t.Fatal("diagonal", id, dest)
			}
		}
	}
	if len(seen) != 3 || !(fieldFix{1, 4002}).valid(0) || (fieldFix{1, 0, 0, -4003}).valid(0) {
		t.Fatal("coverage or station", seen)
	}
}

func TestAstrolabeGlide(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(Command{Op: "undock"})
	p.stop()
	p.velocityAt(axis3{.09, 0, 0})
	cmd := atInstrument(p, "first", 16)
	r.do(cmd)
	if p.Action != "idle" || p.Speed != 90 {
		t.Fatal("unrequested queue")
	}
	cmd.Note = "settle"
	r.do(cmd)
	if p.Action != "parallax" || p.Speed != 90 {
		t.Fatal("failed to queue the exposure")
	}
	pos := p.position()
	steps(r.World, 3)
	if p.Speed <= 0 || p.Speed >= 90 || p.position() == pos || p.TaskTime != 0 || p.Phase != 0 {
		t.Fatal("instant braking, or reading in motion", p.Speed, p.position(), p.TaskTime)
	}
	r.do(Command{Op: "stop"})
	if p.Speed == 0 || p.Action != "idle" {
		t.Fatal("cancel should keep coasting")
	}
	r.do(cmd)
	for i := 0; i < 120 && p.Speed > 0; i++ {
		r.Tick(nil)
		if p.TaskTime != 0 || p.Phase != 0 || p.Exposure.Ref != 0 {
			t.Fatal("counted motion as exposure")
		}
	}
	if p.Speed != 0 || p.Action != "parallax" {
		t.Fatal("did not settle")
	}
	last := p.position()
	steps(r.World, exposureTicks-1)
	if p.Exposure.Ref != 0 || p.TaskTime != exposureTicks-1 || p.position() != last {
		t.Fatal("early or moving exposure")
	}
	r.Tick(nil)
	if p.Exposure.Ref == 0 || p.Exposure.A != p.grid.surveyFix(p) || p.Action != "idle" {
		t.Fatal("did not record final position", p.notices)
	}
}
