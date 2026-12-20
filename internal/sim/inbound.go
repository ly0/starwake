package sim

import (
	"math"
	"math/rand/v2"
)

// Flight parameters are fixed at departure for all player crossings.
// Positions are heliocentric between beacons and grid-local near each
// endpoint. Times in seconds, speeds in m/s, distance in metres.
type inboundPort struct {
	Face    heading    `json:"face,omitzero"`
	ID      string     `json:"id"`
	Variant int        `json:"variant"`
	RimM    int        `json:"rimM"`
	Pad     [3]float64 `json:"pad"`
}

type inboundFlight struct {
	Screened  bool        `json:"screened,omitempty"`
	Intercept *netContact `json:"intercept,omitempty"`
	Pier      pierAdvice  `json:"pier,omitzero"`
	// A receipt belongs to exactly one outstanding automatic docking order.
	// Only the owning pilot sees it. It is never a public pier identifier.
	Order       int64       `json:"order,omitempty"`
	Kind        string      `json:"kind"`
	Metres      float64     `json:"metres,omitempty"`
	Port        inboundPort `json:"port,omitzero"`
	Ticks       int         `json:"ticks"`
	Rate        float64     `json:"rate"`
	Entry       float64     `json:"entry"`
	Exit        float64     `json:"exit"`
	Peak        float64     `json:"peak"`
	Rise        float64     `json:"rise"`
	Coast       float64     `json:"coast"`
	Fall        float64     `json:"fall"`
	Gap         int         `json:"gap"`
	EdgeOutside bool        `json:"edgeOutside,omitempty"`
	Stand       int         `json:"stand,omitempty"` // requested surface distance, km
	Dock        bool        `json:"dock"`
}

func inboundCurve(metres, rate, cruise float64) *inboundFlight {
	if metres < slipMinKM*1000 || rate <= 0 || cruise <= 0 {
		return nil
	}
	return flightEnvelope(metres, rate, cruise)
}

// The minimum is checked on the requested range. The final run can be
// shorter because of the stand-off, or an approach during calibration.
func flightEnvelope(metres, rate, cruise float64) *inboundFlight {
	if !(metres > 0 && rate > 0 && cruise > 0) || math.IsInf(metres+rate+cruise, 0) {
		return nil
	}
	entry, exit := .75*cruise, min(100., cruise/2)
	// Integrate v(t) = u*exp(k*t), then v(t) = peak*exp(-j*t).
	// The two boundary speeds matter at the last few metres. On a
	// short course solve for the attainable peak, with no cruise leg.
	k, j := rate, min(rate/3, 2.)
	peak := min(k*kmAU*1000, (metres+entry/k+exit/j)/(1/k+1/j))
	if peak <= max(entry, exit) {
		return nil
	}
	rise := math.Log(peak/entry) / k
	fall := math.Log(peak/exit) / j
	coast := max(0., (metres-(peak-entry)/k-(peak-exit)/j)/peak)
	return &inboundFlight{Ticks: int(math.Ceil((rise + fall + coast) * 1000 / TickMS)), Rate: k, Entry: entry, Exit: exit, Peak: peak, Rise: rise, Coast: coast, Fall: fall}
}

// Compute the small residual at either end without subtracting almost
// equal astronomical distances. Match the optical path in foldspeed.js.
func (f *inboundFlight) fraction(phase, metres float64) float64 {
	if phase <= 0 {
		return 0
	}
	if phase >= 1 {
		return 1
	}
	elapsed := phase * (f.Rise + f.Coast + f.Fall)
	switch {
	case elapsed < f.Rise:
		return f.Entry * math.Expm1(f.Rate*elapsed) / (f.Rate * metres)
	case elapsed < f.Rise+f.Coast:
		return ((f.Peak-f.Entry)/f.Rate + f.Peak*(elapsed-f.Rise)) / metres
	default:
		j := min(2., f.Rate/3)
		left := (1 - phase) * (f.Rise + f.Coast + f.Fall)
		return 1 - f.Exit*math.Expm1(j*left)/(j*metres)
	}
}

// Instantaneous physical speed. In particular the last sample must
// agree with the sublight integrator's initial condition on the next tick.
func (f *inboundFlight) speed(phase float64) float64 {
	if phase <= 0 {
		return f.Entry
	}
	if phase >= 1 {
		return f.Exit
	}
	total := f.Rise + f.Coast + f.Fall
	t := phase * total
	if t < f.Rise {
		return f.Entry * math.Exp(t*f.Rate)
	}
	if t >= f.Rise+f.Coast {
		return f.Exit * math.Exp((1-phase)*total*min(2., f.Rate/3))
	}
	return f.Peak
}

const citadelExitSpread = 2.5 // km around the nominated arrival fix

