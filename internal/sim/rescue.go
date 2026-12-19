package sim

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

const (
	rescueVariant  = 4
	rescueClass    = 5
	rescuePods     = 3
	rescueHz       = 1000 / TickMS
	rescueRadius   = 16.8
	rescueReturn   = 3 * rescueHz
	rescueFarewell = 12 * rescueHz
)

type lifeboat struct {
	Name                        string
	Range                       float64 // km between vessel centres
	Speed, Seconds, People, Pay int
}
type rescueRules struct {
	Seconds, Link, Rest int
	Near                float64
	Pods                []lifeboat
}

func (a rescueRules) valid() bool {
	if len(a.Pods) != rescuePods || a.Near < .8 || a.Near >= 3 || a.Link < 1 || a.Rest < 1 || a.Seconds < 60 {
		return false
	}
	for _, b := range a.Pods {
		if b.Name == "" || b.Range < 3.1 || b.Range > 8 || b.Speed <= 0 || b.Seconds <= 0 || b.People <= 0 || b.Pay <= 0 || b.Pay >= maxBalance/100 || a.Link+b.Seconds >= a.Seconds {
			return false
		}
	}
	return true
}
func (b lifeboat) ticks() int { return (b.Seconds + codex.Rescue.Link) * rescueHz }

// Only a completed boarding is durable. A single incident key and a bit
// per cabin are sufficient. Pilots can still deliver after a restart or
// hull loss (the sealed lifeboats accompany the escape tender).
type rescueLog struct {
	Incident string `json:"incident,omitempty"`
	Mask     uint8  `json:"mask,omitempty"`
	Port     int    `json:"port,omitempty"`
	Ready    int64  `json:"ready,omitempty"`
	Saved    int    `json:"saved,omitempty"`
}

func (a rescueLog) valid() bool {
	if a.Ready < 0 || a.Saved < 0 || a.Saved > maxBalance || a.Mask >= 1<<rescuePods {
		return false
	}
	if a.Mask == 0 {
		return a.Incident == "" && a.Port == 0
	}
	if !validPort(a.Port) || len(a.Incident) > 56 {
		return false
	}
	words := strings.Split(a.Incident, "-")
	if len(words) != 4 || words[0] != "rx" || words[1] != strconv.FormatInt(int64(a.Port), 36) {
		return false
	}
	for _, raw := range words[2:] {
		n, err := strconv.ParseUint(raw, 36, 64)
		if err != nil || raw != strconv.FormatUint(n, 36) {
			return false
		}
	}
	return true
}
func (a rescueLog) cargo() (people, pay int) {
	for i, boat := range codex.Rescue.Pods {
		if a.Mask&(1<<i) != 0 {
			people += boat.People
			pay += boat.Pay
		}
	}
	return
}

type rescueLink struct {
	Owner string   `json:"owner,omitempty"`
	Time  int      `json:"time,omitempty"` // elapsed ticks including handshake
	Back  int      `json:"back,omitempty"` // return ticks remaining
	Done  bool     `json:"done,omitempty"`
	Point [3]int32 `json:"point,omitzero"` // decimetres in the local frame
}
type rescueStatus struct {
	ID       string                 `json:"id"`
	Left     int                    `json:"left"`
	Finished bool                   `json:"finished,omitempty"`
	Pods     [rescuePods]rescueLink `json:"pods"`
}
type distress struct {
	rescueStatus
	ship   Entity
	helm   npcHelm
	normal axis3
	recall [rescuePods]axis3 // inertial offset from the vessel when recall began
}

func (z *sector) rescueView() *rescueStatus {
	if z.rescue == nil {
		return nil
	}
	q := z.rescue.rescueStatus
	return &q
}

