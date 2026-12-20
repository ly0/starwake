package sim

import (
	"math"
	"testing"
)

func arrivalSchool(t *testing.T) (*World, *pilot, *int64) {
	t.Helper()
	return arrivalExercise(t, "watch")
}

func arrivalExercise(t *testing.T, course string) (*World, *pilot, *int64) {
	t.Helper()
	c, e := NewRehearsal(course)
	if e != nil {
		t.Fatal(e)
	}
	names := map[string]string{}
	for i, id := range c.IDs {
		names[id] = c.Names[i]
	}
	w := New()
	ms := w.gateTime()
	w.now = func() int64 { return ms / 1000 }
	w.millis = func() int64 { return ms }
	if err := w.Restore(c.Ledger, names); err != nil {
		t.Fatal(err)
	}
	if err := w.JoinClient(c.IDs[0], c.Names[0], 0, c.Data[0], "s3", 143); err != nil {
		t.Fatal(err)
	}
	steps(w, 10)
	p := w.registry[c.IDs[0]]
	w.Command(p.ID, deckWatch(p))
	v := chair(t, w, p)
	if v.Sail == nil || v.Sail.Reason != "" || len(v.Sail.Slots) != 3 {
		t.Fatal("schedule", v.Sail, p.notices)
	}
	return w, p, &ms
}

func pierOrder(t *testing.T, w *World, p *pilot, level int) Command {
	t.Helper()
	cmd := wallBid(t, w, p, "escort", -1, "")
	cmd.Item = level
	return cmd
}
func TestPierWatch(t *testing.T) {
	w, p, ms := arrivalSchool(t)
	z := p.grid
	x := w.hub.Yards[p.Citadel]
	for _, tier := range []int{-1, 0, 2, 3, 4} {
		w.Command(p.ID, pierOrder(t, w, p, tier))
		if z.convoy != nil {
			t.Fatal("unauthorized level", tier)
		}
	}
	first := pierOrder(t, w, p, 1)
	w.Command(p.ID, first)
	c := z.convoy
	if c == nil || c.Arrival == nil || len(c.Path) != 6 || c.Arrival.Host != postID(x.ID) || !z.reserveMouth(postID(x.ID)) {
		t.Fatal("no route", p.notices)
	}
	w.Command(p.ID, first)
	if z.convoy != c {
		t.Fatal("replayed dispatch")
	}
	l, ok := berthDoor(x.Item, x.installedFace(), x.rim(), c.Arrival.Berth-1)
	if !ok {
		t.Fatal("invalid gate")
	}
	base := flightCenter(&z.posts[x.ID].Entity)
	for i, a := range c.Path {
		d := a.point().sub(base.add(l.sill))
		if math.Abs(d.z) > 1e-6 || d.cross(l.out).length() > 1e-6 || i > 0 && a.point().sub(c.Path[i-1].point()).dot(l.out) >= 0 {
			t.Fatal("nonhorizontal", a, d, l)
		}
	}
	cleared := map[int]bool{}
	seen := map[string]bool{}
	last := ""
	now := *ms
	for tick := 0; tick < 2700 && !c.ended(); tick++ {
		*ms += TickMS
		w.Tick(nil)
		if c.Phase != last {
			t.Log("phase", c.Phase, c.Leg, "seconds", (*ms-now)/1000, "HP", c.vessel.HP, c.vessel.Shield, "points", z.duty(p.ID).Points, "gauntlet", c.Threats)
			last = c.Phase
		}
		if c.Phase != "defend" || tick%4 != 0 {
			continue
		}
		v := chair(t, w, p)
		if c.Wave == 3 {
			for _, r := range v.Contacts {
				if r.ID == c.ID && r.InField {
					t.Fatal("freighter in flak field")
				}
				for _, e := range c.foes {
					if e.ID == r.ID && !r.InField {
						t.Fatal("close boat absent from warning")
					}
				}
			}
			if v.Racks[1].Exposed != len(c.foes) {
				t.Fatalf("unexpected bystanders at the gate %+v %v", v.Racks[1], v.Contacts)
			}
			w.Command(p.ID, wallBid(t, w, p, "scatter", 1, ""))
			cleared[c.Wave] = true
			continue
		}
		for i, u := range c.foes {
			if u.HP <= 0 {
				continue
			}
			d := z.fireDecks[c.post]
			if !seen[u.ID] {
				w.Command(p.ID, wallBid(t, w, p, "lock", -1, u.ID))
				if m := d.contact(u.ID); m == nil || m.Left < 2 {
					t.Fatal("immediate lock", i, p.notices)
				}
				seen[u.ID] = true
				break
			}
			a := d.contact(u.ID)
			if a != nil && a.Left == 0 && len(d.repeats) == 0 && v.Racks[0].Next == 0 {
				w.Command(p.ID, wallBid(t, w, p, "repeat", 0, u.ID))
				if len(d.repeats) == 0 {
					t.Fatal("defence rejected", p.notices)
				}
				cleared[c.Wave] = true
				break
			}
		}
	}
	v := chair(t, w, p)
	t.Log(c.Phase, c.Leg, "shots", 66-v.Racks[0].Clip.Units, "hull", c.vessel.HP, "score", z.duty(p.ID), "minutes", float64(*ms-now)/60000)
	if c.Phase != "safe" || len(cleared) != 3 || c.Progress != 1000 || c.Pilots != 1 || z.duty(p.ID).Paid != pierRate(1) || p.History.Convoys != 1 || v.Sail.Slots[1].Need != 0 || v.Racks[1].Rounds != 4 || z.reserveMouth(c.Arrival.Host) {
		t.Fatal("failed watch", p.notices, cleared, v.Sail)
	}
	if d := flightCenter(&c.vessel).sub(c.Path[5].point()).length(); d > 1e-6 {
		t.Fatal("did not enter pier", d)
	}
	if z.objects[c.ID] != nil {
		t.Fatal("ship remained in grid")
	}
}

