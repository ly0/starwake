package sim

import "fmt"

// Three sockets in the planet's approach grid. The magazine and warheads
// are ordinary bastion equipment. A remote landing does not move the ship
// to a safe pocket or create another ship to charge for a loss.
const (
	ringRack          = 5394
	ringRound         = 8324
	ringRange         = 90 // km
	ringWarmup  int64 = 45
	ringWarning int64 = 18
	ringHull          = 2000
	ringShield        = 800
	ringQuiet   int64 = 60
)
const (
	stayCold = iota
	lawOnly
	blockade
)

var ringOrders = [...]string{"待机", "执法", "封锁"}

// No inventory snapshot or target identity is saved in the tower.
// Next is the earliest time another shot can clear the launcher, including
// after relogging or a sector going to sleep. All clocks here are seconds.
type orbitalBattery struct {
	ID     int64 `json:"id"`
	Built  int64 `json:"built"`
	Ready  int64 `json:"ready"`
	Next   int64 `json:"next,omitempty"`
	Hot    int64 `json:"hot,omitempty"`
	Mode   int   `json:"mode"`
	Ammo   int   `json:"ammo"`
	Wounds int   `json:"wounds"`
}

func ringLimit() int    { return wallCapacity(product(ringRack), product(ringRound)) }
func ringReload() int64 { return int64((product(ringRack).n("reloadMS") + 999) / 1000) }
func (l *ledger) validBatteries(d *planetDistrict, used map[int64]bool) bool {
	for _, x := range d.Batteries {
		if x == nil {
			continue
		}
		if x.ID <= 0 || x.ID > l.Serial || used[x.ID] || l.Yards[x.ID] != nil || x.Built <= 0 || x.Ready != x.Built+ringWarmup || x.Ready > 1<<52 ||
			x.Next < 0 || x.Next > 1<<52 || x.Hot < 0 || x.Hot > 1<<52 || x.Mode < stayCold || x.Mode > blockade || x.Mode == blockade && territorySecurity(d.Realm) > 0 ||
			x.Mode != stayCold && d.Owner == 0 || x.Ammo < 0 || x.Ammo > ringLimit() || x.Wounds < 0 || x.Wounds >= ringHull+ringShield {
			return false
		}
		used[x.ID] = true
	}
	return true
}
func (d *planetDistrict) safeBatteries() int {
	n := 0
	for i, old := range d.Batteries {
		if old == nil {
			continue
		}
		x := *old
		x.Mode = stayCold
		d.Batteries[i] = &x
		n++
	}
	return n
}
func (d *planetDistrict) poweredBy(anchor *stead, now int64) bool {
	return d != nil && d.Owner > 0 && groundLink(anchor, now) && anchor.Corporation == d.Owner && anchor.Realm == d.Realm && anchor.Planet == d.Planet
}
func (x *orbitalBattery) active(now int64) bool {
	return x != nil && x.Ready <= now && x.Ammo > 0 && x.Mode != stayCold
}

type ringTower struct {
	ID     int64  `json:"id"`
	Ready  int64  `json:"ready"`
	Next   int64  `json:"next,omitempty"`
	Hot    int64  `json:"hot,omitempty"`
	Mode   int    `json:"mode"`
	Ammo   int    `json:"ammo"`
	HP     int    `json:"hp"`
	Status string `json:"status"`
}
type ringReport struct {
	Rack     int           `json:"rack"`
	Round    int           `json:"round"`
	Limit    int           `json:"limit"`
	Range    int           `json:"range"`
	Maximum  int           `json:"max"`
	Warmup   int64         `json:"warmup"`
	Warning  int64         `json:"warning"`
	Reload   int64         `json:"reload"`
	Blockade bool          `json:"blockade"`
	Link     bool          `json:"link"`
	Block    string        `json:"block,omitempty"`
	Sites    [3]*ringTower `json:"sites"`
}

