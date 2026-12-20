package sim

import (
	"fmt"
	"math"
	"slices"
)

const ringRole = "ringPulse"

func ringDevice(a *article) bool { return a != nil && a.Role == ringRole }

// Fleet membership is trusted server metadata. Only commands that make a
// roster decision should receive a copy. A single-ship launch never consumes it.
func (c Command) UsesRoster() bool {
	if c.Op != "systemCycle" {
		return true
	}
	a := mounted(c.Value)
	if a == nil {
		return false
	}
	switch a.Role {
	case "shelter", "towLine", "leapDrive", "leapField", "bridge", "industryBridge", "cloneLine":
		return true
	}
	return a.Branch == "commandHead"
}

type ringView struct {
	Piece   *prismPiece `json:"piece,omitempty"`
	Cost    float64     `json:"cost"`
	Cycle   int         `json:"cycle"`
	Fast    int         `json:"fast"`
	Shell   int         `json:"shell"`
	Cutoff  int         `json:"cutoff"`
	Nearest string      `json:"nearest,omitempty"`
	Gap     int         `json:"gap"`
	Heat    float64     `json:"heat"`
	Chance  float64     `json:"chance"`
	Wear    int         `json:"wear"`
	Hot     bool        `json:"hot"`
	Count   int         `json:"count"`
	Risk    int         `json:"risk"`
	Drones  int         `json:"drones"`
	Charges int         `json:"charges"`
}

func (p *pilot) ringCycleMS(a *article, hot bool) int {
	delay := a.Stats["cycleMS"] * (1 - .05*float64(p.subject(154)))
	if hot {
		delay *= 1 + .01*a.factor("overloadSelfDurationBonus")*(1+p.skyShift(5))
	}
	return max(TickMS, int(math.Round(delay)))
}
func ringSpectrum(a *article) [4]float64 {
	return [4]float64{a.factor("emDamage"), a.factor("thermalDamage"), a.factor("kineticDamage"), a.factor("explosiveDamage")}
}
func ringMinimum(a *article) int          { return max(5000, a.n("radiusM")) }
func ringBarrier(e *Entity) bool          { return e.Kind == "station" || e.Kind == "gate" || e.Kind == "rail" }
func ringRadius(p *pilot, a *article) int { return a.n("radiusM") + p.ship.RimM }

// There is no targeting request. Test clearances against the real collision
// rims, including vertical separation. These are the only grid objects that
// can prevent ignition. Area-resistant citadels never trigger a criminal flag.
func (z *sector) ringPermit(p *pilot, a *article, d *ringView) string {
	if schoolSpace(z.info.ID) {
		return "学区内禁止启用范围震波器"
	}
	if p.invulnerable() || p.receiving() {
		return "请先解除航行保护或应急保护"
	}
	cutoff := ringMinimum(a)
	best := math.Inf(1)
	var barrier *Entity
	for _, b := range z.objects {
		if !ringBarrier(b) {
			continue
		}
		dist := distance(&p.ship, b)
		if dist < best || dist == best && barrier != nil && b.ID < barrier.ID {
			barrier, best = b, dist
		}
	}
	if barrier != nil {
		if d != nil {
			d.Nearest = barrier.Name
			d.Gap = int(math.Round(best*1000)) - cutoff
		}
		if best*1000+1e-6 < float64(cutoff) {
			return fmt.Sprintf("距%s边缘至少需 %d m，还差 %d m", barrier.Name, cutoff, int(math.Ceil(float64(cutoff)-best*1000-1e-6)))
		}
	}
	if z.info.Security > 0 && p.Safety != safetyOff {
		return "有治安管辖时，只有关闭交战保护才能启用震波器"
	}
	return ""
}

func (z *sector) ringRead(p *pilot, a *article, slot int) (*ringView, string) {
	v := &ringView{Cost: a.Stats["drawGJ"], Cycle: p.ringCycleMS(a, false), Fast: p.ringCycleMS(a, true), Shell: ringRadius(p, a),
		Cutoff: ringMinimum(a), Heat: p.highTemperature(), Chance: p.heatRisk(0), Wear: int(p.Equipment.Wear[p.Active][slot]), Hot: p.Ranks[20] > 0}
	block := z.ringPermit(p, a, v)
	if p.Docked {
		return v, ""
	}
	now := z.world.now()
	for _, e := range z.objects {
		if e == &p.ship || distance(&p.ship, e)*1000 > float64(a.n("radiusM"))+1e-6 {
			continue
		}
		if e.Kind == probeKind {
			v.Charges++
			continue
		}
		if q := z.principal(e); q != nil && q.masked() {
			continue
		}
		if risk, ok := z.ringLiability(p, e, now); ok {
			v.Count++
			if risk != "" {
				v.Risk++
			}
			if e.Kind == "drone" && e.Principal == p.ID {
				v.Drones++
			}
		}
	}
	return v, block
}

