package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
	"strings"
)

const (
	rainbowStone = 7135 + iota
	rainbowCake
	upperAir
	mineralFirst
)
const impureFirst = mineralFirst + 8
const chartFirst = impureFirst + 8
const assayWidth = 8
const (
	lunarFeed  = 7195
	lunarPress = lunarFeed + 60
	lunarTrack = 119
	lunarBrace = 7175
)

func lunarProduct(v *article) bool { return v != nil && v.ID >= lunarFeed && v.ID < lunarPress+60 }

func rawPrism(v *article) bool {
	return v != nil && (lunarProduct(v) || v.ID == rainbowStone || v.ID == rainbowCake || v.Branch == "partial" || len(v.Reclaim) > 0 || len(v.Distill) > 0)
}

type assayInterval struct {
	Item int `json:"item"`
	Low  int `json:"low"`
	High int `json:"high"`
}
type millWindow struct {
	Factors  millFactors     `json:"factors"`
	Portion  stockpile       `json:"portion,omitempty"`
	Limit    int             `json:"limit"`
	Bloom    stockpile       `json:"bloom,omitempty"`
	Joint    bool            `json:"joint,omitempty"`
	Facility int64           `json:"facility,omitempty"`
	Name     string          `json:"name"`
	Base     int             `json:"base"`
	Standing int             `json:"standing"`
	Duty     int             `json:"duty"`
	Yield    int             `json:"yield"`
	Bonus    int             `json:"bonus"`
	Batch    int             `json:"batch"`
	Track    int             `json:"track"`
	Assay    []assayInterval `json:"assay"`
}

// NPC operators use the local academy's corporation standing when present.
// All other ports are affiliated to a regional academy in this setting.
func (t *workTx) refiningTerms() (base, score, tax int) {
	id := t.p.sector
	region := geo.Stars[id].Region
	school := (region*3 + t.z.info.Orbit%3) % 12
	for faction, c := range schools.Cultures {
		if index := slices.Index(c.Ports[:], id); index >= 0 {
			school = faction*3 + index
			break
		}
	}
	if d := t.p.Registry; d != nil {
		score = d.Graduate[school]
	}
	base = 5000
	if t.z.info.Orbit != 0 {
		base = []int{3000, 3500, 4000, 4500, 5000}[(id+t.z.info.Orbit)%5]
	}
	return base, score, max(0, 500-int(math.Round(float64(score)*.75)))
}
func (t *workTx) refineSite() *stead {
	p := t.p
	if !p.Docked || t.req.Ticket == 0 || p.Citadel == 0 && t.local < 0 {
		return nil
	}
	x := t.h.yard(t.req.Ticket, t.now)
	if x == nil || x.mobile() || x.Realm != p.sector || x.Retirement > 0 || x.Reinforced > t.now || !x.service("refine", t.now) || !x.permitted(t.h, p.ID, "refine") {
		return nil
	}
	if p.Citadel != 0 && (!t.atCitadel(x) || !t.canKeepOrder(x)) {
		return nil
	}
	return x
}

// The same unrounded ratio drives projections, signed quotes and settlement.
func (t *workTx) millTerms(x *stead) *millWindow {
	p, v := t.p, t.item
	if !rawPrism(v) || x == nil && (t.local < 0 || p.Citadel != 0) {
		return nil
	}
	m := &millWindow{Track: 114, Batch: v.n("parcelSize"), Limit: 20}
	m.Factors.Scope = feedScope(v)
	switch m.Factors.Scope {
	case "scrap":
		m.Track, m.Batch, m.Bloom, m.Portion = 279, 1, v.Reclaim, v.Reclaim
	case "moon":
		m.Track = lunarTrack + v.n("composition")/12
		m.Portion = stockpile{}
		for _, grade := range harbors.Lunar[v.n("composition")] {
			m.Portion[grade[0]] = grade[1]
		}
	case "ice":
		m.Track, m.Portion = iceStudy, v.Distill
	default:
		if v.Branch == "partial" {
			m.Track = 115
		}
	}
	if x == nil {
		m.Name = t.z.port.Name
		m.Factors.Processor, m.Standing, m.Duty = t.refiningTerms()
	} else {
		m.Name, m.Facility, m.Duty = x.Title, x.ID, x.workBasis(t, "refine")
		if p.Citadel != 0 {
			m.Factors.Private, m.Factors.Revision = true, x.Rev
		}
	}
	m.recovery(p, x, t.now)
	if m.Portion != nil {
		m.Joint, m.Limit = true, 10000
		for k, n := range m.Portion {
			q := m.Factors.Rate.units(n)
			m.Assay = append(m.Assay, assayInterval{k, q, q})
		}
		slices.SortFunc(m.Assay, func(a, b assayInterval) int { return a.Item - b.Item })
		return m
	}
	for i := range assayWidth {
		k := mineralFirst + i
		low, high := product(k).n("looseLow"), product(k).n("looseHigh")
		if v.Branch == "partial" {
			if i != v.ID-impureFirst {
				continue
			}
			low, high = v.n("directionLow"), v.n("directionHigh")
		}
		m.Assay = append(m.Assay, assayInterval{k, max(1, m.Factors.Rate.units(low)), max(1, m.Factors.Rate.units(high))})
	}
	return m
}
func (m *millWindow) draw(n int) stockpile {
	out := stockpile{}
	if m.Joint {
		for k, q := range m.Portion {
			out.add(k, m.Factors.Rate.units(q*n))
		}
		return out
	}
	for range n {
		v := m.Assay[rand.IntN(len(m.Assay))]
		out.add(v.Item, v.Low+rand.IntN(v.High-v.Low+1))
	}
	return out
}

