package sim

import (
	"fmt"
	"math"
	"slices"
)

// Hull assembly uses regional stock numbers, not the pilot's ship numbers.
// Production and quotation share this data. The sealed plan is a one-run
// workshop item. A conversion also consumes one matching base vessel.
const superYardGrid = 5128

func checkKeelRecipes() {
	seen := map[int]bool{}
	pieces := 0
	for k, r := range harbors.Keels {
		v := product(k)
		if v == nil || r.Seconds < 1 || r.Units < 1 || len(r.Inputs) == 0 || !r.Inputs.valid(maxDeposit) || r.Inputs[k] != 0 || !checkSubjects(r.Skills) || !slices.Equal(v.Need, r.Skills) {
			panic(fmt.Sprintf("invalid shipyard instructions %d", k))
		}
		if r.Hull == 0 {
			if v.Branch != "keelPieces" || r.Parent != 0 {
				panic("invalid part recipe")
			}
			pieces++
			continue
		}
		if v.Branch != "keelPatterns" || v.n("body") != r.Hull || r.Units != 1 || r.Parent == r.Hull || seen[r.Hull] || !constructionKeel(r.Hull) || r.Parent != 0 && !freighter(r.Parent) && !capital(r.Parent) {
			panic("invalid hull recipe")
		}
		seen[r.Hull] = true
	}
	if len(seen) != 59 || pieces != 65 {
		panic("missing workshop jobs")
	}
}

// The heavy industrial command vessel is built from capital components,
// yet is still a subcapital for navigation, docking and equipment checks.
func stationKeel(i int) bool      { return freighter(i) || i == 150 }
func constructionKeel(i int) bool { return stationKeel(i) || capital(i) }

// The upgrade belongs to the system's sovereign hub. Other operators
// can use the facility subject to the shipyard's own access policy.
// The caller holds the clearing-house lock. Hub upkeep is settled
// before considering its switches, including while a system was asleep.
func (h *clearingHouse) superYard(system int, now int64) string {
	if !validSector(system) || nightClass(system) != 9 {
		return "超级旗舰须在可拥有主权的零安星系建造"
	}
	f := h.Network.Frontier[system]
	if f == nil || f.Owner <= 0 {
		return "本星系尚未取得主权"
	}
	for id, v := range h.Yards {
		if v.Realm != system || v.Corporation != f.Owner || v.model().Role != "hub" {
			continue
		}
		b := h.yard(id, now)
		if b == nil || !b.built(now) || b.Retirement != 0 || b.Reinforced > now || b.Recover > now {
			continue
		}
		for _, slot := range b.Parts {
			if slot.Item == superYardGrid && slot.On && slot.Done <= now {
				return ""
			}
		}
	}
	return "主权方须在辖区中枢上线重工网，并维持能源、人员和试剂供应"
}

func (x *stead) heavyGrid() bool {
	if x.model().Role != "hub" {
		return false
	}
	for _, s := range x.Parts {
		if s.Item == superYardGrid && s.On {
			return true
		}
	}
	return false
}
func (x *stead) buildingSupers() bool {
	if x.model().Role != "works" || x.model().n("size") != 4 {
		return false
	}
	for _, s := range x.Parts {
		if s.On && product(s.Item).Role == "drydock" {
			return true
		}
	}
	return false
}

// At the instant the grid loses support, settle each shipyard up to
// that instant at its old fuel rate. The remaining services keep running.
// A long offline gap must not turn expired network access into a free job.
func (h *clearingHouse) stopDrydocks(system int, at int64) {
	for _, x := range h.Yards {
		if x.Realm != system || !x.buildingSupers() {
			continue
		}
		y := x.advance(at)
		if y == x {
			y = x.clone()
		}
		for i, s := range y.Parts {
			if s.On && product(s.Item).Role == "drydock" {
				y.Parts[i].On = false
			}
		}
		y.pauseJobs(at)
		if y.rate() == 0 && y.PaidTo != 0 {
			y.PaidTo = 0
			y.Cold = at
		}
		h.publishYard(y)
	}
}

func (p *pilot) conversionReady(hull int) string {
	if hull == 0 {
		return ""
	}
	if msg := p.hullReady(hull); msg != "" {
		return codex.Hulls[hull].Name + " · " + msg
	}
	if p.Equipment.Paid[hull] != 0 || p.Installed[hull] != (loadout{}) {
		return "请先卸下基础舰上的个人装备"
	}
	if code := p.Equipment.Ships[hull]; code != "" {
		f, ok := parseEquipment(code)
		if !ok || f.Hull != hull {
			return "请重新检查基础舰装配"
		}
		for _, part := range f.Slots {
			if part != 0 && !freeFitting(int(part&127)) {
				return "请先卸下基础舰上的装配和改装件"
			}
		}
	}
	return ""
}

