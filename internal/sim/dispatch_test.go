package sim

import (
	"slices"
	"testing"
)

func TestDispatchWindows(t *testing.T) {
	x := &stead{ID: 845, Item: 5034, Finish: 25000, Den: outpost{Host: 1}}
	h := &clearingHouse{}
	maxN := 0
	var cases [3]bool
	prior := x.Finish
	for n := 1; n <= 10000; n++ {
		d := directive{x.ID, n, false}
		start := d.due(x.Finish)
		cases[d.variant()] = true
		if start <= prior {
			t.Fatal(n, start, prior)
		}
		if v := h.denChart(x, start-1); v.Offer != start {
			t.Fatal("early", n, v)
		}
		v := h.denChart(x, start)
		if len(v.Tasks) > 3 || len(v.Tasks) == 0 {
			t.Fatal(n, len(v.Tasks))
		}
		maxN = max(maxN, len(v.Tasks))
		row := v.Tasks[len(v.Tasks)-1]
		if row.Serial != n || row.From != start || row.Until != start+96*hourDen || row.Changes != ([3]int{-20, 10, 350}) {
			t.Fatal("invalid window", n, row)
		}
		for _, r := range h.denChart(x, row.Until).Tasks {
			if r.Serial <= n {
				t.Fatal("late", r)
			}
		}
		prior = start
	}
	if maxN != 3 || cases != ([3]bool{true, true, true}) {
		t.Fatal("coverage", maxN, cases)
	}
}
func TestDispatchPassage(t *testing.T) {
	for _, winner := range []string{"holder", "guest", "ceiling"} {
		t.Run(winner, func(t *testing.T) {
			id, _ := denWorld()
			w := New()
			now := justiceClock(w)
			p := slotPilot(t, w, "keeper", id, 0)
			hook, x := preparePier(t, w, p, now, 5034)
			other := launchSurvey(t, w, "stranger", id)
			visitHook(t, w, other, hook, 8)
			v := viewCabinet(t, w, p, x.ID).Lease
			if v == nil || len(v.Tasks) > 0 || v.Offer <= x.Finish || v.Maximum != 30000 || v.Hook != hook.ID {
				t.Fatal("early", v)
			}
			if otherView := viewCabinet(t, w, other, x.ID); otherView.Lease != nil || otherView.Locker != nil || otherView.Settings != nil && otherView.Settings.Den != (outpost{}) {
				t.Fatal("leaked lease")
			}
			*now = (directive{x.ID, 3, false}).due(x.Finish)
			v = viewCabinet(t, w, p, x.ID).Lease
			row := v.Tasks[len(v.Tasks)-1]
			if row.Serial != 3 || row.Code != "" || row.Public || row.Until != *now+dispatchSpan {
				t.Fatal("private offer", row)
			}
			cmd := Command{Mode: "dispatch", Ref: x.ID, Value: 3}
			sounding(t, w, other, cmd, false)
			bad := cmd
			bad.Value = 4
			sounding(t, w, p, bad, false)
			bad.Value = 0
			sounding(t, w, p, bad, false)
			p.Energy = 0
			sounding(t, w, p, cmd, false)
			p.Energy = 100
			if w.hub.Yards[x.ID].Den.Records != ([4]int{}) {
				t.Fatal("reserved on failure")
			}
			sounding(t, w, p, cmd, true)
			way := p.voyage.To
			s := w.hub.stage(id, way)
			detect := func(q *pilot) bool {
				return slices.ContainsFunc(sounding(t, w, q, Command{}, true).Rows, func(r echoRef) bool { return r.Title == row.Title && r.Public && r.Known && r.Group == "边卫委托" })
			}
			if farKind(way) != dispatchSite || s.Watch != 0 || s.Rooms != 1 || s.Tier != 4 || s.Mission.Post != x.ID || s.ID == 0 || detect(other) {
				t.Fatal("exposed at alignment", s)
			}
			p.stop()
			steps(w, 5)
			if detect(other) {
				t.Fatal("exposed on abort")
			}
			w = deckReload(t, w)
			p, other = w.registry[p.ID], w.registry[other.ID]
			sounding(t, w, p, cmd, true)
			if p.voyage.To != way || w.hub.stage(id, way).ID != s.ID {
				t.Fatal("reroll after restart")
			}
			finishReach(t, w, p, way)
			if !detect(other) {
				t.Fatal("no public beacon")
			}
			v = viewCabinet(t, w, p, x.ID).Lease
			if last := v.Tasks[len(v.Tasks)-1]; last.Code != tagFor(s.ID, id) || !last.Public {
				t.Fatal("owner missing marker", last)
			}
			sounding(t, w, other, Command{Mode: "warp", Target: tagFor(s.ID, id)}, true)
			finishReach(t, w, other, way)
			gate := Command{Mode: "step", Ref: s.ID}
			standAt(p, 2)
			p.Active = 7
			sounding(t, w, p, gate, false)
			p.Active = 0
			visiting := p
			if winner == "guest" {
				visiting = other
			}
			standAt(visiting, 2)
			visiting.Energy = 100
			sounding(t, w, visiting, gate, true)
			finishReach(t, w, visiting, way+1)
			r := sounding(t, w, visiting, Command{}, true).Room
			if r == nil || r.Open || r.Stage != 1 || r.MaxClass != 2 || r.Ward == nil || r.Ward.Banner != row.Lineage || r.Title != row.Title {
				t.Fatal("wrong watch", r)
			}
			before := w.hub.yard(x.ID, *now)
			if winner == "ceiling" {
				before = before.clone()
				before.Den.Growth = 100
				w.hub.publishYard(before)
			}
			standAt(visiting, 2)
			beatSurvey(t, w, visiting)
			done := w.hub.stage(id, way)
			y := w.hub.Yards[x.ID]
			if done.Clear != 1 || done.Mission.Paid != (winner != "guest") {
				t.Fatal("credit", done.Mission)
			}
			switch winner {
			case "holder":
				if y.Den.Disorder != max(0, before.Den.Disorder-20) || y.Den.Growth != before.Den.Growth+10 {
					t.Fatal(before.Den, y.Den)
				}
			case "ceiling":
				if y.Den.Growth != 100 || y.Locker[archiveKey] != before.Locker[archiveKey]+350 {
					t.Fatal("missing bonus")
				}
			case "guest":
				if y.Den != before.Den {
					t.Fatal("guest awarded owner")
				}
			}
			valid := viewCabinet(t, w, p, x.ID).Lease
			if slices.ContainsFunc(valid.Tasks, func(a denTask) bool { return a.Serial == 3 }) {
				t.Fatal("repeat")
			}
			for _, q := range []*pilot{p, other} {
				sounding(t, w, q, cmd, false)
			}
			stash := Command{Mode: "loot", Ref: s.ID}
			sounding(t, w, visiting, stash, true)
			if visiting.Load[pickArticle("prize", "rune")] < 12 {
				t.Fatal("missing loot")
			}
			sounding(t, w, visiting, stash, false)
			if detect(other) {
				t.Fatal("stale site")
			}
			deckReload(t, w)
		})
	}
}
