package sim

import (
	"math"
	"testing"
)

func TestIndustrialOrbits(t *testing.T) {
	w := New()
	var counts [4]int
	minGap, minRange, minHeight := 100., math.Inf(1), 100.
	for system, star := range geo.Stars {
		home := &w.sectors[system]
		if home.objects == nil {
			home.init()
		}
		if home.field != nil || len(home.rocks) != 0 {
			t.Fatal("port", system)
		}
		for _, spec := range star.Belts {
			i, kind := spec[0], spec[1]
			z := home.arrival(i)
			if z.field == nil || z.field.primary != kind || z.gate.Kind == "gate" || z.port.Kind != "landmark" || len(z.rocks) != beltRocks || home.arrival(i) != z {
				t.Fatal(system, i)
			}
			for m, way := range star.Ways {
				if way[5] == 0 && m < star.Gates[0] {
					continue
				}
				d := orbitAU(system, i, m) * 149597870.7
				minRange = min(minRange, d)
				if d < 12000 || i != 2 && d < 100000 {
					t.Fatal("field overlaps travel volume", system, i, m, d)
				}
			}
			counts[kind]++
			raised := 0.
			rich := 0
			for j := range z.rocks {
				e := &z.rocks[j].Entity
				if e.Kind != "asteroid" || e.HP != e.MaxHP || e.MaxHP <= 0 || z.objects[e.ID] != e || e.Variant == iridium && star.Security >= .5 {
					t.Fatal("density", system, i, j, e)
				}
				if j >= ordinaryRocks && kind == e.Variant {
					rich++
				}
				if d := math.Hypot(e.X, e.Y); d < 16.9 {
					t.Fatal("ore in landing zone", system, i, j, d)
				}
				if d := math.Hypot(e.X, e.Y); d > 34 || d < 5 || math.Abs(e.Z) > 12 || distance(&z.port, e) < 7.1 || distance(&z.gate, e) < 5.3 {
					t.Fatal("approach", system, i, j, e)
				}
				raised = max(raised, math.Abs(e.Z))
				for k := 0; k < j; k++ {
					minGap = min(minGap, distance(e, &z.rocks[k].Entity))
				}
			}
			minHeight = min(minHeight, raised)
			if rich < 6 {
				t.Fatal("missing seam", system, i, rich)
			}
			home.outer[i-1] = nil
		}
	}
	if counts != [4]int{4096, 4096, 4096, 1820} || minGap < 5.6 || minHeight < 2.0 {
		t.Fatal(counts, minGap, minHeight)
	}
	t.Logf("belt counts %v, min distance to gate or station %.2f km, minimum outcrop clearance %.4f km, least elevation reach %.2f km", counts, minRange, minGap, minHeight)
}

func TestMiningTenderLifecycle(t *testing.T) {
	w := New()
	p := join(t, w, "crew", 0)
	transfer(t, w, p, 14)
	z := p.grid
	if z.field == nil || z.field.primary != titanium {
		t.Fatal("wrong field")
	}
	tender := &z.crew[3]
	total := func() int {
		n := 0
		for i := range z.rocks {
			n += z.rocks[i].HP
		}
		return n
	}
	before := total()
	full := 0
	loads := 0
	last := 0
	for i := 0; i < 1900; i++ {
		steps(w, 1)
		if tender.Units > last {
			target := z.objects[tender.Target]
			if tender.Units < bargeCapacity && (tender.Action != "mine" || target == nil || target.Variant != titanium || distance(target, &tender.Entity) > 2.00001) {
				t.Fatal(tender)
			}
			if tender.Units-last != 3 {
				t.Fatal("yield")
			}
		}
		if tender.Units < last {
			if last != bargeCapacity || tender.Units != 0 || distance(&z.port, &tender.Entity) > 1.36 {
				t.Fatal(last, tender)
			}
			full += last
			loads++
		}
		if before-total() != full+tender.Units || tender.Offer != 0 || p.balance(titanium) != 0 {
			t.Fatal("cargo accounting", i, before, total(), full, tender)
		}
		last = tender.Units
		if loads == 3 {
			break
		}
	}
	if loads != 3 {
		t.Fatal("stalled", tender)
	}
	for j := ordinaryRocks; j < len(z.rocks); j++ {
		r := &z.rocks[j]
		if z.extract(&r.Entity, r.MaxHP) <= 0 {
			t.Fatal(j)
		}
	}
	steps(w, 89)
	if tender.Action != "idle" || tender.Units != 0 {
		t.Fatal(tender)
	}
	steps(w, 1)
	if tender.Action != "approach" || z.objects[tender.Target].HP <= 0 {
		t.Fatal("regrowth", tender)
	}
}

func TestPlayersShareAndDepleteVein(t *testing.T) {
	w := New()
	p := join(t, w, "veinLeft", 0)
	q := join(t, w, "veinRight", 0)
	transfer(t, w, p, 14)
	z := p.grid
	r := &z.rocks[4]
	cmd := Command{Op: "mine", Target: r.ID}
	w.Command(q.ID, cmd)
	if q.Action == "mine" {
		t.Fatal("remote harvesting")
	}
	transfer(t, w, q, 14)
	if z != q.grid || r.Variant != titanium {
		t.Fatal("separate field")
	}
	for _, u := range []*pilot{p, q} {
		u.ship.X, u.ship.Y, u.ship.Z = r.X, r.Y, r.Z+5
		w.Command(u.ID, cmd)
	}
	steps(w, 1)
	if r.HP != r.MaxHP || p.balance(r.Variant) != 0 || q.balance(r.Variant) != 0 {
		t.Fatal("vertical separation ignored")
	}
	for _, u := range []*pilot{p, q} {
		u.ship.Z = r.Z + 1
	}
	n := p.stats.Mine + max(1, p.stats.Mine/2)
	r.HP = n + 1
	steps(w, p.contactFor(r.ID).Total)
	left, right := p.balance(titanium), q.balance(titanium)
	if min(left, right) != 1 || max(left, right) != n || r.HP != 0 || r.refill != 90 {
		t.Fatal(left, right, n, r)
	}
	w.Command(q.ID, cmd)
	steps(w, 1)
	if q.Action == "mine" || p.Action == "mine" {
		t.Fatal("depleted target retained")
	}
	steps(w, 89)
	if r.HP != r.MaxHP || z.objects[r.ID] != &r.Entity {
		t.Fatal(r)
	}
	w.Command(q.ID, cmd)
	if c := q.contactFor(r.ID); c == nil || c.Left == 0 {
		t.Fatal("new deposit reused depleted lock")
	}
	steps(w, 1+q.contactFor(r.ID).Total)
	if r.HP != r.MaxHP-n {
		t.Fatal(r, n)
	}
}