// The consent covers the whole sphere and is bound to this grid and setup.
// Checking every cycle prevents auto-repeat from bypassing a later safety change.
func (z *sector) checkRing(p *pilot, a *article, c Command) string {
	if c.Mode != "radial" || c.Target != "" || c.Trade != 0 || len(c.Party) != 0 || c.Price != 0 || c.Note != "" && c.Note != "hot" || c.Charge != 0 || c.RunID != 0 || c.Pulse != 1 && c.Pulse != 2 {
		return "请确认范围、航区和本轮交战风险"
	}
	if c.Note == "hot" && p.Ranks[20] < 1 {
		return "超载需要热力学 I"
	}
	if p.Equipment.Wear[p.Active][c.Slot] >= 100 {
		return "震波器已烧毁，需先维修"
	}
	return z.ringPermit(p, a, nil)
}

// Area damage is independent of lock range, optical calibration and speed.
// Cloaked ships can take the pulse, but transit, gate and berth shields hold.
// Neither a hidden contact nor an exact location is returned by ringRead.
func (z *sector) ringLiability(p *pilot, e *Entity, now int64) (string, bool) {
	if e == nil || e == &p.ship || e.Docked || e.Action == "slip" || e.Action == "cross" {
		return "", false
	}
	tag, immune := z.disposition(e, now)
	if immune {
		return "", false
	}
	switch e.Kind {
	case "player", "drone":
		if z.stationWing(e) != nil {
			risk := z.liability(p, e, now)
			return risk, risk != forbidden
		}
		q := z.principal(e)
		if q == nil || q.Hull <= 0 || q.Docked || q.crossing() || q.Action == "slip" || q.receiving() {
			return "", false
		}
		if e.Kind == "player" && (q.sheltered() || q.invulnerable()) {
			return "", false
		}
		if e.Kind == "drone" && e.HP <= 0 {
			return "", false
		}
		if q == p || tag != "" || p.Law.right(q.ID, now) {
			return "", true
		}
		if e.Kind == "player" && q.inCapsule() && z.info.Security > 0 {
			return criminal, true
		}
	case "pirate", "raider", "warden":
		return "", e.HP > 0
	case "guard", "trader":
		if e.HP <= 0 {
			return "", false
		}
	case "vacant":
		if e.HP <= 0 || z.vacant[e.ID] == nil {
			return "", false
		}
		if e.Principal == p.ID {
			return "", true
		}
	case "depot":
		if e.HP <= 0 {
			return "", false
		}
		if e.Principal == p.ID || z.info.Security <= 0 {
			return "", true
		}
		return suspect, true
	default:
		// Wrecks, orbit markers, docking infrastructure and invulnerable
		// scenery are not victims. Field probes have their own hit-point pool.
		return "", false
	}
	if z.info.Security >= .5 {
		return criminal, true
	}
	if z.info.Security > 0 {
		return suspect, true
	}
	return "", true
}

type ringContact struct {
	target *Entity
	risk   string
}

func (z *sector) ringContacts(p *pilot, a *article, now int64) []ringContact {
	var out []ringContact
	for _, e := range z.objects {
		if e == &p.ship || distance(&p.ship, e)*1000 > float64(a.n("radiusM"))+1e-6 {
			continue
		}
		if risk, ok := z.ringLiability(p, e, now); ok {
			out = append(out, ringContact{e, risk})
		}
	}
	// Snapshot all eligible victims before the first hull loss can free a pod
	// or recall drones. Civil penalties are applied in descending severity.
	slices.SortFunc(out, func(x, y ringContact) int {
		if x.risk != y.risk {
			if x.risk == criminal || y.risk == "" {
				return -1
			}
			return 1
		}
		if x.target.ID < y.target.ID {
			return -1
		}
		if x.target.ID > y.target.ID {
			return 1
		}
		return 0
	})
	return out
}

