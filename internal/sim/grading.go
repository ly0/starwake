package sim

import (
	"math"
	"math/bits"
)

const iceStudy = 298

// A grade is a ratio, never a number rounded to the UI's two places. The
// tuple is encoded in decimal for JS BigInt. Cross-cancel factors before
// multiplying. Even a full warehouse can then be priced from one ratio.
type gradeRate struct {
	Top    uint64 `json:"top,string"`
	Bottom uint64 `json:"bottom,string"`
}

func gradeGCD(a, b uint64) uint64 {
	for b != 0 {
		a, b = b, a%b
	}
	return a
}

func (f gradeRate) times(n, d int) gradeRate {
	a, b := uint64(n), uint64(d)
	g := gradeGCD(a, b)
	a, b = a/g, b/g
	u, v := gradeGCD(f.Top, b), gradeGCD(f.Bottom, a)
	return gradeRate{f.Top / u * (a / v), f.Bottom / v * (b / u)}
}

func (f gradeRate) units(n int) int {
	hi, lo := bits.Mul64(uint64(n), f.Top)
	q, _ := bits.Div64(hi, lo, f.Bottom)
	return int(q)
}
func (f gradeRate) basis() int {
	return int((f.Top*10000 + f.Bottom/2) / f.Bottom)
}

type gradingPlate struct {
	Item int    `json:"item"`
	Why  string `json:"why,omitempty"`
}

type millFactors struct {
	Scope     string         `json:"scope"`
	Private   bool           `json:"private,omitempty"`
	Revision  int            `json:"revision,omitempty"`
	Zone      string         `json:"zone,omitempty"`
	Processor int            `json:"processor"`
	Rig       int            `json:"rig,omitempty"`
	Fitted    []gradingPlate `json:"fitted,omitempty"`
	Region    int            `json:"region"`
	Frame     int            `json:"frame"`
	Study     [3]int         `json:"study"`
	Rate      gradeRate      `json:"rate"`
}

func feedScope(a *article) string {
	switch {
	case len(a.Distill) > 0:
		return "ice"
	case len(a.Reclaim) > 0:
		return "scrap"
	case lunarProduct(a):
		return "moon"
	default:
		return "rock"
	}
}

func processorFits(a *article, scope string) bool {
	if a == nil || a.Branch != "yield" || a.Role != "ore" || scope == "scrap" {
		return false
	}
	switch a.n("domain") {
	case 11:
		return scope == "rock"
	case 12:
		return scope == "ice"
	case 13:
		return scope == "moon"
	case 14, 15:
		return scope == "rock" || scope == "ice" || scope == "moon"
	}
	return false
}

func (f *millFactors) baseRate(x *stead, now int64) gradeRate {
	f.Region = 10000
	if x != nil {
		f.Processor, f.Zone = 5000, x.zoneKey()
		if f.Scope != "scrap" {
			f.Frame = x.model().n("millFrame")
		}
		for _, part := range x.Parts {
			a := product(part.Item)
			if a == nil || a.Branch != "yield" || a.Role != "ore" {
				continue
			}
			plate := gradingPlate{Item: a.ID}
			switch {
			case !part.On || part.Done > now:
				plate.Why = "cold"
			case !processorFits(a, f.Scope):
				plate.Why = "feed"
			default:
				v := int(math.Round(a.Stats["quality"] * 10000))
				z := int(math.Round(x.regionBonus(a) * 10000))
				if v*z > f.Processor*f.Region {
					f.Processor, f.Region, f.Rig = v, z, a.ID
				}
			}
			f.Fitted = append(f.Fitted, plate)
		}
		for i, part := range f.Fitted {
			if part.Why == "" && part.Item != f.Rig {
				f.Fitted[i].Why = "weaker"
			}
		}
	}
	return (gradeRate{1, 1}).times(f.Processor, 10000).times(f.Region, 10000).times(10000+f.Frame, 10000)
}

func (m *millWindow) recovery(p *pilot, x *stead, now int64) {
	f := &m.Factors
	rate := f.baseRate(x, now)
	m.Base = rate.basis()
	f.Study[2] = 2 * p.subject(m.Track)
	if f.Scope != "scrap" {
		f.Study[0], f.Study[1] = 3*p.subject(102), 2*p.subject(112)
		m.Bonus = int(math.Round(10000 * (p.mind.mult("refine") - 1)))
	}
	for _, v := range f.Study {
		rate = rate.times(100+v, 100)
	}
	rate = rate.times(10000+m.Bonus, 10000)
	if rate.Top >= rate.Bottom {
		rate = gradeRate{1, 1}
	}
	f.Rate = rate
	m.Yield = rate.basis()
}