func (p *pilot) consumeFrame(hull int) {
	if hull == 0 {
		return
	}
	p.removeHull(hull)
	if p.LastShip == hull+1 {
		p.LastShip = 0
	}
}

func (t *workTx) keelSheet(x *stead, v *article, n int) *assemblyPlan {
	if v == nil {
		return nil
	}
	r, found := harbors.Keels[v.ID]
	if !found {
		return nil
	}
	m := &assemblyPlan{Service: keelService(r.Hull), Domain: 5, Area: "船台部件", Inputs: stockpile{}, Batches: n, Ceiling: 100, Units: r.Units * n, Measured: true, Hull: r.Hull, Parent: r.Parent, BaseSeconds: r.Seconds}
	if r.Hull != 0 {
		m.Ceiling = 1
		m.Area = "整舰建造"
		switch {
		case supercapital(r.Hull):
			m.Domain = 18
		case capital(r.Hull):
			m.Domain = 14
		}
		m.Inputs[v.ID] = 1
	}
	cost, duration, material, fee := 1., 1., 1., 200
	if x != nil {
		m.Performance = t.productionRecord(x, v, m.Service)
		cost, duration, material = m.Performance.Cost, m.Performance.Duration, m.Performance.Material
		fee += x.workBasis(t, m.Service)
		m.LaunchOnly = x.factoryLaunch(r.Hull)
	}
	for k, per := range r.Inputs {
		// Material efficiency is per job, with a minimum of one per run.
		m.Inputs[k] = batchInput(per, n, material)
	}
	skill := (1 - .04*float64(t.p.subject(77))) * (1 - .03*float64(t.p.subject(82)))
	m.Seconds = batchSeconds(r.Seconds, n, duration*skill*t.p.mind.less("factory"))
	base := v.Price * m.Units
	if r.Hull != 0 {
		base = codex.Hulls[r.Hull].Price
	}
	m.Fee = max(1, int(math.Ceil(float64(base)*cost*float64(fee)/10000)))
	switch {
	case n < 1 || n > m.Ceiling || m.Units > maxDeposit:
		m.Why = "超出生产批次上限"
	case x == nil:
		if !stationKeel(r.Hull) {
			m.Why = "请在具备对应服务的建筑内生产"
		} else if t.local < 0 || !t.p.Docked || t.p.Citadel != 0 || shelterAddress(t.local) {
			m.Why = "请停靠常规空间站"
		}
	case !x.built(t.now) || x.Retirement != 0 || x.Reinforced > t.now:
		m.Why = "设施尚未就绪、强化中或正在解锚"
	case capital(r.Hull) && x.security() >= .5:
		m.Why = "高安禁止建造战斗和工业旗舰"
	case capital(r.Hull) && (x.model().Role != "works" || x.citadelSize() < 3):
		m.Why = "常规旗舰须在 L 或 XL 工程坞生产"
	case supercapital(r.Hull) && x.citadelSize() != 4:
		m.Why = "超级旗舰须在 XL 工程坞生产"
	case r.Hull != 0 && x.citadelSize() == 0:
		m.Why = "该设施没有整舰交付泊位"
	case supercapital(r.Hull):
		m.Why = t.h.superYard(x.Realm, t.now)
	}
	if x != nil && !x.workOffered(t, m.Service) {
		m.Why = "该建筑未向你开放" + serviceSpec(m.Service).Label
	}
	if m.Why == "" && x != nil && !x.service(m.Service, t.now) {
		m.Why = map[string]string{"forge": "制造服务未上线", "yard": "重载船台未上线", "drydock": "巨构船台未上线"}[m.Service]
	}
	if m.Why == "" {
		m.Why = t.p.unmet(r.Skills)
	}
	if m.Why == "" && r.Parent != 0 {
		if x != nil && !t.atCitadel(x) {
			m.Why = "改造基础舰前请先在该船台停靠"
		} else {
			m.Why = t.p.conversionReady(r.Parent)
		}
	}
	return m
}

func (m *assemblyPlan) jobWarning() string {
	if m.Hull == 0 {
		return "消耗清单所列材料，未供能期间暂停"
	}
	a := "消耗一份船台图匣与清单材料"
	if m.Parent != 0 {
		a += "。将永久拆解本港的「" + codex.Hulls[m.Parent].Name + "」作为基础舰"
	}
	if m.LaunchOnly {
		a += "。整舰出港后不能返回此泊位"
	}
	return a
}

