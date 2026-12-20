package sim

import "fmt"

// Ruined memory lattices. Only adjacent exposed cells and their contents
// are serialized. The server owns discovery, corruption, attempts and loot.
const tiles = 36

type cipherTile struct {
	Kind  string `json:"kind"`
	Value int    `json:"value"`
}
type decipher struct {
	Watch                                      *scanSession
	Site                                       int64
	Index                                      int
	Strength, Coherence, Max, Buffer, Revision int
	Slots                                      int
	Level                                      int
	Belt                                       [3]cipherTile
	Mend                                       [3]int
	Scour                                      [tiles]int
	Key                                        int
	Board                                      [tiles]cipherTile
	Revealed                                   [tiles]bool
}
type decodeView struct {
	Index     int               `json:"index"`
	Strength  int               `json:"strength"`
	Coherence int               `json:"coherence"`
	Max       int               `json:"max"`
	Buffer    int               `json:"buffer"`
	Belt      []cipherTile      `json:"belt"`
	Ticks     [3]int            `json:"ticks"`
	Pulse     [tiles]int        `json:"pulse"`
	Counters  [tiles]int        `json:"counters"`
	Blocked   [tiles]bool       `json:"blocked"`
	Revision  int               `json:"rev"`
	Board     [tiles]cipherTile `json:"board"`
}

func (d *decipher) around(i int, fn func(int)) {
	x, y := i%6, i/6
	if y > 0 {
		fn(i - 6)
	}
	if y < 5 {
		fn(i + 6)
	}
	if x > 0 {
		fn(i - 1)
	}
	if x < 5 {
		fn(i + 1)
	}
	if y%2 == 0 && x > 0 {
		if y > 0 {
			fn(i - 7)
		}
		if y < 5 {
			fn(i + 5)
		}
	} else if y%2 != 0 && x < 5 {
		if y > 0 {
			fn(i - 5)
		}
		if y < 5 {
			fn(i + 7)
		}
	}
}

func subsystem(k string) bool {
	return k == "wall" || k == "drain" || k == "restore" || k == "hush"
}
func obstacle(k string) bool  { return k == "core" || subsystem(k) }
func accessory(k string) bool { return k == "lens" || k == "patch" || k == "wave" || k == "guard" }
func (d *decipher) reachability(k int) (bool, bool) {
	adjacent, blocked := false, false
	d.around(k, func(i int) {
		if !d.Revealed[i] {
			return
		}
		t := d.Board[i]
		if t.Kind == "clear" {
			adjacent = true
		}
		if subsystem(t.Kind) && !d.Revealed[k] {
			blocked = true
		}
	})
	return adjacent, blocked
}
func (d *decipher) output() int {
	power := d.Strength
	for i, c := range d.Board {
		if d.Revealed[i] && c.Kind == "hush" {
			power -= 15
		}
	}
	return max(10, power)
}
func (d *decipher) feedback(kind string) int {
	switch kind {
	case "wall":
		return 5 + 5*(d.Level/5)
	case "drain":
		return 20 + 5*(d.Level/3)
	case "restore", "hush":
		return 10 + 5*(d.Level/5)
	case "core":
		return 10 + 5*(d.Level/4)
	}
	return 0
}
func (d *decipher) publicView() *decodeView {
	out := &decodeView{Index: d.Index, Strength: d.output(), Coherence: d.Coherence, Max: d.Max, Buffer: d.Buffer, Revision: d.Revision,
		Belt: append([]cipherTile(nil), d.Belt[:d.Slots]...), Ticks: d.Mend, Pulse: d.Scour}
	for i, t := range d.Board {
		if d.Revealed[i] {
			out.Board[i] = t
			out.Counters[i] = d.feedback(t.Kind)
		} else if edge, blocked := d.reachability(i); edge {
			if blocked {
				out.Blocked[i] = true
			} else {
				out.Board[i].Kind = "edge"
			}
		}
	}
	return out
}

