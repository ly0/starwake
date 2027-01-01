package sim

import (
	"encoding/json"
	"math"
	"slices"
)

// All data in the targeting bank is private to its pilot. A bracket,
// fleet broadcast or navigation order is not a sensor lock.
const lockChannels = 14

func (p *pilot) channelsWith(bonus int) int {
	if p.inCapsule() || codex.Hulls[p.Active].NoLock {
		return 0
	}
	if p.Active < legacyShips {
		return 4
	}
	return min(lockChannels, p.cell(2)+bonus)
}

func (p *pilot) channelLimit() int {
	return p.channelsWith(int(p.running("triage").factor("maxLockedTargetsBonus")))
}

// Retain the four physical channels on the wire for old receivers,
// and only send the extra slots as they are filled.
func (v sensorBank) MarshalJSON() ([]byte, error) {
	n := len(v.Tracks)
	for n > 4 && v.Tracks[n-1].ID == "" {
		n--
	}
	type detail sensorBank
	return json.Marshal(struct {
		*detail
		Visible []sensorContact `json:"tracks"`
	}{(*detail)(&v), v.Tracks[:n]})
}

type receiver struct {
	Resolution int `json:"resolution"` // mm
	Signature  int `json:"signature"`  // m
	Range      int `json:"range"`      // km
}

func (p *pilot) receiver() receiver {
	if p.inCapsule() {
		return receiver{Signature: 25}
	}
	r := codex.Hulls[p.Class].Receiver
	extra := p.stats.Scan - codex.Hulls[p.Class].Scan
	r.Resolution = int(math.Round(float64(r.Resolution) * (1 + .05*float64(p.Ranks[8])) * (1 + .15*float64(extra))))
	if a := p.shade(false); a != nil {
		r.Resolution = max(1, int(math.Round(float64(r.Resolution)*a.Stats["acuity"])))
	}
	r.Range = int(math.Round(float64(r.Range) * (1 + .05*float64(p.Ranks[5]))))
	return r
}

func (z *sector) signature(e *Entity) int {
	n := z.observedSize(e)
	if z.shelf != nil && z.localWind(e).cloud == mistCyan {
		n *= 4
	}
	return n
}
func (z *sector) observedSize(e *Entity) int {
	size := z.unmarkedSize(e)
	b := z.spectra[e]
	if q := z.players[e.ID]; q != nil {
		b = q.field
		if q.systems != nil {
			size = adjusted(size, q.fieldBloom())
		}
		if q.phaseDrive() {
			size *= 6
		}
	}
	if b != nil {
		size = max(1, int(math.Round(float64(size)*b.size)))
	}
	return size
}
func (z *sector) unmarkedSize(e *Entity) int {
	if e.Kind == bombKind && flightRound(e.Variant) {
		return product(e.Variant).n("signature")
	}
	if e.Kind == probeKind && sphereRound(e.Variant) {
		return product(e.Variant).n("signature")
	}
	if fleetContact(e) && e.Class >= 0 && e.Class < hullCount {
		return codex.Hulls[e.Class].Receiver.Signature
	}
	if e.Livery == opLivery && (e.Kind == "raider" || e.Kind == "warden" || e.Kind == "trader") {
		if e.Variant == opPostVariant+9 {
			return 400
		}
		if e.Class >= 0 && e.Class < hullCount {
			return codex.Hulls[e.Class].Receiver.Signature
		}
	}
	if q := z.players[e.ID]; q != nil {
		size := q.stats.Receiver.Signature
		if q.haze.Fade > 0 {
			size = size * (100 + q.haze.Glow) / 100
		}
		if q.SlingMS > 0 {
			size = size * 250 / 100
		}
		return max(1, int(math.Round(float64(size)*q.sizeFactor())))
	}
	switch e.Kind {
	case "station":
		return 8500
	case "silo":
		return 400
	case "signalNode":
		return controlRadiusM
	case "habitat":
		// Do not infer a signature from the model's collision envelope.
		if v := product(e.Variant); v != nil && v.deployable() && v.n("radius") > 0 {
			return v.n("radius")
		}
		return 160
	case "gate":
		return 3400
	case "asteroid":
		return 1200
	case "pirate":
		return 45 + 20*e.Variant
	case "raider":
		return 54
	case "warden":
		return 260
	case "drone":
		if _, u, d := z.airborne(e); d != nil {
			v := product(u.Model)
			_, glow, _ := d.boostStats(v, z.world.frame)
			return max(1, adjusted(v.n("radius"), glow))
		}
		return 22
	case "guard":
		return 93
	case "trader", "convoy", "freighter":
		if job := portJob(e); job != nil {
			return job.signature
		}
		return 230
	case "wreck":
		return 75
	default:
		return 160
	}
}

