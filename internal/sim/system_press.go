package sim

import (
	"fmt"
	"math"
)

const (
	pressedGoods     = 7708
	fleetCompression = 275
)

func pressRecipe(item int) (string, int) {
	switch {
	case item == ice:
		return "pressIce", pressedGoods + ice
	case item >= ore && item <= iridium:
		return "pressRock", pressedGoods + item
	case rawCloud(item):
		return "pressGas", item + gasGrades
	case item == upperAir:
		return "pressGas", pressedGoods + 4
	case item == rainbowStone:
		return "pressRare", rainbowCake
	case item >= lunarFeed && item < lunarPress:
		return "pressLunar", item + 60
	}
	return "", 0
}
func (p *pilot) millReach(a *article) int {
	// Only the platform operator contributes the compression bonus. Changing
	// fleets or the recipient's training cannot increase an advertised radius.
	base := a.n("reachM")
	if a.Branch != "millHead" {
		return base
	}
	bonus := product(harbors.Courses[fleetCompression].Item).n("pressRange")
	return base * (100 + bonus*p.subject(fleetCompression)) / 100
}

// Report the required whole metres. Use this same comparison for the service
// menu and for execution. Sub-micrometre noise when subtracting the hulls'
// two radii must not move a ship just outside the inclusive boundary.
func pressMetres(a, b *pilot) int {
	return max(0, int(math.Ceil(distance(&a.ship, &b.ship)*1000-1e-6)))
}
func (p *pilot) pressVolume(v *shipDeck, k, n int) bool {
	if k < articleStart {
		if k < ore || k > iridium || v.Ore[k]+n < 0 || v.Ore[k]+n > maxDeposit {
			return false
		}
		v.Ore[k] += n
		return true
	}
	if v.Mining[k]+n > maxDeposit || v.Mining[k]+n < 0 {
		return false
	}
	v.Mining.add(k, n)
	return true
}

// Published additive offsets for refinery size and efficiency training.
// Never use another facility in the system as the ship's current berth.
func (t *workTx) gasRate(x *stead) int {
	if !t.atCitadel(x) {
		return 0
	}
	n := 80 + t.p.subject(210)
	switch x.Item {
	case 5344:
		n += 4
	case 5345:
		n += 10
	}
	return n
}

// A whole manifest stays in one source container. Each provider is identified
// once, even for a hold full of different moon minerals. A duplicate item
// anywhere in the order invalidates the entire manifest.
type millOrder struct {
	Target string   `json:"target,omitempty"`
	Slot   int      `json:"slot,omitempty"`
	RunID  int64    `json:"runId,omitempty"`
	Lots   [][2]int `json:"lots"` // item and exact unit count
}
type pressLot struct {
	from, to, n, units int
	run                *systemRun
}
type pressMeter struct {
	Batches int   `json:"batches"`
	Units   int64 `json:"units"`
	Saved   int64 `json:"saved"` // litres released in this cycle
}

// Loose goods live in ship or station commodity records. A citadel's private
// vault can only exchange articles with other articles, never reach into the
// local NPC warehouse. Moon ore and gas are compressed in space.
func vaultPress(from int) bool {
	return from == rainbowStone || from == pressedGoods+4 || compressedCloud(from)
}

func (t *workTx) compressor(m millOrder, role string) (*systemRun, string) {
	p := t.p
	q := t.z.players[m.Target]
	if q == nil || q.systems == nil || q.running("core") == nil || q.Hull <= 0 || q.Docked || q.veiled() || q.crossing() || q.Action == "slip" ||
		m.Slot < 0 || m.Slot >= firstRig || q != p && !p.permitsRide(q, t.party) {
		return nil, "请先启动工业核心，或靠近同舰队的压缩平台"
	}
	r := &q.systems.slots[m.Slot]
	a := q.systemAt(m.Slot)
	if a == nil || a.Branch != "millHead" || a.Role != role || r.ID != a.ID || m.RunID != r.Key || m.RunID == 0 || r.Left <= 0 || r.Cold {
		return nil, "当前没有匹配原料与轮次的压缩机"
	}
	if q != p && pressMetres(p, q) > q.millReach(a) {
		return nil, "距离超出舰载压缩机服务半径"
	}
	return r, ""
}

