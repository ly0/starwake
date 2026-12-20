package sim

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
)

// All choices are transmitted as integers and flags. Both preview and commit
// enter quotePress with the sector and hub held. Commit repeats the match
// on current stock, current seller limits and current training.
type pressRequest struct {
	Action    string `json:"action"`
	Item      int    `json:"item"`
	Plate     int64  `json:"plate,omitempty"`
	Job       int64  `json:"job,omitempty"`
	Offer     int64  `json:"offer,omitempty"`
	Count     int    `json:"count,omitempty"`
	Price     int    `json:"price,omitempty"`
	Cargo     bool   `json:"cargo,omitempty"`
	Purchase  bool   `json:"purchase,omitempty"`
	Stabilize bool   `json:"stabilize,omitempty"`
}
type pressLine struct {
	Item    int `json:"item"`
	Full    int `json:"full"`
	Need    int `json:"need"`
	Stored  int `json:"stored"`
	Held    int `json:"held"`
	Peer    int `json:"peer"`
	Local   int `json:"local"`
	Missing int `json:"missing"`
	Cost    int `json:"cost"`
}
type pressFill struct {
	ID                 int64
	Item, Price, Units int
}
type pressQuote struct {
	Blocked   string      `json:"blocked,omitempty"`
	Equipment int64       `json:"equipment,omitempty"`
	Cost      int         `json:"cost"` // includes fee and inputs acquired just in time
	Fee       int         `json:"fee"`
	LP        int         `json:"lp,omitempty"`
	Seconds   int         `json:"seconds,omitempty"`
	Chance    int         `json:"chance,omitempty"`
	Runs      int         `json:"runs,omitempty"`
	ME        int         `json:"me"`
	TE        int         `json:"te"`
	Needs     [][2]int    `json:"needs,omitempty"`
	Lines     []pressLine `json:"lines,omitempty"`
	Key       string      `json:"key,omitempty"`
	fills     []pressFill
	seller    string
}
type blueprintSale struct {
	blueprint
	Seller string `json:"seller"`
	Own    bool   `json:"own,omitempty"`
	owner  string
}
type pressComparison struct {
	Finished *supplyQuote `json:"finished"`
	Inputs   int          `json:"inputs"`
	Fee      int          `json:"fee"`
	Blocked  string       `json:"blocked,omitempty"`
}
type pressReport struct {
	Formulary []doseCard         `json:"formulary"`
	Loyalty   [workshopCount]int `json:"loyalty"`
	Compare   *pressComparison   `json:"compare,omitempty"`
	Type      string             `json:"type"`
	Time      int64              `json:"time"`
	Port      int                `json:"port"`
	Docked    bool               `json:"docked"`
	Credits   int                `json:"credits"`
	Ledger    *printStore        `json:"ledger"`
	Offers    []blueprintSale    `json:"offers,omitempty"`
	Request   pressRequest       `json:"request"`
	Quote     *pressQuote        `json:"quote,omitempty"`
	Message   string             `json:"message,omitempty"`
	Done      string             `json:"done,omitempty"`
	Result    int64              `json:"result,omitempty"`
	Proceeds  int                `json:"proceeds,omitempty"`
	Pending   int                `json:"pending"`
	Science   int                `json:"science"`
	Specialty int                `json:"specialty"`
	Shared    bool               `json:"shared,omitempty"`
}

func (q *pressQuote) block(reason string) *pressQuote {
	if q.Blocked == "" {
		q.Blocked = reason
	}
	return q
}
func jobName(mode string) string {
	switch mode {
	case "register":
		return "登记原封蓝图"
	case "seal":
		return "移至标准品仓库"
	case "buy":
		return "购入原件"
	case "redeem":
		return "机构授权"
	case "copy":
		return "复制"
	case "me":
		return "材料研究"
	case "te":
		return "时间研究"
	case "invent":
		return "发明"
	case "adapt":
		return "改良"
	case "make":
		return "制造"
	case "deliver":
		return "交付"
	case "lost":
		return "发明未成功"
	case "pack":
		return "装入货舱"
	case "store":
		return "存入本港"
	case "list":
		return "发布合同"
	case "acquire":
		return "受让蓝图"
	case "cancel":
		return "撤回合同"
	case "sold":
		return "合同收入"
	case "retire":
		return "销毁蓝图"
	}
	return ""
}

