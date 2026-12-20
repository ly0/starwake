package sim

import "fmt"

const stabilizerRole = "stabilizer"

func checkCoreBonuses() {
	if len(harbors.Systems.Stability) != 18 {
		panic("missing warp core bonuses")
	}
	for hull, parts := range harbors.Systems.Stability {
		if hull < 0 || hull >= hullCount || len(parts) == 0 || len(parts) > 2 {
			panic("invalid core bonus")
		}
		seen := map[int]bool{}
		for _, v := range parts {
			course, gain := v[0], v[1]
			if course < 0 || course >= subjectCount || seen[course] || gain < 1 || gain > 10 {
				panic("invalid stabilizing contribution")
			}
			seen[course] = true
		}
	}
}

func counterRole(role string) bool { return role == stabilizerRole || role == nullifierRole }

// Absolute points do not use the percentage stacking curve. Both schools
// of a dual-qualification hull contribute independently, including level 0.
func (p *pilot) naturalCore() int {
	if p.inCapsule() {
		return 0
	}
	strength := 0
	for _, part := range harbors.Systems.Stability[p.Active] {
		if part[0] == 0 {
			strength += part[1]
		} else {
			strength += part[1] * p.subject(part[0])
		}
	}
	return strength
}
func (p *pilot) coreStrength() int {
	if p.inCapsule() {
		return 0
	}
	n := p.naturalCore()
	if a := p.running(stabilizerRole); a != nil {
		n += a.n("stability")
	}
	return n
}

func (k meterRack) stabilizer() *article {
	for _, id := range k[16:] {
		if id > 0 {
			if a := product(id); a != nil && a.Role == stabilizerRole {
				return a
			}
		}
	}
	return nil
}
func (k meterRack) counterMultiplier(hull int, stat string) float64 {
	f := 1.
	if a := k.nullifier(); a != nil {
		f *= screenStat(hull, a, stat)
	}
	if a := k.stabilizer(); a != nil {
		f *= screenStat(hull, a, stat)
	}
	return f
}

func (p *pilot) counterPending(slot int, role string) string {
	if p.systems == nil {
		return ""
	}
	for i := range p.systems.slots {
		r := &p.systems.slots[i]
		if i == slot || r.ID <= 0 || r.Left+r.Cool <= 0 {
			continue
		}
		if a := product(r.ID); a != nil && a.Role == role {
			name := "反拦截器"
			if role == stabilizerRole {
				name = "跃迁核心稳定器"
			}
			return fmt.Sprintf("本舰%s仍在恢复 · %.1f 秒", name, float64(r.Left+r.Cool)*flightStep)
		}
	}
	return ""
}

// A wing serial belongs to a carrier. Two carriers can both have wing
// number one. Refreshing one wing never extends another wing's timer.
type pointSource struct {
	Owner  string
	Serial int
}
type pointPulse struct{ Power, Left int }

func (s *disruption) holdWing(source pointSource, power, span int) {
	if span <= 0 || power <= 0 {
		return
	}
	if s.pins == nil {
		s.pins = make(map[pointSource]pointPulse)
	}
	s.pins[source] = pointPulse{power, span}
	s.countPins(0)
}
func (s *disruption) countPins(ticks int) {
	s.total, s.Held = 0, 0
	for owner, q := range s.pins {
		q.Left -= ticks
		if q.Left <= 0 {
			delete(s.pins, owner)
			continue
		}
		s.Held = max(s.Held, q.Left)
		s.total += q.Power
		if ticks > 0 {
			s.pins[owner] = q
		}
	}
	if len(s.pins) == 0 {
		s.pins = nil
	}
}
func (s *disruption) wingPressure() int {
	if s.Held <= 0 {
		return 0
	}
	return max(1, s.total)
}
func (p *pilot) pointPressure() int {
	n := p.haze.wingPressure()
	if p.field != nil {
		n += p.field.points
	}
	return n
}
