package sim

import (
	"fmt"
	"math"
	"slices"
)

const (
	lunarHour     = 3000 // units of 10 cubic metres per hour
	lunarRelease  = 3 * 3600
	lunarLifetime = 2 * refineryDay
	miningDays    = 90
	firstLivery   = 10
)

type lunarRig struct {
	Boost  int `json:"boost"` // basis points
	Delay  int `json:"delay"`
	Life   int `json:"life"`
	Spread int `json:"spread"`
}
type lunarPull struct {
	Gear   lunarRig `json:"gear"`
	Units  int      `json:"units"`
	Paused int64    `json:"paused,omitempty"`
}
type lunarBed struct {
	Ore   int `json:"ore"`
	Total int `json:"total"`
	Left  int `json:"left"`
}
type lunarBelt struct {
	Open   int64      `json:"open"`
	Close  int64      `json:"close"`
	Spread int        `json:"spread"`
	Blue   bool       `json:"blue,omitempty"`
	Beds   []lunarBed `json:"beds"`
}
type lunarEntry struct {
	Day   int64  `json:"day"`
	Who   string `json:"who"`
	Ore   int    `json:"ore"`
	Units int    `json:"units"`
}
type lunarOperation struct {
	Pull *lunarPull   `json:"pull,omitempty"`
	Belt *lunarBelt   `json:"belt,omitempty"`
	Logs []lunarEntry `json:"logs,omitempty"`
}

func (f *lunarOperation) copy() *lunarOperation {
	if f == nil {
		return nil
	}
	r := *f
	if f.Pull != nil {
		v := *f.Pull
		r.Pull = &v
	}
	if f.Belt != nil {
		v := *f.Belt
		v.Beds = slices.Clone(f.Belt.Beds)
		r.Belt = &v
	}
	r.Logs = slices.Clone(f.Logs)
	return &r
}
func (x *stead) extraction() *lunarOperation {
	if x.Lunar == nil {
		x.Lunar = &lunarOperation{}
	}
	return x.Lunar
}
func (x *stead) rigSet() lunarRig {
	gear := lunarRig{Delay: lunarRelease, Life: lunarLifetime, Spread: 100}
	for _, p := range x.Parts {
		a := product(p.Item)
		if !p.On || a == nil || a.Role != "lunar" || a.Slot != 5 {
			continue
		}
		gear.Boost += int(math.Round(100 * a.Stats["rockYield"]))
		gear.Delay += lunarRelease * a.n("crackTime") / 100
		gear.Life += lunarLifetime * a.n("beltSpan") / 100
		gear.Spread += a.n("spreadCut")
	}
	return gear
}
func (g lunarRig) units(sec int64) int {
	return int(sec * lunarHour * int64(10000+g.Boost) / (3600 * 10000))
}
func (x *stead) planMoon(seconds int64) {
	g := x.rigSet()
	x.extraction().Pull = &lunarPull{Gear: g, Units: g.units(seconds)}
}
func (x *stead) moonJob(t *workTx) string {
	q, r, now := t.q, t.req, t.now
	if !x.refinery() || moonWay(x.Realm, x.Planet, x.satellite()) < 0 {
		return "没有可用的牵引锚点"
	}
	if r.Action == "yardAbandon" {
		if x.Cultivation == 0 {
			return "没有可取消的牵引计划"
		}
		x.extraction().Pull = nil
		x.Picked = 0
		x.Cultivation = 0
		q.Label = "取消月岩牵引"
		q.Warning = "已牵引的月岩将丢失，已支付费用不退。"
		return ""
	}
	if !x.service("drill", now) {
		return "需要已供能的月岩开采服务"
	}
	switch r.Action {
	case "yardMine":
		if x.Cultivation != 0 {
			return "已有月岩牵引计划"
		}
		if r.Days < 6 || r.Days > 56 || r.Slot < 0 || r.Slot > 23 || r.Node < 0 || r.Node > 59 {
			return "请在 6 至 56 天之间选择牵引时长"
		}
		seconds := int64(r.Days*refineryDay + r.Slot*3600 + r.Node*60)
		if seconds > 56*refineryDay {
			return "牵引时间最长为 56 天"
		}
		x.Picked = now
		x.Cultivation = now + seconds
		x.planMoon(seconds)
		q.Charge = int((seconds + 143) / 144)
		q.Wait = int(seconds)
		q.Label = "开始月岩牵引"
		q.Warning = fmt.Sprintf("预计牵引 %d m³ 月岩。到期须碎裂并派出舰船采集。", x.Lunar.Pull.Units*10)
	case "yardCut":
		if x.Cultivation == 0 || now < x.Cultivation || x.Lunar == nil || x.Lunar.Pull == nil || x.Lunar.Pull.Paused != 0 {
			return "月岩还没有准备好"
		}
		units := x.Lunar.Pull.Units
		x.fractureMoon(now)
		q.Label = "碎裂月岩"
		q.Warning = fmt.Sprintf("释放 %d m³ 可采集月矿，所有到场舰船都能开采。", units*10)
	default:
		return "未知月岩计划"
	}
	return ""
}
func (x *stead) pauseMoon(at int64) {
	if x.Lunar == nil || x.Lunar.Pull == nil {
		return
	}
	f := x.Lunar.Pull
	if x.Reinforced > at || !x.has("drill", at) {
		if f.Paused == 0 {
			f.Paused = at
		}
	} else if f.Paused > 0 {
		delay := max(int64(0), at-f.Paused)
		x.Cultivation += delay
		x.Picked += delay
		f.Paused = 0
	}
}

