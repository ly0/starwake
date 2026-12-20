package sim

import (
	"fmt"
	"sync"
)

// A relay masquerades as a data site. Condensers give off the same signal as
// an ambient cloud. Neither discloses its cargo, depletion or visitors on scan.
type labSurvey struct {
	Mist  int    `json:"mist"`
	Line  [4]int `json:"line"`
	Relay bool   `json:"relay"`
	Lost  int    `json:"lost"`
	Taken int    `json:"taken"`
}

func laboratory(tag int) bool { return tag == chemicalLab || tag == digitalLab }
func labDistrict(id, tag int) bool {
	if !validSector(id) || schoolSpace(id) {
		return false
	}
	band := nightClass(id)
	return tag == chemicalLab && (band == 8 || band == 9) || tag == digitalLab && band == 9
}

func (s surveySite) validLab() bool {
	tag := farKind(s.Way)
	if !laboratory(tag) {
		return true
	}
	if !labDistrict(s.Realm, tag) || s.Rooms != 1 || s.Tier < 1 || s.Reef != 0 || s.Wave >= s.watchWaves() || s.Owner != "" || s.ArrayID != 0 || s.Log != nil || s.Watch != 0 || s.Supplied != 0 || s.Ore != 0 || s.Credential != 0 || (s.Caches == 0) != (s.Empty != 0) {
		return false
	}
	if s.Clear == 0 {
		return s.Caches == 15 && s.Spoiled == 0 && s.Unlatched == 0
	}
	return s.Wave == 0
}

var labLines = sync.OnceValue(func() [8][4]int {
	var lines [8][4]int
	for k := 8680; k <= 8711; k++ {
		a := product(k)
		ix := a.n("labGas") - cloudFirst
		grade := (k - 8680) % 4
		if !a.Field || a.n("reaction") != k-111 || ix < 0 || ix >= len(lines) || lines[ix][grade] != 0 {
			panic("invalid regional formula")
		}
		lines[ix][grade] = k
	}
	for _, line := range lines {
		for grade, k := range line {
			if k == 0 || k != line[0]+grade {
				panic("incomplete formula series")
			}
		}
	}
	return lines
})

func (s surveySite) labBand() int { return geo.Stars[s.Realm].Region % 8 }
func (s surveySite) labTitle() string {
	name := product(cloudFirst + s.labBand()).Name
	if farKind(s.Way) == digitalLab {
		return name + " · 镜港密档"
	}
	if nightClass(s.Realm) == 9 {
		return name + " · 深轨蒸馏厂"
	}
	return name + " · 暗流蒸馏厂"
}
func (s surveySite) labReport() *labSurvey {
	i := s.labBand()
	q := &labSurvey{Mist: cloudFirst + i, Line: labLines()[i], Relay: farKind(s.Way) == digitalLab}
	for j := range 4 {
		if s.Caches&(1<<j) == 0 {
			if s.leftAttempts(j) == 0 {
				q.Lost++
			} else {
				q.Taken++
			}
		}
	}
	return q
}
func (s surveySite) labStation(i int) string {
	names := [...]string{"进料监测台", "色谱校准舱", "精馏控制台", "装运签发舱"}
	if farKind(s.Way) == digitalLab {
		names = [...]string{"近端索引库", "光栅抄录舱", "主机镜像库", "出站中继台"}
	}
	return fmt.Sprintf("%02d · %s", i+1, names[i])
}

// The two layouts have different approaches. The markers describe physical
// objects in km. The tactical display and extraction checks share them.
func (s surveySite) labBerth(i int) axis3 {
	if farKind(s.Way) == digitalLab {
		return [...]axis3{{2.2, -3.5, .1}, {12.8, -4, -.6}, {-10.5, 6, .2}, {2, 14, .9}}[i]
	}
	return [...]axis3{{-3.2, 1.7, .3}, {5.3, 6, .4}, {-11.8, -3.4, -.1}, {10.8, -6, -.8}}[i]
}
func (v *wardGroup) labWing(wave int) []int {
	if v.flavor == wardMirror {
		if wave == 1 {
			return []int{1, 1, 2, 2, 3}
		}
		return []int{4, 2, 2, 1, 3, 1}
	}
	if wave == 1 {
		if v.pressure >= 2 {
			return []int{2, 2, 1, 1, 2}
		}
		return []int{1, 1, 1, 2}
	}
	if v.pressure >= 3 {
		return []int{4, 3, 2, 1, 2, 1}
	}
	return []int{4, 2, 1, 3}
}

// Draw once for the whole installation. One notebook is split among four
// lockers. A nearby sample may carry a second, different grade. Opening,
// abandoning or destroying a locker never moves a notebook to another one.
func (s surveySite) labCargo(i int) stockpile {
	line := labLines()[s.labBand()]
	roll := riftMix(int(s.ID)+45952, s.Realm+774)
	grade := int((roll >> 3) % 100)
	index := 0
	limits := [3]int{48, 82, 96}
	if nightClass(s.Realm) == 9 {
		limits = [3]int{20, 56, 86}
	}
	if farKind(s.Way) == digitalLab {
		limits = [3]int{8, 33, 68}
	}
	for _, cut := range limits {
		if grade >= cut {
			index++
		}
	}
	parcel := stockpile{pickArticle("prize", "index"): 1 + int(riftMix(int(s.ID)+5638, i)%uint32(s.Tier+1))}
	box := int(roll % 4)
	if i == box {
		parcel.add(line[index], 1)
	}
	second := riftMix(int(s.ID)+4503, s.Way)
	if i == (box+1+int(second%3))%4 && (second>>4)%100 < 20 {
		parcel.add(line[(index+1+int((second>>13)%3))%4], 1)
	}
	return parcel
}

// Molecular tooling is consumed as cargo. Only survey-generated data and
// relic trails carry the additional deep-cache roll, on the first node.
func (s surveySite) rareFittings(items stockpile, i int) {
	if schoolSpace(s.Realm) {
		return
	}
	tag := farKind(s.Way)
	coin := riftMix(int(s.ID)+213813, i+2931)
	if s.Log != nil {
		if i == 0 && (tag == dataVault || tag == artifact) && coin%100 < 15 {
			items.add(8522+int((coin>>9)%2)*5, 1)
		}
		return
	}
	if tag == dataVault && !s.guards(s.Way) && s.Reef == 0 && (s.Realm < SectorCount || shallowSea(s.Realm)) && coin%1000 < uint32(32+4*s.Tier) {
		items.add(8523+int(coin>>12)%4, 1)
	}
	if tag == derelict && s.Tier >= 3 && coin%1000 < 12 {
		items.add(8527, 1)
	}
}

// The plant remains on grid after an individual test cassette is hauled
// away. It has a separate transponder and never accepts cargo commands.
func (z *sector) labStage(s surveySite) {
	if z.shelf.plant != nil {
		return
	}
	station := &Entity{ID: z.localID("pilot-plant"), Kind: "beacon", Name: "蒸馏厂 · 多级分离台", Variant: 9410, Immortal: true, X: -2.9, Y: 8.8, Z: -1.25, RimM: 2450}
	if farKind(s.Way) == digitalLab {
		station.Name, station.Variant, station.RimM = "镜港 · 相干主机", 9411, 2160
		station.X, station.Y, station.Z = 4.2, 6.7, -.83
	}
	z.shelf.plant = station
	z.objects[station.ID] = station
	z.fresh = true
}
