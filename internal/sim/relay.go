package sim

import (
	"cmp"
	"fmt"
	"math"
	"slices"
)

const (
	relayItem     = 5349
	conduit       = 5411
	logisticsNet  = 5127
	relayLimit    = 5.0
	relayMass     = 1_480_000_000
	relayCapacity = 1_250_000 // GJ, per departure structure
	relaySeconds  = 22500
	relayAnchor   = 45 * 60
)

// Bearings are star index + 1. Preserve the charge at the last actual
// departure. Inspection, reactivation and repairing a link are not refills.
type relayDrive struct {
	Bearing int     `json:"bearing,omitempty"`
	Builtin bool    `json:"builtin,omitempty"`
	Stamp   int64   `json:"stamp,omitempty"`
	Charge  float64 `json:"charge,omitempty"`
	Sent    int64   `json:"sent,omitempty"`
	Last    int     `json:"last,omitempty"`
}

func relayLength(i, j int) float64 {
	return heliocentric(i, j).length() / lightYearKM
}
func relayHeading(i, j int) bool {
	return validSector(i) && validSector(j) && i != j && nightClass(i) == 9 && nightClass(j) == 9 && !shattered(j) && !schoolSpace(j) && relayLength(i, j) <= relayLimit
}
func (x *stead) validRelay() bool {
	r := x.Drive
	if x.Item != relayItem {
		return r == (relayDrive{})
	}
	if r.Bearing != 0 && !relayHeading(x.Realm, r.Bearing-1) {
		return false
	}
	if r.Builtin && (r.Bearing == 0 || len(x.Parts) != 1 || x.Parts[0].Item != conduit) {
		return false
	}
	if r.Sent == 0 {
		return r.Stamp == 0 && r.Charge == 0 && r.Last == 0
	}
	return r.Sent > 0 && r.Sent < 1<<52 && r.Stamp >= x.Finish && r.Stamp < 1<<44 && r.Charge >= 0 && r.Charge <= relayCapacity && r.Last >= 0 && r.Last <= 285000
}
func (r relayDrive) level(now int64) float64 {
	if r.Stamp == 0 {
		return relayCapacity
	}
	if now <= r.Stamp || r.Charge == relayCapacity {
		return r.Charge
	}
	k := 1 - (1-math.Sqrt(r.Charge/relayCapacity))*math.Exp(-5*float64(now-r.Stamp)/relaySeconds)
	return relayCapacity * k * k
}
func (r relayDrive) next(now int64, cost int) int64 {
	if r.level(now) >= float64(cost) {
		return 0
	}
	// Invert the ship capacitor curve. Use the original sample to avoid
	// accumulating a fractional second each time another pilot reads it.
	q := (1 - math.Sqrt(float64(cost)/relayCapacity)) / (1 - math.Sqrt(r.Charge/relayCapacity))
	return r.Stamp + int64(math.Ceil(-relaySeconds/5*math.Log(q)))
}

func relayBase(ship int) int {
	if ship == capsuleClass {
		return 1000
	}
	if ship < 0 || ship >= hullCount {
		return 0
	}
	if ship < legacyShips {
		return [...]int{4000, 8000, 1000, 4000, 6000, 1000, 10000, 16500}[ship]
	}
	switch codex.Hulls[ship].Line {
	case "RK", "SH", "HF", "AR", "FT", "JF", "HA", "MB", "EX":
		return 1000
	case "KF", "KR", "PF":
		return 4000
	case "WF":
		return 5000
	case "DS":
		return 6000
	case "AF", "DT", "BR":
		return 7000
	case "IN":
		return 8000
	case "ID":
		return 8500
	case "CD", "LF", "TS":
		return 9000
	case "IT", "CL", "CA":
		return 10000
	case "IC":
		return 10500
	case "FB":
		return 11000
	case "RE", "HX":
		return 11500
	case "LL":
		return 12500
	case "MX":
		return 13000
	case "BA":
		return 14000
	case "BC", "BN":
		return 14500
	case "CO", "BS", "BL", "BH", "NV", "PX":
		return 16500
	case "BO":
		return 18000
	case "MR", "CI":
		return 19000
	default:
		return 0 // no extrapolation of a rate for a new hull
	}
}

var relayRates = [...]int{0, 2, 6, 9, 15}

func relayZone(d float64) int {
	for i := range len(relayRates) - 1 {
		if d <= float64(5*(i+1)) {
			return i + 1
		}
	}
	return len(relayRates)
}

