package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
)

// Stars and moons are fixed across every orbital survey. A field fix
// is [way+1, east, south, height]. The offsets are *differences* of two 10 m
// snapshot coordinates, so the instrument and flight instruments agree.
// The zero value denotes an exposure that has not been made yet.
type fieldFix [4]int

// Old plates have no height field. Preserve their byte representation
// when the probe remains on the traffic plane.
func (q fieldFix) MarshalJSON() ([]byte, error) {
	if q[3] == 0 {
		return json.Marshal(q[:3])
	}
	return json.Marshal(q[:])
}

type plate struct {
	System int      `json:"system"`
	Star   int      `json:"star"`
	A      fieldFix `json:"a"`
	B      fieldFix `json:"b,omitzero"`
	// A plate has at most one gate reading. Missing means the original
	// survey, including an exposure that is still waiting for its port.
	Revised bool `json:"revised,omitempty"`
	// The gate and the port were resurveyed at different dates. Each fix
	// carries its own epoch so a pending plate survives either change.
	CurrentHub bool `json:"currentHub,omitempty"`
}
type openPlate struct {
	plate
	Ref int64 `json:"ref"`
}

const (
	exposureTicks   = 16
	lightYearKM     = 9460730472580.8
	instrumentLimit = 4002 // includes quantisation of a 40 km drop
)

// Effective emitting surfaces for the seven stellar classes in parallax.js.
var emitterKM = [...]float64{695700, 1120000, 3100000, 7300, 670000, 50, 18}

type axis3 struct{ x, y, z float64 }

func (p axis3) sub(q axis3) axis3   { return axis3{p.x - q.x, p.y - q.y, p.z - q.z} }
func (p axis3) dot(q axis3) float64 { return p.x*q.x + p.y*q.y + p.z*q.z }
func (p axis3) length() float64     { return math.Sqrt(p.dot(p)) }
func (p axis3) cross(q axis3) axis3 {
	return axis3{p.y*q.z - p.z*q.y, p.z*q.x - p.x*q.z, p.x*q.y - p.y*q.x}
}
func (p axis3) separation(q axis3) float64 { return math.Atan2(p.cross(q).length(), p.dot(q)) }
func (q fieldFix) valid(id int) bool {
	if q[0] < 1 || q[0] > orbitCount {
		return false
	}
	// Retain the physical centre offset for parallax and saved plates.
	// Only the instrument's working range starts at the gate envelope.
	limitM := instrumentLimit * 10
	if dest := exitAt(id, q[0]-1); dest >= 0 {
		limitM += gateRim(id, dest)
	} else if !hasStation(id, q[0]-1) {
		return false
	}
	return math.Hypot(math.Hypot(float64(q[1]), float64(q[2])), float64(q[3]))*10 <= float64(limitM)
}
func (q fieldFix) placeAt(id int, revised bool) axis3 {
	s := &geo.Stars[id]
	i := q[0] - 1
	point, archived := s.OriginGates[i]
	if revised || !archived {
		point = s.Ways[i]
	}
	return axis3{float64(point[0]) + float64(q[1])/100, float64(point[1]) + float64(q[2])/100, float64(point[6]) + float64(q[3])/100}
}
func (q fieldFix) place(id int) axis3 { return q.placeAt(id, true) }
func (q fieldFix) moved(id int) bool {
	_, ok := geo.Stars[id].OriginGates[q[0]-1]
	return ok
}

func (f plate) sight(q fieldFix) axis3 {
	if q[0] == 1 && !f.CurrentHub && geo.Stars[f.System].FormerHub != nil {
		return originalHub(f.System).add(axis3{float64(q[1]) / 100, float64(q[2]) / 100, float64(q[3]) / 100})
	}
	return q.placeAt(f.System, f.Revised)
}

// Capture each epoch when that exposure is made. Receiving the other
// half later must never shift a past reading.
func (f *plate) record(q fieldFix) {
	if f.A[0] == 0 {
		f.A = q
	} else {
		f.B = q
	}
	if q[0] == 1 && geo.Stars[f.System].FormerHub != nil {
		f.CurrentHub = true
	}
	if q.moved(f.System) {
		f.Revised = true
	}
}
func surveyStar(id, star int) bool {
	return validSector(id) && validSector(star) && id != star && (geo.Stars[id].Group == geo.Stars[star].Group || slices.Contains(geo.Stars[id].Links, star))
}
func heliocentric(id, star int) axis3 {
	a, b := &geo.Stars[id], &geo.Stars[star]
	k := geo.LYPerUnit * lightYearKM
	return axis3{(b.X - a.X) * k, (b.Y - a.Y) * k, (b.Z - a.Z) * k}
}

