package sim

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
)

type prismRow struct {
	prismDeposit
	Seller   string `json:"seller"`
	Place    string `json:"place"`
	Audience string `json:"audience,omitempty"`
	Own      bool   `json:"own"`
	Here     bool   `json:"here"`
	Access   bool   `json:"access"`
}
type prismSheet struct {
	Bank    []prismRow     `json:"bank,omitempty"`
	Hold    prismPack      `json:"hold,omitempty"`
	Claims  []safetyLot    `json:"claims,omitempty"`
	History []prismReceipt `json:"history,omitempty"`
	Count   int            `json:"count"`
	Limit   int            `json:"limit"`
	Yard    int64          `json:"yard"`
	Title   string         `json:"title"`
	Local   bool           `json:"local"`
	Recover int            `json:"recover"`
	Share   int            `json:"share"`
}

func (t *workTx) prismLocation(b prismDeposit) bool {
	return b.Port == t.local && b.Yard == t.p.Citadel && t.p.Docked
}
func (t *workTx) prismBoard() {
	h, p, v := t.h, t.p, t.view
	s := prismSheet{Limit: p.maxPrismDeals(), Hold: p.Prisms, Yard: p.Citadel, Recover: 5000 + 100*p.subject(scrapCourse), Share: -1}
	if p.Citadel != 0 {
		if x := h.yard(p.Citadel, t.now); t.atCitadel(x) {
			s.Title = x.Title
			s.Local = x.built(t.now) && x.Reinforced <= t.now && x.Retirement == 0 && x.permitted(h, p.ID, "refit")
			if s.Local {
				v.Stock = x.Vault[p.ID]
				if x.service("refine", t.now) && x.permitted(h, p.ID, "refine") {
					s.Share = x.workBasis(t, "refine")
				}
			}
		}
	} else if validPort(t.local) {
		s.Title = stationName(t.local%SectorCount, t.local/SectorCount)
		s.Local = true
		_, _, s.Share = t.refiningTerms()
	} else {
		s.Title = "随舰货舱"
	}
	for b := range h.visiblePrisms(p.ID, t.now) {
		own := b.Owner == p.ID
		if !own && (!b.Deal.open(t.now) || !b.Deal.eligible(h, p.ID)) {
			continue
		}
		line := prismRow{prismDeposit: b, Own: own, Here: t.prismLocation(b), Access: true, Seller: h.names[b.Owner]}
		if x := h.Yards[b.Yard]; x != nil {
			line.Place = x.fullname()
			line.Access = x.allows(h, p.ID) && x.built(t.now) && x.Retirement == 0 && x.Reinforced <= t.now
		} else if validPort(b.Port) {
			line.Place = stationName(b.Port%SectorCount, b.Port/SectorCount)
		}
		if b.Deal.open(t.now) {
			if own {
				s.Count++
			}
			line.Audience = b.Deal.audience(h)
		}
		s.Bank = append(s.Bank, line)
	}
	slices.SortFunc(s.Bank, func(a, b prismRow) int { return cmp.Compare(b.Piece.Serial, a.Piece.Serial) })
	for _, lot := range h.Safety {
		if lot.Piece.Serial == 0 {
			continue
		}
		if !lot.Free && lot.entitled(h, p.ID) || lot.Free && lot.Drop+wreckLifetime > t.now && t.z.realm() == lot.Realm && t.z.info.Orbit == lot.Way {
			s.Claims = append(s.Claims, lot)
		}
	}
	slices.SortFunc(s.Claims, func(a, b safetyLot) int { return cmp.Compare(b.ID, a.ID) })
	if t.a != nil {
		s.History = slices.Clone(t.a.Transfers)
		for j, u := range s.History {
			s.History[j].Who = h.names[u.Who]
		}
	}
	v.Pages["prism"] = s
	v.Pages["instruments"] = p.scienceView()
}
func prismAction(s string) bool { return strings.HasPrefix(s, "prism") }
func (t *workTx) prismPlan() string {
	h, p, r, q := t.h, t.p, t.req, t.q
	if p.veiled() || p.SlingMS > 0 {
		return "请在转接结束、解除光隐后操作"
	}
	switch r.Action {
	case "prismBuy", "prismOffer", "prismCancel":
		return t.tradePrism(h.PrismBank[r.Profile])
	case "prismClaim":
		return t.releaseLot()
	}
	var x *stead
	if p.Citadel != 0 {
		home := h.Yards[p.Citadel]
		if !t.atCitadel(home) || r.Ticket != p.Citadel || !home.built(t.now) || home.Reinforced > t.now || home.Retirement > 0 || !home.permitted(h, p.ID, "refit") {
			return "此设施未授权私人整备或仓库已关闭"
		}
		x = home.clone()
		q.Service, q.Scale = x.ID, x.Rev
	}
	inPort := t.local >= 0 || x != nil
	if !inPort && p.Docked {
		return "未连接停泊设施"
	}
	if !inPort && r.Action != "prismCreate" && r.Action != "prismMount" && r.Action != "prismRemove" {
		return "请先到交割点停靠"
	}
	if p.inCapsule() && (!inPort || r.Action == "prismMount" || r.Action == "prismRemove" || r.Action == "prismLoad") {
		return "太空舱不能携带或装配设备"
	}
	// Plan against a copy of the active storage location. Atelier, station,
	// cargo and fitted serials are never aliases of the same unit.
	z := prismMove{t: t, inPort: inPort}
	switch r.Action {
	case "prismCreate":
		if why := z.create(); why != "" {
			return why
		}
	case "prismLoad", "prismUnload":
		if r.Action == "prismLoad" {
			if why := z.pick("vault"); why != "" {
				return why
			}
			z.toCargo = true
			q.Label = "装船 · " + z.f.name()
		} else {
			if why := z.pick("cargo"); why != "" {
				return why
			}
			z.toVault = true
			q.Label = "入库 · " + z.f.name()
		}
	case "prismMelt":
		if why := z.recycle(x); why != "" {
			return why
		}
	case "prismMount", "prismRemove":
		if !inPort {
			return t.fieldWork(func() string {
				if why := z.mount(); why != "" {
					return why
				}
				return z.confirm(nil)
			})
		}
		if why := z.mount(); why != "" {
			return why
		}
	default:
		return "请选择重构操作"
	}
	return z.confirm(x)
}