func (x *stead) logistics() bool {
	if x.Item != jurisdictionHub {
		return false
	}
	for _, u := range x.Parts {
		if u.Item == logisticsNet && u.On {
			return true
		}
	}
	return false
}
func (h *clearingHouse) cutRelays(i int, at int64) {
	for _, x := range h.Yards {
		if x.Item != relayItem || x.Realm != i || !x.warm() {
			continue
		}
		// The support cut has priority over a renewal at the very same second.
		y := x.advance(at - 1)
		if y == x {
			y = x.clone()
		}
		y.powerOff(at)
		h.publishYard(y)
	}
}
func (h *clearingHouse) relaySupport(x *stead, now int64) string {
	h.refreshDefense(now)
	d := h.Watches[x.Realm]
	g := h.Network.Charters[x.Corporation]
	if d == nil || g == nil || g.Alliance != d.League {
		return "出发地须由跃桥所属联盟持有主权"
	}
	b := h.yard(d.Hub, now)
	if b == nil || b.Reinforced > now || b.Recover > now || b.Retirement != 0 || !b.logistics() {
		return "辖区中枢须启用物流网并维持供能"
	}
	for _, q := range b.Parts {
		if q.Item == logisticsNet && q.On && q.Done <= now {
			return ""
		}
	}
	return "等待物流网启用"
}

func (x *stead) permitsRelay(h *clearingHouse, id string) string {
	me, org := h.Network.member(id), h.Network.Charters[x.Corporation]
	if me == nil || me.Alliance == 0 || org == nil || me.Alliance != org.Alliance {
		return "仅出发地的主权联盟成员可通行"
	}
	if !x.permitted(h, id, "passage") {
		return "出发端访问名单未授权跃桥通行"
	}
	return ""
}

// A bearing alone grants no control over a remote installation. Each
// director has to deploy a matching structure and switch on its own side.
func (h *clearingHouse) energize(x *stead, now int64) {
	if x.Item != relayItem || x.Drive.Bearing == 0 || x.Bridge != 0 || !x.service("passage", now) {
		return
	}
	for id, base := range h.Yards {
		if base.Item != relayItem || base.Realm+1 != x.Drive.Bearing || base.Bridge != 0 || base.Drive.Bearing != x.Realm+1 {
			continue
		}
		y := h.yard(id, now)
		if y.Retirement != 0 || !y.service("passage", now) {
			continue
		}
		v := y.clone()
		v.Bridge = x.ID
		x.Bridge = y.ID
		h.publishYard(v)
		return
	}
}

type relayTariff struct {
	ID         int64   `json:"id"`
	From       int     `json:"from"`
	End        int     `json:"end"`
	Ship       int     `json:"ship"`
	Base       int     `json:"base"`
	Mass       int     `json:"mass"`
	Home       int     `json:"home"`
	At         int64   `json:"at"`
	Energy     float64 `json:"energy"`
	Zone       int     `json:"zone"`
	Multiplier int     `json:"multiplier"`
	Light      float64 `json:"light"`
	Cost       int     `json:"cost"`
	Wait       int64   `json:"wait,omitempty"`
	Lost       int64   `json:"lost,omitempty"`
	Denied     string  `json:"denied,omitempty"`
	Tag        string  `json:"tag,omitempty"`
	User       bool    `json:"user,omitempty"`
}

func (h *clearingHouse) relayFee(p *pilot, x *stead, end int, now int64) relayTariff {
	r := relayTariff{ID: x.ID, From: x.Realm, End: end, At: now, Ship: p.Active, Mass: p.launchMass(), Base: relayBase(p.Active), Home: -1}

	if g := h.Network.Charters[x.Corporation]; g != nil {
		if a := h.Network.Alliances[g.Alliance]; a != nil {
			r.Tag = a.Tag
			if m := h.Network.member(p.ID); m != nil && m.Alliance == a.ID {
				r.User = true
				r.Home, r.Lost = a.Seat.Realm-1, a.Seat.Vacant
				r.Energy = x.Drive.level(now)
				if validSector(end) {
					r.Zone = len(relayRates)
					if r.Home >= 0 {
						r.Light = relayLength(r.Home, end)
						r.Zone = relayZone(r.Light)
					}
					r.Multiplier = relayRates[r.Zone-1]
					r.Cost = r.Base * r.Multiplier
					r.Wait = x.Drive.next(now, r.Cost)
				}
			}
		}
	}
	if why := x.permitsRelay(h, p.ID); why != "" {
		r.Denied = why
	} else if r.Base == 0 {
		r.Denied = "作战旗舰及超级旗舰禁止通过"
	} else if r.Mass > relayMass {
		r.Denied = "当前航行质量超过 14.8 亿 kg"
	} else if r.Wait != 0 {
		r.Denied = "本端电容不足"
	}
	return r
}

