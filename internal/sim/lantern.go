package sim

import "math"

// The low-depth sectors have their own shipyards, wreck fields and
// archaeological works. Each location keeps its programme across visits,
// so a reconnect never rolls a safe site into an occupied one.
type enclave struct {
	Name      string
	Objective string
	Waves     int
}

var enclaves = [...]enclave{
	{},
	{"断弦修造厂", "清除沉船旁的巡逻群，取回维修舱的磁芯", 3},
	{"巡星仪废墟", "击退环带守卫，接近中央观测舱", 3},
	{"余晖天梯", "清除失控的巡逻群，回收缆塔记录", 3},
	{"折线坞群", "穿过残骸场，解除船台警戒", 3},
	{"引潮演算殿", "解除档案封锁，逐个接入数据舱", 3},
	{"盲区信号井", "击破第三波守望者，引出最后的守卫", 4},
	{"霜镜石窟", "击退巡游舰，再解析分散的遗物舱", 3},
	{"流亡者陵园", "清除回廊守卫，解析遗物舱", 3},
	{"无昼库房", "清除三波守卫，分区回收封存资料", 3},
}

func shallowSea(realm int) bool {
	return realm >= SectorCount && nightClass(realm) >= 1 && nightClass(realm) <= 3
}
func newEnclave(realm, kind int, id int64) int {
	if !shallowSea(realm) {
		return 0
	}
	v := riftMix(int(id)+334, realm+kind)
	switch kind {
	case skirmish:
		return 1 + int(v%4)
	case dataVault, artifact:
		// Pirate sites coexist with guarded local ruins. A safe site's type
		// and lack of guards are fixed; other pilots may still be present.
		if v%100 >= 42 {
			return 0
		}
		if kind == artifact {
			return 7 + int((v/100)%2)
		}
		if nightClass(realm) > 1 && (v/100)%2 == 1 {
			return 6
		}
		return 5
	case derelict:
		return 9
	}
	return 0
}
func (s surveySite) validEnclave() bool {
	return s.Reef == 0 || s.Reef > 0 && s.Reef < len(enclaves) && s.Reef == newEnclave(s.Realm, farKind(s.Way), s.ID) &&
		s.Wave < enclaves[s.Reef].Waves && s.Rooms == 1
}
func (s surveySite) enclaveName() string {
	label := enclaves[s.Reef].Name
	switch farKind(s.Way) {
	case skirmish:
		return label + " · 警戒异常"
	case dataVault:
		return label + " · 警戒数据站"
	case artifact:
		return label + " · 警戒遗迹"
	}
	return label + " · 警戒秘库"
}
func (s surveySite) watchWaves() int {
	if s.Reef > 0 {
		return enclaves[s.Reef].Waves
	}
	switch farKind(s.Way) {
	case chemicalLab, digitalLab:
		return 2
	case outcrop, frostField, nebula:
		return 1
	}
	return 3
}
func (r *encounter) lastWave() int {
	if r.Waves > 0 {
		return r.Waves
	}
	return 3
}
func (v *wardGroup) distributed() bool { return v != nil && v.split }
func (s surveySite) splitWatch() bool {
	if !shallowSea(s.Realm) {
		return false
	}
	switch farKind(s.Way) {
	case skirmish, dataVault, artifact, derelict:
		return s.guards(s.Way)
	}
	return false
}

// Stagger effect and target choices between pilots. Assignment is local
// to the current tick. No targeting history goes into the public scene.
type guardAllocation struct {
	primary, secondary map[*pilot]int
}

