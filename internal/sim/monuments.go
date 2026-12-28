package sim

import (
	"fmt"
	"math"
)

// The survey is geography. Districts only store work actually commissioned
// by an operator. A save from before the survey needs no population pass.
const (
	monumentBuild = 180
	monumentRefit = 90
	monumentPrice = 41400
	refitPrice    = 13800
)

var monumentNames = [8][3]string{
	0: {"潮汐泵闸", "深海蒸馏塔", "海流发电坞"},
	2: {"熔河铸造桥", "地幔裂解堆", "地热冷却塔"},
	3: {"冰芯钻井架", "升华冷凝廊", "极光聚能门"},
	4: {"斗轮采掘场", "质量投射阵列", "恒星聚能阵列"},
	5: {"风沙分选机", "日冕聚光场", "螺旋风电塔"},
	7: {"林冠培育穹顶", "云雨收集翼", "层林生物电站"},
}

type monumentJob struct {
	Kind    int   `json:"kind"` // 1 haulage, 2 storage, 3 power
	Started int64 `json:"started"`
	Ready   int64 `json:"ready"`
}

type monumentPlan struct {
	// Base relief for the district map. The full flight chart (including
	// nearby traffic and detailed river profiles) is not part of a quote.
	Seed    uint32          `json:"seed"`
	Radius  float64         `json:"radius"`
	Samples [5]fieldPoint   `json:"samples"`
	Designs [3]string       `json:"designs"`
	Rates   [2]int          `json:"rates"`
	Wait    [2]int          `json:"wait"`
	Plots   [9]monumentPlot `json:"plots"`
}

type monumentPlot struct {
	At       globePoint   `json:"at"`
	Azimuth  float64      `json:"azimuth"`
	Distance float64      `json:"distance"`
	Ruin     int          `json:"ruin,omitempty"`
	Station  int64        `json:"station,omitempty"`
	Job      *monumentJob `json:"job,omitempty"`
}

func (c *descentChart) ruin(i int) int {
	key := 4810 + (i/3)*3
	if c.seed(key) >= .4 || int(3*c.seed(key+1)) != i%3 {
		return 0
	}
	return [...]int{1, 3, 2}[int(3*c.seed(key+2))]
}

func (c *descentChart) monumentPlot(i int) monumentPlot {
	area, node := i/3, i%3
	site := c.Sites[area].At
	_, track := site.fix(c.Samples[area].At, c.Radius)
	// Keep both the straight-in approach and the cargo terminal's stays
	// clear. Each district has three diverging corridors, open at both ends.
	az := track + [...]float64{1.28, -1.44, 2.32}[node] + .31*(c.seed(4830+i)-.5)
	if area == 0 {
		// The freight collar occupies the north half of the local
		// approach. Keep the active plots on the open apron side, even
		// before a corporation builds the terminal.
		az = track + [...]float64{2.11, -2.11, math.Pi}[node] + .25*(c.seed(4830+i)-.5)
	}
	dist := [...]float64{10400, 11900, 15400}[node] + 1800*c.seed(4850+i)
	at := site.offsetMeters(math.Sin(az)*dist, math.Cos(az)*dist, c.Radius)
	return monumentPlot{At: at, Azimuth: az, Distance: dist, Ruin: c.ruin(i)}
}

func (d *planetDistrict) monumentSurvey(c *descentChart) monumentPlan {
	p := monumentPlan{Seed: c.Seed, Radius: c.Radius, Samples: c.Samples, Designs: monumentNames[c.Terrain], Rates: [2]int{monumentPrice, refitPrice}, Wait: [2]int{monumentBuild, monumentRefit}}
	for i := range p.Plots {
		p.Plots[i] = c.monumentPlot(i)
	}
	for k := range d.count() {
		area, s, m := d.lot(k)
		if m == nil {
			continue
		}
		for j, job := range m.Projects {
			if job.Kind > 0 {
				plot := &p.Plots[area*3+j]
				plot.Job, plot.Station = &job, s.ID
			}
		}
	}
	return p
}

