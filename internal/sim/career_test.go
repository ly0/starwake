package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

type rig struct {
	*World
	p   *pilot
	z   *sector
	now int64
}

func berth(t testing.TB) *rig {
	t.Helper()
	r := &rig{World: New(), now: 1_800_000_000}
	r.now += 13
	r.World.now = func() int64 { return r.now }
	r.p = join(t, r.World, "captain", 0)
	r.z = &r.sectors[0]
	r.z.dock(r.p)
	return r
}
func (r *rig) do(c Command)              { r.Command(r.p.ID, c) }
func (r *rig) order(op string, i, n int) { r.do(Command{Op: op, Item: i, Value: n}) }
func (r *rig) elapse(seconds int64) {
	r.now += seconds
	steps(r.World, 5)
}
func (r *rig) reload(t testing.TB, delay int64) {
	t.Helper()
	data := r.Leave(r.p.ID)
	r.now += delay
	if err := r.Join(r.p.ID, r.p.ship.Name, -1, data); err != nil {
		t.Fatal(err)
	}
	r.p = r.registry[r.p.ID]
	r.z = &r.sectors[r.p.sector]
}

func TestOutfitShopAndPersistence(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Credits = 1_000_000
	for i := -1; i < legacyShips; i++ {
		r.order("purchase", i, 0)
		if p.owns(i) != (i >= 0 && i < 7) {
			t.Fatal("hull ownership", i)
		}
	}
	if p.Credits != 1_000_000-23800-38500-48000-73500-93500-154000 {
		t.Fatal("wrong prices")
	}
	for i := -1; i <= moduleCount; i++ {
		r.order("device", i, 0)
		if p.has(i) != (i >= 0 && i <= 13 || i >= 17 && i < moduleCount) {
			t.Fatal("module ownership", i)
		}
	}
	p.adjust(ice, 95)
	r.order("board", 1, 0)
	if p.Class != 0 || p.Active != 0 || p.room() != 25 {
		t.Fatal("boarded overloaded hull")
	}
	for _, cmd := range []Command{
		{Op: "install", Slot: 0, Item: 4}, {Op: "install", Slot: 1, Item: 4},
		{Op: "install", Slot: 1, Item: 6}, {Op: "install", Slot: 3, Item: 3},
	} {
		r.do(cmd)
	}
	if p.MaxShield != 165 || p.stats.Draw != 22 || p.stats.Damage != 18 || p.MaxSpeed != 1800 {
		t.Fatal("power or slots ignored", p.Self)
	}
	r.do(Command{Op: "install", Slot: 1, Item: 1})
	r.order("buy", 0, 60)
	r.do(Command{Op: "install", Slot: 1, Item: 0})
	if p.Capacity != 192 || p.room() != 37 || p.Cargo != 60 || p.Installed[0][1] != 1 {
		t.Fatal("overload or cargo accounting")
	}
	r.order("buy", 0, 38)
	r.order("board", 2, 0)
	if p.room() != 165 || p.stats.Mine != 13 || p.ship.Class != 2 || p.Hull != 180 {
		t.Fatal("hull characteristics", p.Self)
	}
	r.order("board", 0, 0)
	before := r.Save(p.ID)
	r.reload(t, 0)
	if !bytes.Equal(before, r.Save(p.ID)) || r.p.Capacity != 192 || r.p.MaxShield != 165 || r.p.room() != 37 {
		t.Fatal("loadout did not survive")
	}
	r.do(Command{Op: "undock"})
	r.order("board", 4, 0)
	r.do(Command{Op: "install", Slot: 0, Item: 0})
	if r.p.Class != 0 || r.p.Installed[0][0] != 4 {
		t.Fatal("remote fitting")
	}
}

func TestTrainingAndProductionOffline(t *testing.T) {
	r := berth(t)
	r.order("train", 0, 0)
	r.order("train", 0, 0)
	r.order("train", 1, 0)
	r.order("untrain", 0, 0)
	if r.p.Credits != 28500 || len(r.p.Study) != 2 || r.p.Study[1].End != r.now+225 {
		t.Fatal("queue calculation")
	}
	r.p.Cargo = 80
	r.do(Command{Op: "offer", Value: 100, X: 22})
	r.order("produce", 0, 3)
	if len(r.p.Jobs) != 0 {
		t.Fatal("spent reserved ore")
	}
	r.order("produce", 0, 2)
	if r.p.Cargo != 40 || len(r.p.Jobs) != 1 || r.p.Credits != 27940 {
		t.Fatal("wrong job consumption")
	}
	r.do(Command{Op: "collect", Ref: 1})
	if r.p.Items[6] != 0 {
		t.Fatal("collected before completion")
	}
	r.reload(t, 50)
	if r.p.MaxSpeed != 1880 || len(r.p.Jobs) != 1 || !r.p.Jobs[0].Ready || len(r.p.Study) != 1 {
		t.Fatal("offline advance failed")
	}
	r.do(Command{Op: "collect", Ref: 1})
	r.do(Command{Op: "collect", Ref: 1})
	if r.p.room() != 70 || r.p.Items[6] != 10 || r.p.History.Produced != 2 || len(r.p.Jobs) != 0 {
		t.Fatal("duplicate delivery")
	}
	r.elapse(175)
	if r.p.MaxSpeed != 1960 || r.p.Ranks[0] != 2 {
		t.Fatal("second training job lost")
	}
	r.order("train", 1, 0)
	r.elapse(30)
	balance := r.p.Credits
	r.do(Command{Op: "untrain"})
	if len(r.p.Study) != 0 || r.p.Credits != balance || r.p.Books.Progress[1] != 30 {
		t.Fatal("partial study progress")
	}
	r.p.Credits = 1_000_000
	for range 9 {
		r.order("train", 2, 0)
	}
	if len(r.p.Study) != skillCap {
		t.Fatal("skill cap bypassed")
	}
	r.reload(t, 86400)
	if r.p.Ranks[2] != 5 || r.p.MaxShield != 170 || r.p.Shield != 170 {
		t.Fatal("rank bonuses missing")
	}
}

