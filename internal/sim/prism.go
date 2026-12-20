package sim

import (
	"fmt"
	"maps"
	"math"
	"math/rand/v2"
	"slices"
)

// Attributes are recorded once, as independent parts-per-million scale factors.
// The result is never placed in a SKU stack. Item IDs are globally allocated
// by the ledger; clients submit neither factors nor an item identity.
const (
	firstPrism     = 8258
	prismKinds     = 36
	scrapCourse    = 279
	contractCourse = 280
	prismUnit      = 1000000
)

type prismRule struct {
	Output   int       `json:"output"`
	Source   int       `json:"source"`
	Litres   int       `json:"litres"`
	Accepted []int     `json:"accepted"`
	Bounds   [6][2]int `json:"bounds"`
}

var pulseBands = [4]string{"emDamage", "thermalDamage", "kineticDamage", "explosiveDamage"}

func dose(id int) *prismRule {
	a := product(id)
	if a == nil {
		return nil
	}
	return a.Pattern
}
func (r *prismRule) accepts(id int) bool {
	return r != nil && slices.Contains(r.Accepted, id)
}
func validatePrisms() {
	total := 0
	counts := map[int]int{}
	for i := range prismKinds {
		a := product(firstPrism + i)
		r := dose(firstPrism + i)
		if r == nil || !a.Field || a.Volume != 1000 || a.Role != "prismDose" || r.Output < 84434 || r.Output > 84445 || r.Source != 84398+i || !slices.IsSorted(r.Accepted) || len(r.Accepted) == 0 {
			panic("bad refraction recipe")
		}
		j := r.Output - 84434
		if r.Litres != [3]int{50000, 10000, 5000}[j/4] || a.n("waveType") != j%4 || a.n("pulseSize") != 4-j/4 || a.n("phaseRank") < 0 || a.n("phaseRank") > 2 || a.n("weather") != [4]int{0, 2, 1, 4}[j%4] {
			panic("bad prism format")
		}
		for _, span := range r.Bounds {
			if span[0] < 5000 || span[0] >= 10000 || span[1] <= 10000 || span[1] > 16000 {
				panic("bad prism limits")
			}
		}
		for _, base := range r.Accepted {
			b := product(base)
			bit := 1 << a.n("phaseRank")
			if !ringDevice(b) || b.n("pulseSize") != a.n("pulseSize") || b.factor(pulseBands[j%4]) <= 0 || counts[base]&bit != 0 {
				panic("invalid pulse compatibility")
			}
			total++
			counts[base] |= bit
		}
	}
	if total != 303 || len(counts) != 101 {
		panic("incomplete pulse modification table")
	}
}

type prismPiece struct {
	Serial int64  `json:"serial"`
	Base   int    `json:"base"`
	Dose   int    `json:"dose"`
	Maker  string `json:"maker"`
	At     int64  `json:"at"`
	Rolls  [6]int `json:"rolls"`
}
type prismPack []prismPiece
type prismRack [8]prismPiece

func (h *clearingHouse) refract(base, reagent int, name string, now int64) prismPiece {
	r := dose(reagent)
	if !r.accepts(base) {
		panic("invalid refraction")
	}
	f := prismPiece{Serial: h.next(), Base: base, Dose: reagent, Maker: name, At: now}
	for i, d := range r.Bounds {
		lo, hi := 100*d[0], 100*d[1]
		f.Rolls[i] = lo + rand.IntN(hi-lo+1)
	}
	return f
}
func (f prismPiece) valid() bool {
	r := dose(f.Dose)
	if f.Serial < 1 || f.Serial >= 1<<52 || !r.accepts(f.Base) || f.At < 1 || f.At >= 1<<52 || len(f.Maker) == 0 || len(f.Maker) > 160 {
		return false
	}
	for i, w := range r.Bounds {
		if f.Rolls[i] < 100*w[0] || f.Rolls[i] > 100*w[1] {
			return false
		}
	}
	return true
}
func (f prismPiece) name() string {
	return fmt.Sprintf("重构 · %s #%d", product(f.Base).Name, f.Serial)
}
func (f prismPiece) space() int {
	if r := dose(f.Dose); r != nil {
		return r.Litres / 1000
	}
	return 0
}