func (z *sector) fireRing(p *pilot, a *article, r *systemRun) {
	now := z.world.now()
	space := ringRadius(p, a)
	center := p.position()
	origin := millimetres(center)
	burst := fireZone{Shape: ringRole, Sender: p.ID, Weapon: a.ID, Key: r.Key, Radius: space, From: origin, To: origin}
	z.impact(&p.ship, &p.ship, "discharge", 0)
	z.effects[len(z.effects)-1].Burst = &burst
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds+int64((r.Length*TickMS+999)/1000))
	spectrum := ringSpectrum(a)
	raw := int(math.Round(spectrum[0] + spectrum[1] + spectrum[2] + spectrum[3]))
	contacts := z.ringContacts(p, a, now)
	hits := z.blastProbes(center, float64(space)/1000, raw)
	missiles := z.interceptProjectiles(center, float64(space)/1000, raw)
	missiles += z.cutOrdnance(center, float64(space)/1000, spectrum)
	prior := z.salvo
	defer func() { z.salvo = prior }()
	count := 0
	for _, c := range contacts {
		e := c.target
		if z.objects[e.ID] != e {
			continue
		}
		if c.risk != "" {
			z.offense(p, e, c.risk, now)
		}
		hot := 0
		if r.Heated {
			hot = 1
		}
		z.salvo = z.chamber(p, e, flowDrive, 1<<r.Slot, hot)
		z.salvo.unit, z.salvo.lens, z.salvo.base, z.salvo.efficiency = a.ID, 0, raw, 100
		damage := raw
		if q := z.principal(e); q != nil && q != p {
			if c.risk == "" && z.info.Security > 0 {
				reciprocate(p, q, now)
			}
			p.PendingTrace, q.PendingTrace = now+900, now+900
			q.fresh = true
			if e.Kind == "player" {
				damage = q.localHealth(adjusted(damage, q.weatherDamage(a)), -1)
			}
		}
		if z.battle != nil {
			damage = z.battle.applyResistance(e, spectrum, damage)
		}
		z.weaponHit(p, &p.ship, e, damage, "pulse", 1)
		count++
	}
	p.notice(fmt.Sprintf("%s · 波及 %d 个目标 · 命中探针 %d · 拦截飞弹 %d", a.Name, count, hits, missiles))
	z.fresh = true
}

// Intersect the pulse with each moving missile at this frame. The shell is
// instantaneous: a later rocket crossing the same point takes no damage.
// A hit that exhausts its structure removes both flight and future impact.
func (z *sector) interceptProjectiles(center axis3, radius float64, damage int) int {
	if damage <= 0 || radius <= 0 {
		return 0
	}
	hits := 0
	next := z.transitEffects[:0]
	for _, x := range z.transitEffects {
		if x.phase == tideDrive && x.sender != nil && x.target != nil {
			point := axis3{x.From[0], x.From[1], x.From[2]}
			hp := 70
			if x.rocket != nil {
				point = x.rocket.point
				if b := product(x.solution.charge); b != nil && b.factor("hp") > 0 {
					hp = int(b.factor("hp"))
				}
			} else if x.End > x.Start && z.world.frame > x.Start {
				t := min(1., float64(z.world.frame-x.Start)/float64(x.End-x.Start))
				point = point.add(flightCenter(x.target).sub(point).mul(t))
			}
			if point.sub(center).length() <= radius+1e-9 {
				x.intercepted += damage
				if x.intercepted >= hp {
					x.sender.Combat.Queued = max(0, x.sender.Combat.Queued-1)
					hits++
					continue
				}
			}
		}
		next = append(next, x)
	}
	clear(z.transitEffects[len(next):])
	z.transitEffects = next
	return hits
}

// Rerunning a briefing, reconnecting, or changing the salvager cannot
// reroll a site. Each physical container or terminal room has one draw.
func (s surveySite) pulseLot(goods stockpile, i int) {
	if schoolSpace(s.Realm) {
		return
	}
	kind := farKind(s.Way)
	origin, chance := 0, 0 // chances per thousand
	if kind == artifact || kind == derelict {
		if i < 0 || i > 4 || s.Caches&(1<<i) == 0 {
			return
		}
		origin, chance = 5, 6+2*s.Tier
	} else {
		if i != s.Rooms {
			return
		}
		switch kind {
		case skirmish:
			origin, chance = 1, 65+5*s.Tier
		case recess:
			origin, chance = 2, 80+6*s.Tier
		case compound:
			origin, chance = 3, 50+10*s.Tier
		case expeditionTrail:
			if s.Log == nil || s.Log.Stage != s.Log.Parts || s.Log.Parts <= 0 {
				return
			}
			origin, chance = 4, 25+6*s.Tier
		default:
			return
		}
	}
	roll := riftMix(int(s.ID)+104729, origin*71+i)
	if roll%1000 >= uint32(chance) {
		return
	}
	var candidates []int
	for _, id := range byBranch["radialPulse"] {
		a := product(id)
		if !a.Field || a.n("pulseOrigin") != origin {
			continue
		}
		if kind == compound && a.n("pulseSize") > min(4, 2+s.Tier/3) {
			continue
		}
		candidates = append(candidates, id)
	}
	if len(candidates) > 0 {
		goods.add(candidates[int(riftMix(int(roll), s.Realm+37))%len(candidates)], 1)
	}
}
