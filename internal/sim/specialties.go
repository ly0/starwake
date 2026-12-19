package sim

import (
	"fmt"
	"math"
	"slices"
)

const (
	studyScale     = 120 // count 1/120 SP so a secondary point earns one unit/second
	startCreditsSP = 5000
	academyLimit   = 150
)

// One item per level, queued prerequisites may precede the dependent entry.
type faculty struct {
	Ward     int                `json:"ward,omitempty"`
	Reassign int64              `json:"reassign,omitempty"`
	Last     int64              `json:"last"`
	Bank     int                `json:"bank"`
	Paused   bool               `json:"paused,omitempty"`
	Injected [subjectCount]bool `json:"injected"`
	Points   [subjectCount]int  `json:"points"`
	Queue    preflight          `json:"queue,omitempty"`
	Implants [10]int            `json:"implants"`
	Doses    []activeDose       `json:"doses,omitempty"`
	Clones   []bodyDouble       `json:"clones,omitempty"`
	Cooldown int64              `json:"cooldown,omitempty"`
	Serial   int                `json:"serial,omitempty"`
}
type activeDose struct {
	Item    int                `json:"item"`
	Until   int64              `json:"until"`
	Adverse map[string]float64 `json:"adverse,omitempty"`
}
type bodyDouble struct {
	Mobile   string  `json:"mobile,omitempty"`
	Vessel   int     `json:"vessel,omitempty"`
	ID       int     `json:"id"`
	Port     int     `json:"port"`
	Site     int64   `json:"site,omitempty"`
	Implants [10]int `json:"implants"`
}