// Resolution is in millimetres and signature is in metres. Round up
// once, at acquisition. Never let the rendering rate or a duplicate
// command advance or reset a running scan.
func acquisitionTicks(resolution, signature int) int {
	s := math.Asinh(float64(max(1, signature)))
	return max(1, int(math.Ceil(40000/(float64(max(1, resolution))*s*s*flightStep))))
}

type sensorContact struct {
	Layers    condition `json:"layers,omitzero"`
	ID        string    `json:"id,omitempty"`
	Signature int       `json:"signature,omitempty"`
	Total     int       `json:"total,omitempty"`
	Left      int       `json:"left,omitempty"`
	Waiting   bool      `json:"waiting,omitempty"`
	ref       *Entity   // an id can be reused after a departure
	starting  bool
}

type sensorBank struct {
	Runs       [channelCount]string        `json:"runs,omitzero"`
	Tracks     [lockChannels]sensorContact `json:"tracks"`
	Fire       string                      `json:"fire,omitempty"`
	Link       string                      `json:"link,omitempty"`
	Extracting bool                        `json:"extracting,omitempty"`
}

func (p *pilot) contactFor(id string) *sensorContact {
	for i := range p.Sensors.Tracks {
		if c := &p.Sensors.Tracks[i]; c.ID == id && id != "" {
			return c
		}
	}
	return nil
}

func (p *pilot) release(c *sensorContact) {
	id := c.ID
	p.breakBeams(id)
	if p.salvagers != nil {
		for i, x := range p.salvagers {
			if x.object != nil && x.object.ID == id {
				p.salvagers[i] = recoveryCycle{}
			}
		}
	}
	if p.stats.Equipment != nil {
		p.stopAt(id)
	} else if p.Sensors.Fire == id || p.Fire == id {
		p.holdFire()
	}
	if p.Sensors.Link == id {
		p.Sensors.Link, p.linkRisk = "", ""
	}
	*c = sensorContact{}
	if p.Target == id && (p.Action == "attack" || p.Action == "mine") {
		p.stop()
	}
	p.fresh = true
}

func (p *pilot) holdFire() {
	p.Sensors.Runs = [channelCount]string{}
	p.circuits = [channelCount]channelRun{}
	p.consent = ""
	p.displayUntil = 0
	p.Combat.Focus = 0
	p.Fire, p.Sensors.Fire = "", ""
}

func (p *pilot) clearSensors() {
	p.breakBeams("")
	p.salvagers = nil
	p.Sensors, p.linkRisk = sensorBank{}, ""
	p.holdFire()
}

func (z *sector) scannable(p *pilot, e *Entity) bool {
	return z.canAddress(p, e, false)
}

// Replying to a challenge is bilateral consent and does not acquire a
// sensor lock. Only a visible ship on a departure lane can receive this
// reply through its guard. Attack and aid orders still need a normal fix.
func (z *sector) canAddress(p *pilot, e *Entity, reply bool) bool {
	if fleetContact(e) && ((z.armada != nil && z.armada.over) || (z.assault != nil && z.assault.result != "")) {
		return false
	}
	if e == nil || e.Kind == catchKind || e.Action == "slip" || e == &p.ship || p.Docked || p.veiled() || (p.Optics.Calibrate != 0 && p.Optics.Calibrate > z.world.gateTime()) || p.crossing() || p.Action == "slip" {
		return false
	}
	if q := z.players[e.ID]; q != nil {
		visible := !q.sheltered() || reply && q.PortClock.Guard > 0 && !q.Tether.Active && q.Tether.Guard == 0
		return !q.Docked && visible && !q.masked() && !q.crossing() && q.Action != "slip" && q.Hull > 0
	}
	return e.MaxHP == 0 || e.HP > 0
}

func (z *sector) hasFix(p *pilot, e *Entity) bool {
	if !z.scannable(p, e) || !p.canSense(e.ID) {
		return false
	}
	t := p.contactFor(e.ID)
	return t != nil && t.ref == e && !t.Waiting && t.Left == 0 && distance(&p.ship, e) <= p.radioReach()
}