// A breadth-first flood on the actual staggered hexes, not axial distance
// to the core. Empty nodes also sense a nearby resource or sealed capsule.
func (d *decipher) hints() {
	var distance [tiles]int
	var q [tiles]int
	tail := 0
	for i, t := range d.Board {
		if t.Kind == "core" || t.Kind == "sealed" || accessory(t.Kind) {
			q[tail] = i
			tail++
		} else {
			distance[i] = 5
		}
	}
	for k := 0; k < tail; k++ {
		i := q[k]
		d.around(i, func(j int) {
			if distance[j] > distance[i]+1 {
				distance[j] = distance[i] + 1
				q[tail] = j
				tail++
			}
		})
	}
	for i, t := range d.Board {
		if t.Kind == "clear" && (!d.Revealed[i] || t.Value == 0) {
			d.Board[i].Value = max(1, distance[i])
		}
	}
}
func (d *decipher) hurdle(i int, cache bool) cipherTile {
	tier := d.Level
	wall := cipherTile{"wall", 20 + 5*((tier+2)/3)}
	n := riftMix(d.Key, i+631) % 16
	switch {
	case n < 3 && tier >= 7:
		return cipherTile{"hush", 40 + 5*(tier-7)}
	case n < 6 && tier >= 5:
		return cipherTile{"restore", 30 + 5*(tier-5)}
	case n < 10 && (tier >= 4 || cache):
		return cipherTile{"drain", 10 + 5*(tier/3)}
	}
	return wall
}
func (d *decipher) aid(i int, cache bool) cipherTile {
	n := riftMix(d.Key, 875+i) % 8
	switch {
	case n < 2 && d.Level >= 7:
		return cipherTile{"wave", 20}
	case n < 4 && d.Level >= 4:
		return cipherTile{"guard", 2}
	case n < 6 && (cache || d.Level >= 4):
		return cipherTile{"lens", 50}
	}
	return cipherTile{"patch", 5 + int(riftMix(d.Key, 179+i)%6)}
}
func newCipher(p *pilot, s surveySite, index int) *decipher {
	skill := p.subject(96)
	if farKind(s.Way) == artifact {
		skill = p.subject(95)
	}
	_, strength, coherence, slots := s.analyzer(p)
	health := coherence + 10*skill + int(p.mind["decode"])
	d := &decipher{Site: s.ID, Index: index, Coherence: health, Max: health, Strength: strength, Buffer: int(p.mind["preserve"]), Revision: 1, Slots: slots, Level: s.Tier}
	d.Key = int(s.ID*1597) + index*269 + int((s.Spoiled>>(index*2))&3)*131
	return d.populate()
}
func (d *decipher) populate() *decipher {
	for i := range d.Board {
		u := int(riftMix(d.Key, i) % 100)
		t := cipherTile{"clear", 0}
		switch {
		case u < 12+d.Level:
			t = d.hurdle(i, false)
		case u < 19+d.Level:
			t = cipherTile{"sealed", 0}
		case u < 35+d.Level:
			t = d.aid(i, false)
		}
		d.Board[i] = t
	}
	corners := [...]int{3, 4, 5, 11, 17, 23, 29, 35}
	core := corners[int(riftMix(d.Key, 41))%len(corners)]
	d.Board[core] = cipherTile{"core", 25 + 5*d.Level}
	d.Board[24] = cipherTile{"clear", 0}
	d.Revealed[24] = true
	d.hints()
	return d
}
func (h *clearingHouse) spoil(p *pilot, s surveySite, now int64) string {
	if p.lattice == nil {
		return "没有进行中的解析"
	}
	i := p.lattice.Index
	p.lattice = nil
	s.Spoiled += 1 << (2 * i)
	broken := s.leftAttempts(i) <= 0
	if broken {
		if farKind(s.Way) == blackout {
			p.grid.flareCache(s, i)
		}
		s.Caches &^= 1 << i
		if s.Caches == 0 {
			s.deplete(now)
		}
	}
	h.setSite(s)
	p.grid.syncCrates(s)
	if broken {
		p.notice("封存介质已碎裂，无法再次读取")
	} else {
		p.notice("解码完整性归零，剩余一次机会")
	}
	return ""
}
func (h *clearingHouse) decrypt(p *pilot, c Command, s surveySite, now int64) string {
	if s.Caches == 0 {
		return "该站点没有可读取的容器"
	}
	switch c.Mode {
	case "decode":
		index := c.Slot
		if index < 0 || index > 4 || s.Caches&(1<<index) == 0 {
			return "容器已经失效"
		}
		analyzer := s.readerModule(p)
		if analyzer == nil {
			return "请在中槽上线对应的分析仪"
		}
		if p.Energy < p.moduleCost(analyzer.n("draw")) {
			return "电容量不足，无法启动分析仪"
		}
		if p.lattice != nil && (p.lattice.Watch != nil || p.lattice.Site == s.ID && s.Caches&(1<<p.lattice.Index) != 0) {
			return "已有解析进程，请先完成或中止"
		}
		p.Energy -= p.moduleCost(analyzer.n("draw"))
		p.lattice = newCipher(p, s, index)
		return ""
	}
	d := p.lattice
	if d == nil || d.Site != s.ID || s.Caches&(1<<d.Index) == 0 {
		return "容器已关闭，请重新读取"
	}
	if c.Mode == "abort" {
		return h.spoil(p, s, now)
	}
	if msg := d.choose(c); msg != "" {
		return msg
	}
	if d.Coherence <= 0 {
		return h.spoil(p, s, now)
	}
	if d.settle() {
		s.Unlatched |= 1 << d.Index
		h.setSite(s)
		p.lattice = nil
		p.grid.syncCrates(s)
		p.notice(fmt.Sprintf("第 %d 组资料已解封，请接近至 2.5 km 提取", d.Index+1))
	}
	return ""
}
func (d *decipher) choose(c Command) string {
	if c.Value != d.Revision || c.Slot < 0 || c.Slot >= tiles {
		return "解析状态已变化，请重新选择"
	}
	switch c.Mode {
	case "utility":
		if problem := d.applyAid(c.Lane-1, c.Slot); problem != "" {
			return problem
		}
	case "open":
		if problem := d.reveal(c.Slot); problem != "" {
			return problem
		}
	default:
		return "未知读取操作"
	}
	d.Revision++
	return ""
}
func (d *decipher) applyAid(slot, i int) string {
	if slot < 0 || slot >= d.Slots || d.Belt[slot].Kind == "" {
		return "该工具槽为空"
	}
	use := d.Belt[slot]
	switch use.Kind {
	case "patch":
		for k := range d.Mend {
			d.Mend[k] += use.Value
		}
	case "guard":
		d.Buffer += 2
	case "lens", "wave":
		node := &d.Board[i]
		if !d.Revealed[i] || !obstacle(node.Kind) {
			return "请选择可见的屏障或核心"
		}
		if use.Kind == "lens" {
			node.Value = (node.Value + 1) / 2
		} else {
			if d.Scour[i] > 0 {
				return "该节点已经受到持续干扰"
			}
			d.Scour[i] = 3
		}
	default:
		return "工具失效"
	}
	d.Belt[slot] = cipherTile{}
	return ""
}
func (d *decipher) reveal(i int) string {
	linked, blocked := d.reachability(i)
	if !linked || blocked {
		return "请从已连通节点向相邻节点探索，先清除附近屏障"
	}
	t := &d.Board[i]
	if !d.Revealed[i] {
		d.Revealed[i] = true
		return ""
	}
	switch {
	case t.Kind == "clear":
		return "节点已连通"
	case t.Kind == "sealed":
		if riftMix(d.Key, 1093+i)&1 == 0 {
			*t = d.hurdle(i, true)
		} else {
			*t = d.aid(i, true)
		}
	case accessory(t.Kind):
		for n := 0; n < d.Slots; n++ {
			if d.Belt[n].Kind == "" {
				d.Belt[n] = *t
				*t = cipherTile{"clear", 0}
				return ""
			}
		}
		return "工具槽已满，请先使用已收集的工具"
	case obstacle(t.Kind):
		t.Value -= d.output()
		if t.Value > 0 {
			if d.Buffer > 0 {
				d.Buffer--
			} else {
				d.Coherence -= d.feedback(t.Kind)
			}
		}
	default:
		return "该节点无法操作"
	}
	return ""
}
func (d *decipher) settle() bool {
	d.Coherence += d.Mend[0]
	d.Mend = [3]int{d.Mend[1], d.Mend[2], 0}
	targets := make([]int, 0, tiles)
	for i, t := range d.Board {
		if !d.Revealed[i] || !obstacle(t.Kind) {
			continue
		}
		if d.Scour[i] > 0 {
			t.Value -= 20
			d.Scour[i]--
			d.Board[i] = t
		}
		if t.Value <= 0 {
			if t.Kind == "core" {
				return true
			}
			d.Board[i] = cipherTile{"clear", 0}
			d.Scour[i] = 0
		} else if subsystem(t.Kind) {
			targets = append(targets, i)
		}
	}
	for _, i := range targets {
		if d.Board[i].Kind != "restore" || len(targets) < 2 {
			continue
		}
		k := int(riftMix(d.Key+d.Revision, i+492)) % (len(targets) - 1)
		if targets[k] == i {
			k = len(targets) - 1
		}
		d.Board[targets[k]].Value += 20
	}
	d.hints()
	return false
}
