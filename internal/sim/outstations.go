package sim

import (
	"fmt"
	"math/bits"
)

const (
	fullRecovery = 22 * 3600
	quietSpan    = 25 * 3600
)

type fieldStrength struct {
	Drift     int64  `json:"drift,omitempty"` // time at which interference decays fully
	Influence [4]int `json:"influence"`       // in percent
}

type monitorSite struct {
	Linked  int64 `json:"linked,omitempty"`
	Last    int64 `json:"last,omitempty"`
	Seconds int   `json:"seconds,omitempty"`
	Wave    int   `json:"wave,omitempty"`
	Retired int   `json:"retired,omitempty"` // casualties in the current wave
	Ready   int64 `json:"ready,omitempty"`
}

type fieldAccess struct {
	Full  int64 `json:"full,omitempty"`
	Fixed int64 `json:"fixed,omitempty"`
	Site  int64 `json:"site,omitempty"`
}

func (a fieldAccess) valid() bool {
	return a.Full >= 0 && a.Full <= 1<<52 && a.Fixed >= 0 && a.Fixed <= a.Full && a.Site >= 0 && a.Site <= 1<<52 && (a.Site == 0) == (a.Fixed == 0)
}

func (x *stead) broadcast() bool {
	switch x.model().Role {
	case "assay", "ear", "radio":
		return true
	}
	return false
}
func (x *stead) faction() int {
	switch x.model().Role {
	case "ear":
		return x.Item - 5008
	case "radio":
		return x.Item - 5037
	}
	return -1
}
func (x *stead) analysisTime() int {
	if x.Item == 5001 {
		return 960
	}
	return 600
}
func (x *stead) thresholds() []int {
	switch x.Item {
	case 5001:
		return []int{60, 245, 440, 630, 816}
	case 5000:
		return []int{39, 169, 326, 514}
	default:
		return []int{71, 287, 513}
	}
}
func (x *stead) pressure(wave int) []int {
	if x.faction() >= 0 {
		return [][]int{{1, 1}, {2, 1}, {1, 3, 2}}[wave-1]
	}
	return [][]int{{1, 1, 2}, {2, 3, 1}, {2, 2, 1}, {4, 3}, {4, 2, 3, 1}}[wave-1]
}
func (x *stead) waiting() bool {
	return x.Field.Wave > 0 && bits.OnesCount(uint(x.Field.Retired)) != len(x.pressure(x.Field.Wave))
}
func (x *stead) validField() bool {
	d := x.Field
	if d == (monitorSite{}) {
		return true
	}
	if !x.broadcast() || x.Realm >= SectorCount || d.Linked < x.Finish || d.Linked > x.MaxAge || d.Last < d.Linked || d.Last > x.MaxAge || d.Seconds < 0 || d.Seconds > x.analysisTime() || d.Wave < 0 || d.Wave > len(x.thresholds()) || d.Retired < 0 || d.Ready < 0 {
		return false
	}
	if d.Wave == 0 {
		return d.Retired == 0 && d.Seconds < x.thresholds()[0] && d.Ready == 0
	}
	if d.Retired >= (1<<len(x.pressure(d.Wave))) || d.Seconds < x.thresholds()[d.Wave-1] || d.Wave < len(x.thresholds()) && d.Seconds >= x.thresholds()[d.Wave] {
		return false
	}
	if d.Ready == 0 {
		return d.Seconds < x.analysisTime()
	}
	return d.Ready == d.Last && d.Seconds == x.analysisTime() && !x.waiting() && x.faction() < 0
}
func (x *stead) prize() stockpile {
	n := 5
	if x.Item == 5001 {
		n = 8
	}
	return stockpile{7076: 2 * n, 7077: n * 2, 7079: n}
}
func (t *workTx) planBroadcast(x *stead) string {
	p, h, r, q, now := t.p, t.h, t.req, t.q, t.now
	if x.model().Role != "assay" || !x.built(now) || !x.inRange(t.z, p, 2.5) {
		return "请接近已上线的远场分析台至 2,500 m"
	}
	if x.Owner != p.ID {
		return "仅限部署者"
	}
	if r.Action == "yardSample" {
		if x.Field.Ready == 0 || x.Field.Ready+120 <= now {
			return "分析未完成或独占窗口已结束"
		}
		q.Label = "回收分析台研究样品"
		q.Cargo = x.prize()
		t.apply = func(_ *holding) {
			h.dismissPost(x)
			t.z.removePost(x.ID)
		}
		return ""
	}
	if x.Field.Linked != 0 {
		return "此分析台已连接"
	}
	if p.inCapsule() || p.Active != 7 && !beaconPilot(p.Active) && codex.Hulls[p.Active].Tubes == 0 {
		return "请换乘无畏舰、航母、超级航母或泰坦"
	}
	if p.Law.pending(now) || p.run != nil || p.practice != nil || p.launch != nil || p.Manifest != 0 || p.bound != 0 || p.SlingMS != 0 {
		return "请结束当前限制状态"
	}
	if p.Action != "idle" || p.velocity.length() > .001 {
		return "请先让舰船停稳"
	}
	cost, noise := int64(fullRecovery/3), int64(quietSpan/12)
	if x.Item == 5001 {
		cost = fullRecovery / 4
		noise = quietSpan / 16
	}
	c := h.Airwaves[x.Realm]
	if max(now, c.Drift)+noise > now+quietSpan {
		return "本星系信号干扰过高"
	}
	if max(now, p.RelayKey.Full)+cost > now+fullRecovery {
		return "个人密钥储备不足"
	}
	if now+240+int64(x.analysisTime()) >= x.MaxAge {
		return "分析台剩余寿命不足"
	}
	a := x.clone()
	q.Label = "连接远场分析台"
	q.Warning = fmt.Sprintf("连接 4 分钟，再保持限制 60 秒。其间禁止移动、跃迁、隐身和系留，防御提高 10%%。需累计 %d 分钟无干扰扫描。", x.analysisTime()/60)
	t.apply = func(_ *holding) {
		if h.Airwaves == nil {
			h.Airwaves = make(map[int]fieldStrength)
		}
		c.Drift = max(now, c.Drift) + noise
		h.Airwaves[x.Realm] = c
		p.RelayKey = fieldAccess{Full: max(now, p.RelayKey.Full) + cost, Fixed: now + 300, Site: x.ID}
		p.rest()
		p.dirty()
		a.Field = monitorSite{Linked: now + 240, Last: now + 240}
		h.publishYard(a)
	}
	return ""
}
func (p *pilot) fastening(now int64) bool { return p.RelayKey.Fixed > now }
func (p *pilot) fixedBlocks(op string, now int64) bool {
	if !p.fastening(now) {
		return false
	}
	switch op {
	case "attack", "stop", "lock", "unlock", "battery", "systemCycle", "activate", "air", "holdFire", "cease", "repair", "cycle", "workshop", "contact", "guild", "safety":
		return false
	default:
		p.notice("远场连接中 · 舰船暂时固定")
		return true
	}
}
func (t *workTx) postRange(x *stead) string {
	if t.z.field != nil || farAddress(x.Way) && farKind(x.Way) != outerPlanet || t.z.space.raid != nil {
		return "请在行星或无矿带、无遭遇的常规航区建立信标"
	}
	if x.faction() >= 0 && (x.security() <= 0 || x.security() >= .5) {
		return "文明争夺限常规低安区"
	}
	for _, other := range t.h.Yards {
		if other.Realm != x.Realm || other.expired(t.now) || other.received(t.now) {
			continue
		}
		if other.broadcast() && other.Way == x.Way {
			return "此航区已有远场信号源"
		}
		if x.faction() < 0 && (other.fixed() || other.starbase() || other.regional()) {
			d := other.dot().sub(x.dot()).length()
			if d < 10000 || other.starbase() && d < 30000 {
				return "请与卫星塔间隔 30,000 km、与主建筑间隔 10,000 km"
			}
		}
	}
	x.Policy = "public"
	return ""
}
func (h *clearingHouse) alterFront(x *stead) {
	if h.Airwaves == nil {
		h.Airwaves = make(map[int]fieldStrength)
	}
	a := h.Airwaves[x.Realm]
	i := x.faction()
	if x.model().Role == "radio" {
		a.Influence[i] = min(100, a.Influence[i]+1)
	} else {
		a.Influence[i^1] = max(0, a.Influence[i^1]-1)
	}
	h.Airwaves[x.Realm] = a
}
func (h *clearingHouse) advantage(p *pilot) int {
	if p.Registry == nil {
		return 0
	}
	f := p.Registry.Culture - 1
	a := h.Airwaves[p.sector].Influence
	return max(0, a[f]-a[f^1])
}

