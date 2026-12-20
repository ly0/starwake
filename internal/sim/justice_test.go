package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

func actionOn(p *pilot, e *Entity, mode string) Command {
	return Command{Op: "cycle", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: e.ID, Mode: mode}
}
func justiceClock(w *World) *int64 {
	seconds := int64(180000)
	w.now = func() int64 { return seconds }
	w.millis = func() int64 { return seconds * 1000 }
	return &seconds
}

func TestJusticePublicInfrastructure(t *testing.T) {
	for _, way := range []int{0, gateGrid(0, 1)} {
		w := New()
		now := justiceClock(w)
		p := onSurvey(t, w, "student", 0, way)
		q := onSurvey(t, w, "observer", 0, way)
		z := p.grid
		target := &z.port
		if way > 0 {
			target = &z.gate
		}
		p.ship.X, p.ship.Y, p.ship.Z = target.X, target.Y, target.Z+4
		acquireForTest(t, z, p, target)
		w.Tick(nil)
		if p.Law != (justice{}) || p.Energy != 100 {
			t.Fatal("locking was punished", p.Self)
		}
		for _, cmd := range []Command{actionOn(p, target, ""), actionOn(p, target, "suspect"), {Op: "attack", Target: target.ID, Mode: "criminal", Origin: 2}} {
			w.Command(p.ID, cmd)
			if p.Fire != "" || p.Sensors.Fire != "" || p.Law != (justice{}) {
				t.Fatal("accepted unconfirmed aggression", cmd)
			}
		}
		setSafetyForTest(t, p, safetyOff)
		old := *target
		w.Command(p.ID, actionOn(p, target, "criminal"))
		if p.Law != (justice{}) {
			t.Fatal("order itself was punished")
		}
		w.Tick(nil)
		if *target != old || p.Law.Criminal != *now+900 || p.Law.Weapons != *now+60 || p.Law.Suspect != 0 || p.Law.Standing != -25 || p.Energy != 93 || p.Fire != "" || p.escortGuard != nil {
			t.Fatal(target, p.Self)
		}
		for _, cmd := range []Command{{Op: "dock"}, {Op: "jump", Value: 1}, {Op: "transferOrbit", Value: 2, Origin: 1, Item: way}, {Op: "slip", Target: target.ID}} {
			w.Command(p.ID, cmd)
			if p.Action != "idle" {
				t.Fatal("forbidden travel", cmd)
			}
		}
		steps(w, 7)
		if p.escortGuard != nil {
			t.Fatal("client tick started police early")
		}
		saved := w.Leave(p.ID)
		if err := w.Join(p.ID, p.ID, -1, saved); err != nil {
			t.Fatal(err)
		}
		p = w.registry["student"]
		if !bytes.Equal(saved, w.Save(p.ID)) {
			t.Fatal("lost penalty on restart")
		}
		*now += 5
		var public Scene
		w.Tick(func(id string, b []byte) {
			if id == q.ID && bytes.Contains(b, []byte("\"type\":\"scene\"")) {
				if err := json.Unmarshal(b, &public); err != nil {
					t.Fatal(err)
				}
			}
		})
		if p.escortGuard == nil {
			t.Fatal("pursuit not restored", p.Law)
		}
		a := p.escortGuard
		mask := 0
		for _, e := range public.Entities {
			if e.ID == p.ID && e.Flag == criminal {
				mask |= 1
			}
			if e.ID == a.ID && e.Flag == "police" && e.Target == p.ID && !e.Immortal && e.Shield == officerShield {
				mask |= 2
			}
			if e.ID == target.ID && e.Immortal && e.Flag == "infrastructure" {
				mask |= 4
			}
		}
		if mask != 7 || public.Effects != nil && len(public.Effects) > 0 {
			t.Fatal(mask, public.Entities, public.Effects)
		}
		d := distance(&p.ship, &a.Entity)
		steps(w, 4)
		if distance(&p.ship, &a.Entity) >= d || p.Docked {
			t.Fatal("no pursuit")
		}
		*now++ // arrival precedes the first effect by one second
		for i := 0; i < 100 && !p.inCapsule(); i++ {
			w.Tick(nil)
		}
		if p.Docked || !p.inCapsule() || p.History.Losses != 1 || p.escortGuard != nil || p.Law.Intercept != 0 || q.Shield != q.MaxShield {
			t.Fatal("pursuit did not conclude", p.Self)
		}
		if z.watch == nil || z.watch.hull != a || z.objects[a.ID] != &a.Entity || a.Target != "" || a.Action != "idle" {
			t.Fatal("expected the same officer on unassigned watch", a.ID, z.watch)
		}
		*now += 120
		w.Tick(nil)
		if z.objects[a.ID] != nil || z.watch != nil || p.Law.tag(*now) != criminal {
			t.Fatal("watch expiry must not clear the pilot's public timer", p.Law)
		}
		*now += 781
		w.Tick(nil)
		if p.Law.Criminal != 0 || p.Law.Weapons != 0 || p.Law.Standing != -25 {
			t.Fatal("expiry", p.Law)
		}
		t.Log(target.Kind, "immune, explicit attempt, law persisted; visible dispatch, chase and rescue")
	}
}
func TestJusticePlayerAndRetaliation(t *testing.T) {
	for _, id := range []int{0, 1} {
		w := New()
		clock := justiceClock(w)
		p := join(t, w, "one", id)
		q := join(t, w, "two", id)
		z := p.grid
		p.ship.X, q.ship.X = -20, -18
		w.Command(p.ID, actionOn(p, &q.ship, ""))
		if p.Sensors != (sensorBank{}) {
			t.Fatal("no explicit consent")
		}
		risk := criminal
		if id == 1 {
			risk = suspect
		}
		setSafetyForTest(t, p, map[string]safetyLevel{criminal: safetyOff, suspect: safetyPartial}[risk])
		w.Command(p.ID, actionOn(p, &q.ship, risk))
		c := p.contactFor(q.ID)
		if c == nil {
			t.Fatal(p.notices)
		}
		steps(w, c.Total)
		if p.Law != (justice{}) || q.Shield != 100 {
			t.Fatal("punishment before lock")
		}
		w.Tick(nil)
		if p.Law.tag(*clock) != risk || p.Law.Weapons != *clock+60 || q.Shield >= 100 || q.Law != (justice{}) {
			t.Fatal(p.Law, q.Law, q.Shield)
		}
		if id == 1 && (p.escortGuard == nil || p.escortGuard.Name != "港务警备艇") {
			t.Fatal("missing low-security local response")
		}
		w.Command(p.ID, Command{Op: "cease"})
		acquireForTest(t, z, q, &p.ship)
		w.Command(q.ID, actionOn(q, &p.ship, ""))
		w.Tick(nil)
		if q.Law.tag(*clock) != "" || !p.Law.right(q.ID, *clock) || !q.Law.right(p.ID, *clock) || q.Law.Weapons != *clock+60 {
			t.Fatal("return fire", q.Law)
		}
		w.Command(q.ID, Command{Op: "dock"})
		if q.Action == "dock" {
			t.Fatal("illegal docking during weapons timer")
		}
		w.Command(q.ID, Command{Op: "cease"})
		*clock += 60
		w.Command(q.ID, Command{Op: "dock"})
		if q.Action != "dock" {
			t.Fatal("weapons timer did not expire", q.notices)
		}
	}
}