// Split integer shares by cumulative endpoint. No independent rounding
// error, even in a four-component ore field with two qualities of each.
func (x *stead) fractureMoon(now int64) {
	f := x.Lunar.Pull
	key := int(riftMix(int(x.ID), int(x.Cultivation)))
	// The geological compositions and exceptional strike chance are
	// Starwake-specific. Previewing a quote cannot reroll the field.
	belt := &lunarBelt{Open: now, Close: now + int64(f.Gear.Life), Spread: f.Gear.Spread, Blue: riftMix(key, 869)%20 == 0}
	push := func(ore, n int) {
		if n > 0 {
			belt.Beds = append(belt.Beds, lunarBed{ore, n, n})
		}
	}
	parts, allocated := 0, 0
	for i, m := range lunarComposition(x.Realm, x.Planet, x.satellite()) {
		parts += m.Parts
		target := f.Units * parts / 10000
		n := target - allocated
		allocated = target
		if belt.Blue {
			push(m.Ore+2, n)
			continue
		}
		rich := (12 + int(riftMix(key, 100+i)%24)) * n / 100
		push(m.Ore, n-rich)
		push(m.Ore+1, rich)
	}
	x.Lunar.Belt = belt
	x.Lunar.Pull = nil
	x.Picked = 0
	x.Cultivation = 0
}

