package sim

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"sync"
	"testing"
)

func found(t testing.TB, w *World, p *pilot, tag string) *charter {
	t.Helper()
	z := &w.sectors[p.sector]
	z.dock(p)
	p.Credits = 200000
	qualifyFounder(p, w.now())
	w.Command(p.ID, Command{Op: "guild", Mode: "create", Target: tag, Note: "群星" + tag})
	g := w.hub.Network.member(p.ID)
	if g == nil {
		t.Fatal("registration failed")
	}
	return g
}
func TestOfficerPolicyAndMemberTransitions(t *testing.T) {
	r := berth(t)
	x, y := r.p, join(t, r.World, "applicant", 1)
	g := found(t, r.World, x, "北辰")
	r.Command(y.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	r.Command(y.ID, Command{Op: "guild", Mode: "approve", Target: y.ID, Ref: g.ID})
	if y.guild() != 0 || len(g.Members) != 1 {
		t.Fatal("self approval")
	}
	r.do(Command{Op: "guild", Mode: "approve", Target: y.ID, Ref: g.ID})
	if y.guild() != g.ID || len(g.Members) != 2 || len(g.Applications) != 0 || len(r.Audience(y.ID, true)) != 2 {
		t.Fatal("cross sector membership")
	}
	r.do(Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if x.guild() != g.ID {
		t.Fatal("orphaned guild")
	}
	r.do(Command{Op: "guild", Mode: "donate", Ref: g.ID, Value: 70000})
	r.Command(y.ID, Command{Op: "guild", Mode: "project", Item: 0, Ref: g.ID})
	if g.Bank != 70000 {
		t.Fatal("member spending")
	}
	r.do(Command{Op: "guild", Mode: "rank", Target: y.ID, Ref: g.ID, Value: 2})
	z := &r.sectors[1]
	z.dock(y)
	r.Command(y.ID, Command{Op: "guild", Mode: "project", Item: 0, Ref: g.ID})
	r.Command(y.ID, Command{Op: "guild", Mode: "withdraw", Ref: g.ID, Value: 20000})
	if g.Bank != 50000 || x.insignia.Load().Projects[0] != 1 {
		t.Fatal("officer auth or project broadcast")
	}
	r.do(Command{Op: "guild", Mode: "rank", Target: y.ID, Ref: g.ID, Value: 3})
	r.Command(y.ID, Command{Op: "guild", Mode: "withdraw", Ref: g.ID, Value: 50000})
	r.do(Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if x.guild() != 0 || y.Credits != 78500 || len(g.Members) != 1 || g.Members[y.ID] != 3 {
		t.Fatal("ownership transfer")
	}
	r.Command(y.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if len(r.hub.Network.Charters) != 0 || y.guild() != 0 {
		t.Fatal("empty charter not disbanded")
	}
}

func TestFrontierContestRestartAndCounterclaim(t *testing.T) {
	// A random map iteration used to choose which returning ship was
	// targeted by a passing patrol. Exercise both rejoin orders explicitly.
	t.Run("owner-first", func(t *testing.T) { contestRestart(t, []string{"one", "two"}) })
	t.Run("challenger-first", func(t *testing.T) { contestRestart(t, []string{"two", "one"}) })
}

func contestRestart(t *testing.T, order []string) {
	w := New()
	now := int64(1800000000)
	w.now = func() int64 { return now }
	a, b := join(t, w, "one", 1), join(t, w, "two", 1)
	z := &w.sectors[1]
	g, l := found(t, w, a, "A"), found(t, w, b, "B")
	fund := func(u *pilot) {
		w.Command(u.ID, Command{Op: "guild", Mode: "donate", Value: 50000, Ref: u.guild()})
		u.adjust(anchor, 1)
	}
	fund(a)
	fund(b)
	claim := func(u *pilot) { w.Command(u.ID, Command{Op: "claimZone", Mode: "deploy", Value: 1, Ref: u.guild()}) }
	claim(a)
	claim(b)
	if z.border == nil || z.border.Contender != g.ID || a.Items[anchor] != 0 || b.Items[anchor] != 1 || l.Bank != 50000 {
		t.Fatal("duplicate stake")
	}
	fly := func(p *pilot) {
		w.Command(p.ID, Command{Op: "undock"})
		w.Command(p.ID, Command{Op: "orbit", Target: "relay", Value: 3})
	}
	fly(a)
	steps(w, 170)
	if z.border.Control == 0 || z.border.Control >= 100 {
		t.Fatal("no partial control")
	}
	control := z.border.Control
	rows, shared := w.Checkpoint()
	w = New()
	w.now = func() int64 { return now }
	if err := w.Restore(shared, map[string]string{"one": "one", "two": "two"}); err != nil {
		t.Fatal(err)
	}
	for _, id := range order {
		if err := w.Join(id, id, -1, rows[id]); err != nil {
			t.Fatal(err)
		}
	}
	a, b = w.registry["one"], w.registry["two"]
	z = &w.sectors[1]
	if a.guild() != g.ID || z.border.Control != control || z.objects["relay"] == nil {
		t.Fatal("restart lost progress")
	}
	steps(w, 270)
	if z.border.Owner != g.ID || z.border.Safe != now+3600 || z.border.Contender != 0 {
		t.Fatal("failed capture", z.border, a.Self, a.ship, a.History)
	}
	claim(b)
	if b.Items[anchor] != 1 {
		t.Fatal("ignored protection")
	}
	now += 3601
	claim(b)
	fly(b)
	steps(w, 170)
	if z.border.Attack != 1 || z.border.Defend != 1 || z.border.Control != 0 {
		t.Fatal("contested center", z.border)
	}
	w.Command(a.ID, Command{Op: "dock"})
	// In low security, stay on station and defend against the actual
	// pursuing NPC, using the same orders as a pilot. No test immunity.
	for step := 0; step < 370; step++ {
		for j := range z.crew {
			chaser := &z.crew[j]
			if chaser.Kind == "pirate" && chaser.HP > 0 && chaser.Target == b.ID && b.Action == "orbit" && b.Fire == "" {
				w.Command(b.ID, Command{Op: "attack", Target: chaser.ID})
			}
		}
		w.Tick(nil)
	}
	if z.border.Owner != l.ID || b.Docked || b.Action != "orbit" {
		t.Fatalf("counterclaim f=%+v dock=%v attacking=%s, %.2f / %d hp, %d shields, at %.2f %.2f %.2f, records=%v", z.border, a.Docked, b.Action, distance(&b.ship, z.objects["relay"]), b.Hull, b.Shield, b.ship.X, b.ship.Y, b.ship.Z, b.History)
	}
	now += 3601
	w.Command(b.ID, Command{Op: "dock"})
	requireBerth(t, w, 250, b)
	w.Command(b.ID, Command{Op: "claimZone", Mode: "release", Ref: l.ID})
	if z.border != nil || z.objects["relay"] != nil {
		t.Fatal("release")
	}
}

func TestLettersOfflinePrivacyAndLimits(t *testing.T) {
	r := berth(t)
	a, b := r.p, join(t, r.World, "other", 1)
	state := r.Leave(b.ID)
	letter := Command{Op: "contact", Mode: "mail", Target: b.ID, Note: "芒种之后，星海再会"}
	r.do(letter)
	r.do(letter)
	if len(r.hub.Network.Personal[b.ID].Letters) != 1 {
		t.Fatal("mail rate")
	}
	saved, shared := r.Checkpoint()
	w := New()
	if err := w.Restore(shared, map[string]string{b.ID: b.ID, a.ID: a.ID}); err != nil {
		t.Fatal(err)
	}
	saved[b.ID] = state
	for id, data := range saved {
		if err := w.Join(id, id, -1, data); err != nil {
			t.Fatal(err)
		}
	}
	c := join(t, w, "stranger", 0)
	who := Command{Mode: "social", Note: b.ID}
	other := w.Details(c.ID, who)
	mine := w.Details(b.ID, who)
	if bytes.Contains(other, []byte(letter.Note)) || !bytes.Contains(mine, []byte(letter.Note)) || !json.Valid(mine) {
		t.Fatal("cross mailbox read")
	}
	if w.identify(c.ID, b.ID).Location != -1 {
		t.Fatal("location leak")
	}
	w.Command(b.ID, Command{Op: "contact", Mode: "follow", Target: a.ID})
	if w.identify(a.ID, b.ID).Location != 1 {
		t.Fatal("friend location hidden")
	}
	w.Command(b.ID, Command{Op: "contact", Mode: "mute", Target: a.ID})
	if w.Audible(b.ID, a.ID) || w.identify(a.ID, b.ID).Location != -1 {
		t.Fatal("mute failed")
	}
	w.Command(c.ID, Command{Op: "contact", Mode: "mail", Target: b.ID, Note: strings.Repeat("s", 241)})
	if len(w.hub.Network.Personal[b.ID].Letters) != 1 || slices.Contains(w.Audience(b.ID, false), a.ID) {
		t.Fatal("letter or chat filtering")
	}
}

func TestRaceNetworkAndSave(t *testing.T) {
	w := New()
	p, q := join(t, w, "one", 0), join(t, w, "two", 1)
	g := found(t, w, p, "风")
	w.Command(q.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	w.Command(p.ID, Command{Op: "guild", Mode: "approve", Ref: g.ID, Target: q.ID})
	var wg sync.WaitGroup
	for i := range 6 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range 60 {
				switch i {
				case 0:
					w.Tick(func(string, []byte) {})
				case 1:
					w.Command(p.ID, Command{Op: "guild", Mode: "rally", Ref: g.ID, Value: j})
				case 2:
					w.Details(q.ID, Command{Mode: "social"})
					w.Audience(p.ID, true)
				case 3:
					w.Details(p.ID, Command{Mode: "exchange"})
					w.Details(p.ID, Command{Mode: "atlas"})
				case 4:
					w.Rename(q.ID, "客")
					w.Command(q.ID, Command{Op: "contact", Mode: "follow", Target: p.ID})
					w.Command(q.ID, Command{Op: "contact", Mode: "mark", Target: p.ID, Item: -2, Ref: 3})
					w.Command(q.ID, Command{Op: "contact", Mode: "mark", Target: p.ID, Item: 0, Ref: 1})
				case 5:
					w.Checkpoint()
				}
			}
		}()
	}
	wg.Wait()
}

// Exercise the unescorted case independently: an absent attacker must
// stop contributing immediately, including a rescue on a scoring step.
func TestFrontierCapsuleCannotContinueCapture(t *testing.T) {
	w := New()
	p := join(t, w, "claimant", 1)
	z := &w.sectors[1]
	charter := found(t, w, p, "C")
	w.Command(p.ID, Command{Op: "guild", Mode: "donate", Value: 50000, Ref: charter.ID})
	p.adjust(anchor, 1)
	w.Command(p.ID, Command{Op: "claimZone", Mode: "deploy", Value: 1, Ref: p.guild()})
	if z.border == nil {
		t.Fatal("deployment failed")
	}
	w.Command(p.ID, Command{Op: "undock"})
	p.uncover()
	p.ship.X, p.ship.Y, p.ship.Z = z.relay.X, z.relay.Y, z.relay.Z
	z.runBorder()
	if z.border.Attack != 1 || z.border.Control != 2 {
		t.Fatal("not counted in relay", z.border)
	}
	drillAtBerth(t, z)
	// The incursion ship will acquire this pilot. It is close enough
	// to deliver a final hit without a synthetic damage call.
	n := &z.crew[0]
	n.X, n.Y, n.Z = p.ship.X+1, p.ship.Y, p.ship.Z
	p.Shield, p.Hull = 0, 1
	w.Tick(nil)
	if p.Docked || !p.inCapsule() || p.History.Losses != 1 || distance(&p.ship, &z.relay) > 1 {
		t.Fatal("missing rescue", p.Self)
	}
	v := w.hub.Wrecks[w.hub.Losses[p.ID][0].Wreck]
	if v == nil || v.Lot.Rest != [3]float64{z.relay.X, z.relay.Y, z.relay.Z} || distance(&p.ship, &p.grid.find(v.entityID()).Entity) < .01 {
		t.Fatal("separation away from relay", v)
	}
	steps(w, 20)
	if z.border.Control != 2 || z.border.Attack != 0 || z.border.Owner != 0 {
		t.Fatal("rescued pilot counted", z.border)
	}
}
