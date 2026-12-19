package sim

import (
	"fmt"
	"math"
	"slices"
)

// Samples are local to a connection. Neither a cached acquisition nor its
// eventual assay gives permission to place a structure.
type lunarFlight struct {
	Realm     int             `json:"realm"`
	Body      int             `json:"body"`
	Moon      int             `json:"moon"`
	Tool      int             `json:"tool"`
	Departure int64           `json:"departure"`
	Arrival   int64           `json:"arrival"`
	Done      bool            `json:"done,omitempty"`
	Samples   []lunarFraction `json:"samples,omitempty"`
	hit       bool
}
type lunarConsole struct {
	Gain     int           `json:"gain,omitempty"`
	Way      int           `json:"way"`
	Body     int           `json:"body"`
	Moon     int           `json:"moon"`
	Tubes    [3]int        `json:"inventory"`
	Launcher int           `json:"launcher"`
	Gap      float64       `json:"gap"`
	Angle    float64       `json:"angle"`
	Width    float64       `json:"width"`
	Aligned  bool          `json:"aligned"`
	Ready    int64         `json:"ready"`
	Flights  []lunarFlight `json:"flights,omitempty"`
	Orbits   []int         `json:"orbits"`
}
type surveyDesk struct {
	rows  []lunarFlight
	ready int64
	slots int
	tray  int
}

func (d *surveyDesk) update(now int64, realm int, lose bool, p *pilot) {
	for j := range d.rows {
		f := &d.rows[j]
		if f.Done {
			continue
		}
		switch {
		case f.Arrival <= now:
			f.Done = true
			if f.hit {
				f.Samples = lunarComposition(f.Realm, f.Body, f.Moon)
				p.notice(fmt.Sprintf("月面勘探 · %s-%d 的取样报告已送达", outerName(f.Realm, f.Body), f.Moon))
			} else {
				p.notice("取样探针偏离月面，未取得光谱")
			}
		case lose || f.Realm != realm:
			p.notice("月面勘探 · 停靠或离开星系，取样链路已经中断")
			f.Arrival = -1
		}
	}
	d.rows = slices.DeleteFunc(d.rows, func(f lunarFlight) bool { return f.Arrival < 0 })
}
func (p *pilot) endSoundings() {
	if len(p.sampling.rows) > 0 {
		p.sampling.update(p.grid.world.now(), p.grid.realm(), true, p)
	}
}
func (p *pilot) moonSampler() *article {
	for _, k := range p.Equipment.Instruments[p.Active][:8] {
		if a := product(k); a != nil && a.Role == "lunarRack" && p.unmet(a.Need) == "" {
			return a
		}
	}
	return nil
}