func TestShipyardNeedsRealInputs(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Credits = 1_000_000
	r.order("produce", 18, 1)
	if len(p.Jobs) > 0 {
		t.Fatal("free flagship")
	}
	for i, n := range codex.Recipes[18].Inputs {
		p.adjust(i, n)
	}
	r.order("produce", 18, 2)
	r.order("produce", 18, 1)
	r.order("produce", 18, 1)
	if len(p.Jobs) != 1 || p.Freight != 0 {
		t.Fatal("charge once")
	}
	r.elapse(90)
	p.Jobs[0].Dock = 1
	r.do(Command{Op: "collect", Ref: 1})
	if p.owns(7) {
		t.Fatal("remote pickup")
	}
	p.Jobs[0].Dock = 0
	r.do(Command{Op: "collect", Ref: 1})
	r.order("board", 7, 0)
	if !p.owns(7) || p.Class != 7 || p.MaxShield != 460 || p.AttackRange != 14 {
		t.Fatal("flagship")
	}
}

func TestRotatingCourierAndCampaign(t *testing.T) {
	r := berth(t)
	r.order("chapter", 0, 0)
	if r.p.Chapter != 0 {
		t.Fatal("claimed locked chapter")
	}
	r.p.progress("mine", 20)
	r.order("chapter", 0, 0)
	r.order("chapter", 0, 0)
	if r.p.Standing != 15 || r.p.Credits != 31100 || r.p.Chapter != 1 {
		t.Fatal("chapter replay")
	}
	for i := 1; i < 10; i++ {
		a := codex.Campaign[i]
		r.p.progress(a.Event, a.Qty)
		r.order("chapter", i, 0)
	}
	if r.p.Chapter != 10 {
		t.Fatal("campaign progress")
	}
	r.do(Command{Op: "contract", Ref: r.now/1200 - 1})
	if r.p.Freight != 0 {
		t.Fatal("stale deal")
	}
	r.do(Command{Op: "contract", Ref: r.now / 1200})
	a := r.p.Task
	if r.p.Freight != 22 || a.Dest == 0 || r.sectors[a.Dest].info.Security < .5 {
		t.Fatal("bad courier", a)
	}
	done := Command{Op: "deliver", Ref: a.Until}
	r.do(done)
	if r.p.Task.Event == "" {
		t.Fatal("same station delivery")
	}
	r.reload(t, 30)
	r.order("undock", 0, 0)
	r.order("jump", 0, a.Dest)
	for i := 0; i < 180 && r.p.sector != a.Dest; i++ {
		r.Tick(nil)
	}
	if r.p.sector != a.Dest {
		t.Fatal("missed courier jump")
	}
	r.order("dock", 0, 0)
	requireBerth(t, r.World, 220, r.p)
	balance := r.p.Credits
	r.do(done)
	r.do(done)
	if r.p.Credits != balance+a.Cost+a.Pay || r.p.Freight != 0 || r.p.Achieved != 1 || r.p.History.Couriers != 1 {
		t.Fatal("courier settlement", r.p.Self)
	}
	r.do(Command{Op: "contract", Item: 1, Value: a.Dest, Ref: r.now / 1200})
	if r.p.Freight != 108 {
		t.Fatal("heavy delivery")
	}
	balance = r.p.Credits
	r.reload(t, 901)
	if r.p.Credits != balance || r.p.Task.Event != "" || r.p.Freight != 0 {
		t.Fatal("expiry did not release cargo")
	}
}

func TestPrivateAndInvalidCareer(t *testing.T) {
	r := berth(t)
	p := r.p
	q := join(t, r.World, "neighbor", 0)
	r.order("train", 6, 0)
	r.do(Command{Op: "bookmark", Mode: "add", Note: "私密航标"})
	if response := r.Details(q.ID, Command{Mode: "inspect", Target: p.ID}); bytes.Contains(response, []byte("captain")) {
		t.Fatal("an exterior pilot inspected a berthed ship")
	}
	r.z.dock(q)
	data := r.Details(q.ID, Command{Mode: "inspect", Target: p.ID})
	if bytes.Contains(data, []byte("私密航标")) || bytes.Contains(data, []byte("credits")) || !bytes.Contains(data, []byte("captain")) {
		t.Fatal("other pilot's brief exposed")
	}
	var b brief
	if json.Unmarshal(r.Details(p.ID, Command{}), &b) != nil || b.Career.Markers[0].Name != "私密航标" || b.Revision == 0 {
		t.Fatal("owner's read failed")
	}
	for _, bad := range []func(*career){
		func(c *career) { c.Active = -1 }, func(c *career) { c.Active = 5 }, func(c *career) { c.Items[1] = -1 },
		func(c *career) { c.Ranks[1] = 6 }, func(c *career) { c.Study[0].Rank = 10 }, func(c *career) { c.Devices = -1 },
		func(c *career) { c.Installed[0][0] = math.MaxInt }, func(c *career) { c.Chapter = 999 }, func(c *career) { c.Items[1] = 121 },
	} {
		v := p.profile()
		bad(v.Career)
		if r.Join("bad", "bad", 0, v.encode()) == nil {
			t.Fatal("corrupt career accepted")
		}
	}
	if p.Study[0].Rank != 1 {
		t.Fatal("snapshot references live state")
	}
}