// Only an order that can fly into range may reserve a waiting channel.
// A manual lock, a stationary cycle or a shield transfer never moves a hull.
func (z *sector) acquire(p *pilot, e *Entity, closeIn bool) bool {
	if p.channelLimit() == 0 {
		p.notice("当前载具不具备目标锁定系统")
		return false
	}
	if p.Optics.Calibrate != 0 && p.Optics.Calibrate > z.world.gateTime() {
		p.notice("光隐解除后感应器正在重校")
		return false
	}
	if !z.scannable(p, e) {
		if e != nil && z.players[e.ID] != nil && z.players[e.ID].sheltered() {
			if z.players[e.ID].PortClock.Guard > 0 {
				p.notice("目标处于离港保护中")
			} else if z.players[e.ID].Tether.Active {
				p.notice("目标处于城塞系留保护中")
			} else {
				p.notice("目标处于跳跃抵达保护中")
			}
		} else {
			p.notice("目标不可锁定")
		}
		return false
	}
	if !p.canSense(e.ID) {
		if p.fieldEffect("castBlind") != nil || p.field != nil && p.field.blind {
			p.notice("范围阻塞中，暂时不能锁定目标")
		} else {
			p.notice("感应干扰中，仅可锁定正在干扰你的信号源")
		}
		return false
	}
	wait := distance(&p.ship, e) > p.radioReach()
	if wait && !closeIn {
		p.notice("目标超出锁定距离")
		return false
	}
	if existing := p.contactFor(e.ID); existing != nil {
		if existing.ref == e {
			return true
		}
		p.release(existing)
	}
	for i := range p.Sensors.Tracks[:p.channelLimit()] {
		c := &p.Sensors.Tracks[i]
		if c.ID != "" {
			continue
		}
		sig := z.signature(e)
		n := acquisitionTicks(p.scanResolution(), sig)
		p.uncover()
		if !wait && p.sheltered() {
			p.releaseJump(z.world.now())
			p.castLoose()
		}
		*c = sensorContact{ID: e.ID, Signature: sig, Total: n, Left: n, Waiting: wait, ref: e, starting: true}
		p.fresh = true
		return true
	}
	p.notice("锁定通道已满，请先解除一个目标")
	return false
}

func (z *sector) lockCommand(p *pilot, c Command) {
	if c.Origin != p.sector+1 || c.Item != z.info.Orbit {
		p.notice("航区已变化，请重新选定目标")
		return
	}
	drop := c.Op == "unlock"
	if c.Targets == nil {
		z.directLock(p, c.Target, drop)
		return
	}
	// Validate the whole gesture before it can release any running group
	// or cancel gate protection. The sender supplies neither a scan time
	// nor a success flag. A manoeuvring target may leave the area before
	// delivery, so all live sensor checks still apply to each contact.
	if c.Target != "" || len(c.Targets) == 0 || len(c.Targets) > lockChannels ||
		c.Value != p.Active+1 || c.Ref < 0 || uint64(c.Ref) > z.world.frame || z.world.frame-uint64(c.Ref) > 5000/TickMS {
		p.notice("框选已失效，请重新选定目标")
		return
	}
	for i, id := range c.Targets {
		if id == "" || len(id) > 64 || id == p.ID || slices.Contains(c.Targets[:i], id) {
			p.notice("框选目标无效，请重新选定")
			return
		}
	}
	for _, id := range c.Targets {
		z.directLock(p, id, drop)
	}
}

func (z *sector) directLock(p *pilot, id string, drop bool) {
	if drop {
		if t := p.contactFor(id); t != nil {
			p.release(t)
		}
		return
	}
	// A manual channel is an active sensor order, just like a queued
	// cycle. Rejected locks and passive selection preserve the receiver.
	if z.acquire(p, z.objects[id], false) && p.receiving() {
		p.unmoor()
		p.notice("主动锁定已解除离门保护")
	}
}

func (z *sector) requestFire(p *pilot, e *Entity, closeIn bool) bool {
	if a := p.stats.Equipment; a != nil && a.Group == 0 {
		p.notice("没有已启用的交战装备")
		return false
	}
	if !z.acquire(p, e, closeIn) {
		return false
	}
	// A repeated packet may change approach versus on-course tracking;
	// it must not break a held prism, recycle a flight or reset a scan.
	if p.Fire == e.ID && z.hasFix(p, e) || p.Sensors.Fire == e.ID && !z.hasFix(p, e) {
		return true
	}
	p.holdFire()
	if z.hasFix(p, e) {
		p.Fire = e.ID
	} else {
		p.Sensors.Fire = e.ID
	}
	return true
}

