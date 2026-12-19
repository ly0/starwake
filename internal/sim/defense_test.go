package sim

import (
	"slices"
	"testing"
)

func TestWardRoster(t *testing.T) {
	w := New()
	now := justiceClock(w)
	banners := map[string]bool{}
	groups := map[[4]int]bool{}
	for id := 0; id < SectorCount+reachCount; id++ {
		s := w.hub.createSite(id, skirmish, fieldTier(id, skirmish, 1), *now)
		v := groupFor(s, s.Way)
		if v == nil || *groupFor(s, s.Way) != *v || v.pressure < 1 || v.pressure > 3 {
			t.Fatal(id, v)
		}
		banners[v.Banner] = true
		for wave := 1; wave <= 3; wave++ {
			roles := v.pattern(wave)
			var byRole [4]int
			if len(roles) == 0 || len(roles) > 6 || !slices.Equal(roles, v.pattern(wave)) {
				t.Fatal(id, roles)
			}
			for _, role := range roles {
				if role < 1 || role > 4 {
					t.Fatal("bad kind", role)
				}
				byRole[role-1]++
				name, hp, shield := v.parameters(role)
				if name == "" || hp <= 0 || shield < 0 || id >= SectorCount && shield > 0 {
					t.Fatal(id, name, hp, shield)
				}
			}
			groups[byRole] = true
			if (wave == 3) != (byRole[3] == 1) {
				t.Fatal("warden", roles)
			}
		}
	}
	for k := range 5 {
		s := w.hub.createSite(0, abyss, 3, *now)
		s.Weather = k
		levels := map[int]bool{}
		for j := 0; j < 3; j++ {
			v := groupFor(s, s.Way+j)
			banners[v.Banner] = true
			levels[v.flavor] = true
		}
		if len(levels) != 3 {
			t.Fatal("repeated depth")
		}
	}
	if len(groups) < 10 || len(banners) < 9 {
		t.Fatal(len(groups), banners)
	}
	t.Logf("%d banners • %d groupings", len(banners), len(groups))
}
func TestWardBehaviour(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "tender", 0, 0)
	teachDeck(t, w, p, 25, 1)
	airframe(t, w, p, patrolOne(), 1)
	p.grid.command(p, Command{Op: "undock"})
	s := w.hub.createSite(SectorCount, skirmish, 1, *now)
	w.hub.setSite(s)
	w.shiftRealm(p, mouth{s.Realm, s.Way}, 4)
	z := p.grid
	steps(w, 20)
	r := z.space.raid
	if r == nil || !r.automata() || len(r.units) != 2 {
		t.Fatal("missing watch")
	}
	q := sounding(t, w, p, Command{}, true)
	if q.Room == nil || q.Room.Ward == nil || q.Room.Ward.Banner != r.ward.Banner {
		t.Fatal("unknown watch")
	}
	a := r.units[0]
	if a.Shield != 0 {
		t.Fatal("shield")
	}
	before := a.HP
	z.hitInvader(p, &a.Entity, 7)
	steps(w, 15)
	if a.HP >= before || a.HP <= before-7 {
		t.Fatal("repair", before, a.HP)
	}
	airOrder(t, w, p, Command{Mode: "launch"}, true)
	d := p.air[1]
	if z.patrolAir(r, a, p) {
		t.Fatal("uncommitted drone")
	}
	d.mode = "engage"
	d.Target = a.ID
	d.mark = &a.Entity
	d.X, d.Y, d.Z = a.X+1, a.Y, a.Z
	hp := d.HP + d.Shield
	a.cooldown = 0
	if z.patrolAir(r, a, p) || d.HP+d.Shield != hp || a.Target == d.ID {
		t.Fatal("C1 contact should stay on ships")
	}
	high := SectorCount
	for nightClass(high) != 4 {
		high++
	}
	s4 := w.hub.createSite(high, skirmish, 4, *now)
	detachment := &encounter{ward: groupFor(s4, s4.Way)}
	if !z.patrolAir(detachment, a, p) || a.Target != d.ID || d.HP+d.Shield >= hp {
		t.Fatal("missed active craft")
	}
	d.mode = "recall"
	if z.patrolAir(detachment, a, p) {
		t.Fatal("pursued recalled craft")
	}
	beatSurvey(t, w, p)
	if z.space.raid != nil || !w.hub.stage(s.Realm, s.Way).clearing(s.Way) {
		t.Fatal("clear")
	}
}
