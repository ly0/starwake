package sim

import (
	"errors"
	"fmt"
	"sync"
)

// A recipe is an interchangeable article. Its downstream finishing print
// belongs to a single pilot, has its own serial, and travels under custody.
const (
	firstDistillate = 8569
	inFabrication   = -2
)

type doseSpec struct {
	Feed   int `json:"feed"`
	Grade  int `json:"grade"`
	Runs   int `json:"runs"`
	Issuer int `json:"issuer,omitempty"`
	LP     int `json:"lp,omitempty"`
	Cost   int `json:"cost,omitempty"`
}

func dosePlan(item int) *doseSpec {
	if v := product(item); v != nil {
		return v.Dossier
	}
	return nil
}

var doseProducts = sync.OnceValue(func() [32]int {
	var result [32]int
	for i := range harbors.Articles {
		v := &harbors.Articles[i]
		d := v.Dossier
		if d == nil {
			continue
		}
		k := d.Feed - firstDistillate
		if k < 0 || k >= len(result) || result[k] != 0 || d.Grade != k%4 || !v.Field || v.Branch != "dose" || !product(d.Feed).isReaction() || v.Batch[1] != 1 || v.Fabrication == nil || v.Fabrication.Service != "forge" || v.Fabrication.Inputs[d.Feed] <= 0 || d.Runs <= 0 || d.Runs > 1000 {
			panic("invalid finishing print")
		}
		if d.Grade == 0 {
			if d.Issuer < 1 || d.Issuer > workshopCount || d.LP < 1 || d.Cost <= 0 {
				panic("missing formulary issuer")
			}
		} else if d.Issuer != 0 || d.LP != 0 || d.Cost != 0 {
			panic("invalid field issuance")
		}
		result[k] = v.ID
	}
	for _, id := range result {
		if id == 0 {
			panic("incomplete formulary")
		}
	}
	return result
})

type doseCard struct {
	doseSpec
	Item  int    `json:"item"`
	Name  string `json:"name"`
	Art   int    `json:"art"`
	Stock string `json:"stock"`
	Mist  string `json:"mist"`
}

var formulary = sync.OnceValue(func() []doseCard {
	cards := make([]doseCard, 0, 32)
	for _, item := range doseProducts() {
		v := product(item)
		d := v.Dossier
		formula := product(product(d.Feed).Fabrication.Formula)
		cards = append(cards, doseCard{*d, item, v.Name, v.Art, product(d.Feed).Name, product(formula.n("labGas")).Name})
	}
	return cards
})

// Fungible sealed originals remain restricted to the equipment catalog.
func pressArticle(item int) partSpec {
	if spec := dosePlan(item); spec != nil {
		return partSpec{Name: product(item).Name + " · 制剂蓝图", Corp: spec.Issuer}
	}
	return codex.Hardware[item]
}

func (b *blueprint) validDose(spec *doseSpec) bool {
	if b.Sealed || b.ME != 0 || b.TE != 0 || b.Runs < 1 || b.Runs > spec.Runs {
		return false
	}
	if b.Forge != 0 {
		return b.Forge > 0 && b.Port == inFabrication && b.Offer == 0
	}
	return validPort(b.Port) || b.Port == printHold && b.Offer == 0
}
func (e printEvent) validCount() bool {
	if d := dosePlan(e.Item); d != nil {
		return e.Count > 0 && e.Count <= d.Runs
	}
	return productionPlan(e.Item) != nil && e.Count >= 0 && e.Count <= maxBlueprintRuns
}

type doseParcel struct {
	Item int `json:"item"`
	Runs int `json:"runs"`
}

// One independent draw per installation. A failed hack cannot shift the
// print to a surviving locker. Neither scan results nor sealed boxes reveal it.
func (s surveySite) labPrint(i int) *doseParcel {
	if !laboratory(farKind(s.Way)) {
		return nil
	}
	r := riftMix(int(s.ID)+319617, s.Realm+9604)
	if i != int(r%4) {
		return nil
	}
	thresholds := [2]int{60, 91}
	if nightClass(s.Realm) == 9 {
		thresholds = [2]int{30, 75}
	}
	if farKind(s.Way) == digitalLab {
		thresholds = [2]int{12, 50}
	}
	grade := 1
	for _, cut := range thresholds {
		if int((r>>2)%100) >= cut {
			grade++
		}
	}
	feed := product(labLines()[s.labBand()][grade]).n("reaction")
	k := doseProducts()[feed-firstDistillate]
	return &doseParcel{k, dosePlan(k).Runs}
}

func (h *clearingHouse) recoverDossier(p *pilot, s surveySite, i int, now int64) string {
	c := s.labPrint(i)
	items := s.contents(i)
	if c == nil {
		return p.stowReward(items)
	}
	current := h.Markets.prints(p.ID)
	if current.occupied() >= blueprintLimit || current.Ref >= maxEquipmentOrder {
		return "蓝图档案已满，腾出位置后再提取。整箱物资保留在原处"
	}
	if why := p.stowWithPaper(items, 1); why != "" {
		return why
	}
	a := h.Markets.account(p.ID)
	if a.Press == nil {
		a.Press = &printStore{}
	}
	d := a.Press
	id := h.next()
	d.add(id, printHold, c.Item, c.Runs, 0, 0)
	d.Ref++
	d.sync(p, now)
	p.notice(fmt.Sprintf("回收 · %s蓝图 #%d · 剩余 %d 次，按 Shift+U 查看", product(c.Item).Name, id, c.Runs))
	return ""
}

