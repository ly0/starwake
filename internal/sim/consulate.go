package sim

import (
	"fmt"
	"math"
)

// The two public research kiosks are permanent, independent addresses. They
// are not markets and cannot withdraw remotely from a station or another hull.
const (
	consulateRealm = 1557 // 云海之眼
	annals         = 7315
	sealFirst      = 7316
	lensFirst      = 7322
	copyFirst      = 7328
)

var exchanges = [...]struct {
	Name string
	Item int
	Rate string
}{
	{"云海交换所 · 边卫馆", archiveKey, "keys"},
	{"云海交换所 · 考古馆", annals, "annals"},
}

func kioskWay(i int) int { return farWay(consulateRealm, consulateDesk, i+1, 0) }
func kioskAt(id, way int) int {
	if id == consulateRealm && farKind(way) == consulateDesk {
		for i := range exchanges {
			if way == kioskWay(i) {
				return i
			}
		}
	}
	return -1
}
func (z *sector) callKiosk(p *pilot, c Command) string {
	if z.realm() != consulateRealm || z.separate() || c.Slot < 0 || c.Slot >= len(exchanges) || p.Docked {
		return "请在云海之眼离港，选择要前往的交易馆"
	}
	to := kioskWay(c.Slot)
	// The public lane exits outside the 5 km trading radius. Private
	// bookmarks and explicitly ranged arrivals keep their own coordinates.
	if c.RangeKM == 0 {
		c.RangeKM = 7
	}
	if !z.pathAllowed(p, to) || !z.departSignal(p, to, c.RangeKM) {
		return "请检查航线、电容和当前航行状态"
	}
	return ""
}

type kioskView struct {
	Available bool    `json:"available"`
	Local     int     `json:"local"`
	Cargo     [2]int  `json:"cargo"`
	Hold      int     `json:"hold"`
	Object    string  `json:"object,omitempty"`
	KM        float64 `json:"km"`
	Ready     bool    `json:"ready"`
}

func (t *workTx) desk() kioskView {
	z, p := t.z, t.p
	m := kioskView{Available: z.realm() == consulateRealm && !z.separate(), Local: kioskAt(p.sector, z.info.Orbit), Cargo: [2]int{p.Load[archiveKey], p.Load[annals]}}
	if p.Active == 5 {
		m.Hold = p.Truss[archiveKey]
	}
	if b := z.riftBeacon; m.Local >= 0 && b != nil && !p.Docked && b.Kind == "beacon" {
		m.KM = distance(&p.ship, b)
		m.Object = b.ID
		m.Ready = m.KM <= 5 && p.Action != "spool" && !p.crossing() && p.Action != "slip" && p.Action != "jump" && !p.receiving() && p.SlingMS <= 0
	}
	return m
}

// An unopened blueprint box represents one non-researchable run.
// The assembler consumes one intact box per production order.
func (t *workTx) barter() string {
	q, r, v := t.q, t.req, t.item
	if r.Slot < 0 || r.Slot >= len(exchanges) || v == nil || v.n("keys") <= 0 || v.n("annals") <= 0 || r.Count < 1 || r.Count > 100 {
		return "请选择交易馆、兑换品和数量"
	}
	d := t.desk()
	if !d.Available || r.Slot != d.Local {
		return "请先跃迁到目标交易馆"
	}
	if !d.Ready {
		return "请先结束跃迁并接近到交易馆 5 km 内"
	}
	x := exchanges[r.Slot]
	debit := r.Count * v.n(x.Rate)
	available := d.Cargo[r.Slot]
	if r.Slot == 0 {
		available += d.Hold
	}
	if available < debit {
		return fmt.Sprintf("缺少兑换物，请携带 %s × %d", product(x.Item).Name, debit)
	}
	carry := min(debit, d.Cargo[r.Slot])
	q.Cargo = stockpile{v.ID: r.Count}
	if carry > 0 {
		q.Cargo.add(x.Item, -carry)
	}
	if carry < debit {
		q.Bulk = stockpile{x.Item: carry - debit}
	}
	q.Label = fmt.Sprintf("%s · 换取 %s × %d", x.Name, v.Name, r.Count)
	q.Warning = fmt.Sprintf("扣除 %s × %d。兑换品直接进入随舰货舱。", product(x.Item).Name, debit)
	if v.Branch == "seal" {
		q.Warning += "每匣仅制造一批，生产时消耗。"
	}
	return ""
}

// Starwake research effects are tied only to items made from these dies.
func (p *pilot) analysisGrade(a *article) int {
	if a == nil || a.n("dies") == 0 {
		return 0
	}
	return p.subject(a.n("apprentice"))
}
func (p *pilot) lunarGain(a *article) int { return a.n("surveyGain") + 2*p.analysisGrade(a) }
func (p *pilot) gasOutput(a *article) int {
	return a.n("yieldGas") * (100 + 4*p.analysisGrade(a)) / 100
}

func sealInputs(m *assemblyPlan, v *article, material float64) {
	m.Measured = false
	m.Area = "云海交换所 · 一匣一批"
	m.Inputs = stockpile{v.n("dies"): m.Batches}
	m.Unadjusted = m.Inputs.copy()
	// One complete box regardless of the rig reductions on raw inputs.
	i := v.ID - lensFirst
	matrix := [6][3][2]int{
		{{7075, 6}, {7076, 2}, {7138, 140}},
		{{7075, 4}, {7081, 2}, {7140, 120}},
		{{7076, 12}, {7079, 4}, {7142, 42}},
		{{7076, 24}, {7080, 18}, {7144, 20}},
		{{7176, 96}, {7075, 52}, {7143, 70}},
		{{7074, 72}, {7080, 12}, {7145, 45}},
	}
	for _, part := range matrix[i] {
		m.Unadjusted.add(part[0], part[1]*m.Batches)
		n := int(math.Ceil(material * float64(part[1]*m.Batches)))
		m.Inputs.add(part[0], max(m.Batches, n))
	}
}
