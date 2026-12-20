package sim

import (
	"fmt"
	"math"
	"slices"
	"strings"
)

func rippleMount(a *article) bool {
	return a != nil && a.Branch == "control" && a.ID >= 5363 && a.ID <= 5369
}
func (x *stead) hasRipple(id int) bool {
	return slices.ContainsFunc(x.Parts, func(r hardpoint) bool { return r.Item == id })
}

// Payment and consent fix an absolute three-dimensional point. Hulls are
// sampled only at discharge. Nothing in a pulse follows a moving reticle.
type rippleShot struct {
	base              Entity
	post              int64
	helm              string
	serial            int64
	at                axis3
	item, stamp, left int
}
type rippleField struct {
	anchor     Entity
	node       int64
	at         axis3
	radius     float64
	item, left int
	serial     int64
}
type rippleHit struct {
	origin *Entity
	target *Entity
	item   int
	until  uint64
	beam   projectionRead
}

func (z *sector) startRipple(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, c Command, now, ms int64) string {
	base := z.posts[x.ID].Entity
	part := x.Parts[c.Slot]
	a := product(part.Item)
	at := axis3{c.X, c.Y, c.Z}
	if !fitsChart(hostStar(z.realm()), z.info.Orbit, at.x, at.y, at.z) || at.sub(flightCenter(&base)).length() > base.rim()+a.Stats["reach"]*.001+1e-9 {
		return "标定点超出建筑投射范围"
	}
	if schoolSpace(z.info.ID) {
		return "学区禁止空域投射"
	}
	if a.Role == "rippleBubble" && !z.mobileAllowed() {
		return "当前空域不能建立干扰场"
	}
	if why := x.duplicateRipple(c.Slot); why != "" {
		return why
	}
	next := x.clone()
	if why := next.spendShell(c.Slot, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	b := &rippleShot{base: base, post: x.ID, helm: d.helm.ID, serial: int64(z.world.launchSeq.Add(1)), at: at, item: a.ID, stamp: next.Parts[c.Slot].Clip.Stamp, left: systemSteps(a.n("warningMS"))}
	z.ripples = append(z.ripples, b)
	z.setLoaded()
	p := d.helm
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	p.notice(fmt.Sprintf("%s · 已固定空域 · %d 秒后投射", a.Name, a.n("warningMS")/1000))
	p.fresh, z.fresh = true, true
	return ""
}

// Existing inventories may predate the one-per-type rule. Keep their
// property safe while enforcing one working installation of each type.
func (x *stead) duplicateRipple(i int) string {
	for _, p := range x.Parts[:i] {
		if p.On && p.Item == x.Parts[i].Item {
			return "同种涟波已有一台在前序机架上线"
		}
	}
	return ""
}
func (b *rippleShot) warning() fireZone {
	a := product(b.item)
	return fireZone{Shape: "ripple", Sender: b.base.ID, Key: b.serial, Weapon: b.item, From: millimetres(flightCenter(&b.base)), To: millimetres(b.at), Warmup: systemSteps(a.n("warningMS")), Remain: b.left, Delay: b.left, FuseMS: b.left * TickMS, Radius: a.n("radiusM")}
}
func (b *rippleField) warning() fireZone {
	point := millimetres(b.at)
	return fireZone{Shape: "rippleField", Sender: b.anchor.ID, Key: b.serial, Weapon: b.item, From: point, To: point, Remain: b.left, FuseMS: b.left * TickMS, Radius: int(math.Round(1000 * b.radius))}
}
func (z *sector) stillCharging(b *rippleShot, now int64) bool {
	post := z.posts[b.post]
	if post == nil || post.disabled || post.HP <= 0 || post.ID != b.base.ID {
		return false
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.Yards[b.post]
	if x == nil || !x.built(now) || !x.warm() || x.received(now) || x.Retirement > 0 || x.wallRestriction(product(b.item)) != "" {
		return false
	}
	for i, q := range x.Parts {
		if q.Item == b.item && q.On && q.Done <= now && q.Clip.Stamp == b.stamp && x.duplicateRipple(i) == "" {
			return true
		}
	}
	return false
}
func (z *sector) advanceRipples(frame uint64, now int64) {
	if len(z.wakes)+len(z.ripples) == 0 {
		return
	}
	z.wakes = slices.DeleteFunc(z.wakes, func(f *rippleField) bool { f.left--; return f.left <= 0 })
	z.ripples = slices.DeleteFunc(z.ripples, func(b *rippleShot) bool {
		if !z.stillCharging(b, now) {
			if p := z.players[b.helm]; p != nil {
				p.notice("涟波中止 · 设备离线或失去供能，冷却继续")
			}
			return true
		}
		b.left--
		if b.left > 0 {
			return false
		}
		z.releaseRipple(b, frame, now)
		return true
	})
	z.setLoaded()
	z.fresh = true
}
func (z *sector) createWake(weapon int, at axis3, rangeM, span int) {
	serial := int64(z.world.launchSeq.Add(1))
	anchor := Entity{ID: fmt.Sprintf("wake-%x", serial), Kind: "wake", Name: "跃迁封锁场", X: at.x, Y: at.y, Z: at.z, Immortal: true}
	z.wakes = append(z.wakes, &rippleField{anchor: anchor, at: at, node: -z.world.hub.nets.serial.Add(1), item: weapon, serial: serial, left: span, radius: float64(rangeM) * .001})
	z.setLoaded()
}
func (z *sector) releaseRipple(b *rippleShot, frame uint64, now int64) {
	a := product(b.item)
	f := b.warning()
	f.Shape = "rippleHit"
	z.impact(&b.base, &b.base, "discharge", 0)
	z.effects[len(z.effects)-1].Burst = &f
	p := z.players[b.helm]
	if a.Role == "rippleBubble" {
		z.createWake(b.item, b.at, a.n("radiusM"), systemSteps(a.n("effectMS")))
		if p != nil {
			p.notice("跃迁封锁场已成形 · 离开球面可恢复跃迁")
		}
		return
	}
	hits := 0
	victims := make([]*Entity, 0)
	for _, e := range z.objects {
		if z.wallPolicy(e, now, true) != "" || flightCenter(e).sub(b.at).length() > a.Stats["radiusM"]*.001+e.rim()+1e-9 {
			continue
		}
		victims = append(victims, e)
	}
	slices.SortFunc(victims, func(i, j *Entity) int { return strings.Compare(i.ID, j.ID) })
	for _, e := range victims {
		if !z.hitRipple(b, e, frame, now, p) {
			continue
		}
		if q := z.players[e.ID]; q == nil || !q.masked() {
			hits++
		}
	}
	if p != nil {
		p.notice(fmt.Sprintf("%s · 命中 %d 个可见目标", a.Name, hits))
	}
}
func (z *sector) hitRipple(b *rippleShot, e *Entity, frame uint64, now int64, p *pilot) bool {
	a := product(b.item)
	if a.Role == "rippleDrain" {
		if !z.activeBus(e) {
			return false
		}
		amount := int(math.Round(a.Stats["neutralGJ"] * z.signatureScale(e, a.Stats["filterM"])))
		if amount <= 0 {
			return false
		}
		z.neutralize(&b.base, p, a, e, amount, now)
		return true
	}
	role := map[string]string{"rippleDampen": "dampen", "rippleWeb": "web", "rippleIlluminate": "illuminate", "rippleDistort": "distort", "rippleJammer": "jammer"}[a.Role]
	if role == "" {
		return false
	}
	// Reuse the receiver model without the targeted device's range falloff.
	// The impact sphere was checked against the target's live hull above.
	signal := *a
	signal.Role = role
	r := z.calculateBeam(e, e, &signal, nil, 0)
	if r.Block != "" || role == "jammer" && waveRoll(b.base.ID, e.ID, int(b.serial), frame) >= r.Chance {
		return false
	}
	end := frame + uint64(systemSteps(a.n("effectMS")))
	// An area debuff renews its own duration. Independent targeted beams
	// retain their own stacking rules and may coincide with the burst.
	z.shocks = slices.DeleteFunc(z.shocks, func(q rippleHit) bool { return q.target == e && q.item == b.item })
	z.shocks = append(z.shocks, rippleHit{&b.base, e, b.item, end, r})
	z.setLoaded()
	z.radiating = true
	if q := z.players[e.ID]; q != nil {
		if p != nil {
			p.PendingTrace = now + 900
		}
		q.PendingTrace = now + 900
		q.fresh = true
		q.notice(fmt.Sprintf("受到 %s · 持续 %d 秒", a.Name, a.n("effectMS")/1000))
		if q.masked() {
			return true
		}
	}
	z.impact(&b.base, e, "jam", 0)
	return true
}
func (z *sector) shockSignals(frame uint64, next map[*Entity]*signalField) map[*Entity]*signalField {
	if len(z.shocks) == 0 {
		return next
	}
	z.shocks = slices.DeleteFunc(z.shocks, func(r rippleHit) bool {
		e := r.target
		if frame >= r.until || z.objects[e.ID] != e || e.Docked || e.MaxHP > 0 && e.HP <= 0 {
			return true
		}
		if q := z.players[e.ID]; q != nil && q.jamShield() && r.beam.Role == "jammer" {
			return true
		}
		if next == nil {
			next = make(map[*Entity]*signalField)
		}
		if next[e] == nil {
			next[e] = &signalField{}
		}
		next[e].project(r.origin, r.beam, product(r.item), int(r.until-frame))
		return false
	})
	if len(z.shocks) == 0 {
		z.setLoaded()
	}
	return next
}