func TestJusticeInvitationAndStaleAuthorization(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p, q, observer := join(t, w, "mentor", 0), join(t, w, "student", 0), join(t, w, "guest", 0)
	invite := Command{Op: "duel", Target: q.ID, Origin: 1, Mode: "offer"}
	w.Command(p.ID, invite)
	reply := Command{Op: "duel", Target: p.ID, Origin: 1, Mode: "accept", Ref: q.Invite.Until}
	if q.Invite.From != p.ID || reply.Ref != *clock+30 {
		t.Fatal(q.Invite)
	}
	w.Command(observer.ID, reply)
	if p.Law.right(observer.ID, *clock) {
		t.Fatal("third party accepted")
	}
	w.Command(q.ID, reply)
	if q.Invite != (challenge{}) || !p.Law.right(q.ID, *clock) || !q.Law.right(p.ID, *clock) {
		t.Fatal("no reciprocal permit")
	}
	w.Command(p.ID, actionOn(p, &q.ship, ""))
	steps(w, 24)
	if p.Law.Weapons <= *clock || p.Law.tag(*clock) != "" || q.Shield >= 100 {
		t.Fatal(p.Self, q.Self)
	}
	w.Command(p.ID, Command{Op: "cease"})
	w.Command(q.ID, actionOn(q, &p.ship, ""))
	hp := p.Shield
	*clock += 301
	steps(w, 24)
	if q.Law.tag(*clock) != "" || q.Fire != "" || q.Sensors.Fire != "" || hp != p.Shield || q.Energy != 100 {
		t.Fatal("expired consent led to accidental crime", q.Self, p.Self)
	}
}

