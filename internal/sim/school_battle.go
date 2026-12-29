package sim

import (
	"fmt"
	"math"
)

// A closed exercise at the limb of the first planet. Only NewRehearsal
// writes the marker. The two lines are ordinary visible contacts. Locks,
// player weapons, damage layers, ship losses and wrecks use the live grid.
const (
	armadaOrbit = 5
	fleetLivery = 73
	lineSize    = 56
)

var battleCentre = axis3{64, 58, 3}

func (r *harborClass) enterBattle() error {
	r.hub.SurveySchool = true
	for i, c := range [][3]string{{"凌霄", "RAY", "白昼舰队"}, {"归鹭", "NEST", "归航哨所"}, {"明灯", "BEAM", "航路观察团"}} {
		if err := r.register(i, c[0], c[1], c[2]); err != nil {
			return err
		}
	}
	p := r.passengers[0]
	const hull = 156
	p.deliverHull(hull)
	r.Command(p.ID, Command{Op: "board", Item: hull})
	p.grid.command(p, Command{Op: "undock"})
	if p.Active != hull || p.Docked || mainLane(0, 1) != armadaOrbit {
		return fmt.Errorf("fleet departure")
	}
	p.clearPortClock()
	r.placeInRealm(p, mouth{0, armadaOrbit}, battleCentre.add(axis3{-4.5, -2, .74}))
	p.face = initialHeading.turned(axis3{.9, .46, .06})
	r.syllabus.Stops[0].Approach = armadaOrbit
	return nil
}

// This optional cue is sent only on the training grid. The same contact
// IDs, elapsed ticks and result drive the flight camera and the briefing.
type fleetReport struct {
	Centre [3]float64 `json:"centre"`
	Flags  [2]string  `json:"flags"`
	Escort string     `json:"escort"`
	Tick   int        `json:"tick"`
	Result string     `json:"result,omitempty"`
}

func (b *schoolBattle) report() *fleetReport {
	if b == nil {
		return nil
	}
	r := &fleetReport{Centre: [3]float64{battleCentre.x, battleCentre.y, battleCentre.z},
		Flags: [2]string{b.lines[0][0].ID, b.lines[1][0].ID}, Tick: b.tick, Escort: b.lines[0][40].ID}
	if b.over {
		r.Result = "held"
		if b.lines[0][0].HP == 0 {
			r.Result = "lost"
		}
	}
	return r
}

func fleetContact(e *Entity) bool {
	return e != nil && e.Livery == fleetLivery && (e.Kind == "pirate" || e.Kind == "guard")
}

type battleLine [lineSize]Entity
type schoolBattle struct {
	salvos []resonance
	lines  [2]battleLine
	tick   int
	over   bool
}

// Long ships hold staggered stations on either wing. Cruisers work in
// echelons between them, with a clear central lane for the attack runs.
// Local X points from the van to the rear, Y into the formation.
var battleStations = [...]axis3{
	{25.6, 15.2, 2.1},
	{16.4, -5.8, 4.5}, {18.3, 3, -4.3}, {15.2, 5.4, 4.5},
	{15.7, 17, -5.5}, {15.4, 27, 4.8}, {22, 32, .3},
	{29, -2.5, 2.2}, {32, 33, -5}, {13.3, 40, -3.5},
}

// Each line has its own yard, silhouettes and drive colours.
var battlePairs = [...][2]int{
	{192, 199}, {168, 165}, {176, 179}, {160, 163}, {168, 169},
	{176, 179}, {186, 189}, {186, 189}, {160, 163}, {162, 167},
}

func fleetClass(i, side int) (class, body, shield int) {
	switch {
	case i == 0:
		return battlePairs[0][side], 11500, 5580
	case i < len(battlePairs):
		return battlePairs[i][side], 1350 + i*127, 600 + i*55
	case i < 24:
		ships := [...][2]int{{112, 115}, {104, 111}, {116, 119}, {120, 123}}
		return ships[(i-10)/4][side], 405 + i*4, 169
	case i < 32:
		return 88 + 4*(i/4%2) + side*3, 255, 115
	case i < 44:
		return 56 + side*3, 137, 59
	default:
		return 40 + side*3, 84, 36
	}
}

