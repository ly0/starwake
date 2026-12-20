package sim

import "math"

// The displayed integer is shared with ordinary modules. Keep fractional
// energy between server frames; a titan may add only 0.05% in one step.
const thermalUnit = 1000000

func (p *pilot) highTemperature() float64 {
	b := &p.Rack.Switches
	if b.Thermal > 0 && b.Heat[0] <= uint8((b.Thermal+5000)/10000) {
		return float64(b.Thermal) / thermalUnit
	}
	return float64(b.Heat[0]) * .01
}

func heatScale(i int) float64 {
	switch codex.Hulls[i].Line {
	case "TT", "XT":
		return .25
	case "CI", "IT", "DN", "ND", "XD", "LC", "SC", "XC":
		return .35
	case "CV", "CC", "FX", "FA":
		return .4
	case "BC", "BA", "CO", "BN":
		return .65
	case "ID", "CD":
		return 1
	case "DS", "TS":
		return .85
	}
	if i == 4 {
		return .85
	}
	return [...]float64{1, 1, .75, .5, .35}[codex.Frames[i].Size]
}

func (p *pilot) stepThermal(rate, sec float64) {
	b := &p.Rack.Switches
	t := p.highTemperature()
	if rate > 0 {
		t = 1 - (1-t)*math.Exp(-sec*heatScale(p.Active)*rate)
	} else if b.Thermal > 0 {
		t *= math.Exp(-.01 * sec)
		if t < .005 {
			t = 0
		}
	} else {
		return
	}
	b.Thermal = int(math.Round(t * thermalUnit))
	b.Heat[0] = uint8((b.Thermal + 5000) / 10000)
}

func (p *pilot) advancePulseTemperature() {
	if p.systems == nil && p.Rack.Switches.Thermal == 0 {
		return
	}
	rate := 0.
	if p.systems != nil {
		for i := range p.systems.slots[:8] {
			r := &p.systems.slots[i]
			if r.Heated && r.Left > 0 {
				rate += product(r.ID).factor("heatAbsorptionRate")
			}
		}
	}
	p.stepThermal(rate, flightStep)
}

func (p *pilot) heatRisk(delta int) float64 {
	t := p.highTemperature()
	if t <= 0 {
		return 0
	}
	v, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok {
		return 0
	}
	size := codex.Frames[p.Active].Slots
	attenuation := [9]float64{0, 0, .25, .5, .63, .707, .758, .794, .82}
	online := 0
	for i, id := range p.Equipment.Instruments[p.Active] {
		if id > 0 || v.Slots[i] > 0 && v.Slots[i] < offline {
			online++
		}
	}
	return t * float64(online) / float64(max(1, size[0]+size[1]+size[2]+size[3])) * math.Pow(attenuation[size[0]], math.Abs(float64(delta)))
}

func (p *pilot) thermalStrike(a *article, source int, key uint64) {
	before, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok {
		return
	}
	v := before
	// Normalize module HP to the wear gauge. One roll per source and physical
	// slot, bound to the paid cycle key even if the ship reconnects.
	rack := &p.Equipment.Instruments[p.Active]
	orig := *rack
	damage := int(math.Round(a.factor("heatDamage") * 100 / 40 * (1 - .05*float64(p.Ranks[20])) * p.mind.less("heat") * (1 + .5*p.skyShift(5))))
	for i := 0; i < codex.Frames[p.Active].Slots[0]; i++ {
		id := rack[i]
		raw := v.Slots[i]
		if id <= 0 && (raw == 0 || raw >= offline) {
			continue
		}
		if waveRoll(p.ID, "rack", source*8+i, key) >= p.heatRisk(source-i) {
			continue
		}
		w := &p.Equipment.Wear[p.Active][i]
		*w = uint8(min(100, int(*w)+damage))
		p.dirty()
		p.fresh = true
		if *w < 100 {
			continue
		}
		var name string
		if id > 0 {
			name = product(id).Name
			rack[i] = -id
			if p.systems != nil {
				r := &p.systems.slots[i]
				r.Repeat = false
				r.Cold = true
			}
		} else {
			name = codex.Hardware[raw].Name
			v.Slots[i] |= offline
			p.Rack.Switches.Hot &^= 1 << i
			p.stopChannels(1 << i)
			if codex.Hardware[raw].Active == "mine" && p.Action == "mine" {
				p.stop()
			}
		}
		p.notice(name + " 热损坏，已离线。停靠后可维修")
	}
	if before != v {
		v.chooseHead()
		p.Rack.reseat(before, v)
	}
	if before != v || *rack != orig {
		p.setEquipment(v)
		p.Rack.Order++
		p.setStats()
		p.clampVitals()
	}
}

// Finish only the elapsed part of already paid overloads. Replay at most
// one base period. No shots, capacitor use or new commands during absence.
func (p *pilot) recoverPulseTemperature(saved *systemView, ms int64) {
	if saved == nil || ms <= saved.At {
		return
	}
	gap := int((ms - saved.At) / TickMS)
	longest := 0
	var active [8]runRecord
	for _, r := range saved.Runs {
		if r.Heated && r.Slot < 8 {
			longest = max(longest, r.Left)
			active[r.Slot] = r
		}
	}
	for tick := 1; tick <= min(gap, longest); tick++ {
		rate := 0.
		for _, r := range active {
			if r.Left >= tick {
				rate += product(r.ID).factor("heatAbsorptionRate")
			}
		}
		p.stepThermal(rate, flightStep)
		for _, r := range active {
			if r.Left == tick {
				p.thermalStrike(product(r.ID), r.Slot, uint64(r.Key))
			}
		}
	}
	if gap > longest {
		p.stepThermal(0, float64(gap-longest)*flightStep)
	}
}
