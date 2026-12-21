package sim

import (
	"errors"
	"fmt"
	"math"
)

// Shape zero preserves the original close wing, including escort launches.
// Commands carry only preset choices. Reconstruct every coordinate at release.
type WingPlan struct {
	Shape int `json:"shape"`
	Size  int `json:"size,omitempty"` // km
	Gap   int `json:"gap,omitempty"`  // km
}

const (
	closeWing = iota
	shellWing
	planeWing
	wallWing
	wedgeWing
	relativeWing

	formationStudy  = 299
	spacingStudy    = 300
	relativeReachKM = 200
)

var formationNames = [...]string{"集结", "球阵", "平阵", "幕墙", "箭阵", "保持相对位置"}
var formationScale = [...]int{1, 2, 3, 4, 5, 10}
var errOutsideWing = errors.New("保持相对位置需要所有同行舰在领航舰 200 km 内")
var errNoSeparation = errors.New("阵位过近，无法留出舰体与减速空间，请拉开距离或改用集结")
var errPattern = errors.New("阵型或间距选项无效，请重新选择")

func (a WingPlan) needs() (int, error) {
	level := func(n int) int {
		for i, size := range formationScale {
			if n == size {
				return i
			}
		}
		return -1
	}
	switch a.Shape {
	case closeWing, relativeWing:
		if a.Size == 0 && a.Gap == 0 {
			return 0, nil
		}
	case shellWing, planeWing, wallWing, wedgeWing:
		span, pitch := level(a.Size/10), level(a.Gap)
		if a.Shape == shellWing {
			if a.Gap != 0 {
				return 0, errPattern
			}
			pitch = 0
		}
		if a.Size%10 == 0 && span >= 0 && pitch >= 0 {
			return max(span, pitch), nil
		}
	}
	return 0, errPattern
}

func (p *pilot) wingRanks() [2]int { return [2]int{p.subject(formationStudy), p.subject(spacingStudy)} }

func (a WingPlan) allowed(p *pilot) error {
	n, err := a.needs()
	if err != nil {
		return err
	}
	if a.Shape == closeWing {
		return nil
	}
	if why := p.unmet(preflight{{formationStudy, a.Shape}, {spacingStudy, n}}); why != "" {
		return errors.New("领航员" + why)
	}
	return nil
}

// Coordinates are kilometres along starboard, up and astern. Confirmed
// slots stay put as more pilots accept. Opposite wings fill in pairs.
// Keep the nominal pitch even on a small chart with a very wide gap.
func (a WingPlan) offset(i int) axis3 {
	if i == 0 {
		return axis3{}
	}
	s, g := float64(a.Size)/2, float64(a.Gap)
	sign := 1.
	if i%2 == 0 {
		sign = -1
	}
	switch a.Shape {
	case shellWing:
		// A low-discrepancy spread through a ball. Interleave upper and
		// lower caps, so even a partial wing surrounds its commander.
		const n = FleetLimit - 1
		k := (i - 1) * 5 % n
		y := 1 - (2*float64(k)+1)/n
		sn, cs := math.Sincos(float64(k) * math.Pi * (3 - math.Sqrt(5)))
		xz := math.Sqrt(1 - y*y)
		r := s * math.Cbrt(float64(1+(i*7)%n)/n)
		return axis3{xz * cs, y, xz * sn}.mul(r)
	case planeWing, wallWing:
		// Four forward lookouts, two outriders and a rear guard.
		// Reserve an inner file at each side and a centreline for the lead.
		span := max(s, 2*g)
		x, t := 0., 0.
		switch (i - 1) / 2 {
		case 0:
			x = span
		case 1:
			x, t = span, -span
		case 2:
			x, t = span, span
		case 3:
			x, t = span-g, -span
		case 4:
			x, t = span-g, span
		case 5:
			t = span
		}
		if a.Shape == wallWing {
			return axis3{sign * x, -t, 0}
		}
		return axis3{sign * x, 0, t}
	case wedgeWing:
		if i == FleetLimit-1 {
			return axis3{0, 0, max(s, g*5)}
		}
		row := float64((i + 1) / 2)
		return axis3{sign * row * max(g/2, s/5), 0, row * max(g, s/5*.65)}
	}
	return axis3{}
}

// A projection uses local axes, never a destination or an arbitrary
// pilot location sent by a client. Relative plots are restricted to the
// pilots who have personally consented to this departure.
type WingPlot struct {
	Offsets [][3]int `json:"offsets,omitempty"` // metres
	Problem string   `json:"problem,omitempty"`
}

type wingFrame struct{ right, up, aft axis3 }

func (l ConvoyLeg) axes() wingFrame {
	a := waySpace(l.System, l.From).sub(waySpace(l.System, l.To))
	aft := axis3{a.x, -a.y, a.z}.direction()
	right := axis3{-aft.y, aft.x, 0}.direction()
	return wingFrame{right, aft.cross(right), aft}
}
func (f wingFrame) local(d axis3) axis3 {
	return axis3{d.dot(f.right), d.dot(f.up), d.dot(f.aft)}
}
func (f wingFrame) metres(delta axis3) [3]int {
	v := f.local(delta)
	return [3]int{int(math.Round(v.x * 1000)), int(math.Round(v.y * 1000)), int(math.Round(v.z * 1000))}
}
func (f wingFrame) grid(v axis3) axis3 {
	return f.right.mul(v.x).add(f.up.mul(v.y)).add(f.aft.mul(v.z))
}

type wingHull struct {
	offset    axis3
	size, run float64
}
type wingLine struct {
	frame wingFrame
	hulls [FleetLimit]wingHull
	count int
}

// Validate geometry while the departure grid is locked. This path runs
// during alignment too and never opens a receiving grid or reserves a pad.
func (z *sector) lineWing(l ConvoyLeg, ids []string, plan WingPlan, clock flightSpec, plot *WingPlot) (wingLine, error) {
	line := wingLine{frame: l.axes(), count: len(ids)}
	leader := z.players[ids[0]]
	exit := min(100., clock.Cruise/2) / 1000
	if plot != nil && plan.Shape == relativeWing {
		plot.Offsets = make([][3]int, len(ids))
	}
	for i, id := range ids {
		p := z.players[id]
		delta := line.frame.grid(plan.offset(p.wingNumber - 1))
		if plan.Shape == relativeWing {
			delta = p.position().sub(leader.position())
			if delta.length() > relativeReachKM {
				return line, errOutsideWing
			}
			if plot != nil {
				plot.Offsets[i] = line.frame.metres(delta)
			}
		}
		line.hulls[i] = wingHull{delta, approachRadius(&p.ship), exit * p.stats.Drive.cruise(false).tau}
	}
	for i, h := range line.hulls[:line.count] {
		for k, q := range line.hulls[:i] {
			gap := max(receivingGap, h.size+q.size+.06)
			if h.offset.sub(q.offset).length() < gap {
				return line, fmt.Errorf("阵位 %02d 与 %02d 至少相隔 %.2f km，请增大间距或改用集结", z.players[ids[k]].wingNumber, z.players[ids[i]].wingNumber, math.Ceil(gap*100)/100)
			}
		}
	}
	return line, nil
}
