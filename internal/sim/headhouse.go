package sim

import (
	_ "embed"
	"math"
	"sync"
)

// A-01's sky terminal is part of the same landing station. It has no
// separate inventory, access policy, fitting, fire control or ownership.
// The public beacon is an inert navigation aid on the observation grid.
const (
	liftBeacon = 9182
	liftBound  = 16384 // metres; the descending cable is swept separately
	liftAxis   = 4.75  // km above the winding room; centre of the freight bore
	liftCable  = .063  // km, same width as the high climber on the ground
	mastTop    = 13340.
)

//go:embed headhouse.bin
var liftMetal []byte

var liftShell = sync.OnceValue(func() *metalMesh {
	m := &metalMesh{cable: true}
	if len(readSiteMesh(m, unpackSite(liftMetal), liftBound)) != 0 {
		panic("extra lift metal")
	}
	return m
})

// Both cameras use the physical fix, not the zoomed solar-system map.
// A birthplace can be on a tilted orbit or on the other side of a star.
// Transform ground east/up/south to local space east/north/up. The
// orbital crosshead is offset to leave the original arrival fix open.
func surfaceToSpace(v axis3) axis3 { return axis3{v.x, -v.z, v.y} }

type liftFrame struct {
	center axis3
	normal heading
}

func skyFix(c *descentChart) liftFrame {
	east, north, up := c.Home.basis()
	_, az := c.Home.fix(c.Samples[0].At, c.Radius)
	sn, cs := math.Sincos(az)
	foot := east.mul(3.26 * sn).add(north.mul(3.26 * cs)).add(up.mul((c.Sites[0].H + mastTop - c.Start) * .001))
	aim := east.mul(25).sub(up.mul(liftAxis))
	h := initialHeading.turned(surfaceToSpace(aim.sub(foot)))
	// Encode first. The clients can reconstruct these exact orthogonal
	// axes from the normal transmitted in hundredths of a degree.
	v := h.vector()
	p := surfaceToSpace(foot)
	d := -liftAxis - p.dot(v)
	center := p.add(v.mul(d))
	round := func(u float64) float64 { return math.Round(u*100) / 100 }
	return liftFrame{axis3{round(center.x), round(center.y), round(center.z)}, h}
}

func (f *terminalFrame) mountLine(c *descentChart) {
	line := skyFix(c)
	// Tie to the final surveyed deck (mountainous ports may have
	// been raised by hundreds of metres) and the rounded beacon.
	v := line.center
	w := axis3{v.x, v.z, -v.y}.mul(1000).add(c.Home.up().mul(c.Radius + c.Start)).sub(f.origin)
	f.Cable = [3]float64{w.dot(f.right), w.dot(f.up) - f.Datum - mastTop, w.dot(f.aft) + 3260}
	sn, cs := math.Sincos(float64(line.normal[0]) / angleSteps)
	r := axis3{cs, 0, sn}
	f.Across = [3]float64{r.dot(f.right), r.dot(f.up), r.dot(f.aft)}
}

func (d *planetDistrict) overhead(now int64) bool {
	if d != nil {
		for k := range d.count() {
			site, station, _ := d.lot(k)
			if site == 0 && station != nil && station.Ready <= now {
				return true
			}
		}
	}
	return false
}

// Called under the same hub read as the defence slots. The installation
// follows its built pad across a transfer or a temporary customs outage.
// A fresh sector restores the same pose before exposing its first orbit.
func (z *sector) serviceLift(b skyBody, d *planetDistrict, now int64) {
	if !d.overhead(now) {
		if current := z.hoist; current != nil {
			z.detachLock(current)
			delete(z.objects, current.ID)
			z.hoist = nil
			z.fresh = true
		}
		return
	}
	if z.hoist != nil {
		return
	}
	c := airChart(b)
	if c == nil || !c.solid() || c.Broken || c.Moon {
		return
	}
	frame := skyFix(c)
	pt := frame.center
	e := &Entity{ID: z.localID("sky-lift"), Name: b.name() + " · 天衡太空电梯", Kind: "beacon", Variant: liftBeacon, RimM: liftBound, X: pt.x, Y: pt.y, Z: pt.z, Face: frame.normal, Immortal: true}
	z.hoist = e
	z.objects[e.ID] = e
	z.fresh = true
	// Keep old marks and ships in the open bore intact. Only resolve
	// an actual pre-existing intersection on the commissioning tick.
	for _, p := range z.players {
		if p.grid == z && !p.crossing() {
			p.clearSavedFix()
		}
	}
}

