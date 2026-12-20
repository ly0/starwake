package sim

import "encoding/json"

// One line is a signed movement INTO the ship. The original balances are
// checked under both locks. A remote order can change the warehouse while
// a pilot is sizing a stack, without changing their personal revision.
type StowLine struct {
	Item  int `json:"item"`
	Ship  int `json:"ship"`
	Vault int `json:"vault"`
	Move  int `json:"move"`
}
type StowPlan struct {
	Revision uint64     `json:"rev"`
	Class    int        `json:"class"`
	Capacity int        `json:"capacity"`
	Used     int        `json:"used"`
	Reserved int        `json:"reserved"`
	Lines    []StowLine `json:"lines"`
}

// One private read model for both containers, independent of the market
// window's selected product, player orders and remote price survey.
type storedParcel struct {
	parcelSpec
	Ship  int `json:"ship"`
	Vault int `json:"vault"`
}

type stowedPrism struct {
	Serial int64  `json:"serial"`
	Name   string `json:"name"`
	Art    int    `json:"art"`
	Volume int    `json:"volume"`
	Ship   bool   `json:"ship"`
	Locked bool   `json:"locked"`
}
type storeView struct {
	Prisms   []stowedPrism  `json:"prisms,omitempty"`
	Parcels  []storedParcel `json:"parcels,omitempty"`
	Parts    moduleStack    `json:"parts,omitzero"`
	Type     string         `json:"type"`
	Time     int64          `json:"time"`
	Revision uint64         `json:"rev"`
	Port     int            `json:"port"`
	Docked   bool           `json:"docked"`
	Class    int            `json:"class"`
	Capacity int            `json:"capacity"`
	Used     int            `json:"used"`
	Reserved int            `json:"reserved"`
	Limit    int            `json:"limit"`
	Ship     inventory      `json:"ship"`
	Vault    inventory      `json:"vault"`
	Bid      inventory      `json:"bid"`
	Ref      int64          `json:"ref,omitempty"`
	Error    string         `json:"error,omitempty"`
}

func (z *sector) stores(p *pilot, now int64) storeView {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	return z.storeView(p, now)
}

// Caller holds the sector and market locks. Looking into an empty warehouse
// never allocates a permanent account, location or order book.
func (z *sector) storeView(p *pilot, now int64) storeView {
	m := &z.world.hub.Markets
	id := z.berth()
	v := storeView{Type: "stores", Time: now, Port: id, Docked: p.Docked, Revision: p.Revision,
		Class: p.Class, Capacity: p.Capacity, Used: p.loaded(), Reserved: p.ship.Units, Limit: maxDeposit, Ship: p.Items}
	v.Prisms = z.world.hub.prismCargo(p, id, now)
	v.Ship[ore] = p.Cargo
	if a := m.Investors[p.ID]; a != nil && a.Vaults[id] != nil {
		v.Vault = a.Vaults[id].Items
		v.Parts = a.Vaults[id].Parts
	}
	packed := m.Investors[p.ID].parcels(id)
	for i, n := range p.Crates {
		if n != 0 || packed[i] != 0 {
			v.Parcels = append(v.Parcels, storedParcel{p.commodity(i), int(n), packed[i]})
		}
	}
	for i, q := range m.Venues[id].forecast(id, p.Ranks[11], now) {
		if codex.Goods[i].Tradable {
			v.Bid[i] = q.Bid
		}
	}
	v.Bid[ore] = z.price()
	return v
}

func (v *storeView) checkPlan(c Command) string {
	if !v.Docked || c.Origin != v.Port+1 {
		return "停靠位置已变化，请在当前空间站重新配货"
	}
	b := c.Stow
	if c.Ref <= 0 || c.Ref > 1<<53-1 || b == nil || len(b.Lines) == 0 || len(b.Lines) > goodsCount {
		return "装卸清单无效"
	}
	if v.Revision != b.Revision || v.Class != b.Class || v.Capacity != b.Capacity || v.Used != b.Used || v.Reserved != b.Reserved {
		return "舰船或货舱已变化，请核对后再操作"
	}
	var seen [goodsCount]bool
	load := v.Used
	for _, line := range b.Lines {
		i, n := line.Item, line.Move
		// Bound n before any addition, subtraction or negation.
		if i < 0 || i >= goodsCount || seen[i] || n == 0 || n > v.Capacity || n < -v.Capacity {
			return "装卸清单含有重复货品或无效数量"
		}
		seen[i] = true
		if line.Vault != v.Vault[i] || line.Ship != v.Ship[i] {
			return "库存已变化，请核对后再操作"
		}
		free := v.Ship[i]
		if i == ore {
			free -= v.Reserved
		}
		if n < -free || n > v.Vault[i] {
			return "可用库存不足，挂单货物不能卸下"
		}
		// Returns from escrow can temporarily exceed maxDeposit. Such a
		// warehouse remains withdrawable until the overage is cleared.
		if n < 0 && v.Vault[i]-n > maxDeposit {
			return "本港该货品的仓储余额不足"
		}
		load += n
	}
	if load < 0 || load > v.Capacity {
		return "整批货物超出舰船可用舱位"
	}
	return ""
}

func (z *sector) stow(p *pilot, c Command, now int64) []byte {
	h := &z.world.hub
	h.Lock()
	v := z.storeView(p, now)
	v.Error = v.checkPlan(c)
	if v.Error == "" {
		// Detach the ledger's frozen page only after ALL checks pass.
		// Discharge first so even a full-ship swap never overfills the hold.
		box := h.Markets.account(p.ID).at(v.Port)
		for _, loading := range []bool{false, true} {
			for _, line := range c.Stow.Lines {
				if (line.Move > 0) == loading {
					p.adjust(line.Item, line.Move)
					box.Items[line.Item] -= line.Move
				}
			}
		}
		v.Ship, v.Vault = p.Items, box.Items
		v.Ship[ore], v.Used, v.Revision = p.Cargo, p.loaded(), p.Revision
	}
	h.Unlock()
	v.Ref = c.Ref
	data, _ := json.Marshal(v)
	return data
}
