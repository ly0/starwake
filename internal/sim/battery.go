package sim

const (
	flowDrive = iota
	prismDrive
	tideDrive
	shardDrive
	kiteDrive
	hushDrive
	driveCount
	maxStores = 9999
)

type emitterSpec struct {
	Name, Role, Effect, Detail, Tone                           string
	Price, Cycle, Draw, Strength, Span, Magazine, Reload, Pack int
}
type lensSpec struct {
	Name                 string
	Draw, Strength, Span int
}

func verifyEmitters() {
	if len(codex.Emitters) != driveCount || len(codex.Lenses) != 3 {
		panic("incomplete resonator catalogue")
	}
	for i, d := range codex.Emitters {
		if d.Name == "" || d.Effect == "" || d.Cycle <= 0 || d.Cycle > 10 || d.Draw < 1 || d.Strength < 1 || d.Span <= 0 || d.Magazine < 0 || d.Magazine > 100 || d.Price < 0 || i > 0 && d.Price == 0 || (d.Magazine > 0) != (d.Reload > 0 && d.Pack > 0) {
			panic("bad resonator record")
		}
	}
	if codex.Emitters[kiteDrive].Magazine != 3 {
		panic("wing size")
	}
	for _, s := range codex.Lenses {
		if s.Span <= 0 || s.Draw <= 0 || s.Strength <= 0 {
			panic("bad lens")
		}
	}
}

// Licences and reserve packs belong to the pilot. Every hull retains its
// own installed head, lens, magazine, and incomplete reload over reconnects.
// The zero record is a complete starter fit for pre-extension saves.
type battery struct {
	Side     mountTable[[channelCount]uint16] `json:"side,omitzero"`
	Groups   mountTable[links]                `json:"groups,omitzero"`
	Switches switchState                      `json:"switches,omitzero"`
	Order    int64                            `json:"order,omitempty"`
	Owned    int                              `json:"owned,omitempty"`
	Head     mountTable[int]                  `json:"head,omitzero"`
	Lens     mountTable[int]                  `json:"lens,omitzero"`
	Loaded   mountTable[int]                  `json:"loaded,omitzero"`
	Loading  mountTable[int]                  `json:"loading,omitzero"`
	Stock    [driveCount]int                  `json:"stock,omitzero"`
	Tuning   mountTable[int]                  `json:"tuning,omitzero"`
}
type monitor struct {
	Focus     int    `json:"focus,omitempty"`
	Queued    int    `json:"queued,omitempty"`
	Jam       int    `json:"jam,omitempty"`
	Flying    int    `json:"flying,omitempty"`
	Returning int    `json:"returning,omitempty"`
	Applied   int    `json:"applied,omitempty"`
	Last      int    `json:"last,omitempty"`
	At        uint64 `json:"at,omitempty"`
}

func (b *battery) has(id int) bool {
	return id == 0 || id > 0 && id < driveCount && b.Owned&(1<<id) != 0
}
func (b *battery) valid(p *pilot) bool { return b.validPlan(p, nil) }
func (b *battery) validPlan(p *pilot, revised *fittedShip) bool {
	extra, ok := b.checkChannels(p, revised)
	if !ok {
		return false
	}
	if b.Order < 0 || b.Order >= 1<<52 || b.Owned < 0 || b.Owned >= 1<<driveCount || b.Owned&1 != 0 {
		return false
	}
	for i, id := range b.Head {
		if !b.has(id) || b.Lens[i] < 0 || b.Lens[i] >= len(codex.Lenses) || b.Tuning[i] < 0 || b.Tuning[i] > 10 {
			return false
		}
		d := codex.Emitters[id]
		if b.Loaded[i] < 0 || b.Loaded[i] > d.Magazine || b.Loading[i] < 0 || b.Loading[i] > d.Reload || b.Loading[i] > 0 && b.Loaded[i] >= d.Magazine {
			return false
		}
		if !p.owns(i) && (id != 0 || b.Lens[i] != 0 || b.Tuning[i] != 0) {
			return false
		}
	}
	for id, n := range b.Stock {
		if n < 0 || n > maxStores || n > 0 && (!b.has(id) || codex.Emitters[id].Magazine == 0) {
			return false
		}
		for i, head := range b.Head {
			if head == id {
				n += b.Loaded[i]
			}
		}
		if n+extra[id] > maxStores {
			return false
		}
	}
	return true
}
func (p *pilot) head() int            { return p.Rack.Head[p.Active] }
func (p *pilot) emitter() emitterSpec { return codex.Emitters[p.head()] }
func (p *pilot) lens() lensSpec       { return codex.Lenses[p.Rack.Lens[p.Active]] }
func (p *pilot) tuneReach() {
	p.AttackRange = p.slotReach(p.head())
	if a := p.stats.Equipment; a != nil && a.Group == 0 {
		p.AttackRange = 0
	}
}
func (p *pilot) firingUnits() int {
	if a := p.stats.Equipment; a != nil {
		n := a.Group
		if p.emitter().Magazine > 0 && p.head() != kiteDrive {
			n = min(n, p.Rack.Loaded[p.Active])
		}
		return n
	}
	return 1
}
func (p *pilot) chargeCost() int {
	return p.moduleCost(((p.emitter().Draw*p.lens().Draw + 99) / 100) * p.firingUnits())
}
func (p *pilot) topUp() {
	b, i, k := &p.Rack, p.Active, p.head()
	count := min(p.emitter().Magazine-b.Loaded[i], b.Stock[k])
	b.Loaded[i] += count
	b.Stock[k] -= count
	b.Loading[i] = 0
}
func (p *pilot) startReload() bool {
	b, i, k := &p.Rack, p.Active, p.head()
	if p.emitter().Magazine == 0 || p.winglets != nil || b.Loaded[i] >= p.emitter().Magazine || b.Stock[k] <= 0 {
		return false
	}
	if b.Loading[i] == 0 {
		b.Loading[i] = p.emitter().Reload
		p.notice(p.emitter().Name + " · 正在补充")
	}
	return true
}

