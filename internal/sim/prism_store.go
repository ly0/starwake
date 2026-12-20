package sim

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// Location and sale are kept together. A sale reserves the seller's
// physical storage until the very same serial changes hands.
type prismDeposit struct {
	Piece prismPiece `json:"piece"`
	Owner string     `json:"owner"`
	Port  int        `json:"port"`
	Yard  int64      `json:"yard,omitempty"`
	Deal  prismTerms `json:"deal,omitzero"`
}
type prismTerms struct {
	ID         int64  `json:"id"`
	Pilot      string `json:"pilot,omitempty"`
	Company    int64  `json:"company,omitempty"`
	Issued     int64  `json:"issued"`
	Until      int64  `json:"until"`
	Price      int    `json:"price"`
	Want       int    `json:"want,omitempty"`
	Units      int    `json:"units,omitempty"`
	Broker     int    `json:"broker"`
	Accounting int    `json:"accounting"`
	Days       int    `json:"days"`
	prismFees
}
type prismFees struct {
	Fee    int `json:"fee"`
	Pledge int `json:"pledge"`
	Tax    int `json:"tax"`
	Net    int `json:"net"`
}
type prismReceipt struct {
	ID     int64  `json:"id"`
	At     int64  `json:"at"`
	Serial int64  `json:"serial"`
	Base   int    `json:"base"`
	Who    string `json:"who"`
	Side   string `json:"side"`
	Amount int    `json:"amount"`
	Want   int    `json:"want,omitempty"`
	Units  int    `json:"units,omitempty"`
}

