package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

// Establish a real lock before testing an isolated module effect. Advance
// just the sensor clock so that regen, NPCs and contract clocks stand still.
func acquireForTest(t *testing.T, z *sector, p *pilot, e *Entity) {
	t.Helper()
	z.command(p, Command{Op: "lock", Target: e.ID, Origin: p.sector + 1, Item: z.info.Orbit})
	track := p.contactFor(e.ID)
	if track == nil {
		t.Fatal("no acquisition", e.ID, p.notices)
	}
	for range track.Total + 1 {
		z.checkContacts(p, true)
	}
	if !z.hasFix(p, e) {
		t.Fatal("no fix", track, p.notices)
	}
}

func TestAcquisitionFormula(t *testing.T) {
	w := New()
	p := join(t, w, "observer", 0)
	z := p.grid
	if got := acquisitionTicks(690, 38); got != 16 {
		t.Fatal(got)
	}
	for class, h := range codex.Hulls {
		p.Active = class
		p.setStats()
		r := p.stats.Receiver
		if r != h.Receiver || r.Resolution <= 0 || r.Signature <= 0 || r.Range <= 0 {
			t.Fatal(class, r)
		}
		for _, sig := range []int{32, 38, 44, 75, 93, 125, 220, 330, 1200, 8500} {
			n := acquisitionTicks(r.Resolution, sig)
			want := 40000 / float64(r.Resolution) / math.Pow(math.Log(float64(sig)+math.Sqrt(1+float64(sig*sig))), 2)
			if float64(n)*flightStep+1e-10 < want || float64(n-1)*flightStep >= want {
				t.Fatal(r, sig, n, want)
			}
		}
	}
	p.Active = 0
	p.setStats()
	n := acquisitionTicks(p.stats.Receiver.Resolution, 45)
	if n <= acquisitionTicks(p.stats.Receiver.Resolution, z.signature(&z.arrival(14).rocks[2].Entity)) {
		t.Fatal("small ship acquired first")
	}
	p.Installed[p.Active][0] = 8
	p.Ranks[5], p.Ranks[8] = 3, 4
	p.setStats()
	if p.stats.Receiver.Range <= 65 || p.stats.Receiver.Resolution != 952 || n <= acquisitionTicks(p.stats.Receiver.Resolution, 45) {
		t.Fatal(p.stats.Receiver)
	}
}

func TestAcquisitionQueueAndRelease(t *testing.T) {
	w := New()
	p, q := join(t, w, "captain", 1), join(t, w, "ally", 1)
	z := p.grid
	p.ship.X, p.ship.Y, p.ship.Z = -32, -12, 3
	q.ship.X, q.ship.Y, q.ship.Z = -32, -12, 8
	setSafetyForTest(t, p, safetyPartial)
	cmd := Command{Op: "cycle", Target: q.ID, Mode: "suspect", Origin: 2, Item: z.info.Orbit}
	w.Command(p.ID, cmd)
	c := p.contactFor(q.ID)
	if p.Fire != "" || p.Sensors.Fire != q.ID || c == nil || c.Left != 16 {
		t.Fatal(p.Self)
	}
	for i := 0; i < 16; i++ {
		w.Command(p.ID, cmd)
		steps(w, 1)
		if p.Fire != "" || p.Energy != 100 || p.cooldown != 0 || q.Shield != q.MaxShield || c.Left != 16-i {
			t.Fatal("early or stalled", i, c, p.Fire, q.Shield, p.Energy)
		}
	}
	// Cancel on the final boundary. No effect can run, even on newer ticks.
	w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Target: q.ID, Item: z.info.Orbit})
	steps(w, 3)
	if p.Sensors != (sensorBank{}) || q.Shield != q.MaxShield {
		t.Fatal("late activation")
	}
	w.Command(p.ID, cmd)
	steps(w, 17)
	if !z.hasFix(p, &q.ship) || p.Fire != q.ID || p.Energy != 93 || q.Shield >= q.MaxShield {
		t.Fatal("lost cycle", p.Self, q.Shield)
	}
	q.ship.Z = 70
	steps(w, 1)
	if p.Fire != "" || p.contactFor(q.ID) != nil {
		t.Fatal("held beyond Z range")
	}
	q.ship.Z = 8
	w.Command(p.ID, cmd)
	w.Command(p.ID, Command{Op: "cease"})
	steps(w, 17)
	if p.Fire != "" || !z.hasFix(p, &q.ship) {
		t.Fatal("cease")
	}
	z.dock(q)
	steps(w, 1)
	if p.Sensors != (sensorBank{}) {
		t.Fatal("docked ship remained a target")
	}
}

