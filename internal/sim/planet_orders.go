package sim

import (
	"fmt"
	"math"
	"slices"
)

func (t *workTx) surveyRange(id int) bool {
	if farKind(t.z.info.Orbit) == abyss {
		return false
	}
	if id == t.z.realm() {
		return true
	}
	if !validSector(id) || t.z.realm() >= SectorCount {
		return false
	}
	a, b := &geo.Stars[t.p.sector], &geo.Stars[id]
	d := math.Hypot(math.Hypot(a.X-b.X, a.Y-b.Y), a.Z-b.Z) * geo.LYPerUnit
	return d <= [...]float64{0, 1, 3, 5, 7, 9}[t.p.subject(58)]
}
func (t *workTx) mapPlanet() {
	r, p, v := t.req, t.p, t.view
	if !planetOK(r.Sector, r.Planet) || r.Sector >= SectorCount && r.Sector != t.z.realm() && t.a.fieldAt(r.Sector, r.Planet) == nil && t.a.bondAt(r.Sector, r.Planet) == nil {
		r.Sector, r.Planet = t.z.realm(), 1
	}
	id, no := r.Sector, r.Planet
	c := t.a.fieldAt(id, no)
	var history []changeOfTitle
	if t.a != nil {
		history = t.a.Cessions
	}
	var estate int64
	if r.Profile > 0 {
		d := t.h.district(id, no)
		var index int
		c, index = t.projectEstate(d, r.Profile)
		if index >= 0 {
			estate = r.Profile
		}
	}
	kind := climate(id, no)
	resources := landMaterials(id, no)
	can := t.surveyRange(id) && kind != 9
	next := 0
	detail := make([]int, 0, 32*20)
	raw := resources[0]
	if r.Z != 0 && slices.Contains(resources[:], r.Z) {
		raw = r.Z
	} else if slices.Contains(resources[:], v.Item) {
		raw = v.Item
	}
	if can {
		skill := p.subject(56) + p.subject(57)
		for y := 0; y < 20; y++ {
			for x := 0; x < 32; x++ {
				score := terrain(id, no, raw, (float64(x)+.5)*10000/32, (float64(y)+.5)*500)
				quant := 8 + skill*5
				detail = append(detail, int(math.Round(score*float64(quant)))*100/quant)
			}
		}
	}
	var usage plantBalance
	if c != nil {
		usage, _ = c.budget()
		if c.Level < 5 {
			next = centerCost[c.Level+1]
		}
	}
	center := matchCenter(kind)
	public := t.taxPolicy(id, no)
	v.Pages["planet"] = map[string]any{
		"district": t.districtRead(id, no, raw), "bonds": t.a.bondIndex(), "cessions": history, "estate": estate,
		"sector": id, "planet": no, "climate": kind, "center": center, "resources": resources, "raw": raw, "field": detail,
		"radius": outerRadius(id, no), "worlds": outerSystem(id), "here": t.z.realm(), "way": mainLane(id, no), "name": realmName(id), "flux": planetFlux(id, no), "rack": p.Truss, "broken": shattered(id), "survey": can, "colony": c, "capacity": 1 + p.subject(55), "next": next, "usage": usage, "works": landWorks, "lands": t.a.farms(), "office": public,
	}
}
func matchCenter(kind int) int {
	for _, k := range byBranch["center"] {
		if product(k).n("world") == kind {
			return k
		}
	}
	return 0
}
func (c *colony) erase(id int) {
	c.Pins = slices.DeleteFunc(c.Pins, func(f installationPin) bool { return f.ID == id })
	c.Links = slices.DeleteFunc(c.Links, func(l surfaceLink) bool { return l.A == id || l.B == id })
	c.Routes = slices.DeleteFunc(c.Routes, func(l surfaceLine) bool { return slices.Contains(l.Path, id) })
}
func (c *colony) route(from, to int) []int {
	if from == to || c.pin(from) == nil || c.pin(to) == nil {
		return nil
	}
	seen := map[int]bool{from: true}
	paths := [][]int{{from}}
	for i := 0; i < len(paths); i++ {
		path := paths[i]
		if len(path) > 6 {
			continue
		}
		end := path[len(path)-1]
		for _, l := range c.Links {
			if l.A != end && l.B != end {
				continue
			}
			other := l.A
			if l.A == end {
				other = l.B
			}
			if seen[other] {
				continue
			}
			seen[other] = true
			p := append(slices.Clone(path), other)
			if other == to {
				return p
			}
			paths = append(paths, p)
		}
	}
	return nil
}
func (c *colony) program(f *installationPin, raw, hours int, heads []surfacePoint, now int64) string {
	resources := landMaterials(c.Sector, c.Planet)
	if !slices.Contains(resources[:], raw) || len(heads) < 1 || len(heads) > 10 || hours < 1 || hours > 336 {
		return "请选择本行星上的原料、1–10 个采集头和 1–336 小时的方案"
	}
	for _, x := range heads {
		if !x.valid() || c.dist(f.Point, x) > 2500 {
			return "采集头必须处于控制范围内"
		}
	}
	f.Item, f.Started, f.Step = raw, now, worksCycle(hours)
	run := hours * 3600 / f.Step * f.Step
	f.Next = now + int64(f.Step)
	f.End = now + int64(run)
	f.Heads = heads
	f.Rate = c.output(f)
	// Preserve valid routes on a restart, and remove invalid products.
	c.Routes = slices.DeleteFunc(c.Routes, func(r surfaceLine) bool { return r.Path[0] == f.ID && r.Item != raw })
	for i, r := range c.Routes {
		if r.Path[0] == f.ID {
			c.Routes[i].Units = f.Rate
		}
	}
	return ""
}
func (c *colony) autoHeads(f *installationPin, n int) []surfacePoint {
	var out []surfacePoint
	for j := 0; j < n; j++ {
		angle := 2 * math.Pi * float64(j) / float64(n)
		span := float64(0)
		if n > 1 {
			span = float64(250 + n*40)
		}
		out = append(out, surfacePoint{clamp(f.Point[0]+int(math.Cos(angle)*span), 0, 10000), clamp(f.Point[1]+int(math.Sin(angle)*span), 0, 10000)})
	}
	return out
}
func (t *workTx) colonyPlan() string {
	p, r, v, q := t.p, t.req, t.item, t.q
	id, no := r.Sector, r.Planet
	if !planetOK(id, no) {
		return "未知的行星"
	}
	if climate(id, no) == 9 {
		return "破碎行星没有可用地表"
	}
	if farKind(t.z.info.Orbit) == abyss {
		return "深渊内无法操作行星设施"
	}
	if !t.h.landOpen(id, no, t.now) && !orbitalPickup(r.Action) && r.Action != "piRemove" {
		return "请先由军团在行星部署并启用登陆站"
	}
	old := t.a.fieldAt(id, no)
	c := old.copy()
	d := t.h.district(id, no)
	g := t.h.Network.member(p.ID)
	index := -1
	if d != nil {
		if d.Revision >= 1<<30 {
			return "行星登记已满"
		}
		q.Registry = d.Revision
	}
	if r.Profile != 0 {
		if r.Action == "piStart" || r.Action == "piRemove" {
			return "管理接管园区时不能新建或注销殖民地"
		}
		c, index = t.projectEstate(d, r.Profile)
		if c == nil || index < 0 {
			return "该园区不再由本军团持有"
		}
		if why := t.districtRank(g, id); why != "" {
			return why
		}
		q.Service = g.ID
	}
	if c == nil && orbitalPickup(r.Action) && t.a.bondAt(id, no) != nil {
		return t.collectBond()
	}
	if c == nil && r.Action != "piStart" {
		return "尚未安装指挥中心"
	}
	if c != nil && c.Serial >= 1<<30 {
		return "设施流水已满"
	}
	var f *installationPin
	if c != nil {
		f = c.pin(r.Node)
	}
	t.apply = func(a *holding) { a.putLand(old, c) }
	if index >= 0 {
		t.apply = t.estateCommit(*d, index, c)
	}
	point := surfacePoint{r.X, r.Y}
	switch r.Action {
	case "piStart":
		if !t.h.canSettle(d, g) {
			return "行星所有军团未向你开放新建站许可"
		}
		if old != nil {
			return "每颗行星只能部署一座指挥中心"
		}
		if len(t.a.farms()) >= 1+p.subject(55) {
			return "殖民地已满，请研习跨行星统筹"
		}
		if !point.valid() || id != t.z.realm() {
			return "请到目标星系内选择地表位置"
		}
		if schoolSpace(id) {
			return "归航学区不允许建设个人殖民地"
		}
		if v == nil || v.ID != matchCenter(climate(id, no)) {
			return "该指挥中心与行星环境不符"
		}
		if p.Docked {
			q.Changes = stockpile{v.ID: -1}
			q.Charge = 250
			q.Warning = "委托本星系驳船运送 1,000 m³ 指挥中心，含运输费 250 CR"
		} else {
			if !t.overPlanet(id, no) || p.crossing() || p.Action == "slip" || p.Action == "spool" {
				return "请到达该行星轨道或停靠当地空间站"
			}
			if p.Active == 5 && p.Truss[v.ID] > 0 {
				q.Bulk = stockpile{v.ID: -1}
			} else {
				q.Cargo = stockpile{v.ID: -1}
			}
		}
		c = t.a.orbitCopy(id, no)
		c.Serial = max(c.Serial, 1)
		c.Pins = []installationPin{{ID: 1, Kind: "center", Point: point}}
		t.apply = func(a *holding) { a.putBond(id, no, nil, nil); a.putLand(nil, c) }
		q.Label = "建立殖民地 · " + outerName(id, no)
		if d != nil {
			q.Warning += " 行星被申领或易主时，全部个人设施、产线和地面库存转归占领军团。私人海关仓和舰船仍归你所有。"
		}
	case "piRemove":
		q.Label = "收回殖民许可"
		q.Warning = "指挥中心、全部设施、地表及轨道库存将永久销毁"
		if stationWorld(id, no) && !t.h.SurveySchool {
			q.Warning = "指挥中心、全部设施和地表库存将永久销毁。私人海关寄存和未到期的轨道发射箱保留。"
			t.apply = func(a *holding) {
				a.putLand(old, nil)
				a.putBond(id, no, old.Office, old.Launches)
			}
		}
		c = nil
		return ""
	case "piUpgrade":
		if c.Level >= 5 || p.subject(54) <= c.Level {
			return "需要更高的指挥中心扩容等级，最高 V"
		}
		c.Level++
		q.Charge = centerCost[c.Level]
		q.Label = "指挥中心升级至 " + skillRoman[c.Level]
	case "piBuild":
		spec, ok := landWorks[r.Mode]
		if !ok || r.Mode == "center" || !point.valid() || len(c.Pins) >= 95 {
			return "请选择设施和地表位置"
		}
		if r.Mode == "tech" && climate(id, no) > 2 {
			return "高精制造厂仅适用于温带或荒原"
		}
		c.Serial++
		c.Pins = append(c.Pins, installationPin{ID: c.Serial, Point: point, Kind: r.Mode})
		if r.Node != 0 {
			if f == nil {
				return "连线起点不存在"
			}
			c.Links = append(c.Links, surfaceLink{f.ID, c.Serial, 0})
		}
		q.Label = "新建设施 · " + spec.Name
		q.Charge = spec.Price
	case "piPreset":
		if len(c.Pins) != 1 || !t.surveyRange(id) || v == nil || v.Branch != "raw" {
			return "快速铺设适用于仅有指挥中心的空白地块"
		}
		// Deliberately small layout. All pins, heads, power and routing obey
		// the same checks as individually planned construction.
		a := c.Pins[0].Point
		pos := func(dx, dy int) surfacePoint {
			if a[0] > 5000 {
				dx = -dx
			}
			if a[1] > 5000 {
				dy = -dy
			}
			return surfacePoint{a[0] + dx, a[1] + dy}
		}
		idx := c.Serial
		recipe := 0
		for _, x := range harbors.Recipes {
			if x.Need[0][0] == v.ID && product(x.Item).n("level") == 1 {
				recipe = x.Item
				break
			}
		}
		if recipe == 0 {
			return "无匹配工艺"
		}
		c.Serial += 2
		c.Pins = append(c.Pins, installationPin{ID: idx + 1, Point: pos(560, 100), Kind: "ecu"}, installationPin{ID: idx + 2, Point: pos(120, 510), Kind: "basic", Item: recipe})
		if why := c.program(&c.Pins[1], v.ID, max(1, r.Count), c.autoHeads(&c.Pins[1], 2), t.now); why != "" {
			return why
		}
		c.Links = []surfaceLink{{1, idx + 1, 0}, {1, idx + 2, 0}}
		c.Routes = []surfaceLine{{v.ID, []int{idx + 1, 1}, c.Pins[1].Rate}, {v.ID, []int{1, idx + 2}, cookery[recipe].Need[0][1]}, {recipe, []int{idx + 2, 1}, cookery[recipe].Units}}
		q.Charge = landWorks["basic"].Price + landWorks["ecu"].Price
		q.Label = "铺设开采与初加工线 · " + product(recipe).Name
		q.Wait = c.Pins[1].Step
		q.Warning = "安装两台设施、两个采集头、两条链路与三条物流路线。请在指挥中心装满前出口"
	case "piRecycle":
		if f == nil || f.ID == 1 {
			return "请选择指挥中心以外的设施"
		}
		q.Label = "拆除 · " + landWorks[f.Kind].Name
		q.Warning = "拆除将损失此处库存及生产进度，经过此处的路线也会消失"
		c.erase(f.ID)
	case "piExtract":
		if f == nil || f.Kind != "ecu" || v == nil || !t.surveyRange(id) {
			return "请选择测绘范围内的采集控制单元与资源"
		}
		if r.Slot < 1 || r.Slot > 10 {
			return "采集头数量限 1–10"
		}
		heads := c.autoHeads(f, r.Slot)
		if len(r.Path) > 0 {
			if len(r.Path) != 2*r.Slot {
				return "请重新布置采集头"
			}
			for i := range heads {
				heads[i] = surfacePoint{r.Path[2*i], r.Path[2*i+1]}
			}
		}
		if why := c.program(f, v.ID, r.Count, heads, t.now); why != "" {
			return why
		}
		q.Wait = f.Step
		q.Label = fmt.Sprintf("开采 %s · 首周期约 %d 单位", v.Name, f.Rate)
		q.Warning = "新程序替换旧程序。未设置物流路线的产物将丢失"
	case "piRecipe":
		if f == nil || v == nil || !f.recipeFits(v.ID) {
			return "配方与工厂级别不符"
		}
		if f.Item == v.ID {
			return "已采用该配方"
		}
		if len(f.Store) > 0 || f.Next != 0 {
			q.Warning = "替换配方将移除相关路线并放弃未交付的物料"
		}
		f.Item, f.Next, f.Started, f.Store = v.ID, 0, 0, nil
		c.Routes = slices.DeleteFunc(c.Routes, func(r surfaceLine) bool { return r.Path[0] == f.ID || r.Path[len(r.Path)-1] == f.ID })
		q.Label = "设定工艺 · " + v.Name
	case "piLink", "piUnlink", "piWiden":
		if f == nil || c.pin(r.Link) == nil || f.ID == r.Link {
			return "请选择两个不同的设施"
		}
		idx := c.pair(f.ID, r.Link)
		if r.Action == "piLink" {
			if idx >= 0 || len(c.Links) >= 160 {
				return "已存在链路，或链路数量已满"
			}
			c.Links = append(c.Links, surfaceLink{f.ID, r.Link, 0})
			q.Label = "铺设地表链路"
		} else if idx < 0 {
			return "链路已失效"
		} else if r.Action == "piWiden" {
			if c.Links[idx].Level >= 10 {
				return "已达最高容量"
			}
			c.Links[idx].Level++
			q.Label = "升级链路 · 带宽翻倍"
		} else {
			c.Links = slices.Delete(c.Links, idx, idx+1)
			c.Routes = slices.DeleteFunc(c.Routes, func(s surfaceLine) bool {
				for i := 1; i < len(s.Path); i++ {
					if c.pair(s.Path[i-1], s.Path[i]) < 0 {
						return true
					}
				}
				return false
			})
			q.Label = "拆除链路及沿途路线"
		}
	case "piRoute":
		if f == nil || v == nil || v.Role != "product" || len(c.Routes) >= 192 {
			return "请选择物资和物流端点"
		}
		path := c.route(r.Node, r.Link)
		if len(r.Path) > 1 {
			path = slices.Clone(r.Path)
		}
		if len(path) < 2 || path[0] != r.Node || path[len(path)-1] != r.Link {
			return "未找到 6 段以内可用链路"
		}
		c.Routes = append(c.Routes, surfaceLine{v.ID, path, r.Count})
		q.Label = "创建物流 · " + v.Name
	case "piEndRoute":
		if r.Node < 0 || r.Node >= len(c.Routes) {
			return "路线不存在"
		}
		c.Routes = slices.Delete(c.Routes, r.Node, r.Node+1)
		q.Label = "取消物流"
	default:
		if why := t.dispatch(c, f); why != "" {
			return why
		}
	}
	b, why := c.budget()
	if why != "" {
		return why
	}
	q.Scale = b.Grid
	if index >= 0 {
		q.Label = fmt.Sprintf("军团园区 #%d · %s", r.Profile, q.Label)
		q.Warning += " 地表设施及在制品归军团。费用从你的账户支付，进出口使用你的私人海关仓。"
	}
	if t.h.landOpen(id, no, t.now) {
		c.commission(t.now)
	}
	test := holding{Lands: []*colony{c}}
	if index >= 0 {
		// The operator's old launch IDs and a different colony's pin IDs
		// are independent. Never renumber a box that is already in orbit.
		land := *c
		land.Office, land.Launches = nil, nil
		test.Lands[0] = &land
		orbit := holding{}
		orbit.putBond(id, no, c.Office, c.Launches)
		if !orbit.validBonds() {
			return "无法登记轨道货物"
		}
	}
	if !test.landsValid() {
		return "无法保存该地表布局，请调整设施或物流设置"
	}
	return ""
}