// An XL outer ring plus a 100 km stand-off can exceed the local grid on
// one axis. Keep the range and choose the nearest inbound bearing with
// room for the full exit sphere and the inertial coast, in that order.
func standBearing(centre, toward axis3, radius, drift, limit float64) (axis3, bool) {
	margin := limit - citadelExitSpread - drift
	fits := func(v axis3) bool {
		pt := centre.add(v.mul(radius))
		return max(math.Abs(pt.x), math.Abs(pt.y), math.Abs(pt.z)) <= margin
	}
	if fits(toward) {
		return toward, true
	}
	var best axis3
	score := 0.
	for _, v := range mooringDirections {
		if d := v.dot(toward); d > score && fits(v) {
			score, best = d, v
		}
	}
	return best, score > 0
}

func (z *sector) citadelInbound(p *pilot, x *stead, dock bool) {
	f, fix := z.citadelAim(p, x, dock, 0)
	if f == nil {
		p.Fix = x.apronMark(p)
		return
	}
	p.setCitadelFix(f, fix)
}

func (p *pilot) setCitadelFix(f *inboundFlight, fix *bookmark) {
	p.Inbound, p.Fix, p.voyage.Frames = f, fix, f.Ticks
}

// Select a three-dimensional point on the safe part of the exit sphere.
// Even if the pilot cancels docking and coasts, a hull with inertia tau
// needs v_exit*tau km of space. Neither ship nor structure is a point.
// The seed includes the order tick, and the result is locked before spool.
func (z *sector) citadelAim(p *pilot, x *stead, dock bool, km int) (*inboundFlight, *bookmark) {
	if km != 0 && (dock || km < 10 || km > maxArrivalKM) {
		return nil, nil
	}
	from, to := z.info.Orbit, x.Way
	m := p.stats.Drive.cruise(false)
	metres := orbitAU(p.sector, from, to) * kmAU * 1000
	rate := geo.WarpSpeed[p.Class] * p.mind.mult("warp")
	f := inboundCurve(metres, rate, m.limit*1000)
	if f == nil {
		return nil, nil
	}
	centre := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	toward := waySpace(p.sector, from).sub(waySpace(p.sector, to)).direction()
	radial := axis3{toward.x, -toward.y, toward.z}
	// The command holds the origin grid lock. Its most recent simulated
	// tick is stable even when another grid has begun the next step.
	rng := rand.New(rand.NewPCG(uint64(pilotPhase(p.ID))<<32^uint64(x.ID), z.launchFrame))
	drift := f.Exit / 1000 * m.tau
	clearance := max(.54, drift-1)
	minimum := max(0., (drift+.15-clearance)/citadelExitSpread)
	radius := x.rim() + approachRadius(&p.ship) + clearance
	if km > 0 {
		// Legacy transponders expose no hull radius. Keep the displayed
		// distance exact and check room for the actual hull separately.
		radius = x.rim() + p.ship.rim() + float64(km)
		clearance = radius - x.rim() - approachRadius(&p.ship)
		minimum = max(-1., (drift+.15-clearance)/citadelExitSpread)
		var ok bool
		if radial, ok = standBearing(centre, radial, radius, drift, chartLimit(p.sector, to)); !ok || minimum > 1 {
			return nil, nil
		}
		f.Stand = km
	}
	// Warp-only and automatic docking choose the same exit. A requested
	// stand-off intentionally retains the direction toward the origin.
	var portal quayLine
	if km == 0 {
		projection := radial.mul(metres / 1000)
		if r, aim, ok := incomingPier(x.Item, x.installedFace(), x.rim(), radius, projection); ok {
			radial = aim.direction()
			portal = r
		}
	}
	side := normalTo(radial).direction()
	up := radial.cross(side)
	base := centre.add(radial.mul(radius))
	var pt axis3
	for trial := 0; trial < 24; trial++ {
		outward := minimum + rng.Float64()*(1-minimum)
		sine, cosine := math.Sincos(rng.Float64() * 2 * math.Pi)
		offset := radial.mul(outward).add(side.mul(cosine).add(up.mul(sine)).mul(math.Sqrt(1 - outward*outward)))
		pt = base.add(offset.mul(citadelExitSpread))
		if fitsChart(p.sector, to, pt.x, pt.y, pt.z) {
			break
		}
	}
	if !fitsChart(p.sector, to, pt.x, pt.y, pt.z) {
		return nil, nil
	}
	f.Gap, f.EdgeOutside = landingGap(pt.sub(centre).length()-x.rim()-p.ship.rim(), true)
	f.Kind, f.Dock = "citadel", dock
	f.Pier = portal.advice(x.Item, f.Gap)
	if dock {
		f.Order = newDockOrder()
	}
	// The flight scene needs only the rigid public exterior. It has
	// neither an actor nor a lockable contact in the receiving grid.
	f.Port = inboundPort{ID: postID(x.ID), Variant: x.Item, RimM: int(x.rim() * 1000), Pad: x.Pad, Face: x.installedFace()}
	return f, &bookmark{x.Way, p.sector, x.Title, pt.x, pt.y, pt.z}
}
