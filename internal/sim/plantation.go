package sim

import (
	"math"
	"slices"
)

// A colony is an immutable account value. A clock settlement, edit or
// shipment replaces it as one unit under the same lock as a market order.
// Coordinates are ten-thousandths of a surveyed patch in the local tangent
// plane. Length scales with the radius of the actual destination planet.
type surfacePoint [2]int
type installationPin struct {
	ID      int            `json:"id"`
	Kind    string         `json:"kind"`
	Point   surfacePoint   `json:"point"`
	Heads   []surfacePoint `json:"heads,omitempty"`
	Item    int            `json:"item,omitempty"`
	Store   stockpile      `json:"store,omitempty"`
	Started int64          `json:"started,omitempty"`
	Next    int64          `json:"next,omitempty"`
	End     int64          `json:"end,omitempty"`
	Step    int            `json:"step,omitempty"`
	Rate    int            `json:"rate,omitempty"`
	Moved   int64          `json:"moved,omitempty"`
	Lost    int64          `json:"lost,omitempty"`
}
type surfaceLink struct {
	A     int `json:"a"`
	B     int `json:"b"`
	Level int `json:"level"`
}
type surfaceLine struct {
	Item  int   `json:"item"`
	Path  []int `json:"path"`
	Units int   `json:"units"` // per source output, or per receiving cycle from storage
}
type containerOrbit struct {
	ID    int   `json:"id"`
	Item  int   `json:"item"`
	Count int   `json:"count"`
	Until int64 `json:"until"`
}
type colony struct {
	Suspended int64             `json:"suspended,omitempty"`
	Sector    int               `json:"sector"`
	Planet    int               `json:"planet"`
	Level     int               `json:"level"`
	Serial    int               `json:"serial"`
	Pins      []installationPin `json:"pins"`
	Links     []surfaceLink     `json:"links,omitempty"`
	Routes    []surfaceLine     `json:"routes,omitempty"`
	Launches  []containerOrbit  `json:"launches,omitempty"`
	Office    stockpile         `json:"office,omitempty"`
	Dispatch  int64             `json:"dispatch,omitempty"`
	Express   int64             `json:"express,omitempty"`
}
type pinCost struct {
	Name  string `json:"name"`
	CPU   int    `json:"cpu"`
	MW    int    `json:"mw"`
	Price int    `json:"price"`
	Space int    `json:"space"` // cubic metres
}

var landWorks = map[string]pinCost{
	"center":   {"指挥中心", 0, 0, 0, 500},
	"ecu":      {"开采控制单元", 400, 2600, 450, 0},
	"basic":    {"初级加工厂", 200, 800, 750, 0},
	"advanced": {"高级加工厂", 500, 700, 2500, 0},
	"tech":     {"高精制造厂", 1100, 400, 5250, 0},
	"storage":  {"仓储设施", 500, 700, 2500, 12000},
	"pad":      {"轨道发射台", 3600, 700, 9000, 10000},
}
var centerCPU = [6]int{1675, 7057, 12136, 17215, 21315, 25415}
var centerPG = [6]int{6000, 9000, 12000, 15000, 17000, 19000}
var centerCost = [6]int{0, 5800, 9300, 12000, 15000, 21000}
var climateKey = [8]int{3, 5, 6, 4, 2, 8, 7, 1} // seas, giants, molten, ice, rock, desert, cloud and oasis

