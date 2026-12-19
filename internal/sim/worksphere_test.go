package sim

import (
	"fmt"
	"testing"
)

func TestMiningApproachGroup(t *testing.T) {
	w := New()
	var fleet []*pilot
	for i := 0; i < 12; i++ {
		p := onSeam(t, w, fmt.Sprintf("rockseat%d", i), 0)
		p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
		p.rest()
		fleet = append(fleet, p)
	}
	e := fleet[0].grid.objects["o14-a3"]
	start := e.HP
	primary := separationVector(e, &fleet[0].ship).direction().mul(1.3)
	straight := 0
	for _, p := range fleet {
		w.Command(p.ID, Command{Op: "mine", Target: e.ID})
	}
	steps(w, 1)
	reserved := make([]axis3, len(fleet))
	for i, p := range fleet {
		if !p.approachSet || p.arm.length() > collectionKM || p.position().length() > .1 || p.Cargo != 0 {
			t.Fatal(i, p.arm, p.position(), p.Action)
		}
		reserved[i] = p.arm
		// Initiative rotates each tick. Exactly one ship retains the
		// unoccupied solo approach, independent of pilot list order.
		if p.arm.sub(primary).length() < 1e-6 {
			straight++
		}
		for j := 0; j < i; j++ {
			if p.arm.sub(reserved[j]).length() < .519 {
				t.Fatal("overlap", i, j, p.arm, reserved[j])
			}
		}
	}
	if straight != 1 {
		t.Fatal("solo approaches", straight)
	}
	steps(w, 115)
	total := 0
	for i, p := range fleet {
		if p.Cargo < 5 || p.arm != reserved[i] || p.velocity.length() > .00001 || distance(&p.ship, e) > collectionKM {
			t.Fatal("arrival", i, p.Self, p.velocity)
		}
		want := axis3{e.X, e.Y, e.Z}.add(reserved[i])
		if p.position().sub(want).length() > 1e-6 {
			t.Fatal("incorrect endpoint", p.position(), want)
		}
		total += p.Cargo
	}
	if total != start-e.HP {
		t.Fatal("conservation", total, start-e.HP)
	}
	t.Log("distinct stops, actual shared debit", len(fleet), total)
}

func TestMiningApproachMixedHulls(t *testing.T) {
	for _, axis := range []axis3{{1, 0, 0}, {0, 0, 1}, {.19, -.24, -.94}, {.7, .7, .15}} {
		w := New()
		fleet := make([]*pilot, legacyShips)
		for i := range fleet {
			p := onSeam(t, w, fmt.Sprintf("oreHull%d", i), 0)
			p.Active = i
			p.setStats()
			fleet[i] = p
		}
		e := fleet[0].grid.objects["o14-a3"]
		center := axis3{e.X, e.Y, e.Z}
		start := center.add(axis.direction().mul(9))
		e.HP = 100000
		e.MaxHP = e.HP
		for _, p := range fleet {
			p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
			p.rest()
			w.Command(p.ID, Command{Op: "mine", Target: e.ID})
		}
		steps(w, 1)
		hulls := portLibrary()
		reserve := make([]axis3, len(fleet))
		for i, p := range fleet {
			if !p.approachSet || p.arm.length() > collectionKM || p.arm.dot(axis) < 0 {
				t.Fatalf("point %v %d %+v", axis, i, p.arm)
			}
			reserve[i] = p.arm
			for j, q := range fleet[:i] {
				d := p.arm.sub(q.arm).length()
				gap := hulls.radius[i] + hulls.radius[j] + 2*hullPadding
				if d < gap {
					t.Fatal("ship intersection", axis, i, j, d, gap)
				}
			}
		}
		for range 240 {
			steps(w, 1)
			all := true
			for _, p := range fleet {
				if p.Cargo == 0 || p.velocity.length() > .00001 {
					all = false
				}
			}
			if all {
				break
			}
		}
		for i, p := range fleet {
			if p.Cargo == 0 || p.position().sub(center).sub(reserve[i]).length() > .0001 {
				t.Fatal("missed reserved stop", axis, i, p.Cargo, p.Action, p.position(), reserve[i])
			}
		}
	}
}