func (a *faculty) copy() *faculty {
	if a == nil {
		return nil
	}
	out := *a
	out.Queue = slices.Clone(a.Queue)
	out.Doses = slices.Clone(a.Doses) // penalty maps become immutable at roll time
	out.Clones = slices.Clone(a.Clones)
	return &out
}
func (a *faculty) active() bool {
	return a != nil && (len(a.Doses) > 0 || len(a.Queue) > 0 && !a.Paused)
}
func validateImplants(x [10]int) bool {
	for i, k := range x {
		if k == 0 {
			continue
		}
		v := product(k)
		if v == nil || v.Branch != "implant" || v.Slot != i+1 {
			return false
		}
	}
	return true
}
func (a *faculty) valid() bool {
	if a == nil {
		return true
	}
	if a.Ward < 0 || a.Ward > 0 && !validPort(a.Ward-1) || a.Reassign < 0 || a.Reassign > 1<<52 {
		return false
	}
	if a.Last <= 0 || a.Last > 1<<52 || a.Bank < 0 || a.Bank > 100_000_000 || a.Cooldown < 0 || a.Cooldown > 1<<52 || a.Serial < 0 || a.Serial > 1<<30 || len(a.Queue) > academyLimit || len(a.Clones) > 10 || !validateImplants(a.Implants) {
		return false
	}
	levels := [subjectCount]int{}
	for i, v := range a.Points {
		c := harbors.Courses[i]
		if c.Bridge != 0 {
			if v != 0 || a.Injected[i] {
				return false
			}
			continue
		}
		if v < courseThreshold(i, c.Initial) || v > courseThreshold(i, 5) || !a.Injected[i] && v != 0 {
			return false
		}
		levels[i] = courseLevel(i, v)
	}
	for _, s := range a.Queue {
		i := s[0]
		if i < 0 || i >= subjectCount || !a.Injected[i] || s[1] > 5 || levels[i]+1 != s[1] {
			return false
		}
		for _, need := range harbors.Courses[i].Need {
			if harbors.Courses[need[0]].Bridge == 0 && levels[need[0]] < need[1] {
				return false
			}
		}
		levels[i]++
	}
	var slots [66]bool
	for _, d := range a.Doses {
		v := product(d.Item)
		if v == nil || v.Branch != "dose" && v.Branch != "accelerator" || slots[v.Slot] || d.Until <= a.Last || d.Until > 1<<52 {
			return false
		}
		slots[v.Slot] = true
		for k, n := range d.Adverse {
			if n <= 0 || n > v.Risk[k] {
				return false
			}
		}
	}
	ids := map[int]bool{}
	for _, clone := range a.Clones {
		if !clone.validMobile() || clone.ID < 1 || clone.ID > a.Serial || ids[clone.ID] || !validPort(clone.Port) || clone.Site < 0 || clone.Site > 1<<52 || !validateImplants(clone.Implants) {
			return false
		}
		ids[clone.ID] = true
	}
	return true
}
func courseThreshold(i, n int) int {
	if n == 0 {
		return 0
	}
	return int(math.Ceil(250*float64(harbors.Courses[i].Factor)*math.Exp2(2.5*float64(n-1)))) * studyScale
}
func courseLevel(i, v int) int {
	n := 0
	for n < 5 && v >= courseThreshold(i, n+1) {
		n++
	}
	return n
}
func newFaculty(now int64) *faculty {
	a := &faculty{Last: now, Bank: startCreditsSP}
	for i, c := range harbors.Courses {
		if c.Initial > 0 {
			a.Points[i] = courseThreshold(i, c.Initial)
			a.Injected[i] = true
		}
	}
	return a
}
func (p *pilot) subject(i int) int {
	if i < 0 || i >= subjectCount {
		return 0
	}
	c := harbors.Courses[i]
	if c.Bridge > 0 {
		return p.Ranks[c.Bridge-1]
	}
	if p.Institute == nil {
		return c.Initial
	}
	return courseLevel(i, p.Institute.Points[i])
}
func (p *pilot) unmet(req preflight) string {
	for _, s := range req {
		if p.subject(s[0]) < s[1] {
			return fmt.Sprintf("需要%s %s，当前 %s", harbors.Courses[s[0]].Name, skillRoman[s[1]], skillRoman[p.subject(s[0])])
		}
	}
	return ""
}
func (p *pilot) academyCopy(now int64) *faculty {
	if p.Institute == nil {
		return newFaculty(now)
	}
	a := p.Institute.copy()
	a.Last = max(now, a.Last)
	return a
}
func (a *faculty) attributes(when int64) [5]int {
	// Charisma, intelligence, memory, perception, willpower.
	attributes := [5]int{19, 20, 20, 20, 20}
	add := func(k int) {
		if k == 0 {
			return
		}
		v := product(k)
		for i, s := range [...]string{"charm", "logic", "recall", "sense", "resolve"} {
			attributes[i] += v.n(s)
		}
	}
	if a != nil {
		for _, i := range a.Implants {
			add(i)
		}
		for _, d := range a.Doses {
			if d.Until > when {
				add(d.Item)
			}
		}
	}
	return attributes
}
func (a *faculty) rate(index int, at int64) int {
	c := harbors.Courses[index]
	attr := a.attributes(at)
	return 2*attr[c.Primary] + attr[c.Secondary]
}
func (a *faculty) clock(index int, level int, v int, start int64) (int64, int) {
	cursor := start
	left := courseThreshold(index, level) - v
	for left > 0 {
		rate := a.rate(index, cursor)
		seconds := int64((left + rate - 1) / rate)
		for _, d := range a.Doses {
			if d.Until > cursor && d.Until < cursor+seconds {
				seconds = d.Until - cursor
			}
		}
		cursor += seconds
		left -= int(seconds) * rate
	}
	return cursor, -left
}