func TestJusticeCivilianAndOre(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSeam(t, w, "prospector", 0)
	z := p.grid
	setSafetyForTest(t, p, safetyOff)
	e := &z.rocks[2].Entity
	acquireForTest(t, z, p, e)
	prior := e.HP
	w.Command(p.ID, actionOn(p, e, "criminal"))
	steps(w, 6)
	if e.HP != prior || p.Fire != "" || p.Law != (justice{}) {
		t.Fatal("ore incorrectly lost hull")
	}
	for _, idx := range []int{3, 2} {
		ship := &z.crew[idx]
		p.ship.X, p.ship.Y, p.ship.Z = ship.X, ship.Y, ship.Z+2
		p.stats.Damage = 900
		p.cooldown = 0
		acquireForTest(t, z, p, &ship.Entity)
		w.Command(p.ID, actionOn(p, &ship.Entity, "criminal"))
		z.tracking(p)
		if ship.HP != 0 || ship.respawn <= 0 || p.Law.tag(*now) != criminal || p.Credits != 28500 || p.History.Defeats != 0 {
			t.Fatal("missing civilian settlement", idx, ship, p.Self)
		}
	}
	z.wreck(&Entity{Name: "试验", Kind: "pirate", X: p.ship.X, Y: p.ship.Y, Z: p.ship.Z})
	s := seek(t, z, "wreck")
	priorLaw := p.Law
	p.cooldown = 0
	acquireForTest(t, z, p, &s.Entity)
	w.Command(p.ID, actionOn(p, &s.Entity, ""))
	z.tracking(p)
	if z.objects[s.ID] != nil || p.Law != priorLaw || p.Credits != 28500 {
		t.Fatal("wreck policy")
	}
}

func TestAuthorityReviewGreatestBounty(t *testing.T) {
	w := New()
	time := justiceClock(w)
	p := onSurvey(t, w, "spent", 1, 13)
	p.Law.Standing = -503
	z := p.grid
	z.finishPirate(&z.crew[0].Entity, 1000, p)
	if p.Law.Review != *time+300 || p.Law.Bounty != 2400 || p.Law.Standing != -503 {
		t.Fatal(p.Law)
	}
	*time += 85
	z.finishPirate(&z.crew[1].Entity, 1000, p)
	p.commend(*time, 1200)
	if p.Law.Bounty != 3600 || p.Law.Review != *time+215 {
		t.Fatal(p.Law)
	}
	data := p.profile()
	w.Leave(p.ID)
	data.Orbit, data.Sector, data.X, data.Y, data.Z = 0, 0, 0, 0, 0
	data.Docked = true
	*time += 214
	if err := w.Join("spent", "spent", 0, data.encode()); err != nil {
		t.Fatal(err)
	}
	p = w.registry["spent"]
	w.Tick(nil)
	if p.Law.Standing != -503 || p.Law.Bounty != 3600 {
		t.Fatal(p.Law)
	}
	(*time)++
	w.Tick(nil)
	if p.Law.Standing != -498 || p.Law.Review != 0 || p.Law.Bounty != 0 || p.Law.tag(*time) != "outlaw" {
		t.Fatal(p.Law)
	}
	steps(w, 10)
	if p.Law.Standing != -498 {
		t.Fatal("double credit", p.Law)
	}
	p.Law.Standing = 499
	p.commend(*time, 3600)
	save := w.Leave("spent")
	*time += 1000
	if err := w.Join("spent", "spent", 0, save); err != nil {
		t.Fatal(err)
	}
	p = w.registry["spent"]
	if p.Law.Standing != 500 || p.Law.Review != 0 {
		t.Fatal(p.Law)
	}
	p.commend(*time, 2400)
	if p.Law.Bounty != 0 || p.Law.Review != 0 {
		t.Fatal(p.Law)
	}
	for _, bad := range []justice{{Review: 1}, {Review: 1, Bounty: 5400}, {Bounty: 1200}, {Review: -1, Bounty: 1800}, {Standing: -1010}, {Standing: 501}, {Intercept: -1}, {Intercept: 1 << 53}} {
		if bad.valid("spent") {
			t.Fatal("invalid review", bad)
		}
	}
}