// Finished minerals can either be listed, sold, or substituted in a local
// materials run. Lot sizes are the economy of this universe.
func sinter(k int) (target, recipe int) {
	if k >= 7176 && k < lunarFeed {
		return 7018, max(1, product(7018).Price/product(k).Price)
	}
	if k < mineralFirst || k >= impureFirst {
		return 0, 0
	}
	i := k - mineralFirst
	return [...]int{7020, 7024, 7023, 7022, 7026, 7027, 7028, 7029}[i], [...]int{1000, 200, 80, 50, 7, 3, 2, 10}[i]
}

// Return both sides of the conversion for the ledger. Sintering is a
// local alternative use of minerals, not an upstream ore-yield rule.
type binderSpec struct {
	Need   int `json:"need"`
	Result int `json:"result"`
	Units  int `json:"units"`
}

func binderFor(k int) *binderSpec {
	target, units := sinter(k)
	if target == 0 {
		return nil
	}
	return &binderSpec{units, target, max(1, product(k).Price*units/product(target).Price)}
}
func millOrderAction(action string) bool {
	switch action {
	case "compactOre", "splitAir", "sinter", "refineBatch":
		return true
	}
	return false
}

// Apply a deterministic debit to a copy. Each random candidate describes the
// case where all lots pay its maximum. Mixtures can never exceed the largest
// of these volume bounds. Listing escrow and pending returns occupy space too.
func (t *workTx) assayVault(x *stead, m *millWindow, n int) (*stead, string) {
	q, id := t.q, t.p.ID
	draft := x.clone()
	if !draft.reserveFloor(id, t.item.ID, q.Changes[t.item.ID], true) {
		return nil, "设施私仓缺少原料，请先转入库存"
	}
	for k, amount := range q.Changes {
		if amount > 0 && !draft.reserve(id, k, amount) {
			return nil, "设施私仓空间或单项额度不足"
		}
	}
	if m != nil && !m.Joint {
		for _, opt := range m.Assay {
			if !draft.reserve(id, opt.Item, n*opt.High) {
				return nil, "请为分离产物在设施私仓预留空间"
			}
			bin := draft.Vault[id]
			bin.add(opt.Item, -n*opt.High)
		}
	}
	q.Vault, q.Changes, q.Service = q.Changes, nil, x.ID
	if m == nil {
		q.Scale = x.Rev
	}
	q.Warning = "原料和产物只在当前设施私仓内交割。" + q.Warning
	return draft, ""
}

