package sim

import (
	"cmp"
	"errors"
	"fmt"
	"maps"
	"math"
	"slices"
)

// The territory ledger uses UTC seconds. Only successfully harvested litres
// and hostile ships actually killed enter the activity history. Our progression
// curve is tuned to the ore lots, patrols and operations available in Starwake.
const (
	sovDay         int64 = 86400
	capitalLead          = 7 * sovDay
	capitalHold          = 30 * sovDay
	defenseCeiling       = 60
)

var (
	strategicMarks = [6]int{0, 7, 21, 35, 65, 100}
	militaryMarks  = [6]int{0, 20, 60, 140, 300, 620}
	industryMarks  = [6]int{0, 5000, 15000, 35000, 75000, 155000}
	strategicBonus = [6]int{0, 4, 6, 8, 9, 10}
	activityBonus  = [6]int{0, 6, 12, 17, 21, 25}
)

// Persist independently locked windows. A new day's opening is determined
// at the preceding midpoint, before same-second activity or a manual change.
// Duration uses integral seconds and a multiplier expressed in tenths.
type watchPeriod struct {
	Mid    int64 `json:"mid"`
	Factor int   `json:"factor"`
}

func (q watchPeriod) half() int64         { return (324000 + int64(q.Factor)/2) / int64(q.Factor) }
func (q watchPeriod) opens() int64        { return q.Mid - q.half() }
func (q watchPeriod) closes() int64       { return q.Mid + q.half() }
func (q watchPeriod) open(now int64) bool { return q.Mid > 0 && now >= q.opens() && now < q.closes() }
func (q watchPeriod) valid() bool {
	return q.Mid > 0 && q.Mid < 1<<44 && q.Mid%3600 == 0 && q.Factor >= 10 && q.Factor <= defenseCeiling
}

type sectorWatch struct {
	Ports     []disposition `json:"ports,omitempty"`
	lastAlarm int64
	Secure    int64       `json:"secure,omitempty"`
	Scuttle   int64       `json:"scuttle,omitempty"`
	Hub       int64       `json:"hub"`
	League    int64       `json:"league"`
	Since     int64       `json:"since"`
	At        int64       `json:"at"`
	Fleet     float64     `json:"fleet"`
	Ore       float64     `json:"ore"`
	Kills     int64       `json:"kills"`
	Litres    int64       `json:"litres"`
	Override  int         `json:"override,omitempty"` // 0 inherits, 1..24 selects UTC 0..23
	Through   int64       `json:"through,omitempty"`
	Clock     watchPeriod `json:"clock"`
	Next      watchPeriod `json:"next,omitzero"`
}

// Persist seat addresses as realm + 1. Zero means no choice, not sector zero.
type senateSeat struct {
	// Old records stored a 90-day expiry in Cooldown. Mark only records
	// that already express a 30-day voluntary move.
	Monthly   bool  `json:"monthly,omitempty"`
	Vacant    int64 `json:"vacant,omitempty"`
	Realm     int   `json:"realm,omitempty"`
	To        int   `json:"to,omitempty"`
	Effective int64 `json:"effective,omitempty"`
	Cooldown  int64 `json:"cooldown,omitempty"`
	Prime     int   `json:"prime,omitempty"`
}

