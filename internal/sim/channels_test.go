package sim

import (
	"bytes"
	"testing"
)

func switchBid(p *pilot, slot int, mode string) Command {
	return Command{Op: "switchgear", Slot: slot, Mode: mode, Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: p.Equipment.Order, Target: p.Equipment.Ships[p.Active]}
}
func connectBid(p *pilot, slot int, e *Entity) Command {
	c := actionOn(p, e, "")
	c.Slot, c.Ref, c.Note = slot+1, p.Equipment.Order, p.Equipment.Ships[p.Active]
	return c
}
func channelTargets(t *testing.T, w *World, p *pilot) (*pilot, *pilot) {
	t.Helper()
	w.Command(p.ID, Command{Op: "undock"})
	q, r := onSurvey(t, w, "teal", 0, 0), onSurvey(t, w, "coral", 0, 0)
	for i, x := range []*pilot{q, r} {
		x.ship.X, x.ship.Y, x.ship.Z = p.ship.X+float64(4+i), p.ship.Y, p.ship.Z
		x.Law.Suspect = w.now() + 240
	}
	return q, r
}
func TestChannelIndependentTargets(t *testing.T) {
	w, p := fittingDock(t)
	v := stockFit()
	v.Slots[1], v.Slots[2], v.Slots[27] = 23, 22, 25
	p.Credits = 100000
	fitNow(t, w, p, v)
	q, r := channelTargets(t, w, p)
	z := p.grid
	c := connectBid(p, 0, &q.ship)
	w.Command(p.ID, c)
	w.Command(p.ID, connectBid(p, 1, &r.ship))
	z.tracking(p)
	if p.Fire != "" || p.Energy != 100 || p.contactFor(r.ID).Left <= 0 || p.Sensors.Runs[1] != r.ID {
		t.Fatal("unexpected immediate cycle", p.Sensors, p.notices)
	}
	for range p.contactFor(r.ID).Total + 1 {
		z.checkContacts(p, true)
	}
	z.tracking(p)
	if p.Energy != 100-7-4 || p.Rack.Switches.Cycles[0] != 5 || p.Rack.Switches.Cycles[1] != 10 || q.Shield != 82 || r.Shield != 100 || p.Combat.Queued != 1 {
		t.Fatal("independent schedules", p.Sensors, p.Rack.Switches, p.Energy, q.Shield, r.Shield, p.Combat)
	}
	if n, left := p.Rack.feed(v, 1); n != 7 || left != 0 || p.Rack.Loaded[0] != 0 || !p.Rack.valid(p) {
		t.Fatal("cross-feed", p.Rack)
	}
	c.Op = "unlock"
	w.Command(p.ID, c)
	if p.Sensors.Runs[0] != "" || p.Sensors.Runs[1] != r.ID || p.Fire != r.ID {
		t.Fatal("lost second channel", p.Sensors)
	}
	acquireForTest(t, z, p, &q.ship)
	w.Command(p.ID, connectBid(p, 27, &q.ship))
	z.tracking(p)
	if p.winglets == nil || p.winglets.mark != &q.ship || p.winglets.members[2].ID == "" || p.Rack.Loaded[0] != 0 {
		t.Fatal("independent drone bay", p.winglets, p.notices)
	}
	stop := connectBid(p, 27, &q.ship)
	stop.Op = "cease"
	w.Command(p.ID, stop)
	if p.Sensors.Runs[wingChannel] != "" || p.Sensors.Runs[1] != r.ID {
		t.Fatal(p.Sensors)
	}
	z.advanceEffects(w.frame + 14)
	if r.Shield >= 100 || p.Combat.Queued != 0 {
		t.Fatal("delayed effect missing", r.Shield, p.Combat)
	}
	before := p.Energy
	stale := connectBid(p, 2, &q.ship)
	stale.Ref--
	w.Command(p.ID, stale)
	if p.Sensors.Runs[2] != "" || p.Energy != before {
		t.Fatal("stale order")
	}
	saved := w.Leave(p.ID)
	if err := w.Join(p.ID, "new-fit", 0, saved); err != nil {
		t.Fatal(err)
	}
	a := w.registry[p.ID]
	if a.Sensors != (sensorBank{}) || a.Rack != p.Rack || !bytes.Equal(w.Save(a.ID), saved) {
		t.Fatal("failed restart", a.Rack, p.Rack)
	}
}
func TestChannelGroupingAndHeat(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 100000
	p.Ranks[20] = 1
	v := stockFit()
	v.Slots[1], v.Slots[2] = 21, 23
	fitNow(t, w, p, v)
	mix := switchBid(p, 0, "combine")
	mix.Value = 2
	noFitting(t, w, p, mix)
	g := switchBid(p, 0, "group")
	w.Command(p.ID, g)
	if p.Rack.Groups[0] != (links{1, 1}) || p.stats.Equipment.Group != 2 {
		t.Fatal("group failed", p.Rack.Groups, p.stats.Equipment)
	}
	noFitting(t, w, p, g)
	q, r := channelTargets(t, w, p)
	z := p.grid
	acquireForTest(t, z, p, &q.ship)
	acquireForTest(t, z, p, &r.ship)
	w.Command(p.ID, switchBid(p, 0, "heat"))
	w.Command(p.ID, connectBid(p, 1, &q.ship))
	w.Command(p.ID, connectBid(p, 2, &r.ship))
	z.tracking(p)
	if q.Shield != 59 || p.Energy != 82 || p.Equipment.Wear[0][0] == 0 || p.Equipment.Wear[0][1] == 0 || p.Equipment.Wear[0][2] != 0 || p.Rack.Switches.Hot != 3 {
		t.Fatal("group payment and heat", q.Shield, p.Energy, p.Equipment, p.Rack.Switches)
	}
	noFitting(t, w, p, switchBid(p, 0, "split"))
	for range 5 {
		z.rackTick(p)
	}
	p.Equipment.Wear[0][1] = 99
	z.tracking(p)
	if p.Equipment.Wear[0][1] != 100 || p.Sensors.Runs[0] != "" || p.Sensors.Runs[2] != r.ID || p.Rack.Groups[0] != (links{}) || !p.validEquipment() {
		t.Fatal("burnout affected another group", p.Equipment, p.Sensors, p.Rack)
	}
	c := switchBid(p, 1, "online")
	noFitting(t, w, p, c)
	z.dock(p)
	fee := p.serviceFee(0)
	c = switchBid(p, 0, "service")
	c.Price = fee
	before := p.Credits
	w.Command(p.ID, c)
	if fee == 0 || p.serviceFee(0) != 0 || p.Credits != before-fee {
		t.Fatal("service")
	}
	w.Command(p.ID, switchBid(p, 1, "online"))
	if p.Equipment.Ships[0] != v.encode() {
		t.Fatal("online after service", p.notices)
	}
	w.Command(p.ID, switchBid(p, 0, "group"))
	w.Command(p.ID, switchBid(p, 0, "split"))
	if p.Rack.Groups[0] != (links{}) || p.stats.Equipment.Group != 1 {
		t.Fatal("not split")
	}
}
func TestChannelProtectionAndReload(t *testing.T) {
	w, p := fittingDock(t)
	v := stockFit()
	v.Slots[1], v.Slots[2] = 24, 23
	fitNow(t, w, p, v)
	q, r := channelTargets(t, w, p)
	z := p.grid
	r.Law.Suspect = 0
	acquireForTest(t, z, p, &q.ship)
	acquireForTest(t, z, p, &r.ship)
	w.Command(p.ID, connectBid(p, 0, &q.ship))
	c := connectBid(p, 1, &r.ship)
	c.Mode = criminal
	w.Command(p.ID, c)
	if p.Sensors.Runs[1] != "" {
		t.Fatal("unauthorized")
	}
	setSafetyForTest(t, p, safetyOff)
	w.Command(p.ID, c)
	setSafetyForTest(t, p, safetyFull)
	if p.Sensors.Runs[1] != "" || p.Sensors.Runs[0] != q.ID {
		t.Fatal("authorization crossed channels")
	}
	z.tracking(p)
	if q.Shield != 82 || r.Shield != 100 || p.Law.Criminal != 0 {
		t.Fatal(q.Shield, r.Shield, p.Law)
	}
	w.Command(p.ID, Command{Op: "cease"})
	for range 5 {
		z.rackTick(p)
	}
	p.Rack.setFeed(v, 2, 2, 0)
	w.Command(p.ID, switchBid(p, 2, "refill"))
	if n, ticks := p.Rack.feed(v, 2); n != 2 || ticks != 20 {
		t.Fatal("reload", n, ticks)
	}
	for range 20 {
		z.rackTick(p)
	}
	if n, ticks := p.Rack.feed(v, 2); n != 8 || ticks != 0 || p.Rack.Stock[tideDrive] != 2 {
		t.Fatal("refill result", p.Rack)
	}
	w.Command(p.ID, switchBid(p, 2, "lead"))
	if p.Rack.Loaded[0] != 8 || p.Rack.Side[0][2] != 0 || p.Rack.Side[0][1] != 12 || !p.Rack.valid(p) {
		t.Fatal("slot swap", p.Rack)
	}
	before := p.Rack
	before.Side[0][2] = 8
	if before.valid(p) {
		t.Fatal("duplicate active rounds")
	}
	before = p.Rack
	before.Stock[shardDrive] = maxStores
	if before.valid(p) {
		t.Fatal("reserve spill")
	}
	z.dock(p)
	fitNow(t, w, p, stockFit())
	if p.Rack.Stock[tideDrive] != 10 || p.Rack.Stock[shardDrive] != 24 || p.Rack.Side[0] != [channelCount]uint16{} {
		t.Fatal("unfit", p.Rack)
	}
}
func TestChannelDualPropAndDefense(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 50000
	v := stockFit()
	v.Slots[9], v.Slots[10] = 19, 34
	fitNow(t, w, p, v)
	w.Command(p.ID, Command{Op: "undock"})
	p.Shield = 20
	w.Command(p.ID, switchBid(p, 8, "drive"))
	if p.BoostTicks != 30 || p.Rack.Switches.Drive != 32 || p.Energy != 70 || p.stats.Drive.Cost != 30 {
		t.Fatal("AB", p.stats, p.Rack)
	}
	w.Command(p.ID, switchBid(p, 9, "drive"))
	if p.Rack.Switches.Drive != 32 || p.Energy != 70 {
		t.Fatal("double thrust")
	}
	w.Command(p.ID, switchBid(p, 10, "shield"))
	w.Command(p.ID, switchBid(p, 10, "shield"))
	if p.Shield != 60 || p.Rack.Switches.Shield != 12 || p.Energy != 70-codex.Hardware[34].Energy {
		t.Fatal("local shield", p.Shield, p.Energy)
	}
	steps(w, 31)
	p.Energy = 100
	w.Command(p.ID, switchBid(p, 9, "drive"))
	if p.BoostTicks != 30 || p.Rack.Switches.Drive != 19 || p.Energy != 40 || p.stats.Drive.Cost != 60 {
		t.Fatal("MWD", p.stats, p.Rack)
	}
	steps(w, 31)
	w.Command(p.ID, switchBid(p, 8, "offline"))
	p.Energy = 94
	noFitting(t, w, p, switchBid(p, 8, "online"))
	p.Energy = 95
	w.Command(p.ID, switchBid(p, 8, "online"))
	if p.Energy != 0 || p.Equipment.Ships[0] != v.encode() {
		t.Fatal("online threshold", p.Energy, p.notices)
	}
}