func TestRepeatedPrismAndJurisdictions(t *testing.T) {
	w, p, q := exercise(t, prismDrive)
	w.Tick(nil)
	if p.Combat.Focus != 1 {
		t.Fatal(p.Combat)
	}
	for i := 0; i < 10; i++ {
		w.Command(p.ID, actionOn(p, &q.ship, ""))
		if p.Combat.Focus != 1 {
			t.Fatal("restarted active head")
		}
	}
	for i := 0; i < 9 && p.Combat.Focus == 1; i++ {
		w.Tick(nil)
	}
	if p.Combat.Focus != 2 {
		t.Fatal("no amplification", p.Combat)
	}
	for _, c := range []struct {
		sec       float64
		threshold int
	}{{.5, -450}, {.6, -400}, {.7, -350}, {.8, -300}, {.9, -250}, {1, -200}} {
		z := &sector{}
		z.info.Security = c.sec
		p.Law.Standing = c.threshold
		if !z.factionPursuit(p) {
			t.Fatal(c)
		}
		p.Law.Standing++
		if z.factionPursuit(p) {
			t.Fatal("overreach", c)
		}
	}
}

func TestAuthorityPursuitDockingAndThirdParty(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSurvey(t, w, "high-watcher", 0, 0)
	q := onSurvey(t, w, "nearby", 0, 0)
	z := p.grid
	if z.info.Security != .9 {
		t.Fatal(z.info)
	}
	for _, c := range []struct {
		standing        int
		pursuit, refuse bool
		public          string
	}{
		{-249, false, false, ""}, {-250, true, false, ""}, {-494, true, false, ""}, {-495, true, true, "outlaw"}, {-499, true, true, "outlaw"}, {-500, true, true, "outlaw"}, {-501, true, true, "outlaw"},
	} {
		p.Law = justice{Standing: c.standing}
		p.stop()
		z.dismissPatrol(p)
		if z.factionPursuit(p) != c.pursuit || z.held(p, "dock", *now) != c.refuse || z.held(p, "jump", *now) || p.Law.tag(*now) != c.public {
			t.Fatal("pursuit, docking and flag differ", c, p.Law)
		}
		order := actionOn(q, &p.ship, "")
		w.Command(q.ID, order)
		if (q.Sensors.Fire != "") != c.refuse {
			t.Fatal("incorrect public rights", c, q.Self)
		}
		q.clearSensors()
		w.Tick(nil)
		*now += 5
		w.Tick(nil)
		if (p.escortGuard != nil) != c.pursuit {
			t.Fatal("department dispatch", c)
		}
		if a := p.escortGuard; a != nil {
			if flag, immortal := z.disposition(&a.Entity, *now); flag != "marshal" || immortal || a.Shield <= 0 || a.Target != p.ID {
				t.Fatal(c, *a)
			}
		}
		w.Command(p.ID, Command{Op: "dock"})
		if (p.Action == "dock") == c.refuse {
			t.Fatal("actual docking order", c, p.Action)
		}
		if c.refuse {
			// Pilot boat guidance and an arrival with a preselected dock
			// cannot bypass the final approach check either.
			p.course("dock", z.port.ID)
			p.ship.X, p.ship.Y, p.ship.Z = z.port.X, z.port.Y, z.port.Z
			w.Tick(nil)
			if p.Docked || p.Action == "dock" {
				t.Fatal("arrival bypass", c)
			}
		}
	}
	p.Law = justice{Standing: -250}
	z.dismissPatrol(p)
	p.ship.X, p.ship.Y, p.ship.Z = z.port.X, z.port.Y, z.port.Z
	p.rest()
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 5)
	if !p.Docked || p.escortGuard != nil || p.Law.Response != 0 {
		t.Fatal("berth at pursuit threshold", p.Self)
	}
	// A long stop expires no faction status, but does not carry a local
	// response deadline into a later undock.
	*now += 200
	w.Command(p.ID, Command{Op: "undock"})
	w.Tick(nil)
	if p.Docked || p.PortClock.Guard == 0 || p.Law.Response != 0 || p.escortGuard != nil {
		t.Fatal("departure immunity", p.Law)
	}
	w.Command(p.ID, Command{Op: "approach", Target: z.port.ID})
	w.Tick(nil)
	if p.Docked || p.Law.Response != *now+5 || p.escortGuard != nil {
		t.Fatal("departure", p.Self)
	}
	*now += 5
	w.Tick(nil)
	if p.escortGuard == nil || p.escortGuard.Flag != "marshal" {
		t.Fatal(p.Law)
	}
	z.offense(p, &q.ship, criminal, *now)
	p.Law.Criminal = *now + 20
	w.Tick(nil)
	if p.escortGuard != nil || p.Law.Response != *now+5 {
		t.Fatal("marshal bypassed response", p.Law)
	}
	*now += 5
	w.Tick(nil)
	if p.escortGuard == nil || p.escortGuard.Flag != "police" || !z.held(p, "dock", *now) {
		t.Fatal("response priority", p.Self)
	}
	*now += 21
	w.Tick(nil)
	if p.escortGuard == nil || p.escortGuard.Flag != "police" || !z.held(p, "dock", *now) || p.Law.tag(*now) != "" {
		t.Fatal("overdue response conferred public rights", p.Law)
	}
	steps(w, 20)
	if p.Docked || !p.inCapsule() || p.Law.pending(*now) {
		t.Fatal("case did not resolve", p.Law)
	}
	// The criminal response ends with the hull. A patrolling marshal
	// resumes only after the pilot returns to a ship.
	steps(w, 6)
	if p.escortGuard != nil || p.Law.Response != 0 {
		t.Fatal("police attacked the capsule")
	}
	*now += 10
	z.dock(p)
	w.Command(p.ID, Command{Op: "starter", Mode: "school", Origin: p.berth() + 1})
	w.Command(p.ID, Command{Op: "board", Item: 0})
	if p.inCapsule() {
		t.Fatal("unable to rejoin in civilian ship", p.notices)
	}
	*now += 11
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "approach", Target: z.port.ID})
	w.Tick(nil)
	*now += 5
	w.Tick(nil)
	if p.escortGuard == nil || p.escortGuard.Flag != "marshal" || z.held(p, "dock", *now) {
		t.Fatal("ordinary marshal not restored", p.Law)
	}
	p.Law.Standing = -249
	w.Tick(nil)
	if p.escortGuard != nil || p.Law.Response != 0 {
		t.Fatal("stale pursuit", p.Self)
	}
	low := onSurvey(t, w, "outer-sun", 1, 0)
	low.Law.Standing = -500
	if low.grid.held(low, "dock", *now) || low.grid.factionPursuit(low) {
		t.Fatal("high-security rules applied to low")
	}
}
