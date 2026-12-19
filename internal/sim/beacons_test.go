package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func prepareSkipper(t *testing.T, w *World, p *pilot, hull int) {
	t.Helper()
	p.Ranks[0] = 5
	p.Institute = p.academyCopy(w.now())
	p.Institute.Bank = 50_000_000
	p.deliverHull(hull)
	p.equip(Command{Op: "board", Item: hull}, w.now(), 0)
	if p.Active != hull {
		t.Fatal("board", p.notices)
	}
	for _, r := range [][2]int{{41, 5}, {108, 5}, {109, 5}, {110, 3}, {111, 4}} {
		teachDeck(t, w, p, r[0], r[1])
	}
	acquire(t, w, p, saltStart, 9000)
}
func crewPreview(t *testing.T, w *World, p *pilot, k int, r workRequest, ids []string) (Command, workView) {
	t.Helper()
	cmd := Command{Party: ids, Mode: "workshop", Item: k, Work: &r}
	var v workView
	if err := json.Unmarshal(w.Details(p.ID, cmd), &v); err != nil {
		t.Fatal(err)
	}
	cmd.Op = "workshop"
	cmd.Mode = ""
	cmd.Ref = v.Ref + 1
	cmd.Origin = v.Port + 1
	if v.Quote != nil {
		cmd.Target = v.Quote.Key
	}
	return cmd, v
}
func deployFlare(t *testing.T, w *World, p *pilot, k int) *stead {
	t.Helper()
	if p.Active != 5 {
		p.deliverHull(5)
		p.equip(Command{Op: "board", Item: 5}, w.now(), 0)
	}
	p.Ranks[14] = 5
	p.Institute = p.academyCopy(w.now())
	p.Institute.Bank = 50_000_000
	for _, req := range product(k).Need {
		teachDeck(t, w, p, req[0], req[1])
	}
	acquire(t, w, p, k, 1)
	doDeck(t, w, p, k, workRequest{Action: "load", Count: 1})
	p.grid.command(p, Command{Op: "undock"})
	toPlanet(t, w, p)
	r := workRequest{Page: "stead", Action: "yardDeploy", Mode: "private", Aim: "远岸 · 归帆"}
	denyDeck(t, w, p, k, r)
	c, v := crewPreview(t, w, p, k, r, []string{p.ID})
	if c.Target == "" {
		t.Fatalf("deployment %+v", v.Quote)
	}
	var accepted workView
	if err := json.Unmarshal(w.Command(p.ID, c), &accepted); err != nil || accepted.Done != r.Action {
		t.Fatal(err, accepted.Message)
	}
	x := w.hub.Yards[w.hub.Serial]
	if x == nil || x.Item != k {
		t.Fatal("lost beacon")
	}
	return x
}
func TestSignalsConvoy(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "flier", 0, 0)
	b := slotPilot(t, w, "guide", 240, 0)
	prepareSkipper(t, w, p, 5)
	v := p.signalOptions(true)
	if v.Span != 9 || v.Charge != 72 || v.Rates != [4]int{5740, 6160, 6580, 7000} || v.Capacity != 400000 {
		t.Fatal(v)
	}
	load := workRequest{Action: "yardFill", Count: 9000}
	doDeck(t, w, p, saltStart, load)
	denyDeck(t, w, p, saltStart, load)
	doDeck(t, w, p, saltStart, workRequest{Action: "yardEmpty", Count: 1000})
	if saltCount(p.Engine.Tanks[5]) != 8000 || p.Load[saltStart] != 0 {
		t.Fatal("capacity")
	}
	x := deployFlare(t, w, b, 5013)
	ids := []string{p.ID, b.ID}
	jump := workRequest{Page: "stead", Action: "yardSignal", Ticket: x.ID}
	p.grid.command(p, Command{Op: "undock"})
	if c, _ := crewPreview(t, w, p, saltStart, jump, ids); c.Target != "" {
		t.Fatal("premature")
	}
	*now = x.Finish
	denyDeck(t, w, p, saltStart, jump)
	c, vv := crewPreview(t, w, p, saltStart, jump, ids)
	if c.Target == "" {
		t.Fatalf("quote %+v", vv.Quote)
	}
	old := *now
	*now = x.MaxAge
	if gone, _ := crewPreview(t, w, p, saltStart, jump, ids); gone.Target != "" {
		t.Fatal("expired")
	}
	*now = old
	c.Party = nil
	badDeck(t, w, p, c)
	c.Party = ids
	p.Energy = 71
	badDeck(t, w, p, c)
	p.Energy = 100
	cost := int(math.Ceil(heliocentric(0, 240).length() / lightYearKM * 5740))
	var got workView
	err := json.Unmarshal(w.Command(p.ID, c), &got)
	if err != nil || got.Done != "yardSignal" || p.grid != b.grid || !x.inRange(p.grid, p, 6) || p.Energy != 28 || p.Engine.Tanks[5][0] != 8000-cost || p.Engine.Cool <= *now || p.Engine.Fatigue <= p.Engine.Cool {
		t.Fatal(err, got.Message, p.sector, p.Energy, p.Engine, cost, *now)
	}
	if !p.sheltered() || p.Tether.Guard != *now+60 || p.Engine.TetherAt != *now+90 {
		t.Fatal("no protection on real jump", p.Tether)
	}
	badDeck(t, w, p, c)
	w2 := deckReload(t, w)
	if v := w2.registry[p.ID]; v.Engine != p.Engine || v.sector != 240 {
		t.Fatal("clocks or tanks lost")
	}
}
func TestSignalsClocks(t *testing.T) {
	if c, f := jumpClocks(0, 5); c != 360 || f != 3600 {
		t.Fatal(c, f)
	}
	if c, f := jumpClocks(3240, 5); c != 360 || f != 18000 {
		t.Fatal(c, f)
	}
	if c, f := jumpClocks(18000, 9); c != 1800 || f != 18000 {
		t.Fatal(c, f)
	}
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "wind", 0, 0)
	prepareSkipper(t, w, p, 7)
	d := p.signalOptions(false)
	if d.Span != 7.2 || d.Rates[0] != 490 || d.Capacity != 71666 {
		t.Fatal(d)
	}
	doDeck(t, w, p, saltStart, workRequest{Action: "yardFill", Count: 8000})
	p.equip(Command{Op: "board", Item: 0}, *now, 0)
	if p.Active != 0 || p.Engine.Tanks[7][0] != 8000 || p.signalOptions(false).Tank[0] != 0 || p.hullReady(7) != "请先清空跳跃燃料舱" {
		t.Fatal("ship switch", p.Active, p.hullReady(7))
	}
	deckReload(t, w)
}