// A long disconnect costs O(number of queued levels × active temporary
// bonuses), never O(seconds offline). A dose cannot act beyond its own end.
func (p *pilot) academicTime(now int64) {
	a := p.Institute
	if !a.active() || now <= a.Last {
		return
	}
	cursor := a.Last
	changed := false
	for len(a.Queue) > 0 && !a.Paused && cursor < now {
		i, target := a.Queue[0][0], a.Queue[0][1]
		rate := a.rate(i, cursor)
		need := courseThreshold(i, target) - a.Points[i]
		elapsed := min(now-cursor, int64((need+rate-1)/rate))
		for _, d := range a.Doses {
			if d.Until > cursor && d.Until < cursor+elapsed {
				elapsed = d.Until - cursor
			}
		}
		cursor += elapsed
		a.Points[i] += min(need, int(elapsed)*rate)
		if a.Points[i] >= courseThreshold(i, target) {
			a.Queue = slices.Delete(a.Queue, 0, 1)
			p.notice(fmt.Sprintf("进阶课程完成 · %s %s", harbors.Courses[i].Name, skillRoman[target]))
			changed = true
		}
	}
	for i := len(a.Doses) - 1; i >= 0; i-- {
		if d := a.Doses[i]; d.Until <= now {
			p.notice("增效已结束 · " + product(d.Item).Name)
			a.Doses = slices.Delete(a.Doses, i, i+1)
			changed = true
		}
	}
	a.Last = now
	if changed {
		p.syncImplants()
	}
	// Training fractions are saved with active studies. Avoid a 1 Hz full
	// client redraw for each intermediate point.
	if changed || p.Revision == 0 {
		p.dirty()
	}
}
func (p *pilot) academicPage(now int64) any {
	a := p.Institute
	if a == nil {
		a = newFaculty(now)
	}
	ends := make([]int64, len(a.Queue))
	v := a.Points
	when := max(now, a.Last)
	for j, s := range a.Queue {
		i := s[0]
		when, _ = a.clock(i, s[1], v[i], when)
		ends[j] = when
		v[i] = courseThreshold(i, s[1])
	}
	return map[string]any{"file": a, "ends": ends, "attributes": a.attributes(now), "effects": p.mind, "registry": p.Registry}
}
func (p *pilot) installFaculty(a *faculty) {
	p.Institute = a
	p.syncImplants()
	if p.Docked {
		p.restore()
	}
}
func (t *workTx) schoolPlan() string {
	p, r, q, v := t.p, t.req, t.q, t.item
	a := p.academyCopy(t.now)
	i := r.Course
	if i < 0 || i >= subjectCount {
		return "课程编号无效"
	}
	c := harbors.Courses[i]
	t.apply = func(_ *holding) { p.installFaculty(a) }
	switch r.Action {
	case "ward":
		return t.setWard(a)
	case "inject":
		if c.Bridge != 0 || v == nil || v.ID != c.Item {
			return "请选中对应课程的技能书"
		}
		if a.Injected[i] {
			return "已经注入该课程"
		}
		if !p.Docked {
			q.Cargo = stockpile{v.ID: -1}
		} else {
			q.Changes = stockpile{v.ID: -1}
		}
		a.Injected[i] = true
		q.Label = "已注入 · " + c.Name
	case "train", "award":
		if c.Bridge != 0 {
			return "这门基础课使用舰长技能队列"
		}
		if !a.Injected[i] {
			return "请先获取并注入技能书"
		}
		levels := t.view.Ranks
		if r.Action == "train" {
			if len(a.Queue) >= academyLimit {
				return "队列已有 150 项训练"
			}
			for _, lesson := range a.Queue {
				levels[lesson[0]] = lesson[1]
			}
		}
		if levels[i] >= 5 {
			return "已达最高等级，或该级已在队列中"
		}
		next := levels[i] + 1
		if r.Slot != next {
			return "技能等级变化，请重新选择"
		}
		for _, prereq := range c.Need {
			if levels[prereq[0]] < prereq[1] {
				return p.unmet(c.Need)
			}
		}
		if r.Action == "award" {
			if slices.ContainsFunc(a.Queue, func(s [2]int) bool { return s[0] == i }) {
				return "请先移除该课程的排队等级"
			}
			cost := (courseThreshold(i, next) - a.Points[i] + studyScale - 1) / studyScale
			if cost > a.Bank {
				return fmt.Sprintf("尚缺 %d 点未分配技能点", cost-a.Bank)
			}
			a.Bank -= cost
			a.Points[i] = courseThreshold(i, next)
			q.Label = fmt.Sprintf("分配 %d SP · %s %s", cost, c.Name, skillRoman[next])
			q.Scale = cost
		} else {
			a.Queue = append(a.Queue, [2]int{i, next})
			a.Paused = false
			q.Label = "加入进阶训练 · " + c.Name + " " + skillRoman[next]
		}
	case "pause", "study":
		if len(a.Queue) == 0 {
			return "训练队列为空"
		}
		a.Paused = r.Action == "pause"
		q.Label = "恢复进阶训练"
		if a.Paused {
			q.Label = "暂停进阶训练，保留已学进度"
		}
	case "remove":
		if r.Node < 0 || r.Node >= len(a.Queue) || a.Queue[r.Node] != [2]int{i, r.Slot} {
			return "排队项目已变更"
		}
		a.Queue = slices.Delete(a.Queue, r.Node, r.Node+1)
		if !a.valid() {
			return "有后续等级或前置依赖，请先移除依赖项"
		}
		q.Label = "已从队列移除 · " + c.Name + " " + skillRoman[r.Slot]
	default:
		return t.neuralPlan(a)
	}
	return ""
}
