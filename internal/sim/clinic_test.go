package sim

import (
	"fmt"
	"testing"
)

func TestClinicCourse(t *testing.T) {
	for _, h := range []int{-1, 0, 179, 186, 214} {
		if x, err := NewClinic(h, false); err == nil || x != nil {
			t.Fatal("unexpected class", h)
		}
	}
	for i := 180; i < 186; i++ {
		for _, challenge := range []bool{false, true} {
			t.Run(fmt.Sprintf("%d_%t", i, challenge), func(t *testing.T) {
				c, err := NewClinic(i, challenge)
				if err != nil {
					t.Fatal(err)
				}
				p := c.students[0]
				w := c.World()
				steps(w, 5)
				if p.Active != i || p.Docked || c.Lesson().Phase != "core" || p.running("triage") != nil {
					t.Fatal("not on station", p.Active, p.Docked, p.notices)
				}
				c.Evaluate()
				if len(c.current) != 0 || c.Lesson().Completed != 0 {
					t.Fatal("phantom rescue")
				}
				core := fireDevice(t, w, p, launchDevice(p, 0))
				if core.Length != 1500 {
					t.Fatal("duration", core.Length)
				}
				c.Evaluate()
				for _, q := range c.students[1:] {
					targetDevice(t, w, p, &q.ship)
				}
				c.Evaluate()
				for turn := 0; turn < 4; turn++ {
					if c.Lesson().Round != turn+1 || len(c.current) == 0 {
						t.Fatal("lost exercise", c.Lesson())
					}
					for _, task := range c.current {
						q := c.students[task.Seat]
						slot := map[string]int{"shield": 1, "armor": 2, "hull": 3, "power": 4}[task.Channel]
						cmd := launchDevice(p, slot)
						cmd.Target = q.ID
						cmd.Mode = p.grid.assistanceRisk(p, q, w.now())
						before := c.Lesson().Completed
						r := fireDevice(t, w, p, cmd)
						wait := r.Left
						c.Evaluate()
						if (slot == 2 || slot == 3) && before != c.Lesson().Completed {
							t.Fatal("early credit")
						}
						for step := 0; step <= wait; step++ {
							steps(w, 1)
							c.Evaluate()
						}
						if c.Lesson().Completed != before+1 {
							t.Fatalf("no %s settlement after %d steps: %+v", task.Channel, wait, c.Lesson())
						}
					}
				}
				a := c.Lesson()
				if a.Phase != "saved" || a.Completed != a.Total || a.Repaired < 1 || a.Pulses != a.Total/4 || a.Elapsed <= 0 {
					t.Fatal(a)
				}
				steps(w, 5)
				c.Evaluate()
				if c.Lesson().Elapsed != a.Elapsed || c.Lesson().Completed != a.Total {
					t.Fatal("unstable score")
				}
			})
		}
	}
}

// Scripted damage and natural recharge are never evidence of a repair.
// The recipient, source, health band and sequence all matter.
func TestClinicSettlementIdentity(t *testing.T) {
	c, err := NewClinic(182, true)
	if err != nil {
		t.Fatal(err)
	}
	w, p, a, b := c.World(), c.students[0], c.students[1], c.students[2]
	z := p.grid
	pulse := func(sender, receiver *pilot, band int, amount int) {
		var hp healthBands
		hp[band] = amount
		z.layerImpact(&sender.ship, &receiver.ship, "link", amount, hp)
	}
	pulse(p, a, shieldBand, 11)
	fireDevice(t, w, p, launchDevice(p, 0))
	c.Evaluate()
	lesson := c.Lesson()
	if lesson.Round != 1 || len(lesson.Tasks) != 2 || lesson.Completed != 0 {
		t.Fatal("pre-exercise pulse counted", lesson)
	}
	lesson.Tasks[1].Done = true
	pulse(b, a, shieldBand, 14)
	pulse(p, b, shieldBand, 14)
	pulse(p, a, armorBand, 14)
	pulse(p, a, shieldBand, 0)
	z.layerImpact(&p.ship, &a.ship, "supply", 0, healthBands{})
	a.Shield = a.MaxShield
	c.Evaluate()
	if v := c.Lesson(); v.Completed != 0 || v.Pulses != 0 || v.Repaired != 0 || v.Tasks[1].Done || a.Shield >= a.MaxShield {
		t.Fatal("wrong settlement or stale full shield", v, a.Shield)
	}
	pulse(p, a, shieldBand, 17)
	a.Shield = a.MaxShield
	c.Evaluate()
	pulse(p, a, shieldBand, 9)
	c.Evaluate()
	if v := c.Lesson(); v.Completed != 1 || v.Repaired != 17 || v.Round != 1 || lesson.Tasks[0].Done || a.Shield != a.MaxShield {
		t.Fatal("duplicated score, live lesson or completed casualty redamaged", v)
	}
	z.layerImpact(&p.ship, &b.ship, "supply", 0, healthBands{})
	pulse(p, b, armorBand, 26)
	c.Evaluate()
	b.Energy = 100
	c.Evaluate()
	if v := c.Lesson(); v.Round != 2 || v.Completed != 2 || v.Pulses != 0 || v.Repaired != 43 || b.Energy >= 100 {
		t.Fatal("stale charge counted or full capacitor", v, b.Energy)
	}
	z.layerImpact(&p.ship, &a.ship, "supply", 0, healthBands{})
	c.Evaluate()
	if c.Lesson().Pulses != 0 {
		t.Fatal("wrong recipient")
	}
	z.layerImpact(&p.ship, &b.ship, "supply", 0, healthBands{})
	c.Evaluate()
	if v := c.Lesson(); v.Pulses != 1 || v.Completed != 3 || v.Repaired != 43 {
		t.Fatal("charge credit", v)
	}
}

func TestClinicClock(t *testing.T) {
	for _, timed := range []bool{true, false} {
		c, err := NewClinic(184, timed)
		if err != nil {
			t.Fatal(err)
		}
		p, w := c.students[0], c.World()
		w.frame += 21000
		c.Evaluate()
		if v := c.Lesson(); v.Elapsed != 0 || v.Phase != "core" {
			t.Fatal("timer before core", v)
		}
		fireDevice(t, w, p, launchDevice(p, 0))
		c.Evaluate()
		w.frame += 90000/TickMS - 1
		c.Evaluate()
		if v := c.Lesson(); v.Elapsed != 89 || v.Phase != "rescue" {
			t.Fatal("ended early", v)
		}
		w.frame++
		c.Evaluate()
		if timed {
			if v := c.Lesson(); v.Elapsed != 90 || v.Phase != "timeout" {
				t.Fatal("deadline ignored", v)
			}
			p.grid.layerImpact(&p.ship, &c.students[1].ship, "link", 14, healthBands{shieldBand: 14})
			w.frame += 55
			c.Evaluate()
			if v := c.Lesson(); v.Completed != 0 || v.Elapsed != 90 || v.Repaired != 0 {
				t.Fatal("late rescue", v)
			}
		} else {
			if v := c.Lesson(); v.Elapsed != 90 || v.Phase != "rescue" {
				t.Fatal("guided timer", v)
			}
			// Expiry restores propulsion and drops the triage bonuses. The
			// un-timed exercise remains open and can be completed normally.
			steps(w, 1501)
			c.Evaluate()
			if p.running("triage") != nil || c.Lesson().Phase != "rescue" || c.students[1].Shield >= c.students[1].MaxShield {
				t.Fatal("course after cycle", c.Lesson())
			}
		}
	}
}