func (z *sector) rescueCommand(p *pilot, c Command, now int64) {
	if c.Origin != z.info.ID+1 || c.Slot != z.info.Orbit || z.port.Kind != "station" {
		p.notice("请在当前空间站航区重新打开搜救信道")
		return
	}
	a := &p.Rescue
	if c.Mode == "deliver" {
		if !p.Docked || a.Mask == 0 || c.Target != a.Incident || int(a.Mask) != c.Value {
			p.notice("请停靠空间站并核对船上获救人数")
			return
		}
		people, pay := a.cargo()
		if p.Credits > maxBalance-pay || a.Saved > maxBalance-people {
			p.notice("账户已达限额，救生舱仍在船上")
			return
		}
		*a = rescueLog{Ready: now + int64(codex.Rescue.Rest), Saved: a.Saved + people}
		p.Credits += pay
		p.write(now, fmt.Sprintf("鲸灯搜救 · 移交 %d 人", people), pay)
		p.notice(fmt.Sprintf("医疗队已接收 %d 人，搜救报酬 %d 信用点到账", people, pay))
		return
	}
	if p.crossing() || p.receiving() || p.Action == "slip" || p.Action == "spool" || p.Action == "align" || p.Action == "jump" || p.Action == "standby" {
		p.notice("请先完成当前航程")
		return
	}
	r := z.rescue
	if c.Mode == "answer" && r != nil {
		p.notice("鲸灯已接通信道，前往并航即可参与搜救")
		return
	}
	if c.Mode == "answer" && a.Mask != 0 || r != nil && a.Mask != 0 && a.Incident != r.ID {
		p.notice("请先返港移交船上的获救人员")
		return
	}
	if a.Ready > now {
		p.notice(fmt.Sprintf("医疗队正在补充物资，%d 秒后可再次出动", a.Ready-now))
		return
	}
	if c.Mode == "answer" && c.Target == z.port.ID {
		z.callWhalelight(now)
		z.announce("鲸灯求救 · 12 名船员等待转移，打开搜救信道参与")
		return
	}
	if r == nil || r.Finished || c.Target != r.ID {
		p.notice("搜救信号已结束或改变")
		return
	}
	if c.Mode == "depart" && p.Docked {
		z.command(p, Command{Op: "undock"})
		z.rescueArm(p, r)
		return
	}
	if p.Docked {
		p.notice("请先离港与鲸灯并航")
		return
	}
	if c.Mode == "follow" {
		z.rescueArm(p, r)
		return
	}
	i := c.Item
	if i < 0 || i >= rescuePods {
		return
	}
	q := &r.Pods[i]
	if c.Mode == "release" {
		if q.Owner == p.ID && !q.Done {
			r.abort(i, p, "已中止接驳")
			z.fresh = true
		}
		return
	}
	if c.Mode != "take" {
		return
	}
	v := codex.Rescue.Pods[i]
	switch {
	case q.Done || a.Mask&(1<<i) != 0:
		p.notice(v.Name + "已转移")
	case q.Back > 0:
		p.notice(v.Name + "正在返回鲸灯")
	case q.Owner != "":
		p.notice(v.Name + "已有人接应")
	case r.Left < v.ticks():
		p.notice("剩余时间不足以完成接驳")
	default:
		for _, b := range r.Pods {
			if b.Owner == p.ID && !b.Done {
				p.notice("请先完成当前舱的接驳")
				return
			}
		}
		if reason := r.unsafe(p, v); reason != "" {
			p.notice(reason)
			return
		}
		q.Owner = p.ID
		z.fresh = true
		p.notice(v.Name + " · 正在校准气闸，保持并航")
	}
}