type prismMove struct {
	t                                              *workTx
	f                                              prismPiece
	inPort, fromCargo, toCargo, fromVault, toVault bool
	melt                                           prismPack
	gear                                           *instrumentPanel
}

func (m *prismMove) pick(source string) string {
	t := m.t
	p, r := t.p, t.req
	switch source {
	case "cargo":
		if i, f := p.Prisms.locate(r.Profile); i >= 0 {
			m.f = f
			m.fromCargo = true
			return ""
		}
	case "vault":
		b, ok := t.h.PrismBank[r.Profile]
		if !ok || b.Owner != p.ID || !m.inPort || !t.prismLocation(b) {
			break
		}
		if b.Deal.open(t.now) {
			return "合同尚未结束，请先撤销合同"
		}
		m.f = b.Piece
		m.fromVault = true
		return ""
	}
	return "未在指定位置找到此序号"
}
func (m *prismMove) create() string {
	t := m.t
	r, a, q := t.req, t.item, t.q
	if a == nil || !a.Pattern.accepts(r.Link) {
		return "重构剂与震波器的尺寸或损伤频段不匹配"
	}
	if r.Mode != "cargo" && r.Mode != "vault" || r.Node < 0 || r.Node > 1 || r.Profile != 0 {
		return "请选择一件普通震波器和一支重构剂"
	}
	m.toCargo = r.Mode == "cargo"
	m.toVault = !m.toCargo
	if !m.inPort && (!m.toCargo || r.Node != 1) {
		return "航行中只能消耗随舰物资"
	}
	if m.toCargo {
		q.Cargo.add(r.Link, -1)
	} else {
		q.Changes.add(r.Link, -1)
	}
	if r.Node == 1 {
		q.Cargo.add(a.ID, -1)
	} else {
		q.Changes.add(a.ID, -1)
	}
	m.f = prismPiece{Base: r.Link, Dose: a.ID, Maker: t.p.ship.Name}
	q.Label = "深渊重构 · " + product(r.Link).Name
	q.Warning = "确认将永久消耗这两件物资。六项属性分别结算，结果可能变差。成品不能重构或重新包装。"
	return ""
}
func (m *prismMove) mount() string {
	t := m.t
	p, r, q := t.p, t.req, t.q
	panel := p.scienceView()
	i := r.Slot
	if !panel.Fitted || panel.Revision >= maxEquipmentOrder || panel.Revision != r.ProfileRevision {
		return "请先启用槽位并刷新舰载设备"
	}
	if i < 0 || i >= 8 || i >= panel.Width[0] {
		return "请选择本舰可用的高槽"
	}
	if p.runningSystems() || p.systems != nil && p.systems.slots[i].ID != 0 {
		return "请等待所有设备停机与冷却"
	}
	if p.Equipment.Wear[p.Active][i] > 0 {
		return "请先维修该槽位的热损伤"
	}
	if r.Action == "prismRemove" {
		m.f = panel.Pieces.at(i)
		if m.f.Serial == 0 || m.f.Serial != r.Profile {
			return "设备序号已变化"
		}
		panel.Pieces = panel.Pieces.set(i, prismPiece{})
		panel.Slots[i] = 0
		if r.Mode == "cargo" {
			m.toCargo = true
		} else if r.Mode == "vault" && m.inPort {
			m.toVault = true
		} else {
			return "请选择卸下后的存放位置"
		}
		q.Label = fmt.Sprintf("高槽 %d 卸下 · %s", i+1, m.f.name())
	} else {
		if why := m.pick(r.Mode); why != "" {
			return why
		}
		if panel.Slots[i] != 0 || panel.Base[i] != 0 || p.magazine(i).ID != 0 {
			return "槽位已有设备或弹药，请先卸下"
		}
		if r.Node < 0 || r.Node > 1 {
			return "请选择在线或离线安装"
		}
		panel.Pieces = panel.Pieces.set(i, m.f)
		panel.Slots[i] = m.f.Base
		if r.Node == 1 {
			panel.Slots[i] *= -1
		}
		q.Label = fmt.Sprintf("高槽 %d %s安装 · %s", i+1, []string{"在线", "离线"}[r.Node], m.f.name())
	}
	ship, _ := parseEquipment(p.Equipment.Ships[p.Active])
	test := pilot{career: p.career, mind: p.mind}
	test.Equipment.Prismatic[p.Active] = panel.Pieces
	test.Equipment.Instruments[p.Active] = panel.Slots
	var why string
	panel.rackUse, why = test.inspectShip(ship, test.mind)
	if why != "" {
		return why
	}
	m.gear = &panel
	q.Mounts = m.gear
	return ""
}

