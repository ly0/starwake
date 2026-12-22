package sim

import (
	_ "embed"
	"encoding/binary"
	"math"
)

// Periodic relief derived from USGS 3DEP. Each 20 m post holds signed
// sixteenths of a metre. Tools/cirques.mjs exports the matching JS array.
//
//go:embed cirques.bin
var cirques string

const massifWidth = 768

var alpineField = readRelief(cirques)

type reliefGrid [massifWidth * massifWidth]int16

func readRelief(blob string) *reliefGrid {
	field := new(reliefGrid)
	if len(blob) != 2*len(field) {
		panic("invalid relief size")
	}
	for i := range field {
		field[i] = int16(binary.LittleEndian.Uint16([]byte(blob[i*2 : i*2+2])))
	}
	return field
}
func cirque(x, y float64) float64 { return alpineField.at(x, y) }

// The four corners wrap independently to preserve interpolation across
// both seams. All tile families store sixteenths of a metre.
func (field *reliefGrid) at(x, y float64) float64 {
	ix, iy := math.Floor(x), math.Floor(y)
	u, v := x-ix, y-iy
	left := (int(ix)%massifWidth + massifWidth) % massifWidth
	right := (left + 1) % massifWidth
	a := (int(iy)%massifWidth + massifWidth) % massifWidth * massifWidth
	b := (a + massifWidth) % len(field)
	return mixHeight(
		mixHeight(float64(field[a+left]), float64(field[a+right]), u),
		mixHeight(float64(field[b+left]), float64(field[b+right]), u), v) / 16
}

// Keep the port, service track and first shoreline in their charted
// positions. Fold the large cirques onto the planetary faults, then
// break up the ledges at two successively smaller scales. Taper to
// exactly zero displacement before leaving the district.
func (c *descentChart) highlands(p axis3, site int, old, d, rise, region, coast, small, fine float64) float64 {
	if d <= 370 || d >= 11434 {
		return old
	}
	east, north, _ := c.Sites[site].At.basis()
	q := p.sub(c.pads[site])
	u := q.dot(east) + float64(c.Seed&8191) + float64(site*4870)
	v := q.dot(north) + float64((c.Seed>>13)&8191) - float64(site*3193)
	source := cirque(u*.05-49+region*6, v*.05+85+coast*5)
	comb := cirque(-v*.223, u*.223)
	chips := cirque(u*.937, v*.937)
	high := basalt(c.Seed+49, p, 42)
	grain := basalt(c.Seed+50, p, 18.7)
	rim := 1 - coastBlend((d-7660)/3774)
	exposure := coastBlend((d-370)/684) * rim
	tooth := high*5.4 + grain*2.4 + chips*.029
	grade := source*1.23 + 370 + comb*.119 + fine*33 + small*74 + tooth
	valley := coastBlend((d-1460)/1314) * rim
	if c.Terrain == 0 {
		valley *= .49 * coastBlend((old-45)/484)
		grade = max(old*.23, grade)
	}
	near := old
	if old > 7 {
		wear := exposure * coastBlend((old-7)/174)
		strata := old + comb*.077 + fine*76
		a := strata / 81
		b := a - math.Floor(a)
		near = max(old*.2, old+wear*(comb*.071+fine*21+tooth+(coastBlend((b-.22)/.41)-b)*37-old*.368*rise))
	}
	home := fluting(c.Seed, u, v, mixHeight(near, grade, valley), exposure, high, grain, comb)
	if c.Terrain == 0 && d > 370 && d < 11364 {
		return strand(c.Seed, site, q.dot(east), q.dot(north), d, home, region, coast, small, fine, high, grain)
	}
	return home
}

// The district axes stay fixed as the camera moves. Interpolate the
// two halves separately to retain a sharp shear along each diagonal.
// Match joints and fluting in web/crust.js, including uint32 overflow.
func jointPlane(seed uint32, x, y float64) float64 {
	i, j := math.Floor(x), math.Floor(y)
	a, b := x-i, y-j
	key := seed + uint32(int64(i))*0x1f123bb5 + uint32(int64(j))*0x6ad75239
	west, east := plateRandom(key), plateRandom(key+0x1f123bb5+0x6ad75239)
	if a < b {
		return west + a*(east-west) + (b-a)*(plateRandom(key+0x6ad75239)-west)
	}
	return west + b*(east-west) + (a-b)*(plateRandom(key+0x1f123bb5)-west)
}

// Only lower the base terrain. The river bed and the surveyed props
// are derived from this surface in their own subsequent passes.
func fluting(seed uint32, u, v, h, exposure, high, grain, comb float64) float64 {
	if h <= 330 {
		return h
	}
	weight := coastBlend((h-330)/384) * exposure
	x := u + .341*v + high*6.6 + grain*1.9
	y := v - .304*u + comb*.018
	spur := jointPlane(seed+690, x*.00316+.00289*y, y*.00576-.00173*x)
	cliff := jointPlane(seed+702, x*.01212-.00151*y+.00096*h, y*.00548+.00076*x)
	fault := jointPlane(seed+749, (y+.524*x)*.0185, (x-.719*y)*.04111)
	edge := jointPlane(seed+758, (x-.411*y)*.0679, (y+.51*x)*.0499)
	cut := max(0, 1-math.Abs(cliff-.055)*2.73)
	chute := max(0, 1-math.Abs(fault+.052)*2.1)
	b := (h + u*.072 + v*.083 + cliff*4 + grain*1.58) / 34
	stratum := b - math.Floor(b)
	ledge := max(0, stratum-coastBlend((stratum-.46)/.54))
	ribs := math.Abs(edge-.088) * 4.81
	buttress := math.Abs(spur-.11)*.778 + math.Abs(cliff+.21)*.19
	gully := coastBlend((h-389)/590) * (100.1 * buttress)
	return h - weight*(gully+cut*cut*38.6+chute*(8.71+5.2*math.Abs(spur))+ribs+ledge*21.5)
}
