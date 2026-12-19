package sim

import (
	_ "embed"
	"encoding/json"
	"errors"
	"slices"
)

//go:embed enrollment.json
var enrollment []byte

type originChart struct {
	Hub      int   `json:"hub"`
	Systems  []int `json:"systems"`
	Landings []int `json:"landings"`
	Cultures []struct {
		Name  string          `json:"name"`
		Home  int             `json:"home"`
		Ports [3]int          `json:"ports"`
		Ranks [skillCount]int `json:"ranks"`
	} `json:"cultures"`
}

var schools originChart
var sanctuary [SectorCount]bool

func init() {
	if err := json.Unmarshal(enrollment, &schools); err != nil {
		panic(err)
	}
	if len(schools.Systems) != 53 || len(schools.Landings) != 12 || len(schools.Cultures) != 4 {
		panic("invalid academy chart")
	}
	for _, i := range schools.Systems {
		if i <= 0 || i >= SectorCount || sanctuary[i] {
			panic("repeated academy sector")
		}
		sanctuary[i] = true
	}
	for j, i := range schools.Landings {
		if !schoolSpace(i) || slices.Contains(schools.Landings[:j], i) {
			panic("invalid arrival port")
		}
	}
}
func Enrollment() []byte     { return enrollment }
func schoolSpace(i int) bool { return i >= 0 && i < SectorCount && sanctuary[i] }

// All indices on the wire are one-based. In particular, omission does not
// turn an existing pilot into an alumnus or grant another starting fit.
type EnrollmentChoice struct {
	Culture int `json:"culture"`
	Lineage int `json:"lineage"`
	Academy int `json:"academy"`
}

func (e EnrollmentChoice) valid() bool {
	return e.Culture >= 1 && e.Culture <= 4 && e.Lineage >= 1 && e.Lineage <= 3 && e.Academy >= 1 && e.Academy <= 3
}

type register struct {
	EnrollmentChoice
	Since    int64   `json:"since"`
	Home     int     `json:"home"`
	Campus   int     `json:"campus"`
	Landing  int     `json:"landing"`
	Affinity [4]int  `json:"affinity"`
	Graduate [12]int `json:"graduate"`
	Adviser  [12]int `json:"adviser"`
	Seen     uint32  `json:"seen"`
	Visits   int     `json:"visits"`
	Legacy   bool    `json:"legacy,omitempty"`
}

func (d *register) valid() bool {
	if d == nil {
		return true
	}
	if !d.EnrollmentChoice.valid() || d.Since <= 0 || d.Since >= 1<<52 || d.Seen >= 1<<28 || d.Visits < 0 || d.Visits > 1000000000 {
		return false
	}
	base := schools.Cultures[d.Culture-1]
	if base.Home != d.Home || base.Ports[d.Academy-1] != d.Campus || (!d.Legacy && !slices.Contains(schools.Landings, d.Landing)) || !validSector(d.Landing) {
		return false
	}
	for i, n := range slices.Concat(d.Affinity[:], d.Graduate[:], d.Adviser[:]) {
		if n < -1000 || n > 1000 || n != 0 && d.Seen&(1<<i) == 0 {
			return false
		}
	}
	return true
}
func (p *pilot) registerAt(e EnrollmentChoice, landing int, now int64, legacy bool) {
	f := schools.Cultures[e.Culture-1]
	p.Registry = &register{EnrollmentChoice: e, Since: now, Home: f.Home, Campus: f.Ports[e.Academy-1], Landing: landing, Legacy: legacy}
	if !legacy {
		p.Ranks = f.Ranks
		p.Docked = true
		p.Action = "docked"
		p.Safety = safetyFull
		p.setStats()
		p.Breach = 0
		p.Hull, p.Shield = p.MaxHull, p.MaxShield
	}
	p.dirty()
}
func (w *World) schoolPort() int {
	// Caller owns membership. Rotate ties, never move a returning pilot.
	best := -1
	for i := 0; i < len(schools.Landings); i++ {
		next := schools.Landings[(w.schoolNext+i)%len(schools.Landings)]
		n := w.sectors[next].population
		if n < SectorLimit && (best < 0 || n < w.sectors[best].population) {
			best = next
		}
	}
	if best >= 0 {
		w.schoolNext = (slices.Index(schools.Landings, best) + 1) % len(schools.Landings)
	}
	return best
}
func (w *World) Enroll(id, name string, choice EnrollmentChoice, format string, build int) error {
	if !choice.valid() || build < 143 {
		return errors.New("请检查出身、家系和学院")
	}
	return w.join(id, name, -1, nil, format, build, &choice)
}

// Standing is hundredths of a point. A change moves the score towards
// the relevant endpoint. Seen is deliberately independent of the score.
func moveAffinity(old, bps int) int {
	if bps == 0 {
		return old
	}
	if bps < 0 {
		return -moveAffinity(-old, -bps)
	}
	if old == 1000 {
		return old
	}
	return min(1000, old+max(1, ((1000-old)*bps+5000)/10000))
}
func (p *pilot) learnStanding(points int) {
	d := p.Registry
	if d == nil || points == 0 {
		return
	}
	faction := d.Culture - 1
	for j, c := range schools.Cultures {
		if slices.Contains(c.Ports[:], p.sector) {
			faction = j
			break
		}
	}
	school := 3*faction + d.Academy - 1
	n := clamp(points*4, -1400, 1400)
	if n > 0 {
		n = min(1400, adjusted(n, p.mind.mult("grade")*(1+.05*float64(p.subject(47)))))
	}
	d.Adviser[school] = moveAffinity(d.Adviser[school], 3*n)
	d.Graduate[school] = moveAffinity(d.Graduate[school], n)
	d.Seen |= 1<<(4+school) | 1<<(16+school)
	d.Visits = min(d.Visits+1, 1000000000)
	if d.Visits%16 == 0 || points < 0 {
		d.Affinity[faction] = moveAffinity(d.Affinity[faction], n)
		d.Seen |= 1 << faction
	}
	p.dirty()
}