// State shown by the manufacturing desk. The price signature binds only
// the chosen copy and the archive revision. Never substitute another serial
// when an explicit choice has been spent, moved or put under contract.
type printChoice struct {
	ID   int64  `json:"id"`
	Port int    `json:"port"`
	Runs int    `json:"runs"`
	Why  string `json:"why,omitempty"`
}
type printDebit struct {
	ID     int64 `json:"id"`
	Ref    int64 `json:"ref"`
	Before int   `json:"before"`
	Spent  int   `json:"spent"`
	After  int   `json:"after"`
	Port   int   `json:"port"`
	Return bool  `json:"return,omitempty"`
}
type doseSelection struct {
	Copies []printChoice `json:"copies,omitempty"`
	Ticket *printDebit   `json:"ticket,omitempty"`
	Why    string        `json:"why,omitempty"`
}

func (t *workTx) selectDossier(x *stead, item, n int) *doseSelection {
	out := &doseSelection{}
	if t.h == nil {
		out.Why = "需要制剂蓝图副本"
		return out
	}
	d := t.h.Markets.prints(t.p.ID)
	for _, b := range d.Blueprints {
		if b.Item != item {
			continue
		}
		c := printChoice{ID: b.ID, Port: b.Port, Runs: b.Runs}
		switch {
		case b.Forge != 0:
			c.Why = fmt.Sprintf("由工单 #%d 占用", b.Forge)
		case b.Offer != 0:
			c.Why = "合同寄售中"
		case b.Port != printHold && b.Port != t.local:
			c.Why = "存于其他港口"
		case b.Runs < n:
			c.Why = "可用次数不足"
		}
		out.Copies = append(out.Copies, c)
		if t.req.Blueprint != 0 && b.ID != t.req.Blueprint {
			continue
		}
		if c.Why != "" {
			if t.req.Blueprint != 0 {
				out.Why = "选定蓝图" + c.Why
			}
			continue
		}
		if chosen := out.Ticket; chosen == nil || b.Runs < chosen.Before || b.Runs == chosen.Before && b.ID < chosen.ID {
			out.Ticket = &printDebit{ID: b.ID, Ref: d.Ref, Before: b.Runs, Spent: n, After: b.Runs - n, Port: b.Port}
		}
	}
	switch {
	case d.Ref >= maxEquipmentOrder:
		out.Why = "蓝图档案流水已达上限"
	case t.p.sector != x.Realm:
		out.Why = "请到生产设施所在星系办理"
	case out.Ticket != nil || out.Why != "":
	case t.req.Blueprint != 0:
		out.Why = "选定的制剂蓝图已经转移或用尽，请重选"
	case len(out.Copies) > 0:
		out.Why = "本港或随舰货舱内没有一份空闲且次数足够的副本"
	default:
		out.Why = "缺少制剂蓝图，请按 Shift+U 查看获取途径"
	}
	return out
}
func (t *workTx) reserveDossier(j *factoryJob, debit *printDebit) {
	// account() has already made a private copy of any previous snapshot.
	d := t.h.Markets.account(j.User).Press
	b := d.sheet(debit.ID)
	j.Blueprint = b.ID
	b.Port, b.Forge = inFabrication, j.ID
	d.Ref++
	d.sync(t.p, t.now)
}
func (t *workTx) releaseDossier(j factoryJob) string {
	d := t.h.Markets.prints(j.User)
	b := d.sheet(j.Blueprint)
	if b == nil || b.Forge != j.ID || b.Item != j.Product || b.Runs < j.Units {
		return "生产蓝图与工单不符"
	}
	if d.Ref >= maxEquipmentOrder {
		return "蓝图档案流水已达上限"
	}
	q := t.q
	q.Debit = &printDebit{ID: b.ID, Ref: d.Ref, Before: b.Runs, Spent: j.Units, After: b.Runs - j.Units, Port: t.local, Return: true}
	destination := "用尽后销毁"
	if b.Runs > j.Units {
		destination = "余本存入本港蓝图档案"
		if t.local < 0 {
			destination = "余本放回随舰货舱，占用 1 m³"
		}
	}
	q.Warning = fmt.Sprintf("制剂蓝图 #%d · %d 次扣除 %d 次，%s。", b.ID, b.Runs, j.Units, destination)
	t.apply = func(a *holding) {
		archive := a.Press
		copy := archive.sheet(j.Blueprint)
		copy.Forge, copy.Port = 0, t.local
		archive.use(copy, j.Units)
		archive.Ref++
		archive.sync(t.p, t.now)
	}
	return ""
}

func (q *workQuote) paperSpace() int {
	if b := q.Debit; b != nil && b.Return && b.After > 0 && b.Port == printHold {
		return 1
	}
	return 0
}
func (h *clearingHouse) lostDossiers(x *stead) {
	for _, j := range x.Jobs {
		if j.Blueprint == 0 {
			continue
		}
		d := h.Markets.account(j.User).Press
		if b := d.sheet(j.Blueprint); b != nil && b.Forge == j.ID {
			d.remove(b.ID)
			d.Ref = min(d.Ref+1, maxEquipmentOrder)
		}
	}
}

func (l *ledger) lockedDossiers() (map[int64]int64, error) {
	locks := map[int64]int64{}
	for _, yard := range l.Yards {
		if yard == nil {
			return nil, errors.New("missing factory")
		}
		for _, j := range yard.Jobs {
			// Older saves may already contain paid jobs from before finishing
			// prints shipped. Their original input terms must be honored.
			if j.Blueprint == 0 {
				continue
			}
			b := l.Markets.prints(j.User).sheet(j.Blueprint)
			if b == nil || b.Forge != j.ID || b.Item != j.Product || dosePlan(j.Product) == nil || j.Service != "forge" || j.Units < 1 || j.Units > b.Runs || locks[b.ID] != 0 || j.ID <= 0 {
				return nil, errors.New("invalid finishing job escrow")
			}
			locks[b.ID] = j.ID
		}
	}
	return locks, nil
}
