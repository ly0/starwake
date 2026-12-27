package sim

import (
	"bytes"
	"compress/flate"
	_ "embed"
	"encoding/binary"
	"io"
	"math"
	"sync"
)

// tools/ship/colliders.mjs visits the same opaque meshes as the exterior
// camera, including their subassembly transforms. Only the physical mesh
// goes on the server. No texture, light dome, or gate aperture is solid.
//
//go:embed solids.bin
var solidBytes []byte

const (
	gateModelStart = len(stationRadii)
	structureCount = gateModelStart + 3
	metalUnits     = 8192
	stationUnits   = 32760
	perLeaf        = 8
	// Signed station vertices have at most 1.2 m of Euclidean rounding
	// at the largest radius. Gate errors remain below 0.30 m.
	hullPadding = .002
)

type metalBox struct {
	lo, hi [3]int16
	right  int32
}
type metalMesh struct {
	cable              bool
	bore               axis3
	guides             [98]float64
	faces              []byte
	boxes              []metalBox
	unit, scale, reach float64
	count              int
}
type solidLibrary struct {
	radius  [vehicleCount]float64
	traffic [14]float64
	models  [structureCount]metalMesh
}

var portLibrary = sync.OnceValue(loadSolids)

func loadSolids() *solidLibrary {
	lib := new(solidLibrary)
	lib.radius[capsuleClass] = float64(capsuleRadius) / 1000
	rd := flate.NewReader(bytes.NewReader(solidBytes))
	defer rd.Close()
	raw, err := io.ReadAll(rd)
	if err != nil {
		panic(err)
	}
	read := func() int {
		v := binary.LittleEndian.Uint32(raw)
		raw = raw[4:]
		return int(v)
	}
	// The historical station archive is independent of later shipyards.
	for i := legacyShips; i < hullCount; i++ {
		h := codex.Hulls[i]
		lib.radius[i] = float64(h.RadiusMM) / 1e6
		if h.RadiusMM == 0 {
			panic("missing physical hull radius")
		}
	}
	for i := range legacyShips {
		lib.radius[i] = float64(read()) / 1e6
	}
	for i := range lib.traffic {
		lib.traffic[i] = float64(read()) / 1e6
	}
	for i := range lib.models {
		m := &lib.models[i]
		m.count = read()
		m.faces, raw = raw[:m.count*18], raw[m.count*18:]
		if i < len(stationRadii) {
			m.bore = berthNormal(i)
			m.scale = stationRadius(i)
			m.unit = m.scale / stationUnits
			m.reach = m.scale
		} else {
			m.bore = axis3{y: 1}
			m.scale = 1.45 * [3]float64{.924, 1.093, 1.164}[i-gateModelStart]
			m.unit = m.scale / metalUnits
			m.reach = 2.4
		}
		m.boxes = make([]metalBox, 0, 4*((m.count+perLeaf-1)/perLeaf))
		m.build(0, m.count)
	}
	for i := range lib.models {
		for j := range lib.models[i].guides {
			lib.models[i].guides[j] = float64(read()) / 1000
		}
	}
	if len(raw) > 0 {
		panic("extra solid data")
	}
	return lib
}
func (m *metalMesh) build(begin, end int) int32 {
	idx := int32(len(m.boxes))
	var b metalBox
	m.boxes = append(m.boxes, b)
	if end-begin <= perLeaf {
		for i := 0; i < 3; i++ {
			b.lo[i], b.hi[i] = 32767, -32768
		}
		f := m.faces[18*begin : 18*end]
		for len(f) > 0 {
			for i := 0; i < 3; i++ {
				x := int16(binary.LittleEndian.Uint16(f[2*i:]))
				b.lo[i] = min(x, b.lo[i])
				b.hi[i] = max(x, b.hi[i])
			}
			f = f[6:]
		}
	} else {
		mid := (begin + end) / 2
		left := m.build(begin, mid)
		b.right = m.build(mid, end)
		a, c := m.boxes[left], m.boxes[b.right]
		for i := 0; i < 3; i++ {
			b.lo[i] = min(a.lo[i], c.lo[i])
			b.hi[i] = max(a.hi[i], c.hi[i])
		}
	}
	m.boxes[idx] = b
	return idx
}

// Axes map the assembly into local east, north, up. The WebGL axes are
// east, up, south. Installation offsets use the published (10 m) beacon
// fix, never a map thumbnail or an unrounded internal anchor.
type structure struct {
	model           *metalMesh
	center, x, y, z axis3
}

func (s structure) local(p axis3) axis3 { return axis3{s.x.dot(p), s.y.dot(p), s.z.dot(p)} }
func (s structure) world(v axis3) axis3 { return s.x.mul(v.x).add(s.y.mul(v.y)).add(s.z.mul(v.z)) }

func (s structure) outbound() axis3 { return s.world(s.model.bore) }

