package sim

import (
	"fmt"
	"math"
	"slices"
)

type expedition struct {
	hulks    int
	serial   uint64
	finds    []*site
	raid     *encounter
	cooldown int
}
type site struct {
	hulk      bool
	recovered recoveryKey
	expiry    int64
	Entity
	seed  int
	ticks int
}

func (z *sector) find(id string) *site {
	for _, s := range z.space.finds {
		if s.ID == id {
			return s
		}
	}
	return nil
}
func (z *sector) location(kind, name string, variant int, x, y float64, life int) *site {
	z.space.serial++
	id := z.localID(fmt.Sprintf("%s-%x", kind, z.space.serial))
	for z.objects[id] != nil {
		z.space.serial++
		id = z.localID(fmt.Sprintf("%s-%x", kind, z.space.serial))
	}
	s := &site{Entity: Entity{ID: id, Name: name, Kind: kind, Variant: variant, X: x, Y: y, Lifetime: life}, seed: int(z.space.serial%8000)*13 + z.info.ID*17 + variant*5, ticks: life * 5}
	if kind == "wreck" {
		s.HP = 30
		s.MaxHP = 30
	}
	z.objects[id] = &s.Entity
	z.space.finds = append(z.space.finds, s)
	return s
}
func (z *sector) retire(s *site) {
	if i := slices.Index(z.space.finds, s); i >= 0 {
		if s.hulk {
			z.space.hulks--
		}
		delete(z.objects, s.ID)
		z.space.finds = slices.Delete(z.space.finds, i, i+1)
	}
}
func (z *sector) wreck(e *Entity) {
	count := 0
	var oldest *site
	for _, s := range z.space.finds {
		if s.Kind != "wreck" || s.recovered.Site != 0 {
			continue
		}
		if oldest == nil {
			oldest = s
		}
		count++
	}
	if count >= 9 {
		z.retire(oldest)
	}
	tier := 1
	if z.info.Security < .5 || e.Kind == "raider" {
		tier = 2
	}
	if e.Kind == "warden" {
		tier = 3
	}
	lot := z.location("wreck", e.Name+"残骸", tier, e.X, e.Y, 150)
	lot.Z = e.Z
	// Associate the public loss with this exact salvage contact. Nearby
	// ships may go down in the same tick and in the same 10 m cell.
	z.impact(e, e, "shatter", 0)
	z.effects[len(z.effects)-1].Wreck = lot.ID
}

// Discoveries belong to the physical sector. A second scan only replenishes
// missing signals, never duplicates an existing shared container or raid.
func (z *sector) reveal(p *pilot) {
	p.progress("scan", 1)
	p.ScanTotal = 0
	seen := [3]bool{}
	for _, s := range z.space.finds {
		if s.Kind == "echo" {
			seen[s.Variant] = true
		}
		if s.Kind == "breach" {
			seen[2] = true
		}
	}
	for i, a := range []struct {
		x, y float64
		name string
	}{
		{-17, -5, "沉默信标 · 航路残片"},
		{16, 14, "浮冰档案 · 旧日星图"},
		{18, -30, "寂海裂隙 · 失联观测站"},
	} {
		if seen[i] || i == 2 && z.space.cooldown > 0 {
			continue
		}
		shift := float64(int(z.space.serial%49)+z.info.ID*7) * 1.775
		kind := "echo"
		life := 300
		if i == 2 {
			kind = "breach"
			life = 600
		}
		z.location(kind, a.name, i, a.x+math.Sin(shift)*3, a.y+math.Cos(shift)*3, life)
	}
	p.notice("频谱完成 · 新坐标已同步到本地总览")
	z.fresh = true
}

func (z *sector) expeditionCommand(p *pilot, c Command) bool {
	switch c.Op {
	case "sample":
		z.connectInstrument(p, c)
	case "scan":
		if p.stats.Scan <= 0 {
			p.notice("当前载具没有可用的扫描设备")
			return true
		}
		if p.SectorScan != 0 || p.Energy < 18 {
			p.notice("探针正在工作或电容不足 18 点")
			return true
		}
		p.Energy -= 18
		p.ScanTotal = max(5, (30-2*p.Ranks[8]+p.stats.Scan-1)/p.stats.Scan)
		p.SectorScan = p.ScanTotal
		p.notice("探针已发射 · 正在分离三组信号")
	case "salvage", "recover", "breach":
		s := z.find(c.Target)
		if s == nil || c.Op == "salvage" && s.Kind != "wreck" || c.Op == "recover" && s.Kind != "echo" || c.Op == "breach" && s.Kind != "breach" {
			p.notice("对应信号已消失")
			return true
		}
		if s.recovered.Site != 0 {
			p.notice("打开深空探索的残骸页，锁定后使用高槽打捞器或打捞无人机")
			return true
		}
		if c.Op == "breach" {
			if c.Value < 1 || c.Value > 3 || z.space.raid != nil {
				p.notice("裂隙已开启或难度无效")
				return true
			}
			p.difficulty = c.Value
		}
		p.course(c.Op, c.Target)
	case "tune":
		z.harmonize(p, c)
	default:
		return false
	}
	return true
}