func (a *guardAllocation) allocate(w *wardGroup) {
	if !w.distributed() {
		return
	}
	a.primary = make(map[*pilot]int)
	a.secondary = make(map[*pilot]int)
}
func eligible(z *sector, p *pilot, r *encounter, limit float64) bool {
	return !p.Docked && !p.sheltered() && !p.masked() && !p.crossing() && p.Action != "slip" &&
		(z.port.Kind != "station" || distance(&p.ship, &z.port) > 5) &&
		(farKind(z.info.Orbit) == abyss || distance(&p.ship, &r.source.Entity) <= limit)
}
func (a *guardAllocation) secondaryMark(z *sector, r *encounter, u *npc, lead *pilot, frame uint64) {
	if a.secondary == nil || u.Variant != 2 && u.Variant != 4 || frame < u.field.next {
		return
	}
	var b *pilot
	priority := math.MaxFloat64
	for _, q := range z.pilots {
		if !eligible(z, q, r, 86) || !z.npcAccepts(&u.Entity, q.ID) {
			continue
		}
		d := distance(&q.ship, &u.Entity)
		if d > 16*z.npcLock(&u.Entity) {
			continue
		}
		score := d + float64(a.secondary[q])*100
		if q == lead {
			score += 40
		}
		if score < priority || score == priority && b != nil && q.ID < b.ID {
			priority, b = score, q
		}
	}
	if b == nil {
		u.field.side = nil
		return
	}
	a.secondary[b]++
	// Independent sensor contact, discarded as soon as the mark is lost.
	if b != u.field.side {
		u.field.side = b
		u.field.until = frame + uint64(acquisitionTicks(482, z.signature(&b.ship)))
		return
	}
	if frame < u.field.until {
		return
	}
	kind, strength := 0, 12+2*r.ward.pressure
	if u.Variant == 4 {
		kind = 1
		strength = 10 + 3*r.ward.pressure
	}
	if b.haze.left[kind] == 0 {
		b.notice([]string{"无声织群 · 推进受抑", "无声织群 · 感应距离缩短"}[kind])
	}
	b.haze.apply(kind, strength, 15)
	b.fresh = true
	z.impact(&u.Entity, &b.ship, "echo", 0)
	u.field.next = frame + uint64(48+r.ward.bearing%7)
	u.field.side = nil
}

type fieldLock struct {
	primary              *pilot
	acquired             uint64
	side                 *pilot
	until, next          uint64
	boostUntil, cooldown uint64
}

func (u *npc) dropMarks() { u.field.primary = nil; u.field.side = nil }
func (z *sector) scanMark(u *npc, prey *pilot, frame uint64) bool {
	state := &u.field
	if state.primary != prey {
		state.primary = prey
		resolution := [5]int{0, 620, 495, 385, 332}[u.Variant]
		state.acquired = frame + uint64(acquisitionTicks(adjusted(resolution, z.npcLock(&u.Entity)), z.signature(&prey.ship)))
	}
	return frame >= state.acquired
}

// Short thrust cycles retain the current momentum. Enter a tilted orbit
// at cruise speed. No position, velocity or facing is assigned by hand.
func (z *sector) weave(u *npc, prey *pilot, r *encounter, i int, reach float64, frame uint64) {
	d := distance(&u.Entity, &prey.ship)
	if frame >= u.field.cooldown && d > reach+9 && u.Variant != 4 {
		u.field.boostUntil = frame + 22
		u.field.cooldown = frame + 58
	}
	speed := [5]float64{0, 2350, 1600, 1850, 1150}[u.Variant]
	if frame < u.field.boostUntil && d > reach+4 {
		speed *= 1.95
	}
	m := npcDrive(0, speed)
	if u.Variant == 1 || u.Variant == 3 {
		m = npcDrive(1, speed)
	}
	radius := reach * (.59 + .035*float64((i+r.Wave)%4))
	angle := float64(frame%9000) * 2 * math.Pi / 180
	if i%2 == 1 {
		angle = -angle
	}
	angle += float64(r.ward.bearing%360)*math.Pi/180 + float64(i)*2.3999
	inc := .26 + .14*float64((r.Wave+i)%4)
	sn, cs := math.Sincos(angle)
	near := Entity{X: z.clamp(prey.ship.X + radius*cs), Y: z.clamp(prey.ship.Y + radius*sn*math.Cos(inc)), Z: z.clamp(prey.ship.Z + radius*sn*math.Sin(inc))}
	z.follow(u, &near, m, 0)
}
