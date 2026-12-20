package sim

import (
	"fmt"
	"slices"
)

const (
	jammerItem         = 5346
	beaconItem         = 5347
	jammerSystem       = 5401
	beaconSystem       = 5402
	beaconGrid         = 5125
	jammerGrid         = 5126
	warmSeconds  int64 = 300
	radioRepair  int64 = 900
	radioLimit         = 5000
)

// A service consumes fuel and occupies its system-wide slot beginning at
// activation, including the five minutes before suppression goes live.
// The deadline is absolute so leaving the system cannot reset the warmup.
type radioService struct {
	Builtin bool  `json:"builtin,omitempty"`
	LiveAt  int64 `json:"liveAt,omitempty"`
}

// This small notice goes to every local grid. Only management can see
// the supply problem of an individual array, its fuel or its permissions.
type navNotice struct {
	// A system-wide navigation notice is a location, never a targeting
	// handle. Leave ownership, crews, stores and service rights out.
	District    int64 `json:"district,omitempty"`
	DistrictWay int   `json:"districtWay,omitempty"`
	Jammer      int64 `json:"jammer,omitempty"`
	Pending     int64 `json:"pending,omitempty"`
	Count       int   `json:"count"`
	Beacons     int   `json:"beacons"`
}
type radioSurvey struct {
	State      navNotice `json:"state"`
	Unit       int       `json:"unit"`
	Required   int       `json:"required"`
	Limit      int       `json:"limit"`
	Cause      string    `json:"cause,omitempty"`
	Inhibiting bool      `json:"inhibiting,omitempty"`
	Radius     int       `json:"radius"`
	Paused     bool      `json:"paused,omitempty"`
	Permitted  bool      `json:"permitted,omitempty"`
}

func (x *stead) signalTower() bool { return x != nil && (x.Item == jammerItem || x.Item == beaconItem) }
func (x *stead) transceiver() (int, int) {
	if x.Item == jammerItem {
		return jammerSystem, jammerGrid
	}
	return beaconSystem, beaconGrid
}
func (x *stead) factoryService() bool { return x.Drive.Builtin || x.Radio.Builtin }
func (x *stead) validRadio() bool {
	if !x.signalTower() {
		return x.Radio == (radioService{})
	}
	unit, _ := x.transceiver()
	if len(x.Parts) > 1 || len(x.Parts) > 0 && x.Parts[0].Item != unit {
		return false
	}
	if x.Radio.Builtin && (len(x.Parts) != 1 || x.Parts[0].Done != x.Finish || x.warm() != (x.PaidTo > 0)) {
		return false
	}
	if x.Radio.LiveAt == 0 {
		return !x.Radio.Builtin || x.Item != jammerItem || !x.warm()
	}
	return x.warm() && x.Item == jammerItem && x.Radio.LiveAt >= x.Finish+warmSeconds && x.Radio.LiveAt < 1<<44 && x.Radio.LiveAt <= x.PaidTo
}
func (x *stead) fitRadio() {
	unit, _ := x.transceiver()
	x.Parts = []hardpoint{{Item: unit, Done: x.Finish}}
	x.Radio = radioService{Builtin: true}
}

// Track the two supplies separately. Losing one does not interrupt the
// other, ships already in transit, temporary lights, or a jump bridge.
type navMask uint8

const (
	lightNet navMask = 1 << iota
	quietNet
	allNets = lightNet | quietNet
)

