package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

// Measure the first completion tick for each service. Don't use the
// prediction formulas as an oracle. Passive charge and module activations
// are deliberately absent here; in flight each new sample revises the plan.
func TestTetherWorkReplay(t *testing.T) {
	_, _, p, _ := shoreFixture(t)
	p.Tether.Repair = true
	p.Equipment.Wear[p.Active][0] = 100
	p.Equipment.Wear[p.Active][1] = 5
	p.Shield = 1
	p.Hull = 1
	p.normalizeBreach()
	p.Energy = 6
	p.Bay.Units = []airUnit{
		{Serial: 1, Ship: p.Active, Model: 6598, Count: 1, Lost: 5},
		{Serial: 2, Ship: p.Active, Model: 6598, Count: 1, Lost: 6},
		{Serial: 3, Ship: p.Active, Model: 6598, Count: 1, Lost: 7, Moor: &stray{}},
		{Serial: 4, Ship: p.Active, Model: 6598, Count: 1, Lost: 8},
		{Serial: 5, Ship: 7, Model: 6598, Count: 1, Lost: 9},
	}
	p.air = map[int]*sortie{4: {npc: npc{Entity: Entity{Variant: 6598}}}}
	p.Bay.Units[1].Shield = p.Bay.Units[1].shieldMax()
	first := p.shoreSchedule()
	if first.Modules != 2 || first.Groups != 2 || first.Frame <= 0 || first.Frame >= first.Plate || first.Gear != 125 || first.Cell != 95 {
		t.Fatal("unexpected initial work", first)
	}
	var times [6]int
	for tick := 0; tick <= 180; tick++ {
		work := p.shoreSchedule()
		c := p.condition()
		bay := p.Bay.Units[:2]
		need := [6]bool{p.Shield < p.MaxShield, c.missing(armorBand) > 0, c.missing(frameBand) > 0, p.Energy < 100, p.Equipment.Wear[p.Active] != (wearMap{}),
			bay[0].Lost > 0 || bay[0].Shield < bay[0].shieldMax() || bay[1].Lost > 0 || bay[1].Shield < bay[1].shieldMax()}
		pending := [6]int{work.Shield, work.Plate, work.Frame, work.Cell, work.Gear, work.Bay}
		for i, active := range need {
			if active != (pending[i] > 0) {
				t.Fatalf("job %d, tick %d, status %t, work %+v", i, tick, active, work)
			}
			if active {
				if tick == 0 {
					times[i] = pending[i]
				}
				if tick+pending[i] != times[i] {
					t.Fatalf("job %d slipped on tick %d, pending %d, original %d", i, tick, pending[i], times[i])
				}
			} else if times[i] > tick {
				t.Fatalf("job %d unexpectedly finished %d < %d", i, tick, times[i])
			}
		}
		for i := 0; i < 5; i++ {
			if p.shoreSchedule() != work {
				t.Fatal("read advanced pulse")
			}
		}
		if !p.Tether.Repair {
			if work != (shoreWork{}) || tick != max(times[0], times[1], times[2], times[3], times[4], times[5]) {
				t.Fatal("stale or early completion", tick, times, work)
			}
			for i, u := range p.Bay.Units[2:] {
				if u.Lost != i+7 || u.Shield != 0 {
					t.Fatal("remote unit changed")
				}
			}
			t.Log("actual completion steps [shield armour structure energy equipment bay]", times)
			return
		}
		p.serviceShore()
	}
	t.Fatal("service did not stop")
}

func TestTetherWorkRemainder(t *testing.T) {
	_, _, p, _ := shoreFixture(t)
	p.Shield = p.MaxShield
	p.Energy = 100
	p.Tether.Repair = true
	p.Equipment.Wear[p.Active] = wearMap{}
	p.Bay.Units = nil
	p.Hull = p.MaxHull - 2
	p.Breach = 1
	p.repairPulse = 4
	want := shoreWork{Plate: 1, Frame: 1}
	if v := p.shoreSchedule(); v != want {
		t.Fatal("one pulse must complete both layers", v)
	}
	p.serviceShore()
	if p.Hull != p.MaxHull || p.Breach != 0 || p.Tether.Repair || p.shoreSchedule() != (shoreWork{}) {
		t.Fatal("completion", p.Hull, p.Breach)
	}
	p.Energy = 70
	if p.shoreSchedule() != (shoreWork{}) {
		t.Fatal("a spent link must not promise another service")
	}
	p.Tether.Repair = true
	p.Hull--
	p.Breach = 1
	if v := p.shoreSchedule(); v.Plate != 0 || v.Frame != 5 || v.Cell != 30 {
		t.Fatal("independent frame repair", v)
	}
	p.castLoose()
	if p.shoreSchedule() != (shoreWork{}) {
		t.Fatal("disconnected beam still predicts repairs")
	}
}

func TestTetherWorkPrivate(t *testing.T) {
	w, _, p, x := shoreFixture(t)
	q := onSurvey(t, w, "shoreobserver", p.sector, x.Way)
	shoreRange(q, x, 15)
	shoreRange(p, x, 15)
	w.Tick(nil)
	p.Hull = 1
	p.Shield = 2
	p.smallOwner = true
	shoreRange(p, x, 5)
	check := func(active, compact bool) shoreWork {
		t.Helper()
		var work shoreWork
		q.compact = compact
		p.grid.fresh, p.fresh, q.fresh = true, true, true
		var own, other bool
		w.Tick(func(id string, b []byte) {
			present := bytes.Contains(b, []byte("\"work\":"))
			if id == q.ID {
				if present {
					t.Fatal("private repair schedule in observer packet")
				}
				if compact && IsStreamFrame(b) || !compact && bytes.Contains(b, []byte("\"type\":\"scene\"")) {
					other = true
				}
			}
			if id != p.ID || len(b) < 1 || b[0] != '{' {
				return
			}
			var v Self
			if json.Unmarshal(b, &v) != nil || v.Type != "self" {
				if present {
					t.Fatal("repair schedule copied outside owner self")
				}
				return
			}
			own = true
			work = v.Tether.Work
			if present != active || work != p.shoreSchedule() {
				t.Fatal("owner schedule", present, work, p.shoreSchedule())
			}
		})
		if !own || !other {
			t.Fatal("missing samples", own, other)
		}
		return work
	}
	a := check(true, true)
	b := check(true, false)
	if a.Plate == 0 || a.Frame <= 1 || a.Plate != b.Plate+1 || a.Frame != b.Frame+1 {
		t.Fatal("schedule did not advance", a, b)
	}
	if bytes.Contains(w.Snapshot()[p.ID], []byte("\"work\":")) {
		t.Fatal("transient work in save")
	}
	shoreRange(p, x, 15)
	check(false, true)
	if p.repairPulse != 0 {
		t.Fatal("partial service retained")
	}
	shoreRange(p, x, 4)
	if v := check(true, false); v.Frame != a.Frame {
		t.Fatal("pulse continued after broken link", a, v)
	}
}