func (x *stead) moonDue(now int64) bool {
	if !x.refinery() {
		return false
	}
	f := x.Lunar
	if x.Cultivation > 0 && (f == nil || f.Pull == nil) {
		return true
	}
	if f == nil {
		return false
	}
	if f.Pull != nil {
		if f.Pull.Paused != 0 {
			if x.Reinforced <= now && x.has("drill", now) {
				return true
			}
		} else if now >= x.Cultivation+int64(f.Pull.Gear.Delay) {
			return true
		}
	}
	return f.Belt != nil && now >= f.Belt.Close || len(f.Logs) > 0 && f.Logs[0].Day <= now/refineryDay-miningDays
}
func (x *stead) settleMoon(now int64) {
	if !x.refinery() {
		return
	}
	// Import an outstanding traction order written before minerals had a
	// physical belt. Its owner, elapsed interval and original due date survive.
	if x.Cultivation > 0 && (x.Lunar == nil || x.Lunar.Pull == nil) {
		x.planMoon(max(int64(0), x.Cultivation-x.Picked))
		x.pauseMoon(now)
	}
	f := x.Lunar
	if f == nil {
		return
	}
	if f.Pull != nil {
		if f.Pull.Paused != 0 && now >= x.Reinforced && x.has("drill", now) {
			stamp := now
			if x.Reinforced >= f.Pull.Paused {
				stamp = x.Reinforced
			}
			x.pauseMoon(stamp)
		}
		if f.Pull.Paused == 0 {
			due := x.Cultivation + int64(f.Pull.Gear.Delay)
			if now >= due {
				x.fractureMoon(due)
			}
		}
	}
	if f.Belt != nil && now >= f.Belt.Close {
		f.Belt = nil
	}
	for len(f.Logs) > 0 && f.Logs[0].Day <= now/refineryDay-miningDays {
		f.Logs = f.Logs[1:]
	}
}
func (f *lunarOperation) record(now int64, who string, ore, amount int) {
	if amount <= 0 {
		return
	}
	day := now / refineryDay
	for i := len(f.Logs) - 1; i >= 0 && f.Logs[i].Day == day; i-- {
		line := &f.Logs[i]
		if line.Who == who && line.Ore == ore {
			line.Units += amount
			return
		}
	}
	f.Logs = append(f.Logs, lunarEntry{day, who, ore, amount})
}
func (x *stead) soundMoon(known map[string]string) bool {
	f := x.Lunar
	if f == nil {
		return true
	}
	if !x.refinery() || moonWay(x.Realm, x.Planet, x.satellite()) < 0 {
		return false
	}
	if (f.Pull == nil) != (x.Cultivation == 0) {
		return false
	}
	if a := f.Pull; a != nil {
		if a.Paused < 0 || a.Paused > 1<<52 || a.Paused != 0 && a.Paused < x.Picked || x.Picked < 1 || x.Cultivation-x.Picked < 6*refineryDay || x.Cultivation-x.Picked > 56*refineryDay {
			return false
		}
		g := a.Gear
		if g.Boost < 0 || g.Boost > 240 || g.Delay < lunarRelease || g.Delay > lunarRelease*124/100 || g.Life < lunarLifetime || g.Life > lunarLifetime*2 || g.Spread < 76 || g.Spread > 100 || a.Units != g.units(x.Cultivation-x.Picked) {
			return false
		}
	}
	if b := f.Belt; b != nil {
		if b.Open < 1 || b.Close > 1<<52 || b.Close-b.Open < lunarLifetime || b.Close-b.Open > lunarLifetime*2 || b.Spread < 76 || b.Spread > 100 || len(b.Beds) < 1 || len(b.Beds) > 8 {
			return false
		}
		sum := 0
		for _, v := range b.Beds {
			if v.Ore < lunarFeed || v.Ore >= lunarPress || v.Left < 0 || v.Total < 1 || v.Left > v.Total || v.Total > maxDeposit || (v.Ore-lunarFeed)%3 == 2 != b.Blue {
				return false
			}
			sum += v.Total
		}
		if sum > 56*24*lunarHour*1024/1000 {
			return false
		}
	}
	for j, r := range f.Logs {
		if r.Day < 0 || r.Day > 1<<52/refineryDay || j > 0 && r.Day < f.Logs[j-1].Day || known[r.Who] == "" || r.Units < 1 || r.Units > maxDeposit || r.Ore < lunarFeed || r.Ore >= lunarPress {
			return false
		}
	}
	return true
}

type lunarTable struct {
	Rig     lunarRig          `json:"rig"`
	Surveys []lunarFraction   `json:"surveys,omitempty"`
	Cycle   *lunarPull        `json:"cycle,omitempty"`
	Belt    *lunarBelt        `json:"belt,omitempty"`
	Logs    []lunarEntry      `json:"logs,omitempty"`
	Pilots  map[string]string `json:"pilots,omitempty"`
	Count   int               `json:"count,omitempty"`
	Page    int               `json:"page,omitempty"`
}

func (x *stead) moonInfo(t *workTx, private bool) *lunarTable {
	r := &lunarTable{}
	if private {
		r.Rig = x.rigSet()
		if x.built(t.now) {
			r.Surveys = lunarComposition(x.Realm, x.Planet, x.satellite())
		}
	}
	if x.Lunar == nil {
		return r
	}
	r.Cycle = x.Lunar.Pull
	r.Belt = x.Lunar.Belt
	if !private {
		return r
	}
	// Same 90-day UTC retention as the simulation. Slice the reverse index
	// before serialisation to bound traffic even on a crowded public belt.
	r.Count = len(x.Lunar.Logs)
	if r.Count > 0 {
		r.Page = max(0, min(t.req.Link, (r.Count-1)/40))
		r.Pilots = map[string]string{}
		end := r.Count - r.Page*40
		for i := end - 1; i >= max(0, end-40); i-- {
			row := x.Lunar.Logs[i]
			r.Logs = append(r.Logs, row)
			r.Pilots[row.Who] = t.h.names[row.Who]
		}
	}
	return r
}
