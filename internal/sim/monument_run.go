package sim

import "math"

// The map transmits the chart's exact gate fix. A manual pin on the
// same surveyed point shares the inbound clearance, but does not start
// the fly-through or take control of a hovering ship.
func (c *descentChart) gateAt(at globePoint) *monumentFrame {
	for _, m := range c.Monuments {
		if m.Entry.At == at {
			return m
		}
	}
	return nil
}

// Enter from orbit in front of the selected opening, on the same spherical
// chart as the return strip. Never navigate to the centre of a machine.
func (m *monumentFrame) gate(c *descentChart) fieldPoint {
	at, h := m.world(c, axis3{0, 256, 4480})
	_, level, _ := c.floor(at)
	return fieldPoint{at, max(h, level+116)}
}

func (e *nearFlight) visit(index int) string {
	c := e.world
	m := c.monument(index)
	if m == nil {
		return "巨构位置已变化，请刷新航图"
	}
	if e.run != nil || e.Recall || e.Auto || e.Reading > 0 {
		return "请先按 X 接管并悬停"
	}
	area := (index - 1) / 3
	if e.Phase == "orbit" {
		e.clearOrders()
		e.Target, e.Vista, e.Auto = area, index, true
		e.guide(nil)
		e.orbitalRoute()
		return ""
	}
	pad := c.Sites[area]
	gap, _ := e.At.fix(pad.At, c.Radius)
	gate := m.Entry
	rangeToGate, _ := e.At.fix(gate.At, c.Radius)
	if (e.Phase != "air" && e.Phase != "ground") || e.GroundSpeed > 6 || math.Abs(e.VSpeed) > 6 ||
		(gap > 115 || e.Height > pad.H+256) && (rangeToGate > 115 || e.Height > gate.H+256) {
		return "请回到对应勘察区中心悬停，或从轨道进入"
	}
	if e.Phase == "ground" {
		e.clearOrders()
		e.Target, e.Vista, e.mode = area, index, "visit"
		e.liftOff()
		e.say("准备离地 · " + m.Name)
		return ""
	}
	if e.Skids < 46 {
		return "起飞后请先升至距地 46 米"
	}
	return e.beginVisit(index)
}

func (e *nearFlight) beginVisit(index int) string {
	c := e.world
	m := c.monument(index)
	series := e.Series
	e.clearOrders()
	if m == nil {
		return "巨构位置已变更 · 已悬停"
	}
	area := (index - 1) / 3
	start := m.local(c, e.At, e.Height)
	var r *cargoRun
	if len(series) > 1 && series[0] == index {
		r = m.districtRun(c, start, series)
		if r != nil {
			e.Series = series
		}
	} else {
		r = m.visitRun(c, start)
	}
	if r == nil {
		return "地形或设备占用航道 · 请手动飞行"
	}
	e.run, e.Vista, e.Circuit, e.Auto, e.Target = r, index, 1, true, area
	e.TourLeft = int(math.Ceil(r.path[len(r.path)-1].length))
	e.say(m.Name + " · 8 暂停 · X 接管")
	return ""
}

// The first 31 waypoints end outside the opening after the return pass.
// The rest of the path is only used at the end of a district tour.
const visitThrough = 31

func (m *monumentFrame) waypoints(c *descentChart, start axis3) ([]axis3, int) {
	pad := c.Sites[(m.Index-1)/3]
	_, level, _ := c.floor(pad.At)
	end := m.local(c, pad.At, level+footHeight+86)
	height, bank := 0., 1.
	if c.Terrain == 4 && m.Kind == 2 {
		height = 290
	}
	if c.seed(4970+m.Index) < .5 {
		bank = -1
	}
	// Low outbound weave, climb around the full span, roll into a
	// descending reverse pass, then follow the surveyed bearing home.
	controls := []axis3{
		start, {0, 223 + height*.6, 3080}, {-142, 255 + height, 2010}, {-87, 297 + height, 1200},
		{65, 368 + height, 358}, {126, 395 + height, -316}, {-41, 420 + height, -1128},
		{-136, 449 + height, -1890}, {45, 572 + height*.74, -2540},
		{892, 817 + height*.4, -3070}, {2010, 1105, -2824}, {2750, 1417, -1757},
		{2920, 1640, -115}, {2670, 1845, 1340}, {1884, 2056, 2485}, {607, 2252, 2907},
		{-831, 2180, 2876}, {-2230, 1913, 2117}, {-2910, 1630, 786}, {-2950, 1364, -657},
		{-2410, 1149, -2197}, {-1411, 942, -2943}, {-515, 763 + height*.5, -2902},
		{62, 557 + height*.74, -2327}, {108, 448 + height, -1584}, {-51, 389 + height, -790},
		{-142, 334 + height, 82}, {11, 316 + height, 945}, {145, 311 + height, 1884},
		{130, 298 + height*.5, 2577}, {0, 278, 3547}, {0, 352, 5268}, end,
	}
	// Set the high pass against the skyline instead of looking down
	// through the floor of the cockpit at the shorter machines.
	peak := 0.
	for _, p := range m.Parts {
		peak = max(peak, p.Center[1]+p.extent.y)
	}
	rim := airLimit(peak*.57-2252, 1150)
	for i := 1; i < len(controls)-1; i++ {
		if i >= 9 && i <= 22 {
			w := min(1., float64(min(i-8, 23-i))/5)
			controls[i].y += w * rim
		}
		controls[i].x *= bank
	}
	// A-01 has a separate 9.3 km ring. Leave through the open slot on
	// the apron side before banking towards a berth on the flank. Use
	// the same slot on the reverse leg, including flights from orbit.
	added := 0
	if (m.Index-1)/3 == 0 && c.terminal() != nil {
		f := c.terminal()
		exit := func(x, h, z float64) axis3 {
			at, level := f.world(c, axis3{x, h, z})
			return m.local(c, at, level)
		}
		side := 0.
		if m.Index == 1 {
			side = 1
		} else if m.Index == 2 {
			side = -1
		}
		gap := exit(side*336, 314, 1790)
		outer := exit(side*1210, 506, 3140)
		if start.sub(end).length() < 1200 {
			controls = append([]axis3{start, gap, outer}, controls[1:]...)
			added = 2
		}
		controls = append(controls[:len(controls)-1], outer, gap, end)
	}
	return controls, added
}

func visitLeg(i int) int {
	switch {
	case i < 2:
		return 1
	case i < 5:
		return 2
	case i < 8:
		return 3
	case i < 13:
		return 4
	case i < 20:
		return 5
	case i < 24:
		return 6
	case i < 29:
		return 7
	default:
		return 8
	}
}

func (m *monumentFrame) visitRun(c *descentChart, start axis3) *cargoRun {
	controls, added := m.waypoints(c, start)
	r := m.course(c, controls, func(i int) (int, int) { return visitLeg(i - added), m.Index })
	if r != nil {
		r.anchor = m.Index
	}
	return r
}
