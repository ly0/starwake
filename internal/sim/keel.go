package sim

import (
	"cmp"
	"math"
	"slices"
)

// The owner's instrument receives only its own mass and change of
// velocity. Spectators get a pair of public IDs, an orientation and a
// 10 m cell for the visible compression front. Neither packet is a command.
type keelReading struct {
	Frame  uint64   `json:"frame"`
	Peer   string   `json:"peer"`
	Mass   int      `json:"mass"`
	At     int      `json:"at"` // microseconds since the start of this physics step
	Before [3]int32 `json:"before"`
	After  [3]int32 `json:"after"`
	Count  int      `json:"count"`
}
type Skim struct {
	A     string   `json:"a"`
	B     string   `json:"b"`
	Point [3]int16 `json:"point"`
	Axis  [3]int16 `json:"axis"` // unit normal toward A in thousandths
	Power int      `json:"power"`
}

type keelBody struct {
	hull   *Entity
	player *pilot
	crew   *npc
	keelArc
	box               keelBox
	origin, tentative axis3
	hits              int
	first             float64
	partner           int
}

func (p *pilot) freeHelm() bool {
	// Do not move resting pilots, spawn points, scheduled handoffs, races
	// or anyone working an objective. A plain coast still has momentum.
	return !p.Docked && !p.receiving() && !p.inHarbourTrial() && !p.racing() && p.launch == nil &&
		(p.Action == "cruise" || helmSteers(p.Action) || p.Action == "idle" && p.velocity != (axis3{}))
}

// Verify that the provisional result is an uninterrupted local burn.
// A terminal capture, constrained wall or a structure takes precedence.
func (z *sector) traceKeel(b keelBody, end, final axis3) {
	if b.tau <= 0 || b.mass <= 0 {
		return
	}
	x, v := b.sample(flightStep)
	d, e := x.sub(end), v.sub(final)
	if d.dot(d) > 1e-16 || e.dot(e) > 1e-16 {
		return
	}
	b.origin, b.tentative = b.start, end
	b.box = b.bounds(end)
	z.keels = append(z.keels, b)
}

func (z *sector) tracePilot(p *pilot, before, v axis3, hot bool) {
	if !p.freeHelm() || p.contact != ([3]int32{}) || p.velocity == (axis3{}) {
		return
	}
	d := p.flightHandling()
	mass := d.Mass
	if hot {
		mass = d.HotMass
	}
	order := p.demand
	if p.Action == "idle" {
		order = axis3{}
	}
	a := keelArc{start: before, v: v, order: order, mass: float64(mass), tau: d.cruise(hot).tau, radius: portLibrary().radius[p.Class] + hullPadding}
	z.traceKeel(keelBody{hull: &p.ship, player: p, keelArc: a}, p.position(), p.velocity)
}

type crewFix struct{ point, velocity axis3 }

func (z *sector) traceCrew(u *npc, prior crewFix) {
	h := &u.helm
	if u.HP <= 0 || h.lights&glanced != 0 {
		return
	}
	// An active patrol can momentarily hold its position. A freighter
	// already working or completing a delivery stays on that berth.
	if h.velocity == (axis3{}) && (u.Kind == "trader" || prior.velocity != (axis3{})) {
		return
	}
	// Same hull classes as the local patrol and commercial traffic
	// controllers. Transit lines and scripted mission craft are separate.
	var class int
	switch u.Kind {
	case "guard":
		class = 4
	case "pirate":
		class = 0
	case "trader":
		class = 3
		if job := portJob(&u.Entity); job != nil {
			class = job.drive
		} else if z.field != nil {
			class = 2
		}
	default:
		return
	}
	d := codex.Hulls[class].Drive
	tau := float64(d.Mass) * d.Inertia * 1e-6
	// Recover the actual constant order, including a braking/avoidance
	// burn. No change to the NPC command interface or its decision timing.
	order := prior.velocity.add(h.velocity.sub(prior.velocity).mul(1 / -math.Expm1(-flightStep/tau)))
	a := keelArc{start: prior.point, v: prior.velocity, order: order, mass: float64(d.Mass), tau: tau,
		radius: portLibrary().traffic[trafficHull(&u.Entity)] + hullPadding}
	z.traceKeel(keelBody{hull: &u.Entity, crew: u, keelArc: a}, axis3{u.X, u.Y, u.Z}, h.velocity)
}

