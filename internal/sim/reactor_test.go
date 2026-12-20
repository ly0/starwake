package sim

import (
	"maps"
	"strings"
	"testing"
)

func retortPair(t *testing.T, w *World, ids []string) (*pilot, *pilot, *stead) {
	t.Helper()
	legs := nearbyGates(1, 6)
	home := legs[len(legs)-1]
	if home.Jumps != 6 {
		t.Fatal("test range", home)
	}
	local := slotPilot(t, w, ids[0], 1, 0)
	remote := slotPilot(t, w, ids[1], home.Realm, 0)
	for _, p := range []*pilot{local, remote} {
		p.Credits = maxBalance / 2
		p.Institute = newFaculty(w.now())
		for i, c := range harbors.Courses {
			if c.Bridge == 0 {
				p.Institute.Injected[i] = true
				p.Institute.Points[i] = courseThreshold(i, 5)
			}
		}
		for i := range p.Ranks {
			p.Ranks[i] = 5
		}
		stageOrder(w, p, p.berth(), stockpile{8553: 17})
	}
	post := openIndustrialDock(t, w, local, 5345)
	for _, id := range []int{5400, 5412, 5414, 5407} {
		equipYard(t, w, local, w.hub.Yards[post.ID], id)
	}
	x := w.hub.Yards[post.ID]
	x.Title = "秋池 · 镜湖环厂"
	x.Policy = "public"
	x.Vault = map[string]stockpile{}
	for _, p := range []*pilot{local, remote} {
		kit := stockpile{}
		for _, k := range []int{7146, 7401, 8528, 8553, 8569, 8570, 8571, 8572, 8603, 6540} {
			b := product(k).Fabrication
			for q, n := range b.Inputs {
				kit.add(q, 4*n)
			}
			if b.Formula != 0 {
				kit.add(b.Formula, 2)
			}
		}
		x.Vault[p.ID] = kit.copy()
		stageOrder(w, p, p.berth(), kit)
	}
	return local, remote, x
}

func TestRetortGrades(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := retortPair(t, w, []string{"filter", "line"})
	tx := &workTx{h: &w.hub, p: p, z: p.grid, now: *now, local: p.berth()}
	seen := 0
	for _, v := range harbors.Articles {
		if !v.isReaction() {
			continue
		}
		seen++
		f := v.Fabrication
		if product(f.Formula).n("reaction") != v.ID {
			t.Fatal("orphan", v.ID)
		}
		for _, runs := range []int{1, v.Batch[3]} {
			m := tx.productionSheet(x, &v, runs)
			if m.Why != "" || m.Reactor == nil || m.Reactor.Slots != 11 || m.Reactor.Busy != 0 || m.Reactor.Remote || m.Reactor.Limit != 25 || m.Service != f.Service || m.Inputs[f.Formula] != 1 || len(m.Inputs) != len(f.Inputs)+1 || m.Units != runs*v.Batch[1] || m.Seconds != v.Batch[0]*runs*3/5 {
				t.Fatal("wrong rate", v.ID, m, m.Reactor)
			}
			for k, n := range f.Inputs {
				if m.Inputs[k] != n*runs || m.Unadjusted[k] != n*runs {
					t.Fatal("mass", k, m)
				}
			}
			if m.Fee != m.Reactor.Tariff+m.Reactor.Industry+m.Reactor.Base || m.Reactor.Index != 1 {
				t.Fatal(m.Reactor)
			}
		}
		p.Institute.Points[reactionSkill] = 0
		if why := tx.productionSheet(x, &v, 1).Why; !strings.Contains(why, "反应") {
			t.Fatal(v.ID, why)
		}
		p.Institute.Points[reactionSkill] = courseThreshold(reactionSkill, 5)
	}
	if seen != 119 {
		t.Fatal(seen)
	}
	// The same two measured gas streams also ship as compressed goods.
	// They cannot silently stand in for raw input, even at the same count.
	r := workRequest{Action: "yardBuild", Page: "stead", Count: 1, Feed: "private", Dispatch: "private", Ticket: x.ID}
	x.Vault[p.ID][8506] = x.Vault[p.ID][8481]
	delete(x.Vault[p.ID], 8481)
	denyDeck(t, w, p, 7401, r)
	r.Count = 101
	denyDeck(t, w, p, 8603, r)
	r.Count = 1
	p.Institute.Points[medicationSkill] = 0
	denyDeck(t, w, p, 6540, r)
	p.Institute.Points[medicationSkill] = courseThreshold(medicationSkill, 3)
	denyDeck(t, w, p, 6540, r)
	stageDossier(w, p, 6540, 20, p.berth())
	m := testProduction(t, w, p, 6540, r)
	if m.Service != "forge" || m.Inputs[8571] != 13 || m.Inputs[7144] != 8 || m.Reactor != nil {
		t.Fatal(m)
	}
	doDeck(t, w, p, 6540, r)
}

