package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"slices"
	"testing"
)

func flightTeam(t *testing.T, w *World, p *pilot, mode, mark string, slots ...int) Command {
	t.Helper()
	b := chair(t, w, p).Hangar
	lead := slots[0]
	c := tubeBid(t, w, p, mode, lead, b.Tubes[lead].Model, 0, mark)
	for _, n := range slots {
		u := b.Tubes[n]
		c.Wings = append(c.Wings, wingSelection{n, u.Model, u.Flight})
	}
	wire, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	var out Command
	if err := json.Unmarshal(wire, &out); err != nil || !reflect.DeepEqual(out, c) {
		t.Fatal(string(wire), err)
	}
	return out
}
func runTeam(t *testing.T, w *World, p *pilot, c Command, success bool) {
	t.Helper()
	before := chair(t, w, p).Sequence
	p.notices = nil
	w.Command(p.ID, c)
	after := chair(t, w, p).Sequence
	if success && after != before+1 || !success && after != before {
		t.Fatal(c.Mode, before, after, p.notices)
	}
}
func TestGarrisonTeamSelection(t *testing.T) {
	w, a, _, x, _ := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	giveTube(t, w, a, "tubeLoad", 0, 6721, 6, "")
	giveTube(t, w, a, "tubeLoad", 2, 6751, 12, "")
	giveTube(t, w, a, "tubeLoad", 3, 6794, 3, "")
	launch := flightTeam(t, w, a, "tubeLaunch", "", 2, 0)
	for _, bad := range [][]wingSelection{{}, launch.Wings[:1], {launch.Wings[0], launch.Wings[0]}, {launch.Wings[0], {5, 6721, 0}}, {launch.Wings[0], {-1, 6721, 0}}, {launch.Wings[0], {0, 6751, 0}}, {launch.Wings[0], {0, 6721, 55}}, {launch.Wings[1], launch.Wings[0]}, slices.Repeat(launch.Wings, 3)} {
		c := launch
		c.Wings = bad
		runTeam(t, w, a, c, false)
	}
	for _, mode := range []string{"tubeAll", "tubeRecallAll", "tubeLoad", "tubeUnload", "lock", "cease", "release"} {
		c := launch
		c.Mode = mode
		runTeam(t, w, a, c, false)
	}
	if len(z.patrols) != 0 || w.hub.Yards[x.ID].Hangar.Flying != 0 {
		t.Fatal("rejection changed a tube")
	}
	runTeam(t, w, a, launch, true)
	runTeam(t, w, a, launch, false)
	if len(z.patrols) != 2 || w.hub.Yards[x.ID].Hangar.Flying != 5 {
		t.Fatal("wrong tubes")
	}
	u, v := z.onPatrol(x.ID, 2), z.onPatrol(x.ID, 0)
	cmd := func(mode string) Command { return flightTeam(t, w, a, mode, "", 2, 0) }
	for _, key := range []wingSelection{{0, 6721, 0}, {0, 6721, v.flightID + 1}, {0, 6721, u.flightID}, {0, 6751, v.flightID}, {3, 6794, v.flightID}} {
		hold := cmd("tubeHold")
		hold.Wings[1] = key
		runTeam(t, w, a, hold, false)
		if u.mode != "circle" || v.mode != "circle" {
			t.Fatal("partial hold")
		}
	}
	runTeam(t, w, a, cmd("tubeHold"), true)
	if u.mode != "hold" || v.mode != "hold" {
		t.Fatal(u.mode, v.mode)
	}
	move := cmd("tubeMove")
	move.Z = 6
	top := []float64{u.Z, v.Z}
	runTeam(t, w, a, move, true)
	steps(w, 115)
	for i, o := range []*guardWing{u, v} {
		if math.Abs(o.Z-top[i]-6) > .01 || o.mode != "hold" {
			t.Fatal("displacement", o.Z, top[i], o.mode)
		}
	}
	runTeam(t, w, a, cmd("tubeOrbit"), true)
	if u.mode != "circle" || v.mode != "circle" {
		t.Fatal("no return to orbit")
	}
	before := w.hub.Yards[x.ID]
	if z.focused == nil {
		z.focused = map[*Entity]focusLock{}
	}
	z.focused[&v.Entity] = focusLock{brake: true}
	runTeam(t, w, a, cmd("tubeBurst"), false)
	if u.boost != 0 || v.boost != 0 || w.hub.Yards[x.ID] != before {
		t.Fatal("partial drive")
	}
	delete(z.focused, &v.Entity)
	runTeam(t, w, a, cmd("tubeBurst"), true)
	next := w.hub.Yards[x.ID]
	for _, j := range []int{0, 2} {
		f := z.onPatrol(x.ID, j)
		if f.boost <= w.frame || f.unit.Engine <= w.now() || next.Hangar.Tubes[j].Engine != f.unit.Engine || before.Hangar.Tubes[j].Engine != 0 {
			t.Fatal("drive state", j)
		}
	}
	runTeam(t, w, a, cmd("tubeRecall"), true)
	if u.mode != "recall" || v.mode != "recall" {
		t.Fatal("wrong recovery")
	}
	for i := 0; len(z.patrols) > 0 && i < 600; i++ {
		steps(w, 1)
	}
	if len(z.patrols) > 0 || !w.hub.Yards[x.ID].checkHangar() {
		t.Fatal("landing")
	}
}
func TestGarrisonTeamContacts(t *testing.T) {
	w, a, b, x, _ := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	for i, k := range []int{6721, 6794, 6721} {
		giveTube(t, w, a, "tubeLoad", i, k, product(k).n("count"), "")
	}
	giveTube(t, w, a, "tubeAll", 0, 6721, 0, "")
	d := z.fireDecks[x.ID]
	cmd := func(mode string, n int) Command { return flightTeam(t, w, a, mode, b.ID, 0, n) }
	w.Command(a.ID, wallBid(t, w, a, "lock", -1, b.ID))
	aim := d.contact(b.ID)
	if aim == nil || aim.Left < 2 {
		t.Fatal("lock", a.notices)
	}
	runTeam(t, w, a, cmd("tubeEngage", 2), false)
	steps(w, aim.Left+1)
	u, assist, v := z.onPatrol(x.ID, 0), z.onPatrol(x.ID, 1), z.onPatrol(x.ID, 2)
	runTeam(t, w, a, cmd("tubeEngage", 2), true)
	if u.mark != &b.ship || v.mark != u.mark || assist.mark != nil {
		t.Fatal("wrong mark")
	}
	// Same target, but a selected support aircraft has no equivalent attack.
	giveTube(t, w, a, "tubeEngage", 1, 6794, 0, b.ID)
	runTeam(t, w, a, cmd("tubeSpecial", 1), false)
	if u.secondary || assist.secondary {
		t.Fatal("partial secondary")
	}
	// Second tube is still closing. No charge may be spent until both are in reach.
	if z.specialBlock(d, v, w.now()) != "" {
		runTeam(t, w, a, cmd("tubeSpecial", 2), false)
	}
	for n := 0; n < 340 && (z.specialBlock(d, u, w.now()) != "" || z.specialBlock(d, v, w.now()) != ""); n++ {
		steps(w, 1)
	}
	for _, unit := range []*guardWing{u, v} {
		if why := z.specialBlock(d, unit, w.now()); why != "" {
			t.Fatal(why)
		}
	}
	runTeam(t, w, a, cmd("tubeSpecial", 2), true)
	runTeam(t, w, a, cmd("tubeSpecial", 2), false)
	if !u.secondary || !v.secondary {
		t.Fatal("no pending fire")
	}
	w.Command(a.ID, wallBid(t, w, a, "cease", -1, ""))
	if u.secondary || v.secondary || u.mark != nil || v.mark != nil || assist.mark != nil {
		t.Fatal("cease did not cancel")
	}
	steps(w, 1)
	if u.unit.Spent != 0 || v.unit.Spent != 0 {
		t.Fatal("spent on cease")
	}
	runTeam(t, w, a, cmd("tubeEngage", 2), true)
	runTeam(t, w, a, cmd("tubeSpecial", 2), true)
	steps(w, 1)
	if u.unit.Spent != 1 || v.unit.Spent != 1 {
		t.Fatal("one volley per selected tube")
	}
	release := wallBid(t, w, a, "release", -1, "")
	earlier := cmd("tubeHold", 2)
	w.Command(a.ID, release)
	w.Command(a.ID, deckWatch(a))
	runTeam(t, w, a, earlier, false)
	if u.mode != "recall" || v.mode != "recall" || assist.mode != "recall" {
		t.Fatal("command materialised after handoff")
	}
}