func liftBody(e *Entity) structure {
	up := e.Face.vector()
	sn, cs := math.Sincos(float64(e.Face[0]) / angleSteps)
	right := axis3{cs, -sn, 0}
	return structure{liftShell(), axis3{e.X, e.Y, e.Z}, right, up, right.cross(up)}
}

// A thin line runs further than the 304 km local cube. Packing it into
// the hub BVH would degrade close accuracy from half a metre to tens of
// metres. Intersect the expanded finite cylinder analytically instead.
// Radius includes the swept ship. Near ends are inside solid collars.
func lineContact(a, d, axis axis3, span, r float64) (float64, axis3, bool) {
	h, v := a.dot(axis), d.dot(axis)
	lo, hi := clipPlane(-r, span+r, h, v, 0, 1)
	if lo > hi {
		return 0, axis3{}, false
	}
	at := a.sub(axis.mul(h))
	dv := d.sub(axis.mul(v))
	g := at.dot(at) - r*r
	u := dv.dot(dv)
	if u < 1e-18 {
		if g > 0 {
			return 0, axis3{}, false
		}
	} else {
		b := at.dot(dv)
		root := b*b - u*g
		if root < 0 {
			return 0, axis3{}, false
		}
		root = math.Sqrt(root)
		lo = max(lo, (-b-root)/u)
		hi = min(hi, (-b+root)/u)
		if lo > hi {
			return 0, axis3{}, false
		}
	}
	return lo, at.add(dv.mul(lo)), true
}

func (s structure) cableStrike(p, d axis3, r float64) touch {
	if p.dot(s.y) > -8+d.length()+r {
		return touch{}
	}
	start := p.add(s.y.mul(8))
	t, n, hit := lineContact(start, d, s.y.mul(-1), 620, r+liftCable)
	if !hit {
		return touch{}
	}
	if d != (axis3{}) && n.dot(d) >= 0 {
		return touch{}
	}
	if n.length() < 1e-9 {
		return touch{t, s.x}
	}
	return touch{t, n.direction()}
}

func (f *terminalFrame) lineSweep(a, b axis3, span float64) float64 {
	if max(a.y, b.y) < mastTop-100 {
		return 1
	}
	v := axis3{f.Cable[0], f.Cable[1], f.Cable[2]}
	if v.y <= 0 {
		return 1
	}
	at := axis3{0, mastTop, -3260}
	t, _, hit := lineContact(a.sub(at), b.sub(a), v.direction(), v.length(), liftCable*1000+span)
	if !hit {
		return 1
	}
	return t
}

// Reuse the exact simulation checkpoints for both route planning and
// flight. A sweep covers the chord between successive ticks. A transit
// near the pole or across a hemisphere cannot be tested as one chord.
func (e *nearFlight) checkpoint(tick int) (globePoint, float64) {
	if tick <= 0 {
		return e.from, e.alt
	}
	if tick >= e.Legs {
		return e.to, e.goal
	}
	u := float64(tick) / float64(e.Legs)
	h, v := flightEase(u), flightEase(u)
	if e.Phase == "entry" {
		ramp := 1 - coastBlend(u)
		h, v = 1-math.Pow(ramp, 2.94), 1-math.Pow(ramp, 3.58)
	} else if e.Phase == "climb" {
		v = math.Pow(coastBlend(u), 2.67)
	}
	at := e.from
	if e.span > .001 {
		dy, dx := math.Sincos(e.course)
		at = e.from.offsetMeters(e.span*h*dy, e.span*h*dx, e.world.Radius)
	}
	return at, mixHeight(e.alt, e.goal, v)
}

// Steer coasting and descending ships past the high cable before
// starting the leg. Preserve altitude, duration, requested fixes and
// the entire low approach. No change to manual flight or deck checks.
func (e *nearFlight) planCable() []globePoint {
	c := e.world
	if c == nil || e.Legs < 2 || max(e.alt, e.goal) < mastTop || e.Phase == "climb" {
		return nil
	}
	f := c.terminal()
	if f == nil || f.Cable[1] <= 0 {
		return nil
	}
	axis := axis3{f.Cable[0], f.Cable[1], f.Cable[2]}.direction()
	last := f.local(c, e.from, e.alt)
	for i := 1; i <= e.Legs; i++ {
		p, h := e.checkpoint(i)
		q := f.local(c, p, h)
		if frac := f.lineSweep(last, q, flightSpan+72); frac < 1 {
			norm := axis.cross(q.sub(last))
			if norm.length() < .01 {
				norm = axis3{1, 0, 0}
			}
			norm = norm.direction()
			mid := float64(i-1) + frac
			start := max(1, i-6)
			stop := min(e.Legs-1, i+5)
			change := make([]globePoint, e.Legs+1)
			for _, w := range []float64{505, -505, 1370, -1370, 3200, -3200} {
				a, alt := e.checkpoint(start - 1)
				prev := f.local(c, a, alt)
				success := true
				for j := start; j <= stop+1; j++ {
					at, height := e.checkpoint(j)
					now := f.local(c, at, height)
					if j <= stop && now.y > mastTop+240 {
						weight := flightEase(max(0, 1-math.Abs(float64(j)-mid)/6))
						dest, _ := f.world(c, now.add(norm.mul(w*weight)))
						now = f.local(c, dest, height)
						at = dest
					}
					if f.lineSweep(prev, now, flightSpan+7) < 1 {
						success = false
						break
					}
					change[j] = at
					prev = now
				}
				if success {
					for j := 1; j < start; j++ {
						change[j], _ = e.checkpoint(j)
					}
					for j := stop + 1; j <= e.Legs; j++ {
						change[j], _ = e.checkpoint(j)
					}
					return change
				}
			}
			break
		}
		last = q
	}
	return nil
}

