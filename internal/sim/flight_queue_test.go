package sim

import "testing"

func TestDeckReadyQueue(t *testing.T) {
	w, p, now := fleetOwner(t)
	equipSquad(t, w, p, 6713, *now)
	for i := 2; i <= 7; i++ {
		addFlight(p, 6713, 1, i)
	}
	addFlight(p, patrolOne(), 1, 8)
	p.unit(2).Rest = *now + 120
	p.unit(3).Moor = &stray{Until: *now + 900}
	p.grid.command(p, Command{Op: "undock"})
	airOrder(t, w, p, Command{Mode: "scramble", Slot: 1}, false)
	airOrder(t, w, p, Command{Mode: "scramble", Ref: 1}, false)
	if len(p.air) != 0 {
		t.Fatal("ambiguous group")
	}
	q := airOrder(t, w, p, Command{Mode: "query"}, true)
	for _, u := range q.Crew {
		if u.Prepared != (u.Serial == 1 || u.Serial == 4 || u.Serial == 5) {
			t.Fatalf("queue slot %d picked=%v", u.Serial, u.Prepared)
		}
	}
	reply := airOrder(t, w, p, Command{Mode: "scramble"}, true)
	if reply.Load.Tubes != 3 || len(p.air) != 3 || p.air[1].tube != 1 || p.air[4].tube != 2 || p.air[5].tube != 3 || p.unit(3).Moor == nil {
		t.Fatal("queue mismatch", reply.Load)
	}
	for _, u := range reply.Crew {
		if u.Prepared {
			t.Fatal("spare assigned beyond available tubes")
		}
	}
	airOrder(t, w, p, Command{Mode: "scramble"}, false)
	p.grid.airRetire(p, p.unit(4), p.air[4], w.now())
	reply = airOrder(t, w, p, Command{Mode: "scramble"}, true)
	if reply.Load.Tubes != 3 || p.air[6] == nil || p.air[6].tube != 2 || p.air[8] != nil || p.air[4] != nil {
		t.Fatal("vacant tube not reassigned", reply.Load)
	}

	// One incompatible squad must not consume a tube reserved by another
	// role. Structure crews use their own post allocation.
	var load yardTally
	spec := hangarSpec{Tubes: 2, Classes: [3]int{1, 1, 0}}
	roles := map[string]*article{}
	for k := 6713; k < 6807; k++ {
		a := product(k)
		if a.n("bay") == 1 {
			roles["post"] = a
		} else {
			roles[a.Role] = a
		}
	}
	eligible := airUnit{Count: 2}
	for _, tc := range []struct {
		key  string
		want bool
	}{{"post", false}, {"heavy", false}, {"light", true}, {"light", false}, {"support", true}} {
		if v := roles[tc.key]; v == nil || load.prepare(v, &eligible, spec, false, "", 0) != tc.want {
			t.Fatal("tube class", tc.key)
		}
	}
	spec.Posts = [4]int{1, 1, 1, 1}
	if !load.prepare(roles["post"], &eligible, spec, false, "", 0) || load.Tubes != 2 || load.Posts[0] != 1 {
		t.Fatal(load)
	}
}