func (pack prismPack) valid(seen map[int64]bool) bool {
	for _, u := range pack {
		if !u.valid() || seen[u.Serial] {
			return false
		}
		seen[u.Serial] = true
	}
	return true
}
func (pack prismPack) locate(id int64) (int, prismPiece) {
	for i, r := range pack {
		if r.Serial == id {
			return i, r
		}
	}
	return -1, prismPiece{}
}
func (pack prismPack) space() int {
	n := 0
	for _, u := range pack {
		n += u.space()
	}
	return n
}
func (rack *prismRack) at(i int) prismPiece {
	if rack != nil && i >= 0 && i < len(rack) {
		return rack[i]
	}
	return prismPiece{}
}
func (rack *prismRack) set(i int, x prismPiece) *prismRack {
	var updated prismRack
	if rack != nil {
		updated = *rack
	}
	updated[i] = x
	if updated == (prismRack{}) {
		return nil
	}
	return &updated
}
func (rack *prismRack) valid(k meterRack, seen map[int64]bool) bool {
	if rack == nil {
		return true
	}
	if *rack == (prismRack{}) {
		return false
	}
	for i, f := range rack {
		if f == (prismPiece{}) {
			continue
		}
		if !f.valid() || seen[f.Serial] || f.Base != max(k[i], -k[i]) {
			return false
		}
		seen[f.Serial] = true
	}
	return true
}
func (c *career) validPrisms() bool {
	seen := map[int64]bool{}
	if c.Active == capsuleClass && len(c.Prisms) > 0 || !c.Prisms.valid(seen) {
		return false
	}
	for i, r := range c.Equipment.Prismatic {
		if r != nil && (!c.owns(i) || !r.valid(c.Equipment.Instruments[i], seen)) {
			return false
		}
	}
	for _, k := range c.Lockers {
		if !k.Prismatic.valid(k.Instruments, seen) {
			return false
		}
	}
	for _, d := range c.Decks {
		if d != nil {
			for _, k := range d.Frames {
				if !k.Prismatic.valid(k.Instruments, seen) {
					return false
				}
			}
		}
	}
	return true
}

func (f prismPiece) apply(base *article) *article {
	if f.Serial == 0 || base == nil || f.Base != base.ID {
		return base
	}
	r := dose(f.Dose)
	a := *base
	a.Name = f.name()
	a.Need = preflight{{154, 1}}
	a.Volume = r.Litres
	a.Stats = maps.Clone(base.Stats)
	for i, k := range [...]string{"cpu", "mw", "drawGJ", "cycleMS", "radiusM"} {
		a.Stats[k] = base.Stats[k] * float64(f.Rolls[i]) / prismUnit
	}
	// The simulation uses whole metres for collision shells. Time remains
	// fractional until skills and the overload bonus have both been applied.
	a.Stats["radiusM"] = math.Round(a.Stats["radiusM"])
	b := *base.Flight
	b.Flags = maps.Clone(b.Flags)
	k := pulseBands[product(f.Dose).n("waveType")]
	b.Flags[k] = base.factor(k) * float64(f.Rolls[5]) / prismUnit
	a.Flight = &b
	return &a
}

func (p *pilot) projectedUnit(hull, slot int, base *article) *article {
	if base == nil || !ringDevice(base) || hull < 0 || hull >= hullCount {
		return base
	}
	return p.Equipment.Prismatic[hull].at(slot).apply(base)
}

// The weather fixes the damage channel. Deeper pockets admit rarer
// reagents. Each primary cache is fixed for its lifetime, including retries.
func (s surveySite) prismLoot(goods stockpile, at int) {
	if farKind(s.Way) != abyss || s.Weather == 3 || at < 0 || at >= s.Rooms || s.Tier < 0 || s.Tier > 6 {
		return
	}
	roll := riftMix(int(s.ID), at+8771)
	if int(roll%1000) >= 110+40*s.Tier {
		return
	}
	grade := 0
	switch r := riftMix(int(roll), s.Realm+9049) % 100; {
	case s.Tier >= 4 && r < 13:
		grade = 2
	case s.Tier >= 2 && r < 47:
		grade = 1
	}
	var options []int
	for _, id := range byBranch["refraction"] {
		a := product(id)
		if a.n("weather") == s.Weather && a.n("phaseRank") == grade {
			options = append(options, id)
		}
	}
	if len(options) > 0 {
		goods.add(options[int(roll>>12)%len(options)], 1)
	}
}
