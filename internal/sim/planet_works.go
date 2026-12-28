package sim

import (
	"fmt"
	"math"
	"slices"
)

// The corporate line runs the same first-tier recipe as a personal basic
// processor. It finishes individual units rather than a whole 20-unit batch.
// The last tick is part of the deposit, so opening a map cannot mint product.
const shiftTick int64 = 10
const (
	drillBay = iota
	beltBay
	kilnBay
	powerBay
	storeBay
	bayCount
)

var bayName = [bayCount]string{"采掘场", "运输线", "精炼炉", "电站", "成品仓"}
var bayPrice = [bayCount]int{4500, 2200, 7500, 4000, 2500}
var bayWatt = [bayCount]int{7, 3, 10, 0, 2}

type surfaceWorks struct {
	Projects [3]monumentJob `json:"projects,omitzero"`
	Raw      int            `json:"raw"`
	Site     surfacePoint   `json:"site"`
	Levels   [bayCount]int  `json:"levels"`
	Last     int64          `json:"last"`
	Paused   bool           `json:"paused,omitempty"`
	Pit      int            `json:"pit"`    // unshipped raw material
	Feed     int            `json:"feed"`   // raw material at the works
	Stock    int            `json:"stock"`  // output physically on the ground
	Batch    int            `json:"batch"`  // units being refined, already paid for
	Cycles   int            `json:"cycles"` // ticks left in this batch
	Mined    int64          `json:"mined"`
	Made     int64          `json:"made"`
	Sent     int64          `json:"sent"`
	First    int64          `json:"first,omitempty"`
}

type flowSpec struct {
	Item       int `json:"item"`
	Dose       int `json:"dose"`
	Ticks      int `json:"ticks"`
	Density    int `json:"density"`
	Distance   int `json:"km"`
	Intake     int `json:"intake"`
	Haul       int `json:"haul"`
	Output     int `json:"output"`
	Watt       int `json:"watt"`
	Power      int `json:"power"`
	PitLimit   int `json:"pitLimit"`
	FeedLimit  int `json:"feedLimit"`
	StoreLimit int `json:"storeLimit"`
}

func millRecipe(raw int) (item, dose, ticks int) {
	for _, v := range harbors.Recipes {
		if len(v.Need) == 1 && v.Need[0][0] == raw && product(v.Item).n("level") == 1 && v.Units > 0 && v.Need[0][1]%v.Units == 0 && v.Seconds%(v.Units*int(shiftTick)) == 0 {
			return v.Item, v.Need[0][1] / v.Units, v.Seconds / (v.Units * int(shiftTick))
		}
	}
	return
}

func siteGrid(area fieldPoint) surfacePoint {
	return surfacePoint{int(math.Round(5000 + area.At[1]*5000/math.Pi)), int(math.Round(5000 - area.At[0]*10000/math.Pi))}
}

func (m surfaceWorks) spec(realm, planet int, at surfacePoint) flowSpec {
	v := flowSpec{}
	v.Item, v.Dose, v.Ticks = millRecipe(m.Raw)
	v.Density = int(math.Round(terrain(realm, planet, m.Raw, float64(m.Site[0]), float64(m.Site[1])) * 100))
	v.Distance = int(math.Round((&colony{Sector: realm, Planet: planet}).dist(at, m.Site)))
	a := m.Levels
	v.Intake = (10 + (v.Density*18+50)/100) * a[drillBay]
	// Long surface routes spend more time in transit. A parallel lane
	// raises throughput, but draws power even when the refinery is starved.
	v.Haul = max(4, 28*180/(180+v.Distance)) * a[beltBay]
	v.Output = a[kilnBay]
	for j, n := range a {
		v.Watt += n * bayWatt[j]
	}
	v.Power = a[powerBay] * 24
	v.PitLimit = 4 * v.Dose * a[drillBay]
	v.FeedLimit = 2 * v.Dose * a[beltBay]
	v.StoreLimit = 120 * a[storeBay]
	for _, p := range m.Projects {
		if p.Ready <= m.Last {
			p.enhance(&v)
		}
	}
	return v
}

func (m surfaceWorks) valid(realm, planet int, at surfacePoint, s *landingStation) bool {
	materials := landMaterials(realm, planet)
	if s == nil || !m.Site.valid() || !slices.Contains(materials[:], m.Raw) || m.Last < s.Ready || m.Last > 1<<52 || m.First > m.Last ||
		m.First < 0 || m.First > 0 && m.First < s.Ready || (m.First != 0) != (m.Made != 0) || m.Made < 0 || m.Sent < 0 || m.Mined < 0 || m.Mined > 1<<52 || m.Made > m.Mined || m.Sent > m.Made {
		return false
	}
	if m.Levels == [bayCount]int{} {
		return false
	}
	for _, n := range m.Levels {
		if n < 0 || n > 3 {
			return false
		}
	}
	v := m.spec(realm, planet, at)
	if v.Dose <= 0 || v.Ticks <= 0 || m.Pit < 0 || m.Pit > v.PitLimit || m.Feed < 0 || m.Feed > v.FeedLimit ||
		m.Stock < 0 || m.Stock > v.StoreLimit || m.Batch < 0 || m.Batch > v.Output || m.Cycles < 0 || m.Cycles > v.Ticks ||
		(m.Cycles == 0) != (m.Batch == 0) || m.Stock+m.Batch > v.StoreLimit {
		return false
	}
	return m.Made == int64(m.Stock)+m.Sent && m.Mined == int64(m.Pit+m.Feed)+(m.Made+int64(m.Batch))*int64(v.Dose)
}
func (m surfaceWorks) powered(v flowSpec) bool { return !m.Paused && v.Power >= v.Watt }

