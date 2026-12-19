package sim

import (
	"math/bits"
	"strings"
	"testing"
)

func TestOperationCoastalPermits(t *testing.T) {
	w, p, now := shipwright(t, 1)
	b := runOrder(t, w, p, Command{Mode: "list"})
	w.Command(p.ID, Command{Op: "undock"})
	for _, id := range []int{opDrives, opCustoms, opDampers} {
		if !strings.Contains(b.Rows[id-1].Need, "高安") {
			t.Fatal("permit", b.Rows[id-1])
		}
		rejectOrder(t, w, p, Command{Mode: "launch", Value: id})
		for j := 0; j < 200; j++ {
			if operationDispatch(1, *now+int64(j*3600)) == id {
				t.Fatal("wrong zone")
			}
		}
	}
}
func TestOperationCoastalRecorders(t *testing.T) {
	w, p, now := shipwright(t, 17)
	g := operationStart(t, w, p, opDrives)
	z := p.grid
	if len(w.hub.Wrecks) != 8 || len(z.space.finds) != 8 {
		t.Fatal("not physical")
	}
	first := g.vulnerableDrive()
	x := z.find(first.ID)
	old := w.hub.Battles[g.record.key()]
	// No mounted reclaimer. Opening the hold or shooting an enemy cannot
	// produce a valid log even when a pilot can see the recorder itself.
	opNear(p, first)
	opResolve(t, w, p, first)
	sounding(t, w, p, Command{Mode: "stripWreck", Ref: x.recovered.Site, Target: x.ID, Slot: 2, Value: 1}, false)
	if g.record.MissionWork.Saved != 0 {
		t.Fatal("free evidence")
	}
	// A successful salvage drone retrieves one log. A replay finds no frame.
	z.droneSalvage(p, &sortie{}, x)
	z.droneSalvage(p, &sortie{}, x)
	if g.record.MissionWork.Saved != 1 || old.MissionWork.Saved != 0 || g.record.Crew[p.ID].Duties != 45 {
		t.Fatal("duplicate or aliased", g.record.MissionWork)
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	steps(w, 2)
	z = p.grid
	g = z.battle
	if len(z.space.finds) != 7 || g.record.MissionWork.Saved != 1 || g.drives[0] != nil || g.drives[1] == nil {
		t.Fatal("revived evidence", len(z.space.finds), g.record.MissionWork)
	}
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y = 55, -51
	for j := 0; j < 1900 && g.record.Finish == 0; j++ {
		if j%5 == 0 {
			*now++
		}
		w.Tick(nil)
	}
	if g.record.Finish == 0 || !strings.Contains(g.record.Outcome, "记录仪不足") || bits.OnesCount8(g.record.MissionWork.Lost) != 3 || p.ServiceLog.History[0].Income != 0 {
		t.Fatal("erasure failed", g.record.Outcome, g.record.MissionWork)
	}
	deckReload(t, w)
}
func TestOperationCoastalCapacitors(t *testing.T) {
	w, p, tm := shipwright(t, 17)
	g := operationStart(t, w, p, opDampers)
	a := g.banks[0]
	c := opTask(g, "invert", a)
	opNear(p, a)
	rejectOrder(t, w, p, c)
	opResolve(t, w, p, a)
	p.ship.X = a.X + 6.2 + a.rim() + p.ship.rim()
	rejectOrder(t, w, p, c)
	p.ship.X -= .21
	old, bank := p.Energy, g.record.MissionWork.Cells[0]
	runOrder(t, w, p, c)
	rejectOrder(t, w, p, c)
	m := &g.record.MissionWork
	if p.Energy != old-10 || m.Cells[0] != bank-36 {
		t.Fatal("debit or duplicate", m, p.Energy, old)
	}
	*tm += 3
	for j := 0; j < 100 && m.Cells[0] < 60; j++ {
		w.Tick(nil)
	}
	if m.Cells[0] < 60 {
		t.Fatal("charger never raised the bank", m.Cells)
	}
	opFire(p.grid, p, g)
	m.Cells = [3]int{19, 19, 19}
	m.Dwell = 39
	g.record.Elapsed = 24
	w.Tick(nil)
	if m.Dwell != 0 || g.record.Finish != 0 || m.Cells[2] != 20 {
		t.Fatal("interrupted hold was paid", m)
	}
	m.Cells = [3]int{4, 4, 4}
	steps(w, 39)
	if m.Dwell != 39 || g.record.Finish != 0 {
		t.Fatal("premature control", m)
	}
	w.Tick(nil)
	if !successReceipt(p, g.record) {
		t.Fatal("final deadline", m, g.record.Outcome)
	}
}
func TestOperationCoastalInspection(t *testing.T) {
	w, p, now := shipwright(t, 17)
	g := operationStart(t, w, p, opCustoms)
	z := p.grid
	if len(g.raid.units) != 4 || g.raid.Remaining != 0 {
		t.Fatal("neutral traffic counted as hostiles")
	}
	a := &g.raid.units[0].Entity
	if a.Kind != "trader" || z.liability(p, a, *now) != criminal {
		t.Fatal("no protection")
	}
	inspect := opTask(g, "inspect", a)
	opNear(p, a)
	rejectOrder(t, w, p, inspect)
	opResolve(t, w, p, a)
	runOrder(t, w, p, inspect)
	rejectOrder(t, w, p, inspect)
	steps(w, opInspectTicks-1)
	if g.meta[a].ReadTicks != 1 || a.Kind != "trader" || g.record.Crew[p.ID].Points != 0 {
		t.Fatal("early disclosure")
	}
	w.Command(p.ID, Command{Op: "unlock", Target: a.ID, Origin: p.sector + 1, Item: z.info.Orbit})
	steps(w, 1)
	if g.meta[a].ReadBy != "" || g.meta[a].ReadTicks != 0 || g.record.MissionWork.Cleared != 0 {
		t.Fatal("scan survived loss of lock")
	}
	opResolve(t, w, p, a)
	runOrder(t, w, p, inspect)
	p.ship.X = a.X + 10.2 + a.rim() + p.ship.rim()
	w.Tick(nil)
	if g.meta[a].ReadTicks != 0 || g.record.MissionWork.Cleared != 0 {
		t.Fatal("scan survived loss of range")
	}
	for j := 0; j < 4; j++ {
		e := &g.raid.units[j].Entity
		opNear(p, e)
		opResolve(t, w, p, e)
		old := g.record.Crew[p.ID].Points
		c := opTask(g, "inspect", e)
		runOrder(t, w, p, c)
		steps(w, opInspectTicks)
		if g.record.Crew[p.ID].Points != old+24 {
			t.Fatal("unexpected contribution", g.meta[e])
		}
		rejectOrder(t, w, p, c)
		if e.Kind == "raider" {
			if z.liability(p, e, *now) != "" || g.meta[e].Role != "wanted" {
				t.Fatal("invalid arrest warrant")
			}
		} else if z.liability(p, e, *now) != criminal || g.meta[e].Role != "clear" {
			t.Fatal("mistaken identification")
		}
	}
	if g.counts("wanted") != 1 || g.counts("clear") != 3 || g.record.MissionWork.Cleared != 4 {
		t.Fatal("manifest mismatch")
	}
	deckReload(t, w)
}
func TestOperationCoastalCriminal(t *testing.T) {
	w, p, now := shipwright(t, 17)
	g := operationStart(t, w, p, opCustoms)
	a := &g.raid.units[0].Entity
	opNear(p, a)
	opResolve(t, w, p, a)
	before := a.HP + a.Shield
	w.Command(p.ID, actionOn(p, a, ""))
	steps(w, 2)
	if a.HP+a.Shield != before || p.Law.Criminal > 0 {
		t.Fatal("unconfirmed fire")
	}
	setSafetyForTest(t, p, safetyOff)
	w.Command(p.ID, actionOn(p, a, criminal))
	steps(w, 2)
	if a.HP+a.Shield >= before || !g.record.Crew[p.ID].Sabotage || p.Law.Criminal <= *now {
		t.Fatal("no law response", g.record.Crew[p.ID], p.Law, p.notices)
	}
	rejectOrder(t, w, p, opTask(g, "inspect", a))
	p.grid.resolveCivil(p, a, 9999, "pulse", &p.ship)
	w.Tick(nil)
	if !strings.Contains(g.record.Outcome, "未获授权") || p.ServiceLog.History[0].Income > 0 {
		t.Fatal("innocent loss", g.record.Outcome)
	}
}
