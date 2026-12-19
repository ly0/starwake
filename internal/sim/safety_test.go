package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

func safetyOrder(p *pilot, value safetyLevel) Command {
	return Command{Op: "safety", Mode: [...]string{"green", "yellow", "red"}[value],
		Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: int64(p.Safety) + 1}
}

func setSafetyForTest(t *testing.T, p *pilot, value safetyLevel) {
	t.Helper()
	p.grid.world.Command(p.ID, safetyOrder(p, value))
	if p.Safety != value {
		t.Fatal("safety setting lost", p.Safety, value)
	}
}

func TestSafetyConsentMatrix(t *testing.T) {
	w := New()
	now := justiceClock(w)
	cases := 0
	for _, area := range []int{0, 1} {
		p := join(t, w, "one", area)
		q := join(t, w, "two", area)
		if p.Safety != safetyFull {
			t.Fatal("fresh pilot not protected")
		}
		p.ship.X, p.ship.Y, p.ship.Z = -22, -24, 2
		q.ship.X, q.ship.Y, q.ship.Z = -24, -24, 2
		for _, level := range []safetyLevel{safetyFull, safetyPartial, safetyOff} {
			setSafetyForTest(t, p, level)
			for _, op := range []string{"attack", "cycle"} {
				for _, status := range []string{"protected", "criminal", "suspect", "outlaw", "duel"} {
					p.clearSensors()
					p.stop()
					p.Law, q.Law = justice{}, justice{}
					switch status {
					case "criminal":
						q.Law.Criminal = *now + 20
					case "suspect":
						q.Law.Suspect = *now + 20
					case "outlaw":
						q.Law.Standing = -750
					case "duel":
						if !reciprocate(p, q, *now) {
							t.Fatal("duel")
						}
					}
					risk := ""
					if status == "protected" {
						risk = criminal
						if area == 1 {
							risk = suspect
						}
					}
					want := risk == "" || level == safetyOff || level == safetyPartial && area == 1
					order := actionOn(p, &q.ship, risk)
					order.Op = op
					w.Command(p.ID, order)
					if (p.Sensors.Fire == q.ID) != want || (p.Action == "attack") != (want && op == "attack") ||
						(p.contactFor(q.ID) != nil) != want || p.Energy != 100 || p.Law.tag(*now) != "" {
						t.Fatal(area, level, op, status, p.Action, p.Sensors, p.Law)
					}
					cases++
				}
			}
		}
		w.Leave(q.ID)
		w.Leave(p.ID)
	}
	t.Log(cases, "ordered contacts, consent and risk verified")
}

func TestSafetyRestorationAndStaleChanges(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSurvey(t, w, "pilot", 0, gateGrid(0, 1))
	saved := w.Save(p.ID)
	if bytes.Contains(saved, []byte("Safety")) {
		t.Fatal("zero value changed v1")
	}
	red := safetyOrder(p, safetyOff)
	for _, cmd := range []Command{{Op: "safety", Mode: "red"}, {Op: "safety", Origin: 1, Item: red.Item, Ref: 1, Mode: "off"}, {Op: "safety", Origin: 1, Item: red.Item + 1, Ref: 1, Mode: "red"}, {Op: "safety", Origin: 2, Item: red.Item, Ref: 1, Mode: "red"}} {
		w.Command(p.ID, cmd)
		if p.Safety != safetyFull {
			t.Fatal("changed outside current decision", cmd)
		}
	}
	setSafetyForTest(t, p, safetyPartial)
	w.Command(p.ID, red)
	if p.Safety != safetyPartial || p.Law != (justice{}) {
		t.Fatal("stale setting applied")
	}
	setSafetyForTest(t, p, safetyOff)
	p.Law.Weapons = *now + 32
	current := w.Leave(p.ID)
	if !bytes.Contains(current, []byte(`"Safety":2`)) {
		t.Fatal("missing pilot setting")
	}
	if err := w.Join("pilot", "pilot", 0, bytes.Replace(current, []byte(`"Safety":2`), []byte(`"Safety":3`), 1)); err == nil {
		t.Fatal("accepted unknown safety level")
	}
	if err := w.Join("pilot", "pilot", 0, current); err != nil {
		t.Fatal(err)
	}
	p = w.registry["pilot"]
	if p.Safety != safetyOff || !bytes.Equal(current, w.Save(p.ID)) {
		t.Fatal("setting lost on reload")
	}
	setSafetyForTest(t, p, safetyFull)
	if p.Law.Weapons != *now+32 {
		t.Fatal("protecting future actions cleared a timer")
	}
	w.Leave(p.ID)
	if err := w.Join("pilot", "pilot", 0, saved); err != nil || w.registry["pilot"].Safety != safetyFull {
		t.Fatal("legacy profile", err)
	}
	for _, level := range []safetyLevel{safetyPartial, safetyOff} {
		s := Self{Type: "self", Safety: level}
		var v Self
		if b := s.packet(true); IsPackedSelf(b) || json.Unmarshal(b, &v) != nil || v.Safety != level {
			t.Fatal("S3 owner preference dropped")
		}
	}
}