// Station factories accept freighters and the industrial command vessel. The familiar station industrial
// queue remains the owner of the job and delivery, so an old save that
// already has a job in progress keeps its original price and finish time.
func (t *workTx) startStationKeel() string {
	p, r, q := t.p, t.req, t.q
	if r.Count != 1 || t.item == nil {
		return "请选择一份空间站适用的船台图匣"
	}
	m := t.keelSheet(nil, t.item, 1)
	if m == nil || !stationKeel(m.Hull) {
		return "空间站不提供此生产服务"
	}
	if m.Why != "" {
		return m.Why
	}
	if len(p.Jobs)+p.productionLines() >= jobLimit || p.Serial >= 1<<52-1 {
		return "没有空闲生产线"
	}
	i := slices.IndexFunc(codex.Recipes, func(a recipe) bool { return a.Kind == "ship" && a.Product == m.Hull })
	if i < 0 {
		return "未登记的舰体"
	}
	for k, n := range m.Inputs {
		q.Changes.add(k, -n)
	}
	q.Label = "整舰建造 · " + codex.Hulls[m.Hull].Name
	q.Warning = m.jobWarning() + "。完工后在本站工业台领取"
	q.Charge = m.Fee
	q.Wait = m.Seconds
	t.apply = func(_ *holding) {
		p.consumeFrame(m.Parent)
		p.Serial++
		p.Jobs = append(p.Jobs, industryJob{ID: p.Serial, Recipe: i, Count: 1, Dock: t.local, Start: t.now, End: t.now + int64(m.Seconds)})
	}
	return ""
}

func (t *workTx) deliverKeel(x *stead, j factoryJob, idx int) string {
	p := t.p
	spec := harbors.Keels[j.Product]
	i := spec.Hull
	if i == 0 || j.Units != 1 || j.User != p.ID || !t.atCitadel(x) {
		return "请本人停靠在承建船台后领取整舰"
	}
	if !x.allows(t.h, p.ID) {
		return "当前没有使用船台权限"
	}
	if p.owns(i) {
		return "已登记同型舰，请先出售或转移原舰。订单将保留"
	}
	if why := capitalEntry(i, x.Realm); why != "" {
		return why
	}
	if !x.factoryLaunch(i) && x.hangarRule(i) != "" {
		return "设施没有该级交付泊位"
	}
	if p.Equipment.Order >= maxEquipmentOrder {
		return "装配记录已满"
	}
	if supercapital(i) {
		if reason := t.h.superYard(x.Realm, t.now); reason != "" {
			return reason
		}
	}
	if !x.service(j.Service, t.now) {
		return "船台服务已离线"
	}
	t.q.Label = "交付整舰 · " + codex.Hulls[i].Name
	if x.factoryLaunch(i) {
		t.q.Warning = "本泊位只允许建成后出港，离港后请使用获准的旗舰泊位"
	}
	x.Jobs = slices.Delete(x.Jobs, idx, idx+1)
	t.apply = func(_ *holding) {
		p.deliverHull(i)
		p.progress("commission", 1)
	}
	return ""
}

func keelService(hull int) string {
	switch {
	case supercapital(hull):
		return "drydock"
	case capital(hull):
		return "yard"
	default:
		return "forge"
	}
}

// The quote owns a deep copy of the post. Only a signed job publishes the
// deductions. Local barge service is opt-in, from the same system's primary
// station, and can never debit a shared locker or a different pilot's vault.
func (t *workTx) consumeMaterial(x *stead, m *assemblyPlan, id, n int) string {
	if m.BaseSeconds == 0 {
		return t.supplyStead(x, id, -n)
	}
	direct := t.atCitadel(x)
	if direct || t.local >= 0 && t.p.sector == x.Realm && !x.mobile() {
		private := x.Vault[t.p.ID]
		if take := min(private[id], n); take > 0 {
			private.add(id, -take)
			if len(private) == 0 {
				delete(x.Vault, t.p.ID)
			}
			t.q.Vault.add(id, -take)
			n -= take
		}
		if n == 0 {
			return ""
		}
	}
	if direct && t.req.Mode == "barge" {
		if !validSector(x.Realm) || !validPort(x.Realm) || x.Realm != t.p.sector {
			return "本星系没有常规驳运服务"
		}
		t.q.Port = x.Realm
		t.q.Changes.add(id, -n)
		t.q.Charge += max(15, int(math.Ceil(float64(n)*float64(product(id).Volume)/4000)))
		return ""
	}
	return t.supplyStead(x, id, -n)
}
