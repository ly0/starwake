package sim

import (
	"encoding/json"
	"fmt"
	"sort"
	"testing"
)

func opArmPilot(t *testing.T, w *World, p *pilot, id, guns, mine int) {
	p.ServiceLog.Trust = 820
	if id > 0 {
		p.deliverHull(id)
		w.Command(p.ID, Command{Op: "board", Item: id})
	}
	if p.Active != id {
		t.Fatal("wrong active", p.Active, p.notices)
	}
	if guns > 0 {
		fit := civilianFitting(id, p.Fit)
		for j := 0; j < guns; j++ {
			fit.Slots[j] = 21
		}
		if mine > 0 {
			fit.Slots[guns] = 27
		}
		if _, why := p.priceFitting(fit); why != "" {
			t.Fatal("fit", why)
		}
		fitNow(t, w, p, fit)
	}
}
func fireOpPilot(w *World, p *pilot, g *operationGrid) {
	z := p.grid
	targets := []*npc{}
	for _, u := range g.raid.units {
		if u.HP > 0 && !u.Immortal && u.Kind != "trader" && z.objects[u.ID] != nil {
			targets = append(targets, u)
		}
	}
	if len(targets) == 0 {
		return
	}
	score := func(u *npc) float64 {
		r := g.meta[&u.Entity].Role
		parts := map[string]int{"wanted": 1, "charger": 3, "runner": 1, "captain": 2, "core": 2, "sapper": 3, "medic": 4, "drain": 5, "snare": 6, "light": 7, "heavy": 8, "anchor": 9, "node": 10, "rare": 11}
		d := distance(&p.ship, &u.Entity)
		rank := float64(parts[r])*100 + d
		if d > p.AttackRange {
			rank += 900
		}
		if p.Fire == u.ID || p.Sensors.Fire == u.ID {
			rank -= 1350
		}
		return rank
	}
	sort.SliceStable(targets, func(i, j int) bool { return score(targets[i]) < score(targets[j]) })
	u := targets[0]
	if distance(&p.ship, &u.Entity) > p.AttackRange && p.Target != u.ID {
		w.Command(p.ID, Command{Op: "approach", Target: u.ID})
	}
	for i := 0; i < 8; i++ {
		if p.stats.Equipment.plan.kindAt(i) >= 0 && p.Sensors.Runs[i] != u.ID {
			w.Command(p.ID, Command{Op: "cycle", Slot: i + 1, Note: p.Equipment.Ships[p.Active], Ref: p.Equipment.Order, Origin: p.sector + 1, Item: z.info.Orbit, Target: u.ID})
		}
	}
}

