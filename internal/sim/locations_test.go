package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"sync"
	"testing"
)

func pinCommand(t *testing.T, w *World, p *pilot, mode string, r locationRequest, ok bool) pinLedger {
	t.Helper()
	c := Command{Op: "locations", Mode: mode, Pins: &r, Origin: p.sector + 1, Item: p.grid.info.Orbit}
	if mode == "favourite" && len(p.Markers) > 0 {
		m := p.Markers[0]
		c.X, c.Y, c.Z, c.Slot, c.Origin, c.Note = m.X, m.Y, m.Z, m.Orbit, m.ID+1, m.Name
	}
	var raw []byte
	if mode == "" {
		c.Op, c.Mode = "brief", "locations"
		raw = w.Details(p.ID, c)
	} else {
		raw = w.Command(p.ID, c)
	}
	var v pinLedger
	if json.Unmarshal(raw, &v) != nil || v.Type != "locations" || ok != (v.Problem == "") || ok && v.Done != mode {
		t.Fatalf("%s %s want %v: %q %+v", p.ID, mode, ok, v.Problem, r)
	}
	return v
}
func markCmd(p *pilot, folder int64, v locationEntry) Command {
	m := v.Point
	return Command{Op: "returnMark", Pins: &locationRequest{Folder: folder, Ref: v.Ref}, Note: m.Name, Slot: m.Orbit, Item: p.grid.info.Orbit, Origin: m.ID + 1, X: m.X, Y: m.Y, Z: m.Z}
}
func TestLocationWormhole(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := launchSurvey(t, w, "scout", 0)
	b := launchSurvey(t, w, "porter", 0)
	c := launchSurvey(t, w, "rook", 0)
	sounding(t, w, a, Command{}, true)
	tunnel := w.hub.Tunnels[0]
	id := tunnel.ID
	tuneSurvey(t, w, a, now, tagFor(id, 0))
	sounding(t, w, a, Command{Mode: "warp", Target: tagFor(id, 0)}, true)
	finishReach(t, w, a, tunnel.Ends[0].Way)
	standAt(a, 4)
	made := pinCommand(t, w, a, "create", locationRequest{Name: "白夜航线", Shared: true}, true)
	f := made.Selected
	set := func() locationRequest { return locationRequest{Folder: f, Revision: w.hub.Folders[f].Rev} }
	r := set()
	r.Owner = b.ID
	r.Level = viewMarks
	pinCommand(t, w, a, "grant", r, true)
	pinCommand(t, w, b, "grant", r, false)
	if v := pinCommand(t, w, b, "", set(), true); len(v.Folders) > 0 {
		t.Fatal("unsolicited subscription")
	}
	pinCommand(t, w, b, "connect", set(), true)
	pinCommand(t, w, c, "connect", set(), false)
	r = set()
	r.Name = "远岸 01"
	r.TTL = 3 * 3600
	v := pinCommand(t, w, a, "here", r, true)
	e := v.Entries[0]
	if e.Until != *now+10800 || e.Point.X != a.ship.X || e.Point.Orbit != a.grid.info.Orbit || v.Default != 10800 {
		t.Fatal(e)
	}
	if len(pinCommand(t, w, b, "", set(), true).Entries) != 1 || len(pinCommand(t, w, c, "", set(), true).Entries) != 0 {
		t.Fatal("visibility")
	}
	trial := markCmd(b, f, e)
	*now += 119
	w.Command(b.ID, trial)
	if b.crossing() || b.Action == "spool" || b.flightMark(trial) != nil {
		t.Fatal("early")
	}
	*now++
	if b.flightMark(trial) == nil || c.flightMark(trial) != nil {
		t.Fatal("delay")
	}
	fake := trial
	fake.X++
	if b.flightMark(fake) != nil {
		t.Fatal("redirected")
	}
	w.Command(b.ID, trial)
	if !b.crossing() && b.Action != "spool" {
		t.Fatal("shared inbound", b.Action, b.notices)
	}
	// Rights can change during an already-accepted warp. The location of
	// that flight remains a snapshot, never a live pointer to another pilot.
	revoke := set()
	revoke.Owner = b.ID
	pinCommand(t, w, a, "grant", revoke, true)
	if b.flightMark(trial) != nil || len(pinCommand(t, w, b, "", set(), true).Entries) != 0 {
		t.Fatal("revoked")
	}
	finishReach(t, w, b, tunnel.Ends[0].Way)
	if b.grid != a.grid || len(b.Markers) != 0 || len(b.Readings) > 0 {
		t.Fatal("false scan progress")
	}
	standAt(b, 4)
	sounding(t, w, b, Command{Mode: "through", Ref: id}, true)
	if b.grid.realm() != tunnel.Ends[1].Realm {
		t.Fatal("wrong system")
	}
	grant := set()
	grant.Owner = b.ID
	grant.Level = addMarks
	pinCommand(t, w, a, "grant", grant, true)
	r = set()
	r.Name = "回程"
	r.TTL = 2 * 86400
	back := pinCommand(t, w, b, "here", r, true).Entries[0]
	*now += 120
	if back.Point.Orbit != tunnel.Ends[1].Way || back.Author != b.ID {
		t.Fatal(back)
	}
	attempt := markCmd(a, f, back)
	w.Command(a.ID, attempt)
	if a.Action == "spool" || a.crossing() {
		t.Fatal("warp bypasses wormhole")
	}
	other := set()
	other.Ref = e.Ref
	pinCommand(t, w, b, "remove", other, false)
	w = deckReload(t, w)
	a = w.registry[a.ID]
	b = w.registry[b.ID]
	*now = e.Until
	if a.flightMark(trial) != nil || len(pinCommand(t, w, a, "", set(), true).Entries) != 1 {
		t.Fatal("expiry")
	}
	r = set()
	r.Ref = back.Ref
	pinCommand(t, w, b, "keep", r, true)
	*now += 2 * 86400
	if len(pinCommand(t, w, a, "", set(), true).Entries) != 1 {
		t.Fatal("keep")
	}
	if sounding(t, w, b, Command{}, true).Hole != nil {
		t.Fatal("expired hole still live")
	}
	sounding(t, w, b, Command{Mode: "through", Ref: id}, false)
	deckReload(t, w)
}