func TestRetortRemote(t *testing.T) {
	w := New()
	now := justiceClock(w)
	owner, p, x := retortPair(t, w, []string{"forge", "distant"})
	r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Feed: "private", Dispatch: "private", Count: 2}
	p.Institute.Points[distantReaction] = courseThreshold(distantReaction, 1)
	blocked := testProduction(t, w, p, 7401, r)
	if blocked.Desk != nil || blocked.Reactor.Jumps != 6 || !strings.Contains(blocked.Why, "5 跳") {
		t.Fatal("distance", blocked)
	}
	denyDeck(t, w, p, 7401, r)
	p.Institute.Points[distantReaction] = courseThreshold(distantReaction, 2)
	m := testProduction(t, w, p, 7401, r)
	if m.Why != "" || !m.Reactor.Remote || m.Reactor.Limit != 10 || m.Reactor.Jumps != 6 || len(m.Desk.Picks) != 1 || m.Desk.Default != "private" || m.Desk.Picks[0].Freight != 0 {
		t.Fatal("remote terms", m)
	}
	for _, route := range []string{"local", "station", "barge", "blend", ""} {
		bad := r
		bad.Feed = route
		denyDeck(t, w, p, 7401, bad)
	}
	nope := r
	nope.Dispatch = "local"
	denyDeck(t, w, p, 7401, nope)
	denyDeck(t, w, p, 6540, r)
	ownerHold := x.Vault[owner.ID].copy()
	station := w.hub.Markets.Investors[p.ID].kits(p.berth()).copy()
	before := x.Vault[p.ID].copy()
	old, _ := deckPreview(t, w, p, 7401, r)
	x.Policy = "private"
	badDeck(t, w, p, old)
	x.Policy = "public"
	doDeck(t, w, p, 7401, r)
	badDeck(t, w, p, old)
	x = w.hub.Yards[x.ID]
	if len(x.Jobs) != 1 || !x.Jobs[0].Private || len(w.hub.ReactionLog) != 1 {
		t.Fatal(x.Jobs, w.hub.ReactionLog)
	}
	job := x.Jobs[0]
	for k, n := range m.Inputs {
		before.add(k, -n)
	}
	if !maps.Equal(x.Vault[p.ID], before) || job.escrow() != m.Reactor.Formula || !maps.Equal(ownerHold, x.Vault[owner.ID]) || !maps.Equal(w.hub.Markets.Investors[p.ID].kits(p.berth()), station) {
		t.Fatal("remote teleport")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	x = w.hub.Yards[x.ID]
	c := workRequest{Action: "yardDeliver", Page: "stead", Ticket: x.ID, Node: int(job.ID), Dispatch: "private"}
	denyDeck(t, w, p, 7401, c)
	*now = job.Until + 1
	fail := c
	fail.Dispatch = "local"
	denyDeck(t, w, p, 7401, fail)
	x = w.hub.Yards[x.ID]
	x.Policy = "private"
	denyDeck(t, w, p, 7401, c)
	x.Policy = "public"
	doDeck(t, w, p, 7401, c)
	before.add(job.Product, job.Units)
	before.add(job.escrow(), 1)
	x = w.hub.Yards[x.ID]
	if len(x.Jobs) != 0 || !maps.Equal(x.Vault[p.ID], before) || !maps.Equal(x.Vault[owner.ID], ownerHold) || !maps.Equal(station, w.hub.Markets.Investors[p.ID].kits(p.berth())) {
		t.Fatal("delivery discrepancy", before, x.Vault[p.ID])
	}
	denyDeck(t, w, p, 7401, c)
	deckReload(t, w)
}