func startOpGroup(t *testing.T, w *World, pilots []*pilot, now *int64, plan int) *operationGrid {
	a := planFor(plan)
	p := pilots[0]
	ids := []string{}
	for _, u := range pilots {
		ids = append(ids, u.ID)
	}
	if a.siege() && plan > opAdvance {
		w.hub.Fronts = map[int]*operationFront{geo.Stars[p.sector].Group: {ID: w.hub.next(), Began: *now, Until: *now + 86400, Cleared: plan - opAdvance}}
	}
	if a.solo() {
		runOrder(t, w, p, Command{Mode: "accept", Value: plan, Party: ids})
	}
	for i, u := range pilots {
		w.Command(u.ID, Command{Op: "undock"})
		b := runOrder(t, w, u, Command{Mode: "list", Party: ids})
		entry := b.Rows[plan-1]
		how := "launch"
		if a.combatLink() && i == 0 {
			how = "deploy"
		}
		runOrder(t, w, u, Command{Mode: how, Value: plan, Ref: entry.Ref, Price: b.Price, RunID: b.Front.ID, Party: ids})
	}
	for n := 0; n < 2600; n++ {
		w.Tick(nil)
		if n%5 == 4 {
			*now++
		}
		if p.grid.battle != nil && p.grid.battle.record.Start != 0 {
			return p.grid.battle
		}
	}
	t.Fatal("no field", p.Action, p.notices)
	return nil
}
func workOpPilot(t *testing.T, w *World, p *pilot, g *operationGrid, now int64) bool {
	v := g.record
	z := p.grid
	near := func(e *Entity, km float64) bool {
		if distance(&p.ship, e) > km {
			if p.Target != e.ID || p.Action != "approach" {
				w.Command(p.ID, Command{Op: "approach", Target: e.ID})
			}
			return false
		}
		return true
	}
	aim := func(e *Entity) bool {
		if !z.hasFix(p, e) && p.contactFor(e.ID) == nil {
			w.Command(p.ID, Command{Op: "lock", Target: e.ID, Origin: p.sector + 1, Item: z.info.Orbit})
		}
		return near(e, 6) && z.hasFix(p, e) && v.Crew[p.ID].Cool <= now
	}
	ready := func(e *Entity, mode string) bool {
		if e == nil {
			return false
		}
		if near(e, 2.5) {
			runOrder(t, w, p, opTask(g, mode, e))
		}
		return true
	}
	switch v.plan().Rule {
	case "inspect":
		for _, u := range g.raid.units {
			m := g.meta[&u.Entity]
			if m.Role != "cargo" || u.HP <= 0 {
				continue
			}
			if m.ReadBy != "" {
				return true
			}
			if aim(&u.Entity) && p.Energy >= 4 {
				runOrder(t, w, p, opTask(g, "inspect", &u.Entity))
			}
			return true
		}
		return false
	case "balance":
		for j, e := range g.banks {
			if v.MissionWork.Cells[j] >= 16 {
				if aim(e) && p.Energy >= 10 {
					runOrder(t, w, p, opTask(g, "invert", e))
				}
				return true
			}
		}
		return true
	case "drives":
		if p.salvagers != nil && p.salvagers[2].object != nil {
			return true
		}
		for _, e := range g.drives {
			if e == nil || e.HP <= 0 || z.objects[e.ID] != e {
				continue
			}
			if aim(e) && near(e, 4.9) && p.Energy >= p.moduleCost(p.reclaimer(2).n("draw")) {
				key := z.find(e.ID).recovered.Site
				sounding(t, w, p, Command{Mode: "stripWreck", Ref: key, Target: e.ID, Slot: 2, Value: 1}, true)
			}
			return true
		}
		return true
	case "research":
		if v.Linked != 0 {
			return false
		}
		if near(g.ally, 2.5) {
			if p.Action != "idle" {
				w.Command(p.ID, Command{Op: "stop"})
			}
			if now >= v.Start+60 && p.velocity.length() <= .001 && p.Action == "idle" {
				runOrder(t, w, p, opTask(g, "link", g.ally))
			}
		}
		return true
	case "guard":
		if v.Plan != opAid {
			return false
		}
		if aim(g.ally) && g.ally.HP < g.ally.MaxHP-10 && p.Energy >= 14 {
			runOrder(t, w, p, opTask(g, "repair", g.ally))
		}
		return true
	case "charge":
		if v.Energy < 100 && aim(g.ally) && p.Energy >= 14 {
			runOrder(t, w, p, opTask(g, "charge", g.ally))
		}
		return true
	case "hack":
		if v.Window > 0 {
			return false
		}
		for i, e := range g.relays {
			if v.Codes[i] >= 3 {
				continue
			}
			if aim(e) {
				c := opTask(g, "decode", e)
				c.Pulse = v.Errors*4 + v.Codes[i] + 1
				c.Lane = v.commandPulse(i)
				runOrder(t, w, p, c)
			}
			return true
		}
	case "mine", "recover", "haul":
		if v.Picked > v.Delivered {
			return ready(g.ally, "deliver")
		}
		for _, e := range g.crates {
			if ready(e, "load") {
				return true
			}
		}
		for k := range z.rocks {
			e := &z.rocks[k].Entity
			if e.HP <= 0 {
				continue
			}
			if p.Action != "mine" || p.Target != e.ID {
				w.Command(p.ID, Command{Op: "mine", Target: e.ID})
			}
			return true
		}
	}
	return false
}

