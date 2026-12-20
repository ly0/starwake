package sim

import (
	"errors"
	"slices"
)

// The archive is a private page of a market holding. A listed drawing
// never leaves that page until settlement. The port holds only an index,
// so there is no second copy to recover or claims to reconcile on startup.
const (
	blueprintLimit   = 256
	printMarketLimit = 96
	maxBlueprintRuns = 25
	researchLines    = 2
	archiveLogSize   = 32
	printHold        = -1
)

type pressPlan struct {
	Source                                     string
	Lines                                      [][2]int
	Base, Fee, Price, LP, Seconds, Runs, Skill int
}

func productionPlan(item int) *pressPlan {
	if item <= 0 || item >= len(codex.PressPlans) {
		return nil
	}
	return codex.PressPlans[item]
}
func verifyPressPlans() {
	if len(codex.PressPlans) != hardwareCount {
		panic("missing equipment plans")
	}
	for k, g := range codex.Hardware {
		r := codex.PressPlans[k]
		if g.Cost <= 0 {
			if r != nil {
				panic("reserved blueprint")
			}
			continue
		}
		if r == nil || r.Skill < 0 || r.Skill > skillCap || r.Seconds < 1 || r.Seconds > 3600 || r.Fee <= 0 || r.Fee > maxUnitPrice || len(r.Lines) == 0 || r.Price < 0 || r.Price > maxUnitPrice || r.LP < 0 || r.LP > maxLoyalty || r.Runs < 0 || r.Runs > maxBlueprintRuns {
			panic("invalid blueprint")
		}
		var used [goodsCount]bool
		for _, v := range r.Lines {
			if v[0] < 0 || v[0] >= goodsCount || used[v[0]] || !codex.Goods[v[0]].Tradable || v[1] < 1 || v[1] > 100 {
				panic("invalid equipment input")
			}
			used[v[0]] = true
		}
		if r.Source == "original" {
			if r.Base != 0 || r.Price < 1 || r.LP != 0 || r.Runs != 0 || g.Corp != 0 {
				panic("invalid original")
			}
			continue
		}
		b := productionPlan(r.Base)
		if b == nil || b.Source != "original" || g.Series == 0 || g.Series != codex.Hardware[r.Base].Series || r.Runs < 1 {
			panic("invalid source drawing")
		}
		switch r.Source {
		case "loyalty":
			if g.Corp == 0 || r.Price < 1 || r.LP < 1 {
				panic("invalid corporate drawing")
			}
		case "adaptation", "invention":
			if r.Price != 0 || r.LP != 0 || g.Corp != 0 || (g.Edition == "two") != (r.Source == "invention") {
				panic("invalid advanced drawing")
			}
		default:
			panic("unknown blueprint source")
		}
	}
}

type blueprint struct {
	Forge int64 `json:"forge,omitempty"`
	// Only purchases made under a verifiable seal qualify for a fungible order.
	// Unmarked legacy originals are still usable and transferable by contract.
	Sealed bool  `json:"sealed,omitempty"`
	ID     int64 `json:"id"`
	Item   int   `json:"item"`
	Port   int   `json:"port"`
	Runs   int   `json:"runs"` // Zero denotes an original. Spent copies cease to exist.
	ME     int   `json:"me"`
	TE     int   `json:"te"`
	Offer  int64 `json:"offer,omitempty"`
	Until  int64 `json:"until,omitempty"`
	Ask    int   `json:"ask,omitempty"`
}
type offerIndex struct {
	Owner string `json:"owner"`
	ID    int64  `json:"id"`
}
type printJob struct {
	ID     int64       `json:"id"`
	Plate  int64       `json:"plate"`
	Item   int         `json:"item"`
	Port   int         `json:"port"`
	Mode   string      `json:"mode"`
	Count  int         `json:"count"`
	Start  int64       `json:"start"`
	End    int64       `json:"end"`
	Fee    int         `json:"fee"`
	Paid   int         `json:"paid"`
	Chance int         `json:"chance,omitempty"`
	Inputs []pressLine `json:"inputs,omitempty"`
	Won    bool        `json:"won,omitempty"`   // persisted at installation, redacted on all public paths
	Ready  bool        `json:"ready,omitempty"` // computed only on the owner view
}
type printEvent struct {
	At     int64  `json:"at"`
	Mode   string `json:"mode"`
	Item   int    `json:"item"`
	Port   int    `json:"port"`
	Plate  int64  `json:"plate"`
	Count  int    `json:"count"`
	Amount int    `json:"amount"`
}
type printStore struct {
	Ref        int64        `json:"ref"`
	Blueprints []blueprint  `json:"blueprints,omitempty"`
	Jobs       []printJob   `json:"jobs,omitempty"`
	Log        []printEvent `json:"log,omitempty"`
}

