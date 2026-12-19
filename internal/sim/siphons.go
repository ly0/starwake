package sim

const intakeRangeKM = 1.5

// Each slot has its own next server frame. Reaching a cloud or selecting
// it never starts extraction. Capacitor is reserved at the start of every
// full cycle, and unused volume is never credited on a broken lock.
type intakeTimers [8]uint64
type cloudGauge struct {
	Slot    int `json:"slot"`
	Item    int `json:"item"`
	Seconds int `json:"seconds"`
}

func (p *pilot) intake(slot int) *article {
	a := product(p.Equipment.Instruments[p.Active][slot])
	if a == nil || a.Role != "gas" {
		return nil
	}
	return a
}
func (p *pilot) cloudPanel(r *roomDetails) {
	for i, due := range p.intakes {
		a := p.intake(i)
		if a == nil {
			continue
		}
		secs := 0
		if due != 0 {
			secs = 1
			if frame := p.grid.launchFrame; due > frame {
				secs = int((due - frame + 4) / 5)
			}
			if r.Drift == 0 || r.Drift > secs {
				r.Drift = secs
			}
		}
		r.Collectors = append(r.Collectors, cloudGauge{i, a.ID, secs})
	}
}
func (p *pilot) primeIntake(i int, a *article, frame uint64) bool {
	if p.Energy < p.moduleCost(a.n("draw")) {
		return false
	}
	p.Energy -= p.moduleCost(a.n("draw"))
	p.intakes[i] = frame + uint64(a.n("cycle")/TickMS)
	return true
}
func (p *pilot) ventGas(s surveySite) string {
	if farKind(s.Way) != nebula || s.Ore <= 0 {
		return "此处没有可采云气"
	}
	if p.intakes != (intakeTimers{}) {
		p.intakes = intakeTimers{}
		return ""
	}
	if !p.instrument("gas") {
		return "请在高槽上线采集器并研习云气采集 I"
	}
	z := p.grid
	if !z.hasFix(p, z.riftBeacon) {
		return "请先锁定云气节点"
	}
	if p.position().length() > intakeRangeKM {
		return "请靠近云气至 1.5 km 内"
	}
	for i := range p.intakes {
		if a := p.intake(i); a != nil {
			p.primeIntake(i, a, z.launchFrame)
		}
	}
	if p.intakes == (intakeTimers{}) {
		return "电容量不足，无法启动采集器"
	}
	return ""
}
func (s surveySite) cloudProduct() int {
	if s.Realm >= SectorCount || s.Tier >= 6 {
		return pickArticle("prize", "vapour")
	}
	return pickArticle("prize", "dust")
}
func (z *sector) harvestCloud(h *clearingHouse, s surveySite, frame uint64, now int64) {
	before := s.Ore
	k := s.cloudProduct()
	litres := product(k).Volume
	for _, p := range z.pilots {
		if p.intakes == (intakeTimers{}) {
			continue
		}
		if p.Docked || p.crossing() || p.position().length() > intakeRangeKM || !z.hasFix(p, z.riftBeacon) || s.defended(s.Way, now) || s.Ore <= 0 {
			p.intakes = intakeTimers{}
			p.notice("云气采集中止 · 请检查距离、锁定和储量")
			continue
		}
		for i, due := range p.intakes {
			if due == 0 || frame < due {
				continue
			}
			p.intakes[i] = 0
			a := p.intake(i)
			if a == nil {
				continue
			}
			n := min(s.Ore, p.gasOutput(a)*1000/litres, p.miningRoom(k))
			if n <= 0 || !p.storeMined(k, n) {
				p.intakes = intakeTimers{}
				p.notice("云气采集暂停 · 请腾出货舱")
				break
			}
			s.Ore -= n
			if int(riftMix(int(pilotPhase(p.ID))+int(s.ID)+i, int(frame))%100) < a.n("residue") {
				s.Ore -= min(s.Ore, n*a.n("discard"))
			}
			if s.Ore <= 0 {
				p.intakes = intakeTimers{}
				s.deplete(now)
				break
			}
			if !p.primeIntake(i, a, frame) {
				p.notice("云气采集暂停 · 电容量不足")
			}
		}
	}
	if before != s.Ore {
		h.setSite(s)
	}
}
