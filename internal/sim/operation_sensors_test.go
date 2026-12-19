package sim

import (
	"math"
	"testing"
)

func opUnit(t *testing.T, g *operationGrid, role string) *npc {
	t.Helper()
	for _, u := range g.raid.units {
		if g.meta[&u.Entity].Role == role {
			return u
		}
	}
	t.Fatalf("missing %s", role)
	return nil
}
func TestOperationEscortVelocityAndSensors(t *testing.T) {
	w, p, _ := shipwright(t, 240)
	p.ServiceLog.Trust = 400
	g := operationStart(t, w, p, opRescueContract)
	z := p.grid
	tug := g.tug
	if tug == nil || g.ally != &tug.Entity || tug.helm.velocity.length() <= 0 || tug.helm.velocity.length() >= .142 {
		t.Fatal("tug motion")
	}
	u := opUnit(t, g, "sapper")
	e := &u.Entity
	u.X, u.Y, u.Z = tug.X, tug.Y+3, tug.Z
	u.cooldown = 0
	base := tug.HP
	w.Tick(nil)
	first := g.meta[e]
	if first.Mark != -1 || first.Acquire < 2 || u.Action != "approach" || tug.HP != base {
		t.Fatal("unlocked attack", first, u.Action)
	}
	for i := 0; i < first.Acquire-1; i++ {
		w.Tick(nil)
	}
	if tug.HP != base || g.meta[e].Acquire != 1 {
		t.Fatal("attack before target acquisition", g.meta[e])
	}
	z.spectra = map[*Entity]*signalField{e: {web: 1, size: 1, lock: 1, turrets: 1, launchers: 1, defence: 1, jams: []string{"jammer"}}}
	g.moveEnemies(z, 456)
	if g.meta[e].Mark != 0 || tug.HP != base {
		t.Fatal("ECM did not break contact")
	}
	z.spectra = nil
	w.Tick(nil)
	w.Tick(nil)
	if g.meta[e].Acquire != first.Acquire-1 || tug.HP != base {
		t.Fatal("instant reacquisition")
	}
	left := g.meta[e].Acquire
	pos, vel := tug.X, tug.helm.velocity
	w = deckReload(t, w)
	p = w.registry[p.ID]
	z = p.grid
	z.openOperation()
	g = z.battle
	tug = g.tug
	u = opUnit(t, g, "sapper")
	e = &u.Entity
	if g.meta[e].Acquire != left || tug.helm.velocity != vel || tug.X != pos || g.ally != &tug.Entity {
		t.Fatal("lost flight or sensor state")
	}
	for i := 0; i < left; i++ {
		if tug.HP != base {
			t.Fatal("shot before saved deadline")
		}
		w.Tick(nil)
	}
	if tug.HP >= base || tug.X <= pos || tug.X > pos+.142*float64(left)*flightStep+.00001 {
		t.Fatal("target was not hit or speed not physical", tug.HP, tug.X, pos)
	}
	t.Log("acquisition, ticks", first.Acquire, "resumed with", left, "speed m/s", vel.length()*1000)
}
func TestOperationMedicsAndPulse(t *testing.T) {
	w, p, _ := shipwright(t, 240)
	g := operationStart(t, w, p, opFoundry)
	z := p.grid
	u := opUnit(t, g, "medic")
	x := opUnit(t, g, "node")
	u.X, u.Y, u.Z = x.X, x.Y+3, x.Z
	u.cooldown = 0
	damage := x.Shield + x.MaxHP/3
	z.impact(&p.ship, &x.Entity, "pulse", damage)
	z.hitInvader(p, &x.Entity, damage)
	hp := x.HP
	w.Tick(nil)
	when := g.meta[&u.Entity].Acquire
	if when < 2 || x.HP != hp || u.Target != x.ID {
		t.Fatal("instant repair", hp, x.HP, u.Target)
	}
	for i := 0; i < when; i++ {
		if x.HP != hp {
			t.Fatal("early heal")
		}
		w.Tick(nil)
	}
	if x.HP <= hp {
		t.Fatal("support was not applied")
	}
	r := g.record
	r.Pulse, r.PulseDelay = 13, 87
	r.Blast = [3]float64{2.6, 3.9, 7.7}
	g.sync(z, w.now())
	g.store(z, &w.hub)
	before := z.targetBands(&x.Entity)
	w = deckReload(t, w)
	z = w.registry[p.ID].grid
	z.openOperation()
	g = z.battle
	x = opUnit(t, g, "node")
	if z.targetBands(&x.Entity) != before || g.record.Pulse != 13 || g.record.PulseDelay != 87 || math.Abs(g.raid.X-2.6) > 1e-9 || g.raid.Pulse != 13 {
		t.Fatal("lost enemy layers or pulse telegraph")
	}
}