// Set a normal flight destination, never a warp, berth request or
// invulnerable tour. From a lateral approach line up outside the nearer
// lock. A second order there takes the ship all the way through. The
// standard helm, speed control, anti-collision and weapons stay live.
func (z *sector) skyway(p *pilot, c Command) (axis3, bool) {
	if c.Origin == 0 || z.hoist == nil || c.Target != z.hoist.ID || p.Active != c.Value {
		p.notice("太空电梯或舰船已变化，请重新选择")
		return axis3{}, false
	}
	f := p.flightSpace()
	s := f.body
	if f.radius > 2.06 {
		p.notice("舰体超过货运环净空，请换用较小舰船")
		return axis3{}, false
	}
	here := p.position()
	local := s.local(here.sub(s.center))
	side := math.Copysign(1, local.x)
	fix := func(dir float64) axis3 { return s.center.add(s.x.mul(dir * 16.25)).add(s.y.mul(liftAxis)) }
	end := fix(-side)
	if math.Abs(local.x) < 10.8 {
		// In the tube continue on the current bearing through the next
		// aperture, even if we just passed the centre of the station.
		if toward := s.x.dot(p.face.vector()); math.Abs(toward) > .5 {
			end = fix(math.Copysign(1, toward))
		}
	}
	if s.cast(here, end.sub(here), f.radius+.03).hit() {
		end = fix(side)
		p.notice("飞向货运环外的引航点 · 到达后再按一次穿越")
	} else {
		p.notice("穿越太空电梯轨道港 · 沿三道货运环飞至另一端")
	}
	return end, true
}

// A small hull on a clear pass follows the service lane past both lock
// faces and round the side of the middle bearing. Work in coasting fixes:
// in one tick the free endpoint x+tau*v advances by exactly dt*order.
// Steering that point between targets *inside* the clear tube also keeps
// the lagging hull inside it. These are thrust orders, not position edits.
// A lateral arrival, a ship already skimming the shell or a large hull
// keeps the ordinary point approach and its straight collision test.
func (p *pilot) flyThrough(m envelope, end axis3) bool {
	if p.grid.hoist == nil {
		p.stop()
		p.notice("太空电梯已撤收，停止引航")
		return false
	}
	f := p.flightSpace()
	s := f.body
	here := s.local(p.position().sub(s.center))
	free := here.add(s.local(p.velocity).mul(m.tau))
	dir := math.Copysign(1, s.local(end.sub(s.center)).x)
	advance := free.x * dir
	inside := func(a axis3) bool { return math.Hypot(a.y-liftAxis, a.z)+f.radius <= 2.1 }
	if f.radius > .42 || advance > 11.7 || !inside(here) || !inside(free) {
		p.hoistRun = false
		return p.attain(m, end)
	}
	// Keep the same geographical bend in both directions. Enter the
	// lane over the first few kilometres, before the pilot lights.
	x := min(12.9, advance+1.08)
	mix := min(1., max(0., (22.+x)/8.4))
	bearing := .626*math.Tanh(x*dir*.235) - math.Pi/2
	radius := mix * mix * (3 - 2*mix) * (1.988 - f.radius)
	target := axis3{x * dir, liftAxis + radius*math.Cos(bearing), radius * math.Sin(bearing)}
	// Leave room for the full acquisition and braking arcs of the
	// normal helm. Throttle and modules still limit the requested thrust.
	speed := min(m.limit, .753, max(.39, 1.96/m.tau))
	order := s.world(target.sub(free).direction().mul(speed))
	p.thrust(m, order)
	return false
}
