package sim

import (
	"fmt"
	"math"
	"math/bits"
	"slices"
)

type orbitSpec struct {
	Name, Subject     string
	Base, Risk, Ticks int
	Cooldown          int64
}

type radiation struct {
	Hazard                                string
	Period, Warning, Damage, Drain, Cells int
}

func (z *sector) radiation() radiation { return codex.Radiation[geo.Stars[z.info.ID].Star] }

// One sorted sparse chart per pilot. The upper bits identify the system,
// bits 0..3 certify actual fieldwork, and bit 4 records final settlement.
// Empty charts are never allocated, even with the entire galaxy populated.
func (c *career) validCharts() bool {
	if c.SolarReady < 0 || len(c.Charts) > SectorCount {
		return false
	}
	last := -1
	for _, v := range c.Charts {
		i, flags := int(v>>5), v&31
		if i <= last || i >= SectorCount || flags == 0 || flags > 15 && flags != 31 {
			return false
		}
		last = i
	}
	return true
}
func (p *pilot) chart() (int, uint32) {
	key := uint32(p.sector) << 5
	j, _ := slices.BinarySearch(p.Charts, key)
	if j < len(p.Charts) && p.Charts[j]>>5 == uint32(p.sector) {
		return j, p.Charts[j] & 31
	}
	return j, 0
}
func (p *pilot) plot(orbit int) {
	j, flags := p.chart()
	mark := uint32(1) << (orbit - 1)
	if flags&mark != 0 {
		return
	}
	if flags == 0 {
		p.Charts = slices.Insert(p.Charts, j, uint32(p.sector)<<5)
	}
	p.Charts[j] |= mark
	p.dirty()
	if flags|mark == 15 {
		p.notice("四区测绘完毕 · 返港提交本星系航图")
	} else {
		p.notice(fmt.Sprintf("测绘记录 · %s　%d / 4", wayName(p.sector, orbit), bits.OnesCount32(flags)+1))
	}
}

func (z *sector) fileChart(p *pilot, c Command, now int64) {
	if !p.Docked || z.info.Orbit != 0 || c.Origin != z.info.ID+1 {
		p.notice("请在测绘所在星系的星港提交航图")
		return
	}
	j, flags := p.chart()
	if flags != 15 {
		p.notice("本星系航图尚未完成或已经提交")
		return
	}
	reward := codex.Orbits[0].Base
	if z.info.Security < .5 {
		reward = codex.Orbits[0].Risk
	}
	if p.Credits > maxBalance-reward {
		p.notice("钱包余额达到上限")
		return
	}
	p.Charts[j] |= 16
	p.Credits += reward
	p.Standing += 4
	p.write(now, "测绘局 · "+z.info.Name, reward)
	p.notice(fmt.Sprintf("航图入库 · 信用点 +%d · 声望 +4", reward))
}

type plasmaWeather struct {
	Until  int `json:"until"`
	Linked int `json:"linked"`
}

func (z *sector) scatter(n int) {
	for i := range n {
		angle := float64(z.space.serial)*2.399963 + float64(z.info.ID%131)*.163
		radius := 5 + float64(z.space.serial%4)
		z.location("wreck", fmt.Sprintf("方舟遗舱 · %02d", int(z.space.serial%99)+1), 2, z.port.X+math.Cos(angle)*radius, z.port.Y+math.Sin(angle)*radius, 150+i*15)
	}
	z.fresh = true
}

func (z *sector) phenomena(frame uint64) {
	switch z.info.Orbit {
	case 3:
		// Physical salvage is shared and finite. More traffic brings the next
		// fragment into range sooner, bounded by the existing nine-wreck cap.
		if z.drift > 0 {
			z.drift--
			return
		}
		n := 0
		for _, s := range z.space.finds {
			if s.Kind == "wreck" {
				n++
			}
		}
		if n < min(8, 3+len(z.pilots)/3) {
			z.scatter(1)
		}
		z.drift = max(12, 80/max(1, len(z.pilots)))
	case 4:
		a := z.radiation()
		// Absolute world phase. Leaving and returning cannot reset the flare.
		z.weather.Until = (a.Period - int((frame+uint64(z.info.ID)*47)%uint64(a.Period))) % a.Period
		z.weather.Linked = 0
		if z.weather.Until == a.Warning {
			z.announce(fmt.Sprintf("%s预警 · %d 秒后到达，请靠近%s或归港信标", a.Hazard, a.Warning*TickMS/1000, z.port.Name))
		}
		for _, p := range z.pilots {
			if p.Docked || p.crossing() {
				continue
			}
			if z.weather.Until == 0 {
				if distance(&p.ship, &z.port) <= 5 || distance(&p.ship, &z.gate) <= 3 || p.Barrier > 0 {
					p.notice("屏蔽生效 · 已避开" + a.Hazard)
				} else {
					flare := Entity{Name: a.Hazard, ID: z.localID("flare")}
					if z.hitPilot(p, a.Damage, &flare) {
						continue
					}
					message := fmt.Sprintf("%s命中 · 损伤 %d", a.Hazard, a.Damage)
					if a.Drain > 0 {
						used := min(p.Energy, a.Drain)
						p.Energy -= used
						message += fmt.Sprintf(" · 电容 −%d", used)
					}
					p.notice(message)
				}
			}
			if p.Action == "sample" && p.Target == z.cells.ID && distance(&p.ship, z.cells) <= 2.001 {
				z.weather.Linked++
			}
		}
	}
}

func (z *sector) connectInstrument(p *pilot, c Command) {
	i := z.info.Orbit
	if c.Origin != p.sector+1 || c.Item != i || (i != 1 && i != 4) || i == 1 && c.Target != z.port.ID || i == 4 && c.Target != z.cells.ID {
		p.notice("测绘设备已离开本航区")
		return
	}
	if i == 4 {
		if t := p.SolarReady - z.world.now(); t > 0 {
			p.notice(fmt.Sprintf("集能电路将在 %d 秒后复位", t))
			return
		}
		if p.room() <= 0 {
			p.notice("请至少腾出一个货舱空位")
			return
		}
	}
	if p.Action == "sample" && p.Target == c.Target {
		return
	}
	p.holdFire()
	p.course("sample", c.Target)
}

func (z *sector) sample(p *pilot, e *Entity) {
	i := z.info.Orbit
	spec := codex.Orbits[i]
	delta := 1
	if i == 4 && z.weather.Linked >= 2 {
		delta = 2
	}
	p.TaskTime += delta
	if p.TaskTime < spec.Ticks {
		return
	}
	p.stop()
	switch i {
	case 1:
		p.notice("天梯已校准 · 可在行星开发界面提货和充能")
	case 4:
		now := z.world.now()
		n := min(p.room(), z.radiation().Cells)
		if n < 1 || now < p.SolarReady {
			p.notice("集能设备暂不可用")
			return
		}
		p.SolarReady = now + spec.Cooldown
		p.adjust(cell, n)
		p.notice(fmt.Sprintf("集能完成 · 晶格电池 × %d", n))
	default:
		return
	}
	p.plot(i)
	z.impact(&p.ship, e, "echo", 1)
}
