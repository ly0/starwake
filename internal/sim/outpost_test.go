package sim

import (
	"encoding/json"
	"math/rand"
	"testing"
)

func surfaceTest(t *testing.T, site int) *rig {
	r := berth(t)
	r.p.adjust(6, 5)
	r.do(Command{Op: "outpost", Mode: "deploy", Item: site})
	if len(r.p.Outposts) != 1 || r.p.balance(6) != 0 || r.p.Credits != 22100 {
		t.Fatal("deploy failed")
	}
	return r
}
func (r *rig) planet(mode string, item, n int) {
	b := r.p.Outposts[0]
	r.do(Command{Op: "outpost", Mode: mode, Value: b.Sector, Ref: b.Ref, Item: item, Slot: n})
}

func TestSurfaceCatchUpAndTransfers(t *testing.T) {
	r := surfaceTest(t, 0)
	first := r.p.Outposts[0]
	survey := r.p.geologicalSurvey(0, r.now)
	var remote planetSurvey
	if err := json.Unmarshal(r.Details("captain", Command{Mode: "planet"}), &remote); err != nil || remote != survey {
		t.Fatal("prospectus")
	}
	r.planet("run", 0, 3)
	b := r.p.Outposts[0]
	q := b.Schedule
	if q.Left != 3 || q.Units != survey.Details[0].Yield[0] || q.Next != r.now+int64(q.Seconds) || q.Seconds != survey.Details[0].Seconds[0] || b.Fuel != first.Fuel-3 {
		t.Fatal("plan", b)
	}
	r.do(Command{Op: "outpost", Mode: "stop", Value: 0, Ref: first.Ref})
	r.planet("run", 1, 2)
	r.planet("dismantle", 0, 0)
	if r.p.Outposts[0] != b {
		t.Fatal("cancelled stale plan")
	}
	r.elapse(int64(q.Seconds) - 1)
	if r.p.Outposts[0].Total != 0 {
		t.Fatal("early production")
	}
	r.reload(t, 1)
	if r.p.Outposts[0].Bins[0] != q.Units || r.p.Outposts[0].Schedule.Left != 2 {
		t.Fatal("boundary", r.p.Outposts[0])
	}
	r.reload(t, 60*60*24*30)
	want := 3 * q.Units
	after := r.p.Outposts[0]
	if after.Bins[0] != want || after.Schedule != (cycle{}) || after.Total != int64(want) {
		t.Fatal("catch-up", after)
	}
	r.reload(t, 7200)
	r.planet("run", 2, 1)
	if r.p.Outposts[0] != after {
		t.Fatal("phantom inputs")
	}
	r.planet("run", 1, 2)
	r.reload(t, 500)
	r.planet("run", 2, 1)
	if r.p.Outposts[0].Bins[0] != want-4 || r.p.Outposts[0].Schedule.Left != 1 {
		t.Fatal("recipe inputs")
	}
	r.reload(t, 250)
	r.p.Cargo = r.p.Capacity - 1
	r.planet("collect", 0, 0)
	if r.p.room() != 0 || r.p.Items[12] != 1 || r.p.Outposts[0].Bins[0] != want-5 {
		t.Fatal("partial haul")
	}
	r.p.Cargo = 0
	r.planet("collect", 0, 0)
	if r.p.Items[13] != 2 || r.p.Items[12] != want-4 || r.p.Outposts[0].occupied() != 0 {
		t.Fatal("delivery")
	}
	r.planet("dismantle", 0, 0)
	if len(r.p.Outposts) != 0 {
		t.Fatal("remove")
	}
	r.reload(t, 20)
}

func TestSurfaceManagementAndInputBounds(t *testing.T) {
	r := surfaceTest(t, 3)
	p := r.p
	p.Credits = 100000
	p.adjust(cell, 10)
	p.adjust(6, 10)
	p.adjust(9, 2)
	p.adjust(7, 4)
	r.planet("expand", 0, 0)
	r.planet("expand", 1, 0)
	r.planet("expand", 2, 0)
	if p.Outposts[0].Level != [3]int{2, 2, 2} || p.Freight != 10 {
		t.Fatal("upgrade")
	}
	r.planet("charge", 0, 5)
	r.planet("run", 0, 36)
	if p.Outposts[0].Fuel != 36 {
		t.Fatal("storage cap")
	}
	p.Outposts[0].Bins = [3]int{20, 5}
	port := p.sector
	p.Docked = false
	p.sector = 5 // change only the command context, not the registry
	act := func(mode string, item, n int) {
		p.outpostCommand(Command{Op: "outpost", Mode: mode, Value: port, Ref: p.Outposts[0].Ref, Item: item, Slot: n}, r.now)
	}
	old := p.Outposts[0]
	for _, op := range []string{"dismantle", "expand", "collect", "charge"} {
		act(op, 1, 1)
	}
	if old != p.Outposts[0] {
		t.Fatal("accepted physical action from different port")
	}
	act("run", 2, 5)
	if p.Outposts[0].Schedule.Left != 5 {
		t.Fatal("remote run")
	}
	act("stop", 0, 0)
	after := p.Outposts[0]
	if after.Fuel != 35 || after.Bins != [3]int{16, 4, 0} {
		t.Fatal("return of unused resources", after)
	}
	p.sector = port
	p.Docked = true
	r.reload(t, 20)
	if r.p.Outposts[0] != after {
		t.Fatal("lost state")
	}
}

func TestSurfaceSurveyBoundsAndAdmission(t *testing.T) {
	r := berth(t)
	for i := 0; i < SectorCount; i++ {
		s := r.p.geologicalSurvey(i, r.now)
		if s.Globe < 0 || s.Globe > 3 {
			t.Fatal(i)
		}
		for _, v := range s.Details {
			if v.Lat < -80 || v.Lat > 80 || v.Lon < -180 || v.Lon > 180 {
				t.Fatal("coordinate", i, v)
			}
			for j, n := range v.Yield {
				if n <= 0 || n > 64 || v.Seconds[j] < 15 || v.Seconds[j] > 300 {
					t.Fatal("rate", i, v)
				}
			}
		}
	}
	r = surfaceTest(t, 11)
	saved := r.p.Outposts[0]
	for _, mutate := range []func(*installation){
		func(x *installation) { x.Site = 12 },
		func(x *installation) { x.Level[1] = 4 },
		func(x *installation) { x.Bins[1] = -1 },
		func(x *installation) { x.Fuel = 37 },
		func(x *installation) { x.Schedule = cycle{0, 8, 8, 30, 1} },
		func(x *installation) { x.Schedule = cycle{2, 1, 20, 30, 1} },
		func(x *installation) { x.Schedule = cycle{1, 1, 14, 0, 1} },
	} {
		b := saved
		mutate(&b)
		r.p.Outposts[0] = b
		if r.p.valid() {
			t.Fatal("accepted invalid colony", b)
		}
	}
	r.p.Outposts[0] = saved
	r.p.Credits = 120000
	random := rand.New(rand.NewSource(17))
	for i := 0; i < 3000; i++ {
		mode := []string{"run", "expand", "charge", "collect", "stop", "run"}[random.Intn(6)]
		if i%17 == 0 {
			r.p.Cargo = 0
			r.p.Items = inventory{cell: 5}
			r.p.Freight = 5
		}
		r.planet(mode, random.Intn(5)-1, random.Intn(9)-2)
		r.now += int64(random.Intn(200))
		r.p.advanceJobs(r.now)
		if !r.p.valid() || r.p.room() < 0 {
			t.Fatal("invalid result", i, mode, r.p.Outposts[0])
		}
	}
}