func (s senateSeat) hour() int {
	if s.Prime == 0 {
		return 12
	}
	return s.Prime - 1
}
func (d *sectorWatch) hour(a *alliance) int {
	if d.Override > 0 {
		return d.Override - 1
	}
	return a.Seat.hour()
}
func (d *sectorWatch) balances(t int64) (float64, float64) {
	// Observation never truncates fractional credits or restarts decay.
	weight := math.Pow(.99, float64(max(t-d.At, 0))/3600)
	return d.Fleet * weight, d.Ore * weight
}
func watchLevel(value float64, marks [6]int) int {
	for n := 5; n > 0; n-- {
		if value >= float64(marks[n]) {
			return n
		}
	}
	return 0
}
func (d *sectorWatch) levels(t int64) (int, int, int) {
	fleet, ore := d.balances(t)
	return watchLevel(float64(t-d.Since)/86400, strategicMarks), watchLevel(fleet, militaryMarks), watchLevel(ore, industryMarks)
}
func (d *sectorWatch) factor(t int64, seat bool) int {
	s, m, i := d.levels(t)
	v := 10 + strategicBonus[s] + activityBonus[m] + activityBonus[i]
	if seat {
		v += 20
	}
	return min(defenseCeiling, v)
}
func (d *sectorWatch) start(a *alliance, realm int, now int64) {
	// Include the tail of a window which crossed UTC midnight.
	q := watchPeriod{now/sovDay*sovDay + int64(d.hour(a))*3600 - sovDay, d.factor(now, a.Seat.Realm == realm+1)}
	for q.closes() <= now {
		q.Mid += sovDay
	}
	d.Clock = q
}
func (d *sectorWatch) lockAfter(q watchPeriod, a *alliance, realm int) watchPeriod {
	mid := q.Mid + sovDay
	if d.Through <= q.Mid {
		mid = q.Mid/sovDay*sovDay + int64(d.hour(a))*3600
		// Never overlap two maximum-duration windows during a time-zone change.
		for mid < q.Mid+18*3600 {
			mid += sovDay
		}
		d.Through = 0
	}
	return watchPeriod{mid, d.factor(q.Mid, a.Seat.Realm == realm+1)}
}
func (d *sectorWatch) advance(a *alliance, realm int, t int64) {
	if d.Clock.Mid == 0 {
		d.start(a, realm, d.Since)
	}
	for d.Clock.Mid <= t {
		if d.Next.Mid == 0 {
			d.Next = d.lockAfter(d.Clock, a, realm)
		}
		if d.Clock.closes() > t {
			break
		}
		d.Clock, d.Next = d.Next, watchPeriod{}
		// All intermediate days have passed without any ledger mutation. Their
		// lock values can be reconstructed directly from the same activity epoch.
		if d.Through == 0 && d.Clock.Mid%86400 == int64(d.hour(a))*3600 && t > d.Clock.Mid+3*sovDay {
			d.Clock.Mid += ((t-d.Clock.Mid)/sovDay - 2) * sovDay
			d.Clock.Factor = d.factor(d.Clock.Mid-sovDay, a.Seat.Realm == realm+1)
		}
	}
}
func (d *sectorWatch) delayChange(now int64) {
	d.Through = d.Clock.Mid
	if d.Clock.opens() <= now {
		d.Through += sovDay
		if d.Next.Mid != 0 {
			d.Through = d.Next.Mid
		}
	}
}

func (l *ledger) validateDefense() error {
	for i, d := range l.Watches {
		if d == nil || !validSector(i) || d.Secure < 0 || d.Secure >= 1<<44 || d.Scuttle < 0 || d.Scuttle >= 1<<44 || d.League <= 0 || d.Hub < 1 {
			return errors.New("invalid sovereignty watch")
		}
		if !l.validPorts(i, d) {
			return errors.New("invalid orbital disposition")
		}
		x := l.Yards[d.Hub]
		if x == nil || (d.Scuttle != 0 || d.Secure != 0) && (l.Network.Frontier[i] == nil || l.Network.Frontier[i].Nexus != x.ID || d.Secure != 0 && d.Secure <= d.Since || d.Scuttle != 0 && d.Scuttle <= d.Since) || x.Realm != i || x.Retirement != 0 || d.League != l.workforceOwner(x) || d.Since < x.Finish || d.Since <= 0 || d.At < d.Since || d.At >= 1<<44 ||
			d.Kills < 0 || d.Kills > 1<<52 || d.Litres < 0 || d.Litres > 1<<52 || d.Fleet < 0 || d.Ore < 0 || d.Fleet > float64(d.Kills) || d.Ore > float64(d.Litres)/1000+.001 || math.IsNaN(d.Fleet+d.Ore) ||
			d.Override < 0 || d.Override > 24 || !d.Clock.valid() || d.Clock.closes() <= d.At || d.Through != 0 && (d.Through < d.Clock.Mid || d.Through > d.Clock.Mid+42*3600 || d.Through%3600 != 0) ||
			d.Next != (watchPeriod{}) && (!d.Next.valid() || d.Next.Mid < d.Clock.Mid+18*3600 || d.Next.Mid >= d.Clock.Mid+42*3600) {
			return errors.New("invalid sovereignty activity or locked window")
		}
	}
	for key, a := range l.Network.Alliances {
		s := a.Seat
		if s.Vacant < 0 || s.Vacant >= 1<<44 || s.Vacant > 0 && (s.Realm != 0 || s.Cooldown != 0 || s.To != 0 && s.Effective < s.Vacant) {
			return errors.New("invalid alliance capital recovery")
		}
		holds := func(zone int) bool {
			return zone == 0 || zone > 0 && l.Watches[zone-1] != nil && l.Watches[zone-1].League == key
		}
		if !holds(s.Realm) || !holds(s.To) || s.To != 0 && s.Realm == s.To || (s.To == 0) != (s.Effective == 0) || s.Effective < 0 || s.Effective >= 1<<44 || s.Cooldown < 0 || s.Cooldown >= 1<<44 || s.Prime < 0 || s.Prime > 24 {
			return errors.New("invalid alliance capital")
		}
	}
	return nil
}