func landMaterials(id, no int) [5]int {
	if !planetOK(id, no) || climate(id, no) == 9 {
		return [5]int{}
	}
	f := harbors.RawSet[climate(id, no)-1]
	for i, x := range f {
		f[i] = byBranch["raw"][x]
	}
	return f
}
func (c *colony) copy() *colony {
	if c == nil {
		return nil
	}
	d := *c
	d.Pins = slices.Clone(c.Pins)
	for i := range d.Pins {
		d.Pins[i].Store = d.Pins[i].Store.copy()
		d.Pins[i].Heads = slices.Clone(d.Pins[i].Heads)
	}
	d.Links = slices.Clone(c.Links)
	d.Routes = slices.Clone(c.Routes) // routes never edit their own paths
	d.Office = c.Office.copy()
	d.Launches = slices.Clone(c.Launches)
	return &d
}
func (a *holding) farms() []*colony {
	if a == nil {
		return nil
	}
	return a.Lands
}
func (a *holding) fieldAt(sector, id int) *colony {
	for _, c := range a.farms() {
		if c.Sector == sector && c.Planet == id {
			return c
		}
	}
	return nil
}
func (a *holding) putLand(original, edited *colony) {
	if original == nil {
		a.Lands = append(a.Lands, edited)
		return
	}
	pos := slices.Index(a.Lands, original)
	if edited == nil {
		a.Lands = slices.Delete(a.Lands, pos, pos+1)
	} else {
		a.Lands[pos] = edited
	}
}
func (c *colony) pin(i int) *installationPin {
	for j := range c.Pins {
		if c.Pins[j].ID == i {
			return &c.Pins[j]
		}
	}
	return nil
}
func (c *colony) pair(a, b int) int {
	for j, e := range c.Links {
		if e.A == a && e.B == b || e.A == b && e.B == a {
			return j
		}
	}
	return -1
}
func (c *colony) dist(a, b surfacePoint) float64 {
	return math.Hypot(float64(b[0]-a[0]), float64(b[1]-a[1])) * float64(outerRadius(c.Sector, c.Planet)) / 50000
}
func (p surfacePoint) valid() bool { return p[0] >= 0 && p[0] <= 10000 && p[1] >= 0 && p[1] <= 10000 }
func (f *installationPin) accepts(k int) int {
	if f == nil || f.Kind == "ecu" {
		return 0
	}
	if n := landWorks[f.Kind].Space; n > 0 {
		return max(0, n*1000-f.Store.litres()) / product(k).Volume
	}
	for _, need := range cookery[f.Item].Need {
		if need[0] == k {
			return max(0, need[1]-f.Store[k])
		}
	}
	return 0
}
func (f *installationPin) activity(item int) int {
	if f.Kind == "ecu" {
		return f.Step
	}
	if f.Item != 0 {
		return cookery[f.Item].Seconds
	}
	return 0
}
func (f *installationPin) recipeFits(k int) bool {
	x := product(k)
	if x == nil || x.Role != "product" {
		return false
	}
	switch x.n("level") {
	case 1:
		return f.Kind == "basic"
	case 2, 3:
		return f.Kind == "advanced"
	case 4:
		return f.Kind == "tech"
	}
	return false
}
func worksCycle(hours int) int {
	step := 900
	for n := 25; n <= 200 && hours >= n; n *= 2 {
		step *= 2
	}
	return step
}

// Terrain is an authored continuous scalar field. Output depends on the
// true density, overlapping heads and the extraction period. Survey
// resolution affects the estimate rather than changing the soil.
func terrain(id, no, item int, x, y float64) float64 {
	key := float64(id*4177 + no*679 + item*131)
	u, v := x/10000, y/10000
	n := .48 + .12*math.Sin(key+v*21) + .16*math.Sin(u*9.2+key*.373)*math.Cos(v*14.5+key*.207)
	for j := 0; j < 8; j++ {
		k := key * float64(3+j)
		dx := (.5 + .47*math.Sin(k*.2027)) - u
		dy := (.5 + .45*math.Cos(k*.831)) - v
		n += .48 * math.Exp(-float64(32+j*21)*(dx*dx+dy*dy))
	}
	return max(.05, min(1., n))
}
func (c *colony) output(f *installationPin) int {
	if f.Kind != "ecu" || len(f.Heads) == 0 {
		return 0
	}
	seconds := float64(f.End - f.Started)
	field := 0.
	for i, h := range f.Heads {
		density := terrain(c.Sector, c.Planet, f.Item, float64(h[0]), float64(h[1]))
		for j, y := range f.Heads {
			if i != j {
				density *= 1 - .42*math.Max(0, 1-c.dist(h, y)/(12+seconds/30000))
			}
		}
		field += density
	}
	security := territorySecurity(c.Sector)
	return max(1, int(math.Round(15900*field*float64(f.Step)/3600*(1-.36*max(0., security))*math.Pow(seconds/3600, -.17))))
}