func (z *sector) callWhalelight(now int64) {
	seq := z.world.launchSeq.Add(1)
	id := "rx-" + strconv.FormatInt(int64(z.berth()), 36) + "-" + strconv.FormatInt(now, 36) + "-" + strconv.FormatUint(seq, 36)
	// Each pass lies in an inclined plane through this physical port. Pick
	// a new ascending node without introducing a client-side orbit clock.
	s, c := math.Sincos(.28 + float64(z.berth()%113)*.37 + float64(seq%23)*2.4)
	u := axis3{c, s, 0}
	// Keep the ascending node, but reduce the inclination until
	// the entire relief orbit clears the current skyline. Allow for
	// radial drift and the attached recovery capsules.
	hub := axis3{z.port.X, z.port.Y, z.port.Z}
	f := z.trafficSpace(&Entity{Kind: "trader", Variant: rescueVariant, Class: rescueClass})
	normal := f.body.outbound()
	found := false
	for _, slope := range [...]float64{.60, .46, .33, .20, .12, .06, .03} {
		candidate := axis3{slope * s, -slope * c, math.Sqrt(1 - slope*slope)}
		if f.clearRing(hub, u, candidate, rescueRadius, .50) {
			normal = candidate
			found = true
			break
		}
	}
	if !found {
		// The original ascending node may itself lie behind the new
		// side quay. In that case use the plane of the port face.
		u = f.body.x.mul(c).add(normal.cross(f.body.x).mul(s))
	}
	v := normal.cross(u)
	radial := u.mul(.8).add(v.mul(.6))
	pos := hub.add(radial.mul(rescueRadius))
	speed := normal.cross(radial).mul(.318)
	r := &distress{
		rescueStatus: rescueStatus{ID: id, Left: codex.Rescue.Seconds * rescueHz},
		ship: Entity{ID: id, Kind: "trader", Variant: rescueVariant, Class: rescueClass, Name: "鲸灯 · 潮汐观测船", Action: "patrol",
			X: pos.x, Y: pos.y, Z: pos.z, Face: initialHeading.turned(speed)},
		normal: normal, helm: npcHelm{velocity: speed},
	}
	z.rescue = r
	z.objects[id] = &r.ship
}

// Prefer the nearest open bearing around the approach axis. Existing
// formation steering, thrust limits and station clearance still apply.
func (z *sector) rescueArm(p *pilot, r *distress) {
	if p.Action == "hold" && p.Target == r.ID && p.OrbitKM == 3 && p.approachSet {
		return
	}
	base := separationVector(&r.ship, &p.ship).direction()
	side := normalTo(base).direction()
	up := base.cross(side)
	span := 3 + p.ship.rim()
	best, score := base, -1.
	for j := 0; j <= 12; j++ {
		a := base
		if j > 0 {
			s, c := math.Sincos(float64(j) * math.Pi / 3)
			a = base.add(side.mul(c * float64((j-1)/6+1))).add(up.mul(s * float64((j-1)/6+1))).direction()
		}
		clear := 1.8
		for _, k := range z.pilots {
			if k != p && k.Action == "hold" && k.Target == r.ID && k.approachSet {
				clear = min(clear, a.mul(span).sub(k.arm).length())
			}
		}
		if clear > score {
			best, score = a, clear
		}
		if clear >= 1.8 {
			break
		}
	}
	z.command(p, Command{Op: "hold", Target: r.ID, Value: 3})
	if p.Action == "hold" && p.Target == r.ID {
		p.arm = best.mul(span)
		p.approachSet = true
		p.notice("并航距离已设为 3 km，待相对速度降低再接驳")
	}
}

func (r *distress) unsafe(p *pilot, b lifeboat) string {
	if p == nil || p.Docked || p.Hull <= 0 || p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "align" || p.Action == "spool" || p.Action == "jump" || p.Action == "standby" || p.Action == "dock" {
		return "舰船已退出并航"
	}
	d := distance(&r.ship, &p.ship)
	if d < codex.Rescue.Near {
		return "距离过近，请拉开至 3 km"
	}
	if d > b.Range {
		return "超出安全接驳距离"
	}
	if p.velocity.sub(r.helm.velocity).length()*1000 > float64(b.Speed)+1e-8 {
		return fmt.Sprintf("相对速度须降至 %d m/s 以内", b.Speed)
	}
	return ""
}

func (r *distress) position() axis3 { return axis3{r.ship.X, r.ship.Y, r.ship.Z} }
func (r *distress) hatch(i int) axis3 {
	return r.ship.Face.vector().mul(float64(1-i) * .098).add(r.normal.mul(.045))
}
func (q *rescueLink) at(a axis3) {
	q.Point = [3]int32{int32(math.Round(a.x * 10000)), int32(math.Round(a.y * 10000)), int32(math.Round(a.z * 10000))}
}
func easeTransfer(t float64) float64 { return t * t * (3 - 2*t) }