func TestSafetyRevokeAndKeepTrack(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := join(t, w, "one", 0)
	q := join(t, w, "two", 0)
	p.ship.X, p.ship.Y, p.ship.Z = -22, -24, 2
	q.ship.X, q.ship.Y, q.ship.Z = -24, -24, 2
	setSafetyForTest(t, p, safetyOff)
	cmd := actionOn(p, &q.ship, criminal)
	cmd.Op = "attack"
	w.Command(p.ID, cmd)
	c := p.contactFor(q.ID)
	if c == nil {
		t.Fatal("acquisition missing")
	}
	steps(w, c.Total)
	if c.Left != 1 {
		t.Fatal("not at final step", c.Left)
	}
	setSafetyForTest(t, p, safetyPartial)
	if p.Action != "idle" || p.Sensors.Fire != "" || p.consent != "" {
		t.Fatal("pending order retained")
	}
	steps(w, 4)
	if !p.grid.hasFix(p, &q.ship) || p.Law != (justice{}) || q.Shield != q.MaxShield || p.Energy != 100 {
		t.Fatal("acquisition caused an offense")
	}
	setSafetyForTest(t, p, safetyOff)
	w.Tick(nil)
	if p.Fire != "" || p.Energy != 100 {
		t.Fatal("relaxing protection replayed a request")
	}
	w.Command(p.ID, Command{Op: "orbit", Target: q.ID})
	w.Command(p.ID, cmd)
	w.Tick(nil)
	if p.Law.tag(*now) != criminal || p.Fire == "" {
		t.Fatal("no first cycle", p.Self)
	}
	setSafetyForTest(t, p, safetyFull)
	hp := q.Shield
	if p.Fire != "" || p.Action != "orbit" || p.Law.Criminal != *now+900 {
		t.Fatal("failed to preserve independent orders")
	}
	steps(w, 16)
	if hp != q.Shield {
		t.Fatal("continued after revocation")
	}
	// A stale internal intent must not bypass the final activation check.
	p.consent = criminal
	if p.grid.commitCycle(p, &q.ship, *now) {
		t.Fatal("unsafe reactivation")
	}
}

func TestSafetyShieldAssistance(t *testing.T) {
	w := New()
	now := justiceClock(w)
	for _, area := range []int{0, 1} {
		p := join(t, w, "tender", area)
		q := join(t, w, "vessel", area)
		r := join(t, w, "private-foe", area)
		p.Active = 6
		p.setStats()
		p.ship.X, p.ship.Y, p.ship.Z = 21, 22, 10
		q.ship.X, q.ship.Y, q.ship.Z = 21, 22, 12
		q.Shield = 1
		q.regenDelay = 200
		z := p.grid
		review := Command{Op: "aidCheck", Target: q.ID, Origin: area + 1, Item: z.info.Orbit, Ref: 717}
		send := Command{Op: "activate", Target: q.ID, Item: 3, Slot: z.info.Orbit + 1, Origin: area + 1}
		for _, test := range []struct {
			law  justice
			want string
		}{
			{justice{}, ""}, {justice{Criminal: *now + 60}, criminal},
			{justice{Suspect: *now + 60}, suspect}, {justice{Standing: -620}, suspect},
		} {
			q.Law = test.law
			if got := z.assistanceRisk(p, q, *now); got != test.want {
				t.Fatal(got, test.want)
			}
		}
		q.Law = justice{}
		if !reciprocate(q, r, *now) {
			t.Fatal("missing engagement")
		}
		risk := criminal
		if area == 1 {
			risk = suspect
		}
		chk := w.Command(p.ID, review)
		if bytes.Contains(chk, []byte(r.ID)) || !bytes.Contains(chk, []byte(risk)) || p.Sensors.Link != "" {
			t.Fatal("review leaked or committed", string(chk))
		}
		send.Mode = risk
		w.Command(p.ID, send)
		if p.Sensors.Link != "" || p.contactFor(q.ID) != nil {
			t.Fatal("unprotected aid")
		}
		setSafetyForTest(t, p, safetyOff)
		w.Command(p.ID, send)
		if p.Sensors.Link != q.ID {
			t.Fatal("not queued", p.notices)
		}
		setSafetyForTest(t, p, safetyFull)
		if p.Sensors.Link != "" || p.linkRisk != "" {
			t.Fatal("pending aid retained")
		}
		if !reciprocate(p, r, *now) || z.assistanceRisk(p, q, *now) != "" {
			t.Fatal("shared coverage")
		}
		q.Law.Weapons = *now + 21
		send.Mode = ""
		w.Command(p.ID, send)
		if p.Sensors.Link != q.ID {
			t.Fatal("lawful queue")
		}
		q.Law.Suspect = *now + 30
		steps(w, p.contactFor(q.ID).Total+1)
		if p.Energy != 100 || q.Shield != 1 || p.Law.tag(*now) != "" || p.CD[2] != 0 {
			t.Fatal("changed status should not project")
		}
		setSafetyForTest(t, p, safetyPartial)
		w.Command(p.ID, send)
		if q.Shield != 1 {
			t.Fatal("no explicit risk acknowledgement")
		}
		send.Mode = suspect
		w.Command(p.ID, send)
		if q.Shield != 1+p.stats.Link || p.Energy != 78 || p.Law.Weapons != *now+21 || p.Law.Suspect != *now+900 || p.Law.Criminal != 0 {
			t.Fatal("aid settlement", q.Shield, p.Law, p.notices)
		}
		w.Leave(p.ID)
		w.Leave(q.ID)
		w.Leave(r.ID)
	}
}
