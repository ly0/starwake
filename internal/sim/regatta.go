package sim

import (
	"fmt"
	"math"
	"slices"
)

// A line is a circle around an actual server installation, in grid km.
// Every course starts at a port. No route is prescribed between marks.
// A reception 12 km outside the correct gate is a valid finish.
const (
	raceRadius  = 12.5
	raceLimit   = 600 * (1000 / TickMS)
	maxLapMarks = 4
	raceLeaders = 10
)

type control struct {
	System int `json:"id"`
	Orbit  int `json:"orbit"`
}
type circuit struct {
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Gold        int       `json:"gold"`
	Silver      int       `json:"silver"`
	Prize       int       `json:"prize"`
	Path        []control `json:"path"`
}

// Positions and indices are persistent. Append new events without
// reassigning published IDs. Time limits in the catalogue are seconds.
// Times include full acceleration and braking on every leg. Leave
// the starter a small margin for issuing each order. Existing splits
// and payouts remain intact when the drive model changes.
var circuits = [...]circuit{
	{"栈桥试翼", "离开岚港，从第三颗行星飞向信风门。收帆时留在曙光。", 24, 32, 1600, []control{{0, 0}, {0, 34}}},
	{"晨星折线", "风筝座的两条高安航路。找对入境门，就能省下一次横穿星系。", 68, 90, 4800, []control{{0, 0}, {80, 32}}},
	{"月港绕标", "掠过第三行星的卫星，依次绕过第六行星和星系外缘的星门，最后返回岚港。", 94, 126, 6400, []control{{0, 0}, {0, 18}, {0, 34}, {0, 35}, {0, 0}}},
	{"雁归长途", "穿过三处接收门，依次经过同星座、跨星座和跨星域的航道，最后在雁归收帆。", 138, 186, 11000, []control{{0, 0}, {16, 28}, {1421, 35}, {13, 40}, {13, 0}}},
	{"双泽通邮", "在首府间找到更快的投递路线。计时持续到双泽自由港外。", 184, 240, 12800, []control{{0, 0}, {110, 0}}},
	{"归港逆风", "从晨星湾中心港出发，选择更快的星门返回曙光。", 62, 82, 4200, []control{{80, 0}, {0, 0}}},
	{"信风大回环", "横穿信风星系。先到通向北极滨的星门，折回曙光门，再回到港口。", 95, 128, 7100, []control{{16, 0}, {16, 31}, {16, 28}, {16, 0}}},
	{"月影冲线", "从凝霜冰库出发，越过阴影，前往流云墓园门。", 26, 35, 2800, []control{{647, 22}, {647, 37}}},
	{"孤灯双门", "沿第四行星高轨，从避风塘门飞到松针洲门，折返中心港。全程留在孤灯之冠，抵近两门即可。", 56, 75, 3600, []control{{160, 0}, {160, 19}, {160, 20}, {160, 0}}},
}

type raceTime struct {
	Course    int `json:"course"`
	Class     int `json:"hull"`
	Elapsed   int `json:"ticks"`
	Jumps     int `json:"jumps"`
	Transfers int `json:"folds"`
	// Store whole heliocentric kilometres separately from interstellar
	// micro-light-years. A jump never contributes to the AU total.
	KM      int64            `json:"km"`
	MicroLY int64            `json:"uly"`
	Split   [maxLapMarks]int `json:"split"`
}
type raceRun struct {
	raceTime
	Stage    string `json:"stage"`
	Start    uint64 `json:"start"`
	Count    int    `json:"count"`
	Previous int    `json:"previous"`
	Improved bool   `json:"improved,omitempty"`
	Earned   int    `json:"earned,omitempty"`
	Note     string `json:"note,omitempty"`
}
type raceEntry struct {
	Owner string `json:"player"`
	raceTime
}
type podium map[int][]raceEntry

func validCourse(i int) bool { return i >= 0 && i < len(circuits) }

