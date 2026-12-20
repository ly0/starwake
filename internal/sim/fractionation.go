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
	return v != nil && (lunarProduct(v) || v.ID == rainbowStone || v.ID == rainbowCake || v.Branch == "partial")
}

type assayInterval struct {
	Item int `json:"item"`
	Low  int `json:"low"`
	High int `json:"high"`
}
type millWindow struct {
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
func (x *stead) millQuality(now int64) int {
	base := .50
	if x.model().Branch == "foundry" {
		base += .01 * float64(clamp(x.model().n("size")-1, 1, 2))
	}
	best := .5
	for _, part := range x.Parts {
		if !part.On || part.Done > now {
			continue
		}
		a := product(part.Item)
		if a != nil && a.Branch == "yield" && a.Role == "ore" {
			best = max(best, a.Stats["quality"]*x.regionBonus(a))
		}
	}
	return int(math.Round(base * 20000 * best))
}
func (t *workTx) refineSite() *stead {
	if !t.p.Docked || t.local < 0 || t.req.Ticket == 0 {
		return nil
	}
	x := t.h.yard(t.req.Ticket, t.now)
	if x == nil || x.mobile() || x.Realm != t.p.sector || x.Retirement > 0 || x.Reinforced > t.now || !x.service("refine", t.now) || !x.permitted(t.h, t.p.ID, "refine") {
		return nil
	}
	return x
}

// Units, fees and fractions travel in basis points. Inspection and sign-off
// share these bounds. No draw is made by inspecting a quote.
func (t *workTx) millTerms(x *stead) *millWindow {
	p, v := t.p, t.item
	if !rawPrism(v) || t.local < 0 {
		return nil
	}
	m := &millWindow{Name: t.z.port.Name, Track: 114, Batch: v.n("parcelSize")}
	if lunarProduct(v) {
		m.Track = lunarTrack + v.n("composition")/12
		m.Joint = true
	} else if v.Branch == "partial" {
		m.Track = 115
	}
	if x == nil {
		m.Base, m.Standing, m.Duty = t.refiningTerms()
	} else {
		m.Name, m.Facility, m.Duty, m.Base = x.Title, x.ID, x.workBasis(t, "refine"), x.millQuality(t.now)
	}
	m.Bonus = int(math.Round(10000 * (p.mind.mult("refine") - 1)))
	mult := (1 + .03*float64(p.subject(102))) * (1 + .02*float64(p.subject(112))) * (1 + .02*float64(p.subject(m.Track))) * p.mind.mult("refine")
	m.Yield = min(10000, int(math.Round(float64(m.Base)*mult)))
	if m.Joint {
		for _, grade := range harbors.Lunar[v.n("composition")] {
			qty := grade[1] * m.Yield / 10000
			if qty > 0 {
				m.Assay = append(m.Assay, assayInterval{grade[0], qty, qty})
			}
		}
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
		m.Assay = append(m.Assay, assayInterval{k, max(1, low*m.Yield/10000), max(1, high*m.Yield/10000)})
	}
	return m
}
func (m *millWindow) draw(n int) stockpile {
	out := stockpile{}
	if m.Joint {
		for _, item := range m.Assay {
			out.add(item.Item, item.Low*n)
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
func (t *workTx) fractionate() string {
	p, q, r, v := t.p, t.q, t.req, t.item
	if t.local < 0 || !p.Docked || v == nil || r.Count < 1 || r.Count > 10000 {
		return "请停靠，选择原料及批次数"
	}
	n := r.Count
	x := t.refineSite()
	switch r.Action {
	case "compactOre":
		if v.Branch == "lunarFeed" {
			return "月矿仅可在工业核心与月矿压缩机开启时由舰船压缩"
		}
		if x == nil || v.ID != rainbowStone {
			return "需要已授权且在线的本地提炼设施，并选择未压缩的虹析岩"
		}
		result := rainbowCake
		q.Label = "无损压缩 · " + v.Name
		q.Changes = stockpile{v.ID: -n, result: n}
		q.Service = x.ID
		q.Scale = x.Rev
		return ""
	case "sinter":
		plan := binderFor(v.ID)
		if plan == nil || n*plan.Need > maxDeposit {
			return "请选择有效矿物及烧结批次"
		}
		result, units, count := plan.Result, plan.Need, plan.Units*n
		q.Label = fmt.Sprintf("烧结 · %s × %d", product(result).Name, count)
		q.Charge = max(1, count*product(result).Price/40)
		q.Changes = stockpile{v.ID: -units * n, result: count}
		return ""
	case "splitAir":
		if v.ID != pickArticle("prize", "vapour") {
			return "需要深层氖雾"
		}
		q.Label = "分馏 · 天穹气团"
		q.Changes = stockpile{v.ID: -n, upperAir: n * 25}
		q.Charge = 3 * n
		return ""
	}
	if r.Mode != "facility" && r.Mode != "npc" {
		return "请选择提炼地点"
	}
	if r.Mode == "facility" && x == nil {
		return "提炼服务已关闭、未授权或不在本地"
	}
	if r.Mode == "npc" {
		x = nil
	}
	m := t.millTerms(x)
	if m == nil || n > 20 || m.Batch <= 0 || len(m.Assay) == 0 {
		return "请选择虹析岩、定向粗矿或月矿，每次最多 20 批"
	}
	for _, opt := range m.Assay {
		if t.view.Stock[opt.Item]+n*opt.High > warehouseCeiling(opt.Item) {
			return fmt.Sprintf("请先腾出 %s 仓储空间或减少批次", product(opt.Item).Name)
		}
	}
	q.Scale = m.Yield
	if x != nil {
		q.Service = x.ID
	}
	q.Label = "分离 · " + v.Name
	q.Charge = (v.Price*n*m.Batch*m.Duty + 9999) / 10000
	q.Changes = stockpile{v.ID: -n * m.Batch}
	q.Warning = fmt.Sprintf("%s · 回收率 %.2f%% · 服务费率 %.2f%%。每批确认后独立随机结算一种矿物，结果存入本站仓库。", m.Name, float64(m.Yield)/100, float64(m.Duty)/100)
	if len(m.Assay) == 1 {
		q.Warning = fmt.Sprintf("%s · 固定产物 %s，每批 %d–%d 件。具体数量在确认后结算。", m.Name, product(m.Assay[0].Item).Name, m.Assay[0].Low, m.Assay[0].High)
	}
	if m.Joint {
		q.Warning = fmt.Sprintf("%s · 回收率 %.2f%% · 每批按所列比例同时提取全部材料。", m.Name, float64(m.Yield)/100)
		for k, v := range m.draw(n) {
			q.Changes[k] = v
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
					a.at(t.local).addTraded(opt.Item, amount)
				}
				record = append(record, fmt.Sprintf("%s × %d", product(opt.Item).Name, amount))
			}
		}
		if x != nil && q.Charge > 0 {
			t.payFacility(x, "提炼服务费", q.Charge, nil)
		}
		q.Label = "提炼完成 · " + strings.Join(record, "，")
	}
	return ""
}
func (t *workTx) reactionSheet(x *stead, v *article, n int) *assemblyPlan {
	i := v.ID - impureFirst
	report := t.productionRecord(x, v, "alloy")
	bill := v.n("gasBill")
	m := &assemblyPlan{Performance: report, Area: "粗矿反应 · 配方随成品返还", Measured: true, Batches: n, Ceiling: v.Batch[3], Units: v.Batch[1] * n, Domain: 3, Service: "alloy",
		Inputs: stockpile{rainbowCake: batchInput(v.Batch[1], n, report.Material), upperAir: batchInput(bill, n, report.Material), chartFirst + i: 1}}
	m.Unadjusted = stockpile{rainbowCake: v.Batch[1] * n, upperAir: bill * n, chartFirst + i: 1}
	m.Seconds = batchSeconds(v.Batch[0], n, report.Duration*t.p.mind.less("factory")*(1-.04*float64(t.p.subject(116))))
	m.Fee = max(1, serviceLevy(m.Units*v.Price, 200+x.workBasis(t, "alloy")))
	if n < 1 || n > m.Ceiling {
		m.Why = "超出反应批次上限"
	} else if why := t.p.unmet(v.Need); why != "" {
		m.Why = why
	} else if !x.workOffered(t, "alloy") {
		m.Why = "未获得复合反应服务许可"
	} else if !x.service("alloy", t.now) || x.security() >= .5 {
		m.Why = "需要低安、零安或渊海的复合反应服务"
	}
	return m
}
func (j factoryJob) escrow() int {
	if j.Product >= impureFirst && j.Product < chartFirst {
		return j.Product - impureFirst + chartFirst
	}
	return 0
}
