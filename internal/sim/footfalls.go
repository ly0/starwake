package sim

import "math"

// One snapshot stores the position under each sole in the local planet
// frame (east, up, south in millimetres), its heading in milliradians,
// the fraction of the current swing in thousandths, and peak lift in mm.
// Publish a fresh array each tick. Earlier packets may be in a send queue.
type footholds [4][6]int16

type plantedFoot struct {
	p, takeoff                trackPoint
	h, angle, fromYaw         float64
	elapsed, duration, stance int
	lift                      float64
}
type strideClock struct {
	feet         [4]plantedFoot
	cycles, yaw  float64
	trot, gallop bool
	settle       int
}

// Limb order is fore left, fore right, hind left, hind right. Place
// hooves slightly outboard of their joints to leave room for the chest.
func (v *specimen) hoofBase(i int, yaw float64) trackPoint {
	side, ahead := .493, 1.34
	if i >= 2 {
		side, ahead = .447, -1.27
	}
	if i%2 == 0 {
		side = -side
	}
	u := trackVector(yaw)
	return trackPoint{u.e*ahead + u.n*side, u.n*ahead - u.e*side}.mul(v.scale)
}

func (g *browseField) bed(p trackPoint) float64 {
	return g.world.relief(g.project(p).up().mul(g.world.Radius))
}

func (v *specimen) seedFeet() {
	v.path.gait = &strideClock{cycles: v.tide / (2 * math.Pi), yaw: v.Yaw}
	v.Stroke = v.tide
	for i := range v.path.gait.feet {
		f := &v.path.gait.feet[i]
		f.p = v.path.pos.add(v.hoofBase(i, v.Yaw))
		f.h = v.path.field.bed(f.p)
		f.angle = v.Yaw
	}
	v.contacts()
}

func (v *specimen) contacts() {
	frame := &footholds{}
	for i, f := range v.path.gait.feet {
		d := f.p.sub(v.path.pos)
		phase := float64(f.elapsed) / float64(max(1, f.duration))
		for j, n := range [...]float64{d.e, f.h - v.Height, -d.n, wrapped(f.angle), phase, f.lift} {
			frame[i][j] = int16(math.Round(1000 * n))
		}
	}
	v.Feet = frame
}

// Resolve the two halves of a predator's stride within each radio
// interval. The mid-step uses a private copy of the body transform and
// the same stride clock. Other animals still see one committed move.
func (v *specimen) bound(priorHeight float64) {
	gait := v.path.gait
	mid := *v
	path := *v.path
	mid.path = &path
	path.pos = path.start.add(path.pos).mul(.5)
	mid.Height = (priorHeight + v.Height) * .5
	turn := wrapped(v.Yaw - gait.yaw)
	mid.Yaw = wrapped(gait.yaw + .5*turn)
	mid.footfalls(flightStep * .5)
	v.HalfStep = mid.Feet
	v.footfalls(flightStep * .5)
	v.Curl += airLimit(airLimit(turn*4.33, 1)-v.Curl, .26)
	lunge := 0.
	if gait.gallop {
		lunge = 1
	}
	v.Power += airLimit(lunge-v.Power, .27)
}

