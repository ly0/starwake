package sim

import "math"

// The sensors read an orbiting signal, a rock face, or a live animal.
// Slots 3..18 correspond to bits 0..15 in the permanent survey record.
const readFrames = 13

func withinField(slot int) float64 {
	if slot < coreSlot {
		return 12000
	}
	if slot < trackSlot {
		return 1000
	}
	return 2500
}
func (e *nearFlight) blockedByRidge(v fieldPoint, dist float64) bool {
	if e.Phase == "orbit" || dist < 36 {
		return false
	}
	// Elevate the mast and the sample's reflector slightly. Use a chord,
	// not linearly interpolated latitudes at the antimeridian.
	c := e.world
	a := e.At.up().mul(c.Radius + e.Height + 3.6)
	to := v.At.up().mul(c.Radius + v.H + 4.2)
	if v.H < 0 {
		to = v.At.up().mul(c.Radius + 4)
	}
	gap := to.sub(a)
	for i := 1; i < 24; i++ {
		sample := a.add(gap.mul(float64(i) / 24))
		if c.relief(sample.direction().mul(c.Radius)) > sample.length()-c.Radius+.22 {
			return true
		}
	}
	return false
}
func (e *nearFlight) signalFor(slot int, b *biosphere) (float64, string) {
	if slot < signalSlot || slot >= fieldSlot {
		return 0, "请选择一个观测目标"
	}
	if slot < coreSlot {
		if e.Phase != "orbit" {
			return 0, "请先进入停泊轨道"
		}
	} else if e.Phase != "air" && e.Phase != "ground" {
		return 0, "请在低空或着陆后观测"
	}
	v, ok := e.target(slot, b)
	if !ok {
		return 0, "目标不在该天体"
	}
	dist, _ := e.At.fix(v.At, e.world.Radius)
	r := math.Hypot(dist, e.Height-v.H)
	if r > withinField(slot) {
		return r, "请靠近目标"
	}
	if (slot >= coreSlot && e.GroundSpeed > 112) || (slot < coreSlot && e.GroundSpeed > 3700) {
		return r, "请先制动，保持传感器稳定"
	}
	if e.blockedByRidge(v, dist) {
		return r, "山脊遮挡 · 请升高或绕行"
	}
	return r, ""
}
func (e *nearFlight) nextSignal(b *biosphere) {
	e.Candidate, e.Range, e.Err = 0, 0, ""
	if e.Phase != "air" && e.Phase != "ground" && e.Phase != "orbit" {
		return
	}
	if e.Reading > 0 {
		e.Candidate = e.Reading
		e.Range, e.Err = e.signalFor(e.Reading, b)
		return
	}
	best := math.Inf(1)
	for slot := signalSlot; slot < fieldSlot; slot++ {
		if e.world.surveySet()&(1<<(slot-signalSlot)) == 0 || (slot < coreSlot) != (e.Phase == "orbit") {
			continue
		}
		d, issue := e.signalFor(slot, b)
		rank := math.Min(2., d/withinField(slot))
		if issue != "" {
			rank += 8
		}
		if e.Seen.Seen&(1<<(slot-signalSlot)) != 0 {
			rank += 32
			issue = "已收录 · 查看考察日志"
		}
		if slot == e.Target {
			rank -= 72 // an explicitly selected instrument never redirects to another reading
		}
		if rank < best {
			best = rank
			e.Range, e.Err, e.Candidate = d, issue, slot
		}
	}
}
func (e *nearFlight) beginScan(b *biosphere) string {
	if e.Reading != 0 {
		return "正在采集"
	}
	e.nextSignal(b)
	if e.Candidate == 0 {
		return "当前阶段不能开启观测阵列"
	}
	if e.Err != "" {
		return e.Err
	}
	e.Reading = e.Candidate
	e.Pulse = 0
	e.say("阵列校准 · 保持视线和距离")
	return ""
}
func (e *nearFlight) scanTick(p *pilot, b *biosphere, now int64) {
	e.nextSignal(b)
	if e.Reading == 0 {
		return
	}
	if e.Err != "" {
		e.say("采集中断 · " + e.Err)
		e.Reading, e.Pulse = 0, 0
		return
	}
	e.Pulse++
	if e.Pulse < readFrames {
		return
	}
	v := p.atlas[e.world.key()]
	v.Seen |= 1 << (e.Reading - signalSlot)
	p.addField(e, v, now)
	e.Seen = p.atlas[e.world.key()]
	switch {
	case e.Reading < coreSlot:
		e.say("轨道遥测已收录 · J 查看考察日志")
	case e.Reading < trackSlot:
		e.say("岩芯封存 · 返舰后交接样品")
	default:
		e.say("物种已建档 · J 查看生态记录")
	}
	e.Reading, e.Pulse = 0, 0
	e.nextSignal(b)
}