func (t raceTime) valid() bool {
	if !validCourse(t.Course) || t.Class < 0 || t.Class >= vehicleCount || t.Elapsed <= 0 || t.Elapsed > raceLimit ||
		t.Transfers < 1 || t.Transfers > t.Elapsed/16 || t.Jumps < 0 || t.Jumps > t.Elapsed || t.KM <= 0 || t.KM > int64(t.Transfers)*400*149597871 || t.MicroLY < 0 || t.MicroLY > int64(t.Jumps)*100000000 || ((t.Jumps == 0) != (t.MicroLY == 0)) {
		return false
	}
	last := 0
	for i, tick := range t.Split {
		if i >= len(circuits[t.Course].Path)-1 {
			if tick != 0 {
				return false
			}
			continue
		}
		if tick <= last || tick > t.Elapsed {
			return false
		}
		last = tick
	}
	return last == t.Elapsed
}
func (c *career) validRaces() bool {
	if len(c.Times) > len(circuits) {
		return false
	}
	for id, t := range c.Times {
		if t.Course != id || !t.valid() {
			return false
		}
	}
	return true
}
func (p podium) valid(known map[string]string) bool {
	if len(p) > len(circuits) {
		return false
	}
	for i, row := range p {
		if !validCourse(i) || len(row) > raceLeaders {
			return false
		}
		for n, m := range row {
			if known[m.Owner] == "" || m.Course != i || !m.valid() || n > 0 && row[n-1].Elapsed > m.Elapsed {
				return false
			}
			for _, prev := range row[:n] {
				if prev.Owner == m.Owner {
					return false
				}
			}
		}
	}
	return true
}
func (t raceTime) value() int {
	if t.Elapsed <= 0 {
		return 0
	}
	c := circuits[t.Course]
	if t.Elapsed*TickMS <= 1000*c.Gold {
		return c.Prize
	}
	if t.Elapsed*TickMS <= 1000*c.Silver {
		return c.Prize * 3 / 4
	}
	return c.Prize / 2
}
func (w *World) postTime(owner string, t raceTime) {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	if h.Podium == nil {
		h.Podium = make(podium)
	}
	row := h.Podium[t.Course]
	// Replace a row atomically. A captured world may still encode the old slice.
	better := make([]raceEntry, 0, raceLeaders+1)
	for _, m := range row {
		if m.Owner != owner {
			better = append(better, m)
		} else if m.Elapsed <= t.Elapsed {
			return
		}
	}
	index := 0
	for index < len(better) && better[index].Elapsed <= t.Elapsed {
		index++
	}
	better = slices.Insert(better, index, raceEntry{owner, t})
	h.Podium[t.Course] = better[:min(len(better), raceLeaders)]
}

type raceListing struct {
	Name string `json:"name"`
	Mine bool   `json:"mine,omitempty"`
	raceTime
}

func (w *World) raceBoard(p *pilot, now int64) any {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	var records [len(circuits)][]raceListing
	for id, row := range h.Podium {
		for _, m := range row {
			records[id] = append(records[id], raceListing{h.names[m.Owner], p.ID == m.Owner, m.raceTime})
		}
	}
	return map[string]any{"type": "regatta", "time": now, "courses": circuits, "leaders": records, "radius": raceRadius, "limit": raceLimit, "ms": TickMS}
}

func (z *sector) atMark(p *pilot, c control) bool {
	if z.info.ID != c.System || z.info.Orbit != c.Orbit {
		return false
	}
	target := &z.port
	if z.gate.Kind == "gate" {
		target = &z.gate
	} else if target.Kind != "station" {
		return false
	}
	return distance(&p.ship, target) <= raceRadius+1e-6
}
func (p *pilot) racing() bool {
	return p.run != nil && (p.run.Stage == "waiting" || p.run.Stage == "flying")
}
func (p *pilot) retire(note string) {
	if !p.racing() {
		return
	}
	p.run.Stage = "retired"
	p.run.Note = note
	p.notice("折光杯 · " + note)
	p.dirty()
}
func (z *sector) raceCommand(p *pilot, c Command) bool {
	switch c.Op {
	case "cancelTrial":
		if p.run != nil && c.Value == p.run.Course {
			if p.racing() {
				p.notice("已退出折光杯，航行指令保持不变")
			}
			p.run = nil
			p.dirty()
		}
	case "joinTrial":
		switch {
		case !validCourse(c.Value):
			p.notice("赛事不存在")
		case p.inHarbourTrial():
			p.notice("请先结束港外试航")
		case p.racing():
			p.notice("已有计时航程，请先结束当前航程")
		case p.Action != "idle" && !p.Docked:
			p.notice("请在起点停船后报名")
		case !z.atMark(p, circuits[c.Value].Path[0]):
			p.notice("请先到起点停靠信标 12.5 km 以内")
		default:
			p.run = &raceRun{raceTime: raceTime{Course: c.Value, Class: p.Class}, Stage: "waiting", Previous: p.Times[c.Value].Elapsed}
			p.dirty()
			p.notice("折光杯 · " + circuits[c.Value].Name + "，首次折航开始计时")
		}
	default:
		return false
	}
	return true
}