// Limb-astrometry uses the full emitting disc. Reject grazing overlaps,
// including a sliver that does not intercept the ray to the star centre.
// All occluders in this test belong to our system and are in the foreground.
func obstruction(id, star int, q fieldFix) int {
	return obstructionAt(id, star, q.place(id))
}
func obstructionAt(id, star int, eye axis3) int {
	s := &geo.Stars[id]
	line := heliocentric(id, star).sub(eye)
	half := math.Asin(emitterKM[geo.Stars[star].Star] / line.length())
	near := math.Inf(1)
	mark := -1
	test := func(k int, r axis3, rad float64) {
		v := r.sub(eye)
		d := v.length()
		if d <= rad {
			mark = k
			near = 0
			return
		}
		if d-rad >= near || line.dot(v) <= 0 {
			return
		}
		if line.separation(v) < math.Asin(rad/d)+half {
			mark = k
			near = d - rad
		}
	}
	test(4, axis3{}, emitterKM[s.Star])
	for i, b := range s.Bodies {
		test(i+5, axis3{float64(b[0]), float64(b[1]), float64(b[2])}, float64(b[3]))
	}
	return mark
}

func (f plate) angle() int {
	if f.B[0] == 0 {
		return 0
	}
	target := heliocentric(f.System, f.Star)
	a, b := target.sub(f.sight(f.A)), target.sub(f.sight(f.B))
	// Grade at the nearest milliarcsecond, not on rounded screen labels.
	return int(math.Round(a.separation(b) * (180 * 3600000 / math.Pi)))
}
func gradePlate(mas int) int {
	switch {
	case mas >= 200000:
		return 5
	case mas >= 100000:
		return 4
	case mas >= 40000:
		return 3
	case mas >= 10000:
		return 2
	case mas >= 1000:
		return 1
	}
	return 0
}
func platePay(id, grade int) int {
	n := [...]int{0, 900, 1200, 1600, 2100, 2800}[grade]
	if geo.Stars[id].Security < .5 {
		n += n / 2
	}
	return n
}
func (f plate) valid(filed bool) bool {
	if !surveyStar(f.System, f.Star) {
		return false
	}
	if f.CurrentHub && (geo.Stars[f.System].FormerHub == nil || f.A[0] != 1 && f.B[0] != 1) {
		return false
	}
	if f.Revised && !f.A.moved(f.System) && !f.B.moved(f.System) {
		return false
	}
	clear := func(q fieldFix) bool {
		return q.valid(f.System) && obstructionAt(f.System, f.Star, f.sight(q)) < 0
	}
	if !clear(f.A) {
		return false
	}
	if f.B == (fieldFix{}) {
		return !filed
	}
	return clear(f.B) && hasStation(f.System, f.A[0]-1) != hasStation(f.System, f.B[0]-1) && gradePlate(f.angle()) != 0
}
func (c *career) validPlates() bool {
	if len(c.Plates) > SectorCount {
		return false
	}
	if p := c.Exposure; p != (openPlate{}) && (p.Ref <= 0 || p.Ref > c.Serial || !p.valid(false)) {
		return false
	}
	last := -1
	for _, f := range c.Plates {
		if f.System <= last || !f.valid(true) {
			return false
		}
		last = f.System
	}
	return true
}
func (c *career) plateAt(id int) (int, int) {
	j, ok := slices.BinarySearchFunc(c.Plates, id, func(f plate, key int) int { return f.System - key })
	if !ok {
		return j, 0
	}
	return j, gradePlate(c.Plates[j].angle())
}

// Rebuild the ship's actual offset. Store neither a client bearing nor
// a preflight prediction. Ship positions are +Y up in the flight plane.
func (z *sector) surveyFix(p *pilot) fieldFix {
	var hub *Entity
	switch {
	case z.port.Kind == "station":
		hub = &z.port
	case z.gate.Kind == "gate":
		hub = &z.gate
	default:
		return fieldFix{}
	}
	return fieldFix{z.info.Orbit + 1,
		int(math.Round(p.ship.X*100)) - int(math.Round(hub.X*100)),
		int(math.Round(hub.Y*100)) - int(math.Round(p.ship.Y*100)),
		int(math.Round(p.ship.Z*100)) - int(math.Round(hub.Z*100))}
}
func checkPoint(f openPlate, id, star int, q fieldFix) string {
	if !surveyStar(id, star) {
		return "请选择同星座或星门直连的恒星系"
	}
	if q[0] == 0 {
		return "请在空间站或星门附近读数"
	}
	if !q.valid(id) {
		return "请先接近至距星门或停靠信标 40 km 以内"
	}
	if f.Ref != 0 {
		if f.System != id || f.Star != star || f.B[0] != 0 {
			return "已有测距记录，请先处理当前记录"
		}
		if hasStation(id, f.A[0]-1) == hasStation(id, q[0]-1) {
			return "请在空间站和星门各观测一次"
		}
	}
	if k := obstruction(id, star, q); k != -1 {
		body := geo.Stars[id].Name + "主星"
		if k > 4 {
			body = planetName(id, k)
		}
		return body + " 遮挡星面，请更换测点"
	}
	if f.Ref != 0 {
		f.record(q)
		if gradePlate(f.angle()) == 0 {
			return "视差不足 1 角秒，请换一处观测"
		}
	}
	return ""
}

