package sim

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// All prices, resources, timeouts and stage changes are projections of the
// current grid + ledger. A report is also the only source of a signature for
// the second click. State-affecting closures only run on the latter path.
type workRequest struct {
	Blueprint       int64            `json:"blueprint,omitempty"`
	Feed            string           `json:"feed,omitempty"`
	Dispatch        string           `json:"dispatch,omitempty"`
	Bin             string           `json:"bin,omitempty"`
	Site            *sitePlan        `json:"site,omitempty"`
	Profile         int64            `json:"profile,omitempty"`
	ProfileRevision int64            `json:"profileRevision,omitempty"`
	Moon            int              `json:"moon,omitempty"`
	Sequence        uint32           `json:"sequence,omitempty"`
	Action          string           `json:"action,omitempty"`
	Page            string           `json:"page,omitempty"`
	Mode            string           `json:"mode,omitempty"`
	Count           int              `json:"count,omitempty"`
	Price           int              `json:"price,omitempty"`
	Days            int              `json:"days,omitempty"`
	Ticket          int64            `json:"ticket,omitempty"`
	Port            int              `json:"port,omitempty"`
	Node            int              `json:"node,omitempty"`
	Slot            int              `json:"slot,omitempty"`
	Link            int              `json:"link,omitempty"`
	Sector          int              `json:"sector,omitempty"`
	Planet          int              `json:"planet,omitempty"`
	Longitude       int              `json:"longitude,omitempty"`
	Course          int              `json:"course,omitempty"`
	Aim             string           `json:"aim,omitempty"`
	X               int              `json:"x,omitempty"`
	Y               int              `json:"y,omitempty"`
	Z               int              `json:"z,omitempty"`
	Path            []int            `json:"path,omitempty"`
	Birth           EnrollmentChoice `json:"birth,omitzero"`
}
type workQuote struct {
	Registry    int               `json:"registry,omitempty"`
	Grading     *millFactors      `json:"grading,omitempty"`
	Debit       *printDebit       `json:"debit,omitempty"`
	Cut         *scrapCut         `json:"cut,omitempty"`
	Factory     *factoryReceipt   `json:"factory,omitempty"`
	Production  *productionRecord `json:"production,omitempty"`
	Fitting     *fitTransfer      `json:"fitting,omitempty"`
	Plant       *fitChange        `json:"plant,omitempty"`
	Registered  *prismDeposit     `json:"registered,omitempty"`
	Terms       *prismTerms       `json:"terms,omitempty"`
	Piece       *prismPiece       `json:"piece,omitempty"`
	Office      *portInvoice      `json:"office,omitempty"`
	Crew        []routeRevision   `json:"crew,omitempty"`
	Connections []crewLane        `json:"connections,omitempty"`
	Host        string            `json:"host,omitempty"`
	Vault       stockpile         `json:"vault,omitempty"`
	Service     int64             `json:"service,omitempty"`
	Bulk        stockpile         `json:"bulk,omitempty"`
	Action      string            `json:"action"`
	Label       string            `json:"label"`
	Key         string            `json:"key,omitempty"`
	Blocked     string            `json:"blocked,omitempty"`
	Port        int               `json:"port"`
	Charge      int               `json:"charge"`
	Credit      int               `json:"credit"`
	Clear       int               `json:"clear"`
	Left        int               `json:"left"`
	Fills       []parcelFill      `json:"fills,omitempty"`
	Changes     stockpile         `json:"changes,omitempty"`
	Cargo       stockpile         `json:"cargo,omitempty"`
	Wait        int               `json:"wait,omitempty"`
	Warning     string            `json:"warning,omitempty"`
	Scale       int               `json:"scale,omitempty"`
	Mounts      *instrumentPanel  `json:"mounts,omitempty"`
}
type workView struct {
	MillBerth   int64             `json:"millBerth,omitempty"`
	MillStock   stockpile         `json:"millStock,omitempty"`
	Cutting     *salvageCard      `json:"cutting,omitempty"`
	Made        *prismPiece       `json:"made,omitempty"`
	Holds       *bayManifest      `json:"holds,omitempty"`
	Shipyard    *assemblyPlan     `json:"shipyard,omitempty"`
	Binder      *binderSpec       `json:"binder,omitempty"`
	Mill        *millWindow       `json:"mill,omitempty"`
	Factory     *millWindow       `json:"factory,omitempty"`
	Service     *roadsideService  `json:"service,omitempty"`
	Assay       *assayDesk        `json:"assay,omitempty"`
	Type        string            `json:"type"`
	Time        int64             `json:"time"`
	Ref         int64             `json:"ref"`
	Port        int               `json:"port"`
	Sector      int               `json:"sector"`
	Docked      bool              `json:"docked"`
	Protected   bool              `json:"protected"`
	Item        int               `json:"item"`
	Balance     int               `json:"balance"`
	Proceeds    int               `json:"proceeds"`
	Vendor      int               `json:"vendor"`
	Discount    int               `json:"discount"`
	Reclaim     int               `json:"reclaim"`
	Ready       string            `json:"ready,omitempty"`
	Room        int               `json:"room"`
	Cargo       stockpile         `json:"cargo,omitempty"`
	CargoLitres int               `json:"cargoLitres,omitempty"`
	Reserved    stockpile         `json:"reserved,omitempty"`
	Stock       stockpile         `json:"stock,omitempty"`
	Other       map[int]stockpile `json:"other,omitempty"`
	Orders      []partListing     `json:"orders,omitempty"`
	Open        []partListing     `json:"open,omitempty"`
	Receipts    []receipt         `json:"receipts,omitempty"`
	Tape        []printTick       `json:"tape,omitempty"`
	Ranks       [subjectCount]int `json:"ranks"`
	Index       []priceBand       `json:"index,omitempty"`
	Pages       map[string]any    `json:"pages,omitempty"`
	Request     workRequest       `json:"request"`
	Quote       *workQuote        `json:"quote,omitempty"`
	Message     string            `json:"message,omitempty"`
	Done        string            `json:"done,omitempty"`
}
type workTx struct {
	party  []string
	p      *pilot
	z      *sector
	h      *clearingHouse
	a      *holding
	now    int64
	local  int
	req    workRequest
	view   *workView
	q      *workQuote
	item   *article
	record string
	apply  func(*holding) // never installed on the ledger by a preview
}