func TestAcquisitionPrivateParallel(t *testing.T) {
	w := New()
	p, q := join(t, w, "scanner", 0), join(t, w, "nearby", 0)
	z := p.grid
	lock := func(id string) {
		w.Command(p.ID, Command{Op: "lock", Target: id, Origin: p.sector + 1, Item: z.info.Orbit})
	}
	w.Command(p.ID, Command{Op: "lock", Target: "port", Origin: p.sector + 2, Item: z.info.Orbit})
	lock(p.ID)
	if p.Sensors != (sensorBank{}) {
		t.Fatal("self or stale destination")
	}
	for _, id := range []string{"port", "beacon", "g1", q.ID, "t1"} {
		lock(id)
	}
	if p.contactFor("t1") != nil || p.contactFor("port") == nil || p.contactFor(q.ID) == nil {
		t.Fatal("channel limit", p.Sensors)
	}
	b := p.Self.packet(true)
	if !bytes.Contains(b, []byte(`"sensors"`)) || !json.Valid(b) || bytes.Contains(q.Self.packet(false), []byte(`"sensors"`)) {
		t.Fatal("private packet")
	}
	steps(w, 5)
	if !z.hasFix(p, &z.port) || z.hasFix(p, &q.ship) {
		t.Fatal("independent progress", p.Sensors)
	}
	z.dock(p)
	if p.Sensors != (sensorBank{}) {
		t.Fatal("bank survived dock")
	}
}

func TestAcquisitionMining(t *testing.T) {
	w := New()
	p := onSeam(t, w, "miner", 0)
	z := p.grid
	e := z.objects["o14-a3"]
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+1
	start := e.HP
	cmd := Command{Op: "mine", Target: e.ID}
	w.Command(p.ID, cmd)
	n := p.contactFor(e.ID).Total
	for range n {
		w.Command(p.ID, cmd)
		steps(w, 1)
		if e.HP != start || p.Energy != 100 || p.Cargo != 0 || p.Sensors.Extracting || p.cooldown != 0 {
			t.Fatal("early mining", p.Self)
		}
	}
	steps(w, 1)
	if !p.Sensors.Extracting || p.Cargo != p.stats.Mine || start-e.HP != p.Cargo || p.Energy != 97 {
		t.Fatal("first yield", p.Self)
	}
	w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Target: e.ID, Item: z.info.Orbit})
	steps(w, 10)
	if p.Action != "idle" || p.Cargo != p.stats.Mine || p.Sensors != (sensorBank{}) {
		t.Fatal("unlock did not stop mining")
	}
}

func TestAcquisitionRangeAndIdentity(t *testing.T) {
	w := New()
	p := onSeam(t, w, "scope", 0)
	z := p.grid
	e := z.objects["o14-a3"]
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+70
	w.Command(p.ID, Command{Op: "lock", Origin: 1, Target: e.ID, Item: z.info.Orbit})
	if p.contactFor(e.ID) != nil || p.Action != "idle" {
		t.Fatal("out of range manual lock moved hull")
	}
	w.Command(p.ID, Command{Op: "mine", Target: e.ID})
	c := p.contactFor(e.ID)
	steps(w, 4)
	if c == nil || !c.Waiting || c.Left != c.Total || p.Speed <= 0 || p.Cargo != 0 {
		t.Fatal("premature scan", c, p.Self)
	}
	for i := 0; i < 100 && c.Waiting; i++ {
		steps(w, 1)
	}
	if c.Waiting || c.Left != c.Total || distance(&p.ship, e) > float64(p.stats.Receiver.Range) {
		t.Fatal(c)
	}
	steps(w, c.Total)
	if !z.hasFix(p, e) || p.Sensors.Extracting || p.Cargo != 0 {
		t.Fatal("mined beyond collection range")
	}
	other := *e
	z.objects[e.ID] = &other
	steps(w, 1)
	if p.Sensors != (sensorBank{}) || p.Action != "idle" {
		t.Fatal("contact survived identity change")
	}
}

