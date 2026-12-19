package sim

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"sync"
)

// nuages.json contains an independently associated population. Entries are
// climate, radius in kilometres, moon count. No K-space host leaks through.
type nebularFamily struct {
	Effect    int      `json:"effect,omitempty"`
	Magnitude int      `json:"magnitude,omitempty"`
	Fractured bool     `json:"fractured"`
	Bodies    [][3]int `json:"bodies"`
}

//go:embed nuages.json
var nightFamilies []byte
var families = sync.OnceValue(func() []nebularFamily {
	var rows []nebularFamily
	if err := json.Unmarshal(nightFamilies, &rows); err != nil || len(rows) != reachCount {
		panic("broken outer survey")
	}
	distributeSkies(rows)
	return rows
})

func shattered(id int) bool {
	return id >= SectorCount && knownRealm(id) && families()[id-SectorCount].Fractured
}
func numWorlds(id int) int {
	if !knownRealm(id) {
		return 0
	}
	if id < SectorCount {
		return geo.Stars[id].Planets
	}
	return len(families()[id-SectorCount].Bodies)
}
func climate(id, no int) int {
	if id < SectorCount {
		return climateKey[geo.Stars[id].Ways[no+4][4]]
	}
	return families()[id-SectorCount].Bodies[no-1][0]
}
func outerRadius(id, no int) int {
	if id < SectorCount {
		return geo.Stars[id].Bodies[no-1][3]
	}
	return families()[id-SectorCount].Bodies[no-1][1]
}
func moonCensus(id, no int) int {
	if !planetOK(id, no) {
		return 0
	}
	if id >= SectorCount {
		return families()[id-SectorCount].Bodies[no-1][2]
	}
	n := 0
	s := &geo.Stars[id]
	for i := 5 + s.Planets; i < 5+len(s.Bodies); i++ {
		if w := s.Ways[i]; w[2] == no && w[3] > 0 {
			n++
		}
	}
	return n
}
func planetOK(id, no int) bool { return no > 0 && no <= numWorlds(id) }
func territorySecurity(id int) float64 {
	if id >= SectorCount {
		return -1
	}
	return geo.Stars[id].Security
}
func outerSystem(id int) [][3]int {
	if id >= SectorCount {
		return families()[id-SectorCount].Bodies
	}
	out := make([][3]int, numWorlds(id))
	for j := range out {
		out[j] = [3]int{climate(id, j+1), outerRadius(id, j+1), moonCensus(id, j+1)}
	}
	return out
}
func mainLane(id, no int) int {
	if id < SectorCount {
		return 4 + no
	}
	return farWay(id, outerPlanet, no, 0)
}
func outerName(id, no int) string {
	if id < SectorCount {
		return planetName(id, 4+no)
	}
	return fmt.Sprintf("%s %s", realmName(id), [...]string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"}[no])
}
func outerNumber(way int) (int, int) {
	token := (way >> 8) & (tokenMod - 1)
	return token & 15, token >> 4
}
func orbitalGlass(id, no, moon int) axis3 {
	u := func(i int) float64 { return float64(riftMix(id, 257*no+i)) / 4294967296 }
	theta := math.Pi * 2 * u(1)
	// Strictly increasing orbital shells, even with the radial perturbation.
	radius := (.23 + .12*float64(riftMix(id, 0))/4294967296) * (1 + .11*u(2)) * math.Pow(1.48, float64(no)) * kmAU
	if nightClass(id) == 12 {
		radius *= 2.4
	}
	tilt := (u(3) - .5) * .17
	q := axis3{radius * math.Cos(theta), radius * math.Sin(theta), radius * tilt}
	if moon != 0 {
		t := 2 * math.Pi * u(40+moon)
		d := 450000. + float64(moon)*226000
		q = q.add(axis3{d * math.Cos(t), d * math.Sin(t), d * .12 * math.Sin(t+.33)})
	}
	return q
}
func nightAnchorage(realm, way int) axis3 {
	seed := (way >> 8) & (tokenMod - 1)
	no := 1 + (seed & 15)
	sat := 0
	if seed&16 != 0 {
		sat = 1
	}
	t := float64((seed>>5)%360) * math.Pi / 180
	r := float64(24000 + riftMix(seed, realm)%96000)
	return orbitalGlass(realm, no, sat).add(axis3{math.Cos(t) * r, math.Sin(t) * r, float64(13000 + riftMix(realm, seed)%83000)})
}
func (z *sector) callOnPlanet(p *pilot, no, moon int, km int) string {
	id := z.realm()
	if id < SectorCount || !planetOK(id, no) || moon < 0 || moon > moonCensus(id, no) {
		return "请选择本地的行星或卫星"
	}
	way := farWay(id, outerPlanet, no+16*moon, 0)
	if !z.pathAllowed(p, way) || !z.departSignal(p, way, km) {
		return "当前无法跃迁至轨道"
	}
	return ""
}
