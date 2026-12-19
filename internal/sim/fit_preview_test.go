package sim

import (
	"bytes"
	"encoding/json"
	"math/rand/v2"
	"os/exec"
	"testing"
)

func TestSlotOnboarding(t *testing.T) {
	w := New()
	for _, j := range []int{137, 138, 139} {
		if err := w.JoinClient("pilot", "A", 0, nil, "s3", j); err != nil {
			t.Fatal(err)
		}
		p := w.registry["pilot"]
		if j >= 138 {
			if p.stats.Equipment == nil || !p.validEquipment() || p.Equipment.Ships[0] != stockFit().encode() || p.Credits != 28500 {
				t.Fatal("missing civilian fit", p.Equipment)
			}
			p.grid.dock(p)
			p.Credits = 500000
			w.Command(p.ID, Command{Op: "purchase", Item: 1})
			if !p.validEquipment() || p.Equipment.Ships[1] != civilianFitting(1, 0).encode() {
				t.Fatal("no starter loadout", p.notices)
			}
			w.Command(p.ID, Command{Op: "board", Item: 1})
			if p.Class != 1 || p.stats.Equipment == nil || !p.stats.Equipment.AB {
				t.Fatal("boarding", p.notices)
			}
		}
		state := w.Leave("pilot")
		if err := w.JoinClient("pilot", "A", 0, state, "s3", 138); err != nil {
			t.Fatal(err)
		}
		p = w.registry["pilot"]
		if (p.stats.Equipment != nil) != (j >= 138) {
			t.Fatal("existing session rewritten")
		}
		if !bytes.Equal(w.Leave("pilot"), state) {
			t.Fatal("profile changed on rejoin")
		}
	}
}

func TestSlotMidPulseStats(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 140000
	v := stockFit()
	v.Slots[9] = 19
	fitNow(t, w, p, v)
	p.Ranks[20] = 1
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, switchBid(p, 8, "heat"))
	revision := p.Revision
	w.Command(p.ID, switchBid(p, 8, "drive"))
	before := p.stats.Drive
	if !p.boostHot || p.Revision <= revision || before.Cost != 30 {
		t.Fatal("drive not published", p.notices)
	}
	w.Command(p.ID, switchBid(p, 8, "cool"))
	p.Ranks[0]++
	p.setStats()
	after := p.stats.Drive
	if after.Bonus != before.Bonus || after.Peak <= before.Peak || after.Cost != before.Cost {
		t.Fatal("pulse was replaced", before, after)
	}
	p.grid.dock(p)
	if p.stats.Drive.Cost != 60 || p.boostHot || p.BoostTicks != 0 {
		t.Fatal("temporary effect survived docking", p.stats.Drive)
	}
}

// Compare public client fitting calculations with the actual server
// calculator, including valid and over-budget plans, skills, resistance,
// slot placement, rigs, penalties, mass and non-linear charge recovery.
func TestSlotPreviewParity(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node required")
	}
	var buf bytes.Buffer
	e := json.NewEncoder(&buf)
	rand := rand.New(rand.NewPCG(734, 138))
	for h, f := range codex.Frames {
		var allowed [5][]int
		for id, a := range codex.Hardware {
			if id == 0 {
				continue
			}
			v := fittedShip{Hull: h}
			slot := a.Position * 8
			if a.Position == droneBay {
				slot = droneSlot
			}
			v.Slots[slot] = uint8(id)
			v.chooseHead()
			if v.wellFormed() {
				allowed[a.Position] = append(allowed[a.Position], id)
			}
		}
		for n := 0; n < 384; n++ {
			p := pilot{}
			p.Level = rand.IntN(10) + 1
			for k := range p.Ranks {
				p.Ranks[k] = rand.IntN(6)
			}
			v := fittedShip{Hull: h, Core: rand.IntN(4), Lens: rand.IntN(len(codex.Lenses))}
			for i := range v.Slots {
				r := position(i)
				if len(allowed[r]) == 0 || (i != droneSlot && i%8 >= f.Slots[r]) || rand.IntN(6) < n%5 {
					continue
				}
				v.Slots[i] = uint8(allowed[r][rand.IntN(len(allowed[r]))])
				if i < firstRig && rand.IntN(6) == 0 {
					v.Slots[i] |= offline
				}
			}
			v.chooseHead()
			if !v.wellFormed() {
				t.Fatal("invalid drawing generated", v)
			}
			p.Active, p.Fit = h, v.Core
			p.Rack.Head[h], p.Rack.Lens[h] = max(0, v.primaryHead()), v.Lens
			p.setEquipment(v)
			p.setStats()
			_, why := v.inspect(p.Ranks)
			m := map[string]any{"code": v.encode(), "ranks": p.Ranks, "level": p.Level, "stats": p.stats, "shield": p.MaxShield, "hull": p.MaxHull, "hold": p.Capacity, "range": p.AttackRange, "ok": why == ""}
			bands := p.condition()
			m["armor"], m["frame"] = bands.Max[armorBand], bands.Max[frameBand]
			p.Energy = rand.IntN(100)
			p.remainderGJ = rand.Float64()
			cost := rand.IntN(101)
			m["initial"] = float64(p.Energy) + p.remainderGJ
			m["cost"] = cost
			wait := 0
			for p.Energy < cost {
				p.recharge()
				wait++
				if wait > 1000 {
					t.Fatal("failed to charge", p.Energy)
				}
			}
			m["wait"] = wait
			m["ready"] = p.Energy
			for range 13 {
				p.recharge()
			}
			p.Energy -= cost
			m["after"] = p.Energy
			frames := rand.IntN(230) + 1
			for range frames {
				p.recharge()
			}
			m["frames"], m["landed"] = frames, p.Energy
			if err := e.Encode(m); err != nil {
				t.Fatal(err)
			}
		}
	}
	c := exec.Command(node, "../../tests/fitparity.mjs")
	c.Stdin = &buf
	out, err := c.CombinedOutput()
	if err != nil {
		t.Fatalf("preview mismatch %v %s", err, out)
	}
	t.Log(string(out))
}