func (x *stead) relayOffline(now int64) string {
	switch {
	case x.Retirement != 0:
		return "正在解锚"
	case x.Finish > now:
		return "正在锚定"
	case x.Reinforced > now || x.Recover > now:
		return "受损停航"
	case x.Reinforced != 0:
		return "需远修护盾或装甲"
	case !x.service("passage", now):
		return "桥接服务离线"
	}
	return ""
}
func relayCourse(x, y *stead, now int64) string {
	if x.Item != relayItem || y == nil || y.Item != relayItem || y.Bridge != x.ID || x.Bridge != y.ID {
		return "尚未双向对准并接通"
	}
	if !relayHeading(x.Realm, y.Realm) || x.Drive.Bearing != y.Realm+1 || y.Drive.Bearing != x.Realm+1 {
		return "旧航线超出 5 光年或未双向校准"
	}
	if why := x.relayOffline(now); why != "" {
		return "本端" + why
	}
	if why := y.relayOffline(now); why != "" {
		return "对侧" + why
	}
	return ""
}
func (w *World) takeRelay(p *pilot, h *clearingHouse, x *stead, c Command, now int64) string {
	if !x.inRange(p.grid, p, 2.5) {
		return "请接近跃桥至 2,500 m 并解除隐形"
	}
	if p.foldHeld() {
		return p.heldReason()
	}
	if p.GateWait > 0 {
		return "交接尚未完成"
	}
	y := h.yard(x.Bridge, now)
	if why := relayCourse(x, y, now); why != "" {
		return why
	}
	if why := h.relaySupport(x, now); why != "" {
		return why
	}
	if why := h.relaySupport(y, now); why != "" {
		return "对侧" + why
	}
	q := h.relayFee(p, x, y.Realm, now)
	back := h.relayFee(p, y, x.Realm, now)
	if q.Denied != "" {
		return q.Denied
	}
	if c.RunID != y.ID || c.Value != q.Ship || c.Price != q.Cost || c.Slot != q.Home+1 || c.Trade != int64(back.Cost) || c.Target != back.Denied || c.Lane != back.Home+1 {
		return "航线、舰型、首都或往返条件已变化，请重新确认"
	}
	if p.grid.held(p, "jump", now) || w.sectors[y.Realm].population >= SectorLimit {
		return "暂时不能进入对侧航区"
	}
	out := x.clone()
	out.Drive.Stamp = now
	out.Drive.Charge = q.Energy - float64(q.Cost)
	out.Drive.Sent++
	out.Drive.Last = q.Cost
	h.publishYard(out)
	entry := reception{Relay: y.ID, RelaySite: siteMetres(y.plotCenter()), RimM: int(math.Round(y.rim() * 1000))}
	w.placeInRealm(p, mouth{y.Realm, y.Way}, entry.relayPad(p))
	p.grid.shelterArrival(p, entry)
	p.notice(fmt.Sprintf("跃桥抵达 · %s · 已用 %.1f TJ · 60 秒保护", realmName(y.Realm), float64(q.Cost)/1000))
	return ""
}
func (r reception) relayPad(p *pilot) axis3 {
	return metrePoint(r.RelaySite).add(passagePad(p.ID, 12+float64(r.RimM)/1000+p.ship.rim()))
}

type relayDestination struct {
	Star  int     `json:"star"`
	Light float64 `json:"light"`
	Gate  int64   `json:"gate,omitempty"`
	To    int     `json:"to"`
	Ready bool    `json:"ready,omitempty"`
}

func (h *clearingHouse) headings(i int, now int64) []relayDestination {
	var out []relayDestination
	if !validSector(i) || nightClass(i) != 9 {
		return nil
	}
	yards := map[int]*stead{}
	for _, x := range h.Yards {
		if x.Item == relayItem && !x.received(now) {
			yards[x.Realm] = x
		}
	}
	for j := range SectorCount {
		if !relayHeading(i, j) {
			continue
		}
		d := relayDestination{Star: j, Light: relayLength(i, j), To: -1}
		if x := yards[j]; x != nil {
			d.Gate = x.ID
			d.To = x.Drive.Bearing - 1
			d.Ready = x.service("passage", now)
		}
		out = append(out, d)
	}
	slices.SortFunc(out, func(a, b relayDestination) int {
		if a.To == i && b.To != i {
			return -1
		}
		if b.To == i && a.To != i {
			return 1
		}
		return cmp.Compare(a.Light, b.Light)
	})
	return out
}

