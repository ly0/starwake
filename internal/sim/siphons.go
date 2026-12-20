package sim

const intakeRangeKM = 1.5

// Each slot has its own next server frame. Reaching a cloud or selecting
// it never starts extraction. Capacitor is reserved at the start of every
// full cycle, and unused volume is never credited on a broken lock.
type intakeTimers [8]uint64
type cloudGauge struct {
	Slot    int    `json:"slot"`
	Item    int    `json:"item"`
	Target  string `json:"target,omitempty"`
	Yield   int    `json:"yield"`
	Cycle   int    `json:"cycle"`
	Residue int    `json:"residue,omitempty"`
	Seconds int    `json:"seconds"`
}

func (p *pilot) intake(slot int) *article {
	a := product(p.Equipment.Instruments[p.Active][slot])
	if a == nil || a.Role != "gas" {
		return nil
	}
	return a
}
func (p *pilot) cloudPanel(s surveySite, r *roomDetails) {
	r.Clouds = s.gases(p.grid, p)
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
		g := cloudGauge{Slot: i, Item: a.ID, Seconds: secs, Yield: p.gasOutput(a), Cycle: a.n("cycle") / 1000, Residue: a.n("residue")}
		if b := p.grid.gasNode(int(p.intakeAt[i])); due != 0 && b != nil {
			g.Target = b.ID
		}
		r.Collectors = append(r.Collectors, g)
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

// Slot zero addresses the whole bank. A non-zero slot operates one head
// without interrupting another pilot or changing the other heads' targets.
// Explicit start/stop are idempotent. Older clients use a bank toggle.
func (p *pilot) ventGas(s surveySite, c Command) string {
	if farKind(s.Way) != nebula || s.Ore <= 0 {
		return "此处没有可采云气"
	}
	if c.Slot < 0 || c.Slot > len(p.intakes) || c.Pulse < 0 || c.Pulse > 2 {
		return "请选择已装配的采集槽位"
	}
	first, end := 0, len(p.intakes)
	if c.Slot != 0 {
		first, end = c.Slot-1, c.Slot
	}
	active := false
	for i := first; i < end; i++ {
		if p.intakes[i] != 0 {
			active = true
		}
	}
	if c.Pulse == 2 || active && c.Pulse == 0 {
		for i := first; i < end; i++ {
			p.intakes[i] = 0
		}
		return ""
	}
	if !p.instrument("gas") {
		return "请在高槽上线采集器并研习云气采集 I"
	}
	z := p.grid
	idx := 0
	if e := z.gasNode(1); e != nil && (c.Target == e.ID || c.Target == "" && s.gasLeft(0) == 0) {
		idx = 1
	}
	e := z.gasNode(idx)
	if e == nil || s.gasLeft(idx) == 0 || c.Target != "" && e.ID != c.Target {
		return "目标气云已消散或不在本区"
	}
	if !z.hasFix(p, e) {
		return "请先锁定云气节点"
	}
	if centerDistance(&p.ship, e) > intakeRangeKM {
		return "请靠近云气至 1.5 km 内"
	}
	for i := first; i < end; i++ {
		if p.intakes[i] != 0 && int(p.intakeAt[i]) != idx {
			return "该槽位正在抽取另一团气云，请先停止"
		}
	}
	started := active
	for i := first; i < end; i++ {
		if a := p.intake(i); a != nil && p.intakes[i] == 0 && p.primeIntake(i, a, z.launchFrame) {
			p.intakeAt[i] = uint8(idx)
			started = true
		}
	}
	if !started {
		return "没有可启动的采集器，请检查槽位和电容"
	}
	return ""
}
func (s surveySite) cloudProduct() int { return s.gasKind(0) }

func (z *sector) harvestCloud(h *clearingHouse, s surveySite, frame uint64, now int64) func() {
	before := s.Ore
	var flashes []Entity
	for _, p := range z.pilots {
		if p.intakes == (intakeTimers{}) {
			continue
		}
		if p.Docked || p.crossing() || p.Action == "slip" || s.defended(s.Way, now) || s.Ore <= 0 {
			p.intakes = intakeTimers{}
			p.notice("云气采集中止 · 请检查航行和警戒状态")
			continue
		}
		for i, due := range p.intakes {
			if due == 0 {
				continue
			}
			idx := int(p.intakeAt[i])
			e := z.gasNode(idx)
			if e == nil || s.gasLeft(idx) <= 0 || centerDistance(&p.ship, e) > intakeRangeKM || !z.hasFix(p, e) {
				p.intakes[i] = 0
				p.notice("云气采集中止 · 请检查距离、锁定和储量")
				continue
			}
			if frame < due {
				continue
			}
			p.intakes[i] = 0
			a := p.intake(i)
			if a == nil {
				continue
			}
			k := s.gasKind(idx)
			n := min(s.gasLeft(idx), p.gasOutput(a)*1000/product(k).Volume, p.miningRoom(k))
			if n <= 0 || !p.storeMined(k, n) {
				p.notice("云气采集暂停 · 请腾出货舱")
				continue
			}
			s.withdrawGas(idx, n)
			seed := int(pilotPhase(p.ID)) + int(s.ID) + i
			if int(riftMix(seed, int(frame))%100) < a.n("residue") {
				s.withdrawGas(idx, n*a.n("discard"))
			}
			// One roll for each successful extraction. Damage is applied
			// after the survey ledger has been released by farPulse.
			if s.flashPower() > 0 && riftMix(seed+71, int(frame)+idx*787)%100 < 6 {
				flashes = append(flashes, *e)
			}
			if s.gasLeft(idx) <= 0 {
				p.notice("本团气云已采尽")
				if s.Ore == 0 {
					s.deplete(now)
				}
				continue
			}
			if !p.primeIntake(i, a, frame) {
				p.notice("云气采集暂停 · 电容量不足")
			}
		}
	}
	if before != s.Ore {
		h.setSite(s)
		z.syncClouds(s)
	}
	if len(flashes) == 0 {
		return nil
	}
	return func() {
		for _, e := range flashes {
			z.flashCloud(e, s.flashPower())
		}
	}
}
