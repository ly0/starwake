package sim

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"
	"testing"
	"time"
)

type leagueTrial struct {
	*World
	p  []*pilot
	g  []*charter
	tm *int64
}

func newLeagueTrial(t *testing.T, count int) *leagueTrial {
	t.Helper()
	w := New()
	s := &leagueTrial{World: w, tm: justiceClock(w)}
	*s.tm = time.Date(2028, 1, 31, 9, 0, 0, 0, time.UTC).Unix()
	for i := 0; i < count; i++ {
		p := join(t, w, fmt.Sprintf("delegate%d", i), 0)
		g := found(t, w, p, fmt.Sprintf("C%d", i))
		for _, k := range managerCourses[:3] {
			p.Institute.Injected[k] = true
			p.Institute.Points[k] = courseThreshold(k, 5)
		}
		g.Bank = 2 * formationCost
		s.p = append(s.p, p)
		s.g = append(s.g, g)
	}
	return s
}
func (r *leagueTrial) establish(i int) *alliance {
	r.Command(r.p[i].ID, Command{Op: "alliance", Ref: r.g[i].ID, Mode: "found", Target: fmt.Sprintf("A%d", i), Note: fmt.Sprintf("航团%d", i), Price: formationCost})
	return r.hub.Network.Alliances[r.g[i].Alliance]
}
func (r *leagueTrial) sendTreaty(i int, a *alliance, mode string, target int64, options ...func(*Command)) Command {
	c := Command{Op: "alliance", Ref: r.g[i].ID, Mode: mode, Value: int(target), Trade: a.ID, RunID: a.Revision, Price: a.fee()}
	for _, fn := range options {
		fn(&c)
	}
	r.Command(r.p[i].ID, c)
	return c
}
func (r *leagueTrial) readTreaty(t *testing.T, i, kind int) *councilView {
	t.Helper()
	q := r.Details(r.p[i].ID, Command{Mode: "social", Origin: assemblySearch, Slot: kind})
	var reply struct{ Treaty json.RawMessage }
	if err := json.Unmarshal(q, &reply); err != nil {
		t.Fatal(err)
	}
	v := councilView{assemblyRecord: &assemblyRecord{}}
	if err := json.Unmarshal(reply.Treaty, &v); err != nil {
		t.Fatal(err)
	}
	return &v
}
func (r *leagueTrial) admit(t *testing.T, a *alliance, applicant int) {
	t.Helper()
	g := r.g[applicant]
	r.sendTreaty(applicant, a, "apply", 0, func(c *Command) { c.Note = "应用渠道" })
	i := slices.Index(r.g, r.hub.Network.Charters[a.Executor])
	r.sendTreaty(i, a, "accept", g.ID)
	if g.Petition != a.ID || a.Petitions[g.ID].Effective != *r.tm+accessionDelay || g.Alliance != 0 {
		t.Fatal("acceptance", g)
	}
}
func TestAllianceAccession(t *testing.T) {
	r := newLeagueTrial(t, 4)
	g, p := r.g[0], r.p[0]
	p.Institute.Points[unionCourse] = courseThreshold(unionCourse, 4)
	if r.establish(0) != nil || g.Bank != formationCost*2 {
		t.Fatal("unqualified registration")
	}
	p.Institute.Points[unionCourse] = courseThreshold(unionCourse, 5)
	g.Bank = formationCost - 1
	if r.establish(0) != nil {
		t.Fatal("incomplete funding")
	}
	g.Bank = formationCost + 20_000_000
	a := r.establish(0)
	if a == nil || g.Bank != 20_000_000 || a.Due != time.Date(2028, 2, 29, 9, 0, 0, 0, time.UTC).Unix() {
		t.Fatal("registration", a, g.Bank)
	}
	if a != r.establish(0) || g.Bank != 20_000_000 {
		t.Fatal("double registration")
	}
	b := r.establish(1)
	r.sendTreaty(2, b, "apply", 0)
	r.sendTreaty(2, a, "apply", 0)
	if r.g[2].Petition != b.ID {
		t.Fatal("missing acknowledgement of prior application")
	}
	r.sendTreaty(2, a, "apply", b.ID, func(c *Command) { c.Note = "<桥> & crew" })
	if len(b.Petitions) != 0 || len(a.Petitions) != 1 || r.g[2].Petition != a.ID {
		t.Fatal("replacement")
	}
	if v := r.readTreaty(t, 3, 2); len(v.Rows) != 0 || v.Petitions != 0 {
		t.Fatal("private applications leaked")
	}
	if v := r.readTreaty(t, 0, 2); len(v.Rows) != 1 || v.Rows[0].Offer.Note != "<桥> & crew" {
		t.Fatal("application text or rows", v)
	}
	r.sendTreaty(1, a, "accept", r.g[2].ID)
	if a.Petitions[r.g[2].ID].Effective != 0 {
		t.Fatal("foreign ratification")
	}
	r.sendTreaty(0, a, "decline", r.g[2].ID)
	if r.g[2].Petition != 0 {
		t.Fatal("denial")
	}
	r.admit(t, a, 2)
	r.sendTreaty(0, a, "revoke", r.g[2].ID)
	if r.g[2].Petition != 0 || len(a.Petitions) != 0 {
		t.Fatal("revocation")
	}
	r.admit(t, a, 2)
	*r.tm += accessionDelay - 1
	if ids, _ := r.ChatRoom(r.p[2].ID, "coalition"); len(ids) != 0 {
		t.Fatal("premature channel")
	}
	if page := r.readTreaty(t, 2, 0); page.Applicant.Offer.Effective != *r.tm+1 || page.ID != 0 {
		t.Fatal("bad timer")
	}
	freeze := r.Freeze()
	*r.tm++
	steps(r.World, 5)
	if r.g[2].Alliance != a.ID || r.g[2].Petition != 0 || len(a.Members) != 2 {
		t.Fatal("accession")
	}
	if ids, _ := r.ChatRoom(r.p[2].ID, "coalition"); len(ids) != 2 || !slices.Contains(ids, r.p[0].ID) {
		t.Fatal("channel members")
	}
	r.hub.Network.address(p.ID).Muted = []string{r.p[2].ID}
	if ids, _ := r.ChatRoom(r.p[2].ID, "coalition"); len(ids) != 1 {
		t.Fatal("blocked speaker")
	}
	_, shared := freeze()
	restore := New()
	rclock := justiceClock(restore)
	*rclock = *r.tm - 1
	if err := restore.Restore(shared, r.hub.names); err != nil {
		t.Fatal(err)
	}
	if restore.hub.Network.Charters[r.g[2].ID].Alliance != 0 {
		t.Fatal("checkpoint changed after freeze")
	}
	*rclock++
	steps(restore, 5)
	if restore.hub.Network.Charters[r.g[2].ID].Alliance != a.ID {
		t.Fatal("offline accession")
	}
	if err := r.hub.Network.validateAlliances(r.hub.Serial); err != nil {
		t.Fatal(err)
	}
}
func TestAllianceMandate(t *testing.T) {
	r := newLeagueTrial(t, 4)
	a := r.establish(0)
	r.admit(t, a, 1)
	r.admit(t, a, 2)
	r.sendTreaty(0, a, "debit", 1)
	*r.tm += accessionDelay
	steps(r.World, 5)
	r.sendTreaty(1, a, "endorse", r.g[1].ID)
	if a.Executor != r.g[0].ID || a.Auto == 0 {
		t.Fatal("minority")
	}
	r.sendTreaty(2, a, "endorse", r.g[1].ID)
	if a.Executor != r.g[1].ID || a.Auto != 0 {
		t.Fatal("succession inherited debit authority", a)
	}
	r.sendTreaty(0, a, "pay", 1)
	if a.PaidAt != 0 {
		t.Fatal("former executor charged")
	}
	r.sendTreaty(1, a, "standing", r.g[3].ID, func(c *Command) { c.Slot = -2 })
	if n, ok := r.hub.Network.stance(r.g[2], r.g[3]); !ok || n != -2 {
		t.Fatal("relation")
	}
	r.sendTreaty(1, a, "standing", r.g[3].ID)
	if n, ok := r.hub.Network.stance(r.g[2], r.g[3]); !ok || n != 0 {
		t.Fatal("neutral")
	}
	r.sendTreaty(1, a, "forget", r.g[3].ID)
	if _, ok := r.hub.Network.stance(r.g[2], r.g[3]); ok {
		t.Fatal("contact removal")
	}
	r.sendTreaty(1, a, "expel", r.g[2].ID)
	if r.g[2].Alliance != 0 || a.Executor != r.g[1].ID {
		t.Fatal("incumbent tie")
	}
	r.sendTreaty(1, a, "leave", r.g[1].ID)
	if a.Executor != r.g[0].ID || len(a.Members) != 1 {
		t.Fatal("failed succession")
	}
	r.admit(t, a, 3)
	r.sendTreaty(0, a, "leave", r.g[0].ID)
	if r.g[3].Petition != 0 || a.Closing != serviceDay(*r.tm) {
		t.Fatal("empty alliance")
	}
	*r.tm = a.Closing
	steps(r.World, 5)
	if r.hub.Network.Alliances[a.ID] != nil {
		t.Fatal("shell after maintenance")
	}
}
func TestAllianceInvoice(t *testing.T) {
	r := newLeagueTrial(t, 3)
	a := r.establish(0)
	r.admit(t, a, 1)
	*r.tm += accessionDelay
	steps(r.World, 5)
	g := r.g[0]
	before := g.Bank
	c := r.sendTreaty(0, a, "pay", 1)
	r.Command(r.p[0].ID, c)
	if g.Bank != before-duesPerCharter || a.PaidAt != *r.tm {
		t.Fatal("duplicate settlement")
	}
	r.sendTreaty(0, a, "debit", 1)
	*r.tm = a.Due
	steps(r.World, 5)
	if a.fee() != 2*duesPerCharter || a.Cycle != 2 || a.PaidAt != 0 || a.Due != time.Date(2028, 3, 31, 9, 0, 0, 0, time.UTC).Unix() {
		t.Fatal("membership billing", a)
	}
	*r.tm = a.Due
	steps(r.World, 5)
	if g.Bank != before-3*duesPerCharter || a.Cycle != 3 {
		t.Fatal("autopay", g.Bank)
	}
	g.Bank = 0
	*r.tm = a.Due
	steps(r.World, 5)
	if a.Closing != serviceDay(*r.tm) {
		t.Fatal("arrears cutoff")
	}
	g.Bank = 2 * duesPerCharter
	*r.tm = a.Closing - 1
	r.sendTreaty(0, a, "pay", 3)
	if a.Closing != 0 || g.Bank != 0 || a.Cycle != 4 {
		t.Fatal("manual cure", a)
	}
	b := r.establish(2)
	r.sendTreaty(2, b, "standing", a.ID, func(c *Command) { c.Slot = 1 })
	_, shared := r.Checkpoint()
	other := New()
	clock := justiceClock(other)
	*clock = serviceDay(a.Due)
	if err := other.Restore(shared, maps.Clone(r.hub.names)); err != nil {
		t.Fatal(err)
	}
	if other.hub.Network.Alliances[a.ID] != nil || other.hub.Network.Charters[g.ID].Alliance != 0 {
		t.Fatal("arrears did not dissolve")
	}
	if !strings.Contains(other.hub.Network.Charters[g.ID].Records[len(g.Records)].Label, "解散") {
		t.Fatal("missing notice")
	}
	if after := other.hub.Network.Alliances[b.ID]; after != nil && len(after.Relations) != 0 {
		t.Fatal("orphaned contact")
	}
}