func (z *sector) workbench(p *pilot, c Command, now int64, commit bool) []byte {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	h.Markets.expireParcels(p.ID, now)
	h.advanceLands(p.ID, now)
	req := workRequest{}
	if c.Work != nil {
		req = *c.Work
	}
	build := func() *workTx {
		z := p.grid
		a := h.Markets.Investors[p.ID]
		port := p.berth()
		if !p.Docked || !validPort(port) {
			port = -1
		}
		v := &workView{Type: "workshop", Time: now, Ref: a.articleOrder(), Port: port, Sector: p.sector, Docked: p.Docked, Protected: schoolSpace(p.sector), Item: c.Item, Balance: p.Credits, Proceeds: a.clearing(), Room: p.room(), Stock: a.kits(port), Cargo: p.Load, Reserved: p.reservedTubes(), CargoLitres: p.holdLitres(p.Load), Request: req, Pages: map[string]any{}}
		tx := &workTx{party: c.Party, p: p, z: z, h: h, a: a, now: now, local: port, req: req, view: v, item: product(c.Item)}
		tx.populate(c)
		if req.Action != "" {
			tx.prepare()
		}
		return tx
	}
	tx := build()
	if commit {
		q := tx.q
		msg, done := "请选择要执行的操作", ""
		switch {
		case q == nil:
		case q.Blocked != "":
			msg = q.Blocked
		case c.Origin != tx.local+1 || c.Ref != tx.view.Ref+1 || q.Key == "" || c.Target != q.Key:
			msg = "库存、航行状态或交割条件已变化，请重新核对"
		default:
			tx.sign()
			msg, done = q.Label, q.Action
			req.Action = ""
			tx = build()
			if done == "prismCreate" {
				tx.view.Made = q.Piece
			}
		}
		tx.view.Message, tx.view.Done = msg, done
		p.notice(msg)
	}
	// All pointer-backed views, including the warehouse and production queues,
	// are encoded while their owner still holds both locks.
	data, err := json.Marshal(tx.view)
	if err != nil {
		panic(err)
	}
	return data
}
func (t *workTx) populate(c Command) {
	v, p, a, m := t.view, t.p, t.a, &t.h.Markets
	for i := range v.Ranks {
		v.Ranks[i] = p.subject(i)
	}
	if v.Port >= 0 && t.item != nil {
		if !t.item.Field {
			v.Vendor = t.item.Price
		} else if t.item.Branch == "prize" || t.item.Role == "product" || t.item.Role == "moon" || t.item.Role == "crystal" {
			v.Reclaim = max(1, t.item.Price*7/10)
		}
	}
	if t.item != nil {
		v.Ready = p.unmet(t.item.Need)
		v.Shipyard = t.keelSheet(nil, t.item, max(1, min(1000, t.req.Count)))
		v.Binder = binderFor(t.item.ID)
		v.Cutting = t.salvageCard()
		if rawPrism(t.item) {
			v.Mill = t.millTerms(nil)
			if x := t.refineSite(); x != nil {
				v.Factory = t.millTerms(x)
			}
		}
		if t.item.Branch == "prize" && t.item.Role == "blue" {
			t.coreQuote()
		}
	}
	if p.Citadel != 0 && (t.req.Page == "stead" || millOrderAction(t.req.Action)) {
		v.MillBerth = p.Citadel
		if home := t.refineSite(); home != nil {
			v.MillStock = home.Vault[p.ID]
		}
	}
	if c.Value == 1 || t.req.Page == "market" {
		v.Index = t.z.marketIndex(p, t.now)
	}
	if a != nil {
		v.Other = map[int]stockpile{}
		for port, b := range a.Vaults {
			if port != v.Port && len(b.Kits) > 0 {
				v.Other[port] = b.Kits
			}
		}
		for _, r := range a.Tape {
			if product(r.Item) != nil {
				v.Receipts = append(v.Receipts, r)
			}
		}
	}
	for port, book := range m.Venues {
		local := t.z.marketsAt(port)
		if port == v.Port && t.item != nil {
			v.Tape = book.PartActivity[c.Item-partOffset]
		}
		for _, o := range book.Orders {
			if o.Item < articleStart || o.Expires <= t.now {
				continue
			}
			if o.Owner == p.ID {
				v.Open = append(v.Open, o.publicListing(port, p.ID))
			}
			if local && o.Item == c.Item {
				v.Orders = append(v.Orders, o.publicListing(port, p.ID))
			}
		}
	}
	slices.SortFunc(v.Open, func(x, y partListing) int { return int(y.ID - x.ID) })
	slices.SortFunc(v.Orders, orderPriority)
	v.Pages["academic"] = p.academicPage(t.now)
	if t.req.Page == "clinic" || t.req.Action == "ward" || t.req.Action == "reclaimStarter" {
		v.Pages["ward"] = t.wardReport()
	}
	if t.req.Page == "consulate" || t.req.Action == "barter" {
		v.Pages["consulate"] = t.desk()
	}
	v.Service = t.nearestService()
	if t.req.Page == "prism" || prismAction(t.req.Action) {
		t.prismBoard()
	}
	if p.Citadel != 0 && (t.req.Page == "systems" || rackOrder(t.req.Action)) {
		if x := t.h.yard(p.Citadel, t.now); t.atCitadel(x) && x.permitted(t.h, p.ID, "refit") {
			v.Stock = x.Vault[p.ID]
			v.Vendor, v.Reclaim = 0, 0
		}
	}
	if t.req.Page == "survey" || t.req.Page == "systems" || strings.HasPrefix(t.req.Action, "rack") || t.req.Action == "supplyScan" || t.item != nil && (t.item.Branch == "kit" || t.item.Group == "electronic" || t.item.Group == "capital") {
		v.Pages["instruments"] = p.scienceView()
	}
	if t.req.Page == "wing" || strings.HasPrefix(t.req.Action, "bay") || t.item != nil && t.item.Group == "drone" {
		v.Pages["wing"] = p.airReport(t.now)
	}
	if t.req.Page == "stead" || strings.HasPrefix(t.req.Action, "yard") {
		t.listYards()
	}
	if t.req.Page == "holds" {
		v.Holds = t.bayLedger()
	}
	if t.req.Page == "planet" || strings.HasPrefix(t.req.Action, "pi") || t.req.Action == "buildLanding" {
		t.mapPlanet()
	}
}