func (x *stead) circuits() navMask {
	if x == nil || x.Item != jurisdictionHub || x.Retirement != 0 || x.InTrust {
		return 0
	}
	var ok navMask
	for _, q := range x.Parts {
		if q.On {
			switch q.Item {
			case beaconGrid:
				ok |= lightNet
			case jammerGrid:
				ok |= quietNet
			}
		}
	}
	return ok
}
func (x *stead) circuit() navMask {
	if x.Item == jammerItem {
		return quietNet
	}
	return lightNet
}
func (h *clearingHouse) radioHub(realm int, now int64) (*stead, int64) {
	h.refreshDefense(now)
	d := h.Watches[realm]
	if d == nil {
		return nil, 0
	}
	b := h.yard(d.Hub, now)
	if b == nil || b.Reinforced > now || b.Recover > now || b.Retirement != 0 {
		return nil, d.League
	}
	return b, d.League
}
func (h *clearingHouse) poweredBy(x, b *stead, league, now int64) string {
	g := h.Network.Charters[x.Corporation]
	if g == nil || league == 0 || g.Alliance != league {
		return "需要所属联盟在本星系持续持有主权"
	}
	if b == nil {
		return "辖区中枢尚未就绪"
	}
	_, id := x.transceiver()
	for _, p := range b.Parts {
		if p.Item == id && p.On && p.Done <= now {
			return ""
		}
	}
	return "辖区中枢须启用「" + product(id).Name + "」并维持供能"
}
func (h *clearingHouse) localRadios(i int) []int64 {
	var ids []int64
	for id, x := range h.Yards {
		if x.Realm == i && x.signalTower() {
			ids = append(ids, id)
		}
	}
	slices.Sort(ids)
	return ids
}

// Never debit a full additional hour at the instant service was lost.
// In particular, an idle system might be read after both the start of
// suppression and the *end* of the jammer's fuel supply.
func (h *clearingHouse) cutRadio(x *stead, at int64) {
	if !x.warm() {
		return
	}
	y := x.advance(at - 1)
	if y == x {
		y = x.clone()
	}
	if y.warm() {
		y.powerOff(at)
	}
	h.publishYard(y)
}
func (h *clearingHouse) darkenLights(ids []int64, at int64, cut navMask) {
	for _, id := range ids {
		x := h.Yards[id]
		if x.Item != jammerItem || !x.warm() || x.Radio.LiveAt > at || x.Radio.LiveAt == at && cut&quietNet != 0 {
			continue
		}
		start := x.Radio.LiveAt
		if start == 0 {
			start = at
		}
		for _, key := range ids {
			a := h.Yards[key]
			if a.Item == beaconItem && a.warm() {
				h.cutRadio(a, start)
			}
		}
	}
}
func (h *clearingHouse) dropRadios(realm int, at int64, mask navMask) {
	if mask == 0 {
		return
	}
	ids := h.localRadios(realm)
	h.darkenLights(ids, at, mask)
	for _, k := range ids {
		if x := h.Yards[k]; x.circuit()&mask != 0 {
			h.cutRadio(x, at)
		}
	}
}

func (h *clearingHouse) radioStatus(i int, now int64) *navNotice {
	ids := h.localRadios(i)
	if len(ids) == 0 {
		return nil
	}
	// Settling the hub also delivers any dated interruptions before now.
	b, league := h.radioHub(i, now)
	for _, id := range ids {
		if x := h.Yards[id]; x.warm() && h.poweredBy(x, b, league, now) != "" {
			h.cutRadio(x, now)
		}
	}
	h.darkenLights(ids, now, 0)
	v := navNotice{}
	for _, key := range ids {
		x := h.Yards[key]
		y := x.advance(now)
		if y.Recover == 0 && y.Wounds != [3]int{} {
			if y == x {
				y = x.clone()
			}
			y.Recover = max(now, y.Finish, y.Reinforced) + radioRepair
		}
		// An older array may still have a separate, owned service. Preserve
		// the pilot's right to recover it. An empty rack receives the integral
		// unit, which can never be salvaged, sold or removed individually.
		if len(y.Parts) == 0 && !y.Radio.Builtin {
			if y == x {
				y = x.clone()
			}
			y.fitRadio()
		}
		if x != y {
			h.publishYard(y)
		}
		if y.Item == beaconItem {
			v.Beacons++
			continue
		}
		v.Count++
		if !y.warm() {
			continue
		}
		if v.Jammer != 0 {
			h.cutRadio(y, now)
			continue
		}
		v.Jammer = key
		if y.Radio.LiveAt > now {
			v.Pending = y.Radio.LiveAt
		}
	}
	return &v
}