func allianceChart(t *testing.T, w *World, tm *int64, path string, ids []string, scene string) {
	t.Helper()
	*tm = time.Now().Unix() - 3*86400
	if scene == "late" {
		*tm = time.Now().UTC().AddDate(0, -1, 0).Unix() - 300
	}
	names := []string{"逐潮联运", "鹭湾造船社", "蓝梭仓储", "晚星商队"}
	tags := []string{"TIDE", "HERON", "BLUE", "VESP"}
	r := &leagueTrial{World: w, tm: tm}
	for i, id := range append(ids, "uc"+strings.Repeat("3", 15), "ud"+strings.Repeat("4", 15)) {
		p := slotPilot(t, w, id, 0, 0)
		g := found(t, w, p, tags[i])
		g.Name = names[i]
		g.Records[0].Label = "军团成立"
		g.Bank = 2_500_000_000
		for _, k := range managerCourses[:3] {
			p.Institute.Injected[k] = true
			p.Institute.Points[k] = courseThreshold(k, 5)
		}
		r.p = append(r.p, p)
		r.g = append(r.g, g)
	}
	switch scene {
	case "register":
	case "chamber", "late", "waiting":
		a := r.establish(0)
		a.Name = "白鹿航务协约"
		a.About = "守望白鹿径两座跃桥，统一外环补给和联运时刻。"
		if scene == "waiting" {
			*tm = time.Now().Unix() - accessionDelay + 20
		}
		r.admit(t, a, 1)
		if scene != "waiting" {
			r.admit(t, a, 2)
			*tm += accessionDelay
			steps(w, 5)
			r.sendTreaty(3, a, "apply", 0, func(c *Command) { c.Note = "晚星商队申请承担下一期冰矿和燃料补给。" })
		}
	default:
		t.Fatal("unknown fixture", scene)
	}
	saveChartFixture(t, w, path, r.p...)
}