func TestLocationLimits(t *testing.T) {
	w := New()
	justiceClock(w)
	a := launchSurvey(t, w, "cartographer", 0)
	for j := 0; j < 31; j++ {
		v := pinCommand(t, w, a, "create", locationRequest{Name: fmt.Sprintf("航道%d", j), Shared: j%2 == 0}, j < 30)
		if j >= 10 && (v.Personal != 5 || v.Shared != 3) {
			t.Fatal(v.Personal, v.Shared)
		}
	}
	v := pinCommand(t, w, a, "", locationRequest{}, true)
	off, on := v.Folders[15].ID, v.Folders[1].ID
	pinCommand(t, w, a, "online", locationRequest{Folder: off}, false)
	pinCommand(t, w, a, "offline", locationRequest{Folder: on}, true)
	pinCommand(t, w, a, "online", locationRequest{Folder: off}, true)
	frozen := w.hub.frozen()
	before, _ := json.Marshal(frozen)
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for i := 0; i < 30; i++ {
			data, _ := json.Marshal(frozen)
			if !bytes.Equal(before, data) {
				t.Error("mutable checkpoint")
				return
			}
		}
	}()
	for n := 0; n < 42; n++ {
		pinCommand(t, w, a, "here", locationRequest{Folder: off, Revision: int64(n + 1), Name: fmt.Sprintf("深空%d", n)}, true)
	}
	wg.Wait()
	section := pinCommand(t, w, a, "", locationRequest{Folder: off, Page: 1, Query: "深空"}, true)
	if section.Total != 42 || len(section.Entries) != 6 || section.Entries[5].Point.Name != "深空0" {
		t.Fatal("paged search")
	}
	deckReload(t, w)
}

