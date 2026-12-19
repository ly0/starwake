package sim

import "math"

// Positions 0..7 and the drone bay (channel 8, fitting slot 27) can
// run independently. Grouping changes the controls, never the mounts,
// purchases, stored rounds, thermal damage or sensor requirements.
const channelCount = 9
const wingChannel = 8

type links [8]uint8
type channelRun struct {
	risk         string
	visibleUntil uint64
	focus        int
}

func channel(i int) int {
	if i == droneSlot {
		return wingChannel
	}
	if i < 0 || i >= 8 {
		return -1
	}
	return i
}
func fittingSlot(j int) int {
	if j == wingChannel {
		return droneSlot
	}
	return j
}
func (v fittedShip) kindAt(j int) int {
	if j < 0 || j >= channelCount {
		return -1
	}
	return headNumber(int(v.Slots[fittingSlot(j)]))
}
func (v fittedShip) main() int { return channel(v.Primary - 1) }
func (p *pilot) slotReach(k int) float64 {
	boost := 1.
	if k == tideDrive {
		boost = p.running("fortify").ratio("siegeTorpedoVelocityBonus")
	}
	return boost * p.emitterFactor(k) * p.activeRange(math.Round(p.reachBase*float64(codex.Emitters[k].Span*p.lens().Span)/1000+1e-9)/10)
}
func (l links) mask(j int) int {
	if j < 0 || j >= channelCount {
		return 0
	}
	n := 1 << j
	if j < 8 && l[j] != 0 {
		for i, x := range l {
			if x == l[j] {
				n |= 1 << i
			}
		}
	}
	return n
}
func (l *links) tidy(v fittedShip) {
	// Use lowest slot + 1 as a stable label. A singleton is independent.
	var next links
	for i, mark := range l {
		k := v.kindAt(i)
		if mark == 0 || k < 0 || codex.Hardware[firstHead+k].Mount == "" || next[i] != 0 {
			continue
		}
		for j := i + 1; j < len(l); j++ {
			if l[j] == mark && v.kindAt(j) == k {
				next[i] = uint8(i + 1)
				next[j] = next[i]
			}
		}
	}
	*l = next
}
func (p *pilot) heldChannels(mask int) bool {
	a := p.stats.Equipment
	if a == nil {
		return false
	}
	for j, id := range p.Sensors.Runs {
		if mask&(1<<j) == 0 {
			continue
		}
		_, loading := p.Rack.feed(a.plan, j)
		if id != "" || p.Rack.Switches.Cycles[j] != 0 || loading != 0 {
			return true
		}
	}
	return false
}
func (p *pilot) groupChannels(v fittedShip, c Command) {
	j := channel(c.Slot)
	k := v.kindAt(j)
	if j < 0 || j >= 8 || k < 0 || codex.Hardware[firstHead+k].Mount == "" {
		p.notice("只能编组相同型号的炮台或发射器")
		return
	}
	l := p.Rack.Groups[v.Hull]
	mask := l.mask(j)
	switch c.Mode {
	case "detach":
		l[j] = 0
	case "split":
		for i := range l {
			if mask&(1<<i) != 0 {
				l[i] = 0
			}
		}
	case "combine":
		if c.Value < 0 || c.Value >= 8 || c.Value == j || v.kindAt(c.Value) != k {
			p.notice("只能合并同型装备")
			return
		}
		mask |= l.mask(c.Value)
		for i := range l {
			if mask&(1<<i) != 0 {
				l[i] = uint8(j + 1)
			}
		}
	case "group":
		for i := range l {
			if v.kindAt(i) == k {
				mask |= 1 << i
				l[i] = uint8(j + 1)
			}
		}
	default:
		return
	}
	l.tidy(v)
	if l == p.Rack.Groups[v.Hull] {
		p.notice("没有可调整的同型装备")
		return
	}
	if p.heldChannels(mask) {
		p.notice("请先停止循环，等候装备就绪")
		return
	}
	p.Rack.Groups[v.Hull] = l
	p.Rack.Order++
	p.Equipment.Order++
	p.setStats()
	p.dirty()
	p.notice("已更新编组 · " + codex.Emitters[k].Name)
}