func (v *specimen) footfalls(dt float64) {
	gait := v.path.gait
	turn := wrapped(v.Yaw - gait.yaw)
	gait.yaw = v.Yaw
	pace := v.Speed / v.scale
	run := max(pace, math.Abs(turn)*1.64/dt)
	if run > 3.26 {
		gait.trot = true
	}
	if run < 2.53 {
		gait.trot = false
	}
	// Four successive beats in a walk, two diagonal pairs in a trot.
	// In a fast escape the swing spans two radio ticks, the stance one.
	duty := .667
	var steps float64
	if gait.trot {
		duty = .5
		steps = max(3., math.Round(5.05/(dt*run)))
	} else if run > .001 {
		steps = min(18., max(6., math.Round(2.82/(dt*run))))
	}
	if v.Kind == reedCat {
		if run > 7.83 {
			gait.gallop = true
		}
		if run < 6.49 {
			gait.gallop = false
		}
		if gait.gallop {
			duty = .31
			steps = 6
		} else if run > .001 {
			steps = min(29., max(6., math.Round(3.82/(dt*run))))
			if !gait.trot {
				steps = min(36., max(9., math.Round(2.94/(dt*run))))
			}
		}
	}
	old := gait.cycles
	if steps > 0 {
		gait.cycles += 1. / steps
		gait.settle = 0
	} else {
		gait.settle++
	}
	v.Stroke = math.Mod(gait.cycles, 1.) * 2 * math.Pi
	for i := range gait.feet {
		f := &gait.feet[i]
		if f.duration > 0 && f.elapsed == f.duration {
			f.duration = 0
			f.elapsed = 0
			f.lift = 0
		}
		natural := v.path.pos.add(v.hoofBase(i, v.Yaw))
		if f.duration == 0 {
			phase := [4]float64{.25, .75, 0, .5}[i]
			if gait.trot {
				phase = [4]float64{0, .5, .5, 0}[i]
			}
			if gait.gallop {
				// Stagger the fore pair and the hind pair on alternate
				// sides. The forelimbs gather first, then the hindquarters.
				phase = [4]float64{1. / 6., 0, .5, 4. / 6.}[i]
				if v.ID%2 == 0 {
					phase = [4]float64{0, 1. / 6., 4. / 6., .5}[i]
				}
			}
			move := math.Floor(old-phase) != math.Floor(gait.cycles-phase)
			dist := math.Sqrt(natural.sub(f.p).sq()) / v.scale
			recover := gait.settle > 0 && gait.settle%4 == i && dist > .14
			cross := trackVector(v.Yaw + turn + math.Pi/2)
			delta := f.p.sub(v.path.pos)
			width := (cross.e*delta.e + cross.n*delta.n) / v.scale
			if i%2 == 0 {
				width = -width
			}
			if !move && !recover && dist < 1.836 && width > .179 && math.Abs(wrapped(f.angle-v.Yaw)) < .585 {
				continue
			}
			f.takeoff, f.fromYaw = f.p, f.angle
			f.duration = max(2, min(4, int(math.Round(steps*(1-duty)))))
			if v.Kind == reedCat {
				f.duration = max(3, min(7, int(math.Round(steps*(1-duty)))))
			}
			f.stance = max(1, int(steps)-f.duration)
			f.lift = v.scale * (.258 + min(.595, .042*run))
			if v.Kind == reedCat {
				f.lift = .143 + min(.563, run*.043)
			}
		}
		f.elapsed++
		u := float64(f.elapsed) / float64(f.duration)
		// Recover the foot towards the predicted midpoint of support.
		// Re-evaluate the landing during turns but never move a planted tip.
		left := float64(f.duration - f.elapsed)
		// A rising cadence can halve the next support interval while
		// this leg is still in the air. Do not overreach based on its
		// former walking speed, particularly on the inside of a bend.
		support := float64(min(f.stance, max(1, int(steps)-f.duration)))
		steer := airLimit(turn*(left+.5*support), .248)
		aim := v.Yaw + steer
		step := min(1.471*v.scale, .5*support*v.Speed*dt)
		lead := trackVector(v.Yaw + .5*steer).mul(step + left*v.Speed*dt)
		goal := v.path.pos.add(v.hoofBase(i, aim)).add(lead)
		// The rear feet pass just outside the front track at a run.
		// Widen the tracks before the two stance intervals can overlap.
		wide := max(0., min(1., (run-2.9)/3.7))
		wide *= wide * (3. - 2*wide)
		lane := [...]float64{.144, -.144, -.422, .422}[i]
		right := trackVector(aim + math.Pi/2)
		goal = goal.add(right.mul(lane * wide * v.scale))
		t := u * u * (3 - 2*u)
		f.p = f.takeoff.add(goal.sub(f.takeoff).mul(t))
		f.angle = wrapped(f.fromYaw + t*wrapped(aim-f.fromYaw))
	}
	v.separateFeet()
	// Lift from the bed under each swing. A convex bank can
	// protrude above the chord between takeoff and landing.
	for i := range gait.feet {
		f := &gait.feet[i]
		if f.elapsed > 0 {
			f.h = v.path.field.bed(f.p)
		}
	}
	v.contacts()
}

// Avoid the preceding footprint on the inside of a tight bend. Only
// an airborne leg or the next landing may move. Earlier contacts never
// slide, even when the support pattern changes from a trot to a walk.
func (v *specimen) separateFeet() {
	feet := &v.path.gait.feet
	span := .641 * v.scale
	ahead := trackVector(v.Yaw)
	side := trackPoint{ahead.n, -ahead.e}
	// Maintain the order of the feet along an oblique axis. A
	// distance-only constraint can swap two feet during a turn.
	outward := [2]trackPoint{side.mul(-.805).sub(ahead.mul(.593)), side.mul(.805).sub(ahead.mul(.593))}
	for sweep := 0; sweep < 8; sweep++ {
		clear := true
		for j := 1; j < 4; j++ {
			a := &feet[j]
			for i := 0; i < j; i++ {
				b := &feet[i]
				if a.elapsed+b.elapsed == 0 {
					continue
				}
				d := a.p.sub(b.p)
				normal := side
				if i%2 == j%2 {
					normal = outward[i%2]
				} else if j%2 == 0 {
					normal = side.mul(-1)
				}
				projected := normal.e*d.e + normal.n*d.n
				if projected >= span-1e-5 {
					continue
				}
				shift := normal.mul(span - projected)
				if a.elapsed > 0 && b.elapsed > 0 {
					shift = shift.mul(.5)
				}
				if a.elapsed > 0 {
					a.p = a.p.add(shift)
				}
				if b.elapsed > 0 {
					b.p = b.p.sub(shift)
				}
				clear = false
			}
		}
		if clear {
			return
		}
	}
}
