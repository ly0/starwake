package sim

import "math"

// Arrival uses a conservative set of outer planes, separate from the
// exact flight surfaces. A clear plane provides a full inbound ray,
// including the largest fitted hull, without warming a sleeping grid.
var serviceNormals = func() (axes [98]axis3) {
	i := 0
	for x := -2; x <= 2; x++ {
		for y := -2; y <= 2; y++ {
			for z := -2; z <= 2; z++ {
				if x%2 == 0 && y%2 == 0 && z%2 == 0 {
					continue
				}
				axes[i] = axis3{float64(x), float64(y), float64(z)}.direction()
				i++
			}
		}
	}
	return
}()

const padKM = .4

func (s structure) serviceRay(hub, want axis3, km float64) axis3 {
	return s.clearRay(hub, want, km, padKM)
}
func (s structure) clearRay(hub, want axis3, km, padding float64) axis3 {
	origin := s.local(hub.sub(s.center))
	u := s.local(want.sub(hub)).direction()
	choice := u
	top := -2.
	for j, n := range serviceNormals {
		low := max(0., (s.model.guides[j]+padding-origin.dot(n))/km)
		if low > 1 {
			continue
		}
		dot := u.dot(n)
		if dot+1e-10 >= low {
			return want
		}
		// The nearest ray in the reachable hemisphere keeps the transverse
		// bearing while increasing only the outward component.
		tangent := u.sub(n.mul(dot))
		if tangent.length() < 1e-9 {
			tangent = normalTo(n)
		}
		alt := n.mul(low).add(tangent.direction().mul(math.Sqrt(1 - low*low)))
		if score := alt.dot(u); score > top+1e-10 {
			choice, top = alt, score
		}
	}
	return hub.add(s.world(choice).mul(km))
}
func servedPoint(id, to int, hub *Entity, want axis3, km float64) axis3 {
	if km < 1 {
		return want
	}
	center := axis3{hub.X, hub.Y, hub.Z}
	if dest := exitAt(id, to); dest >= 0 {
		if km >= 3 {
			return want
		}
		return gateBody(id, to, dest).serviceRay(center, want, km)
	}
	if hasStation(id, to) {
		h := *hub
		h.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
		return portBody(id, to, &h).serviceRay(center, want, km)
	}
	return want
}