func (m surfaceWorks) settle(v flowSpec, now int64) surfaceWorks {
	line, _ := m.flowAt(v, now)
	return line
}

// Settle against the old capacity up to (but excluding) the first shift
// after handover. This also wakes a full warehouse after an offline refit.
func (m surfaceWorks) flowAt(v flowSpec, now int64) (surfaceWorks, flowSpec) {
	for {
		next := now + 1
		for _, p := range m.Projects {
			if p.Ready > m.Last && p.Ready < next {
				next = p.Ready
			}
		}
		if next > now {
			return m.shifts(v, now), v
		}
		m = m.shifts(v, next-1)
		tick := m.Last + shiftTick
		if tick > now {
			return m, v
		}
		for _, p := range m.Projects {
			if p.Ready > m.Last && p.Ready <= tick {
				p.enhance(&v)
			}
		}
		m = m.shifts(v, tick)
	}
}

// A shift works downstream to upstream. If an input or output bin fills,
// only the corresponding leg backs up. Material is never thrown away.
// With no automatic exports there are at most 540 available output slots.
// Even after years offline the loop reaches a fixed point without scanning every idle second.
func (m surfaceWorks) shifts(v flowSpec, now int64) surfaceWorks {
	n := max(int64(0), now-m.Last) / shiftTick
	if n == 0 {
		return m
	}
	end := m.Last + n*shiftTick
	if m.powered(v) {
		for time := m.Last + shiftTick; time <= end; time += shiftTick {
			before := m
			if m.Cycles > 0 {
				m.Cycles--
				if m.Cycles == 0 {
					m.Stock += m.Batch
					m.Made += int64(m.Batch)
					m.Batch = 0
					if m.First == 0 {
						m.First = time
					}
				}
			}
			if m.Batch == 0 {
				units := min(v.Output, v.StoreLimit-m.Stock, m.Feed/v.Dose)
				if units > 0 {
					m.Feed -= units * v.Dose
					m.Batch, m.Cycles = units, v.Ticks
				}
			}
			moved := min(v.Haul, m.Pit, v.FeedLimit-m.Feed)
			m.Pit -= moved
			m.Feed += moved
			got := min(v.Intake, v.PitLimit-m.Pit)
			m.Pit += got
			m.Mined += int64(got)
			if before == m {
				break
			}
		}
	}
	m.Last = end
	return m
}
func (m surfaceWorks) condition(v flowSpec) string {
	switch {
	case m.Paused:
		return "停机"
	case v.Power < v.Watt:
		return "供电不足"
	case v.Intake == 0:
		return "待建采掘场"
	case v.Haul == 0:
		return "待建运输线"
	case v.Output == 0:
		return "待建精炼炉"
	case v.StoreLimit == 0:
		return "待建成品仓"
	case m.Stock == v.StoreLimit:
		return "满仓停炉"
	case m.Cycles > 0:
		return "精炼中"
	case m.Pit == v.PitLimit:
		return "矿场积压"
	default:
		return "备料中"
	}
}

func (m *surfaceWorks) engineer(mode string, node int) (string, int) {
	if mode == "kit" && m.Levels == [bayCount]int{} {
		cost := 0
		for j, rate := range bayPrice {
			m.Levels[j] = 1
			cost += rate
		}
		return "成套铺设", cost
	}
	if mode != "bay" || node < 0 || node >= bayCount || m.Levels[node] >= 3 {
		return "", 0
	}
	level := m.Levels[node] + 1
	m.Levels[node] = level
	return fmt.Sprintf("%s · %d 级", bayName[node], level), bayPrice[node] * level
}

// Only the work bays and motion flags cross the flight channel. A visitor
// can see a crane or an active furnace without reading stock or revenue.
// The west yard follows a tangent to the service ring. Its three conservative
// clearance cylinders match the local axes in web/millworks.js.
var worksRoofs = [3][4]float64{
	{-55.52, 67.70, 14.4, 10.4},
	{-42.5, 77, 16.8, 10.4},
	{-29.48, 86.30, 11.2, 10.4},
}

const millPowered = 1 << 13

func (m *surfaceWorks) skyline(c *descentChart, i int, now int64) uint16 {
	if m == nil {
		return 0
	}
	var code uint16
	for j, n := range m.Levels {
		code |= uint16(n) << (2 * j)
	}
	live, v := m.flowAt(m.spec(c.Realm, c.Body, siteGrid(c.Sites[i])), now)
	if live.powered(v) {
		code |= millPowered
		if live.Pit < v.PitLimit {
			code |= 1 << 10
		}
		if live.Pit > 0 && live.Feed < v.FeedLimit {
			code |= 1 << 11
		}
		if live.Batch > 0 {
			code |= 1 << 12
		}
	}
	return code
}
func (c *descentChart) industrial(i int) bool { return c.Ports != nil && c.Ports.Mills[i] != 0 }