func (z *sector) astrometry(p *pilot, c Command, now int64) {
	f := p.Exposure
	id, star := z.info.ID, c.Value-1
	if c.Mode == "discard" {
		if p.Action != "parallax" && f.Ref > 0 && c.Ref == f.Ref && c.Origin == f.System+1 && star == f.Star {
			p.Exposure = openPlate{}
			p.dirty()
			p.notice("本次测距记录已放弃，已归档的记录不受影响")
		} else {
			p.notice("请核对尚未提交的测距记录")
		}
		return
	}
	if c.Origin != id+1 || c.Item != z.info.Orbit+1 || !surveyStar(id, star) {
		p.notice("观测位置或目标已变化")
		return
	}
	if c.Mode == "file" {
		if !p.Docked || z.port.Kind != "station" {
			p.notice("请停靠本星系任意空间站提交测距记录")
			return
		}
		if f.Ref == 0 || f.Star != star || f.System != id || f.Ref != c.Ref || !f.valid(true) {
			p.notice("请先在本星系完成两次观测")
			return
		}
		idx, previous := p.plateAt(id)
		grade := gradePlate(f.angle())
		if grade <= previous {
			p.notice("该星系已收录同级或更高等级的记录")
			return
		}
		amount := platePay(id, grade) - platePay(id, previous)
		if p.Credits > maxBalance-amount {
			p.notice("钱包余额达到上限")
			return
		}
		if previous == 0 {
			p.Plates = slices.Insert(p.Plates, idx, f.plate)
		} else {
			p.Plates[idx] = f.plate
		}
		p.Exposure = openPlate{}
		p.Standing += grade - previous
		p.Credits += amount
		p.write(now, "测绘局 · "+z.info.Name+"双点测距", amount)
		p.notice(fmt.Sprintf("测距记录已入库 · 信用点 +%d · 声望 +%d", amount, grade-previous))
		return
	}
	if (c.Mode != "first" && c.Mode != "second") ||
		c.Mode == "first" && (p.Serial >= 1<<53-1 || c.Ref != p.Serial+1 || f.Ref != 0) ||
		c.Mode == "second" && (c.Ref == 0 || c.Ref != f.Ref) {
		p.notice("请核对测距记录编号")
		return
	}
	if p.Docked || p.Action != "idle" || p.Speed > 0 && c.Note != "settle" || p.Fire != "" || p.Sensors.Fire != "" {
		p.notice("请先离港并停船观测")
		return
	}
	if reason := checkPoint(f, id, star, z.surveyFix(p)); reason != "" {
		p.notice(reason)
		return
	}
	// A pilot may explicitly queue the reading during the residual
	// glide. Never cancel that velocity or count motion as exposure.
	p.course("parallax", fmt.Sprintf("star-%d", star))
	p.sensingStar = star
}
func (z *sector) expose(p *pilot) {
	p.TaskTime++
	p.Phase = float64(p.TaskTime) / exposureTicks
	if p.TaskTime < exposureTicks {
		return
	}
	id, star := z.info.ID, p.sensingStar
	p.stop()
	q := z.surveyFix(p)
	if p.Fire != "" || p.Sensors.Fire != "" {
		p.notice("测距中断")
		return
	}
	if reason := checkPoint(p.Exposure, id, star, q); reason != "" {
		p.notice(reason)
		return
	}
	if p.Exposure.Ref == 0 {
		if p.Serial >= 1<<53-1 {
			return
		}
		p.Serial++
		p.Exposure = openPlate{Ref: p.Serial, plate: plate{System: id, Star: star}}
		p.Exposure.record(q)
		p.notice("首测完成 · " + geo.Stars[star].Name + "主星 · 请换至另一测点")
	} else {
		p.Exposure.record(q)
		p.notice(fmt.Sprintf("视差 %.3f″ · 停靠本星系空间站提交测距记录", float64(p.Exposure.angle())/1000))
	}
	p.dirty()
}