func (a *holding) prismSale(o prismDeposit, now int64, who, side string, n int) {
	d := o.Deal
	a.Transfers = append([]prismReceipt{{d.ID, now, o.Piece.Serial, o.Piece.Base, who, side, n, d.Want, d.Units}}, a.Transfers[:min(47, len(a.Transfers))]...)
}
func (p *pilot) maxPrismDeals() int      { return 1 + 4*(p.subject(contractCourse)+p.subject(281)) }
func (d prismTerms) private() bool       { return d.Pilot != "" || d.Company != 0 }
func (d prismTerms) open(now int64) bool { return d.ID > 0 && d.Until > now }
func (d prismTerms) eligible(h *clearingHouse, id string) bool {
	if d.Pilot != "" {
		return id == d.Pilot
	}
	return d.Company == 0 || h.Network.Rosters[id] == d.Company
}
func (d prismTerms) audience(h *clearingHouse) string {
	if d.Pilot != "" {
		return h.names[d.Pilot]
	}
	if g := h.Network.Charters[d.Company]; g != nil {
		return "军团 · " + g.Name
	}
	return "公开"
}
func (d prismTerms) descriptionOK() bool {
	if !slices.Contains([]int{1, 3, 7, 14, 28}, d.Days) || d.Price < 0 || d.Price > tradeCeiling || d.Broker < 0 || d.Broker > 5 || d.Accounting < 0 || d.Accounting > 5 {
		return false
	}
	if d.Want == 0 {
		return d.Units == 0 && (d.Price > 0 || d.private())
	}
	return product(d.Want) != nil && marketItem(d.Want) && d.Units > 0 && d.Units <= maxOrderSize
}
func (d prismTerms) fees() prismFees {
	// CR are indivisible. Private transfers pay only a flat filing fee.
	if d.private() {
		return prismFees{Fee: 10000, Net: d.Price}
	}
	ceil := func(bp int) int { return (d.Price*bp + 9999) / 10000 }
	pledge := min(10_000_000-d.Broker*500_000, max(100000, ceil(100)))
	fee := min((10_000_000-d.Broker*500_000)*(100+5*(d.Days-1))/100, max(10000, ceil(40-2*d.Broker+5*(d.Days-1))))
	tax := min(100_000_000-11_000_000*d.Accounting, max(10000, ceil(100-11*d.Accounting)))
	return prismFees{Fee: fee, Pledge: pledge, Tax: tax, Net: d.Price + pledge - tax}
}
func (d prismTerms) valid(l *ledger, known map[string]string, owner string) bool {
	if d.ID == 0 {
		return d == (prismTerms{})
	}
	return d.ID > 0 && d.ID <= l.Serial && d.Issued > 0 && d.Until == d.Issued+86400*int64(d.Days) && d.Until < 1<<52 &&
		(d.Pilot == "" || known[d.Pilot] != "" && d.Pilot != owner && d.Company == 0) && (d.Company == 0 || l.Network.Charters[d.Company] != nil) &&
		d.descriptionOK() && d.prismFees == d.fees()
}
func (l *ledger) checkPrismBank(known map[string]string, tickets map[int64]string) error {
	loads := map[int64]map[string]int{}
	book := func(f prismPiece) bool {
		if !f.valid() || f.Serial > l.Serial || tickets[f.Serial] != "" {
			return false
		}
		tickets[f.Serial] = "refraction"
		return true
	}
	for serial, b := range l.PrismBank {
		d := b.Deal
		if serial != b.Piece.Serial || !book(b.Piece) || known[b.Owner] == "" || l.Markets.Investors[b.Owner] == nil || !d.valid(l, known, b.Owner) {
			return fmt.Errorf("invalid refraction store %d", serial)
		}
		if d.ID > 0 {
			if d.ID <= serial || tickets[d.ID] != "" {
				return fmt.Errorf("duplicate refraction order %d", d.ID)
			}
			tickets[d.ID] = b.Owner
		}
		if b.Yard != 0 {
			if b.Port != -1 || l.Yards[b.Yard] == nil {
				return fmt.Errorf("unknown refraction quay %d", serial)
			}
			if loads[b.Yard] == nil {
				loads[b.Yard] = map[string]int{}
			}
			loads[b.Yard][b.Owner] += b.Piece.space()
		} else if !validPort(b.Port) {
			return fmt.Errorf("unknown refraction port %d", serial)
		}
	}
	for id, x := range l.Yards {
		if !maps.Equal(loads[id], x.PrismLoads) {
			return fmt.Errorf("mismatched refraction storage %d", id)
		}
		for owner := range x.PrismLoads {
			if !x.tenantSize(owner, true) {
				return fmt.Errorf("refraction overflow %d", id)
			}
		}
	}
	for _, b := range l.Safety {
		if b.Piece.Serial != 0 {
			if b.Corporation != 0 || b.Piece.Serial >= b.ID || len(b.Sealed) > 0 || !book(b.Piece) {
				return fmt.Errorf("invalid evacuated refraction %d", b.ID)
			}
		} else if b.Piece != (prismPiece{}) {
			return fmt.Errorf("empty refraction %d", b.ID)
		}
	}
	for _, w := range l.Wrecks {
		for _, f := range w.Pieces {
			if !book(f) {
				return fmt.Errorf("invalid wreck serial %d", f.Serial)
			}
		}
	}
	for _, v := range l.Adrift {
		for _, f := range v.Hold.Prisms {
			if !book(f) {
				return fmt.Errorf("invalid cargo serial %d", f.Serial)
			}
		}
		if v.Frame.Prismatic != nil {
			for _, f := range v.Frame.Prismatic {
				if f.Serial > 0 && !book(f) {
					return fmt.Errorf("invalid slot serial %d", f.Serial)
				}
			}
		}
	}
	for _, bundles := range l.BerthCargo {
		for _, b := range bundles {
			for _, f := range b.Goods.Prisms {
				if !book(f) {
					return fmt.Errorf("invalid hold serial %d", f.Serial)
				}
			}
		}
	}
	for _, a := range l.Markets.Investors {
		if len(a.Transfers) > 48 {
			return fmt.Errorf("invalid refraction history")
		}
		for _, r := range a.Transfers {
			if r.ID < 1 || r.ID > l.Serial || r.Serial < 1 || r.Serial >= r.ID || !ringDevice(product(r.Base)) || known[r.Who] == "" || r.At <= 0 || r.At >= 1<<52 || r.Side != "buy" && r.Side != "sell" || r.Amount < -tradeCeiling || r.Amount > tradeCeiling+10_000_000 || r.Units < 0 || r.Units > maxOrderSize || r.Units == 0 && r.Want != 0 || r.Units > 0 && product(r.Want) == nil {
				return fmt.Errorf("invalid refraction receipt %d", r.ID)
			}
		}
	}
	return nil
}

func (h *clearingHouse) shelfPrism(b prismDeposit) {
	if h.PrismBank == nil {
		h.PrismBank = map[int64]prismDeposit{}
	}
	h.leaveShelf(b.Piece.Serial)
	h.PrismBank[b.Piece.Serial] = b
	if h.optics != nil {
		h.optics.add(b)
	}
}
func (x *stead) sizePrism(id string, n int) bool {
	if x.PrismLoads == nil {
		x.PrismLoads = map[string]int{}
	}
	x.PrismLoads[id] += n
	if x.PrismLoads[id] < 0 {
		return false
	}
	if x.PrismLoads[id] == 0 {
		delete(x.PrismLoads, id)
	}
	return x.tenantSize(id, n < 0)
}

