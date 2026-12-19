package sim

import "math"

// Incoming pilots receive 12 km outside the transit envelope. Pick a
// random solid angle anew on every transit, then search around it only
// if that area is occupied. Only the old saves used centre distance.
// Indices are persistent for the short reception window and one-based.
// Index zero means the original, pilot-specific point on the equator.
// Keep the ordering and spacing stable for compatible version-1 saves.
const receivingGap = .945 // minimum centre gap for light traffic

var receivingOffsets = func() (out [1392]axis3) {
	// Equal-area Fibonacci lattice with its pole on the traffic side.
	pole := axis3{-gateX, -gateY, 0}.direction()
	side := axis3{pole.y, -pole.x, 0}
	for i := range out {
		x := 1 - (2*float64(i)+1)/float64(len(out))
		r := math.Sqrt(1 - x*x)
		s, c := math.Sincos(float64(i) * math.Pi * (3 - math.Sqrt(5)))
		v := pole.mul(x).add(side.mul(c * r))
		v.z = s * r
		out[i] = v.mul(gateArrivalKM)
	}
	return
}()

func (z *sector) receivingPoint(p *pilot, pad int) axis3 {
	if pad == 0 {
		x, y := z.approach(p, gateArrivalKM)
		return axis3{x, y, z.gate.Z}
	}
	r := 1 + float64(p.entry.RimM+p.ship.RimM)/(gateArrivalKM*1000)
	return axis3{z.gate.X, z.gate.Y, z.gate.Z}.add(receivingOffsets[pad-1].mul(r))
}

// This runs under the destination grid lock. A new pilot and any launch
// are inserted before the next transfer, even within a single frame.
// A saved, still valid arrival keeps its slot if it has remained free.
func (z *sector) openReceiver(want axis3, pad int, self *Entity) (axis3, int) {
	type contact struct {
		point axis3
		gap2  float64
	}
	var nearby [SectorLimit*2 + 8]contact
	traffic := nearby[:0]
	gate := axis3{z.gate.X, z.gate.Y, z.gate.Z}
	radius := want.sub(gate).length()
	for _, e := range z.objects {
		if e == self || e.Docked {
			continue
		}
		switch e.Kind {
		case "player":
			if p := z.players[e.ID]; p != nil && p.crossing() {
				continue
			}
		case "pirate", "guard", "trader":
		default:
			continue
		}
		at := axis3{e.X, e.Y, e.Z}
		d := at.sub(gate)
		gap := clearance(self, e, receivingGap)
		if r2 := d.dot(d); r2 < max(0., radius-gap)*max(0., radius-gap) || r2 > (radius+gap)*(radius+gap) {
			continue
		}
		traffic = append(traffic, contact{at, gap * gap})
	}
	clearAt := func(point axis3) bool {
		for _, q := range traffic {
			diff := q.point.sub(point)
			if diff.dot(diff) < q.gap2 {
				return false
			}
		}
		return true
	}
	if clearAt(want) {
		return want, pad
	}
	best, dist2 := want, math.Inf(1)
	for i, offset := range receivingOffsets {
		candidate := gate.add(offset.mul(radius / gateArrivalKM))
		delta := candidate.sub(want)
		cost := delta.dot(delta)
		if cost < dist2 && clearAt(candidate) {
			best, pad, dist2 = candidate, i+1, cost
		}
	}
	return best, pad
}

func (z *sector) berthArrival(p *pilot) {
	at, pad := z.openReceiver(z.receivingPoint(p, p.entry.Pad), p.entry.Pad, &p.ship)
	p.entry.Pad = pad
	p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
	p.face = p.face.turned(separationVector(&z.gate, &p.ship))
}

// Public pilot boats rendezvous above the receiver on their own approach.
// A fixed offset from the hidden owner would give away the arrival point.
func (z *sector) berthLaunch(p *pilot, b *pilotBoat) {
	x, y := arrivalPoint(b.ID, &z.gate, gateArrivalKM)
	d := axis3{x - z.gate.X, y - z.gate.Y, 0}.direction()
	above := axis3{0, 0, 1}.sub(d.mul(d.z))
	if above.dot(above) < 1e-10 {
		above = axis3{1, 0, 0}.sub(d.mul(d.x))
	}
	tilted := d.mul(math.Cos(.23)).add(above.direction().mul(math.Sin(.23)))
	want := axis3{z.gate.X, z.gate.Y, z.gate.Z}.add(tilted.mul(gateArrivalKM + z.gate.rim()))
	at, _ := z.openReceiver(want, 0, &b.Entity)
	b.X, b.Y, b.Z = at.x, at.y, at.z
	b.Face = b.Face.turned(separationVector(&z.gate, &b.Entity))
}
