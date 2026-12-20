package sim

import (
	"fmt"
	"math"
	"slices"
)

const (
	signalCourse = 290
	lastWallCode = 8339
)

func signalMount(a *article) bool {
	return a != nil && a.Branch == "control" && a.ID >= 5350 && a.ID <= 5362
}
func wallCode(a *article) bool {
	return a != nil && a.Role == "wallCode" && a.ID >= 8335 && a.ID <= lastWallCode
}

// Channel order is gravimetric, ladar, magnetometric, radar. The eight
// founding hulls and local autonomous craft predate the fleet register.
func (z *sector) waveChannel(e *Entity) int {
	if q := z.players[e.ID]; q != nil {
		if q.Active >= legacyShips && q.Active < hullCount {
			return harbors.Sensors[q.Active-legacyShips][0]
		}
		if q.Active >= 0 && q.Active < legacyShips {
			return [legacyShips]int{1, 3, 4, 2, 1, 2, 3, 4}[q.Active]
		}
		return 1
	}
	return 1 + (e.Variant & 3)
}

type projectionRead struct {
	Slot   int     `json:"slot"`
	Role   string  `json:"role"`
	Block  string  `json:"block,omitempty"`
	Reach  int     `json:"reach"`
	Scale  float64 `json:"scale"`
	Power  float64 `json:"power"`
	Chance float64 `json:"chance,omitempty"`
}
type activeReading struct {
	Target string  `json:"target"`
	LeftMS int     `json:"leftMS"`
	Role   string  `json:"role"`
	Power  float64 `json:"power"`
	Chance float64 `json:"chance,omitempty"`
	Hit    bool    `json:"hit"`
}

// Each shot outlives a "stop repeating" command, but needs the original
// seat, target object, lock, permissions and unaltered magazine stamp.
// The result of a jammer roll never gets sampled again within a cycle.
type towerLink struct {
	deck                *fireDeck
	target              *Entity
	slot, weapon, stamp int
	hit                 bool
	beam                projectionRead
	until               uint64
	endMS               int64
}

