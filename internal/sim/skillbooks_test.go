package sim

import (
	"bytes"
	"testing"
)

func bookBid(p *pilot, i int, mode string) Command {
	c := Command{Op: "book", Mode: mode, Item: i, Ref: p.Books.Order + 1, Origin: p.sector + 1, Slot: p.grid.info.Orbit}
	if mode == "buy" || mode == "direct" || mode == "enroll" {
		c.Price = p.bookPrice(i, mode != "buy")
	}
	return c
}
func studyBid(p *pilot, i int, mode string) Command {
	return Command{Op: "study", Mode: mode, Item: i, Ref: p.Books.Order + 1}
}
func TestSkillBooksCommerceAndInjection(t *testing.T) {
	r := berth(t)
	p := r.p
	if !p.injected(0) || p.injected(8) {
		t.Fatal("starter entitlement")
	}
	noFitting(t, r.World, p, Command{Op: "train", Item: 8})
	bid := bookBid(p, 8, "buy")
	stale := bid
	stale.Price--
	noFitting(t, r.World, p, stale)
	funds := p.Credits
	r.do(bid)
	if p.Credits != funds-bid.Price || p.Books.Depots[p.berth()][8] != 1 || p.injected(8) || p.Freight != 0 {
		t.Fatal("delivery", p.Books, p.notices)
	}
	noFitting(t, r.World, p, bid)
	room := p.room()
	p.Cargo = p.Capacity
	noFitting(t, r.World, p, bookBid(p, 8, "load"))
	p.Cargo = 0
	r.do(bookBid(p, 8, "load"))
	if p.room() != room-1 || len(p.Books.Depots) > 0 || p.Books.Hold[8] != 1 {
		t.Fatal("withdraw")
	}
	r.reload(t, 12)
	p = r.p
	if p.room() != room-1 || p.Books.Hold[8] != 1 {
		t.Fatal("hold restart")
	}
	r.do(Command{Op: "undock"})
	noFitting(t, r.World, p, bookBid(p, 8, "store"))
	r.do(bookBid(p, 8, "hold"))
	if p.room() != room || p.Books.Hold[8] != 0 || p.Ranks[8] != 0 || !p.injected(8) || len(p.Study) != 0 {
		t.Fatal("injection != training")
	}
	noFitting(t, r.World, p, bookBid(p, 8, "direct"))
	old := p.Credits
	r.do(bookBid(p, 4, "direct"))
	if !p.injected(4) || old-p.Credits != codex.Skills[4].Price*130/100 {
		t.Fatal("remote")
	}
	old = p.Credits
	for range 5 {
		r.do(studyBid(p, 8, "next"))
	}
	if p.Credits != old || len(p.Study) != 5 {
		t.Fatal("second purchase", p.Study, p.notices)
	}
	r.reload(t, 50000)
	if r.p.Ranks[8] != 5 || len(r.p.Study) != 0 {
		t.Fatal("real time completion")
	}
}
func TestSkillPrerequisitePlanAndProgress(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(bookBid(p, 19, "buy"))
	noFitting(t, r.World, p, bookBid(p, 19, "trainDepot"))
	r.do(bookBid(p, 19, "depot"))
	if !p.injected(19) || p.Books.Depots[p.berth()][19] != 0 {
		t.Fatal("pre-injection")
	}
	noFitting(t, r.World, p, studyBid(p, 19, "next"))
	noFitting(t, r.World, p, studyBid(p, 19, "path"))
	r.do(bookBid(p, 18, "direct"))
	r.do(bookBid(p, 4, "direct"))
	c := studyBid(p, 19, "path")
	r.do(c)
	if len(p.Study) != 7 || p.Study[0].Skill != 4 || p.Study[1].Rank != 2 || p.Study[5].Skill != 18 || p.Study[5].Rank != 4 || p.Study[6].Skill != 19 || !p.career.valid() {
		t.Fatal(p.Study, p.notices)
	}
	noFitting(t, r.World, p, c)
	invalid := studyBid(p, 0, "move")
	invalid.Slot = 6
	invalid.Value = 1
	noFitting(t, r.World, p, invalid)
	noFitting(t, r.World, p, studyBid(p, 0, "remove"))
	r.elapse(17)
	r.do(studyBid(p, 0, "pause"))
	end := p.Study[0].End
	r.reload(t, 3600)
	p = r.p
	if p.Books.Paused == 0 || p.Ranks[4] != 0 || p.Study[0].End != end {
		t.Fatal("paused offline")
	}
	r.do(studyBid(p, 0, "resume"))
	if p.Study[0].End != end+3600 {
		t.Fatal("elapsed while paused")
	}
	r.do(studyBid(p, 1, "next"))
	move := studyBid(p, 0, "move")
	move.Slot = 7
	r.do(move)
	if p.Study[0].Skill != 1 || p.Books.Progress[4] != 17 || p.Study[1].End-p.Study[1].Start != lessonTime(4, 1)-17 {
		t.Fatal("retained progress", p.Study, p.Books)
	}
	r.elapse(9)
	r.do(studyBid(p, 0, "remove"))
	if p.Books.Progress[1] != 9 || p.Study[0].Skill != 4 {
		t.Fatal("remove")
	}
	r.do(studyBid(p, 1, "next"))
	if p.Study[7].End-p.Study[7].Start != 51 {
		t.Fatal("lost study time")
	}
	r.reload(t, 5*86400)
	if r.p.Ranks[19] != 1 || r.p.Ranks[18] != 4 || r.p.Ranks[4] != 2 || r.p.Ranks[1] != 1 || r.p.Books.Progress != [skillCount]int64{} {
		t.Fatal("offline chain", r.p.Ranks, r.p.Books)
	}
}
func TestSkillLegacyCourseAndArchive(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Study = []courseWork{{Skill: 8, Rank: 1, Start: r.now, End: r.now + 80, Cost: 580}}
	p.Credits -= 580
	p.dirty()
	r.reload(t, 20)
	p = r.p
	if !p.injected(8) || p.Ranks[8] != 0 || len(p.Study) != 1 {
		t.Fatal("lost old paid lesson")
	}
	balance := p.Credits
	r.do(Command{Op: "untrain"})
	if p.Credits != balance+435 || !p.injected(8) || p.Books.Progress[8] != 20 {
		t.Fatal("legacy refund")
	}
	r.do(studyBid(p, 8, "next"))
	if p.Study[0].End != r.now+60 || p.Credits != balance+435 || p.Study[0].Cost != 0 {
		t.Fatal("legacy duplicate")
	}
	r.do(bookBid(p, 10, "buy"))
	archive := p.profile()
	before := archive.encode()
	r.do(bookBid(p, 10, "trainDepot"))
	if !bytes.Equal(before, archive.encode()) || !p.injected(10) || len(p.Study) != 2 {
		t.Fatal("mutable archive or missing enrollment")
	}
	for _, bad := range []func(*career){
		func(c *career) { c.Books.Progress[8] = 9999 },
		func(c *career) { c.Books.Known |= 1 << skillCount },
		func(c *career) { c.Books.Paused = c.Study[0].End + 1 },
		func(c *career) { c.Books.Depots = map[int]shelf{-1: {3: 1}} },
		func(c *career) { c.Books.Known = 0 },
	} {
		v := p.profile()
		bad(v.Career)
		if r.Join("invalid", "bad", 0, v.encode()) == nil {
			t.Fatal("bad library accepted")
		}
	}
}