func (t *workTx) pressLines(c Command, x *stead) ([]pressLot, string, string) {
	p := t.p
	orders := c.Mills
	if orders == nil {
		orders = []millOrder{{Target: c.Target, Slot: c.Slot, RunID: c.RunID, Lots: [][2]int{{c.Charge, c.Pulse}}}}
	} else if len(orders) == 0 || len(orders) > 5 || c.Target != "" || c.RunID != 0 || c.Charge != 0 || c.Pulse != 0 || c.Slot != 0 || c.Price != 0 {
		return nil, "", "压缩清单格式有误"
	}
	action := "压缩"
	var lines []pressLot
	seen := map[int]bool{}
	for _, m := range orders {
		if len(m.Lots) == 0 {
			return nil, "", "没有选择待压缩的原料"
		}
		if p.Docked && (m.Target != "" || m.RunID != 0) || !p.Docked && c.Ref != 0 {
			return nil, "", "作业地点已改变，请重新选择服务"
		}
		for _, lot := range m.Lots {
			from, n := lot[0], lot[1]
			if n <= 0 || n > maxDeposit || seen[from] {
				return nil, "", "请确认原料数量并移除重复项"
			}
			seen[from] = true
			if c.Mode == "vault" && !vaultPress(from) {
				return nil, "", "这项作业无法在设施私仓内完成"
			}
			role, to := pressRecipe(from)
			line := pressLot{from: from, to: to, n: n, units: n}
			switch {
			case from >= pressedGoods && from <= pressedGoods+4 || compressedCloud(from):
				if c.Mills != nil {
					return nil, "", "拆包和解压需要逐项确认"
				}
				if !p.Docked {
					return nil, "", "请停靠后再拆包"
				}
				line.to = from - pressedGoods
				action = "拆包"
				if line.to == 4 || compressedCloud(from) {
					line.to = rawGasFor(from)
					action = "气云解压"
					yield := t.gasRate(x)
					if yield == 0 {
						return nil, "", "请停靠开放提炼服务的建筑再解压气云"
					}
					line.units = n * yield / 100
					if line.units == 0 {
						return nil, "", "气云解压至少需要 2 份"
					}
					if c.Ref != p.Citadel || c.Price != yield || c.Slot != line.units {
						return nil, "", "解压效率或预期产出已变化，请刷新后确认损耗"
					}
				}
			case role == "":
				return nil, "", "该物品不能压缩"
			case p.Docked:
				if role == "pressGas" || role == "pressLunar" {
					return nil, "", "月矿和气云需要舰载压缩机"
				}
				if !t.atCitadel(x) || c.Ref != p.Citadel || m.Slot != 0 {
					return nil, "", "请重新确认泊位及提炼服务"
				}
			default:
				var why string
				if line.run, why = t.compressor(m, role); why != "" {
					return nil, "", why
				}
			}
			lines = append(lines, line)
		}
	}
	return lines, action, ""
}

// Prepare the complete inventory change off-ledger. Validate the final hold
// once, including reservations, other goods, probe cases and volume rounding.
// No material or usage statistic moves until every line has passed.
func (t *workTx) pressInventory(mode string, x *stead, lines []pressLot) bool {
	p := t.p
	switch mode {
	case "hold":
		if deckLimit(p.Active, miningStore) == 0 {
			return false
		}
		d := p.Decks[p.Active].copy()
		for _, l := range lines {
			if !p.pressVolume(d, l.from, -l.n) || !p.pressVolume(d, l.to, l.units) {
				return false
			}
		}
		if !p.acceptsDeck(p.Active, d) {
			return false
		}
		p.setDeck(p.Active, d)
	case "vault":
		if !t.atCitadel(x) || !x.built(t.now) {
			return false
		}
		y := x.clone()
		b := y.Vault[p.ID]
		for _, l := range lines {
			if b[l.from] < l.n || b[l.to] > maxDeposit-l.units {
				return false
			}
			b.add(l.from, -l.n)
			b.add(l.to, l.units)
		}
		y.Vault[p.ID] = b
		if !y.tenantFits(p.ID) {
			return false
		}
		t.h.publishYard(y)
	case "cargo":
		a := p.Load.copy()
		var delta [4]int
		space := 0
		move := func(k, n int) bool {
			if k < articleStart {
				delta[k] += n
				space += n
				count := p.available(k) + delta[k]
				return count >= 0 && (k == ore || count <= 10000)
			}
			if a[k]+n > maxDeposit || a[k]+n < 0 {
				return false
			}
			a.add(k, n)
			return true
		}
		for _, l := range lines {
			if !move(l.from, -l.n) || !move(l.to, l.units) {
				return false
			}
		}
		extra := p.holdSpace(a) - p.holdSpace(p.Load)
		if space+extra > p.room() {
			return false
		}
		for k, n := range delta {
			if n != 0 {
				p.adjust(k, n)
			}
		}
		p.Load = a
		p.Freight += extra
	default:
		return false
	}
	p.dirty()
	return true
}

func pressLitres(item int) int64 {
	if item < articleStart {
		return 1000
	}
	return int64(product(item).Volume)
}

func (t *workTx) runPress(c Command) string {
	p := t.p
	if p.inCapsule() || p.crossing() || p.Action == "spool" || p.Action == "slip" || p.veiled() {
		return "请先确认舰体状态与压缩数量"
	}
	if c.Mode != "hold" && c.Mode != "cargo" && c.Mode != "vault" {
		return "请选择矿物舱、随舰货舱或设施私仓"
	}
	var x *stead
	if p.Docked {
		t.local = p.berth()
		t.req.Ticket = p.Citadel
		x = t.refineSite()
	}
	if c.Mode == "vault" && (!t.atCitadel(x) || c.Ref != p.Citadel) {
		return "请先停靠并确认启用提炼服务的设施私仓"
	}
	lines, action, why := t.pressLines(c, x)
	if why != "" {
		return why
	}
	if !t.pressInventory(c.Mode, x, lines) {
		return "请检查可用数量、订单预留和目标舱剩余空间"
	}
	var saved int64
	used := map[*systemRun]bool{}
	for _, l := range lines {
		diff := pressLitres(l.from)*int64(l.n) - pressLitres(l.to)*int64(l.units)
		saved += diff
		if r := l.run; r != nil {
			if r.meter == nil {
				r.meter = &pressMeter{}
			}
			if !used[r] {
				r.meter.Batches++
				used[r] = true
			}
			r.meter.Units += int64(l.n)
			r.meter.Saved += diff
		}
	}
	if len(lines) > 1 {
		p.notice(fmt.Sprintf("压缩完成 · %d 种原料 · 节省 %.3f m³", len(lines), float64(saved)/1000))
	} else {
		to := lines[0].to
		var name string
		if to < articleStart {
			name = codex.Goods[to].Name
		} else {
			name = product(to).Name
		}
		p.notice(fmt.Sprintf("%s完成 · %s × %d", action, name, lines[0].units))
	}
	return ""
}