func (m *markets) prints(owner string) *printStore {
	if a := m.Investors[owner]; a != nil && a.Press != nil {
		return a.Press
	}
	return &printStore{}
}
func (d *printStore) copy() *printStore {
	if d == nil {
		return nil
	}
	jobs := slices.Clone(d.Jobs)
	for i := range jobs {
		jobs[i].Inputs = slices.Clone(jobs[i].Inputs)
	}
	return &printStore{d.Ref, slices.Clone(d.Blueprints), jobs, slices.Clone(d.Log)}
}
func (d *printStore) note(e printEvent) {
	if len(d.Log) >= archiveLogSize {
		d.Log = slices.Delete(d.Log, 0, 1)
	}
	d.Log = append(d.Log, e)
}
func (d *printStore) sheet(id int64) *blueprint {
	for i := range d.Blueprints {
		if d.Blueprints[i].ID == id {
			return &d.Blueprints[i]
		}
	}
	return nil
}
func (d *printStore) job(id int64) *printJob {
	for i := range d.Jobs {
		if d.Jobs[i].ID == id {
			return &d.Jobs[i]
		}
	}
	return nil
}
func (d *printStore) busy(id int64) bool {
	if b := d.sheet(id); b != nil && b.Forge != 0 {
		return true
	}
	for _, j := range d.Jobs {
		if j.Plate == id {
			return true
		}
	}
	return false
}

// Reserve the output slot up front, even for an unsuccessful invention.
// The remaining runs are kept on the locked input print until collection.
func (d *printStore) occupied() int {
	n := len(d.Blueprints)
	for _, j := range d.Jobs {
		switch j.Mode {
		case "copy":
			n++
		case "adapt", "invent":
			if b := d.sheet(j.Plate); b != nil && b.Runs > 1 {
				n++
			}
		}
	}
	return n
}
func (d *printStore) sync(p *pilot, now int64) {
	cargo := 0
	for _, b := range d.Blueprints {
		if b.Port == printHold {
			cargo++
		}
	}
	p.Freight += cargo - p.printCargo
	p.printCargo = cargo
	p.production = slices.Clone(d.Jobs)
	for i := range p.production {
		j := &p.production[i]
		j.Ready, j.Won, j.Inputs = j.End <= now, false, nil
	}
}
func (p *pilot) productionLines() int {
	n := 0
	for _, j := range p.production {
		if j.Mode == "make" {
			n++
		}
	}
	return n
}
func (p *pilot) productionNotices(now int64) {
	for i := range p.production {
		j := &p.production[i]
		if !j.Ready && now >= j.End {
			j.Ready = true
			p.dirty()
			p.notice(codex.Hardware[j.Item].Name + " · " + jobName(j.Mode) + "已结束，按 U 交付作业")
		}
	}
}
func (b *blueprint) valid() bool {
	if b.Offer == 0 {
		if b.Until != 0 || b.Ask != 0 {
			return false
		}
	} else if b.Port == printHold || b.Ask <= 0 || b.Ask > maxUnitPrice || b.Until <= 0 || b.Until > 1<<52 {
		return false
	}
	if spec := dosePlan(b.Item); spec != nil {
		return b.validDose(spec)
	}
	r := productionPlan(b.Item)
	if r == nil || b.Forge != 0 || b.Port != printHold && !validPort(b.Port) || b.Runs < 0 || b.Runs > maxBlueprintRuns || b.ME < 0 || b.ME > 10 || b.TE < 0 || b.TE > 20 || b.TE%2 != 0 {
		return false
	}
	if b.Sealed && (r.Source != "original" || b.ME != 0 || b.TE != 0 || b.Runs != 0) {
		return false
	}
	if r.Source == "original" {
		return true
	}
	if b.Runs == 0 || b.Runs > r.Runs {
		return false
	}
	if r.Source == "invention" {
		return b.ME == 2 && b.TE == 4
	}
	return b.ME == 0 && b.TE == 0
}
func (j *printJob) valid(b *blueprint) bool {
	r := productionPlan(j.Item)
	if r == nil || b == nil || b.Forge != 0 || dosePlan(b.Item) != nil || b.Sealed || b.Offer != 0 || b.Port != j.Port || !validPort(j.Port) || j.Ready || j.Start <= 0 || j.End <= j.Start || j.End > 1<<52 || j.Count <= 0 || j.Count > maxBlueprintRuns || j.Fee < 1 || j.Paid < j.Fee || j.Paid > 1<<42 || j.Mode != "invent" && (j.Won || j.Chance != 0) {
		return false
	}
	if !j.validReceipt(b, r) {
		return false
	}
	if j.Mode == "adapt" || j.Mode == "invent" {
		if r.Base != b.Item || b.Runs < 1 || j.Count != 1 {
			return false
		}
		if j.Mode == "invent" {
			return r.Source == "invention" && j.Chance >= 59 && j.Chance <= 100 && (j.Chance != 100 || j.Won)
		}
		return r.Source == "adaptation"
	}
	if j.Item != b.Item {
		return false
	}
	switch j.Mode {
	case "make":
		return b.Runs == 0 || j.Count <= b.Runs
	case "copy":
		return b.Runs == 0
	case "me":
		return b.Runs == 0 && b.ME+j.Count <= 10
	case "te":
		return b.Runs == 0 && b.TE+2*j.Count <= 20
	}
	return false
}