// The courses and their derivatives share one clock. Sampled velocity
// also drives the exhaust and the client's interpolator, including on turns.
func battleRun(i, side int, t float64) (p, v axis3) {
	s := float64(2*side - 1)
	f := float64(i*7 + side*3)
	if i < 10 {
		p = battleStations[i]
		if side == 0 {
			p.y += 2.6 * math.Cos(f)
			p.z *= -.87
		}
		period := .024 + float64(i%4)*.003
		sin, cos := math.Sincos(t*period + f*.23)
		p.x = s * (p.x + 2.35*cos)
		p.y += 1.1 * sin
		p.z += .43 * sin
		v = axis3{-s * 2.35 * period * sin, 1.1 * period * cos, .43 * period * cos}
	} else if i < 32 {
		flight := float64((i - 10) / 4)
		slot := float64((i - 10) % 4)
		phase := (flight + float64(side)*.75) * 1.4
		sin, cos := math.Sincos(.081*t + phase)
		p = axis3{s * (8.61 + .68*slot + .61*cos), -7.9 + flight*8.6 + slot*1.95 + .76*sin,
			2.51*math.Sin(phase) + slot*.75 - 1.3 + .65*sin}
		v = axis3{-.04941 * s * sin, .06156 * cos, .05265 * cos}
	} else {
		flight, slot := float64((i-32)/4), float64((i-32)%4)-1.5
		speed := .21 + .037*float64(i/4%3)
		u := speed*t + flight*1.51 + .071*slot + float64(side)*.84
		sin, cos := math.Sincos(u)
		tier := [...]float64{2.75, 4.4, -2.13, 2.41, -3.5, 2.29}[int(flight)]
		p = axis3{s * (5.88*cos + .045*slot), -9.7 + flight*8.2 + 2.22*sin + .83*slot,
			s*(tier+1.05*sin+.28*cos) + .32*slot}
		v = axis3{-5.88 * s * speed * sin, 2.22 * speed * cos, s * speed * (1.05*cos - .28*sin)}
	}
	return battleCentre.add(p), v
}

func (b *schoolBattle) deploy(z *sector) {
	for side := range b.lines {
		for i := range b.lines[side] {
			kind, fleet := "guard", "白昼"
			if side == 1 {
				kind, fleet = "pirate", "蚀日"
			}
			class, hull, shield := fleetClass(i, side)
			spec := codex.Hulls[class]
			name := fmt.Sprintf("%s · %s %02d", fleet, spec.Name, i)
			if i == 0 {
				name = fleet + "旗舰 · " + spec.Name
			}
			e := &b.lines[side][i]
			*e = Entity{Kind: kind, Name: name, ID: z.localID(fmt.Sprintf("line%d-%02d", side, i)), Class: class,
				Livery: fleetLivery, RimM: (spec.RadiusMM + 999) / 1000, MaxHP: hull, HP: hull, Shield: shield, peakShield: shield}
			// The van is already engaged at entry. Units on the line with
			// battle damage still use the same armour and loss pipeline.
			if i == 1 || i == 13+side || i == 18+side || i == 33+side*6 || i == 47+side {
				e.Shield = 0
				e.HP = max(17, hull/7)
				if i == 1 && side == 1 {
					e.HP += 63
				}
			}
			z.objects[e.ID] = e
		}
	}
}

func (b *schoolBattle) show(show func(Entity)) {
	for side := range b.lines {
		for i := range b.lines[side] {
			if e := &b.lines[side][i]; e.HP > 0 {
				show(*e)
			}
		}
	}
}

// Vary call and response across divisions. The short salvos and heavy
// axial discharges are separate impacts, each with its own applied loss.
func fleetCycle(i int) (period, power int, arm string) {
	switch {
	case i == 0:
		return 14, 154, "prism"
	case i == 2 || i == 5 || i == 6 || i == 7:
		return 29 + i%3, fleetWarhead, "tide"
	case i < 10:
		if i%3 == 0 {
			return 21, 98, "prism"
		}
		if i%3 == 1 {
			return 18, 82, "shard"
		}
		return 16, 68, "pulse"
	case i < 24:
		return 17 + i%4, 27, "shard"
	case i < 32:
		return 13 + i%3, 18, "pulse"
	default:
		return 12 + i%4, 9, "pulse"
	}
}

func (line *battleLine) aim(i, volley int) *Entity {
	slot := i
	switch {
	case i == 0 && volley%4 != 0:
		slot = 1 + volley/3%9
	case i > 0 && i < 10:
		if volley%5 == 0 {
			slot = 0
		} else if volley%4 == 1 {
			slot = 10 + (i*5+volley/4)%14
		}
	case i >= 10:
		if volley%5 == 2 {
			slot = 1 + (i+volley)%9
		} else if volley%4 == 0 {
			slot = 32 + (i*5+volley/4)%24
		}
	}
	for n := 0; n < lineSize; n++ {
		if e := &line[(slot+n)%lineSize]; e.HP > 0 {
			return e
		}
	}
	return nil
}

const fleetWarhead = 23

func (z *sector) fleetHit(e, target *Entity, weapon string, damage int) {
	z.impact(e, target, weapon, min(target.HP+target.Shield, damage))
	if target.Kind == "pirate" {
		z.hitPirate(target, damage)
	} else if absorb(&target.Shield, &target.HP, damage) {
		z.wreck(target)
	}
}

