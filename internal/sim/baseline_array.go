package sim

import (
	"cmp"
	"math"
	"slices"
)

// Milliradii in the formation frame. Offsets scale with the collective
// setting. The last component is the individual range index, 0..7.
// These are input controls, never client-reported contacts or strengths.
type aerial [4]int
type stationSample struct {
	at     axis3
	radius float64
}
type baseline struct {
	Point            axis3
	strength, radius float64
}
type solution struct {
	Hits, Rank   int
	Radius, Gain float64
}

var ringOffsets = [8]aerial{
	{560, 0, 0, 0}, {-280, 485, 0, 0}, {-280, -485, 0, 0}, {0, 0, 550, 0},
	{0, 0, -550, 0}, {-560, 0, 0, 0}, {280, -485, 0, 0}, {280, 485, 0, 0},
}

func (v *surveyFlight) layout(slot int, path []int) bool {
	if v.Count < 4 || v.Count > 8 || slot < 0 || slot > 7 || len(path) != 0 && len(path) != 4*v.Count {
		return false
	}
	for i := 0; i < v.Count; i++ {
		k := ringOffsets[i]
		if len(path) == 0 {
			k[3] = slot
			if !v.Pinpoint {
				for j := 0; j < 3; j++ {
					k[j] = int(math.Round(float64(k[j]) * 1.6))
				}
			}
		} else {
			copy(k[:], path[i*4:i*4+4])
			if k[3] < 0 || k[3] > 7 {
				return false
			}
			for _, n := range k[:3] {
				if n < -2000 || n > 2000 {
					return false
				}
			}
		}
		v.Sites[i] = k
	}
	return true
}
func (v *surveyFlight) element(i int) stationSample {
	k := v.Sites[i]
	n := product(v.Probe)
	if n == nil || i >= v.Count {
		return stationSample{}
	}
	pt := func(j int) float64 { return float64(v.Current[j]) + float64(v.Radius*k[j])*.001 }
	return stationSample{axis3{pt(0), pt(1), pt(2)}, float64(n.n("spread") << k[3])}
}

// Range geometry follows the positions drawn in the plot and transmitted
// to other pilots' directional scanners. A collapsed baseline cannot resolve
// a point regardless of amplifier strength. Best independent four take part.
func (v *surveyFlight) solve(coord axis3) solution {
	var heard [8]baseline
	count := 0
	for i := 0; i < v.Count; i++ {
		d := v.element(i)
		gap := d.at.sub(coord).length() / d.radius
		if gap > 1 || d.radius <= 0 {
			continue
		}
		heard[count] = baseline{d.at, (1.15 - .48*gap*gap) / math.Sqrt(d.radius), d.radius}
		count++
	}
	obs := heard[:count]
	if count == 0 {
		return solution{}
	}
	slices.SortFunc(obs, func(a, b baseline) int { return cmp.Compare(b.strength, a.strength) })
	var basis [3]axis3
	s := solution{Hits: count, Rank: 1, Radius: obs[0].radius, Gain: obs[0].strength}
	for _, r := range obs[1:] {
		d := r.Point.sub(obs[0].Point)
		for _, u := range basis[:s.Rank-1] {
			d = d.sub(u.mul(d.dot(u)))
		}
		if d.length() < .1*math.Min(obs[0].radius, r.radius) {
			continue
		}
		basis[s.Rank-1] = d.direction()
		s.Rank++
		s.Gain += r.strength
		s.Radius += r.radius
		if s.Rank == 4 {
			break
		}
	}
	s.Gain /= float64(s.Rank)
	s.Radius /= float64(s.Rank)
	if !v.Pinpoint {
		s.Gain *= .72
	}
	return s
}
func (s solution) response(strength, spread float64) int {
	if s.Rank < 1 {
		return 0
	}
	// A single measurement cannot turn into a fix even at maximum gain.
	bound := [...]int{0, 2499, 4999, 7499, 10000}
	f := strength * math.Sqrt(spread) * s.Gain
	if s.Rank < 4 {
		f *= .5 + float64(s.Rank)*.125
	}
	return min(bound[s.Rank], max(1, int(f*10000)))
}
func (r echoRef) uncertainty() string {
	if r.Known {
		return "锁定坐标"
	}
	return [...]string{"未分析", "球面", "圆环", "双点", "散点"}[min(4, max(0, r.Rank))]
}