func (m *prismMove) recycle(x *stead) string {
	t := m.t
	q, p := t.q, t.p
	if why := m.pick("vault"); why != "" {
		return why
	}
	m.melt = prismPack{m.f}
	seen := map[int64]bool{m.f.Serial: true}
	for _, n := range t.req.Path {
		b, ok := t.h.PrismBank[int64(n)]
		if !ok || b.Owner != p.ID || seen[int64(n)] || !t.prismLocation(b) || b.Deal.open(t.now) {
			return "待拆解设备已变化，请重新勾选"
		}
		m.melt = append(m.melt, b.Piece)
		seen[b.Piece.Serial] = true
	}
	// Fractional scrap from like outputs is combined before rounding. An
	// unmatched size or band is a different material batch.
	batch := map[int]int{}
	for _, f := range m.melt {
		batch[dose(f.Dose).Output]++
	}
	rate := 5000 + 100*p.subject(scrapCourse)
	worth := 0
	for _, units := range batch {
		for id, count := range (stockpile{7138: 46, 7139: 36, 7142: 3, 7143: 4, 7144: 2}) {
			qty := count * rate * units / 10000
			q.Changes.add(id, qty)
			worth += qty * product(id).Price
		}
	}
	duty := 0
	if x != nil {
		if !x.service("refine", t.now) || !x.permitted(t.h, p.ID, "refine") {
			return "设施提炼服务未开放"
		}
		duty = x.workBasis(t, "refine")
	} else {
		_, _, duty = t.refiningTerms()
	}
	q.Charge = (worth*duty + 9999) / 10000
	if x != nil {
		if why := x.checkIncome(t.h, q.Charge); why != "" {
			return why
		}
	}
	q.Label = fmt.Sprintf("拆解重构设备 × %d", len(m.melt))
	q.Warning = fmt.Sprintf("销毁所选序号，无法复原。按成品分批回收 %.2f%%，服务费率 %.2f%%。", float64(rate)/100, float64(duty)/100)
	return ""
}
func (m *prismMove) confirm(x *stead) string {
	t := m.t
	p, q, h := t.p, t.q, t.h
	f := m.f
	q.Piece = &f
	if (m.toCargo || m.fromCargo) && p.inCapsule() {
		return "太空舱没有货舱"
	}
	if m.toCargo {
		load := p.Load.copy()
		for k, n := range q.Cargo {
			if load[k]+n < 0 {
				return "船舱缺少 " + product(k).Name
			}
			load.add(k, n)
		}
		if need := f.space() + p.holdSpace(load) - p.holdSpace(p.Load) - p.room(); need > 0 {
			return fmt.Sprintf("请再腾出 %d m³ 货舱", need)
		}
	}
	if x != nil {
		delta := 0
		if m.fromVault {
			delta -= f.space()
		}
		if len(m.melt) > 1 {
			delta = -m.melt.space()
		}
		if m.toVault {
			delta += f.space()
		}
		if delta < 0 && !x.sizePrism(p.ID, delta) {
			return "仓储记录不一致"
		}
		for k, n := range q.Changes {
			if !x.reserveFloor(p.ID, k, n, n < 0) {
				return "私仓库存或空间不足 · " + product(k).Name
			}
		}
		if delta > 0 && !x.sizePrism(p.ID, delta) {
			return "此设施私人仓库空间不足"
		}
		q.Vault = q.Changes
		q.Changes = nil
	}
	t.apply = func(_ *holding) {
		if f.Serial == 0 {
			f = h.refract(f.Base, f.Dose, f.Maker, t.now)
			q.Label = "重构完成 · " + f.name()
		}
		if m.fromCargo {
			i, _ := p.Prisms.locate(f.Serial)
			p.Prisms = slices.Delete(p.Prisms, i, i+1)
			p.Freight -= f.space()
		}
		if m.fromVault {
			h.leaveShelf(f.Serial)
		}
		for _, u := range m.melt {
			h.leaveShelf(u.Serial)
		}
		if m.toCargo {
			p.Prisms = append(p.Prisms, f)
			p.Freight += f.space()
		}
		if m.toVault {
			h.shelfPrism(prismDeposit{Piece: f, Port: t.local, Yard: p.Citadel, Owner: p.ID})
		}
		if x != nil {
			if q.Charge > 0 {
				t.payFacility(x, "深渊设备拆解", q.Charge, nil)
			}
			h.publishYard(x)
		}
		if m.gear != nil {
			p.Equipment.Order++
			p.Equipment.Instruments[p.Active] = m.gear.Slots
			p.Equipment.Prismatic[p.Active] = m.gear.Pieces
			p.setStats()
			if m.inPort {
				p.restore()
			} else {
				p.Hull = min(p.Hull, p.MaxHull)
				p.Shield = min(p.Shield, p.MaxShield)
			}
		}
		p.dirty()
	}
	return ""
}
func (t *workTx) claimPrism(b safetyLot) string {
	if t.req.Action != "prismClaim" || b.Piece.Serial == 0 || b.Piece.Serial != t.req.Profile {
		return "请在深渊重构按序号核对包裹"
	}
	p, f, q := t.p, b.Piece, t.q
	if b.Free {
		if p.inCapsule() || p.room() < f.space() {
			return "请腾出足够的随舰货舱"
		}
	} else {
		if p.Citadel != 0 {
			return "请停靠空间站领取"
		}
		fee := 50
		if b.Realm != p.sector {
			fee = 1500
		}
		q.Charge = (product(f.Base).Price*fee + 9999) / 10000
	}
	q.Label = "领取资产 · " + f.name()
	q.Piece = &f
	t.apply = func(_ *holding) {
		delete(t.h.Safety, b.ID)
		if b.Free {
			p.Prisms = append(p.Prisms, f)
			p.Freight += f.space()
		} else {
			t.h.shelfPrism(prismDeposit{Piece: f, Port: t.local, Owner: p.ID})
		}
		p.dirty()
	}
	return ""
}