func portModel(id, way, regional int) int {
	if n := shelterIndex(id, way); n >= 0 {
		return shelterSites[n].Hull
	}
	a := &geo.Stars[id]
	district := stationDistricts[id]
	forges := [...]int{2, 18, 19}
	if way > 0 {
		// Satellites share their service code and beacon with the original
		// office. The profile selects the actual mesh and approach planes.
		office, mask := a.Ways[way][5], compactSites[id]
		switch {
		case office == 6 && mask&1 != 0:
			return 13
		case office == 6 && mask&2 != 0:
			return 14
		case office == 2 && mask&4 != 0:
			return 15
		case office == 3 && mask&8 != 0:
			return 16
		case office == 4 && mask&16 != 0:
			return 17
		case office == 2:
			return forges[district&3]
		case office == 3:
			return [...]int{9, 20, 21}[(district>>2)&3]
		case office == 4 && district&16 != 0:
			return 22
		case office == 5 && district&32 != 0:
			return 24
		}
		return [7]int{0, 0, 2, 9, 8, 7, 6}[office]
	}
	switch {
	case id == geo.Regions[a.Region].Capital:
		// Regional capitals use the regional design even at junctions.
	case a.Star == 5 || a.Star == 6:
		return 12
	case len(a.Links) == 1:
		return 11
	case len(a.Links) >= 4:
		return 5
	case a.Security < .5:
		if district&64 != 0 {
			return 23
		}
		return 10
	}
	if regional == 2 {
		return forges[district>>6]
	}
	return regional
}
func portBody(id, way int, beacon *Entity) structure {
	x, y := math.Round(beacon.X*100)/100, math.Round(beacon.Y*100)/100
	kind := portModel(id, way, beacon.Variant)
	offset := stationCenter(beacon, kind)
	sn, cs := math.Sincos(stationYaw(beacon))
	return structure{
		model:  &portLibrary().models[kind],
		center: axis3{x + offset.x, y - offset.y, beacon.Z + offset.z},
		x:      axis3{cs, sn, 0}, y: axis3{0, 0, 1}, z: axis3{sn, -cs, 0},
	}
}

// The forward direction joins the actual two endpoints, including
// offsets from both stars. Match the horizontal roll convention of
// web/gateaxis.js, independent of direction of travel.
func gateBasis(v axis3) [3]axis3 {
	r := math.Hypot(v.x, v.z)
	s, c := 0., 1.
	if r > 0 {
		s, c = v.x/r, -v.z/r
	}
	return [3]axis3{{c, 0, s}, {-s * v.y, r, c * v.y}, v}
}
func gateBody(id, way, dest int) structure {
	tier := gateGrade(id, dest)
	d := heliocentric(id, dest).add(waySpace(dest, gateGrid(dest, id)).sub(waySpace(id, way)))
	to := gateBasis(axis3{d.x, d.z, d.y}.direction())
	sa, ca := math.Sincos(-math.Pi/2 + [3]float64{.082, -.14, .11}[tier])
	sb, cb := math.Sincos(.068)
	sc, cc := math.Sincos([3]float64{.41, .42, -.16}[tier])
	from := gateBasis(axis3{sc * cb, sc*sb*sa - cc*ca, -cc*sa - sc*sb*ca})
	turn := func(v axis3) axis3 {
		p := to[0].mul(from[0].dot(v)).add(to[1].mul(from[1].dot(v))).add(to[2].mul(from[2].dot(v)))
		return axis3{p.x, -p.z, p.y}
	}
	return structure{&portLibrary().models[gateModelStart+tier], axis3{gateX, gateY, 0}, turn(axis3{x: 1}), turn(axis3{y: 1}), turn(axis3{z: 1})}
}

func (z *sector) solid() structure {
	if z == nil {
		return structure{}
	}
	// An orbital port has one planetary berth, distinct from station,
	// gate and mission grids. The silo is offset from the planet anchor.
	if z.hoist != nil {
		return liftBody(z.hoist)
	}
	if e := z.coldStore; e != nil {
		return structure{siloHull(), axis3{e.X, e.Y, e.Z}, axis3{x: 1}, axis3{y: 1}, axis3{z: 1}}
	}
	if e := z.district; e != nil {
		return structure{districtHull(), flightCenter(e), axis3{x: 1}, axis3{y: 1}, axis3{z: 1}}
	}
	if z.linkNode != nil {
		return structure{nodeHull(), axis3{}, axis3{x: 1}, axis3{y: 1}, axis3{z: 1}}
	}
	if z.battle != nil {
		return z.battle.body
	}
	if z.port.Kind == "station" {
		return portBody(z.info.ID, z.info.Orbit, &z.port)
	}
	if z.gate.Kind == "gate" {
		return gateBody(z.info.ID, z.info.Orbit, z.gate.Variant-1)
	}
	return structure{}
}