func (z *sector) pressDesk(p *pilot, c Command, now int64) pressReport {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	return z.pressReport(p, c.Press, now)
}
func (z *sector) pressReport(p *pilot, req *pressRequest, now int64) pressReport {
	h := &z.world.hub
	a := h.Markets.Investors[p.ID]
	d := h.Markets.prints(p.ID)
	port := z.berth()
	v := h.Markets.Venues[port]
	m := pressReport{Formulary: formulary(), Loyalty: p.Equipment.Loyalty, Type: "press", Port: port, Time: now, Docked: p.Docked && z.port.Kind == "station", Credits: p.Credits, Ledger: d.copy(), Specialty: z.specialty()}
	if a != nil {
		m.Proceeds = a.Proceeds
	}
	// Input receipts belong only in the private desk, not each flight update.
	for i := range m.Ledger.Jobs {
		j := &m.Ledger.Jobs[i]
		j.Won, j.Ready = false, j.End <= now
	}
	m.Pending = p.productionLines() + len(p.Jobs)
	m.Science = len(p.production) - p.productionLines()
	if v != nil && z.port.Kind == "station" {
		m.Shared = v.Facilities[2] > now
		for _, entry := range v.Certificates {
			b := h.Markets.prints(entry.Owner).sheet(entry.ID)
			if b != nil && b.Port == port && b.Offer != 0 && b.Until > now {
				m.Offers = append(m.Offers, blueprintSale{*b, h.names[entry.Owner], entry.Owner == p.ID, entry.Owner})
			}
		}
		slices.SortFunc(m.Offers, func(a, b blueprintSale) int {
			if a.Ask == b.Ask {
				return cmp.Compare(a.Offer, b.Offer)
			}
			return cmp.Compare(a.Ask, b.Ask)
		})
	}
	if req != nil {
		m.Request = *req
		m.Quote = z.quotePress(p, &m, d, v, now)
		q := m.Quote
		if m.Docked {
			m.Compare = z.pressCompare(p, d, v, m.Request, now)
		}
		if q.Blocked == "" {
			// No timestamp in this fingerprint. A quote stays valid while every
			// billable input, order ID, output, archive revision and port matches.
			terms, _ := json.Marshal([]any{p.ID, m.Port, d.Ref, m.Request, q, q.fills, q.seller})
			digest := sha256.Sum256(terms)
			q.Key = hex.EncodeToString(digest[:16])
		}
	}
	return m
}