// The schedule, the retired unit mask and the sole right of retrieval are
// persistent. A sleeping grid can advance only up to its next unresolved
// wave. Re-entering can never skip it or create a second bounty.
func (z *sector) runPost(h *clearingHouse, x *stead, now int64) bool {
	d := x.Field
	if d.Linked == 0 || d.Linked > now {
		return true
	}
	if d.Ready > 0 {
		if d.Ready+120 <= now {
			if h.Safety == nil {
				h.Safety = map[int64]safetyLot{}
			}
			id := h.next()
			h.Safety[id] = safetyLot{ID: id, Owner: x.Owner, Realm: x.Realm, Way: x.Way, Title: x.Title + " · 研究样品", Drop: d.Ready + 120, Sealed: x.prize(), Free: true}
			h.dismissPost(x)
			z.removePost(x.ID)
			z.announce("分析台独占结束 · 研究品可由现场驾驶员回收")
			return false
		}
		return true
	}
	if z.space.raid != nil && z.space.raid.Post != x.ID {
		return true
	}
	if !x.waiting() && d.Last < now {
		target := x.analysisTime()
		if d.Wave < len(x.thresholds()) {
			target = x.thresholds()[d.Wave]
		}
		n := min(int(now-d.Last), target-d.Seconds)
		d.Seconds += n
		d.Last = now
		if d.Seconds == x.analysisTime() {
			if x.faction() >= 0 {
				h.alterFront(x)
				h.dismissPost(x)
				z.removePost(x.ID)
				z.announce(x.Title + " · 信号任务完成，星系影响已更新")
				return false
			}
			d.Ready = now
			z.announce("远场分析完成 · 部署者有 2 分钟回收样品")
		} else if d.Seconds == target {
			d.Wave++
			d.Retired = 0
		}
		x = x.clone()
		x.Field = d
		// Mere elapsed time must not invalidate unrelated signed withdrawal
		// previews. Only issue a new revision when the prize becomes available.
		if d.Ready != 0 {
			h.publishYard(x)
		} else {
			h.Yards[x.ID] = x
		}
	}
	if x.waiting() && z.space.raid == nil {
		a := z.posts[x.ID]
		if a == nil {
			return true
		}
		l, scale := 1, 100
		if x.faction() < 0 {
			l, scale = 2, 165
		}
		if x.Item == 5001 {
			l, scale = 3, 195
		}
		r := &encounter{raidState: raidState{ID: a.ID, Name: x.Title, Post: x.ID, Level: l, Wave: d.Wave, Time: max(1, int(x.MaxAge-now)*5)}, scale: scale, ends: x.MaxAge, source: &site{Entity: a.Entity}, credit: map[string]int{}, restored: map[string]int{}}
		z.space.raid = r
		z.deployWatchGroup(r, x)
	}
	return true
}
func (z *sector) deployWatchGroup(r *encounter, x *stead) {
	list := x.pressure(r.Wave)
	r.Size = len(list)
	r.ward = &wardGroup{flavor: wardAutomata}
	if x.faction() >= 0 || x.Item == 5001 {
		r.ward = nil
	}
	for i, variant := range list {
		if x.Field.Retired&(1<<i) != 0 {
			r.units = append(r.units, &npc{})
			continue
		}
		name := [...]string{"", "异频游隼", "铜锈蚁群", "寄生织者", "巡回母巢"}[variant]
		if x.faction() >= 0 {
			name = schools.Cultures[x.faction()^1].Name + " · " + [...]string{"", "巡弋者", "干涉舰", "修复舰"}[variant]
		}
		role := "raider"
		if variant == 4 {
			role = "warden"
			r.pulseTimer = 38
		}
		hp := [...]int{0, 70, 112, 60, 180}[variant] * r.scale / 100
		e := Entity{ID: fmt.Sprintf("relay-%x-%d-%d", x.ID, r.Wave, i), Name: name, Kind: role, Variant: variant, HP: hp, MaxHP: hp, Shield: hp / 5, X: z.clamp(r.source.X + []float64{6, -6, 1, 3}[i]), Y: z.clamp(r.source.Y + []float64{3, 4, -7, -4}[i]), Z: r.source.Z}
		unit := &npc{Entity: e, home: e, cooldown: 12}
		r.units = append(r.units, unit)
		z.objects[e.ID] = &unit.Entity
		r.Remaining++
	}
	z.announce(fmt.Sprintf("%s · 敌群 %d / %d，计时暂停", r.Name, r.Wave, len(x.thresholds())))
}
func (z *sector) retireWatch(r *encounter, p *pilot, e *Entity) {
	h, now := &z.world.hub, z.world.now()
	h.Lock()
	defer h.Unlock()
	x := h.Yards[r.Post]
	if x == nil || x.expired(now) || x.Field.Wave != r.Wave {
		return
	}
	for i, u := range r.units {
		if e != &u.Entity || x.Field.Retired&(1<<i) != 0 {
			continue
		}
		x = x.clone()
		x.Field.Retired |= 1 << i
		x.Field.Last = now
		h.Yards[x.ID] = x
		z.antenna = x.reading()
		if p != nil {
			pay := min(maxBalance-p.Credits, 100*r.Level*(e.Variant+1)*(100+h.advantage(p))/100)
			p.Credits += pay
			p.write(now, "远场协防", pay)
		}
		if !x.waiting() {
			z.space.raid = nil
			z.announce("干扰解除 · 现场分析恢复")
		}
		return
	}
}
func (z *sector) leavePost(id int64) {
	if r := z.space.raid; r != nil && r.Post == id {
		for _, a := range r.units {
			if a.HP > 0 {
				delete(z.objects, a.ID)
			}
		}
		z.space.raid = nil
	}
}
func (z *sector) forceBack(r *encounter, a *npc) {
	actor := z.posts[r.Post]
	if actor == nil || actor.Immortal {
		return
	}
	a.Action, a.Target = "attack", actor.ID
	_, close := z.follow(a, &actor.Entity, npcDrive(1, 1720), 4)
	if close && a.cooldown == 0 && z.energize(&a.Entity, 2) {
		z.damagePost(nil, &actor.Entity, 24*r.Level, &a.Entity, "pulse")
		a.cooldown = 7
	}
}

// One compact readout per grid; no operator ID or private signal reserve.
type postProgress struct {
	ID      int64 `json:"id"`
	Model   int   `json:"model"`
	Linked  int64 `json:"linked,omitempty"`
	Ready   int64 `json:"ready,omitempty"`
	Wave    int   `json:"wave"`
	Waves   int   `json:"waves"`
	Halt    bool  `json:"halt,omitempty"`
	Seconds int   `json:"seconds"`
	Goal    int   `json:"goal"`
	Fast    int64 `json:"fast,omitempty"`
}

func (x *stead) reading() postProgress {
	d := x.Field
	return postProgress{ID: x.ID, Model: x.Item, Linked: d.Linked, Ready: d.Ready, Wave: d.Wave, Waves: len(x.thresholds()), Halt: x.waiting(), Seconds: d.Seconds, Goal: x.analysisTime()}
}
func (z *sector) postLive(p *pilot, now int64) postProgress {
	if p.Docked || p.crossing() {
		return postProgress{}
	}
	m := z.antenna
	if p.fastening(now) {
		m.Fast = p.RelayKey.Fixed
	}
	return m
}
