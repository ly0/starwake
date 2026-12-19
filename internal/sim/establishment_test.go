package sim

import (
	"encoding/json"
	"fmt"
	"testing"
)

func qualifyFounder(p *pilot, now int64) {
	if p.Institute == nil {
		p.Institute = newFaculty(now)
	}
	p.Institute.Injected[orgCourse] = true
	p.Institute.Points[orgCourse] = max(p.Institute.Points[orgCourse], courseThreshold(orgCourse, 1))
}
func TestFounderSeats(t *testing.T) {
	r := berth(t)
	p := r.p
	r.sectors[p.sector].dock(p)
	p.Credits = 100000
	request := Command{Op: "guild", Mode: "create", Target: "TST", Note: "多部制"}
	r.do(request)
	if p.Credits != 100000 || r.hub.Network.member(p.ID) != nil {
		t.Fatal("unqualified registration")
	}
	qualifyFounder(p, r.now)
	r.do(request)
	g := r.hub.Network.member(p.ID)
	if g == nil || g.capacity() != 20 || p.Credits != 88000 {
		t.Fatal("registration", g, p.Credits)
	}
	for i, k := range managerCourses {
		spec := harbors.Courses[k]
		if i > 0 && (len(spec.Need) != 1 || spec.Need[0] != [2]int{managerCourses[i-1], 5} || product(spec.Item).n("seats") != seatsPerGrade[i]) {
			t.Fatal("course", spec)
		}
		p.Institute.Injected[k] = true
		p.Institute.Points[k] = courseThreshold(k, 5)
		target := []int{100, 600, 2600, 12600}[i]
		prev := g.capacity()
		if target <= prev {
			t.Fatal("training automatically replaced certificate")
		}
		update := Command{Op: "guild", Mode: "establishment", Ref: g.ID, Price: prev, Value: target - 1}
		r.do(update)
		if g.capacity() != prev {
			t.Fatal("stale size accepted")
		}
		update.Value = target
		r.do(update)
		if !g.validEstablishment() || g.capacity() != target {
			t.Fatal(g.Establishment, target)
		}
	}
}
func TestCommandStaffRetention(t *testing.T) {
	r := berth(t)
	w, p := r.World, r.p
	y := join(t, w, "deputy", 1)
	g := found(t, w, p, "N")
	w.affiliate(g, y.ID, 2)
	g.Establishment = [4]int{}
	if g.capacity() != 80 {
		t.Fatal("legacy charter")
	}
	for _, c := range managerCourses {
		qualifyFounder(y, r.now)
		y.Institute.Injected[c] = true
		y.Institute.Points[c] = courseThreshold(c, 5)
	}
	req := Command{Op: "guild", Mode: "establishment", Ref: g.ID, Value: 12600, Price: 80}
	w.Command(y.ID, req)
	if g.capacity() != 80 {
		t.Fatal("non-CEO approval")
	}
	w.Command(p.ID, Command{Op: "guild", Mode: "rank", Target: y.ID, Ref: g.ID, Value: 3})
	w.Command(y.ID, req)
	if g.capacity() != 12600 {
		t.Fatal("qualified CEO")
	}
	w.Command(y.ID, Command{Op: "guild", Mode: "rank", Target: p.ID, Ref: g.ID, Value: 3})
	req.Price, req.Value = 12600, 20
	w.Command(p.ID, req)
	if g.capacity() != 12600 {
		t.Fatal("lost certified seats to succession")
	}
	for n := 2; n < 12600; n++ {
		id := fmt.Sprintf("uc%015x", n)
		w.hub.names[id] = fmt.Sprintf("学员%05d", n)
		w.affiliate(g, id, 1)
	}
	extra := join(t, w, "candidate", 1)
	w.Command(extra.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	if len(g.Applications) != 0 {
		t.Fatal("application above capacity")
	}
	read := func(c Command) staffing {
		t.Helper()
		c.Mode = "social"
		c.Origin = rosterSearch
		raw := w.Details(p.ID, c)
		var d struct {
			Roll   staffing
			Guild  charter
			Lookup map[string]identity
		}
		if err := json.Unmarshal(raw, &d); err != nil {
			t.Fatal(err)
		}
		if d.Roll.Total != 12600 || len(raw) > 20000 || len(d.Lookup) > 49 || len(d.Guild.Members) > 49 || d.Guild.Members[p.ID] != 3 {
			t.Fatal("unbounded roster or role lost", len(raw), len(d.Guild.Members))
		}
		for _, id := range d.Roll.Rows {
			if d.Lookup[id].Name != w.hub.names[id] {
				t.Fatal("wrong profile", id)
			}
		}
		return d.Roll
	}
	first := read(Command{Value: -1})
	if first.Online != 2 || first.Offset != 0 || len(first.Rows) != 48 || first.Rows[0] != p.ID || first.Rows[1] != y.ID {
		t.Fatal(first)
	}
	last := read(Command{Value: 1 << 61})
	if len(last.Rows) != 24 || last.Offset != 12576 {
		t.Fatal(last)
	}
	if x := read(Command{Slot: 1, Note: "学员12599"}); len(x.Rows) != 1 || x.Matched != 1 {
		t.Fatal(x)
	}
	if x := read(Command{Slot: 2, Item: 1}); len(x.Rows) != 1 || x.Rows[0] != y.ID {
		t.Fatal(x)
	}
	if x := read(Command{Slot: 3, Item: 2}); x.Matched != 0 {
		t.Fatal(x)
	}
	_, data := w.Checkpoint()
	back := New()
	if err := back.Restore(data, w.hub.names); err != nil {
		t.Fatal(err)
	}
	if restored := back.hub.Network.member(p.ID); restored.capacity() != 12600 || len(restored.Members) != 12600 {
		t.Fatal("lost charter or members on reload")
	}
	for _, invalid := range [][4]int{{0, 0, 0, 0}, {5, 5, 5, 6}, {4, 5, 5, 5}, {5, -1, 5, 5}} {
		g.Establishment = invalid
		if g.validEstablishment() {
			t.Fatal("invalid snapshot accepted", invalid)
		}
	}
}