func TestLocationCapacity(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := launchSurvey(t, w, "ceiling", 0)
	for _, shared := range []bool{false, true} {
		id := pinCommand(t, w, a, "create", locationRequest{Name: "远航", Shared: shared}, true).Selected
		cap := 3000
		if shared {
			cap = 500
		}
		folder := w.hub.Folders[id]
		for j := 0; j < cap-1; j++ {
			until := int64(0)
			if j == 0 {
				until = *now + 10800
			}
			folder.Entries = append(folder.Entries, locationEntry{Ref: w.hub.next(), At: *now, Until: until, Author: a.ID, Point: bookmark{Name: fmt.Sprintf("海峡%d", j)}})
		}
		r := locationRequest{Folder: id, Name: "最终星标", Revision: folder.Rev}
		if out := pinCommand(t, w, a, "here", r, true); out.Total != cap || len(out.Entries) != locationPage {
			t.Fatal(out.Total)
		}
		r.Revision++
		pinCommand(t, w, a, "here", r, false)
		*now += 10800
		if out := pinCommand(t, w, a, "here", r, true); out.Total != cap {
			t.Fatal(out.Total)
		}
	}
	deckReload(t, w)
}

func TestLocationAuthority(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "guide", 0, 0)
	b := slotPilot(t, w, "member", 0, 0)
	g := found(t, w, a, "SKY")
	w.Command(b.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	w.Command(a.ID, Command{Op: "guild", Mode: "approve", Target: b.ID, Ref: g.ID})
	f := pinCommand(t, w, a, "create", locationRequest{Name: "地平线", Shared: true}, true).Selected
	own := pinCommand(t, w, b, "create", locationRequest{Name: "私人"}, true).Selected
	pinCommand(t, w, b, "connect", locationRequest{Folder: f}, false)
	role := func(k int) {
		pinCommand(t, w, a, "grant", locationRequest{Folder: f, Revision: w.hub.Folders[f].Rev, Guild: true, Ref: g.ID, Level: k}, true)
	}
	role(addMarks)
	pinCommand(t, w, b, "connect", locationRequest{Folder: f}, true)
	w.Command(b.ID, Command{Op: "undock"})
	w.Command(b.ID, Command{Op: "bookmark", Mode: "add", Note: "稜镜"})
	if len(b.Markers) == 0 {
		t.Fatal("favourite")
	}
	pinCommand(t, w, b, "section", locationRequest{Folder: f, Revision: 2, Name: "出口"}, false)
	r := pinCommand(t, w, a, "section", locationRequest{Folder: f, Revision: 2, Name: "出口", TTL: 10800}, true)
	sub := r.Sections[0].ID
	pinCommand(t, w, a, "section", locationRequest{Folder: f, Revision: 3, Group: sub, Name: "禁止嵌套"}, false)
	added := pinCommand(t, w, b, "favourite", locationRequest{Folder: f, Revision: 3, Group: sub, TTL: 172800, Memo: "内环"}, true)
	field := added.Entries[0]
	if field.Point != b.Markers[0] || field.Author != b.ID || added.Sections[0].Default != 172800 || added.Default != 0 {
		t.Fatal("import")
	}
	pinCommand(t, w, b, "here", locationRequest{Folder: f, Revision: 3, Name: "过期写入"}, false)
	copy := locationRequest{Folder: own, From: f, Ref: field.Ref, Revision: 1}
	pinCommand(t, w, b, "copy", copy, false)
	*now += 120
	role(viewMarks)
	pinCommand(t, w, b, "copy", copy, false)
	pinCommand(t, w, b, "edit", locationRequest{Folder: f, Revision: 5, Name: "错", Ref: field.Ref}, false)
	role(manageMarks)
	copied := pinCommand(t, w, b, "copy", copy, true)
	if copied.Entries[0].Description != "内环" || copied.Entries[0].Group != 0 || copied.Entries[0].Point != field.Point {
		t.Fatal("copy")
	}
	pinCommand(t, w, b, "grant", locationRequest{Folder: f, Revision: 6, Owner: b.ID, Level: adminMarks}, false)
	pinCommand(t, w, b, "flatten", locationRequest{Folder: f, Revision: 6, Group: sub}, true)
	if w.hub.Folders[f].Entries[0].Group != 0 {
		t.Fatal("flatten")
	}
	edited := pinCommand(t, w, b, "edit", locationRequest{Folder: f, Revision: 7, Ref: field.Ref, Name: "西归"}, true)
	if edited.Entries[0].Until != field.Until || edited.Entries[0].Point.Name != "西归" {
		t.Fatal("retime")
	}
	w.Command(b.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if h := w.hub.level(w.hub.Folders[f], b.ID); h != 0 || b.flightMark(markCmd(b, f, field)) != nil {
		t.Fatal("role survived resignation", h)
	}
	if !bytes.Contains(w.Details(b.ID, Command{Mode: "locations", Pins: &locationRequest{Folder: own}}), []byte("内环")) {
		t.Fatal("personal copy lost")
	}
	pinCommand(t, w, a, "delete", locationRequest{Folder: f, Revision: 8, Name: "地平线"}, true)
	if _, ok := w.hub.Readers[b.ID][f]; ok || len(w.hub.Folders) != 1 {
		t.Fatal("subscription cleanup")
	}
	deckReload(t, w)
}

func TestLocationShortcuts(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "bosun", 0)
	f := pinCommand(t, w, p, "create", locationRequest{Name: "客舟", Shared: true}, true).Selected
	for j := 0; j < 54; j++ {
		pinCommand(t, w, p, "here", locationRequest{Folder: f, Revision: int64(j + 1), Name: fmt.Sprintf("航点%d", j), TTL: 10800}, true)
	}
	quick := func(n int) {
		t.Helper()
		var r localResponse
		if json.Unmarshal(w.Details(p.ID, Command{Mode: "shortList"}), &r) != nil || r.Type != "shortList" || r.Total != n || len(r.Marks) != min(n, 48) {
			t.Fatal("shortlist", len(r.Marks), r.Total, n)
		}
		for i, m := range r.Marks {
			if m.Point.Name != fmt.Sprintf("航点%d", 53-i) || m.Folder != f || m.Point.ID != 0 {
				t.Fatal(i, m)
			}
		}
	}
	quick(0)
	*now += 120
	quick(54)
	pinCommand(t, w, p, "offline", locationRequest{Folder: f}, true)
	quick(0)
	pinCommand(t, w, p, "online", locationRequest{Folder: f}, true)
	quick(54)
	*now += 10800
	quick(0)
}

func TestLocationFilteredReceipt(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "filter-receipt", 0)
	base := locationRequest{Name: "标记", Query: "找不到的名称", Sub: 91, Local: true, Page: 5, Seq: 31}
	v := pinCommand(t, w, p, "create", base, true)
	if !v.Reset || v.Seq != 31 || v.Page != 0 || v.Selected == 0 {
		t.Fatal("missing directory receipt", v)
	}
	base.Folder, base.Revision, base.Seq = v.Selected, w.hub.Folders[v.Selected].Rev, 32
	saved := pinCommand(t, w, p, "here", base, true)
	if !saved.Reset || saved.Seq != 32 || saved.Page != 0 || len(saved.Entries) != 1 || saved.Last != saved.Entries[0].Ref {
		t.Fatal("point hidden by former filters", saved)
	}
	// Failed edits keep the pilot's previous query. The caller's object
	// must continue to request the filtered view when reused.
	if rejected := pinCommand(t, w, p, "here", base, false); rejected.Reset || rejected.Total != 0 {
		t.Fatal("stale revision cleared query", rejected)
	}
	if filtered := pinCommand(t, w, p, "", base, true); filtered.Reset || filtered.Total != 0 {
		t.Fatal("read lost filter", filtered)
	}
}