// Only the initial inventory, skills, party and prerequisite campaign
// progress are fixtures. After departure all locks, range changes, modules,
// work orders, hostile waves and payouts use the ordinary simulation.
func TestOperationFleetCombat(t *testing.T) {
	for plan := 1; plan < len(operationPlans); plan++ {
		a := planFor(plan)
		t.Run(fmt.Sprint(plan), func(t *testing.T) {
			w, p, now := shipwright(t, opTestStar(a, 1))
			team := []*pilot{p}
			for i := 1; i < a.Team; i++ {
				u := slotPilot(t, w, fmt.Sprintf("pilgrim%d", i), p.sector, 0)
				u.Institute = newFaculty(*now)
				for j, c := range harbors.Courses {
					if c.Bridge == 0 {
						u.Institute.Points[j] = courseThreshold(j, 5)
						u.Institute.Injected[j] = true
					}
				}
				for j := range u.Ranks {
					u.Ranks[j] = 5
				}
				team = append(team, u)
			}
			for i, u := range team {
				hull, guns, mine := 112, 5, 0
				switch plan {
				case opPatrol, opScoutContract, opCache:
					hull, guns = 0, 1
				case opFoundry, opArchiveContract:
					hull, guns = 72, 3
				case opDuel:
					hull, guns = 24, 4
				case opRescueContract:
					hull, guns = 52, 2
				case opStronghold, opSiegeContract, opMother, opCommand, opAnalysis:
					hull, guns = 156, 3
				case opDrives, opDampers, opCustoms:
					if i == 0 {
						hull, guns = 0, 0
					} else {
						hull, guns = 72, 3
					}
				case opTransfer, opVanguard, opAssault, opCode, opAid, opFreight, opVein, opSample:
					if i == 0 {
						hull, guns = 72, 2
						if plan == opVein || plan == opSample {
							mine = 1
						}
					}
				}
				opArmPilot(t, w, u, hull, guns, mine)
			}
			if plan == opDrives {
				opReclaimer(t, w, p)
			}
			g := startOpGroup(t, w, team, now, plan)
			v := g.record
			for j := 0; j < a.Minutes*300+5 && v.Finish == 0; j++ {
				if j%5 == 0 {
					*now++
					for i, u := range team {
						if u.inCapsule() || u.grid.battle != g || u.crossing() {
							continue
						}
						if i == 0 && workOpPilot(t, w, u, g, *now) {
							continue
						}
						fireOpPilot(w, u, g)
						if u.condition().missing(armorBand) > 8 && u.Energy > 30 && u.Rack.Switches.Repair == 0 {
							w.Command(u.ID, Command{Op: "repair"})
						}
					}
				}
				w.Tick(nil)
			}
			paid, loss, points, budget, totalLP := 0, 0, 0, 0, 0
			for _, u := range team {
				if v.Crew[u.ID].Points > 0 {
					points++
				}
				if u.ServiceLog.History[0].Income > 0 || u.ServiceLog.Ticket.Complete > 0 {
					paid++
				}
				if u.inCapsule() {
					loss++
				}
				line := u.ServiceLog.History[0]
				budget += line.Income
				totalLP += line.LP
				if line.Income > 0 && (v.Crew[u.ID].Points == 0 || line.ID != v.ID || line.Points != v.Crew[u.ID].Points) {
					t.Fatalf("unearned reward: %+v", line)
				}
				if u.grid.battle != g {
					continue
				}
				var status struct {
					ID int64
					operationAccount
				}
				if err := json.Unmarshal(w.Command(u.ID, Command{Op: "operations", Mode: "status", Ref: v.ID}), &status); err != nil || status.ID != v.ID || !status.Settled || status.Receipt != line || status.Personal != v.Crew[u.ID] || line.ID == 0 && status.Pending == "" {
					t.Errorf("private receipt %+v want %+v error %v", status, line, err)
				}
				for _, r := range u.ServiceLog.History[1:] {
					if r.ID == v.ID {
						t.Error("paid twice")
					}
				}
			}
			t.Logf("FLEET %02d %d/%d crew%d dead%d seconds%d %s\n", plan, paid, len(team), points, loss, v.Elapsed/5, v.Outcome)
			if budget > (a.Pay+a.premium(v.Star, *now, v))*a.Team || totalLP > a.Team*a.LP || paid > points {
				t.Fatal("fleet budget", budget, totalLP, paid, points)
			}
			if loss > 0 {
				t.Errorf("fleet suffered %d unexpected losses", loss)
			}
			if !successReceipt(p, v) {
				t.Log("leader", p.Active, p.Action, p.Energy, p.Hull, v.Crew[p.ID], v.Wave, v.Elapsed, "allied", v.Allied, v.Picked, v.Delivered, v.Spent, v.Linked, "scan", v.Scan, "journal", p.ServiceLog.History[0])
				t.Fatal(p.notices)
			}
		})
	}
}
