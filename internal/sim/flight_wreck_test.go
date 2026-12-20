package sim

import (
	"bytes"
	"encoding/json"
	"maps"
	"slices"
	"sync"
	"testing"
)

func lossSetup(t *testing.T, sys, ship int) (*World, *pilot, *pilot, *pilot, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "clematis", sys, 0)
	b := slotPilot(t, w, "lark", sys, 0)
	c := slotPilot(t, w, "aerial", sys, 0)
	if ship > 0 {
		a.deliverHull(ship)
		w.Command(a.ID, Command{Op: "board", Item: ship})
		if a.Active != ship {
			t.Fatal("boarding", a.Active, a.notices)
		}
	}
	for i, p := range []*pilot{a, b, c} {
		w.Command(p.ID, Command{Op: "undock"})
		if p.Docked {
			t.Fatal("undock")
		}
		p.uncover()
		p.ship.X, p.ship.Y, p.ship.Z = 54+float64(i), 34, -9
		p.stop()
	}
	a.Cargo = 17
	a.adjust(ice, 11)
	return w, a, b, c, now
}
func lossTarget(t *testing.T, w *World, a, b *pilot) *site {
	t.Helper()
	z := a.grid
	pos := a.position()
	if !z.hitPilot(a, 10000000, &b.ship) || !a.inCapsule() || b.Cargo != 0 {
		t.Fatal("no empty capsule")
	}
	r := w.hub.Losses[a.ID][0]
	rec := w.hub.Wrecks[r.Wreck]
	if rec == nil || r.ID != a.Escape.Record || !r.valid(w.hub.names) || !rec.valid(rec.ID, w.hub.names) {
		t.Fatal("receipt", r, rec)
	}
	v := z.find(rec.entityID())
	if v == nil || !v.hulk || v.Class != r.Hull || v.Kind != "wreck" || v.Principal != a.ID || v.Livery&hulkMark == 0 ||
		v.X != pos.x || v.Y != pos.y || v.Z != pos.z || v.recovered.Site != r.Wreck || v.RimM != (codex.Hulls[r.Hull].RadiusMM+999)/1000 {
		t.Fatal("incorrect geometry", v)
	}
	return v
}
func nearLoss(q *pilot, v *site, gap float64) {
	alongsideWreck(q, v, gap+q.ship.rim()+v.rim())
}
func readLoss(t *testing.T, w *World, p *pilot, id int64) incidentList {
	t.Helper()
	var mail incidentList
	data := w.Details(p.ID, Command{Mode: "casualties", Ref: id})
	if err := json.Unmarshal(data, &mail); err != nil || mail.Type != "casualties" {
		t.Fatal(err, string(data))
	}
	return mail
}
func TestPlayerWreckReceiptAndMedical(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 1, 192)
	z := a.grid
	initial := a.Hull + a.Shield
	z.hitPilot(a, 15, &c.ship)
	first := initial - a.Shield - a.Hull
	v := lossTarget(t, w, a, b)
	id := a.Escape.Record
	for _, p := range []*pilot{a, b} {
		q := readLoss(t, w, p, id)
		if len(q.Entries) != 1 || q.Detail == nil || q.Detail.Damage != initial || q.Detail.Orbit != z.info.Orbit || q.Detail.Hull != 192 ||
			q.Live != v.ID || !q.Local || q.Expires != *now+wreckLifetime || len(q.Detail.Sources) != 2 || q.Detail.Sources[0].Pilot != b.ID ||
			q.Detail.Sources[1].Applied != first || q.Detail.Sources[1].Final || q.Entries[0].Estimate <= int64(codex.Hulls[192].Price) {
			t.Fatal("incorrect private report", q, q.Detail)
		}
	}
	if q := readLoss(t, w, c, id); q.Detail != nil || len(q.Entries) > 0 || q.Live != "" {
		t.Fatal("bystander saw cargo")
	}
	if q := readLoss(t, w, a, id+10); q.Detail != nil || q.Live != "" {
		t.Fatal("unknown id")
	}
	if !z.hitPilot(a, 5000, &c.ship) || a.PodDeaths != 1 || !a.Docked {
		t.Fatal("medical transfer")
	}
	r := readLoss(t, w, a, 0)
	if len(r.Entries) != 2 || r.Detail.Wreck != 0 || r.Detail.Mode != "medical" || len(r.Detail.Sources) != 1 || r.Detail.Sources[0].Pilot != c.ID || r.Detail.Damage != capsuleArmor+capsuleFrame+capsuleShield {
		t.Fatal("pilot lost twice", r.Detail)
	}
	if len(w.hub.Wrecks) != 1 || !readLoss(t, w, b, id).Local || readLoss(t, w, c, id).Detail != nil {
		t.Fatal("changed access")
	}
	w = checkpointPress(t, w, now)
	if len(w.hub.Losses[a.ID]) != 2 || w.registry[b.ID].grid.find(v.ID) == nil {
		t.Fatal("not durable")
	}
	if f := readLoss(t, w, w.registry[a.ID], id); f.Local || f.Live != v.ID {
		t.Fatal(f)
	}
}
func TestPlayerWreckRightsAndPickup(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 0, 0)
	v := lossTarget(t, w, a, b)
	z := a.grid
	if z.info.Security < .5 {
		t.Fatal("not high security")
	}
	take := Command{Mode: "takeWreck", Ref: v.recovered.Site, Target: v.ID, Note: "stack", Slot: ore, Price: 3, Trade: 1}
	nearLoss(b, v, 2.501)
	q := sounding(t, w, b, take, false)
	if q.Recovery == nil || len(q.Recovery.Entries) != 1 {
		t.Fatal("ordinary space missing wreck")
	}
	row := q.Recovery.Entries[0]
	if row.Inside || !row.Player || row.Revision != 0 || row.Items != nil || row.Cargo != nil || row.Risk != suspect {
		t.Fatal("contents in long-range survey", row)
	}
	nearLoss(b, v, 2.499)
	q = sounding(t, w, b, take, false)
	row = q.Recovery.Entries[0]
	if len(row.Items) != 2 || row.Items[0].Item != ore || row.Items[0].Count != 8 || row.Items[0].Fits != 8 || row.Items[1].Count != 5 || row.Revision != 1 || row.Access != "other" {
		t.Fatal("local contents", row)
	}
	take.Value = 1
	take.Lane = 1
	sounding(t, w, b, take, false)
	if b.Law.Suspect != 0 || b.Cargo != 0 {
		t.Fatal("full safety charged")
	}
	setSafetyForTest(t, b, safetyPartial)
	take.Lane = 0
	sounding(t, w, b, take, false)
	take.Lane = 1
	old := w.Freeze()
	saved := w.hub.Wrecks[take.Ref]
	available := b.room()
	b.Cargo = available
	sounding(t, w, b, take, false)
	if b.Law.Suspect != 0 {
		t.Fatal("attempt flagged")
	}
	b.Cargo = 0
	q = sounding(t, w, b, take, true)
	if b.Cargo != 3 || b.Law.Suspect != *now+900 || b.Law.Weapons != 0 || b.Law.Criminal != 0 || b.Law.Standing != 0 || b.Law.Intercept != 0 || saved.Stacks[ore] != 8 || q.Recovery.Entries[0].Revision != 2 {
		t.Fatal("bad suspect or copy-on-write", b.Cargo, b.Law, saved)
	}
	sounding(t, w, b, take, false)
	if b.Cargo != 3 || w.hub.Wrecks[take.Ref].Stacks[ore] != 5 {
		t.Fatal("replay")
	}
	_, image := old()
	var prior ledger
	if e := json.Unmarshal(image, &prior); e != nil || prior.Wrecks[take.Ref].Stacks[ore] != 8 || prior.validate(w.hub.names) != nil {
		t.Fatal("snapshot mutated", e)
	}
	nearLoss(c, v, 1)
	take.Trade, take.Value, take.Lane = 2, 0, 0
	take.Party = []string{a.ID, c.ID}
	q = sounding(t, w, c, take, true)
	if q.Recovery.Entries[0].Access != "fleet" || c.Law.Suspect != 0 || c.Cargo != 3 {
		t.Fatal("fleet")
	}
	take.Trade = 3
	take.Party = nil
	take.Note, take.Price = "all", 0
	sounding(t, w, c, take, false)
	a.Law.Suspect = *now + 120
	q = sounding(t, w, c, take, true)
	if q.Recovery.Entries[0].Full || c.Cargo != 5 || c.Items[ice] != 5 || c.Law.Suspect != 0 || v.Livery&1 != 0 || w.hub.Wrecks[take.Ref].Stacks != nil {
		t.Fatal("legal target")
	}
	w = checkpointPress(t, w, now)
	if w.hub.Wrecks[take.Ref].Lot.Scrap != 0 || w.registry[b.ID].Law.Suspect != *now+900 {
		t.Fatal("timer or farmable starter")
	}
}
func TestPlayerWreckCargoNamespaces(t *testing.T) {
	w, _, p, _, now := lossSetup(t, 1, 0)
	k := pickArticle("kit", "probe")
	key := parcelOffset + bookKey + 1
	cases := map[int]int{ore: 4, ice: 6, partOffset + 80: 1, key: 1, k: 2}
	start := p.room()
	other := maps.Clone(cases)
	other[ore] = start
	if why := p.takeWreck(other, nil); why == "" || p.loaded() != 0 || len(p.Load) > 0 || p.Equipment.Cargo[80] != 0 {
		t.Fatal("failed transfer was not atomic")
	}
	for _, id := range []int{-1, 999, 1000, 10000000, partOffset + 21} {
		if p.takeWreck(map[int]int{id: 1}, nil) == "" || p.loaded() != 0 {
			t.Fatal("invalid transfer", id)
		}
	}
	if why := p.takeWreck(cases, nil); why != "" {
		t.Fatal(why)
	}
	expected := 4 + 6 + codex.Hardware[80].Volume + 1 + (product(k).Volume*2+999)/1000
	if p.loaded() != expected || p.Crates[key-parcelOffset] != 1 || p.Equipment.Cargo[80] != 1 || p.Load[k] != 2 || p.Cargo != 4 || p.Items[ice] != 6 {
		t.Fatal("wrong manifest", expected, p.loaded())
	}
	w = checkpointPress(t, w, now)
	if w.registry[p.ID].loaded() != expected {
		t.Fatal("restore volume")
	}
}
func TestPlayerWreckAbandoned(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 1, 192)
	a.Engine.Tanks[192][0] = 82
	v := unpilot(t, w, a)
	z := a.grid
	z.strikeVacant(c, &v.Body, 5, "pulse", &c.ship)
	z.strikeVacant(b, &v.Body, 10000000, "pulse", &b.ship)
	if len(w.hub.Adrift) != 0 || z.vacant[v.Body.ID] != nil || len(w.hub.Wrecks) != 1 || a.PodDeaths != 0 || a.Escape.Mode != "eject" {
		t.Fatal("vacant destruction changed pilot")
	}
	r := readLoss(t, w, a, 0)
	if r.Detail.Mode != "vacant" || r.Detail.Name != a.ship.Name || r.Detail.Sources[0].Pilot != b.ID || r.Detail.Sources[1].Pilot != c.ID || r.Detail.Damage != v.Body.MaxHP+codex.Hulls[192].Shield {
		t.Fatal("vacant", r.Detail)
	}
	for _, item := range []int{ore, ice, saltStart} {
		if !slices.ContainsFunc(r.Detail.Goods, func(g lossLine) bool {
			return g.Item == item && g.Count == map[int]int{ore: 17, ice: 11, saltStart: 82}[item] && (g.Status == "lost" || g.Status == "space")
		}) {
			t.Fatal(item, r.Detail.Goods)
		}
	}
	if !maps.Equal(r.Detail.remaining(), w.hub.Wrecks[r.Detail.Wreck].Stacks) {
		t.Fatal("cargo mismatch")
	}
	w = checkpointPress(t, w, now)
	if v := w.hub.Wrecks[r.Detail.Wreck]; v == nil || v.Lot.Claim != a.ID {
		t.Fatal("lost claim")
	}
}
func TestPlayerWreckConcurrentTake(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 1, 0)
	v := lossTarget(t, w, a, b)
	nearLoss(b, v, 1)
	nearLoss(c, v, 1)
	q := Command{Op: "explore", Mode: "takeWreck", Origin: a.sector + 1, Item: a.grid.info.Orbit, Note: "all", Trade: 1, Ref: v.recovered.Site, Target: v.ID, Party: []string{a.ID, b.ID, c.ID}}
	var wg sync.WaitGroup
	result := make(chan bool, 16)
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			image := w.Capture()
			result <- bytes.Contains(w.Command([]string{b.ID, c.ID}[i%2], q), []byte(`"done":"takeWreck"`))
			_ = image.ledger.encode()
		}(i)
	}
	wg.Wait()
	close(result)
	successes := 0
	for k := range result {
		if k {
			successes++
		}
	}
	if successes != 1 || b.Cargo+c.Cargo != 8 || b.Items[ice]+c.Items[ice] != 5 || !w.hub.Wrecks[q.Ref].Lot.Taken {
		t.Fatal(successes, b.Cargo, c.Cargo)
	}
	checkpointPress(t, w, now)
}
func TestPlayerWreckSalvageAndContainer(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 0, 1)
	z := a.grid
	v := lossTarget(t, w, a, b)
	h := &w.hub
	id := v.recovered.Site
	first := h.Wrecks[id]
	clone := w.Freeze()
	start := *now
	*now += 44
	d := &sortie{}
	z.droneSalvage(c, d, v)
	box := h.Wrecks[id]
	if box == nil || !box.Lot.Packed || box.entityID() == v.ID || !maps.Equal(first.Stacks, box.Stacks) || box.Lot.Expiry != *now+wreckLifetime || box.Lot.Claim != a.ID || d.amount != first.Lot.Scrap || d.mode != "recall" || c.Law.Suspect != 0 {
		t.Fatal("unauthorized cargo from salvage", box, d.amount)
	}
	second := &sortie{}
	z.droneSalvage(c, second, v)
	if second.amount != 0 || z.find(v.ID) != nil || z.space.hulks != 1 || z.find(box.entityID()).Kind != "flotsam" {
		t.Fatal("double salvage")
	}
	_, old := clone()
	var prior ledger
	if err := json.Unmarshal(old, &prior); err != nil || prior.Wrecks[id].Lot.Packed || prior.Wrecks[id].Lot.Expiry != start+wreckLifetime {
		t.Fatal("old checkpoint changed", err)
	}
	w = checkpointPress(t, w, now)
	a, b, c = w.registry[a.ID], w.registry[b.ID], w.registry[c.ID]
	z = a.grid
	if z.find(v.ID) != nil || z.find(box.entityID()) == nil || readLoss(t, w, a, 0).Live != box.entityID() {
		t.Fatal("flotsam did not persist")
	}
	give := Command{Mode: "freeWreck", Ref: id, Target: box.entityID()}
	take := Command{Mode: "takeWreck", Ref: id, Target: box.entityID(), Trade: box.Revision, Note: "all"}
	nearLoss(b, z.find(box.entityID()), 1)
	sounding(t, w, b, give, false)
	sounding(t, w, b, take, false)
	sounding(t, w, a, give, true)
	sounding(t, w, a, give, false)
	sounding(t, w, b, take, false)
	take.Trade++
	q := sounding(t, w, b, take, true)
	if b.Cargo != 8 || b.Items[ice] != 5 || b.Law.Suspect != 0 || z.find(box.entityID()) != nil || w.hub.Wrecks[id] != nil || q.Recovery != nil || z.space.hulks != 0 {
		t.Fatal("unconsumed cargo", b.Cargo, b.Load)
	}
	checkpointPress(t, w, now)
}
func TestPlayerWreckProtectionAndDamage(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 0, 0)
	z := a.grid
	v := lossTarget(t, w, a, b)
	id := v.recovered.Site
	if z.liability(b, &v.Entity, *now) != criminal || z.liability(a, &v.Entity, *now) != "" {
		t.Fatal("not protected", z.info.Security, z.liability(b, &v.Entity, *now))
	}
	sounding(t, w, a, Command{Mode: "freeWreck", Ref: id, Target: v.ID}, true)
	if z.liability(c, &v.Entity, *now) != criminal {
		t.Fatal("releasing cargo is not surrendering ownership")
	}
	z.resolveCivil(b, &v.Entity, 7, "pulse", &b.ship)
	w = checkpointPress(t, w, now)
	b = w.registry[b.ID]
	z = b.grid
	v = z.find(v.ID)
	if v == nil || v.HP != 23 || v.Livery&2 == 0 {
		t.Fatal(v)
	}
	z.resolveCivil(b, &v.Entity, 25, "pulse", &b.ship)
	if z.find(v.ID) != nil || len(w.hub.Wrecks) != 0 || b.Cargo != 0 || readLoss(t, w, b, 0).Live != "" {
		t.Fatal("destruction issued loot")
	}
	checkpointPress(t, w, now)
}
func TestPlayerWreckColdExpiry(t *testing.T) {
	w, a, b, c, now := lossSetup(t, 1, 0)
	v := lossTarget(t, w, a, b)
	_, image := w.Checkpoint()
	z := a.grid
	w.Leave(a.ID)
	w.Leave(b.ID)
	w.Leave(c.ID)
	*now += wreckLifetime - 1
	steps(w, 25)
	if len(w.hub.Wrecks) != 1 || z.find(v.ID) == nil {
		t.Fatal("removed cold grid too soon")
	}
	*now++
	steps(w, 25)
	if len(w.hub.Wrecks) != 0 || z.find(v.ID) != nil || len(w.hub.Losses) != 2 {
		t.Fatal("empty grid failed to expire")
	}
	w2 := New()
	w2.now = w.now
	if e := w2.Restore(image, w.hub.names); e != nil || len(w2.hub.Wrecks) != 0 || len(w2.hub.Losses) != 2 {
		t.Fatal("old wreck restored", e)
	}
}
func TestPlayerWreckInvalidArchive(t *testing.T) {
	w, a, b, c, _ := lossSetup(t, 1, 0)
	v := lossTarget(t, w, a, b)
	_, shared := w.Checkpoint()
	id := v.recovered.Site
	for i, damage := range []func(l *ledger){
		func(l *ledger) { l.Wrecks[id].Lot.Claim = "absent" },
		func(l *ledger) { l.Wrecks[id].Lot.Rest[2] = localLimitKM + 1 },
		func(l *ledger) { l.Wrecks[id].Hull = capsuleClass },
		func(l *ledger) { l.Wrecks[id].Lot.Taken = true },
		func(l *ledger) { l.Wrecks[id].Stacks[21+partOffset] = 1 },
		func(l *ledger) { l.Wrecks[id].Stacks[ore] = -999 },
		func(l *ledger) { l.Wrecks[id].Stacks[ore]++ },
		func(l *ledger) { l.Wrecks[id].Stacks[ore]-- },
		func(l *ledger) { l.Wrecks[id].Revision++; l.Wrecks[id].Stacks[ore]++ },
		func(l *ledger) { l.Wrecks[id].Lot.Expiry++ },
		func(l *ledger) { l.Losses[c.ID] = l.Losses[a.ID] },
		func(l *ledger) { l.Losses[b.ID][0].Sources[0].Applied++ },
		func(l *ledger) { l.Losses[a.ID][0].ID = l.Serial + 1 },
		func(l *ledger) { l.Losses[a.ID][0].Owner = "" },
		func(l *ledger) { l.Losses[a.ID][0].Goods[0].Item = 1 << 62 },
	} {
		var l ledger
		if e := json.Unmarshal(shared, &l); e != nil {
			t.Fatal(e)
		}
		damage(&l)
		if l.validate(w.hub.names) == nil {
			t.Fatal("accepted damaged archive", i)
		}
	}
}
func TestPlayerWreckFitCustody(t *testing.T) {
	s := stockFit()
	s.Slots[8] = 80
	k := retainedHull{Fit: s.encode(), Paid: 1 << 8}
	for i := 0; i < 64; i++ {
		k.Wear[8] = uint8(i % 2)
		r := &lossLog{Mode: "loss"}
		r.equipment(k, [4]int{})
		for _, g := range r.Goods {
			if g.Status == "space" && (g.Item != partOffset+80 || k.Wear[8] > 0) {
				t.Fatal("minted a non-physical item", g)
			}
			if g.Item == partOffset+80 && g.Status != "lost" && g.Status != "space" {
				t.Fatal("missing paid part", g)
			}
		}
		if len(r.Goods) != 4 {
			t.Fatal(r.Goods)
		}
	}
}
func TestPlayerWreckHistoryBound(t *testing.T) {
	w, a, b, _, now := lossSetup(t, 1, 0)
	z := a.grid
	h := &w.hub
	for i := 0; i < 2*incidentLimit; i++ {
		a.incoming.record(z.attackerStamp(&b.ship, "pulse"), 100, *now-950)
		a.incoming.record(z.attackerStamp(&b.ship, "pulse"), 3, *now)
		r := z.newLoss(a.ID, a.ship.Name, "medical", capsuleClass, &a.incoming, &b.ship, *now)
		if r.Damage != 3 {
			t.Fatal("old damage inherited", r.Damage)
		}
		z.archiveLoss(r, a.position(), a.face)
		*now += 1000
	}
	if len(h.Losses[a.ID]) != incidentLimit || len(h.Losses[b.ID]) != incidentLimit {
		t.Fatal("unbounded logs")
	}
	checkpointPress(t, w, now)
}

