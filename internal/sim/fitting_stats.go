package sim

import "math"

// Resolve only when a fitting, skill or hull changes. Per-frame use is a
// small lookup, never a parse or a scan of parked hulls.
type fittedData struct {
	plan    fittedShip
	driveID int
	rackUse
	FrameResistance  float64 `json:"frameResistance,omitempty"`
	ShieldResistance float64 `json:"shieldResistance,omitempty"`
	HullResistance   float64 `json:"hullResistance,omitempty"`
	Group            int     `json:"group"`
	Miners           int     `json:"miners"`
	Booster          int     `json:"booster,omitempty"`
	MWD              bool    `json:"mwd,omitempty"`
	AB               bool    `json:"ab,omitempty"`
	Repairer         bool    `json:"repairer,omitempty"`
	Salvage          int     `json:"salvage,omitempty"`
}

type fitNumbers struct {
	stats              telemetry
	shield, hull, hold int
	reach              float64
}
type percentList struct{ better, worse, independent []float64 }

func (a *percentList) add(v float64, penalized bool) {
	if v == 0 {
		return
	}
	if !penalized {
		a.independent = append(a.independent, v*.01)
		return
	}
	if v > 0 {
		a.better = append(a.better, v*.01)
	} else {
		a.worse = append(a.worse, -v*.01)
	}
}
func (a *percentList) multiple() float64 {
	m := stacking(a.better, 1) * stacking(a.worse, -1)
	for _, x := range a.independent {
		m *= 1 + x
	}
	return m
}
func adjusted(x int, m float64) int { return max(1, int(math.Floor(float64(x)*m+.500000001))) }

// Flat amounts, multiplicative bonuses and penalized percentages are
// distinct. Offlining removes benefits, never intrinsic mass and drawbacks.
func (p *pilot) fittedNumbers(v fittedShip) fitNumbers {
	h, f, r, d, k := codex.Hulls[v.Hull], codex.Frames[v.Hull], p.Ranks, p.Level-1, fittings[v.Core]
	use, _ := p.inspectShip(v, p.mind)
	data := &fittedData{rackUse: use, plan: v}
	base := fitNumbers{
		stats: telemetry{Equipment: data, Output: int(math.Floor(use.PG)), Draw: int(math.Ceil(use.UsedPG)), Damage: h.Damage + 4*d + k.attack + 2*r[4],
			Mine: h.Mine + d/2 + k.mining + r[6], Scan: h.Scan, Repair: 35 + 4*r[3], Link: 42 + 5*r[10], Energy: 5},
		hold: p.trainedHold(v.Hull) + 20*d + k.hold + 18*r[1], hull: h.Armor + 20*d + 15*r[3], shield: h.Shield + 20*d + k.shield + 14*r[2], reach: h.Range + float64(r[5])*.5,
	}
	t := &base.stats
	speed := h.Speed + 100*d + k.speed + 80*r[0]
	mass := h.Drive.Mass
	var agility, velocity, shield, hull, hold, strength, resolution, signature, lockRange, shieldRes, hullRes, frameRes percentList
	groupMask := p.Rack.Groups[v.Hull].mask(v.main())
	for slot, raw := range v.Slots {
		if raw == 0 {
			continue
		}
		id, on := int(raw&127), raw < offline
		g := codex.Hardware[id]
		e := g.Effect
		mass += g.Mass
		if id < moduleCount {
			m := codex.Modules[id]
			a := m.Effects
			mass += int(math.Round(float64(h.Drive.Mass) * m.Drive.Plating))
			if on || a.Hold < 0 {
				base.hold += a.Hold
			}
			if on || a.Speed < 0 {
				speed += a.Speed
			}
			if on || a.Armor < 0 {
				base.hull += a.Armor
			}
			if on {
				base.shield += a.Shield
				base.reach += a.Range
				t.Damage += a.Damage
				t.Mine += a.Mine
				t.Scan += a.Scan
				t.Repair += a.Repair
				t.Link += a.Repair
				t.Energy += 2 * a.Regen
				if a.Ability > 0 {
					t.Abilities |= 1 << a.Ability
				}
				agility.add(-m.Drive.Agility*100, true)
				velocity.add(m.Drive.Velocity*100, true)
			}
		}
		// Negative velocity/HP and larger signatures are penalties. Rigging
		// skills mitigate each drawback before any per-attribute ranking.
		ratio := 1.
		if g.Position == rigRack {
			ratio -= .1 * float64(r[17])
			ratio *= p.mind.less("tuning")
		}
		if on || e.Shield < 0 {
			base.shield += e.Shield
		}
		if on || e.Signature > 0 {
			signature.add(float64(e.Signature)*ratio, true)
		}
		if on || e.Velocity < 0 {
			m := float64(e.Velocity)
			if m < 0 {
				m *= ratio
			}
			velocity.add(m, true)
		}
		if on || e.HullPct < 0 {
			m := float64(e.HullPct)
			if m < 0 {
				m *= ratio
			}
			hull.add(m, false)
		}
		if on || e.ShieldPct < 0 {
			m := float64(e.ShieldPct)
			if m < 0 {
				m *= ratio
			}
			shield.add(m, false)
		}
		if !on {
			continue
		}
		if j := channel(slot); j >= 0 && v.kindAt(j) >= 0 && groupMask&(1<<j) != 0 {
			data.Group++
		}
		switch g.Active {
		case "mine":
			data.Miners++
		case "boost":
			if data.driveID == 0 || id == 19 {
				data.driveID = id
			}
			if id == 19 {
				data.MWD = true
			} else {
				data.AB = true
			}
		case "repair":
			data.Repairer = true
		case "shield":
			data.Booster = e.PulseShield
		case "link":
			t.Abilities |= 1 << 3
		}
		data.Salvage += e.Salvage
		t.Mine += e.Mine
		t.Scan += e.Scan
		t.Link += e.Link
		t.Energy += e.Energy
		base.hull += e.Armor
		agility.add(-float64(e.Agility), true)
		hold.add(float64(e.HoldPct), false)
		strength.add(float64(e.Strength), true)
		resolution.add(float64(e.Resolution), true)
		lockRange.add(float64(e.LockRange), true)
		shieldRes.add(-float64(e.ShieldResist), true)
		hullRes.add(-float64(e.HullResist), true)
		shieldRes.add(-float64(e.Defense), false)
		hullRes.add(-float64(e.Defense), false)
		frameRes.add(-float64(3*e.Defense), false)
	}
	data.FrameResistance = rounded(100 * (1 - frameRes.multiple()))
	data.ShieldResistance = rounded(100 * (1 - shieldRes.multiple()*hullFactor(v.Hull, "shieldLoss", p.subject)))
	data.HullResistance = rounded(100 * (1 - hullRes.multiple()*hullFactor(v.Hull, "armorLoss", p.subject)))
	if v.Hull == 6 {
		t.Link += 20
	}
	// Role bonuses belong to the hull and never enter stacking order.
	role := float64(f.Bonus)*.01 + 1
	switch f.Role {
	case "armor":
		hull.add(float64(f.Bonus), false)
	case "shield":
		shield.add(float64(f.Bonus), false)
	case "velocity":
		velocity.add(float64(f.Bonus), false)
	case "mine":
		t.Mine = adjusted(t.Mine, role)
	case "resolution":
		resolution.add(float64(f.Bonus), false)
	case "range":
		base.reach *= role
	case "hold":
		hold.add(float64(f.Bonus), false)
	case "support":
		t.Link = adjusted(t.Link, role)
	case "strength":
		strength.add(float64(f.Bonus), false)
	}
	if data.Miners == 0 {
		t.Mine = 0
	}
	t.Damage = adjusted(t.Damage, strength.multiple())
	base.shield = adjusted(base.shield, shield.multiple())
	base.hull = adjusted(base.hull, hull.multiple())
	base.hold = adjusted(base.hold, hold.multiple())
	t.Receiver = receiver{
		Resolution: adjusted(h.Receiver.Resolution, (1+.05*float64(r[8]))*(1+.15*float64(t.Scan-h.Scan))*resolution.multiple()),
		Range:      adjusted(h.Receiver.Range, (1+.05*float64(r[5]))*lockRange.multiple()),
		Signature:  adjusted(h.Receiver.Signature, signature.multiple()),
	}
	for _, id := range p.Equipment.Instruments[v.Hull][:8] {
		if id != 0 {
			if a := mounted(id); id > 0 && dropBay(a) {
				t.Receiver.Signature += a.n("signatureM")
			}
			if a := mounted(id); a != nil && a.Role == "shade" {
				t.Receiver.Resolution = adjusted(t.Receiver.Resolution, a.Stats["acuity"])
			}
		}
	}
	rack := p.Equipment.Instruments[v.Hull]
	t.Receiver.Range = adjusted(t.Receiver.Range, rack.counterMultiplier(v.Hull, "rangePenalty"))
	t.Receiver.Resolution = adjusted(t.Receiver.Resolution, rack.counterMultiplier(v.Hull, "scanPenalty"))
	cruise := adjusted(yardVelocity(h, speed, r[0]), velocity.multiple())
	t.Drive = handling{Mass: mass, HotMass: mass, Inertia: h.Drive.Inertia * (1 - .05*float64(r[12])) * agility.multiple(), Cruise: cruise, Peak: cruise}
	if data.AB || data.MWD {
		setPropulsion(&t.Drive, h.Drive, r[13], data.driveID)
	}
	return base
}