func (h *clearingHouse) refreshDefense(now int64) {
	if h.nextWatch > now {
		return
	}
	h.nextWatch = 1 << 52
	// A capital follows the system's active, owned hub, never merely a
	// corporation's home office, an unbuilt blueprint or a transport route.
	group := map[int64][]int{}
	for _, x := range h.Yards {
		if x.Item != 5129 || x.Retirement != 0 {
			continue
		}
		k := h.workforceOwner(x)
		if k == 0 {
			continue
		}
		if x.Finish > now {
			h.nextWatch = min(h.nextWatch, x.Finish)
			continue
		}
		if !x.built(now) {
			if x.Ready > now {
				h.nextWatch = min(h.nextWatch, x.Ready)
			}
			continue
		}
		i := x.Realm
		if h.Watches == nil {
			h.Watches = map[int]*sectorWatch{}
		}
		if d := h.Watches[i]; d == nil || d.Hub != x.ID || d.League != k {
			// Never infer an ownership date from the age of an unrelated
			// structure in a save which predates the claim timestamp.
			since := now
			if from := h.Network.Frontier[i].Claimed; from > 0 && from <= now && d == nil {
				since = max(from, x.Finish, h.Network.Alliances[k].Members[x.Corporation].Since)
			}
			h.Watches[i] = &sectorWatch{Hub: x.ID, League: k, Since: since, At: since}
		}
		group[k] = append(group[k], i)
	}
	for i, d := range h.Watches {
		x := h.Yards[d.Hub]
		if x == nil || x.Retirement != 0 || !x.built(now) || h.workforceOwner(x) != d.League {
			delete(h.Watches, i)
		}
	}
	for k, a := range h.Network.Alliances {
		realms, s := group[k], &a.Seat
		if !s.Monthly && s.Cooldown > 0 {
			s.Monthly = true
			s.Cooldown = max(0, s.Cooldown-60*sovDay)
		}
		holds := func(zone int) bool { return zone != 0 && h.Watches[zone-1] != nil && h.Watches[zone-1].League == k }
		if s.Realm != 0 && !holds(s.Realm) {
			a.note(now, "失去首都 · "+realmName(s.Realm-1)+" · 30 天内跃桥按第五区计费", 0)
			s.Realm, s.Cooldown, s.Vacant = 0, 0, now+capitalHold
			if s.To != 0 {
				s.Effective = max(s.Effective, s.Vacant)
			}
		}
		if s.To != 0 && !holds(s.To) {
			a.note(now, "迁都中止 · "+realmName(s.To-1)+" 已脱离辖区", 0)
			s.To, s.Effective = 0, 0
		}
		// A single holding is normally the automatic seat. Losing the old
		// seat locks out even this path, including a full loss and reclaim.
		if s.Vacant > now {
			h.nextWatch = min(h.nextWatch, s.Vacant)
		} else {
			if len(realms) == 1 && s.Realm == 0 && s.To == 0 {
				i, at := realms[0], now
				if s.Vacant > 0 {
					d := h.Watches[i]
					at = max(s.Vacant, d.Since)
					if d.Since < at {
						d.advance(a, i, at-1)
					}
				}
				s.Realm = i + 1
				a.note(at, "仅余一处辖区，自动定都 · "+realmName(i), 0)
			}
			s.Vacant = 0
		}
		if s.To != 0 {
			if now >= s.Effective {
				for _, i := range realms {
					if d := h.Watches[i]; d.Since < s.Effective {
						d.advance(a, i, s.Effective-1)
					}
				}
				s.Realm = s.To
				s.Monthly = true
				s.Cooldown = s.Effective + capitalHold
				a.note(s.Effective, "迁都生效 · "+realmName(s.Realm-1), 0)
				s.To, s.Effective = 0, 0
			} else {
				h.nextWatch = min(h.nextWatch, s.Effective)
			}
		}
		for _, i := range realms {
			d := h.Watches[i]
			d.advance(a, i, now)
			if d.Secure <= now {
				d.Secure = 0
			}
			at := d.Clock.Mid
			if at <= now {
				at = d.Clock.closes()
			}
			h.nextWatch = min(h.nextWatch, at)
		}
	}
}
func (h *clearingHouse) recheckDefense(now int64) { h.nextWatch = 0; h.refreshDefense(now) }

