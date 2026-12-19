package sim

import (
	"slices"
	"testing"
)

func TestStudyPlansBookConsent(t *testing.T) {
	r := berth(t)
	p := r.p
	goals := []skillGoal{{19, 1}, {16, 1}, {4, 2}}
	save := studyBid(p, 0, "savePlan")
	save.Note = "双轨装配"
	save.Training = &trainingBid{Goals: slices.Clone(goals)}
	r.do(save)
	save.Training.Goals[0].Rank = 4
	if len(p.Books.Plans) != 1 || !slices.Equal(p.Books.Plans[0].Goals, goals) || p.injected(19) || len(p.Study) > 0 {
		t.Fatal("saving must not train", p.notices)
	}
	save.Ref++
	noFitting(t, r.World, p, save)
	for _, g := range [][]skillGoal{nil, {{3, 0}}, {{4, 7}}, {{-1, 1}}, {{skillCount, 1}}, {{4, 1}, {4, 2}}} {
		save.Note = "invalid"
		save.Training.Goals = g
		noFitting(t, r.World, p, save)
	}
	r.do(bookBid(p, 4, "buy"))
	r.do(bookBid(p, 4, "load"))
	r.do(bookBid(p, 18, "buy"))
	r.reload(t, 2)
	p = r.p
	if len(p.Books.Plans) != 1 || p.Freight != 1 || p.Books.Depots[p.berth()][18] != 1 || !p.validLibrary() {
		t.Fatal("plan and book restart", p.Books)
	}
	cash := p.Credits
	bid := trainingBid{Goals: goals, Hold: 1 << 4, Depot: 1 << 18, Remote: 1<<16 | 1<<19}
	c := studyBid(p, 0, "applyPlan")
	c.Origin = p.sector + 1
	c.Slot = p.grid.info.Orbit
	c.Price = p.bookPrice(16, true) + p.bookPrice(19, true)
	c.Value = 9
	c.Training = &bid
	for _, wrong := range []func(*Command){
		func(d *Command) { d.Training = nil },
		func(d *Command) { d.Training.Depot = 0 },
		func(d *Command) { d.Training.Hold |= 1<<4 | 1<<16 },
		func(d *Command) { d.Training.Depot, d.Training.Hold = d.Training.Hold, d.Training.Depot },
		func(d *Command) { d.Training.Remote |= 1 << 1; d.Price += p.bookPrice(1, true) },
		func(d *Command) { d.Training.Remote = -1 },
		func(d *Command) { d.Value++ },
		func(d *Command) { d.Ref++ },
		func(d *Command) { d.Slot++ },
		func(d *Command) { d.Origin++ },
		func(d *Command) { d.Price-- },
	} {
		d, q := c, bid
		d.Training = &q
		wrong(&d)
		noFitting(t, r.World, p, d)
	}
	p.Credits = c.Price - 1
	noFitting(t, r.World, p, c)
	p.Credits = cash
	r.do(c)
	if len(p.Study) != 9 || p.Freight != 0 || len(p.Books.Depots) != 0 || p.Books.Hold.total() != 0 || p.Credits != cash-c.Price || !p.validLibrary() {
		t.Fatal("failed to commit all at once", p.notices, p.Books, p.Study)
	}
	for i, want := range []int{4, 4, 18, 18, 18, 18, 19, 2, 16} {
		if p.Study[i].Skill != want || !p.injected(want) || p.Ranks[want] != 0 || i != 0 && p.Study[i].Start != p.Study[i-1].End {
			t.Fatal("course chain", p.Study)
		}
	}
	noFitting(t, r.World, p, c)
	c.Ref++
	noFitting(t, r.World, p, c)
	frozen := p.Books.Plans[0]
	d := studyBid(p, int(frozen.ID), "dropPlan")
	d.Note = "另一份"
	noFitting(t, r.World, p, d)
	d.Note = frozen.Name
	r.do(d)
	if len(p.Books.Plans) != 0 || len(p.Study) != 9 {
		t.Fatal("deleting plan disrupted courses")
	}
	r.reload(t, 18000)
	p = r.p
	if len(p.Study) != 0 || len(p.Books.Plans) != 0 || p.Ranks[19] != 1 || p.Ranks[4] != 2 || p.Ranks[16] != 1 || p.Ranks[18] != 4 || p.Ranks[2] != 1 {
		t.Fatal("offline training", p.Ranks, p.Study)
	}
}
func TestStudyPlanResume(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(studyBid(p, 0, "next"))
	r.elapse(7)
	r.do(studyBid(p, 0, "pause"))
	old := p.Study[0]
	r.elapse(200)
	c := studyBid(p, 0, "applyPlan")
	c.Origin = p.sector + 1
	c.Slot = p.grid.info.Orbit
	c.Value = 2
	c.Training = &trainingBid{Goals: []skillGoal{{0, 2}, {1, 1}}}
	r.do(c)
	if len(p.Study) != 3 || p.Study[0] != old || p.Books.Paused == 0 || p.Study[1].Start != old.End || p.Study[2].Skill != 1 {
		t.Fatal("paused chain", p.Study, p.notices)
	}
	r.reload(t, 10000)
	p = r.p
	if len(p.Study) != 3 || p.Study[0] != old {
		t.Fatal("pause ignored")
	}
	r.do(studyBid(p, 0, "resume"))
	if p.Study[0].End-r.now != lessonTime(0, 1)-7 {
		t.Fatal("lost pause", p.Study)
	}
	r.reload(t, 300)
	if r.p.Ranks[0] != 2 || r.p.Ranks[1] != 1 {
		t.Fatal("resume", r.p.Study)
	}
}