func (t *workTx) fractionate() string {
	p, q, r, v := t.p, t.q, t.req, t.item
	if !p.Docked || p.Citadel == 0 && t.local < 0 || v == nil || r.Count < 1 || r.Count > 10000 {
		return "请停靠，选择原料及批次数"
	}
	n := r.Count
	x := t.refineSite()
	if p.Citadel != 0 && (x == nil || r.Mode == "npc") {
		return "请在当前设施启用提炼服务，确认提炼与个人仓储许可"
	}
	if r.Action != "refineBatch" && r.Mode != "" {
		return "加工方式无效"
	}
	switch r.Action {
	case "compactOre":
		if v.Branch == "lunarFeed" {
			return "月矿仅可在工业核心与月矿压缩机开启时由舰船压缩"
		}
		if x == nil || v.ID != rainbowStone {
			return "需要已授权且在线的本地提炼设施，并选择未压缩的虹析岩"
		}
		q.Label = "无损压缩 · " + v.Name
		q.Changes = stockpile{v.ID: -n, rainbowCake: n}
		q.Service, q.Scale = x.ID, x.Rev
	case "sinter":
		plan := binderFor(v.ID)
		if plan == nil || n*plan.Need > maxDeposit {
			return "请选择有效矿物及烧结批次"
		}
		result, units, count := plan.Result, plan.Need, plan.Units*n
		q.Label = fmt.Sprintf("烧结 · %s × %d", product(result).Name, count)
		q.Charge = max(1, count*product(result).Price/40)
		q.Changes = stockpile{v.ID: -units * n, result: count}
	case "splitAir":
		if v.ID != pickArticle("prize", "vapour") {
			return "需要深层氖雾"
		}
		q.Label = "分馏 · 天穹气团"
		q.Changes = stockpile{v.ID: -n, upperAir: n * 25}
		q.Charge = 3 * n
	case "refineBatch":
		switch r.Mode {
		case "npc":
			x = nil
		case "facility":
			if x == nil {
				return "提炼服务已关闭、未授权或不在本地"
			}
		default:
			return "请选择提炼地点"
		}
		return t.runAssay(x, n)
	default:
		return "请选择加工方式"
	}
	if p.Citadel != 0 {
		draft, why := t.assayVault(x, nil, n)
		if why != "" {
			return why
		}
		t.apply = func(_ *holding) { t.h.publishYard(draft) }
	}
	return ""
}

func (t *workTx) runAssay(x *stead, n int) string {
	q, v := t.q, t.item
	m := t.millTerms(x)
	if m == nil || m.Batch <= 0 || len(m.Assay) == 0 {
		return "请选择可分选的矿石、冰矿或炉坯"
	}
	if n > m.Limit || n*m.Batch > maxDeposit {
		return fmt.Sprintf("本次最多可分选 %d 批", m.Limit)
	}
	q.Scale, q.Grading = m.Yield, &m.Factors
	if x != nil {
		q.Service = x.ID
	}
	q.Label = "分离 · " + v.Name
	q.Charge = (v.Price*n*m.Batch*m.Duty + 9999) / 10000
	q.Changes = stockpile{v.ID: -n * m.Batch}
	q.Warning = fmt.Sprintf("%s · 回收率 %.2f%% · 服务费率 %.2f%%。", m.Name, float64(m.Yield)/100, float64(m.Duty)/100)
	if m.Joint {
		q.Warning += "各材料合并全部批次，按未取整的回收率计算，最后舍去不足一件的余量。"
		for k, amount := range m.draw(n) {
			q.Changes[k] = amount
		}
		if len(q.Changes) == 1 {
			return "产量不足一件，请增加提炼批次"
		}
	} else if len(m.Assay) == 1 {
		q.Warning += fmt.Sprintf("固定产物 %s，每批 %d–%d 件。具体数量在确认后结算。", product(m.Assay[0].Item).Name, m.Assay[0].Low, m.Assay[0].High)
	} else {
		q.Warning += "每批确认后独立随机结算一种矿物。"
	}
	var draft *stead
	if m.Factors.Private {
		var why string
		draft, why = t.assayVault(x, m, n)
		if why != "" {
			return why
		}
	} else if !m.Joint {
		for _, opt := range m.Assay {
			if t.view.Stock[opt.Item]+n*opt.High > warehouseCeiling(opt.Item) {
				return fmt.Sprintf("请先腾出 %s 仓储空间或减少批次", product(opt.Item).Name)
			}
		}
	}
	if x != nil {
		if why := x.checkIncome(t.h, q.Charge); why != "" {
			return why
		}
	}
	t.apply = func(a *holding) {
		got := m.draw(n)
		var record []string
		for _, opt := range m.Assay {
			if amount := got[opt.Item]; amount > 0 {
				if !m.Joint {
					if draft != nil {
						bin := draft.Vault[t.p.ID]
						bin.add(opt.Item, amount)
						draft.Vault[t.p.ID] = bin
					} else {
						a.at(t.local).addTraded(opt.Item, amount)
					}
				}
				record = append(record, fmt.Sprintf("%s × %d", product(opt.Item).Name, amount))
			}
		}
		if draft != nil {
			t.h.publishYard(draft)
		}
		if x != nil && q.Charge > 0 {
			t.payFacility(x, "提炼服务费", q.Charge, nil)
		}
		q.Label = "提炼完成 · " + strings.Join(record, "，")
	}
	return ""
}
