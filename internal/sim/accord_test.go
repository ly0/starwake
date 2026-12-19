package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func runVote(r *rig, mode string, option int) Command {
	c := Command{Op: "accord", Mode: mode, Item: option, Value: r.p.Accord.stage() + 1, Origin: r.p.sector + 1, Ref: r.p.Accord.Version}
	r.do(c)
	return c
}
func TestAccordSignedPaths(t *testing.T) {
	// Replay every ballot independently of the server tally, giving ties to
	// the signatory whose most recent vote was later.
	hits := [partners]int{}
	var walk func(accord, [partners]int, [partners]int)
	walk = func(a accord, points, latest [partners]int) {
		i := a.stage()
		if !a.valid(3) {
			t.Fatalf("bad path %v", a)
		}
		m := a.tally()
		if m.Index != i || m.Trust != points {
			t.Fatal(m, a)
		}
		if i > 0 {
			leader := 0
			for j := 1; j < partners; j++ {
				if points[j] > points[leader] || points[j] == points[leader] && latest[j] > latest[leader] {
					leader = j
				}
			}
			if m.Leader != leader {
				t.Fatal(m, points, latest)
			}
		}
		if i == storyLength {
			hits[m.Leader]++
			p := pilot{career: career{Chapter: 3, Accord: a}}
			if p.ribbons()>>partnerTitle != 1<<m.Leader {
				t.Fatal("wrong honorary title")
			}
			return
		}
		for j, q := range codex.Accord.Steps[i].Choices {
			next, f, l := a, points, latest
			next.Path[i] = uint8(j + 1)
			next.Version += 2
			f[q.Faction]++
			if i == 8 {
				f[q.Faction] += 2
			}
			l[q.Faction] = i + 1
			walk(next, f, l)
		}
	}
	walk(accord{}, [partners]int{}, [partners]int{})
	t.Log("valid paths by ending", hits)
	if hits != [partners]int{576, 576, 576} {
		t.Fatal(hits)
	}
}
func TestAccordRejectsForgery(t *testing.T) {
	r := berth(t)
	p := r.p
	if strings.Contains(string(r.Save(p.ID)), `"accord"`) {
		t.Fatal("new accounts do not need an empty branch")
	}
	runVote(r, "plan", 1)
	if p.Accord.Plan != 0 {
		t.Fatal("bypassed introduction")
	}
	p.Chapter = 3
	for _, i := range []int{-2, 0, 3, 999} {
		runVote(r, "plan", i)
	}
	runVote(r, "renew", 1)
	runVote(r, "unknown", 1)
	runVote(r, "sign", 1)
	if p.Accord != (accord{}) {
		t.Fatal("invalid vote changed state")
	}
	old := runVote(r, "plan", 2)
	runVote(r, "sign", 2)
	p.count("scan", 2)
	if p.Accord.Progress != 1 {
		t.Fatal("unbounded progress")
	}
	runVote(r, "plan", 2)
	if p.Accord.Progress != 1 {
		t.Fatal("reselection reset progress")
	}
	runVote(r, "plan", 1)
	r.do(old)
	runVote(r, "sign", 1)
	if p.Accord.Plan != 1 || p.Accord.Progress != 0 || p.Accord.active().Goods != 6 || p.Accord.Version != 2 {
		t.Fatal("stale selection", p.Accord)
	}
	p.adjust(6, 3)
	p.Credits = maxBalance
	runVote(r, "sign", 1)
	p.Credits = 1000
	r.do(Command{Op: "accord", Mode: "sign", Item: 1, Ref: 2, Value: 1, Origin: 2})
	p.Docked = false
	runVote(r, "sign", 1)
	p.Docked = true
	if p.Items[6] != 3 || p.Accord.stage() != 0 || p.Credits != 1000 {
		t.Fatal("partial donation")
	}
	first := runVote(r, "sign", 1)
	p.adjust(6, 3)
	r.do(first)
	if p.Items[6] != 3 || p.Freight != 3 || p.Accord.stage() != 1 || p.Credits != 4600 || p.Standing != 20 {
		t.Fatal("double spend", p.Accord)
	}
	if r.z.facilities(r.now)[0] != r.now+term {
		t.Fatal("wrong project")
	}
	for _, bad := range []accord{
		{Plan: 1, Progress: 1, Version: 1}, {Plan: -1, Version: 1}, {Plan: 3, Version: 2}, {Progress: -1, Plan: 1, Version: 1}, {Plan: 2, Progress: 5, Version: 1},
		{Path: [9]uint8{0, 1}, Version: 2}, {Path: [9]uint8{4}, Version: 2}, {Path: [9]uint8{1}, Version: 1}, {Version: 23}, {Plan: 2, Version: 1 << 53},
		{Path: [9]uint8{1, 1, 1, 1, 1, 1, 1, 1, 1}, Version: 19, Plan: 2},
	} {
		if bad.valid(4) {
			t.Fatal("corrupt save", bad)
		}
	}
	if p.Accord.valid(1) {
		t.Fatal("corrupt chapter")
	}
}

