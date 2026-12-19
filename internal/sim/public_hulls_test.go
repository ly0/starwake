package sim

import "testing"

func TestPublicHullClassification(t *testing.T) {
	for _, carrier := range []string{"marshal", "sentry"} {
		w := New()
		now := justiceClock(w)
		wanted := onSurvey(t, w, "red", 0, 0)
		defender := onSurvey(t, w, "other", 0, 0)
		z := wanted.grid
		risk := criminal
		if carrier == "sentry" {
			z.info.Security = .3
			risk = suspect
			wanted.Law.Suspect = *now + 900
			wanted.sentry = true
		} else {
			wanted.Law.Standing = -400
			wanted.Law.Response = *now
		}
		w.Tick(nil)
		a := wanted.escortGuard
		if a == nil || a.Flag != carrier || a.Immortal {
			t.Fatal("missing mobile unit", carrier, a)
		}
		setSafetyForTest(t, defender, safetyOff)
		defender.ship.X, defender.ship.Y, defender.ship.Z = a.X, a.Y, a.Z+2
		acquireForTest(t, z, defender, &a.Entity)
		if defender.Law != (justice{}) {
			t.Fatal("lock is not aggression")
		}
		defender.stats.Damage = 10000
		w.Command(defender.ID, actionOn(defender, &a.Entity, risk))
		z.tracking(defender)
		if defender.History.Defeats != 0 || defender.Credits != 28500 || defender.Law.tag(*now) != risk ||
			z.objects[a.ID] != nil || wanted.escortGuard != nil || defender.contactFor(a.ID) != nil ||
			a.HP != 0 || defender.Combat.Last != a.MaxHP+officerShield {
			t.Fatal(carrier, defender.Law, a, wanted.escortGuard, defender.Combat)
		}
		*now += reliefSeconds - 1
		w.Tick(nil)
		if wanted.escortGuard != nil {
			t.Fatal("too early")
		}
		*now++
		w.Tick(nil)
		replacement := wanted.escortGuard
		if replacement == nil || replacement.ID == a.ID || replacement == a || replacement.Flag != carrier ||
			replacement.HP != replacement.MaxHP || defender.contactFor(replacement.ID) != nil {
			t.Fatal("invalid replacement", replacement)
		}
	}
}
func TestPublicHullShieldAndCase(t *testing.T) {
	w := New()
	now := justiceClock(w)
	first := onSurvey(t, w, "first", 0, 0)
	other := onSurvey(t, w, "other", 0, 0)
	z := other.grid
	first.Law.Criminal = *now + 900
	w.Tick(nil)
	due := first.Law.Intercept
	*now += 5
	w.Tick(nil)
	a := first.escortGuard
	if a == nil || !responseHull(&a.Entity) || a.Immortal {
		t.Fatal("no police", a)
	}
	other.ship.X, other.ship.Y, other.ship.Z = a.X, a.Y, a.Z+1
	acquireForTest(t, z, other, &a.Entity)
	w.Command(other.ID, actionOn(other, &a.Entity, criminal))
	z.tracking(other)
	if other.Law != (justice{}) || a.Shield != officerShield {
		t.Fatal("safety bypass")
	}
	setSafetyForTest(t, other, safetyOff)
	other.stats.Damage = 50
	w.Command(other.ID, actionOn(other, &a.Entity, criminal))
	z.tracking(other)
	if other.Law.Criminal != *now+900 || a.Shield != officerShield-10 || other.Combat.Last != 10 ||
		z.effects[len(z.effects)-1].Amount != 10 || other.Law.Intercept != (*now+2)*1000 {
		t.Fatal("permitted contact did not register", other.Law, a, other.Combat)
	}
	z.applyResonance(other, &other.ship, &a.Entity, flowDrive, 900000)
	if a.HP != a.MaxHP || a.Shield != 0 || a.Target != first.ID || other.Combat.Last != officerShield-10 ||
		other.Fire != "" || z.policeHere != 1 || first.Law.Intercept != due {
		t.Fatal("case cancelled or unreported", a, first.Law, other.Combat)
	}
	if other.battle == nil || len(other.battle.Rows) != 2 || other.battle.Rows[0].Applied != (healthBands{10, 0, 0}) ||
		other.battle.Rows[1].Applied != (healthBands{officerShield - 10, 0, 0}) || z.targetBands(&a.Entity).Max != (healthBands{officerShield, 0, 0}) {
		t.Fatal("accounting on protected core", other.battle, z.targetBands(&a.Entity))
	}
	z.hitResponse(other, &a.Entity, 5000, "pulse", &other.ship)
	last := other.battle.Rows[len(other.battle.Rows)-1]
	if last.Effect != "immune" || last.Applied.sum() != 0 || other.Combat.Last != 0 {
		t.Fatal("immune core credited as damage", last)
	}
	steps(w, 6)
	if a.Shield != 12 {
		t.Fatal("recharge", a.Shield)
	}
	*now += 2
	steps(w, 22)
	if first.Docked || other.Docked || !first.inCapsule() || !other.inCapsule() || first.History.Losses != 1 || other.History.Losses != 1 || z.policeHere != 0 || z.watch == nil || z.watch.hull != a {
		t.Fatal("missing settlement", first.Docked, other.Docked, z.watch)
	}
	third := onSurvey(t, w, "observer", 0, 0)
	end := z.watch.Until
	z.applyResonance(third, &third.ship, &a.Entity, flowDrive, 900000)
	if a.Shield != 0 || z.watch.Until != end || a.Target != "" {
		t.Fatal("stationary post")
	}
	steps(w, 31)
	if a.Shield != officerShield || a.HP != a.MaxHP || z.watch.hull != a {
		t.Fatal("post recovery", a)
	}
}
