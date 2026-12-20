package sim

import "math"

// The centre of a flight volume, the physical hull and its docking
// transponder need not coincide. All vectors here are km. Positions in
// a live sector are east/north/up, chart offsets are east/south/up.
func offsetAtGrid(point axis3, hub *Entity) axis3 {
	// Quantize both operands, matching world.publish, before subtracting.
	delta := func(u, v float64) float64 { return (math.Round(u*100) - math.Round(v*100)) / 100 }
	return axis3{delta(point.x, hub.X), delta(hub.Y, point.y), delta(point.z, hub.Z)}
}

// A stable landing pad must be knowable at departure, even while the
// destination sleeps. Spread the former first landing pad over 1.9 km
// of arc at exactly its original range. fitApproach handles busy pads.
func trafficPad(pilot string, hub *Entity) axis3 {
	const first = 2.399963
	x, y := math.Cos(first)-hub.X, math.Sin(first)-hub.Y
	r := math.Max(1, math.Hypot(x, y))
	angle := (float64(pilotPhase(pilot)%65521)/65520 - .5) * 1.90 / r
	s, c := math.Sincos(angle)
	return axis3{hub.X + c*x - s*y, hub.Y + s*x + c*y, 0}
}

func landingPoint(pilot string, id, from, to int, hub *Entity, km, lane int, fix *bookmark) axis3 {
	if farKind(to) == abyss {
		return driftIn(pilot, to)
	}
	if fix != nil && fix.ID == id && fix.Orbit == to {
		return axis3{fix.X, fix.Y, fix.Z}
	}
	r := float64(km) + hub.rim()
	if km > 0 {
		if q, ok := radialPoint(pilot, id, from, to, hub, r, lane); ok {
			return servedPoint(id, to, hub, q, r)
		}
		// A profile from an earlier layout may no longer have this side.
		fallback, _ := radialPoint(pilot, id, from, to, hub, r, laneTraffic)
		return servedPoint(id, to, hub, fallback, r)
	}
	if exitAt(id, to) >= 0 {
		x, y := arrivalPoint(pilot, hub, gateDropKM+hub.rim())
		return axis3{x, y, hub.Z}
	}
	return trafficPad(pilot, hub)
}

// Give departure and landing each a local offset. Work from the nearer
// end so that metre-scale displacements survive a 100 AU reference leg.
type foldTrack struct {
	from, to  axis3
	out, back axis3
}

func (p foldTrack) at(fraction float64) axis3 {
	start, end, bearing := p.from, p.to, p.out
	if fraction > .5 {
		start, end, bearing = p.to, p.from, p.back
		fraction = 1 - fraction
	}
	chord := end.sub(start)
	if fraction <= 0 {
		return start
	}
	advance := chord.mul(fraction)
	if bearing == (axis3{}) {
		return start.add(advance)
	}
	r := advance.length()
	limit := math.Min(2400, chord.length()*.30)
	if r >= limit {
		return start.add(advance)
	}
	return start.add(clearanceVector(bearing, chord.direction(), r, limit).mul(r))
}

// Steer from the near-field tangent into the chord. Interpolate a
// direction on a sphere, not two positions: an approach opposite the
// chord must not pass through the installation a second time.
func clearanceVector(local, along axis3, r, limit float64) axis3 {
	start := math.Min(32, limit*.1)
	if r <= start {
		return local
	}
	f := math.Log(r/start) / math.Log(limit/start)
	f = f * f * f * (10 + f*(-15+6*f))
	c := max(-1., min(1., along.dot(local)))
	if c > 1-1e-12 {
		return along
	}
	tangent := along.sub(local.mul(c))
	if tangent.length() < 1e-9 {
		tangent = normalTo(local)
	}
	sine, cosine := math.Sincos(math.Acos(c) * f)
	return local.mul(cosine).add(tangent.direction().mul(sine))
}
func normalTo(axis axis3) axis3 {
	if math.Abs(axis.z) < .99 {
		return axis3{axis.y, -axis.x, 0}
	}
	return axis3{0, axis.z, -axis.y}
}