// Keep the protected docking apron and gate transfer volume clear of
// player-induced displacements. Already overlapping shields pass freely
// until they separate. We never teleport a hull out of an overlap.
func (z *sector) quietKeel(p axis3, radius float64) bool {
	inside := func(h Entity, r float64) bool {
		x := p.sub(axis3{h.X, h.Y, h.Z})
		return x.dot(x) <= (r+radius)*(r+radius)
	}
	return z.port.Kind == "station" && inside(z.port, 5) || z.gate.Kind == "gate" && inside(z.gate, gateUseKM+z.gate.rim())
}

const keelLimit = 4 // bound simultaneous pile-ups and snapshot growth

func (z *sector) consider(i, j int) {
	a, b := &z.keels[i], &z.keels[j]
	if a.hits >= keelLimit || b.hits >= keelLimit || !a.box.overlaps(b.box) {
		return
	}
	t, ok := keelTime(a.keelArc, b.keelArc)
	if !ok || t > a.first || t == a.first && j >= a.partner {
		return
	}
	x, _ := a.sample(t)
	y, _ := b.sample(t)
	if z.quietKeel(x, a.radius) || z.quietKeel(y, b.radius) {
		return
	}
	a.first, a.partner = t, j
}

func (z *sector) nearestKeel(i int) {
	a := &z.keels[i]
	a.partner, a.first = -1, flightStep+1
	if a.hits >= keelLimit {
		return
	}
	for j := i + 1; j < len(z.keels); j++ {
		z.consider(i, j)
	}
}

func (z *sector) settleKeels() {
	// A later pilot or local patrol may have triggered rescue after
	// this provisional flight. Never write an old arc over a transfer.
	bodies := slices.DeleteFunc(z.keels, func(b keelBody) bool {
		p := b.player
		return p != nil && (!p.freeHelm() || p.grid != z || p.position() != b.tentative)
	})
	defer func() {
		clear(bodies)
		z.keels = bodies[:0]
	}()
	if len(bodies) < 2 {
		return
	}
	// A ship's place in the rotating contest for resources must not
	// determine which of two coincident events is processed first.
	slices.SortFunc(bodies, func(a, b keelBody) int {
		if a.player == nil && b.player != nil {
			return 1
		}
		if a.player != nil && b.player == nil {
			return -1
		}
		return cmp.Compare(a.hull.ID, b.hull.ID)
	})
	n := 0
	for n < len(bodies) && bodies[n].player != nil {
		z.nearestKeel(n)
		n++
	}
	// Keep only the next event for each row of the upper triangle.
	// Revisit just the two changed paths and any invalidated row minima.
	// Storage is linear in the number of movers, even in a busy port.
	for {
		i, t := -1, flightStep+1
		for k := 0; k < n; k++ {
			if bodies[k].first < t {
				i, t = k, bodies[k].first
			}
		}
		if i < 0 {
			return
		}
		j := bodies[i].partner
		z.meetKeels(&bodies[i], &bodies[j], t)
		for k := 0; k < n; k++ {
			q := &bodies[k]
			if k == i || k == j || q.partner == i || q.partner == j {
				z.nearestKeel(k)
				continue
			}
			if k < i {
				z.consider(k, i)
			}
			if k < j {
				z.consider(k, j)
			}
		}
	}
}

