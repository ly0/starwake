package sim

import (
	"fmt"
	"math"
)

const (
	cloudFirst = 8465
	gasGrades  = 25
	cloudPress = cloudFirst + gasGrades
	cloudEnd   = cloudPress + gasGrades
)

func rawCloud(k int) bool        { return k >= cloudFirst && k < cloudPress }
func compressedCloud(k int) bool { return k >= cloudPress && k < cloudEnd }
func rawGasFor(k int) int {
	if compressedCloud(k) {
		return k - gasGrades
	}
	if k == pressedGoods+4 {
		return upperAir
	}
	return 0
}

// A signature is fitted once when it spawns. Its composition and depleted
// balances live on the shared survey ledger, including while nobody is there.
// A zero seam retains existing deposits and the two old survey products.
type reservoir struct {
	title           string
	primary, second int
	units, other    int
}

var cages = [...]reservoir{
	{"轻羽", 8481, 8482, 12000, 6000},
	{"潮汐", 8482, 8483, 12000, 6000},
	{"浮灯", 8483, 8484, 12000, 6000},
	{"苍岭", 8484, 8485, 12000, 6000},
	{"天窗", 8485, 8481, 12000, 6000},
	{"深釜", 8486, 8487, 20000, 4000},
	{"暗涡", 8487, 8486, 20000, 4000},
	{"镜核", 8488, 8489, 24000, 2000},
	{"悬心", 8489, 8488, 24000, 2000},
}

func (s surveySite) seamTitle() string {
	if s.Seam > 16 && int(s.Seam) <= 16+len(cages) {
		return cages[s.Seam-17].title + " · 笼状碳气"
	}
	label := "薄云"
	if s.Seam > 8 {
		label = "暗卷"
		if s.flashPower() > 0 {
			label = "脉燃"
		}
	}
	return label + " · " + product(s.gasKind(0)).Name
}

func (s *surveySite) fillClouds() {
	if s.Realm == 0 {
		return
	}
	dice := riftMix(int(s.ID), s.Realm+413)
	band := nightClass(s.Realm)
	switch {
	case s.Realm >= SectorCount:
		// The original deep vapour is still used for distillation. The two
		// starting ranges and a portion of roaming clouds retain that yield.
		if s.Realm == SectorCount && s.Tier == 1 || dice%9 == 0 {
			return
		}
		limit := 5
		if band >= 3 && band <= 6 {
			limit = 7
		}
		if band == 5 || band == 6 {
			limit = 9
		}
		s.Seam = uint8(17 + (dice/9)%uint32(limit))
	case band == 9 && dice%7 == 0:
		return
	default:
		// Regional families are shared by constellations. The unstable, dense
		// distillate does not spawn in secured systems.
		family := geo.Stars[s.Realm].Region % 8
		s.Seam = uint8(1 + family)
		if band == 9 || band == 8 && dice%5 < 3 {
			s.Seam += 8
		}
	}
	s.Hearts = s.initialGas()
	s.Ore = s.Hearts[0] + s.Hearts[1]
}

func (s surveySite) initialGas() (balances [6]int) {
	if s.Seam >= 17 {
		if int(s.Seam) > 16+len(cages) {
			return
		}
		v := cages[s.Seam-17]
		balances[0], balances[1] = v.units, v.other
	} else if s.Seam > 8 {
		switch {
		case nightClass(s.Realm) == 8:
			balances[0], balances[1] = 500, 500
		case s.Tier >= 9:
			balances[0] = 18000
		case s.Tier >= 7:
			balances[0], balances[1] = 3000, 3000
		default:
			balances[0], balances[1] = 1000, 2000
		}
	} else if s.Seam > 0 {
		switch nightClass(s.Realm) {
		case 7:
			balances[0], balances[1] = 200, 300
		case 8:
			balances[0], balances[1] = 500, 1000
		default:
			balances[0], balances[1] = 1500, 1500
		}
	}
	return
}
func (s surveySite) validSeam() bool {
	if s.Seam == 0 {
		return true
	}
	if farKind(s.Way) != nebula || s.Seam > gasGrades || (s.Seam > 16) != (s.Realm >= SectorCount) {
		return false
	}
	fresh := s
	fresh.Seam = 0
	fresh.fillClouds()
	if fresh.Seam != s.Seam {
		return false
	}
	for i, n := range s.Hearts {
		if n < 0 || n > fresh.Hearts[i] {
			return false
		}
	}
	return s.Hearts[0]+s.Hearts[1] == s.Ore
}
func (s surveySite) gasKind(i int) int {
	if s.Seam == 0 {
		if i != 0 {
			return 0
		}
		if s.Realm >= SectorCount || s.Tier >= 6 {
			return pickArticle("prize", "vapour")
		}
		return pickArticle("prize", "dust")
	}
	if s.Seam <= 16 {
		return cloudFirst + int(s.Seam) - 1
	}
	v := cages[s.Seam-17]
	if i == 0 {
		return v.primary
	}
	return v.second
}
func (s surveySite) gasLeft(i int) int {
	if s.Seam == 0 {
		if i == 0 {
			return s.Ore
		}
		return 0
	}
	return s.Hearts[i]
}
func (s *surveySite) withdrawGas(i, n int) {
	n = min(n, s.gasLeft(i))
	s.Ore -= n
	if s.Seam != 0 {
		s.Hearts[i] -= n
	}
}
func (s surveySite) flashPower() int {
	if s.Seam <= 8 || s.Seam > 16 || s.Realm >= SectorCount || nightClass(s.Realm) != 9 {
		return 0
	}
	if s.Tier >= 9 {
		return 1400
	}
	return 1000
}