func (t *workTx) offerPrism(b prismDeposit) string {
	p, r, h, q := t.p, t.req, t.h, t.q
	d := prismTerms{Price: r.Price, Days: r.Days, Want: r.Link, Units: r.Node, Broker: p.subject(70), Accounting: p.subject(282)}
	switch r.Mode {
	case "public":
		if r.Aim != "" {
			return "请清空收件人，或改为指定交付"
		}
	case "pilot":
		who := strings.TrimSpace(r.Aim)
		if h.names[who] != "" {
			d.Pilot = who
		} else {
			for id, name := range h.names {
				if strings.EqualFold(who, name) {
					if d.Pilot != "" {
						return "存在同名驾驶员，请填写驾驶员代号"
					}
					d.Pilot = id
				}
			}
		}
		if d.Pilot == "" || d.Pilot == p.ID || h.Network.muted(d.Pilot, p.ID) {
			return "没有可交付的驾驶员，请核对收件人"
		}
	case "company":
		who := strings.TrimSpace(r.Aim)
		for id, g := range h.Network.Charters {
			if strings.EqualFold(g.Name, who) || strings.EqualFold(g.Tag, who) {
				if d.Company != 0 {
					return "军团名称不唯一，请输入完整名称"
				}
				d.Company = id
			}
		}
		if d.Company == 0 {
			return "请核对军团全名或简称"
		}
	default:
		return "请选择合同可见范围"
	}
	if !d.descriptionOK() {
		return "请核对单价、交换物资与合同期限。零价赠送需要指定收件人"
	}
	n := 0
	for id := range h.heldPrisms(p.ID) {
		if h.PrismBank[id].Deal.open(t.now) {
			n++
		}
	}
	if n >= p.maxPrismDeals() {
		return "未结合同已满，可学习合同管理扩容"
	}
	if b.Yard > 0 {
		x := h.Yards[b.Yard]
		if x == nil || x.Retirement > 0 || x.Reinforced > t.now || !x.allows(h, p.ID) {
			return "设施当前不允许发行合同"
		}
	}
	d.prismFees = d.fees()
	q.Terms = &d
	q.Label = fmt.Sprintf("签发 %d 天合同 · %s · %s", d.Days, d.audience(h), b.Piece.name())
	q.Charge = d.Fee + d.Pledge
	q.Warning = "设备按序号封存。手续费不退，公开合同成交后返还保证金，撤销或逾期不返还。"
	t.apply = func(_ *holding) {
		d.ID = h.next()
		d.Issued = t.now
		d.Until = t.now + int64(d.Days)*86400
		b.Deal = d
		h.shelfPrism(b)
	}
	return ""
}

func (t *workTx) acceptPrism(b prismDeposit) string {
	p, r, h, q := t.p, t.req, t.h, t.q
	d := b.Deal
	if b.Owner == p.ID || !d.open(t.now) || !d.eligible(h, p.ID) || r.ProfileRevision != d.ID || r.Price != d.Price {
		return "合同已变化或不向你开放"
	}
	seller := h.Markets.Investors[b.Owner]
	if seller == nil || seller.Deals >= maxEquipmentOrder || seller.Proceeds > maxExcess-d.Net {
		return "收款方账本无法入账"
	}
	var x *stead
	q.Label = "接受合同 · " + b.Piece.name()
	q.Warning = "设备留在合同标明的交割点，自行前往取货。"
	if b.Yard > 0 {
		home := h.Yards[b.Yard]
		if home == nil || !home.built(t.now) || home.Retirement > 0 || home.Reinforced > t.now {
			return "交割设施暂不可用"
		}
		if !home.allows(h, p.ID) {
			return "没有该设施的停靠权限，暂不能交割"
		}
		x = home.clone()
		q.Service, q.Scale = x.ID, home.Rev
		// Apply both sides to a private candidate before publishing a single
		// change. A full warehouse may still accept an equal-volume exchange.
		if !x.sizePrism(b.Owner, -b.Piece.space()) {
			return "卖家存储已变化"
		}
		if d.Want != 0 && (!x.reserveFloor(p.ID, d.Want, -d.Units, true) || !x.reserveFloor(b.Owner, d.Want, d.Units, false)) {
			return "请核对交割设施内的交换物资和卖家仓容"
		}
		if !x.sizePrism(p.ID, b.Piece.space()) {
			return "此设施的私人仓库已满"
		}
		if d.Want != 0 {
			q.Vault = stockpile{d.Want: -d.Units}
		}
	} else {
		q.Port = b.Port
		if d.Want != 0 {
			if seller.kits(b.Port)[d.Want] > warehouseCeiling(d.Want)-d.Units {
				return "卖家物资堆叠已满"
			}
			q.Changes = stockpile{d.Want: -d.Units}
		}
	}
	q.Terms = &d
	q.Charge = d.Price
	t.apply = func(buyer *holding) {
		a := h.Markets.account(b.Owner)
		a.Deals++
		a.Proceeds += d.Net
		a.prismSale(b, t.now, p.ID, "sell", d.Net)
		buyer.prismSale(b, t.now, b.Owner, "buy", -d.Price)
		if x != nil {
			h.publishYard(x)
		} else if d.Want != 0 {
			a.at(b.Port).addTraded(d.Want, d.Units)
		}
		b.Owner, b.Deal = p.ID, prismTerms{}
		h.shelfPrism(b)
	}
	return ""
}
func (t *workTx) tradePrism(b prismDeposit) string {
	p, r, h, q := t.p, t.req, t.h, t.q
	if b.Piece.Serial == 0 {
		return "没有此合同或登记物"
	}
	if b.Owner != p.ID && (!b.Deal.open(t.now) || !b.Deal.eligible(h, p.ID) || r.Action != "prismBuy") {
		return "没有此合同或登记物"
	}
	q.Registered = &b
	if r.Action == "prismBuy" {
		return t.acceptPrism(b)
	}
	if b.Owner != p.ID {
		return "请在我的合同时操作"
	}
	if r.Action == "prismCancel" {
		if !b.Deal.open(t.now) || b.Deal.ID != r.ProfileRevision {
			return "合同已经关闭"
		}
		q.Label = "撤销合同 · " + b.Piece.name()
		q.Warning = "设备留在原处，已缴手续费及保证金不退还。"
		t.apply = func(_ *holding) { b.Deal = prismTerms{}; h.shelfPrism(b) }
		return ""
	}
	if b.Deal.open(t.now) {
		return "此件设备已被合同封存"
	}
	return t.offerPrism(b)
}

