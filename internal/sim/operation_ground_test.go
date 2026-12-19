package sim

import (
	"math"
	"testing"
)

func TestOperationSceneryContact(t *testing.T) {
	var faces, hits, clear, steps int
	for i := 1; i < len(operationPlans); i++ {
		z := &sector{objects: make(map[string]*Entity)}
		g := &operationGrid{record: &operationRecord{ID: 1, Plan: i}}
		z.battle = g
		g.installWorks(z)
		s := z.solid()
		if s.model == nil || s.model != g.body.model || g.ground == nil || !g.ground.Immortal || z.objects[g.ground.ID] != g.ground || s.model.reach != g.ground.rim() {
			t.Fatal("missing ground", i)
		}
		if s.center.length()-s.model.reach < opPayKM {
			t.Fatal("control zone obstructed", i)
		}
		for _, h := range portLibrary().radius {
			if s.center.length()-s.model.reach-h < 32 {
				t.Fatal("warp boundary obstructed", i, h)
			}
		}
		tested, openings, contacts := 0, 0, 0
		faces += s.model.count
		f := freeFlight{s, .035, localLimitKM}
		r := s.model.reach
		for x := -8; x <= 8; x++ {
			for y := -8; y <= 8; y++ {
				if x*x+y*y > 70 {
					continue
				}
				pos := s.center.add(axis3{float64(x) * .11 * r, float64(y) * .11 * r, -r - .2})
				track := axis3{z: 2*r + .4}
				stop := s.cast(pos, track, f.radius)
				if !stop.hit() {
					openings++
					continue
				}
				tested++
				if stop.fraction <= 0 || stop.fraction >= 1 || math.Abs(stop.normal.length()-1) > .0001 {
					t.Fatalf("bad contact %d %+v", i, stop)
				}
				if contacts > 2 || stop.normal.z > -.15 {
					continue
				}
				// Steady 450 m/s through the last 45 metres before metal. The
				// actual motion step must stop at the same spot as the ray.
				impact := pos.add(track.mul(stop.fraction))
				ship := impact.sub(axis3{z: .045})
				v := axis3{z: .45}
				path := f.step(ship, v, envelope{.45, 3}, v)
				if path.contacts < 1 || path.first.sub(impact).length() > .003 || path.v.dot(stop.normal) < -.001 {
					t.Fatalf("missed surface %d %+v %+v", i, impact, path)
				}
				contacts++
			}
		}
		if tested < 4 || openings < 1 || contacts == 0 {
			t.Fatal("implausible contact chart", i, tested, openings, contacts)
		}
		hits += tested
		clear += openings
		steps += contacts
	}
	t.Logf("works=%d faces=%d ray hits=%d empty paths=%d motion steps=%d", len(opGrounds)-1, faces, hits, clear, steps)
}