func TestPlayerWreckFixedBookmark(t *testing.T) {
	w, a, b, _, now := lossSetup(t, 0, 192)
	v := lossTarget(t, w, a, b)
	folder := pinCommand(t, w, a, "create", locationRequest{Name: "回收点"}, true).Selected
	order := func(id string, way int, ok bool) pinLedger {
		t.Helper()
		req := locationRequest{Name: "断裂带", Folder: folder, Revision: w.hub.Folders[folder].Rev}
		c := Command{Op: "locations", Mode: "wreck", Target: id, Origin: a.sector + 1, Item: way, X: 0, Y: 5, Z: -9, Pins: &req}
		var l pinLedger
		if json.Unmarshal(w.Command(a.ID, c), &l) != nil || ok != (l.Problem == "") || ok && l.Last == 0 {
			t.Fatal("bookmark", id, l.Problem)
		}
		return l
	}
	z := a.grid
	a.ship.X += 32
	order(b.ID, z.info.Orbit, false)
	order(v.ID, z.info.Orbit+1, false)
	order(v.ID, z.info.Orbit, true)
	entries := w.hub.Folders[folder].Entries
	if len(entries) != 1 || entries[0].Point != (bookmark{z.info.Orbit, a.sector, "断裂带", v.X, v.Y, v.Z}) {
		t.Fatal("incorrect bookmark from capsule", entries)
	}
	*now += wreckLifetime + 1
	order(v.ID, z.info.Orbit, false)
	w.sweepWrecks()
	order(v.ID, z.info.Orbit, false)
	if len(w.hub.Folders[folder].Entries) != 1 {
		t.Fatal("lost location")
	}
}