// The selected slot retains the original magazine fields for old
// cockpit readers. Side entries are (remaining reload ticks<<8)|units.
// A slot's contents have exactly one owner, even across a lead change.
func (b *battery) feed(v fittedShip, j int) (int, int) {
	if v.main() == j {
		return b.Loaded[v.Hull], b.Loading[v.Hull]
	}
	x := b.Side[v.Hull][j]
	return int(x & 255), int(x >> 8)
}
func (b *battery) setFeed(v fittedShip, j, n, t int) {
	if v.main() == j {
		b.Loaded[v.Hull], b.Loading[v.Hull] = n, t
		return
	}
	b.Side[v.Hull][j] = uint16(n | t<<8)
}
func (b *battery) checkChannels(p *pilot, revised *fittedShip) ([driveCount]int, bool) {
	var extra [driveCount]int
	for h, key := range p.Equipment.Ships {
		if key == "" && (revised == nil || revised.Hull != h) {
			if b.Side[h] != [channelCount]uint16{} || b.Groups[h] != (links{}) {
				return extra, false
			}
			continue
		}
		v, ok := parseEquipment(key)
		if revised != nil && revised.Hull == h {
			v, ok = *revised, true
		}
		if !ok || v.Hull != h || b.Head[h] != max(0, v.primaryHead()) || b.Lens[h] != v.Lens {
			return extra, false
		}
		l := b.Groups[h]
		l.tidy(v)
		if l != b.Groups[h] {
			return extra, false
		}
		for j, x := range b.Side[h] {
			if x == 0 {
				continue
			}
			k := headNumber(int(v.Slots[fittingSlot(j)] & 127))
			if k < 0 || v.main() == j || !b.has(k) {
				return extra, false
			}
			d := codex.Emitters[k]
			n, t := b.feed(v, j)
			if n > d.Magazine || t > d.Reload || t > 0 && (n == d.Magazine || v.kindAt(j) < 0) {
				return extra, false
			}
			extra[k] += n
		}
	}
	return extra, true
}
func (b *battery) fill(v fittedShip, j int) {
	k := v.kindAt(j)
	if k < 0 {
		return
	}
	n, _ := b.feed(v, j)
	take := min(codex.Emitters[k].Magazine-n, b.Stock[k])
	b.Stock[k] -= take
	b.setFeed(v, j, n+take, 0)
}
func (b *battery) restow(old, v fittedShip) {
	h := v.Hull
	// This also releases the magazine of a pre-slot hull exactly once.
	b.Stock[b.Head[h]] += b.Loaded[h]
	for j, x := range b.Side[h] {
		if x != 0 {
			b.Stock[headNumber(int(old.Slots[fittingSlot(j)]&127))] += int(x & 255)
		}
	}
	b.Head[h], b.Lens[h] = max(0, v.primaryHead()), v.Lens
	b.Side[h] = [channelCount]uint16{}
	b.Loaded[h], b.Loading[h], b.Tuning[h] = 0, 0, 0
	for j := range b.Groups[h] {
		if v.Slots[j] != old.Slots[j] {
			b.Groups[h][j] = 0
		}
	}
	b.Groups[h].tidy(v)
	if v.main() >= 0 {
		b.fill(v, v.main())
	}
	for j := range channelCount {
		if v.main() != j {
			b.fill(v, j)
		}
	}
}
func (b *battery) reseat(old, v fittedShip) {
	h := v.Hull
	was := *b
	b.Side[h] = [channelCount]uint16{}
	b.Loaded[h], b.Loading[h] = 0, 0
	b.Head[h] = max(0, v.primaryHead())
	b.Groups[h].tidy(v)
	for j := range channelCount {
		n, t := was.feed(old, j)
		if v.kindAt(j) < 0 {
			t = 0
		}
		b.setFeed(v, j, n, t)
	}
}

func (p *pilot) reloadChannel(v fittedShip, j int) bool {
	k := v.kindAt(j)
	if k < 0 || k == kiteDrive && p.winglets != nil {
		return false
	}
	d := codex.Emitters[k]
	n, t := p.Rack.feed(v, j)
	if n >= d.Magazine || p.Rack.Stock[k] <= 0 {
		return false
	}
	if p.Docked {
		p.Rack.fill(v, j)
		return true
	}
	if t == 0 {
		p.Rack.setFeed(v, j, n, d.Reload)
		p.notice(d.Name + " · 正在补充")
	}
	return true
}
func (p *pilot) refillChannels(v fittedShip, mask int) {
	ok := false
	for j := range channelCount {
		if mask&(1<<j) != 0 && p.Rack.Switches.Cycles[j] == 0 && p.reloadChannel(v, j) {
			ok = true
		}
	}
	if !ok {
		p.notice("无需补充、装备循环中或备舱不足")
		return
	}
	p.Rack.Order++
	p.dirty()
}
func (p *pilot) wingFeed() (int, int) {
	if a := p.stats.Equipment; a != nil {
		return p.Rack.feed(a.plan, wingChannel)
	}
	return p.Rack.Loaded[p.Active], p.Rack.Loading[p.Active]
}
func (p *pilot) loseWing() {
	n, _ := p.wingFeed()
	if a := p.stats.Equipment; a != nil {
		p.Rack.setFeed(a.plan, wingChannel, max(0, n-1), 0)
	} else {
		p.Rack.Loaded[p.Active] = max(0, n-1)
	}
}
func (p *pilot) wingTarget() (string, string) {
	if p.stats.Equipment != nil {
		return p.Sensors.Runs[wingChannel], p.circuits[wingChannel].risk
	}
	return p.Fire, p.consent
}
func (p *pilot) tickChannels(v fittedShip) {
	b := &p.Rack
	for j := range channelCount {
		if b.Switches.Cycles[j] > 0 {
			b.Switches.Cycles[j]--
		}
		if j == v.main() || b.Side[v.Hull][j] < 256 {
			continue
		}
		n, t := b.feed(v, j)
		b.setFeed(v, j, n, t-1)
		if t == 1 {
			b.fill(v, j)
			p.notice("补充完成 · " + codex.Emitters[v.kindAt(j)].Name)
		}
	}
}
