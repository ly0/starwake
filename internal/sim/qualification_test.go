package sim

import "testing"

// Check each skill-constrained SKU as an actual item, including its supply
// route and both direct installation and onlining an offline fitted unit.
func TestPartsEverySkillThreshold(t *testing.T) {
	var levels [6]int
	var agencies [6]int
	for id, g := range codex.Hardware {
		skill, grade := g.Requires[0], g.Requires[1]
		if grade == 0 {
			continue
		}
		levels[grade]++
		t.Run(g.Name, func(t *testing.T) {
			w, p := fittingDock(t)
			p.Credits = 1000000
			hull := 0
			if len(g.Hulls) > 0 {
				hull = g.Hulls[0]
			}
			p.registerHull(hull, true)
			fitNow(t, w, p, stockFit())
			origin := p.Credits
			if g.Corp > 0 {
				agency := g.Corp - 1
				agencies[agency]++
				rejectParts(t, w, p, partBid(p, "buy", id, 1))
				p.Equipment.Loyalty[(agency+1)%len(agencies)] = g.LP
				rejectParts(t, w, p, partBid(p, "redeem", id, 1))
				p.Equipment.Loyalty[agency] = g.LP
				sendParts(t, w, p, partBid(p, "redeem", id, 1))
				if p.Equipment.Loyalty[agency] != 0 || p.Equipment.Loyalty[(agency+1)%len(agencies)] != g.LP {
					t.Fatal("loyalty balance not specific to issuer")
				}
			} else {
				sendParts(t, w, p, partBid(p, "buy", id, 1))
			}
			if p.Credits != origin-g.Cost || p.localParts()[id] != 1 {
				t.Fatal("purchase requires skills or wrong payment")
			}
			base := fittedShip{Hull: hull}
			slot := g.Position * 8
			installed := base
			installed.Slots[slot] = uint8(id)
			noFitting(t, w, p, purchaseCommand(p, installed))
			parked := installed
			parked.Slots[slot] |= offline
			fitNow(t, w, p, parked)
			if p.localParts()[id] != 0 || p.Equipment.Paid[hull] != (1<<slot) {
				t.Fatal("wrong inventory after parking")
			}
			for _, r := range codex.Skills[skill].Prerequisites {
				p.Ranks[r[0]] = r[1]
				p.Books.Known |= 1 << r[0]
			}
			p.Books.Known |= 1 << skill
			for rank := 0; rank < grade; rank++ {
				p.Ranks[skill] = rank
				p.setStats()
				noFitting(t, w, p, switchBid(p, slot, "online"))
				noFitting(t, w, p, purchaseCommand(p, installed))
			}
			p.Ranks[skill] = grade
			p.setStats()
			w.Command(p.ID, switchBid(p, slot, "online"))
			if p.installedKey(hull) != installed.encode() || p.Credits != origin-g.Cost || p.localParts()[id] != 0 || !p.validEquipment() {
				t.Fatalf("not online at rank %d: %v", grade, p.notices)
			}
			fitNow(t, w, p, base)
			if p.Credits != origin-g.Cost || p.localParts()[id] != 1 || p.Equipment.Paid[hull] != 0 {
				t.Fatal("unfit did not return precisely one paid unit")
			}
		})
	}
	if levels != [6]int{0, 23, 17, 4, 7, 1} || agencies != [6]int{3, 3, 3, 3, 2, 2} {
		t.Fatal(levels, agencies)
	}
}
