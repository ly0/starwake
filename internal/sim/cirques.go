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

var alpineField = func() [massifWidth * massifWidth]int16 {
	var field [massifWidth * massifWidth]int16
	if len(cirques) != 2*len(field) {
		panic("invalid alpine relief size")
	}
	for i := range field {
		field[i] = int16(binary.LittleEndian.Uint16([]byte(cirques[i*2 : i*2+2])))
	}
	return field
}()

func cirque(x, y float64) float64 {
	ix, iy := math.Floor(x), math.Floor(y)
	u, v := x-ix, y-iy
	left := (int(ix)%massifWidth + massifWidth) % massifWidth
	right := (left + 1) % massifWidth
	a := (int(iy)%massifWidth + massifWidth) % massifWidth * massifWidth
	b := (a + massifWidth) % len(alpineField)
	return mixHeight(
		mixHeight(float64(alpineField[a+left]), float64(alpineField[a+right]), u),
		mixHeight(float64(alpineField[b+left]), float64(alpineField[b+right]), u), v) / 16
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
	return mixHeight(near, grade, valley)
}