func (l *ledger) validatePress(tickets map[int64]string) error {
	locks, err := l.lockedDossiers()
	if err != nil {
		return err
	}
	reserved := func(id int64, owner string) bool {
		if id <= 0 || id > l.Serial || tickets[id] != "" {
			return false
		}
		tickets[id] = owner
		return true
	}
	indexed := make(map[int64]int)
	for port, v := range l.Markets.Venues {
		if len(v.Certificates) > printMarketLimit {
			return errors.New("too many blueprint contracts")
		}
		for _, s := range v.Certificates {
			b := l.Markets.prints(s.Owner).sheet(s.ID)
			if b == nil || b.Port != port || b.Offer == 0 || indexed[b.ID] != 0 {
				return errors.New("bad blueprint contract index")
			}
			indexed[b.ID] = port + 1
		}
	}
	for id, a := range l.Markets.Investors {
		d := a.Press
		if d == nil {
			continue
		}
		if d.Ref <= 0 || d.Ref > maxEquipmentOrder || len(d.Blueprints) > blueprintLimit || len(d.Jobs) > jobLimit+researchLines || len(d.Log) > archiveLogSize {
			return errors.New("invalid print archive")
		}
		for _, b := range d.Blueprints {
			if !reserved(b.ID, id) || !b.valid() || locks[b.ID] != b.Forge {
				return errors.New("invalid blueprint")
			}
			if b.Offer != 0 && (!reserved(b.Offer, id) || indexed[b.ID] != b.Port+1) {
				return errors.New("unindexed blueprint")
			}
		}
		n := 0
		locked := make(map[int64]bool)
		for _, j := range d.Jobs {
			if !reserved(j.ID, id) || locked[j.Plate] || !j.valid(d.sheet(j.Plate)) {
				return errors.New("invalid production job")
			}
			locked[j.Plate] = true
			if j.Mode == "make" {
				n++
			}
		}
		if n > jobLimit || len(d.Jobs)-n > researchLines || d.occupied() > blueprintLimit {
			return errors.New("too many production jobs")
		}
		for _, e := range d.Log {
			if !e.validCount() || jobName(e.Mode) == "" || !validPort(e.Port) || e.At <= 0 || e.At > 1<<52 || e.Plate <= 0 || e.Plate > l.Serial || e.Amount < -(1<<42) || e.Amount > maxUnitPrice {
				return errors.New("invalid blueprint journal")
			}
		}
	}
	return nil
}
