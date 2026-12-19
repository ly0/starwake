package sim

import "testing"

func archiveHands(t *testing.T, kind int) (*World, *pilot, *pilot, surveySite, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "tessera", 0)
	q := launchSurvey(t, w, "counterpoint", 0)
	site := w.hub.createSite(0, kind, 1, *now)
	w.hub.setSite(site)
	w.shiftRealm(p, mouth{0, site.Way}, 3)
	w.shiftRealm(q, mouth{0, site.Way}, 3)
	steps(w, 6)
	return w, p, q, site, now
}
func finishSeal(t *testing.T, w *World, p *pilot, s surveySite) {
	t.Helper()
	if p.lattice == nil {
		t.Fatal("missing link")
	}
	p.lattice.Board[25] = cipherTile{"core", 3}
	for i := 0; i < 2; i++ {
		sounding(t, w, p, Command{Mode: "open", Ref: s.ID, Slot: 25, Value: p.lattice.Revision}, true)
	}
	if p.lattice != nil {
		t.Fatal("still reading")
	}
}
func TestVaultCrates(t *testing.T) {
	w, p, q, s, _ := archiveHands(t, dataVault)
	r := sounding(t, w, p, Command{}, true).Room
	if len(r.Vaults) != 3 || r.LinkKM != 5 || r.Vaults[0].Gap != 3 && p.position().length() != r.Vaults[0].Gap {
		t.Fatalf("crate data %+v", r)
	}
	for i, x := range r.Vaults {
		e := p.grid.crate(i)
		if e.ID != x.ID || r.Vaults[i].Tries != 2 || len(x.Contents) != 0 || x.Locked || e == nil || e.Kind != "archive" {
			t.Fatal(x)
		}
		if i != 0 && distance(e, p.grid.crate(0)) < 8 {
			t.Fatal("co-located")
		}
	}
	lockSurvey(t, w, p)
	lockSurvey(t, w, q)
	cmd := Command{Mode: "decode", Slot: 0, Ref: s.ID, Target: r.Vaults[1].ID}
	sounding(t, w, p, cmd, false)
	cmd.Target = r.Vaults[0].ID
	sounding(t, w, p, cmd, true)
	other := sounding(t, w, q, cmd, false)
	if !other.Room.Vaults[0].Busy || other.Room.Decode != nil {
		t.Fatal(other.Room)
	}
	finishSeal(t, w, p, s)
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	steps(w, 5)
	use := Command{Mode: "collect", Ref: s.ID, Slot: 0, Target: cmd.Target}
	report := sounding(t, w, p, use, false)
	if !report.Room.Vaults[0].Open || len(report.Room.Vaults[0].Contents) == 0 || p.grid.riftBeacon.Livery != 2 {
		t.Fatal("seal after restore")
	}
	standAt(q, 2.5)
	standAt(p, 2.49)
	sounding(t, w, q, use, true)
	sounding(t, w, p, use, false)
	sounding(t, w, q, use, false)
	k := pickArticle("prize", "index")
	if p.Load[k] != 0 || q.Load[k] != 1 || q.grid.crate(0) != nil || q.grid.objects[cmd.Target] != nil {
		t.Fatalf("double transfer %d %d", p.Load[k], q.Load[k])
	}
	deckReload(t, w)
}
func TestVaultSeveredLink(t *testing.T) {
	w, p, q, s, _ := archiveHands(t, artifact)
	lockSurvey(t, w, p)
	cmd := Command{Mode: "decode", Ref: s.ID}
	sounding(t, w, p, cmd, true)
	standAt(p, 5.001)
	steps(w, 6)
	r := sounding(t, w, p, Command{}, true).Room
	if p.lattice != nil || r.Vaults[0].Tries != 1 {
		t.Fatalf("unlimited retries %+v", r)
	}
	lockSurvey(t, w, q)
	sounding(t, w, q, cmd, true)
	if len(w.Leave(q.ID)) == 0 {
		t.Fatal("missing profile")
	}
	r = sounding(t, w, p, Command{}, true).Room
	if r.Caches != 6 || len(r.Vaults) != 2 || p.grid.crate(0) != nil {
		t.Fatal("retry count after departure", r)
	}
	if !w.hub.stage(s.Realm, s.Way).validCrates() {
		t.Fatal("damaged profile")
	}
}
func TestVaultCapacities(t *testing.T) {
	for _, kind := range []int{dataVault, artifact, derelict} {
		s := surveySite{Way: farWay(0, kind, 27, 0)}
		for _, f := range []surveySite{{Way: s.Way, Caches: 1 << s.maxCrates()}, {Way: s.Way, Unlatched: 1}, {Way: s.Way, Spoiled: 3}, {Way: s.Way, Spoiled: s.chances(), Caches: 1}} {
			if f.validCrates() {
				t.Fatal("invalid counter accepted", f)
			}
		}
	}
}