func (h *clearingHouse) radioBlock(x *stead, v *navNotice, now int64) string {
	if !x.built(now) || x.Retirement > 0 {
		return "设施尚未启用或正在解锚"
	}
	if x.Reinforced > now || x.Recover > now || x.Wounds != [3]int{} {
		return "请等建筑自行修复完毕"
	}
	if v != nil && v.Jammer != 0 {
		if x.Item == jammerItem && v.Jammer != x.ID {
			return "本星系已有干扰塔开启或正在预热，请先将它离线"
		}
		if x.Item == beaconItem && v.Pending == 0 {
			return "星系干扰生效，无法点亮固定信标"
		}
	}
	b, league := h.radioHub(x.Realm, now)
	return h.poweredBy(x, b, league, now)
}

func (t *workTx) radioControls(x *stead) string {
	r, h, now := t.req, t.h, t.now
	if r.Action == "yardFit" || r.Action == "yardRemove" && x.Radio.Builtin {
		return "此航路设施使用内置服务，不能更换或单独拆走"
	}
	if r.Action != "yardEnable" {
		return ""
	}
	state := h.radioStatus(x.Realm, now)
	if why := h.radioBlock(x, state, now); why != "" {
		return why
	}
	if x.Item == jammerItem {
		x.Radio.LiveAt = now + warmSeconds
	}
	return ""
}
func (x *stead) radioTerms() string {
	if x.Item == jammerItem {
		return "。占用唯一开机名额，5 分钟后关闭全星系固定信标并拦截新点亮的普通信标。隐蔽信标和已点亮的临时信标不受影响。"
	}
	return "。获准的驾驶员可在跳跃引擎中选用本塔。星系干扰生效或中枢停供时自动熄灭，不会自行重启。"
}
func (t *workTx) radioDesk(x *stead) *radioSurvey {
	h, now := t.h, t.now
	notice := h.radioStatus(x.Realm, now)
	if notice == nil {
		return nil
	}
	unit, grid := x.transceiver()
	d := radioSurvey{State: *notice, Unit: unit, Required: grid, Limit: 1, Radius: int(x.rim() * 1000), Paused: x.Pulse == now && x.Applied >= radioLimit/10, Permitted: x.permitted(h, t.p.ID, "beacon")}
	if x.Item == jammerItem {
		d.Limit = 3
		d.Inhibiting = x.warm() && x.Radio.LiveAt <= now
	}
	if x.management(h, t.p.ID) && !x.warm() {
		d.Cause = h.radioBlock(x, notice, now)
	}
	return &d
}

func (x *stead) radioAnchor() string {
	u, id := x.transceiver()
	return fmt.Sprintf("。附带不可拆卸的「%s」，开机时需要同一联盟的「%s」。首次开机消耗 %d 块燃料，此后每小时 %d 块", product(u).Name, product(id).Name, product(u).n("startup"), product(u).n("fuel"))
}

// Pool actual damage from every attacker during the same simulation
// second. Passing the threshold pauses one second, never a fresh 15 min.
func (x *stead) radioHit(now int64, hit int) {
	pause := x.Applied >= radioLimit/10 && x.Applied-hit < radioLimit/10
	if x.Finish > now {
		if pause {
			x.Finish++
			if x.Radio.Builtin {
				x.Parts[0].Done = x.Finish
			}
			x.Cold = x.Finish
		}
		x.Recover = x.Finish + radioRepair
		return
	}
	if x.Recover <= now {
		x.Recover = now + radioRepair
	}
	if pause {
		x.Recover++
	}
	x.Retirement = 0
}