func TestAllianceOfficeChecks(t *testing.T) {
	r := newLeagueTrial(t, 5)
	a := r.establish(0)
	b := r.establish(1)
	r.admit(t, b, 2)
	*r.tm += accessionDelay
	steps(r.World, 5)
	// Diplomatic permissions are scoped to the executor. A deliberate neutral
	// entry for one corporation overrides the rest of its alliance.
	r.sendTreaty(0, a, "standing", b.ID, func(c *Command) { c.Slot = -2 })
	if v, ok := r.hub.Network.stance(r.g[0], r.g[2]); !ok || v != -2 {
		t.Fatal("missing alliance standing")
	}
	r.sendTreaty(0, a, "standing", r.g[2].ID)
	if v, ok := r.hub.Network.stance(r.g[0], r.g[2]); !ok || v != 0 {
		t.Fatal("neutral override")
	}
	member := join(t, r.World, "rookie", 1)
	deputy := join(t, r.World, "director", 1)
	r.affiliate(r.g[0], member.ID, 1)
	r.affiliate(r.g[0], deputy.ID, 2)
	r.admit(t, a, 3)
	r.sendTreaty(4, a, "apply", 0)
	buyer := Command{Op: "alliance", Mode: "pay", Ref: r.g[0].ID, Trade: a.ID, RunID: a.Revision, Price: a.fee(), Value: 1}
	for _, p := range []*pilot{member, deputy, r.p[4]} {
		r.Command(p.ID, buyer)
		if a.PaidAt != 0 {
			t.Fatal("member debit", p.ID)
		}
	}
	r.Command(member.ID, Command{Op: "alliance", Mode: "accept", Ref: r.g[0].ID, Value: int(r.g[4].ID), Trade: a.ID, RunID: a.Revision})
	if a.Petitions[r.g[4].ID].Effective != 0 {
		t.Fatal("unauthorized promotion")
	}
	old := r.hub.frozen()
	if err := old.Network.validateAlliances(old.Serial); err != nil {
		t.Fatal(err)
	}
	for i, alter := range []func(*alliance){
		func(x *alliance) { x.Auto = r.g[2].ID },
		func(x *alliance) { x.Billed = -1 },
		func(x *alliance) { x.Due++ },
		func(x *alliance) { x.Closing = 1 },
		func(x *alliance) { x.PaidAt = x.Due },
		func(x *alliance) { x.Executor = r.g[1].ID },
		func(x *alliance) { x.Relations[9999999] = 1 },
		func(x *alliance) { delete(x.Members, r.g[0].ID) },
		func(x *alliance) { v := x.Petitions[r.g[3].ID]; v.Effective--; x.Petitions[r.g[3].ID] = v },
	} {
		bad := r.hub.frozen()
		alter(bad.Network.Alliances[a.ID])
		if bad.Network.validateAlliances(bad.Serial) == nil {
			t.Fatal("accepted corrupt council record", i)
		}
	}
	if err := old.Network.validateAlliances(old.Serial); err != nil {
		t.Fatal("previous snapshot modified")
	}
	r.sendTreaty(0, a, "about", 0, func(c *Command) { c.Note = "换届前" })
	r.Command(r.p[0].ID, buyer)
	if a.PaidAt != 0 {
		t.Fatal("outdated confirmation")
	}
}
func TestAllianceRecoveryOverMonths(t *testing.T) {
	r := newLeagueTrial(t, 1)
	a := r.establish(0)
	r.sendTreaty(0, a, "debit", 1)
	_, shared := r.Checkpoint()
	w := New()
	tm := justiceClock(w)
	*tm = billDate(a.Founded, 13)
	if err := w.Restore(shared, r.hub.names); err != nil {
		t.Fatal(err)
	}
	g := w.hub.Network.Charters[r.g[0].ID]
	x := w.hub.Network.Alliances[a.ID]
	if x == nil || g.Bank != formationCost-13*duesPerCharter || x.Cycle != 14 || x.Due != time.Date(2029, 3, 31, 9, 0, 0, 0, time.UTC).Unix() {
		t.Fatal("missed calendar invoice", g.Bank, x)
	}
	steps(w, 10)
	if x.Cycle != 14 || g.Bank != formationCost-13*duesPerCharter {
		t.Fatal("duplicate charge after restart")
	}
}