func TestPierFailure(t *testing.T) {
	w, p, ms := arrivalSchool(t)
	z := p.grid
	for _, why := range []string{"abandon", "damage", "timeout"} {
		w.Command(p.ID, pierOrder(t, w, p, 1))
		c := z.convoy
		if c == nil {
			t.Fatal(why, p.notices)
		}
		prior := p.Credits
		switch why {
		case "damage":
			x := w.hub.Yards[p.Citadel].clone()
			x.Recover = w.now() + 10
			w.hub.publishYard(x)
		case "timeout":
			*ms = 1000 * c.deadline
		}
		for i := 0; i < 2200 && !c.ended(); i++ {
			*ms += TickMS
			w.Tick(nil)
		}
		if c.Phase != "lost" || p.Credits != prior || p.History.Convoys != 0 || len(c.foes) != 0 || z.objects[c.ID] != nil || z.reserveMouth(c.Arrival.Host) {
			t.Fatal(why, c.Phase, c.Leg, p.notices)
		}
		if why == "abandon" && c.vessel.HP > 0 {
			t.Fatal("hostiles never sank the unguarded vessel")
		}
		*ms += 26000
		steps(w, 2)
		if z.convoy != nil {
			t.Fatal("manifest still busy")
		}
	}
}

func TestPierClearance(t *testing.T) {
	for _, stage := range []string{"wallGuard", "wallStore"} {
		w, p, _, _, _ := wallWorld(t, stage)
		w.Command(p.ID, deckWatch(p))
		v := chair(t, w, p)
		if v.Sail == nil || v.Sail.Reason == "" {
			t.Fatal(stage, "unavailable schedule was offered")
		}
		w.Command(p.ID, pierOrder(t, w, p, 1))
		if p.grid.convoy != nil {
			t.Fatal(stage)
		}
	}
}