func TestAccordEndingsAndRenewal(t *testing.T) {
	for faction := range partners {
		r := berth(t)
		r.p.Chapter = 3
		for i, q := range codex.Accord.Steps {
			sel := 1
			for j, ch := range q.Choices {
				if ch.Faction == faction {
					sel = j + 1
				}
			}
			runVote(r, "plan", sel)
			ch := q.Choices[sel-1]
			if ch.Event == "gift" {
				r.p.adjust(ch.Goods, ch.Qty)
			} else {
				r.p.progress(ch.Event, ch.Qty)
			}
			expected := r.p.Accord
			r.reload(t, 1)
			if expected != r.p.Accord {
				t.Fatal("lost plan or progress")
			}
			runVote(r, "sign", sel)
			if r.p.Accord.stage() != i+1 {
				t.Fatalf("not signed %v %v %v", i, r.p.Accord, r.p.notices)
			}
		}
		r.reload(t, 0)
		p := r.p
		r.do(Command{Op: "identity", Value: partnerTitle + faction})
		if p.Title != partnerTitle+faction {
			t.Fatal("wrong ending")
		}
		g := codex.Accord.Principals[faction]
		r.now += maxTerm
		runVote(r, "renew", faction+1)
		if r.z.facilities(r.now) != (facilities{}) {
			t.Fatal("free renewal")
		}
		p.adjust(g.Goods, 5*g.Units)
		first := runVote(r, "renew", faction+1)
		r.do(first)
		if p.available(g.Goods) != 4*g.Units {
			t.Fatal("stale renewal")
		}
		for range 4 {
			runVote(r, "renew", faction+1)
		}
		if p.available(g.Goods) != g.Units || r.z.facilities(r.now)[faction] != r.now+maxTerm {
			t.Fatal("extension cap", faction)
		}
		r.reload(t, 0)
		if !r.p.career.valid() {
			t.Fatal("could not restore end state")
		}
	}
}

func TestPortAccordProjectsSharedExpiryAndRecovery(t *testing.T) {
	r := berth(t)
	friend := join(t, r.World, "friend", 0)
	r.z.dock(friend)
	far := join(t, r.World, "remote", 1)
	get := func(p *pilot) brief {
		var b brief
		if err := json.Unmarshal(r.Details(p.ID, Command{}), &b); err != nil {
			t.Fatal(err)
		}
		return b
	}
	r.p.Chapter = 3
	r.p.dirty()
	rev := friend.Revision
	base := get(friend)
	for i, sel := range []int{1, 2, 1} {
		runVote(r, "plan", sel)
		o := r.p.Accord.active()
		if o.Event == "gift" {
			r.p.adjust(o.Goods, o.Qty)
		} else {
			r.p.progress(o.Event, o.Qty)
		}
		runVote(r, "sign", sel)
		if r.z.facilities(r.now)[i] == 0 {
			t.Fatal("service", i)
		}
	}
	finish := r.Freeze()
	r.z.sponsor(1, r.now)
	_, shared := finish()
	w2 := New()
	if err := w2.Restore(shared, map[string]string{"captain": "A", "friend": "B", "remote": "C"}); err != nil {
		t.Fatal(err)
	}
	if w2.sectors[0].facilities(r.now)[1] != r.now+term {
		t.Fatal("project snapshot aliased live state")
	}
	b := get(friend)
	if friend.Revision == rev || b.Facilities[1] != r.now+2*term || b.Offers[0].Pay != base.Offers[0].Pay*5/4 || b.Offers[2].Pay != base.Offers[2].Pay || b.Mandate != nil {
		t.Fatal(b)
	}
	if get(far).Facilities != (facilities{}) {
		t.Fatal("public service crossed sectors")
	}
	if x := get(r.p); x.Mandate == nil || x.Mandate.Trust != [3]int{1, 1, 1} || x.Mandate.Leader != 2 {
		t.Fatal(x.Mandate)
	}
	before := friend.Credits
	r.Command(friend.ID, Command{Op: "insurance", Price: 900})
	if friend.Credits != before-900 || !friend.Insured {
		t.Fatal("insurance")
	}
	friend.Cargo = 20
	r.Command(friend.ID, Command{Op: "produce", Item: 0, Value: 1, Slot: 9})
	if len(friend.Jobs) != 1 || friend.Jobs[0].End != r.now+9 || friend.Cargo != 0 {
		t.Fatal("factory")
	}
	r.Command(friend.ID, Command{Op: "contract", Ref: r.now / 1200, Price: b.Offers[0].Pay})
	if friend.Task.Pay != b.Offers[0].Pay {
		t.Fatal("express courier")
	}
	r.now += term * 2
	normal := get(r.p)
	if normal.Facilities != (facilities{}) || friend.Task.Pay != b.Offers[0].Pay {
		t.Fatal("expiry changed signed agreement")
	}
	p := r.p
	p.Cargo = 20
	before = p.Credits
	r.do(Command{Op: "insurance", Price: 900})
	r.do(Command{Op: "produce", Item: 0, Value: 1, Slot: 9})
	r.do(Command{Op: "contract", Ref: r.now / 1200, Price: normal.Offers[0].Pay * 5 / 4})
	if p.Insured || p.Credits != before || p.Task.Event != "" || len(p.Jobs) > 0 || p.Cargo != 20 {
		t.Fatal("stale prices")
	}
	r.do(Command{Op: "insurance", Price: 1800})
	if !p.Insured || p.Credits != before-1800 {
		t.Fatal("regular price")
	}
	w2.hub.Markets.Venues[0].Facilities[0] = -2
	if err := w2.hub.ledger.validate(nil); err == nil {
		t.Fatal("invalid deadline accepted")
	}
}