func (t *workTx) ringReading(d *planetDistrict, x *stead, r *districtRead, realm int) ringReport {
	v := ringReport{Rack: ringRack, Round: ringRound, Limit: ringLimit(), Range: ringRange, Maximum: ringHull + ringShield,
		Warmup: ringWarmup, Warning: ringWarning, Reload: ringReload(), Blockade: territorySecurity(realm) <= 0, Link: d.poweredBy(x, t.now)}
	if d == nil || d.Owner == 0 {
		v.Block = "须先完成行星申领"
		return v
	}
	if !r.Title.Manager {
		v.Block = "请由领有军团的团长或执行官到本星系调度"
	} else if !v.Link {
		v.Block = "轨道控制中断 · 防御台停机"
	}
	for i, a := range d.Batteries {
		if a == nil {
			continue
		}
		s := ringTower{ID: a.ID, Mode: a.Mode, Ready: a.Ready, HP: v.Maximum - a.Wounds, Status: ringOrders[a.Mode], Ammo: -1}
		if r.Title.Member {
			s.Ammo, s.Next, s.Hot = a.Ammo, a.Next, a.Hot
		}
		switch {
		case !v.Link:
			s.Status = "失联"
		case a.Ready > t.now:
			s.Status = "施工"
		case a.Mode == stayCold:
			s.Status = "待机"
		case a.Ammo <= 0:
			s.Status = "缺弹"
		case a.Next > t.now:
			s.Status = "装填"
		}
		v.Sites[i] = &s
	}
	return v
}
func (t *workTx) ringOrder() string {
	h, p, r, q := t.h, t.p, t.req, t.q
	realm, no, i := r.Sector, r.Planet, r.Slot
	if h.SurveySchool || schoolSpace(realm) || !stationWorld(realm, no) || i < 0 || i >= 3 {
		return "请选择可设防的行星和轨位"
	}
	d0 := h.district(realm, no)
	g := h.Network.member(p.ID)
	if why := t.districtRank(g, realm); why != "" {
		return why
	}
	if d0 == nil || d0.Owner != g.ID {
		return "须由本行星所有军团管理近轨防御"
	}
	if d0.Revision >= 1<<30 {
		return "行星登记已满"
	}
	x := h.planetAnchor(realm, no)
	if !d0.poweredBy(x, t.now) {
		return "需要同时控制在线海关或吊港"
	}
	d := *d0
	prev := d.Batteries[i]
	title := fmt.Sprintf("%s · %c 轨防御台", outerName(realm, no), 'A'+i)
	q.Scale, q.Service = d.Revision, g.ID
	// Match the buildLanding contract. A docked operator supplies the
	// station locker. An operator in the approach grid supplies real cargo.
	handoff := func(items stockpile) string {
		switch {
		case p.Docked && t.local >= 0:
			q.Changes = items
		case t.overPlanet(realm, no) && !p.crossing() && p.Action == "idle":
			q.Cargo = items
		default:
			return "请在本星系空间站或该行星轨道交割装备"
		}
		return ""
	}
	if r.Action == "ringDeploy" {
		if prev != nil || r.Ticket != x.ID || t.item == nil || t.item.ID != ringRack {
			return "轨位占用、轨道变更或发射器不符"
		}
		if h.otherSovereign(g, realm) {
			return "该星系由其他阵营持有主权"
		}
		if why := handoff(stockpile{ringRack: -1}); why != "" {
			return why
		}
		q.Label = "部署 · " + title
		q.Wait = int(ringWarmup)
		q.Warning = fmt.Sprintf("消耗 %s × 1，%d 秒后建成。防御台默认待机，须装入城防导弹并设定交战规则。", product(ringRack).Name, ringWarmup)
		t.apply = func(_ *holding) {
			d.Batteries[i] = &orbitalBattery{ID: h.next(), Built: t.now, Ready: t.now + ringWarmup}
			h.publishDistrict(&d)
			g.note(t.now, p.sector, p.ship.Name+" · "+q.Label, 0)
		}
		return ""
	}
	if prev == nil || prev.ID != r.Ticket {
		return "近轨防御台已变化"
	}
	a := *prev
	if a.Ready > t.now {
		return "请等待防御台建成"
	}
	d.Batteries[i] = &a
	switch r.Action {
	case "ringLoad":
		if t.item == nil || t.item.ID != ringRound || r.Count < 1 || r.Count > ringLimit()-a.Ammo {
			return "请核对导弹种类、数量与剩余弹仓"
		}
		if t.now < a.Next {
			return "请等待本次发射或装填结束"
		}
		if why := handoff(stockpile{ringRound: -r.Count}); why != "" {
			return why
		}
		a.Ammo += r.Count
		a.Next = t.now + ringReload()
		q.Wait = int(ringReload())
		q.Label = fmt.Sprintf("%s · 装入 %d 枚轻型城防导弹", title, r.Count)
		q.Warning = fmt.Sprintf("转入军团弹仓，装填期间停火 %d 秒。装填后 %d / %d 枚。", ringReload(), a.Ammo, ringLimit())
	case "ringOrder":
		if r.Node < stayCold || r.Node > blockade || r.Node == a.Mode {
			return "请选择不同的交战规则"
		}
		if r.Node == blockade && territorySecurity(realm) > 0 {
			return "只有零安和无安保空间可执行封锁"
		}
		if r.Node != stayCold && a.Ammo == 0 {
			return "请先装填城防导弹"
		}
		a.Mode = r.Node
		q.Label = title + " · " + ringOrders[r.Node]
		q.Warning = []string{"停止锁定并解除在途制导。", "仅打击现行治安规则允许交战的嫌犯、罪犯和法外舰船。", "拦截无公共港许可的非盟舰及执法目标。"}[r.Node] + " 不攻击本军团、同盟、太空舱和受保护的舰船。"
	case "ringRepair", "ringReturn":
		if a.Mode != stayCold || a.Hot > t.now || a.Next > t.now {
			return "须先待机并脱离交战 60 秒"
		}
		if r.Action == "ringRepair" {
			if a.Wounds <= 0 {
				return "防御台已完好"
			}
			q.Charge = 5 * a.Wounds
			q.Label = fmt.Sprintf("%s · 修复 %d 点", title, a.Wounds)
			a.Wounds = 0
		} else {
			if a.Wounds > 0 {
				return "请先修复防御台"
			}
			stock := stockpile{ringRack: 1}
			if a.Ammo > 0 {
				stock[ringRound] = a.Ammo
			}
			if why := handoff(stock); why != "" {
				return why
			}
			d.Batteries[i] = nil
			q.Label = title + " · 回收"
			q.Warning = fmt.Sprintf("发射器和剩余 %d 枚导弹转入你的私人库存，该轨位将失去防御。", a.Ammo)
		}
	default:
		return "未知近轨防御指令"
	}
	t.apply = func(_ *holding) {
		h.publishDistrict(&d)
		g.note(t.now, p.sector, p.ship.Name+" · "+q.Label, 0)
	}
	return ""
}