// Shared strips cannot sell the same tract twice, even across annexes.
// IDs and times live with the line and follow the normal title handover.
func (d *planetDistrict) validMonuments(c *descentChart) bool {
	var used [9]bool
	for k := range d.count() {
		area, _, m := d.lot(k)
		if m == nil {
			continue
		}
		if area < 0 || area >= 3 {
			return false
		}
		for j, p := range m.Projects {
			if p == (monumentJob{}) {
				continue
			}
			i := area*3 + j
			span := int64(monumentBuild)
			if old := c.ruin(i); old != 0 {
				if p.Kind != old {
					return false
				}
				span = monumentRefit
			}
			if used[i] || p.Kind < 1 || p.Kind > 3 || m.First <= 0 || p.Started < m.First || p.Started > m.Last+shiftTick-1 ||
				p.Ready != p.Started+span || p.Ready > 1<<52 {
				return false
			}
			for k, q := range m.Projects {
				if k != j && q.Kind != 0 && q.Started <= p.Started && q.Ready > p.Started {
					return false
				}
			}
			used[i] = true
		}
	}
	return true
}

func (t *workTx) monumentOrder() string {
	h, r, q := t.h, t.req, t.q
	realm, planet, i := r.Sector, r.Planet, r.Slot
	if h.SurveySchool || !stationWorld(realm, planet) || i < 0 || r.Node < 0 || r.Node >= 3 || r.Count < 1 || r.Count > 3 {
		return "请选择勘察区、地块和巨构图纸"
	}
	prev := h.district(realm, planet)
	if prev == nil || i >= prev.count() {
		return "需要先建设军团登陆站"
	}
	d := *prev
	area, s, line := d.lot(i)
	if why := t.workAuthority(s, h.planetAnchor(realm, planet), realm); why != "" {
		return why
	}
	if s.ID != r.Ticket || d.Revision >= 1<<30 {
		return "站点登记已变化，请重新核对"
	}
	owner := h.Network.Charters[s.Corporation]
	if h.otherSovereign(owner, realm) {
		return "该星系由其他阵营持有主权"
	}
	if line == nil {
		return "请先铺设产线并产出首批成品"
	}
	b, _ := bodyAt(realm, planet)
	c := airChart(b)
	v := line.spec(realm, planet, siteGrid(c.Sites[area]))
	m, v := line.flowAt(v, t.now)
	if m.First <= 0 || !m.powered(v) {
		return "请先投产，保持本站产线供电运行"
	}
	plot := d.monumentSurvey(c).Plots[area*3+r.Node]
	if plot.Job != nil {
		return "地块已立项，请选择另一处"
	}
	for _, job := range m.Projects {
		if job.Ready > t.now {
			return "本站施工队尚未完工"
		}
	}
	label, span, cost := "新建", monumentBuild, monumentPrice
	if plot.Ruin != 0 {
		if r.Mode != "restore" || plot.Ruin != r.Count {
			return "此处只能复原已勘定的遗迹"
		}
		label, span, cost = "复工", monumentRefit, refitPrice
	} else if r.Mode != "build" {
		return "此处没有可复工的遗迹"
	}
	m.Projects[r.Node] = monumentJob{Kind: r.Count, Started: t.now, Ready: t.now + int64(span)}
	q.Scale, q.Service, q.Charge = d.Revision, s.Corporation, cost
	q.Label = fmt.Sprintf("%s · %c-0%d / %02d · %s%s", c.Name, 'A'+area, area+1, r.Node+1, label, monumentNames[c.Terrain][r.Count-1])
	benefit := [...]string{"本站每班运力 +8", "本站成品仓上限 +60", "本站供电 +4 MW"}[r.Count-1]
	q.Warning = fmt.Sprintf("距站 %.1f km，工期 %d 秒，交付后%s。由你出资，归%s，随地表资产移交。选址后无法迁移。", plot.Distance/1000, span, benefit, owner.Name)
	t.apply = func(_ *holding) {
		d.modify(i, s, &m)
		h.publishDistrict(&d)
		owner.note(t.now, t.p.sector, t.p.ship.Name+" · "+q.Label, 0)
	}
	return ""
}

func (p monumentJob) enhance(v *flowSpec) {
	if p.Kind == 1 {
		v.Haul += 8
	}
	if p.Kind == 2 {
		v.StoreLimit += 60
	}
	if p.Kind == 3 {
		v.Power += 4
	}
}