// The public movement format supports up to 40 km/s. In the exceptional
// case of a very light hull being pushed past that range by repeated
// impacts, dissipate only relative motion. Clamping each ship separately
// would create or destroy net momentum.
func keelEnvelope(a, b axis3, ma, mb float64) (axis3, axis3) {
	const top = 40.
	if a.dot(a) <= top*top && b.dot(b) <= top*top {
		return a, b
	}
	centre := a.mul(ma / (ma + mb)).add(b.mul(mb / (ma + mb)))
	low, high := 0., 1.
	for range 36 {
		f := (low + high) * .5
		x, y := centre.add(a.sub(centre).mul(f)), centre.add(b.sub(centre).mul(f))
		if x.dot(x) > top*top || y.dot(y) > top*top {
			high = f
		} else {
			low = f
		}
	}
	return centre.add(a.sub(centre).mul(low)), centre.add(b.sub(centre).mul(low))
}
func keelGrid(v axis3, units float64) [3]int16 {
	return [3]int16{int16(math.Round(v.x * units)), int16(math.Round(v.y * units)), int16(math.Round(v.z * units))}
}
func (z *sector) meetKeels(a, b *keelBody, t float64) {
	x, u := a.sample(t)
	y, w := b.sample(t)
	n := x.sub(y).direction()
	v, s := keelDeflect(u, w, n, a.mass, b.mass)
	v, s = keelEnvelope(v, s, a.mass, b.mass)
	if len(z.skims) < 64 {
		strength := clamp(int(math.Round(-u.sub(w).dot(n)*2)), 1, 8)
		z.skims = append(z.skims, Skim{a.hull.ID, b.hull.ID, keelGrid(x.sub(n.mul(a.radius)), 100), keelGrid(n, 1000), strength})
	}
	z.applyKeel(a, b.hull.ID, t, x, u, v)
	z.applyKeel(b, a.hull.ID, t, y, w, s)
	z.fresh = true
}
func (z *sector) applyKeel(a *keelBody, peer string, t float64, x, in, out axis3) {
	a.hits++
	a.at, a.start, a.v, a.order = t, x, out, axis3{}
	// Suspend thrust for the fraction after contact. Never extrapolate a
	// second, unchecked segment through a wall, a station rim or a gate.
	path := passageStep{pos: x, v: out}
	if flightStep > t {
		f := freeFlight{z.solid(), a.radius, z.limitKM()}
		f.integrate(&path, envelope{limit: 40, tau: a.tau}, axis3{}, flightStep-t)
	}
	if path.v.length() < driftFloor {
		path.v = axis3{}
	}
	a.box = a.bounds(path.pos)
	e := a.hull
	e.X, e.Y, e.Z = path.pos.x, path.pos.y, path.pos.z
	if p := a.player; p != nil {
		if a.hits == 1 {
			p.keel = &keelReading{Frame: z.launchFrame, Peer: peer, Mass: int(a.mass), At: int(math.Round(t * 1e6)),
				Before: millimetresPerSecond(in), After: millimetresPerSecond(out)}
			p.contact = millimetres(x)
		}
		p.keel.Count = a.hits
		p.fresh = true
		p.bumps++
		p.burn, p.pass = manoeuvre{}, localPass{}
		p.velocityAt(path.v)
		p.face = p.face.turned(path.pos.sub(a.origin))
		if path.contacts > 0 || path.edge {
			p.stop()
			p.notice("偏转后接近设施或航区边缘，已收油")
		}
	} else {
		h := &a.crew.helm
		if a.hits == 1 {
			h.touch = keelGrid(x, 100)
		}
		h.lights = glanced
		h.burn, h.lane = manoeuvre{}, nil
		h.velocity = path.v
		e.Face = e.Face.turned(path.pos.sub(a.origin))
	}
	if path.edge || path.contacts > 0 || path.v == (axis3{}) {
		a.hits = keelLimit
	}
}

func (z *sector) flyCrew(frame uint64) {
	z.movePortShips(frame)
	if len(z.keels) == 0 {
		z.runCrew(frame)
		return
	}
	var prior [4]crewFix
	for i := range z.crew {
		a := &z.crew[i]
		prior[i] = crewFix{axis3{a.X, a.Y, a.Z}, a.helm.velocity}
	}
	z.runCrew(frame)
	for i := range z.crew {
		z.traceCrew(&z.crew[i], prior[i])
	}
	z.settleKeels()
}

// KeelRadii publishes only model radii, in millimetres. The order matches
// the hull and NPC catalogue entries used by the exterior camera.
func KeelRadii() []int {
	lib := portLibrary()
	sizes := make([]int, 0, len(lib.radius)+len(lib.traffic))
	// Art ID 214 belongs to the capsule. The new ships follow it on the
	// wire, although the simulation always puts the capsule last.
	for _, group := range [][]float64{
		lib.radius[:legacyShips], lib.traffic[:], lib.radius[legacyShips:firstCapsuleClass],
		lib.radius[capsuleClass:], lib.radius[firstCapsuleClass:capsuleClass],
	} {
		for _, r := range group {
			sizes = append(sizes, int(math.Round((r+hullPadding)*1e6)))
		}
	}
	return sizes
}