type plantBalance struct {
	CPU     int        `json:"cpu"`
	Grid    int        `json:"mw"`
	Ceiling int        `json:"maxCPU"`
	Power   int        `json:"maxMW"`
	Links   []flowCost `json:"links,omitempty"`
}
type flowCost struct {
	KM   int `json:"km"`
	CPU  int `json:"cpu"`
	Grid int `json:"mw"`
	Max  int `json:"max"`
	Used int `json:"used"` // litres/hour
}

// Every transit reserves bandwidth end-to-end, including shared edges.
func (c *colony) budget() (b plantBalance, why string) {
	b.Ceiling, b.Power = centerCPU[c.Level], centerPG[c.Level]
	for i := range c.Pins {
		f := &c.Pins[i]
		k := landWorks[f.Kind]
		b.CPU += k.CPU + 110*len(f.Heads)
		b.Grid += k.MW + 550*len(f.Heads)
		for j := 0; j < i; j++ {
			g := c.Pins[j]
			if math.Hypot(float64(f.Point[0]-g.Point[0]), float64(f.Point[1]-g.Point[1])) < 66 {
				return b, "相邻设施不能重叠"
			}
		}
	}
	for j, e := range c.Links {
		a, d := c.pin(e.A), c.pin(e.B)
		if a == nil || d == nil || e.A == e.B || e.Level < 0 || e.Level > 10 || c.pair(e.A, e.B) != j {
			return b, "请检查链路端点和等级"
		}
		km := c.dist(a.Point, d.Point)
		scale := float64(e.Level + 1)
		v := flowCost{KM: int(math.Round(km)), CPU: int(math.Ceil((15 + .20*km) * math.Pow(scale, 1.4))), Grid: int(math.Ceil((10 + .15*km) * math.Pow(scale, 1.2))), Max: 1250000 << e.Level}
		b.Links = append(b.Links, v)
		b.CPU += v.CPU
		b.Grid += v.Grid
	}
	if b.CPU > b.Ceiling {
		return b, "指挥中心 CPU 不足，请缩短链路、减少节点或升级"
	}
	if b.Grid > b.Power {
		return b, "指挥中心能量栅格不足"
	}
	routes := map[[3]int]bool{}
	for _, line := range c.Routes {
		l := len(line.Path)
		item := product(line.Item)
		if l < 2 || l > 7 || item == nil || item.Role != "product" || line.Units <= 0 || line.Units > maxDeposit {
			return b, "路线需要 1 到 6 条链路"
		}
		a, d := c.pin(line.Path[0]), c.pin(line.Path[l-1])
		if a == nil || d == nil || a == d || d.Kind == "ecu" {
			return b, "无效的物流终点"
		}
		key := [3]int{a.ID, d.ID, line.Item}
		if routes[key] {
			return b, "该货物已有相同流向，请先删除旧路线"
		}
		routes[key] = true
		seconds := a.activity(line.Item)
		if a.Item != 0 {
			ceiling := cookery[a.Item].Units
			if a.Kind == "ecu" {
				ceiling = a.Rate
			}
			if a.Item != line.Item || line.Units > ceiling {
				return b, "出发点不生产指定数量的物资"
			}
		} else if landWorks[a.Kind].Space == 0 {
			return b, "来源设施没有启用产品"
		}
		if landWorks[d.Kind].Space == 0 {
			formula := cookery[d.Item]
			if !slices.ContainsFunc(formula.Need, func(q [2]int) bool { return q[0] == line.Item && line.Units <= q[1] }) {
				return b, "目的工厂不接收这项原料或数量超过单批需求"
			}
			if seconds == 0 {
				seconds = formula.Seconds
			}
		}
		if seconds <= 0 {
			return b, "仓库间请使用加急转运"
		}
		load := (line.Units*item.Volume*3600 + seconds - 1) / seconds
		for k, id := range line.Path {
			if slices.Contains(line.Path[:k], id) {
				return b, "物流路径存在环路"
			}
			if k == 0 {
				continue
			}
			edge := c.pair(line.Path[k-1], id)
			if edge < 0 {
				return b, "请先建立沿途链路"
			}
			b.Links[edge].Used += load
			if b.Links[edge].Used > b.Links[edge].Max {
				return b, "链路带宽不足，请升级链路"
			}
		}
	}
	return b, ""
}