// Transient catalogue, rebuilt lazily after a cold start. A cargo query
// walks only the current pilot's stock, never another pilot's private rows.
type prismIndex struct {
	private map[string]map[int64]bool
	orders  map[int64]bool
}

func (idx *prismIndex) add(b prismDeposit) {
	ids := idx.private[b.Owner]
	if ids == nil {
		ids = map[int64]bool{}
		idx.private[b.Owner] = ids
	}
	ids[b.Piece.Serial] = true
	if b.Deal.ID != 0 {
		idx.orders[b.Piece.Serial] = true
	}
}
func (h *clearingHouse) heldPrisms(owner string) map[int64]bool {
	if h.optics == nil {
		h.optics = &prismIndex{private: map[string]map[int64]bool{}, orders: map[int64]bool{}}
		for _, b := range h.PrismBank {
			h.optics.add(b)
		}
	}
	return h.optics.private[owner]
}
func (h *clearingHouse) visiblePrisms(owner string, now int64) func(func(prismDeposit) bool) {
	return func(yield func(prismDeposit) bool) {
		for k := range h.heldPrisms(owner) {
			if !yield(h.PrismBank[k]) {
				return
			}
		}
		for k := range h.optics.orders {
			b := h.PrismBank[k]
			if !b.Deal.open(now) {
				delete(h.optics.orders, k)
				continue
			}
			if b.Owner != owner && b.Deal.eligible(h, owner) && !yield(b) {
				return
			}
		}
	}
}
func (h *clearingHouse) leaveShelf(k int64) {
	b, ok := h.PrismBank[k]
	if !ok {
		return
	}
	if h.optics != nil {
		m := h.optics.private[b.Owner]
		delete(m, k)
		if len(m) == 0 {
			delete(h.optics.private, b.Owner)
		}
		delete(h.optics.orders, k)
	}
	delete(h.PrismBank, k)
}
func (h *clearingHouse) prismCargo(p *pilot, port int, now int64) []stowedPrism {
	var rows []stowedPrism
	insert := func(f prismPiece, ship, locked bool) {
		rows = append(rows, stowedPrism{f.Serial, f.name(), product(f.Base).Art, f.space(), ship, locked})
	}
	for _, f := range p.Prisms {
		insert(f, true, false)
	}
	for k := range h.heldPrisms(p.ID) {
		b := h.PrismBank[k]
		if b.Yard == p.Citadel && (b.Yard != 0 || b.Port == port) {
			insert(b.Piece, false, b.Deal.open(now))
		}
	}
	slices.SortFunc(rows, func(a, b stowedPrism) int { return int(b.Serial - a.Serial) })
	return rows
}
