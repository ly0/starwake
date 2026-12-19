package sim

import (
	"slices"
	"testing"
)

func TestClueCoordinates(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "keel", 0)
	other := launchSurvey(t, w, "fog", 0)
	h := &w.hub
	from := moveBand(7)[2]
	arc := h.next()
	s := h.createSite(0, expeditionTrail, 1, *now)
	s.Owner = p.ID
	s.Log = &itinerary{Origin: from, First: from, Stage: 2, Parts: 4, Arc: arc}
	h.setSite(s)
	check := func(q surveySheet) {
		if slices.ContainsFunc(q.Rows, func(r echoRef) bool { return r.Code == tagFor(s.ID, s.Realm) }) {
			t.Fatal("journal entry exposed on scanner")
		}
	}
	mine := sounding(t, w, p, Command{}, true)
	check(mine)
	if len(mine.Paths) != 1 || mine.Paths[0].Ref != s.ID || mine.Paths[0].Jumps != 0 || mine.Paths[0].Stage != 2 {
		t.Fatal(mine.Paths)
	}
	command := Command{Mode: "journal", Ref: s.ID}
	denied := sounding(t, w, other, command, false)
	check(denied)
	if len(denied.Paths) != 0 {
		t.Fatal("private coordinates exposed")
	}
	sounding(t, w, p, Command{Mode: "warp", Target: tagFor(s.ID, 0)}, false)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	sounding(t, w, p, command, true)
	finishReach(t, w, p, s.Way)
	report := sounding(t, w, p, Command{}, true)
	if report.Room == nil || report.Room.ID != s.ID || report.Room.Stage != 0 {
		t.Fatal("arrival", report.Room)
	}
	*now = s.Until
	if q := sounding(t, w, p, command, false); len(q.Paths) != 0 || q.Room != nil {
		t.Fatal("expired entry", q.Room, q.Paths)
	}
}
func TestClueChain(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "keel", 0)
	h := &w.hub
	seen := [5]int{}
	danger := 0
	for i := 0; i < 150; i++ {
		h.Sites = nil
		s := h.createSite(0, recess, 1, *now)
		for j := 1; j <= 5; j++ {
			prev := h.Serial
			h.newClue(p, s, *now)
			if h.Serial == prev {
				break
			}
			next := h.Sites
			if len(next) != j || j > 4 {
				t.Fatal("duplicate or fifth location", j)
			}
			for _, v := range next {
				if v.ID != h.Serial {
					continue
				}
				if v.Owner != p.ID || v.Until != *now+86400 || v.Log.Origin != s.Realm || v.Log.Parts != 4 || v.Log.Stage != j || !v.valid(reachKey(v.Realm, v.Way), &h.ledger, h.names) {
					t.Fatal(v.ID, v.Log, v.Owner, h.names)
				}
				report := surveySheet{Realm: s.Realm, Paths: []trailMessage{v.trailReport()}}
				calculateLegs(&report)
				d := report.Paths[0]
				if len(d.Route) != d.Jumps+1 || d.Route[0] != s.Realm || d.Route[d.Jumps] != v.Realm || d.Jumps < 2 || d.Jumps > 6 || d.Low > d.Security || d.Ref != v.ID {
					t.Fatal("path", d)
				}
				if j == 4 {
					if nightClass(v.Realm) > 7 {
						danger++
					}
					if v.patrolCache(v.Rooms)[pickArticle("prize", "rune")] != 4 {
						t.Fatal("missing final proof")
					}
				}
				seen[j]++
				s = v
			}
		}
	}
	if seen[1] <= seen[4] || seen[4] == 0 || danger == 0 {
		t.Fatal(seen, danger)
	}
	t.Log("stages", seen, "riskier final stops", danger)
}
func TestClueData(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "keel", 0)
	h := &w.hub
	home := moveBand(9)[0]
	for _, kind := range []int{artifact, dataVault, skirmish} {
		h.Sites = nil
		for range 200 {
			s := h.createSite(home, kind, 4, *now)
			if kind != skirmish {
				s.Detector = 5082
			}
			h.newClue(p, s, *now)
			if len(h.Sites) > 0 {
				break
			}
		}
		if len(h.Sites) != 1 {
			t.Fatal(kind)
		}
		for _, s := range h.Sites {
			if s.Log == nil || s.Log.Parts != 1 || !s.hasClue() {
				t.Fatal(s)
			}
			if kind != skirmish && (farKind(s.Way) != kind || len(s.contents(0)) < 2) {
				t.Fatal("missing secret storage")
			}
			if kind == skirmish && farKind(s.Way) != expeditionTrail {
				t.Fatal("missing gated operation")
			}
			invalid := *s.Log
			invalid.Stage++
			s.Log = &invalid
			if s.validClue() {
				t.Fatal("bad stage")
			}
		}
		w = deckReload(t, w)
		p = w.registry[p.ID]
		h = &w.hub
	}
}