func TestRetortSlotsAndInterruption(t *testing.T) {
	w := New()
	now := justiceClock(w)
	owner, p, x := retortPair(t, w, []string{"pour", "melt"})
	p.Institute.Points[multiReaction] = 0
	p.Institute.Points[extraReaction] = 0
	p.Institute.Injected[extraReaction] = false
	r := workRequest{Action: "yardBuild", Page: "stead", Count: 1, Ticket: x.ID, Feed: "private", Dispatch: "private"}
	doDeck(t, w, p, 8570, r)
	x = w.hub.Yards[x.ID]
	j := x.Jobs[0]
	if j.Service != "serum" || j.Units != 15 || j.Until-j.Since != 6480 {
		t.Fatal(j)
	}
	other := openIndustrialDock(t, w, p, 5345)
	m := testProduction(t, w, p, 8528, r)
	if m.Reactor.Busy != 1 || m.Reactor.Slots != 1 || m.Reactor.Index != 10000 {
		t.Fatal(m.Reactor)
	}
	if v := testProduction(t, w, p, 8528, workRequest{Page: "stead", Ticket: other.ID, Count: 1}); v.Reactor.Busy != 1 || v.Reactor.Index != 1 {
		t.Fatal(v)
	}
	denyDeck(t, w, p, 8528, r)
	if b := testProduction(t, w, owner, 8570, r).Reactor; b.Busy != 0 {
		t.Fatal(b)
	}
	*now += 12
	x = w.hub.Yards[x.ID]
	x.powerOff(*now)
	*now = j.Until + 200
	if c := testProduction(t, w, p, 7401, r).Reactor; c.Busy != 1 {
		t.Fatal("paused freed slot", c)
	}
	if w.hub.Yards[x.ID].Jobs[0].Pause != j.Since+12 {
		t.Fatal("reactor did not pause")
	}
	x = w.hub.Yards[x.ID]
	x.PaidTo = *now + 3600
	x.Cold = 0
	for i := range x.Parts {
		x.Parts[i].On = true
	}
	x.pauseJobs(*now)
	expected := *now + 6480 - 12
	if x.Jobs[0].Pause != 0 || x.Jobs[0].Until != expected {
		t.Fatal("lost time", x.Jobs)
	}
	*now = expected - 1
	denyDeck(t, w, p, 7401, r)
	*now = expected
	doDeck(t, w, p, 7401, r)
	if len(w.hub.Yards[x.ID].Jobs) != 2 {
		t.Fatal("finished work must await collection while freeing its slot")
	}
}

func TestRetortRecovery(t *testing.T) {
	w := New()
	justiceClock(w)
	p, _, _ := retortPair(t, w, []string{"chemist", "tank"})
	r := workRequest{Action: "refineBatch", Mode: "npc", Page: "market", Count: 10}
	p.Institute.Points[279] = 0
	_, v := deckPreview(t, w, p, 8553, r)
	if !v.Mill.Joint || v.Mill.Track != 279 || v.Mill.Yield != 5000 || v.Quote.Changes[8542] != 365 || v.Quote.Changes[7187] != 865 {
		t.Fatal(v.Mill, v.Quote)
	}
	p.Institute.Points[279] = courseThreshold(279, 5)
	_, v = deckPreview(t, w, p, 8553, r)
	if v.Mill.Yield != 5500 || v.Quote.Changes[8542] != 401 || v.Quote.Changes[7187] != 951 {
		t.Fatal(v.Quote)
	}
	before := w.hub.Markets.Investors[p.ID].kits(p.berth()).copy()
	doDeck(t, w, p, 8553, r)
	after := w.hub.Markets.Investors[p.ID].kits(p.berth())
	if after[8542]-before[8542] != 401 || after[7187]-before[7187] != 951 || after[8553] != 7 {
		t.Fatal(after)
	}
	denyDeck(t, w, p, 8553, r)
}

func TestRetortCostHistory(t *testing.T) {
	day := int64(100 * 86400)
	var l reactionLedger
	l.add(1, day, 3600)
	copy := l.copy()
	l.add(2, day, 10800)
	if !l.valid() || copy.rate(1, day) != 10000 || l.rate(1, day) != 5000 || l.rate(2, day) != 8660 || l.rate(2, day+28*86400) != 1 {
		t.Fatal(l)
	}
	l.add(2, day+28*86400, 6480)
	if len(l) != 1 || l.rate(1, day+28*86400) != 1 {
		t.Fatal(l)
	}
	if (reactionLedger{2: {-1: 1}}).valid() || (reactionLedger{2: {0: -3}}).valid() {
		t.Fatal("malformed history")
	}
}