type relayCard struct {
	To       int          `json:"to"`
	Paired   int64        `json:"paired,omitempty"`
	Length   float64      `json:"length,omitempty"`
	Grid     string       `json:"grid,omitempty"`
	Problem  string       `json:"problem,omitempty"`
	Halt     string       `json:"halt,omitempty"`
	Outbound relayTariff  `json:"outbound"`
	Inbound  *relayTariff `json:"inbound,omitempty"`
	Passes   int64        `json:"passes,omitempty"`
	Last     int          `json:"last,omitempty"`
	Stamp    int64        `json:"stamp,omitempty"`
}

func (h *clearingHouse) relayView(x *stead, p *pilot, now int64) relayCard {
	d := relayCard{To: x.Drive.Bearing - 1}
	support := h.relaySupport(x, now)
	y := h.yard(x.Bridge, now)
	d.Outbound = h.relayFee(p, x, d.To, now)
	if d.Outbound.User {
		d.Grid = support
		d.Passes, d.Last, d.Stamp = x.Drive.Sent, x.Drive.Last, x.Drive.Stamp
	}
	if d.To >= 0 {
		d.Length = relayLength(x.Realm, d.To)
	}
	if y != nil && y.Item == relayItem {
		d.Paired = y.ID
		in := h.relayFee(p, y, x.Realm, now)
		d.Inbound = &in
	}
	d.Problem = relayCourse(x, y, now)
	if d.Problem == "" && support != "" {
		d.Problem = support
	}
	if d.Problem == "" && h.relaySupport(y, now) != "" {
		d.Problem = "对侧物流网失去供能"
	}
	if !x.inRange(p.grid, p, 2.5) {
		d.Halt = "请接近至 2,500 m 并解除隐形"
	} else if p.foldHeld() {
		d.Halt = p.heldReason()
	} else if p.Law.Weapons > now {
		d.Halt = fmt.Sprintf("交战计时 · %d 秒后可过桥", p.Law.Weapons-now)
	} else if p.GateWait > 0 || p.TransferUntil > now {
		d.Halt = "交接尚未结束"
	}
	return d
}
func (h *clearingHouse) relayNetwork(p *pilot, now int64) []relayCard {
	list := []relayCard{}
	for id, x := range h.Yards {
		if x.Item != relayItem || x.received(now) {
			continue
		}
		list = append(list, h.relayView(h.yard(id, now), p, now))
	}
	slices.SortFunc(list, func(a, b relayCard) int {
		return cmp.Compare(a.Outbound.From, b.Outbound.From)
	})
	return list
}
func (t *workTx) relayDetails(v *yardDetails) {
	r := t.req
	if r.Page != "stead" || r.Action != "" {
		return
	}
	if r.Mode == "relays" {
		v.Routes = t.h.relayNetwork(t.p, t.now)
	}
	if t.item != nil && t.item.ID == relayItem && r.Mode == "license" {
		v.Headings = t.h.headings(t.z.realm(), t.now)
	}
}
func (h *clearingHouse) refitOldRelays() {
	// A legacy link which cannot satisfy the modern limit remains
	// recoverable by its owners. Never credit a purchased service twice.
	for _, x := range h.Yards {
		if x.Item != relayItem || x.Drive.Bearing != 0 {
			continue
		}
		if y := h.Yards[x.Bridge]; y != nil && y.Item == relayItem && relayHeading(x.Realm, y.Realm) {
			x.Drive.Bearing = y.Realm + 1
		}
	}
}

// The public map describes infrastructure and a per-viewer ACL result.
// It cannot include a ship, reservoir level or traffic records. The atlas
// holds the ledger lock but not the moving viewer's grid lock.
type relayPoint struct {
	Site   int64 `json:"site"`
	Star   int   `json:"star"`
	To     int   `json:"to"`
	Live   bool  `json:"live"`
	Access bool  `json:"access"`
	Zone   int   `json:"zone"`
}

func (h *clearingHouse) relayMap(viewer string, now int64) []relayPoint {
	var pts []relayPoint
	h.refreshDefense(now)
	for id, f := range h.Yards {
		if f.Item != relayItem || f.received(now) || f.InTrust {
			continue
		}
		x := h.yard(id, now)
		y := h.yard(x.Bridge, now)
		q := relayPoint{Site: x.ID, Star: x.Realm, To: x.Drive.Bearing - 1, Live: relayCourse(x, y, now) == ""}
		q.Access = q.Live && x.permitsRelay(h, viewer) == ""
		if q.Access {
			k := h.Network.member(viewer).Alliance
			if a := h.Network.Alliances[k]; a != nil {
				q.Zone = len(relayRates)
				if a.Seat.Realm != 0 {
					q.Zone = relayZone(relayLength(a.Seat.Realm-1, q.To))
				}
			}
		}
		pts = append(pts, q)
	}
	slices.SortFunc(pts, func(a, b relayPoint) int { return cmp.Compare(a.Star, b.Star) })
	return pts
}