func (z *sector) checkContacts(p *pilot, advance bool) {
	if p.Sensors == (sensorBank{}) {
		return
	}
	if p.Docked || p.crossing() || p.Action == "slip" {
		p.clearSensors()
		return
	}
	for i := range p.Sensors.Tracks {
		c := &p.Sensors.Tracks[i]
		if c.ID == "" {
			continue
		}
		e := z.objects[c.ID]
		if i >= p.channelLimit() || e == nil || c.ref != e || !z.scannable(p, e) || !p.canSense(e.ID) {
			p.release(c)
			continue
		}
		if distance(&p.ship, e) > p.radioReach() {
			if c.Waiting && p.Target == c.ID && (p.Action == "mine" || p.Action == "attack") {
				continue
			}
			p.release(c)
			p.notice("超出锁定距离 · " + e.Name)
			continue
		}
		if !advance || c.Left == 0 {
			continue
		}
		if c.Waiting && p.sheltered() {
			p.releaseJump(z.world.now())
			p.castLoose()
		}
		c.Waiting = false
		// Show the whole acquisition interval, even if the command
		// arrived just before the first simulation boundary.
		if c.starting {
			c.starting = false
		} else {
			c.Left--
		}
		p.fresh = true
		if c.Left != 0 {
			continue
		}
		if p.stats.Equipment != nil {
			p.summarizeRuns()
		} else if p.Sensors.Fire == c.ID {
			p.Sensors.Fire = ""
			if z.canAttack(p, e) {
				p.Fire = c.ID
			} else {
				p.notice("交战目标已失效")
			}
		}
		if p.Sensors.Link == c.ID {
			risk := p.linkRisk
			p.Sensors.Link, p.linkRisk = "", ""
			// Recheck equipment, capacitor, damage and distance at activation.
			z.useSystems(p, Command{Op: "activate", Item: 3, Target: c.ID, Mode: risk, Origin: z.info.ID + 1, Slot: z.info.Orbit + 1})
		}
	}
}

func (z *sector) linkReady(p *pilot, e *Entity, risk string) bool {
	if !z.acquire(p, e, false) {
		return false
	}
	p.Sensors.Link, p.linkRisk = "", ""
	if z.hasFix(p, e) {
		return true
	}
	p.Sensors.Link, p.linkRisk = e.ID, risk
	return false
}

// A contact is visible only to the pilot whose ship was actually locked.
// No sensor slots, progress, other targets or equipment leave the holder.
// Incoming is immutable across published Self records, with a separate
// reusable scratch buffer for each target. The pass is bounded by the
// count of sensor channels per pilot, including on crowded grids.
type contactNotice struct {
	Source string `json:"source"`
	Active bool   `json:"active,omitempty"`
}

func (z *sector) observeLocks(frame uint64) {
	for _, p := range z.pilots {
		for i := range p.Sensors.Tracks {
			c := &p.Sensors.Tracks[i]
			if c.ID == "" || c.Left != 0 || c.Waiting || c.starting {
				continue
			}
			q := z.players[c.ID]
			if q == nil || q == p || c.ref != &q.ship {
				continue
			}
			active := p.lit(q.ID, frame)
			q.detected = append(q.detected, contactNotice{Source: p.ID, Active: active})
		}
	}
	if r := z.space.raid; r != nil && r.ward.distributed() {
		for _, u := range r.units {
			if u.HP <= 0 || u.Action != "attack" {
				continue
			}
			q := z.players[u.Target]
			if q != nil && u.field.primary == q && frame >= u.field.acquired && !q.sheltered() && !q.masked() && !q.Docked && !q.crossing() && q.Action != "slip" {
				q.detected = append(q.detected, contactNotice{Source: u.ID, Active: true})
			}
		}
	}
	for _, q := range z.pilots {
		signals := q.detected
		if q.Incoming == nil && len(signals) == 0 {
			continue
		}
		q.detected = q.detected[:0]
		if q.Incoming != nil && slices.Equal(*q.Incoming, signals) {
			continue
		}
		q.Incoming = nil
		if len(signals) > 0 {
			current := slices.Clone(signals)
			q.Incoming = &current
		}
		q.fresh, z.fresh = true, true
	}
}