func TestGarrisonTeamPier(t *testing.T) {
	w, p, ms := arrivalExercise(t, "aircover")
	z := p.grid
	selected := func(mode, aim string) Command { return flightTeam(t, w, p, mode, aim, 0, 1, 2, 3, 4) }
	runTeam(t, w, p, selected("tubeLaunch", ""), true)
	assign := selected("tubeScreen", "")
	assign.Origin = 2
	runTeam(t, w, p, assign, false)
	assign.Origin = 1
	runTeam(t, w, p, assign, true)
	runTeam(t, w, p, selected("tubeBurst", ""), true)
	for i := 0; i < 1800; i++ {
		*ms += TickMS
		w.Tick(nil)
		behind := 0.
		for _, f := range z.patrols {
			behind = max(behind, f.screen.at.sub(flightCenter(&f.Entity)).length())
		}
		if len(z.patrols) != 5 {
			t.Fatal("lost flight", i)
		}
		if behind < .5 {
			if i < 100 {
				t.Fatal("instant rally")
			}
			break
		}
		if i == 1799 {
			t.Fatal("assembly", behind)
		}
	}
	w.Command(p.ID, pierOrder(t, w, p, 1))
	c := z.convoy
	if c == nil {
		t.Fatal(p.notices)
	}
	seen := map[string]bool{}
	sent := map[string]bool{}
	for tick := 0; tick < 2700 && !c.ended(); tick++ {
		*ms += TickMS
		w.Tick(nil)
		if c.Phase != "defend" || tick%4 != 0 {
			continue
		}
		for _, foe := range c.foes {
			if foe.HP <= 0 || seen[foe.ID] {
				continue
			}
			w.Command(p.ID, wallBid(t, w, p, "lock", -1, foe.ID))
			seen[foe.ID] = true
			break
		}
		for _, foe := range c.foes {
			if foe.HP <= 0 {
				continue
			}
			target := z.fireDecks[c.post].contact(foe.ID)
			if target != nil && target.Left == 0 && !sent[foe.ID] {
				runTeam(t, w, p, selected("tubeEngage", foe.ID), true)
				sent[foe.ID] = true

			}
			break
		}
	}
	score := z.duty(p.ID)
	sum := 0
	for _, n := range chair(t, w, p).Hangar.Scores {
		if n <= 0 {
			t.Fatal("missing points")
		}
		sum += n
	}
	if c.post != p.Citadel || c.Phase != "safe" || len(sent) != 5 || score.Paid != 61200 || score.Points != sum || sum != 1082 || c.vessel.HP <= 0 {
		t.Fatal("escort", c.Phase, c.Wave, len(sent), score, c.vessel.HP)
	}
	*ms += TickMS
	w.Tick(nil)
	for _, f := range z.patrols {
		if f.screen != nil || f.mode == "screen" {
			t.Fatal("stale patrol after discharge")
		}
	}
	runTeam(t, w, p, selected("tubeScreen", c.ID), false)

}