// Only award activity at a completed destruction or a successful cargo
// transfer. Distinct pockets and wings feed the same system under the hub lock.
func (z *sector) systemActivity(kills, item, n int) {
	if kills == 0 && n <= 0 || farKind(z.info.Orbit) == abyss || !validSector(z.realm()) || z.info.Security != 0 {
		return
	}
	litres := n * 1000
	if item >= articleStart && n > 0 {
		v := product(item)
		if v == nil {
			return
		}
		litres = n * v.Volume
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	h.refreshDefense(now)
	if d := h.Watches[z.realm()]; d != nil {
		d.Fleet, d.Ore = d.balances(now)
		d.At = max(d.At, now)
		d.Kills = min(1<<52, d.Kills+int64(kills))
		d.Litres = min(1<<52, d.Litres+int64(litres))
		d.Fleet = min(float64(militaryMarks[5]*2), d.Fleet+float64(kills))
		d.Ore = min(float64(industryMarks[5]*2), d.Ore+float64(litres)/1000)
	}
}

type publicDefense struct {
	Realm     int         `json:"realm"`
	Tag       string      `json:"tag"`
	Capital   bool        `json:"capital,omitempty"`
	Factor    int         `json:"factor"`
	Strategic int         `json:"strategic"`
	Military  int         `json:"military"`
	Industry  int         `json:"industry"`
	Clock     watchPeriod `json:"clock"`
	Next      watchPeriod `json:"next,omitzero"`
}
type defenseRow struct {
	publicDefense
	Orbitals int     `json:"orbitals,omitempty"`
	Pending  int     `json:"pending,omitempty"`
	Until    int64   `json:"until,omitempty"`
	Hub      int64   `json:"hub"`
	Name     string  `json:"name"`
	Owner    string  `json:"owner"`
	Since    int64   `json:"since"`
	Override int     `json:"override"`
	Delayed  bool    `json:"delayed"`
	Fleet    float64 `json:"fleet"`
	Ore      float64 `json:"ore"`
	Kills    int64   `json:"kills"`
	Litres   int64   `json:"litres"`
}
type defenseSheet struct {
	Vacant      int64        `json:"vacant,omitempty"`
	Seat        int          `json:"seat"`
	Destination int          `json:"destination"`
	Effective   int64        `json:"effective"`
	Cooldown    int64        `json:"cooldown"`
	Prime       int          `json:"prime"`
	Strategic   [6]int       `json:"strategic"`
	Fleet       [6]int       `json:"fleet"`
	Ore         [6]int       `json:"ore"`
	Calendar    [6]int       `json:"calendar"`
	Bonus       [6]int       `json:"bonus"`
	Rows        []defenseRow `json:"rows"`
}

func (h *clearingHouse) watchCard(i int, d *sectorWatch, now int64) publicDefense {
	a := h.Network.Alliances[d.League]
	cap := a.Seat.Realm == i+1
	s, m, k := d.levels(now)
	return publicDefense{i, a.Tag, cap, d.factor(now, cap), s, m, k, d.Clock, d.Next}
}
func (h *clearingHouse) publicWatches(now int64) []publicDefense {
	h.refreshDefense(now)
	var rows []publicDefense
	for _, i := range slices.Sorted(maps.Keys(h.Watches)) {
		rows = append(rows, h.watchCard(i, h.Watches[i], now))
	}
	return rows
}
func (h *clearingHouse) defenseReport(a *alliance, now int64) *defenseSheet {
	s := a.Seat
	b := &defenseSheet{Seat: s.Realm - 1, Destination: s.To - 1, Effective: s.Effective, Cooldown: s.Cooldown, Prime: s.hour(), Strategic: strategicMarks, Fleet: militaryMarks, Ore: industryMarks, Calendar: strategicBonus, Bonus: activityBonus}
	b.Vacant = s.Vacant
	for i, d := range h.Watches {
		if d.League != a.ID {
			continue
		}
		x := h.Yards[d.Hub]
		fleet, ore := d.balances(now)
		row := defenseRow{publicDefense: h.watchCard(i, d, now), Hub: d.Hub, Name: realmName(i), Owner: h.Network.Charters[x.Corporation].Tag, Since: d.Since, Override: d.Override, Delayed: d.Through != 0, Fleet: fleet, Ore: ore, Kills: d.Kills, Litres: d.Litres}
		if len(d.Ports) > 0 {
			row.Orbitals = len(d.Ports)
			row.Until = d.Since + sovDay
			if now < row.Until {
				for _, entry := range d.Ports {
					if h.portState(h.Yards[entry.Port], entry, d, now) == "" {
						row.Pending++
					}
				}
			}
		}
		b.Rows = append(b.Rows, row)
	}
	slices.SortFunc(b.Rows, func(x, y defenseRow) int {
		if x.Capital != y.Capital {
			if x.Capital {
				return -1
			}
			return 1
		}
		if x.Clock.Mid != y.Clock.Mid {
			return cmp.Compare(x.Clock.Mid, y.Clock.Mid)
		}
		return cmp.Compare(x.Realm, y.Realm)
	})
	return b
}
func (h *clearingHouse) defenseOrder(a *alliance, c Command, now int64) string {
	s := &a.Seat
	switch c.Mode {
	case "prime":
		if c.Slot < 0 || c.Slot >= 24 || c.Slot == s.hour() {
			return "请选择另一个 UTC 整点"
		}
		s.Prime = c.Slot + 1
		for _, d := range h.Watches {
			if d.League == a.ID && d.Override == 0 {
				d.delayChange(now)
			}
		}
		a.note(now, fmt.Sprintf("辖区默认防御中点改为 %02d 时 UTC · 保留已锁定窗口", c.Slot), 0)
		return "已安排新的联盟防御时段"
	case "rescind":
		if s.To == 0 || s.To != c.Value+1 {
			return "迁都计划已变动"
		}
		a.note(now, "撤销迁都 · "+realmName(s.To-1), 0)
		s.To, s.Effective = 0, 0
		return "已撤销迁都计划"
	}
	d := h.Watches[c.Value]
	if d == nil || d.League != a.ID || d.Hub != int64(c.Item) {
		return "辖区中枢已变动，请重新核对"
	}
	if c.Mode == "localPrime" {
		if c.Slot < 0 || c.Slot > 24 || d.Override == c.Slot {
			return "请更改本地时段或恢复继承"
		}
		old := d.hour(a)
		d.Override = c.Slot
		if old != d.hour(a) {
			d.delayChange(now)
		}
		label := "继承联盟时段"
		if d.Override > 0 {
			label = fmt.Sprintf("指定中点 %02d 时 UTC", d.hour(a))
		}
		a.note(now, realmName(c.Value)+" · "+label, 0)
		return "已更新星系防御时段"
	}
	if s.To != 0 || s.Cooldown > now || s.Realm == c.Value+1 {
		return "已有迁都安排、正处冷却期或当前星系已是首都"
	}
	s.To, s.Effective = c.Value+1, max(now+capitalLead, s.Vacant)
	h.nextWatch = min(h.nextWatch, s.Effective)
	if s.Effective > now+capitalLead {
		a.note(now, "计划迁都 · "+realmName(c.Value)+" · 失都等待期结束后生效", 0)
		return "迁都已排期 · 失都等待期结束后生效"
	}
	a.note(now, "计划迁都 · "+realmName(c.Value)+" · 7 天后生效", 0)
	return "迁都已排期 · 7 天后生效"
}

// The same preview and final placement both call this rule. A third party
// can still anchor large and extra-large platforms, paying the time cost.
func (h *clearingHouse) foreignWatch(x *stead, now int64) (int, int) {
	if (!x.fixed() && !x.signalTower()) || !validSector(x.Realm) {
		return 0, 0
	}
	h.refreshDefense(now)
	d := h.Watches[x.Realm]
	if d == nil {
		return 0, 0
	}
	if g := h.Network.Charters[x.Corporation]; g != nil && g.Alliance == d.League {
		return 0, 0
	}
	card := h.watchCard(x.Realm, d, now)
	return card.Strategic, card.Factor
}