const flashRadius = 6.0

func (z *sector) clearSecondaryCloud() {
	if e := z.secondaryCloud; e != nil {
		delete(z.objects, e.ID)
		z.secondaryCloud = nil
		z.fresh = true
	}
}
func (z *sector) gasNode(i int) *Entity {
	if i == 1 {
		return z.secondaryCloud
	}
	if e := z.riftBeacon; e != nil && e.Kind == "cloud" {
		return e
	}
	return nil
}
func (z *sector) syncClouds(s surveySite) {
	if s.gasLeft(0) == 0 {
		z.syncBeacon("", "", 0)
	} else if s.Seam == 0 {
		z.syncBeacon("cloud", "云海冷凝团", s.Tier)
	} else {
		k := s.gasKind(0)
		z.syncBeacon("cloud", product(k).Name+" · 主云", k)
	}
	if s.gasLeft(1) == 0 {
		z.clearSecondaryCloud()
		return
	}
	k := s.gasKind(1)
	if e := z.secondaryCloud; e != nil && e.Variant == k {
		return
	}
	z.clearSecondaryCloud()
	dice := riftMix(s.Realm+31, int(s.ID))
	bearing := float64(dice%360) * math.Pi / 180
	gap := 8 + float64((dice/360)%21)
	e := &Entity{ID: z.localID("vapor"), Kind: "cloud", Name: product(k).Name + " · 伴云", Variant: k, Immortal: true,
		X: math.Cos(bearing) * gap, Y: math.Sin(bearing) * gap, Z: float64(int(dice/7919%11) - 5)}
	z.secondaryCloud = e
	z.objects[e.ID] = e
	z.fresh = true
}

type cloudReading struct {
	Object  string  `json:"object"`
	Product int     `json:"product"`
	Units   int     `json:"units"`
	Initial int     `json:"initial"`
	Volume  int     `json:"volume"`
	Locked  bool    `json:"locked"`
	Gap     float64 `json:"gap"`
	Flash   int     `json:"flash,omitempty"`
	Radius  int     `json:"radius,omitempty"`
}

func (s surveySite) gases(z *sector, p *pilot) []cloudReading {
	if s.Seam == 0 {
		return nil
	}
	var result []cloudReading
	for i, initial := range s.initialGas() {
		if initial == 0 {
			break
		}
		k := s.gasKind(i)
		r := cloudReading{Product: k, Initial: initial, Units: s.gasLeft(i), Volume: product(k).Volume, Flash: s.flashPower()}
		if r.Flash > 0 {
			r.Radius = int(flashRadius)
		}
		if e := z.gasNode(i); e != nil && r.Units > 0 {
			r.Object = e.ID
			r.Locked = z.hasFix(p, e)
			r.Gap = centerDistance(&p.ship, e)
		}
		result = append(result, r)
	}
	return result
}
func (z *sector) flashCloud(at Entity, power int) {
	at.Name = fmt.Sprintf("气云闪燃 · %s", at.Name)
	z.impact(&at, &at, "nova", 0)
	for _, p := range z.pilots {
		if p.Docked || p.crossing() || p.Action == "slip" || p.Hull <= 0 || centerDistance(&at, &p.ship) > flashRadius {
			continue
		}
		z.hitPilotWith(p, power, &at, &at, "nova")
	}
}