func TestVaultHexTools(t *testing.T) {
	d := decipher{Slots: 3, Coherence: 70, Max: 70, Strength: 30, Level: 8}
	for i := range d.Board {
		d.Board[i] = cipherTile{"clear", 0}
	}
	d.Revealed[24] = true
	d.Board[5] = cipherTile{"core", 55}
	d.Board[26] = cipherTile{"sealed", 0}
	d.Board[17] = cipherTile{"patch", 7}
	d.hints()
	if d.Board[24].Value != 2 || d.Board[25].Value != 1 || d.Board[4].Value != 1 || d.Board[11].Value != 1 {
		t.Fatal(d.Board)
	}
	d.Board[25] = cipherTile{"wall", 35}
	if d.reveal(25) != "" || d.reveal(18) == "" || !d.publicView().Blocked[18] || !d.publicView().Blocked[30] {
		t.Fatal("locked neighbors")
	}
	d.Belt = [3]cipherTile{{"guard", 2}, {"patch", 7}, {"wave", 20}}
	if d.applyAid(0, 0) != "" || d.reveal(25) != "" || d.Buffer != 1 || d.Coherence != 70 || d.applyAid(0, 0) == "" {
		t.Fatal("guard")
	}
	if d.applyAid(1, 0) != "" || d.settle() || d.Coherence != 77 || d.settle() || d.Coherence != 84 || d.settle() || d.Coherence != 91 || d.settle() || d.Coherence != 91 {
		t.Fatal("three turns above initial coherence", d.Coherence)
	}
	if d.applyAid(2, 5) == "" || d.Belt[2].Kind != "wave" {
		t.Fatal("hidden targets")
	}
	d.Revealed[5] = true
	if d.applyAid(2, 5) != "" || d.settle() || d.Board[5].Value != 35 || d.settle() || d.Board[5].Value != 15 || !d.settle() {
		t.Fatal("pulse")
	}
}
func TestVaultDefense(t *testing.T) {
	d := decipher{Slots: 1, Strength: 25, Level: 9}
	d.Revealed[0] = true
	d.Revealed[1] = true
	d.Revealed[2] = true
	d.Board[0] = cipherTile{"core", 37}
	d.Board[1] = cipherTile{"hush", 53}
	d.Board[2] = cipherTile{"restore", 20}
	d.Belt[0] = cipherTile{"lens", 50}
	if d.applyAid(0, 1) != "" || d.Board[1].Value != 27 || d.output() != 10 {
		t.Fatal("halve and suppress")
	}
	d.settle()
	if d.Board[0].Value != 37 || d.Board[1].Value != 47 {
		t.Fatal("wrong beneficiary")
	}
	d.Board[1].Value = 0
	d.settle()
	if d.output() != 25 || d.Board[1].Kind != "clear" {
		t.Fatal("suppressed after repair")
	}
	d.Board[5] = cipherTile{"patch", 10}
	d.Revealed[5] = true
	d.Board[4] = cipherTile{"clear", 5}
	d.Revealed[4] = true
	d.Belt[0] = cipherTile{"guard", 2}
	if d.reveal(5) == "" || d.Board[5].Kind != "patch" {
		t.Fatal("overflow")
	}
	d.Belt[0] = cipherTile{}
	if d.reveal(5) != "" || d.Belt[0].Kind != "patch" {
		t.Fatal("pickup")
	}
}
