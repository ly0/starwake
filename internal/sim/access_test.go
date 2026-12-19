package sim

import (
	"encoding/json"
	"fmt"
	"maps"
	"strings"
	"testing"
)

type permitBench struct {
	t *testing.T
	w *World
	p *pilot
	l *accessList
	f *facilityProfile
}

func newPassDesk(t *testing.T, w *World, p *pilot) *permitBench {
	t.Helper()
	d := &permitBench{t: t, w: w, p: p}
	d.send(Command{Mode: "createList", Note: "港区合作方"})
	d.l = w.hub.Permits.Lists[w.hub.Serial]
	d.send(Command{Mode: "createProfile", Note: "合作航站", Slot: 1})
	d.f = w.hub.Permits.Profiles[w.hub.Serial]
	if d.f == nil || d.l == nil {
		t.Fatal("new permissions")
	}
	return d
}
func (d *permitBench) send(c Command) {
	c.Op = "access"
	if g := d.w.hub.Network.member(d.p.ID); g != nil {
		c.Trade = g.ID
	}
	if d.f != nil {
		c.Ref = d.f.ID
		c.RunID = d.f.Revision
	}
	if strings.HasPrefix(c.Mode, "list") {
		c.Ref = d.l.ID
		c.RunID = d.l.Revision
	}
	d.w.Command(d.p.ID, c)
}
func (d *permitBench) member(key string, v int) {
	d.t.Helper()
	d.send(Command{Mode: "listRole", Target: key, Slot: v})
	if d.l.Entries[key] != v {
		d.t.Fatal("member", key, d.l.Entries)
	}
}
func (d *permitBench) grant(service string, rate int) {
	d.t.Helper()
	d.send(Command{Mode: "serviceAdd", Target: service, Value: int(d.l.ID), Item: int(d.l.Revision), Price: rate})
	if x, ok := d.f.Services[service][d.l.ID]; !ok || x != rate {
		d.t.Fatal("grant", service, d.f.Services)
	}
}
func (d *permitBench) view(id string, slot int, ref int64, who string) *permissionsPanel {
	d.t.Helper()
	raw := d.w.Details(id, Command{Mode: "social", Origin: permissionSearch, Slot: slot, Target: who, Ref: ref})
	var v struct{ Permits *permissionsPanel }
	if err := json.Unmarshal(raw, &v); err != nil || v.Permits == nil {
		d.t.Fatal(err, string(raw))
	}
	return v.Permits
}
func TestAccessInheritanceAndDelegation(t *testing.T) {
	s := newLeagueTrial(t, 3)
	a := s.establish(0)
	s.admit(t, a, 1)
	d := newPassDesk(t, s.World, s.p[0])
	p := s.p[1].ID
	k := pilotKey(p)
	org := organizationKey(s.g[1].ID)
	d.member("*", 1)
	d.member(organizationKey(a.ID), -1)
	d.grant("dock", 0)
	d.grant("forge", 237)
	decide := func(key string, open bool, rate int) {
		t.Helper()
		y := d.f.decide(&s.hub, p, key)
		if y.Granted != open || y.Basis != rate {
			t.Fatal(key, y, open, rate)
		}
	}
	decide("dock", true, 0) // Pending participants have no alliance identity yet.
	*s.tm += accessionDelay
	s.settleAlliances(*s.tm)
	decide("dock", false, 0)
	d.member(org, 1)
	decide("dock", true, 0)
	decide("forge", true, 237)
	d.member(k, -1)
	decide("dock", false, 0)
	other := d.l
	d.send(Command{Mode: "createList", Note: "船厂技师"})
	d.l = s.hub.Permits.Lists[s.hub.Serial]
	d.member(k, 1)
	d.grant("forge", 521)
	decide("forge", true, 521)
	decide("dock", false, 0)
	d.l = other
	d.member(k, 0)
	decide("forge", true, 237)
	d.member(k, 2)
	f := d.view(p, 1, d.l.ID, "")
	if len(f.Entries) != 5 || f.Selected == nil || f.Selected.Rank != 2 || len(f.Profiles) != 0 {
		t.Fatalf("delegated manager %d %v", len(f.Entries), f.Selected)
	}
	spy := s.p[2].ID
	unseen := d.view(spy, 1, d.l.ID, "")
	if unseen.Selected != nil || len(unseen.Entries) > 0 || len(unseen.Lists) > 0 {
		t.Fatal("exposed private ACL")
	}
	v := d.view(d.p.ID, 6, d.f.ID, p)
	if v.Pilot != p || len(v.Services) != len(permitServices) || !v.Services[0].Result.Granted {
		t.Fatal("preview")
	}
	officer := d.p
	d.p = s.p[1]
	before := d.l.Revision
	for _, x := range []Command{
		{Mode: "listRole", Target: pilotKey(officer.ID), Slot: -1},
		{Mode: "listRole", Target: pilotKey(spy), Slot: 3},
		{Mode: "listName", Note: "越权"},
		{Mode: "listDelete"},
		{Mode: "serviceRemove", Target: "forge", Value: int(d.l.ID)},
	} {
		d.send(x)
	}
	if d.l.Revision != before || d.f.Services["forge"][d.l.ID] != 237 {
		t.Fatal("privilege escalation")
	}
	d.member(pilotKey(spy), -1)
	d.p = officer
	d.send(Command{Mode: "listRole", Target: pilotKey(officer.ID), Slot: 2})
	if d.l.Entries[pilotKey(officer.ID)] != 3 {
		t.Fatal("last admin removed")
	}
	d.send(Command{Mode: "listDelete"})
	if s.hub.Permits.Lists[d.l.ID] == nil {
		t.Fatal("in-use list deleted")
	}
	snapshot := s.hub.frozen()
	before = d.l.Revision
	d.member(k, 0)
	d.grant("forge", 975)
	s.Command(officer.ID, Command{Op: "access", Mode: "listRole", Ref: d.l.ID, RunID: before, Target: k, Slot: 1})
	if d.l.Entries[k] != 0 || snapshot.Permits.Lists[d.l.ID].Entries[k] != 2 || snapshot.Permits.Profiles[d.f.ID].Services["forge"][d.l.ID] != 237 {
		t.Fatal("stale writes or shallow snapshot")
	}
	decide("forge", true, 521)
	if err := snapshot.validatePermissions(s.hub.names); err != nil {
		t.Fatal(err)
	}
	d.member(org, 0)
	decide("dock", false, 0)
	s.sendTreaty(1, a, "leave", s.g[1].ID)
	decide("dock", true, 0)
	s.hub.removeAffiliation(a.ID, *s.tm)
	if d.l.Entries[organizationKey(a.ID)] != 0 {
		t.Fatal("removed organization")
	}
}
func TestAccessProfileMarketContract(t *testing.T) {
	w, p, _, x := tradingBase(t)
	buyer := slotPilot(t, w, "otheragent", 0, 0)
	d := newPassDesk(t, w, p)
	h := &w.hub
	g := h.Network.member(p.ID)
	d.member(pilotKey(buyer.ID), 1)
	d.grant("exchange", 650) // Seller also administers that list. Corporation offer wins.
	d.send(Command{Mode: "serviceAdd", Target: "exchange", Price: 375})
	d.send(Command{Mode: "assign", Parts: [][2]int{{int(x.ID), 0}, {33, 42}}})
	if h.Yards[x.ID].Profile != 0 {
		t.Fatal("mixed assignment applied")
	}
	d.send(Command{Mode: "assign", Parts: [][2]int{{int(x.ID), 0}}})
	x = h.Yards[x.ID]
	if x.Profile != d.f.ID || x.allows(h, buyer.ID) || !x.permitted(h, buyer.ID, "exchange") || x.permitted(h, buyer.ID, "store") {
		t.Fatal("assignment")
	}
	if x.workBasis(&workTx{h: h, p: p}, "exchange") != 375 {
		t.Fatal("seller fee")
	}
	d.send(Command{Mode: "profileDelete"})
	if h.Permits.Profiles[d.f.ID] == nil {
		t.Fatal("active profile lost")
	}
	const sku = 6606
	acquire(t, w, p, sku, 20)
	doDeck(t, w, p, sku, workRequest{Action: "yardKeep", Count: 20, Ticket: x.ID})
	offer := workRequest{Action: "yardList", Count: 14, Ticket: x.ID, Price: 1234, Days: 1}
	cmd, _ := deckPreview(t, w, p, sku, offer)
	d.send(Command{Mode: "serviceAdd", Target: "exchange", Price: 425})
	badDeck(t, w, p, cmd)
	doDeck(t, w, p, sku, offer)
	ask := h.Yards[x.ID].Stalls[0]
	if ask.PostedFee != 426 {
		t.Fatal("wrong contract fee", ask)
	}
	d.send(Command{Mode: "serviceAdd", Target: "exchange", Price: 970})
	r := workRequest{Action: "yardDeal", Count: 4, Ticket: x.ID, Node: int(ask.Ref), Price: 1234}
	quote, _ := deckPreview(t, w, buyer, sku, r)
	d.member(pilotKey(buyer.ID), -1)
	badDeck(t, w, buyer, quote)
	denyDeck(t, w, buyer, sku, r)
	d.member(pilotKey(buyer.ID), 1)
	before := g.Bank
	doDeck(t, w, buyer, sku, r)
	if got := g.Bank - before; got != 209 || h.Markets.Investors[p.ID].clearing() != 4936-209 {
		t.Fatal("seller rate at placement", got)
	}
	d.member(pilotKey(buyer.ID), -1)
	denyDeck(t, w, buyer, sku, workRequest{Action: "yardKeep", Count: 1, Ticket: x.ID})
	doDeck(t, w, buyer, sku, workRequest{Action: "yardTake", Count: 4, Ticket: x.ID})
	y := deckReload(t, w)
	zz := y.hub.Yards[x.ID]
	if zz.Profile != d.f.ID || zz.Stalls[0].PostedFee != 426 || zz.permitted(&y.hub, buyer.ID, "exchange") {
		t.Fatal("reload")
	}
	d.send(Command{Mode: "detach", Parts: [][2]int{{int(x.ID), int(d.f.ID)}}})
	if h.Yards[x.ID].Profile != 0 || !h.Yards[x.ID].allows(h, buyer.ID) || h.Yards[x.ID].Fee != 8 {
		t.Fatal("lost independent rules")
	}
}
func TestAccessCorruptLedger(t *testing.T) {
	s := newLeagueTrial(t, 2)
	d := newPassDesk(t, s.World, s.p[0])
	d.grant("yard", 10)
	valid := s.hub.frozen()
	for i, mutate := range []func(*accessList, *facilityProfile){
		func(l *accessList, f *facilityProfile) { l.Entries["*"] = -1 },
		func(l *accessList, f *facilityProfile) { l.Entries["o/bad"] = 1 },
		func(l *accessList, f *facilityProfile) { l.Entries["p/unknown"] = 1 },
		func(l *accessList, f *facilityProfile) { l.Entries[pilotKey(d.p.ID)] = 1 },
		func(l *accessList, f *facilityProfile) { f.Services["dock"][0] = 3 },
		func(l *accessList, f *facilityProfile) { f.Services["yard"][l.ID] = 10001 },
		func(l *accessList, f *facilityProfile) { f.Services["yard"][-1] = 1 },
		func(l *accessList, f *facilityProfile) { f.Services["gifts"] = maps.Clone(f.Services["yard"]) },
		func(l *accessList, f *facilityProfile) { f.Corporation = 0 },
	} {
		b := s.hub.frozen()
		mutate(b.Permits.Lists[d.l.ID], b.Permits.Profiles[d.f.ID])
		if err := b.validatePermissions(s.hub.names); err == nil {
			t.Fatal("corrupt ledger", i)
		}
	}
	if err := valid.validatePermissions(s.hub.names); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 117; i++ {
		d.send(Command{Mode: "listAbout", Note: fmt.Sprintf("说明 %d", i)})
	}
	if len(d.l.Log) != 96 || d.l.Log[95].Detail != "更新名单说明" {
		t.Fatal("revision log")
	}
}