// The aperture faces the pilot beacon. All bearings use its published
// coordinates. Orbital coordinates here are east, south, up.
func stationRadius(kind int) float64 { return float64(stationRadii[kind]) * .001 }

func stationYaw(hub *Entity) float64 {
	x, y := math.Round(hub.X*100), math.Round(hub.Y*100)
	if x == firstPierX*100 && y == firstPierY*100 {
		return .65
	}
	return math.Atan2(-x, y)
}

// The station casting already carries the pitch of the launch canal.
// Its turntable applies only yaw. A solid uses east/north/up, while
// fold routes below use east/south/up.
func berthNormal(kind int) axis3 {
	s, c := math.Sincos(float64(stationElevations[kind]) * math.Pi / 180)
	return axis3{0, s, c}
}

func stationCenter(hub *Entity, kind int) axis3 {
	k := stationRadius(kind) + (stationLeadM-stationSetbackM)*.001
	s, c := math.Sincos(stationYaw(hub))
	n := berthNormal(kind)
	return axis3{s * n.z, c * n.z, n.y}.mul(-k)
}

func clearDeparture(facing, offset axis3, hub *Entity, gate bool, kind int) axis3 {
	var center axis3
	var clearance float64
	if gate {
		// The luminous aperture is centred on the gate beacon in all
		// three dimensions. Only a station has a displaced centre.
		clearance = 2.66
	} else {
		center = stationCenter(hub, kind)
		clearance = stationRadius(kind) + 2.8
	}
	rel := center.sub(offset)
	distance := rel.length()
	if distance < 1e-6 {
		return facing
	}
	axis := rel.direction()
	var limit float64
	if distance <= clearance {
		limit = math.Max(-.93, (distance-clearance)/clearance)
	} else {
		limit = math.Sqrt(1 - (clearance*clearance)/(distance*distance))
	}
	c := axis.dot(facing)
	if c <= limit {
		return facing
	}
	tangent := facing.sub(axis.mul(c))
	if c >= .99999999 {
		tangent = normalTo(axis)
	}
	return axis.mul(limit).add(tangent.direction().mul(math.Sqrt(1 - limit*limit)))
}

func (z *sector) pilotTrack(p *pilot) foldTrack {
	dest := radialAnchor(z.info.ID, p.voyage.To)
	point := p.destination(z.info.ID, z.info.Orbit, &dest)
	track := z.trackBetween(&p.ship, p.voyage.To, point)
	// back is a unit vector from the destination towards the inbound
	// route, in east/south/up axes. The assigned approach crosses the
	// exact same final curve in scans, personal marks and the camera.
	if f := p.Inbound; f != nil && f.Kind == "citadel" && f.Pier.Berth > 0 {
		out := f.Pier.Out.vector()
		track.back = axis3{out.x, -out.y, out.z}
	}
	return track
}

func (z *sector) trackBetween(ship *Entity, to int, point axis3) foldTrack {
	id, from := z.info.ID, z.info.Orbit
	a, b := waySpace(id, from), waySpace(id, to)
	hub := &z.port
	gate := z.gate.Kind == "gate"
	if gate {
		hub = &z.gate
	}
	first := offsetAtGrid(axis3{ship.X, ship.Y, ship.Z}, hub)
	dest := radialAnchor(id, to)
	last := offsetAtGrid(point, &dest)
	track := foldTrack{from: a.add(first), to: b.add(last)}
	if gate || hasStation(id, from) {
		kind := 0
		if !gate {
			kind = portModel(id, from, hub.Variant)
		}
		track.out = clearDeparture(b.sub(a).direction(), first, hub, gate, kind)
	}
	if (exitAt(id, to) >= 0 || hasStation(id, to)) && last.length() > 0 {
		track.back = last.direction()
	}
	return track
}