// This runs under the pilot's grid lock at the same cadence as flight.
// Queueing, chart reading and undocking do not consume time. Once the
// first alignment begins, cancelled commands do not pause the clock.
func (z *sector) trialTick(p *pilot, frame uint64) {
	r := p.run
	if r.Stage == "waiting" {
		if !z.atMark(p, circuits[r.Course].Path[0]) {
			p.retire("离开起点，报名已取消")
			return
		}
		if p.Action != "spool" {
			return
		}
		r.Start, r.Stage, r.Class = frame, "flying", p.Class
		p.dirty()
	}
	if r.Stage != "flying" {
		return
	}
	if r.Elapsed >= raceLimit {
		p.retire("超过十分钟时限")
		return
	}
	r.Elapsed++
}
func (z *sector) trialArrival(p *pilot, from *sector) {
	r := p.run
	if r == nil || r.Stage != "flying" {
		return
	}
	if z.info.ID != from.info.ID {
		a, b := &geo.Stars[from.info.ID], &geo.Stars[z.info.ID]
		r.MicroLY += int64(math.Round(1e6 * geo.LYPerUnit * math.Hypot(math.Hypot(a.X-b.X, a.Y-b.Y), a.Z-b.Z)))
		r.Jumps++
	} else {
		r.Transfers++
		r.KM += int64(math.Round(orbitAU(z.info.ID, from.info.Orbit, z.info.Orbit) * kmAU))
	}
	p.dirty()
	z.checkLine(p)
}

// Check again on local manoeuvres. A drop at 23 km must still close the
// distance. A system transition only counts at the correct receiving end.
func (z *sector) checkLine(p *pilot) {
	r := p.run
	if r.Stage != "flying" || p.Docked || p.crossing() || p.Action == "slip" {
		return
	}
	event := circuits[r.Course]
	if !z.atMark(p, event.Path[1+r.Count]) {
		return
	}
	r.Split[r.Count] = r.Elapsed
	r.Count++
	if r.Count+1 < len(event.Path) {
		p.notice(fmt.Sprintf("折光杯 · %d/%d　%.1f 秒", r.Count, len(event.Path)-1, float64(r.Elapsed)*TickMS/1000))
		p.dirty()
		return
	}
	if !r.valid() {
		p.retire("计时记录不完整")
		return
	}
	previous := p.Times[r.Course]
	r.Stage = "finished"
	r.Improved = previous.Elapsed == 0 || r.Elapsed < previous.Elapsed
	if r.Improved {
		reward := r.value() - previous.value()
		if p.Credits > maxBalance-reward {
			r.Improved = false
			r.Note = "余额不足以接收奖金，本轮仅计时"
		} else {
			if p.Times == nil {
				p.Times = map[int]raceTime{}
			}
			p.Times[r.Course] = r.raceTime
			z.world.postTime(p.ID, r.raceTime)
			if reward > 0 {
				r.Earned = reward
				p.Credits += reward
				p.write(z.world.now(), "折光杯 · "+event.Name, reward)
			}
		}
	}
	p.notice(fmt.Sprintf("折光杯 · %s　%.1f 秒完赛", event.Name, float64(r.Elapsed)*TickMS/1000))
	p.dirty()
}
