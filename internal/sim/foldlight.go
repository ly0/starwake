package sim

import "math"

// A local flash is evidence of one committed handoff. It contains only
// the pose already visible in this grid. Never include the other site,
// its beacon, the target, a course ID, or the pilot's private settings.
type FoldLight struct {
	Ship     string  `json:"ship"`
	Frame    uint64  `json:"frame"`
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	Z        float64 `json:"z,omitempty"`
	Face     heading `json:"face"`
	Hull     int     `json:"hull,omitempty"`
	Arriving bool    `json:"arriving,omitempty"`
}

const foldLightLimit = 32
const foldLightFrames = 9

func (z *sector) traceFold(p *pilot, frame uint64, arriving bool) {
	if len(z.pilots) < 2 || p.grid != z || !p.face.valid() {
		return
	}
	z.addFoldLight(p.ID, frame, p.face, p.Class, arriving, &p.ship)
}
func (z *sector) addFoldLight(id string, frame uint64, face heading, class int, arriving bool, e *Entity) {
	if len(z.lights) >= foldLightLimit {
		copy(z.lights, z.lights[1:])
		z.lights = z.lights[:foldLightLimit-1]
	}
	z.lights = append(z.lights, FoldLight{
		Ship: id, Frame: frame, Face: face, Hull: class, Arriving: arriving,
		X: math.Round(e.X*100) / 100, Y: math.Round(e.Y*100) / 100, Z: math.Round(e.Z*100) / 100,
	})
}

func (z *sector) foldLights(frame uint64) []FoldLight {
	n := 0
	for _, q := range z.lights {
		if frame < q.Frame || frame-q.Frame >= foldLightFrames {
			continue
		}
		z.lights[n] = q
		n++
	}
	clear(z.lights[n:])
	z.lights = z.lights[:n]
	return z.lights
}