func (z *sector) quotePress(p *pilot, m *pressReport, d *printStore, v *venue, now int64) *pressQuote {
	req := m.Request
	q := &pressQuote{}
	plan := productionPlan(req.Item)
	if d := dosePlan(req.Item); d != nil {
		source := "site"
		if d.Issuer != 0 {
			source = "loyalty"
		}
		plan = &pressPlan{Source: source, Runs: d.Runs, Price: d.Cost, LP: d.LP}
		switch req.Action {
		case "redeem", "acquire", "retire", "pack", "store", "list", "cancel":
		default:
			return q.block("制剂副本只可在制造设施投产，不能研究或复制")
		}
	}
	if plan == nil || len(req.Action) > 12 || req.Count < 0 || req.Count > maxBlueprintRuns ||
		req.Price < 0 || req.Price > maxUnitPrice || req.Plate < 0 || req.Job < 0 || req.Offer < 0 {
		return q.block("请重新选择装备蓝图")
	}
	if !m.Docked {
		q.block("停靠后才可办理")
	}
	if d.Ref >= maxEquipmentOrder {
		q.block("档案流水已达上限")
	}
	g := pressArticle(req.Item)
	b := d.sheet(req.Plate)
	n := req.Count
	switch req.Action {
	case "buy", "redeem":
		if req.Action == "buy" && plan.Source != "original" || req.Action == "redeem" && plan.Source != "loyalty" {
			return q.block("该蓝图无法从此处购买")
		}
		if d.occupied() >= blueprintLimit {
			q.block("请先腾出蓝图档案位")
		}
		q.Fee, q.LP, q.Runs = plan.Price, plan.LP, plan.Runs
		if q.LP > 0 && p.Equipment.Loyalty[g.Corp-1] < q.LP {
			q.block("所属机构忠诚点不足")
		}
	case "acquire":
		if d.occupied() >= blueprintLimit {
			q.block("请先腾出蓝图档案位")
		}
		for _, o := range m.Offers {
			if o.Offer != req.Offer || o.Item != req.Item || o.ID != req.Plate {
				continue
			}
			if o.Own {
				return q.block("不能购买自己的蓝图")
			}
			if a := z.world.hub.Markets.Investors[o.owner]; a == nil || a.Proceeds > maxExcess-o.Ask || a.Press.Ref >= maxEquipmentOrder {
				return q.block("对方暂时无法结算")
			}
			q.seller, q.Fee, q.ME, q.TE, q.Runs = o.owner, o.Ask, o.ME, o.TE, o.Runs
			break
		}
		if q.seller == "" {
			return q.block("合同已成交、撤回或到期")
		}
	case "deliver":
		j := d.job(req.Job)
		if j == nil || j.Plate != req.Plate || j.Item != req.Item {
			return q.block("作业已交付或不存在")
		}
		if j.Port != m.Port {
			return q.block("请返回开工的空间站")
		}
		if j.End > now {
			return q.block("作业进行中")
		}
		if j.Mode == "make" {
			units := z.world.hub.Markets.atPort(p.ID, m.Port)
			if units[j.Item] > maxDeposit-j.Count || p.Equipment.Order >= maxEquipmentOrder {
				q.block("请先腾出装备机库")
			}
		}
	default:
		if b == nil {
			return q.block("先取得可用的蓝图")
		}
		q.ME, q.TE, q.Runs = b.ME, b.TE, b.Runs
		if b.Forge != 0 {
			return q.block("请先交付占用蓝图的制剂工单")
		}
		if b.Port != m.Port && !(req.Action == "store" && b.Port == printHold) {
			return q.block("蓝图不在本港")
		}
		if d.busy(b.ID) {
			return q.block("请先交付占用蓝图的作业")
		}
		if b.Offer != 0 && req.Action != "cancel" {
			return q.block("请先撤回蓝图合同")
		}
		if req.Action != "invent" && req.Action != "adapt" && b.Item != req.Item {
			return q.block("蓝图型号已变化")
		}
		switch req.Action {
		case "list":
			if req.Price <= 0 {
				return q.block("填写 1 至 1,000,000 CR 的合同总价")
			}
			if len(m.Offers) >= printMarketLimit {
				return q.block("本港合同已满")
			}
		case "cancel":
			if b.Offer == 0 || b.Offer != req.Offer {
				return q.block("合同已撤回或成交")
			}
		case "retire":
		case "pack":
			if p.room() < 1 {
				q.block("请留出 1 m³ 货舱")
			}
		case "store":
			if b.Port != printHold {
				return q.block("蓝图不在随舰货舱")
			}
		case "copy", "adapt", "invent", "me", "te", "make":
			if n < 1 {
				return q.block("请填写作业次数")
			}
			if req.Action == "make" {
				if m.Pending >= jobLimit {
					q.block("三条生产线已占用")
				}
			} else if m.Science >= researchLines {
				q.block("两条研究线已占用")
			}
			if req.Action == "copy" || req.Action == "me" || req.Action == "te" {
				if b.Runs != 0 {
					return q.block("研究与复制须使用原件")
				}
			}
			if req.Action == "copy" || (req.Action == "adapt" || req.Action == "invent") && b.Runs > 1 {
				if d.occupied() >= blueprintLimit {
					q.block("请先腾出蓝图档案位")
				}
			}
			switch req.Action {
			case "copy":
				q.Fee = 50 + 18*n
				q.Seconds = (plan.Seconds*n*80*(100-p.Ranks[8]*5) + 9999) / 10000
				q.Runs = n
			case "me", "te":
				level := b.ME
				if req.Action == "me" {
					q.ME += n
				} else {
					level = b.TE / 2
					q.TE += 2 * n
				}
				if n+level > 10 {
					return q.block("已超出十级研究上限")
				}
				for i := level + 1; i <= n+level; i++ {
					q.Seconds += 6 + 3*i*i
					q.Fee += 45 + 5*i*i
				}
			case "adapt", "invent":
				if plan.Base != b.Item || b.Runs < 1 || n != 1 || req.Action == "invent" && plan.Source != "invention" || req.Action == "adapt" && plan.Source != "adaptation" {
					return q.block("需要相应基础型号的副本")
				}
				q.ME, q.TE, q.Runs = 0, 0, plan.Runs
				q.Needs = [][2]int{{7, 1}}
				if req.Action == "adapt" {
					q.Fee, q.Seconds = 120, 16
				} else {
					q.Fee, q.Seconds = 450, 26
					q.Needs = append(q.Needs, [2]int{8, 1})
					q.Chance = 52 + p.Ranks[7]*3 + p.Ranks[8]*4
					if req.Stabilize {
						q.Chance = min(100, q.Chance+24)
					}
					q.ME, q.TE = 2, 4
				}
			case "make":
				if b.Runs > 0 && n > b.Runs {
					return q.block("副本剩余流程不足")
				}
				if plan.Skill > 0 {
					q.Needs = [][2]int{{7, plan.Skill}}
				}
				q.Fee = plan.Fee * n
				scale := 100
				if m.Shared {
					scale = 80
				}
				if m.Specialty == 3 {
					scale = scale * 75 / 100
				}
				q.Seconds = (plan.Seconds*n*(100-b.TE)*(100-p.Ranks[7]*7)*scale + 999999) / 1000000
			}
			for _, s := range q.Needs {
				if p.Ranks[s[0]] < s[1] {
					q.block("尚未完成生产技能训练")
				}
			}
			q.requirements(req.Action, plan, n, b.ME, req.Stabilize)
			if len(q.Lines) != 0 {
				z.pressInputs(p, q, v, req, now, true)
			}
		default:
			return q.block("无效的工业作业")
		}
	}
	// An LP debit or a stored base module changes inventory shown in
	// fitting and in the market. Bind these operations to its revision.
	if q.LP > 0 || slices.ContainsFunc(q.Lines, func(row pressLine) bool { return row.Item >= partOffset && row.Stored > 0 }) {
		if p.Equipment.Order >= maxEquipmentOrder {
			q.block("装备流水已达上限")
		} else {
			q.Equipment = p.Equipment.Order + 1
		}
	}
	q.Cost += q.Fee
	if q.Cost > p.Credits {
		q.block("星币余额不足")
	}
	return q
}
func (q *pressQuote) input(item, units, n, me int) {
	full := units * n
	q.Lines = append(q.Lines, pressLine{Item: item, Full: full, Need: max(n, (full*(100-me)+99)/100)})
}

// Compare like quantities at today's order book, as if all inputs were
// replaced at this port. Inventory changes the cash debit in the binding
// pressQuote above. It never makes a stocked input look worthless here.
// A price move on a finished part cannot invalidate a manufacturing job.
func (z *sector) pressCompare(p *pilot, d *printStore, v *venue, req pressRequest, now int64) *pressComparison {
	r := productionPlan(req.Item)
	if r == nil {
		return nil
	}
	n, me := 1, 0
	switch req.Action {
	case "make":
		b := d.sheet(req.Plate)
		if b == nil || b.Item != req.Item || b.Port != z.berth() || req.Count < 1 || req.Count > maxBlueprintRuns || b.Runs > 0 && req.Count > b.Runs {
			return nil
		}
		n, me = req.Count, b.ME
	case "buy", "redeem":
	default:
		return nil
	}
	var q pressQuote
	q.requirements("make", r, n, me, false)
	z.pressInputs(p, &q, v, pressRequest{Purchase: true}, now, false)
	c := z.world.hub.Markets.counter(p.ID, z.berth(), req.Item, n, now)
	if c == nil {
		return nil
	}
	return &pressComparison{Finished: c, Inputs: q.Cost, Fee: r.Fee * n, Blocked: q.Blocked}
}