func TestPierFlightSupport(t *testing.T) {
	w, p, q, x, _ := wallWorld(t, "wall")
	z := p.grid
	w.Command(p.ID, deckWatch(p))
	cmd := pierOrder(t, w, p, 1)
	w.Command(q.ID, cmd)
	if z.convoy != nil {
		t.Fatal("unauthorized pilot")
	}
	w.Command(p.ID, cmd)
	c := z.convoy
	if c == nil {
		t.Fatal("route", p.notices)
	}
	steps(w, 200)
	if c.Wave != 1 || c.vessel.Shield >= c.Capacity {
		t.Fatal("first wave", c.Leg, c.Wave, c.vessel)
	}
	snapshot := z.convoyView()
	where := flightCenter(&c.vessel).add(c.axis.mul(2 + q.ship.rim()))
	q.ship.X, q.ship.Y, q.ship.Z = where.x, where.y, where.z
	q.castLoose()
	q.Energy = 100
	w.Command(q.ID, Command{Op: "convoy", Mode: "join", Target: c.ID})
	before := c.vessel.Shield
	w.Command(q.ID, Command{Op: "convoy", Mode: "shield", Target: c.ID})
	gain := min(36, c.Capacity-before)
	if gain < 9 || z.duty(q.ID).Points != 2*gain || c.vessel.Shield != before+gain || q.Energy != 80 || q.Action != "escort" {
		t.Fatal("support", z.duty(q.ID), q.notices, q.Energy, q.Action, before, c.Capacity)
	}
	w.Command(q.ID, Command{Op: "convoy", Mode: "shield", Target: c.ID})
	if q.Energy != 80 {
		t.Fatal("skipped cooldown")
	}
	w.Tick(nil)
	if c.Pilots != 2 {
		t.Fatal("not both present", c.Pilots)
	}
	e := &c.foes[0].Entity
	if !z.hitCutter(p, e, 50000) || z.duty(p.ID).Points != e.MaxHP+24 {
		t.Fatal("overkill or wrong operator", z.duty(p.ID))
	}
	w.Tick(nil)
	if snapshot.Threats != 1 || len(snapshot.Arrival.Raiders) != 1 || len(c.Arrival.Raiders) != 0 {
		t.Fatal("mutable snapshot")
	}
	if !z.holdsPier(c, p) {
		t.Fatal(x.ID)
	}
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	if z.escortPresent(c, p) {
		t.Fatal("operator paid after leaving chair")
	}
	z.finishConvoy(c, true)
	if z.duty(p.ID).Paid != 0 || z.duty(q.ID).Paid != pierRate(1) {
		t.Fatal("settlement", z.duty(p.ID), z.duty(q.ID))
	}
	prior := q.Credits
	z.finishConvoy(c, true)
	if prior != q.Credits {
		t.Fatal("double reward")
	}
}

func pierPartners(t *testing.T, w *World, ids []string) (*pilot, *pilot) {
	t.Helper()
	p, q, y := dockPair(t, w, ids, "pierDuty")
	x := w.hub.Yards[y.ID].clone()
	x.Parts[1].Clip = wallMagazine{Charge: 8324, Units: 55, Stamp: x.Rev + 1}
	x.Parts[2] = hardpoint{Item: 5385, On: true, Clip: wallMagazine{Charge: flakID, Units: 1000, Stamp: x.Rev + 1}}
	if _, why := x.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(x)
	c := &escortRoute{crossing: crossing{Level: 1, Arrival: &pierConvoy{}}, vessel: Entity{Kind: "trader", Variant: 1}}
	if !p.grid.approachChannel(x, c) {
		t.Fatal("no sailing")
	}
	v := flightCenter(&c.vessel).add(c.axis.mul(2 + q.ship.rim()))
	q.ship.X, q.ship.Y, q.ship.Z = v.x, v.y, v.z
	return p, q
}