func TestAcquisitionDelayedLink(t *testing.T) {
	w := New()
	p := join(t, w, "tender", 0)
	q := join(t, w, "wing", 0)
	p.Active = 6
	p.setStats()
	p.ship.X, p.ship.Y, p.ship.Z = 21, 22, 10
	q.ship.X, q.ship.Y, q.ship.Z = 21, 22, 12
	q.Shield = 1
	q.regenDelay = 200
	send := func() { w.Command(p.ID, Command{Op: "activate", Target: q.ID, Item: 3}) }
	send()
	c := p.contactFor(q.ID)
	if c == nil || p.Sensors.Link != q.ID {
		t.Fatal(p.Self)
	}
	steps(w, c.Total)
	if p.Energy != 100 || q.Shield != 1 || p.CD[2] != 0 || p.History.Assists != 0 {
		t.Fatal("charged before projection")
	}
	q.ship.Z += 20
	steps(w, 1)
	if !p.grid.hasFix(p, &q.ship) || p.Energy != 100 || q.Shield != 1 || p.CD[2] != 0 || p.Sensors.Link != "" {
		t.Fatal("failed to recheck module range")
	}
	q.ship.Z -= 20
	steps(w, 3)
	if q.Shield != 1 {
		t.Fatal("stale intent")
	}
	send()
	if p.Energy != 78 || q.Shield != 1+p.stats.Link || p.CD[2] != 30 || p.History.Assists != 1 {
		t.Fatal("locked effect", p.Self, q.Shield)
	}
}

func TestAcquisitionNotificationPrivacyAndExpiry(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := onSurvey(t, w, "amber", 0, 0)
	q := onSurvey(t, w, "indigo", 0, 0)
	b := onSurvey(t, w, "witness", 0, 0)
	p.ship.X, q.ship.X, b.ship.X = -18, -13, -15
	for _, x := range []*pilot{p, b} {
		w.Command(x.ID, Command{Op: "lock", Origin: 1, Target: q.ID})
	}
	c := p.contactFor(q.ID)
	if c == nil || c.Total <= 1 {
		t.Fatal("lock missing")
	}
	steps(w, c.Total)
	if q.Incoming != nil {
		t.Fatal("unfinished acquisition disclosed")
	}
	w.Tick(nil)
	if q.Incoming == nil || len(*q.Incoming) != 2 || (*q.Incoming)[0] != (contactNotice{Source: p.ID}) || (*q.Incoming)[1].Source != b.ID {
		t.Fatal("missing incoming contacts", q.Incoming)
	}
	previous := q.Incoming
	w.Tick(nil)
	if previous != q.Incoming {
		t.Fatal("rewrote identical owner state")
	}
	if bytes.Contains(b.Self.packet(false), []byte("incoming")) || !bytes.Contains(q.Self.packet(true), []byte("incoming")) || bytes.Contains(q.Self.packet(false), []byte("sensors")) || bytes.Contains(w.Save(q.ID), []byte("incoming")) {
		t.Fatal("incoming privacy / transient record")
	}
	w.Command(b.ID, Command{Op: "unlock", Origin: 1, Target: q.ID})
	if !reciprocate(p, q, *clock) {
		t.Fatal("duel full")
	}
	p.Energy = 0
	w.Command(p.ID, actionOn(p, &q.ship, ""))
	w.Tick(nil)
	if q.Incoming == nil || len(*q.Incoming) != 1 || (*q.Incoming)[0].Active || q.Shield != q.MaxShield {
		t.Fatal("no charge, should indicate lock only", q.Self)
	}
	p.Energy = 100
	w.Tick(nil)
	if q.Incoming == nil || !(*q.Incoming)[0].Active || q.Shield == q.MaxShield {
		t.Fatal("missed activation", q.Self)
	}
	if (*previous)[0].Active || len(*previous) != 2 {
		t.Fatal("mutated previous observer packet")
	}
	w.Command(p.ID, Command{Op: "cease"})
	w.Tick(nil)
	if q.Incoming == nil || (*q.Incoming)[0].Active {
		t.Fatal("continued aggression")
	}
	w.Leave(p.ID)
	w.Tick(nil)
	if q.Incoming != nil || b.Incoming != nil {
		t.Fatal("stale contact after pilot departure")
	}
}