// Every purchase has an exact expected invoice and revision. In particular,
// refreshing the cockpit or repeating an old button cannot buy two packs.
func (z *sector) rackCommand(p *pilot, c Command) {
	b, i, k := &p.Rack, p.Active, c.Slot
	if c.Origin != p.sector+1 || c.Item != z.info.Orbit || c.Ref != b.Order || c.Value != i || k < 0 || k >= driveCount || b.Order >= (1<<52)-2 || p.Action == "slip" || p.crossing() {
		p.notice("主回路状态已变，请核对当前舰船")
		return
	}
	d := codex.Emitters[k]
	switch c.Mode {
	case "recall":
		if p.stats.Equipment != nil && k == kiteDrive {
			p.stopChannels(1 << wingChannel)
			p.notice("镜雀机群 · 召回中")
			return
		}
		if p.head() != kiteDrive || k != kiteDrive {
			return
		}
		p.holdFire()
		if p.Action == "attack" {
			p.stop()
		}
		p.notice("镜雀机群 · 召回中")
	case "tune":
		lens := c.Price
		if k != p.head() || lens < 0 || lens >= len(codex.Lenses) || lens == b.Lens[i] || b.Tuning[i] > 0 || b.Loading[i] > 0 || p.winglets != nil {
			return
		}
		if !p.Docked {
			p.holdFire()
			if p.Action == "attack" {
				p.stop()
			}
			b.Tuning[i] = 10
		}
		b.Lens[i] = lens
		if v, ok := parseEquipment(p.Equipment.Ships[i]); ok {
			v.Lens = lens
			p.setEquipment(v)
			p.setStats()
		}
		p.Combat.Focus = 0
		p.tuneReach()
		p.notice("已切换至" + p.lens().Name + "频段")
	case "reload":
		if a := p.stats.Equipment; a != nil && k == p.head() && b.Tuning[i] == 0 {
			p.refillChannels(a.plan, b.Groups[i].mask(a.plan.main()))
			return
		}
		if k != p.head() || b.Tuning[i] > 0 || b.Loading[i] > 0 || !p.startReload() {
			p.notice("请检查备舱余量和机群状态")
			return
		}
		if p.Docked {
			p.topUp()
		}
	case "license", "mount", "supply":
		if p.equipped(i) && c.Mode != "supply" {
			p.notice("请在装配窗口选择高槽装备或无人机")
			return
		}
		if !p.Docked {
			p.notice("请先停靠空间站，再更改装备或采购")
			return
		}
		if c.Mode == "supply" {
			if d.Magazine <= 0 || !b.has(k) || c.Price != d.Pack || d.Pack > p.Credits {
				p.notice("请核对补给品价格和余额")
				return
			}
			// Buy one magazine, including replacement frames for a lost wing.
			next := *b
			next.Stock[k] += d.Magazine
			if !next.valid(p) {
				p.notice("备舱已满")
				return
			}
			*b = next
			p.Credits -= d.Pack
			p.write(z.world.now(), "补给 · "+d.Name, -d.Pack)
			if a := p.stats.Equipment; a != nil {
				for j := range channelCount {
					if a.plan.kindAt(j) == k {
						b.fill(a.plan, j)
					}
				}
			} else if k == p.head() {
				p.topUp()
			}
			p.notice("补给入舱 · " + d.Name)
			break
		}
		if c.Mode == "license" {
			if b.has(k) || c.Price != d.Price || p.Credits < d.Price {
				p.notice("已持有或余额不足，请核对价格")
				return
			}
			b.Owned |= 1 << k
			b.Stock[k] = d.Magazine * 2
			p.Credits -= d.Price
			p.write(z.world.now(), "主回路 · "+d.Name, -d.Price)
		} else if !b.has(k) || k == p.head() || p.Equipment.RetailHeads&(1<<k) != 0 {
			return
		}
		b.Stock[p.head()] += b.Loaded[i]
		b.Head[i], b.Loaded[i], b.Loading[i], b.Tuning[i] = k, 0, 0, 0
		p.topUp()
		p.tuneReach()
		p.Combat = monitor{}
		p.notice("已装配 · " + d.Name)
	default:
		return
	}
	b.Order++
	p.dirty()
}
func (z *sector) rackTick(p *pilot) {
	if a := p.stats.Equipment; a != nil {
		p.tickChannels(a.plan)
	}
	if p.Rack.Switches != (switchState{}) {
		p.moduleClock()
		if b := &p.Rack.Switches; b.Repair == 0 && b.Patch > 0 {
			z.finishArmour(p, b)
		}
	}
	b, i := &p.Rack, p.Active
	if b.Loading[i] > 0 {
		b.Loading[i]--
		if b.Loading[i] == 0 {
			p.topUp()
			p.notice("补充完成 · " + p.emitter().Name)
		}
	}
	if b.Tuning[i] > 0 {
		b.Tuning[i]--
	}
	if p.Combat.Jam > 0 {
		p.Combat.Jam--
	}
	if p.Combat.At != 0 && z.world.frame-p.Combat.At > 20 {
		p.Combat.At, p.Combat.Last, p.Combat.Applied = 0, 0, 0
	}
	if p.Fire == "" {
		p.Combat.Focus = 0
	}
}