// The five rounds in a rack are launched on consecutive ticks. Each is
// observable in transit. Retirement of either contact cancels it without
// a hit. This list is local to the exercise, never a player's launch queue.
func (b *schoolBattle) arrive(z *sector) {
	active := b.salvos[:0]
	for _, v := range b.salvos {
		a, m := z.objects[v.Ship], z.objects[v.Mark]
		if a == nil || m == nil || a.HP <= 0 || m.HP <= 0 {
			continue
		}
		if z.world.frame < v.End {
			active = append(active, v)
		} else {
			z.fleetHit(a, m, "tide", fleetWarhead)
		}
	}
	clear(b.salvos[len(active):])
	b.salvos = active
}

func (z *sector) fleetExercise() {
	if z.armada == nil {
		z.armada = &schoolBattle{}
		z.armada.deploy(z)
	}
	b := z.armada
	if b.over {
		return
	}
	for side := range b.lines {
		for i := range b.lines[side] {
			e := &b.lines[side][i]
			if e.HP <= 0 {
				continue
			}
			pos, v := battleRun(i, side, float64(b.tick)*flightStep)
			e.X, e.Y, e.Z = pos.x, pos.y, pos.z
			n := v
			if i < 32 {
				n = axis3{float64(1 - 2*side), .48 * math.Sin(float64(i*11)+float64(side*4)+float64(b.tick)*.004), -.28 * math.Sin(float64(i*7)+float64(b.tick)*.003)}
			}
			e.Face = e.Face.turned(n)
			*e = traceVelocity(*e, v, exhaust(n, 1.8))
		}
	}

	b.arrive(z)
	// Alternate the first shooter so a simultaneous exchange does not
	// consistently favour the same side. Retire downed contacts this tick.
	for i := range lineSize {
		for k := range 2 {
			side := (b.tick + i + k) % 2
			e := &b.lines[side][i]
			if e.HP <= 0 {
				continue
			}
			cycle, damage, weapon := fleetCycle(i)
			elapsed := b.tick + (i*7+side*5+i/4)%cycle
			opponents := &b.lines[1-side]
			target := opponents.aim(i, elapsed/cycle)
			// The intruders turn on the flagship first. Officers return
			// the barrage in divisions, without leaving the van undefended.
			if b.tick >= 351-62*side && (elapsed/cycle+i)%3 != 1 && opponents[0].HP > 0 {
				target = &opponents[0]
			}
			if target == nil {
				continue
			}

			// Return fire can only be drawn by an engaged pilot. A spectator
			// does not need a simulated lock or an invulnerability override.
			if side == 1 && i == 0 && elapsed/cycle%3 == 1 {
				for _, p := range z.pilots {
					if p.Fire == e.ID && z.hasFix(p, e) && distance(&p.ship, e) < 36 {
						target = &p.ship
						break
					}
				}
			}
			e.Action, e.Target = "attack", target.ID
			if weapon == "tide" {
				if elapsed%cycle < 5 {
					z.sequence++
					frame := z.world.frame
					b.salvos = append(b.salvos, resonance{Seq: z.sequence, Ship: e.ID, Mark: target.ID,
						From: [3]float64{e.X, e.Y, e.Z}, Start: frame, End: frame + 10 + uint64(distance(e, target)*.21)})
				}
			} else if elapsed%cycle == 0 {
				if p := z.players[target.ID]; p != nil {
					z.hitPilotWith(p, damage, e, e, weapon)
				} else {
					z.fleetHit(e, target, weapon, damage)
				}
			}
		}
	}
	b.tick++
}

// Player missiles and autonomous defences may land after the two
// lines have moved. Settle every loss before publishing the shared grid.
func (b *schoolBattle) finish(z *sector) {
	if b.over {
		return
	}
	b.over = b.lines[0][0].HP == 0 || b.lines[1][0].HP == 0
	for side := range b.lines {
		for i := range b.lines[side] {
			e := &b.lines[side][i]
			if e.HP <= 0 {
				if z.objects[e.ID] == e {
					z.detachLock(e)
					delete(z.objects, e.ID)
				}
			} else if b.over {
				e.Action, e.Target, e.Wake = "idle", "", wake{}
				e.Immortal = true
				z.detachLock(e)
				for _, p := range z.pilots {
					p.cease(e.ID)
				}
			}
		}
	}
	if b.over {
		b.salvos = nil
		message := "蚀日旗舰已沉没 · 白昼舰队守住了航线"
		if b.lines[0][0].HP == 0 {
			message = "白昼旗舰已沉没 · 舰队停止交战"
		}
		for _, p := range z.pilots {
			p.notice(message)
		}
	}
}