func (z *sector) beamRead(d *fireDeck, i int) *activeReading {
	for _, b := range z.projections {
		if b.deck != d || b.slot != i || b.until <= z.world.frame || !z.wallVisible(b.target) {
			continue
		}
		left := min(int(b.until-z.world.frame)*TickMS, int(b.endMS-z.world.gateTime()))
		if left > 0 {
			return &activeReading{b.target.ID, left, b.beam.Role, waveNumber(b.beam.Power), b.beam.Chance, b.hit}
		}
	}
	return nil
}
func (z *sector) calculateBeam(base, e *Entity, a, code *article, i int) projectionRead {
	return z.beamSolution(wallSpec{}, base, e, a, code, i)
}
func (z *sector) beamSolution(v wallSpec, base, e *Entity, a, code *article, i int) projectionRead {
	reach, fall := v.projection(a)
	r := projectionRead{Slot: i, Role: a.Role, Reach: int(math.Round(reach)), Scale: 1}
	if !waveTarget(e, a) || e.Kind == "drone" && (a.Role == "distort" || a.Role == "interdict") {
		r.Block = "目标不接受此项投射"
		return r
	}
	if code != nil {
		if !wallCode(code) || wallCapacity(a, code) != 1 {
			r.Block = "脚本与设备不相容"
			return r
		}
		if code.n("cutDrive") != 0 {
			r.Reach = r.Reach * (100 + code.n("scramReachPct")) / 100
			r.Role = "shackle"
		}
	}
	d := distance(base, e)*1000 - float64(r.Reach)
	if d > 1e-6 {
		f := fall
		if f <= 0 {
			r.Block = "超出投射范围"
			return r
		}
		r.Scale = math.Exp2(-d * d / (f * f))
	}
	q := z.players[e.ID]
	switch a.Role {
	case "dampen":
		if q != nil {
			r.Scale *= q.signalScale("dampen")
		}
		r.Power = -a.Stats["target"] * r.Scale
	case "illuminate":
		r.Power = a.Stats["bloomPct"] * r.Scale
	case "web":
		r.Power = -a.Stats["speedPct"] * r.Scale
	case "distort":
		if q != nil {
			r.Scale *= q.signalScale("castDisrupt")
		}
		r.Power = -a.Stats["optimalPct"] * r.Scale
	case "interdict":
		r.Power = a.Stats["points"]
	case "jammer":
		if q != nil && q.jamShield() {
			r.Block = "目标对电子干扰免疫"
			return r
		}
		if code != nil {
			k := "sidePct"
			if code.n("tune") == z.waveChannel(e) {
				k = "channelPct"
			}
			r.Scale *= 1 + code.Stats[k]/100
		}
		r.Power = a.Stats["jamPower"] * r.Scale
		r.Chance = min(1, r.Power/z.waveStrength(e))
	}
	if r.Power <= 0 {
		r.Block = "目标抵抗了投射"
	}
	return r
}
func (z *sector) startProjection(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, i int, e *Entity, now, ms int64, repeat bool) string {
	part := x.Parts[i]
	a, base := product(part.Item), &z.posts[x.ID].Entity
	r := z.beamSolution(v, base, e, a, product(part.Clip.Charge), i)
	if r.Block != "" {
		return r.Block
	}
	next := x.clone()
	if why := next.spendShell(i, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	stamp := next.Parts[i].Clip.Stamp
	if repeat {
		d.repeats[i] = wallTrigger{mount: a.ID, ammo: part.Clip.Charge, stamp: stamp, subject: e, id: e.ID}
	}
	frame := z.world.frame
	hit := r.Role != "jammer" || waveRoll(base.ID, e.ID, i, frame) < r.Chance
	duration := a.n("cycleMS")
	z.projections = slices.DeleteFunc(z.projections, func(b *towerLink) bool { return b.deck.post == d.post && b.slot == i })
	z.projections = append(z.projections, &towerLink{d, e, i, a.ID, stamp, hit, r, frame + 1 + uint64(systemSteps(duration)), ms + int64(duration)})
	p := d.helm
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	if q := z.principal(e); q != nil {
		p.PendingTrace, q.PendingTrace = now+900, now+900
		q.fresh = true
	}
	if r.Role == "jammer" {
		state := "干扰未命中"
		if hit {
			state = "干扰命中"
		}
		p.notice(fmt.Sprintf("%s · %s · %s · 本轮命中率 %.1f%%", a.Name, e.Name, state, 100*r.Chance))
	}
	z.radiating, p.fresh, z.fresh = true, true, true
	return ""
}

func (z *sector) towerSignals(frame uint64, now int64, next map[*Entity]*signalField) map[*Entity]*signalField {
	if len(z.projections) == 0 {
		return next
	}
	ms := z.world.gateTime()
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	live := z.projections[:0]
	for _, b := range z.projections {
		d, e := b.deck, b.target
		if frame >= b.until || ms >= b.endMS || z.fireDecks[d.post] != d || z.wallRight(e, now) != "" {
			continue
		}
		t, x, post := d.contact(e.ID), h.Yards[d.post], z.posts[d.post]
		if t == nil || t.ref != e || t.Left != 0 || post == nil || post.disabled || z.deckBlock(h, x, d.helm, now) != "" || b.slot >= len(x.Parts) {
			continue
		}
		part := x.Parts[b.slot]
		if !part.On || part.Done > now || part.Clip.Stamp != b.stamp || part.Item != b.weapon {
			continue
		}
		a, base := product(part.Item), &post.Entity
		gap := distance(base, e) * 1000
		if gap > float64(x.wallParameters(d.helm, now).Distance) || a.n("lossM") == 0 && gap > float64(b.beam.Reach)+1e-6 {
			continue
		}
		if q := z.players[e.ID]; b.beam.Role == "jammer" && q != nil && q.jamShield() {
			continue
		}
		live = append(live, b)
		if !b.hit {
			continue
		}
		if next == nil {
			next = make(map[*Entity]*signalField)
		}
		s := next[e]
		if s == nil {
			s = &signalField{}
			next[e] = s
		}
		left := min(int(b.until-frame), systemSteps(int(b.endMS-ms)))
		s.project(base, b.beam, a, left)
	}
	clear(z.projections[len(live):])
	z.projections = live
	return next
}

func (b *signalField) project(base *Entity, r projectionRead, a *article, left int) {
	power := r.Power
	amount := power / 100
	switch r.Role {
	case "shackle":
		b.scram = true
		fallthrough
	case "interdict":
		b.points += int(power)
	case "web":
		b.pull = append(b.pull, amount)
	case "illuminate":
		b.paint = append(b.paint, amount)
	case "dampen":
		b.fog = append(b.fog, amount)
	case "distort":
		b.shear = append(b.shear, amount)
		b.decoy = append(b.decoy, -a.Stats["velocityPct"]*r.Scale/100)
		if b.disruption == nil {
			b.disruption = &weaponShift{}
		}
		b.disruption.add(a, r.Scale/100)
	case "jammer":
		b.jams = append(b.jams, base.ID)
		b.blind = b.blind || rippleMount(a)
		power = 0
	}
	b.count++
	span, effect := a.n("cycleMS"), r.Role
	if rippleMount(a) {
		span, effect = a.n("effectMS"), a.Role
	}
	b.noteSource(waveSource{base.ID, base.Name, effect, left, systemSteps(span), waveNumber(power)})
}

// Keep duration and damage application separate from velocity. Ordinary
// ship disruptors and tower projectors share the same optimal / velocity
// stacking families; only the composite weapon adds these four factors.
type weaponShift struct {
	falloff, flight, blast, speed                      []float64
	rangeFactor, timeFactor, radiusFactor, speedFactor float64
}

func (b *weaponShift) add(a *article, k float64) {
	b.falloff = append(b.falloff, -a.Stats["falloffPct"]*k)
	b.flight = append(b.flight, -a.Stats["flightPct"]*k)
	b.blast = append(b.blast, a.Stats["blastSizePct"]*k)
	b.speed = append(b.speed, -a.Stats["blastSpeedPct"]*k)
}
func (b *weaponShift) combine() {
	b.rangeFactor = stacking(b.falloff, -1)
	b.timeFactor = stacking(b.flight, -1)
	b.radiusFactor = stacking(b.blast, 1)
	b.speedFactor = stacking(b.speed, -1)
}
func (b *weaponShift) ratio(name string) float64 {
	switch name {
	case "falloffBonus":
		return b.rangeFactor
	case "explosionDelayBonus":
		return b.timeFactor
	case "aoeCloudSizeBonus":
		return b.radiusFactor
	case "aoeVelocityBonus":
		return b.speedFactor
	}
	return 1
}