func setPropulsion(d *handling, h hullDrive, skill, id int) {
	g := codex.Hardware[id]
	d.Bonus, d.Cost = h.Bonus, g.Energy
	if id == 19 {
		d.Bonus = 3.2
	} else if g.Burn > 0 {
		d.Bonus *= float64(g.Burn) * .01
	}
	d.Thrust = h.Thrust
	d.HotMass = d.Mass + h.Addition
	d.Bonus *= 1 + .05*float64(skill)
	d.Peak = adjusted(d.Cruise, 1+d.Bonus*float64(d.Thrust)/float64(d.HotMass))
}

func (d *handling) overdrive(factor float64) {
	d.Bonus *= 1.5 + .5*factor
	d.Peak = adjusted(d.Cruise, 1+d.Bonus*float64(d.Thrust)/float64(d.HotMass))
}
func (p *pilot) setFittedStats(v fittedShip) {
	a := p.fittedNumbers(v)
	// A completed lesson can change cruise speed in mid-cycle. Preserve
	// the selected drive and the heat state at the start of the pulse.
	if id := p.Rack.Switches.Drive; p.BoostTicks > 0 && id != 0 {
		setPropulsion(&a.stats.Drive, codex.Hulls[p.Active].Drive, p.Ranks[13], id)
		if p.boostHot {
			a.stats.Drive.overdrive(p.skyShift(5))
		}
	}
	p.stats, p.reachBase = a.stats, a.reach
	p.MaxShield, p.MaxHull, p.Capacity, p.MaxSpeed = a.shield, a.hull, a.hold, a.stats.Drive.Cruise
	p.tuneReach()
}