func (r *distress) ferry(i int, p *pilot, b lifeboat) {
	q := &r.Pods[i]
	if q.Time < codex.Rescue.Link*rescueHz {
		return
	}
	// Both endpoints move. Move at zero endpoint speed in their frame.
	// A shallow arc clears the shared deck and fans out the three lanes.
	t := easeTransfer(float64(q.Time-codex.Rescue.Link*rescueHz) / float64(rescueHz*b.Seconds))
	at := r.position().add(r.hatch(i))
	span := p.position().sub(at)
	lift := r.normal.mul(.42).add(r.ship.Face.vector().mul(float64(1-i) * .25))
	q.at(at.add(span.mul(t)).add(lift.mul(4 * t * (1 - t))))
}

func (r *distress) abort(i int, p *pilot, reason string) {
	q := &r.Pods[i]
	if q.Owner == "" || q.Done {
		return
	}
	if p != nil {
		p.notice(codex.Rescue.Pods[i].Name + " · " + reason)
	}
	if q.Time <= codex.Rescue.Link*rescueHz {
		*q = rescueLink{}
		return
	}
	a := q.Point
	r.recall[i] = axis3{float64(a[0]), float64(a[1]), float64(a[2])}.mul(.0001).sub(r.position())
	*q = rescueLink{Back: rescueReturn, Point: a}
}
func (r *distress) bringBack(i int) {
	q := &r.Pods[i]
	q.Back--
	if q.Back == 0 {
		*q = rescueLink{}
		return
	}
	f := easeTransfer(float64(q.Back) / rescueReturn)
	q.at(r.position().add(r.recall[i].mul(f)).add(r.hatch(i).mul(1 - f)))
}

func (z *sector) leaveRescue(id string) {
	r := z.rescue
	if len(z.pilots) == 0 {
		z.closeRescue()
		return
	}
	for i, q := range r.Pods {
		if q.Owner == id {
			r.abort(i, nil, "")
		}
	}
	z.fresh = true
}
func (z *sector) closeRescue() {
	id := z.rescue.ID
	delete(z.objects, id)
	for _, p := range z.pilots {
		if p.Target == id {
			p.stop()
		}
	}
	z.rescue = nil
	z.fresh = true
}

func (z *sector) runRescue() {
	r := z.rescue
	r.Left--
	if r.Finished && r.Left <= 0 {
		z.closeRescue()
		return
	}
	// Follow the tilted orbit using an inertial velocity order. Include
	// centripetal acceleration in the order and correct residual radial drift.
	radial := separationVector(&z.port, &r.ship)
	tangent := r.normal.cross(radial).direction()
	drive := npcDrive(rescueClass, 370)
	speed := .318 + .026*math.Sin(float64(r.Left)*flightStep*.17)
	inward := (radial.length()-rescueRadius)*.16 + drive.tau*speed*speed/rescueRadius
	order := tangent.mul(speed).sub(radial.direction().mul(inward))
	r.helm.advance(z.trafficSpace(&r.ship), &r.ship, drive, order)
	count := 0
	for i, b := range codex.Rescue.Pods {
		q := &r.Pods[i]
		if q.Done {
			count++
			continue
		}
		if q.Back > 0 {
			r.bringBack(i)
			continue
		}
		if q.Owner == "" {
			continue
		}
		p := z.players[q.Owner]
		if reason := r.unsafe(p, b); reason != "" {
			r.abort(i, p, reason)
			z.fresh = true
			continue
		}
		q.Time++
		r.ferry(i, p, b)
		if q.Time < b.ticks() {
			continue
		}
		a := &p.Rescue
		a.Incident, a.Port = r.ID, z.berth()
		a.Mask |= 1 << i
		*q = rescueLink{Owner: p.ID, Done: true}
		count++
		p.write(z.world.now(), fmt.Sprintf("鲸灯搜救 · %s %d 人登船", b.Name, b.People), 0)
		p.notice(fmt.Sprintf("%s %d 人已登船，可继续接驳或返港移交", b.Name, b.People))
		z.fresh = true
	}
	if !r.Finished && (count == rescuePods || r.Left <= 0) {
		r.Finished = true
		r.Left = rescueFarewell
		if count == rescuePods {
			z.announce("鲸灯 · 12 人已全部撤离，请返港移交")
		}
		if count < rescuePods {
			z.announce("鲸灯 · 搜救窗口关闭，港务队已接管后续救援")
		}
	}
}
