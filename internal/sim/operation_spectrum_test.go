package sim

import (
	"math"
	"testing"
)

func TestOperationSpectrumCoverage(t *testing.T) {
	for index, row := range operationResponses {
		for _, layer := range row {
			for _, v := range layer {
				if v <= 0 || v > 1 {
					t.Fatalf("missing damage layer at %d: %v", index, layer)
				}
			}
		}
	}
	if operationResponses[24][0] != (operationSpectrum{1, .8, .3, .125}) || operationResponses[8][1] != (operationSpectrum{.5, .65, .75, .8}) || operationResponses[166][2] != (operationSpectrum{.67, .67, .67, .67}) {
		t.Fatal("resonance reference or order")
	}
	for _, f := range enemyDoctrines {
		m := f.Incoming
		if n := m[0] + m[1] + m[2] + m[3]; n != 100 && (n != 0 || f.Name != "走私团伙") {
			t.Fatal("raw mixture", m)
		}
		for _, v := range f.Resistance {
			if v < 0 || v > 100 {
				t.Fatal("resistance", v)
			}
		}
	}
	w, p, _ := shipwright(t, 1)
	sheet := runOrder(t, w, p, Command{Mode: "list"})
	for _, row := range sheet.Rows {
		if row.Opponent == nil || *row.Opponent != *row.doctrine(row.At) {
			t.Fatal("missing doctrine", row.ID)
		}
	}
	if sheet.Protection != p.operationProtection() || sheet.Phases != operationEmitters {
		t.Fatal("private weapon and defense readout")
	}
	w.Command(p.ID, leaveAt(p))
	if !p.inCapsule() {
		t.Fatal("failed to leave ship")
	}
	sheet = runOrder(t, w, p, Command{Mode: "list"})
	if sheet.Protection != (operationResponse{}) || sheet.Rows[0].Need == "" {
		t.Fatal("capsule cannot field a fit")
	}
}

func TestOperationIncomingDamage(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	g := operationStart(t, w, p, opFoundry)
	u := g.raid.units[0]
	// Foundry uses 10/60/0/30. The test hull has incoming multipliers
	// of 73% / 71% / 67% on shield, armor and structure respectively.
	p.stats.Equipment = &fittedData{ShieldResistance: 50, HullResistance: 25, FrameResistance: 10}
	p.MaxShield, p.Shield = 1000, 73
	p.Hull, p.MaxHull, p.Breach = 1500, 1500, 0
	check := func(n, want int) {
		t.Helper()
		if got := g.incoming(p, &u.Entity, n); got != want {
			t.Fatalf("raw %d got %d want %d response %v, %v", n, got, want, p.operationProtection(), p.condition())
		}
	}
	check(200, 73)
	check(400, 73+107) // First 200 spent on shields, 200*0.71*0.75 on armor.
	p.Shield = 0
	check(200, 107)
	p.Hull = frameCapacity(p.Class, p.MaxHull)
	check(50, 30)
	check(200, p.Hull) // Structural overkill cannot earn credit.
	other := Entity{ID: u.ID, Kind: "raider"}
	if g.incoming(p, &other, 200) != p.reducedHit(200) {
		t.Fatal("shared ID applied to detached actor")
	}
	p.Hull = 1500
	p.Shield = 73
	p.grid.hitPilot(p, 400, &u.Entity)
	if p.Shield != 0 || p.Hull != 1393 {
		t.Fatal("ingame damage did not match readout", p.condition())
	}
	for i, expected := range map[int]float64{8: .73, 24: .6175} {
		b := operationResponses[i]
		v := planFor(opFoundry).doctrine(1).Incoming.mean(b[0], 1)
		if math.Abs(expected-v) > 1e-8 {
			t.Fatalf("hull %d exposure %.6f", i, v)
		}
	}
}
func TestOperationOutgoingDamage(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	g := operationStart(t, w, p, opFoundry)
	z := p.grid
	var node *Entity
	for e, m := range g.meta {
		if m.Role == "node" {
			node = e
			break
		}
	}
	if node == nil {
		t.Fatal("missing power relay")
	}
	for i, n := range []int{82, 59, 70, 94} {
		var mix operationSpectrum
		mix[i] = 100
		if g.applyResistance(node, mix, 100) != n {
			t.Fatal(i)
		}
	}
	before := node.Shield + node.HP
	z.applyHeavyShot(p, node, gunSolution{Volley: [4]float64{0, 50, 0, 50}}, fireSolution{pilot: p.ID, to: node.ID, phase: flowDrive}, 1)
	if before-node.HP-node.Shield != 77 || p.Combat.Last != 77 || g.record.Crew[p.ID].Points != 77 {
		t.Fatalf("volley or contribution: %d, %d, %+v", before-node.HP-node.Shield, p.Combat.Last, g.record.Crew[p.ID])
	}
	fake := *node
	if g.applyResistance(&fake, operationEmitters[tideDrive], 100) != 100 {
		t.Fatal("resistance escaped grid")
	}
	var drone *article
	for i := range harbors.Articles {
		v := &harbors.Articles[i]
		if v.Group == "drone" && v.Stats["heat"] > 0 && v.Stats["heat"] == v.Stats["strength"] {
			drone = v
			break
		}
	}
	if drone == nil || g.applyResistance(node, wingSpectrum(drone), 100) != 59 {
		t.Fatal("thermal drone")
	}
	g.spawn(z, "heavy")
	u := g.raid.units[len(g.raid.units)-1]
	reach := p.radioReach()
	g.disrupt(z, u, p, g.meta[&u.Entity])
	if p.haze.Haze != 13 || p.radioReach() >= reach {
		t.Fatal("sensors were not damped")
	}
	for range 15 {
		p.haze.elapse()
	}
	if p.radioReach() != reach {
		t.Fatal("stale electronic warfare")
	}
}