// Ray to the true body centre in the local frame (chart north reverses Y).
func (z *sector) satelliteSite() (body, n int, point axis3, radius float64) {
	id, way := z.realm(), z.info.Orbit
	if farKind(way) == mooringArc {
		body, n, _ = arcBody(way)
	} else if farKind(way) == outerPlanet {
		body, n = outerNumber(way)
	} else if id < SectorCount && way >= 5+geo.Stars[id].Planets && way < 5+len(geo.Stars[id].Bodies) {
		body = geo.Stars[id].Ways[way][2]
		for j := 5 + geo.Stars[id].Planets; j <= way; j++ {
			if geo.Stars[id].Ways[j][2] == body && geo.Stars[id].Ways[j][3] > 0 {
				n++
			}
		}
	}
	if n == 0 {
		return 0, 0, axis3{}, 0
	}
	orbit := moonWay(id, body, n)
	if orbit < 0 {
		return 0, 0, axis3{}, 0
	}
	if id >= SectorCount {
		// Keep this analytical ray identical to enterSea's world sphere.
		seed := riftMix(id, orbit)
		theta := float64(seed) / 4294967296 * 2 * math.Pi
		radius = max(243, min(math.Round(float64(outerRadius(id, body))*.58), 490+float64(seed%3240)))
		lane := 2.64 + float64(seed%71)*.01
		point = orbitalGlass(id, body, n).add(axis3{radius * lane * math.Cos(theta), radius * lane * math.Sin(theta), -radius * 1.45})
	} else {
		data := geo.Stars[id].Bodies[orbit-5]
		radius = float64(data[3])
		point = axis3{float64(data[0]), float64(data[1]), float64(data[2])}
	}
	point = point.sub(waySpace(z.info.ID, way))
	point.y = -point.y
	return
}
func (z *sector) lunarReport(p *pilot, now int64) *lunarConsole {
	a := p.moonSampler()
	d := &p.sampling
	d.update(now, z.realm(), p.Docked, p)
	out := &lunarConsole{Way: z.info.Orbit, Ready: d.ready, Flights: d.rows}
	if a != nil {
		out.Launcher = a.ID
		out.Gain = p.lunarGain(a)
	}
	for i := range out.Tubes {
		out.Tubes[i] = p.Load[7172+i]
	}
	for n := 1; n <= numWorlds(z.realm()); n++ {
		out.Orbits = append(out.Orbits, moonCensus(z.realm(), n))
	}
	body, n, point, radius := z.satelliteSite()
	if n == 0 {
		return out
	}
	ray := point.sub(p.position())
	dist := ray.length()
	out.Body, out.Moon, out.Gap = body, n, dist
	out.Angle = 180
	out.Width = math.Asin(min(1, radius/max(dist, 1))) * 180 / math.Pi
	if p.velocity.length() > 0.00001 {
		out.Angle = ray.separation(p.velocity) * 180 / math.Pi
		out.Aligned = out.Angle <= out.Width && dist <= 100000
	}
	return out
}
func (z *sector) lunarCommand(p *pilot, c Command, now int64) string {
	d := &p.sampling
	if c.Mode == "moonClear" {
		d.rows = slices.DeleteFunc(d.rows, func(f lunarFlight) bool { return f.Done })
		return ""
	}
	if p.Docked || p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "jump" || p.Action == "spool" || farKind(z.info.Orbit) == abyss {
		return "请先出港并结束当前航程"
	}
	if c.Mode == "moonCourse" {
		next := moonWay(z.realm(), c.Value, c.Slot)
		if next < 0 || !z.pathAllowed(p, next) || !z.departSignal(p, next, 0) {
			return "请核对卫星与当前航行状态"
		}
		return ""
	}
	report := z.lunarReport(p, now)
	if report.Moon == 0 {
		return "请先前往待勘探的卫星"
	}
	if c.Mode == "moonAim" {
		_, _, center, _ := z.satelliteSite()
		ray := center.sub(p.position()).direction()
		z.command(p, Command{Op: "cruise", Mode: "along", Origin: p.sector + 1, Item: z.info.Orbit, Value: 35, X: ray.x, Y: ray.y, Z: ray.z})
		if p.Action != "cruise" || p.courseAxis.dot(ray) < .999999 {
			return "暂时不能对齐月面"
		}
		p.notice("向月面加速 · 航向稳定后释放取样探针")
		return ""
	}
	if c.Mode != "moonLaunch" || c.Value < 7172 || c.Value > 7174 {
		return "请选择取样探针"
	}
	a, v := p.moonSampler(), product(c.Value)
	if a == nil {
		return "须先在高槽上线一台逐月测样台"
	}
	if why := p.unmet(v.Need); why != "" {
		return why
	}
	if p.Load[v.ID] < 1 {
		return "请将取样探针装入货舱"
	}
	if now < d.ready {
		return "测样台尚在循环或换装"
	}
	if report.Gap > float64(v.n("moonRange")) {
		return "距离月面超过探针的 100,000 km 量程"
	}
	if len(d.rows) >= 256 {
		return "请先清理已完成的取样报告"
	}
	// Firing off-course still consumes the probe. Require an explicit
	// confirmation from the pilot, not an accidental tap during alignment.
	if !report.Aligned && c.Slot != 1 {
		return "尚未对齐月面，继续将损失探针"
	}
	span := int64(v.n("scanSeconds") * (100 - p.lunarGain(a)) / 100)
	d.rows = append(d.rows, lunarFlight{Realm: z.realm(), Body: report.Body, Moon: report.Moon, Tool: v.ID, Departure: now, Arrival: now + span, hit: report.Aligned})
	prev := p.holdSpace(p.Load)
	p.Load.add(v.ID, -1)
	p.Freight += p.holdSpace(p.Load) - prev
	d.ready = now + int64(a.n("cycle")/1000)
	if d.tray != v.ID || d.slots < v.Volume {
		d.tray = v.ID
		d.slots = a.n("probeBay")
	}
	d.slots -= v.Volume
	if d.slots < v.Volume {
		d.ready += int64(a.n("reloadMs") / 1000)
	}
	p.dirty()
	p.notice("探针已释放 · 保持在本星系太空中，停靠或离开将失去信号")
	return ""
}