func (t *workTx) prepare() {
	p, a, r := t.p, t.a, t.req
	t.q = &workQuote{Port: t.local, Action: r.Action}
	t.view.Quote = t.q
	q := t.q
	aimLimit := 88
	if r.Action == "yardRename" {
		aimLimit = 24 * 4 // 24 Unicode code points, including supplementary characters.
	}
	if len(r.Bin) > 16 || r.Profile < 0 || r.Profile > 1<<52 || r.ProfileRevision < 0 || r.ProfileRevision > 1<<52 || len(r.Action) > 32 || len(r.Aim) > aimLimit || len(r.Mode) > 32 || len(r.Path) > 48 || len(r.Page) > 24 || r.Ticket < 0 || r.Ticket > 1<<52 || r.Price < 0 || r.Price > tradeCeiling || r.Count < 0 || r.Count > maxDeposit || r.Days < 0 || r.Days > 90 {
		q.Blocked = "参数超出范围"
		return
	}
	if t.view.Ref >= maxEquipmentOrder || t.h.Serial >= 1<<52-100 {
		q.Blocked = "账本站点已达上限"
		return
	}
	if r.Feed != "" && (r.Action != "yardBuild" || len(r.Feed) > 16 || r.Mode != "") ||
		r.Dispatch != "" && ((r.Action != "yardBuild" && r.Action != "yardDeliver") || (r.Dispatch != "local" && r.Dispatch != "private")) {
		q.Blocked = "生产交割仓库无效"
		return
	}
	if r.Bin != "" && (r.Action != "yardFit" && r.Action != "yardRemove" || r.Bin != "private" && r.Bin != "shared") {
		q.Blocked = "装配仓库来源无效"
		return
	}
	q.Blocked = t.plan()
	if q.Blocked != "" {
		return
	}
	if q.Label == "" || q.Charge < 0 || q.Credit < 0 || q.Charge > maxBalance || q.Credit > maxBalance {
		q.Blocked = "该操作暂时不可用"
		return
	}
	if p.Credits < q.Charge {
		q.Blocked = fmt.Sprintf("还需要 %d CR", q.Charge-p.Credits)
		return
	}
	if p.Credits-q.Charge > maxBalance-q.Credit {
		q.Blocked = "钱包空间不足"
		return
	}
	if len(q.Changes) > 0 {
		if !validPort(q.Port) {
			q.Blocked = "必须在空间站交割"
			return
		}
		stock := a.kits(q.Port)
		for id, n := range q.Changes {
			if product(id) == nil || n > 0 && stock[id] > warehouseCeiling(id)-n {
				q.Blocked = "站内仓储空间不足"
				return
			}
			if stock[id]+n < 0 {
				q.Blocked = fmt.Sprintf("本站还缺 %s × %d", product(id).Name, -n-stock[id])
				return
			}
		}
	}
	if len(q.Bulk) > 0 {
		truss := p.Truss.copy()
		for k, n := range q.Bulk {
			if p.Active != 5 || !isBulk(product(k)) || truss[k]+n < 0 || truss[k]+n > maxDeposit {
				q.Blocked = "远岫货架库存不足或不接受该货物"
				return
			}
			truss.add(k, n)
		}
		if truss.space() > towLimit {
			q.Blocked = "专用货架容积不足"
			return
		}
	}
	if extra := q.paperSpace(); len(q.Cargo) > 0 || extra > 0 {
		cargo := p.Load.copy()
		for id, n := range q.Cargo {
			if product(id) == nil || cargo[id]+n < 0 || cargo[id]+n > maxDeposit {
				q.Blocked = "船舱中没有足量物资或已满"
				return
			}
			if n < 0 && cargo[id]+n < p.reserved(id) {
				q.Blocked = "部分探针已装填或在外，请在勘探阵列收回并卸载"
				return
			}
			cargo.add(id, n)
		}
		if p.holdSpace(cargo)-p.holdSpace(p.Load)+extra > p.room() {
			q.Blocked = "船舱空间不足"
			return
		}
	}
	// Sign *material* terms. No wall clock, changing velocity or user-supplied
	// estimate is used as an authorization. Movement checks are run once more.
	data, _ := json.Marshal([]any{p.ID, p.Active, p.sector, t.z.info.Orbit, t.local, t.view.Ref, t.view.Item, r, q})
	sum := sha256.Sum256(data)
	q.Key = hex.EncodeToString(sum[:16])
}
func (s stockpile) space() int { return (s.litres() + 999) / 1000 }
func (t *workTx) sign() {
	q, p := t.q, t.p
	a := t.h.Markets.account(p.ID)
	a.Deals++
	p.Credits += q.Credit - q.Charge
	for id, n := range q.Changes {
		a.at(q.Port).addTraded(id, n)
	}
	for k, n := range q.Bulk {
		p.Truss.add(k, n)
	}
	if len(q.Cargo) != 0 {
		prev := p.holdSpace(p.Load)
		for id, n := range q.Cargo {
			p.Load.add(id, n)
		}
		p.openCases()
		p.Freight += p.holdSpace(p.Load) - prev
	}
	if t.apply != nil {
		t.apply(a)
		// A confirmed ground edit invalidates any outstanding conveyance.
		r := t.req
		if strings.HasPrefix(r.Action, "pi") && r.Profile == 0 && !orbitalPickup(r.Action) && r.Action != "piConsign" {
			if d := t.h.district(r.Sector, r.Planet); d != nil {
				next := *d
				t.h.publishDistrict(&next)
			}
		}
	}
	if t.record != "" {
		n := t.req.Count
		price := (q.Charge + q.Credit) / n
		a.note(receipt{t.h.next(), t.now, q.Port, t.item.ID, n, price, t.record, q.Credit - q.Charge})
		t.h.Markets.exchange(q.Port, t.now).tick(t.item.ID, printTick{t.now, price, n, t.record})
	}
	p.write(t.now, q.Label, q.Credit-q.Charge)
}
func (t *workTx) plan() string {
	r, p := t.req, t.p
	if prismAction(r.Action) {
		return t.prismPlan()
	}
	if p.Citadel != 0 && rackOrder(r.Action) {
		return t.privateFitting()
	}
	if p.Citadel != 0 && r.Action != "reclaimStarter" && !millOrderAction(r.Action) {
		if !strings.HasPrefix(r.Action, "yard") || r.Ticket != p.Citadel || !t.atCitadel(t.h.Yards[r.Ticket]) {
			return "当前停靠在城塞，请在本城塞使用本地服务"
		}
		switch r.Action {
		case "yardLoad", "yardLand", "yardDeploy", "yardFill", "yardEmpty", "yardSignal", "yardRelease", "yardLeap":
			return "此项不属于城塞站内服务"
		}
	}
	if p.siphoning() && (r.Action == "yardLeap" || r.Action == "yardLink" || r.Action == "yardSignal" || r.Action == "swap") {
		return "试剂接入约束中，不能转场或连接信标"
	}
	if p.fastening(t.now) && (r.Action == "swap" || r.Action == "yardSignal" || r.Action == "yardLeap") {
		return "连接分析台期间无法转场"
	}
	if p.veiled() && r.Action != "barter" {
		return "请先解除光隐再交割"
	}
	if p.SlingMS > 0 {
		return "转接完成后才能交割"
	}
	if millOrderAction(r.Action) {
		return t.fractionate()
	}
	switch r.Action {
	case "yardLaunchShip", "yardShipIn", "yardShipOut", "yardKitIn", "yardKitOut", "yardOreIn", "yardOreOut":
		return t.holdPlan()
	case "salvageCut":
		return t.salvageCut()
	case "keelStart":
		return t.startStationKeel()
	case "barter":
		return t.barter()
	case "yardFill", "yardEmpty", "yardSignal":
		return t.signalPlan()
	case "fieldFit":
		if t.local >= 0 || p.Docked {
			return "请使用港内整备"
		}
		return t.fieldWork(t.mobileFit)
	case "supplyScan", "rackMount", "rackDark", "rackLeave", "rackOn", "rackOff":
		return t.fieldWork(t.instrumentPlan)
	case "register":
		if p.Registry != nil || !r.Birth.valid() {
			return "出身已登记或档案缺失"
		}
		t.q.Label = "完成学院登记"
		t.q.Warning = "登记永久有效，保留原有技能、资产和停靠站"
		t.apply = func(_ *holding) { p.registerAt(r.Birth, p.sector, t.now, true) }
		return ""
	case "reclaimStarter":
		return t.reclaimStarter()
	case "ward", "inject", "train", "pause", "remove", "study", "award", "implant", "extract", "dose", "clone", "swap", "retire":
		return t.schoolPlan()
	case "dealer", "redeem", "bid", "ask", "takeAsk", "takeBid", "cancel", "settle", "load", "store":
		return t.tradePlan()
	}
	if strings.HasPrefix(r.Action, "yard") {
		return t.yardPlan()
	}
	if strings.HasPrefix(r.Action, "bay") {
		if r.Action == "bayIn" || r.Action == "bayOut" || r.Action == "bayFill" {
			return t.fieldWork(t.bayPlan)
		}
		return t.bayPlan()
	}
	if r.Action == "monument" {
		return t.monumentOrder()
	}
	if r.Action == "plantBuild" || r.Action == "plantSwitch" || r.Action == "plantSend" {
		return t.plantOrder()
	}
	if strings.HasPrefix(r.Action, "ring") {
		return t.ringOrder()
	}
	if r.Action == "planetClaim" || r.Action == "planetPolicy" {
		return t.titleOrder()
	}
	if r.Action == "buildLanding" {
		return t.buildLanding()
	}
	if strings.HasPrefix(r.Action, "pi") {
		return t.colonyPlan()
	}
	return "未知事务"
}