func (z *sector) interact(p *pilot, e *Entity) {
	s := z.find(e.ID)
	if s == nil {
		p.stop()
		return
	}
	switch p.Action {
	case "salvage":
		if s.recovered.Site != 0 {
			p.stop()
			return
		}
		p.TaskTime++
		if p.TaskTime < 12 {
			return
		}
		bonus := 0
		if a := p.stats.Equipment; a != nil {
			bonus = a.Salvage
		}
		count := min(p.room(), 5+4*s.Variant+bonus)
		if count < 1 {
			p.stop()
			p.notice("请腾出货舱后继续打捞")
			return
		}
		p.adjust(salvage, count)
		if s.Variant == 3 && p.room() > 0 {
			p.adjust(iridium, min(5, p.room()))
		}
		p.progress("salvage", 1)
		if z.info.Orbit == 3 {
			p.plot(3)
		}
		p.notice(fmt.Sprintf("打捞完成 · 获得 %d 份残骸零件", count))
		z.impact(&p.ship, e, "salvage", count)
		z.retire(s)
		p.stop()
	case "recover":
		if p.Signal == 0 {
			p.Signal = s.wave(0)
			p.notice("收到脉冲 · 对齐频段，解读星图")
		}
	case "breach":
		p.stop()
		if z.space.raid != nil {
			p.notice("裂隙已有舰队交战")
			return
		}
		z.begin(p, s)
	}
}

// Each of the three locks has a reference signal, rendered as a waveform on
// the client. Only an in-range server-confirmed sequence unlocks the cache.
func (s *site) wave(index int) int { return 1 + (s.seed+index*7+3*index*index)%9 }

func (z *sector) harmonize(p *pilot, c Command) {
	s := z.find(c.Target)
	if s == nil || s.Kind != "echo" || p.Action != "recover" || p.Target != s.ID || distance(&p.ship, &s.Entity) > 1.66 ||
		p.Signal == 0 || p.calibrate != 0 || c.Slot != p.Sync || c.Value < 1 || c.Value > 9 {
		p.notice("请先靠近有效信号并等待链路就绪")
		return
	}
	if p.Energy < 4 {
		p.notice("解码需要 4 点电容")
		return
	}
	if c.Value != s.wave(p.Sync) {
		p.calibrate = 6
		p.Energy -= 4
		p.notice("相位偏差，损耗 4 点电容。请对齐相同的波形")
		return
	}
	rounds := 3
	if p.stats.Scan >= 3 {
		rounds = 2
	}
	if p.Sync+1 < rounds {
		p.Sync++
		p.Signal = s.wave(p.Sync)
		p.Energy -= 4
		p.calibrate = 1
		p.notice("频带同步 · 请继续下一段")
		return
	}
	qty := 1 + s.Variant
	if p.room() < qty {
		p.notice("舱位不足，密钥暂时留在信标内")
		return
	}
	p.Energy -= 4
	p.adjust(starKey, qty)
	extra := min(p.room(), 2+p.stats.Scan)
	if extra > 0 {
		p.adjust(9, extra)
	}
	p.progress("recover", 1)
	z.impact(&p.ship, &s.Entity, "echo", qty)
	p.notice(fmt.Sprintf("旧日星图 · 密钥 × %d，光子回路 × %d", qty, extra))
	z.retire(s)
	p.stop()
}

func (z *sector) drawSpace(show func(Entity)) {
	if z.battle != nil {
		z.battle.addPublic(show)
	}
	if d := z.shelf; d != nil {
		if d.plant != nil {
			show(*d.plant)
		}
		// The first active node also serves as the survey beacon. Stream it
		// exactly once, alongside every other independently targetable node.
		for _, e := range d.crates {
			if e != nil && e != z.riftBeacon {
				show(*e)
			}
		}
		for _, e := range d.boxes {
			if e != nil {
				show(*e)
			}
		}
		for _, e := range d.fields {
			show(*e)
		}
	}
	if z.riftBeacon != nil {
		show(*z.riftBeacon)
	}
	if z.secondaryCloud != nil {
		show(*z.secondaryCloud)
	}
	for _, s := range z.space.finds {
		show(s.Entity)
	}
	if r := z.space.raid; r != nil {
		for _, a := range r.units {
			if a.HP > 0 {
				show(a.helm.visibleMotion(a.Entity))
			}
		}
	}
}
func (z *sector) runSpace(frame uint64) {
	if z.space.cooldown > 0 {
		z.space.cooldown--
	}
	for i := len(z.space.finds) - 1; i >= 0; i-- {
		s := z.space.finds[i]
		if r := z.space.raid; r != nil && s == r.source {
			continue
		}
		if s.recovered.Site != 0 {
			s.Lifetime = max(0, int(s.expiry-z.world.now()))
			if s.Lifetime == 0 {
				if s.hulk {
					for _, p := range z.pilots {
						p.cease(s.ID)
					}
					h := &z.world.hub
					h.Lock()
					delete(h.Wrecks, s.recovered.Site)
					h.Unlock()
				}
				z.retire(s)
				z.fresh = true
			}
			continue
		}
		s.ticks--
		s.Lifetime = (s.ticks + 4) / 5
		if s.ticks <= 0 {
			z.retire(s)
		}
	}
	if z.battle != nil {
		z.tickOperation(frame)
	} else if z.space.raid != nil {
		z.tickRaid(frame)
	}
}
