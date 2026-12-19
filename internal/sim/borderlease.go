package sim

import (
	"fmt"
	"math/rand/v2"
)

// All production cursors refer to the original anchor time. In particular,
// reading the ledger often never produces more goods than reading it once.
const (
	archiveKey            = 7164
	liaisonSkill          = 117
	outpostSkill          = 118
	hourDen         int64 = 3600
	growthPeriod    int64 = 86400 / 5
	allocationHours int64 = 72
	dispatchSpan    int64 = 96 * hourDen
)

type outpost struct {
	Host      int64  `json:"host"`
	Growth    int    `json:"growth"`
	Disorder  int    `json:"disorder"`
	Tick      int64  `json:"tick"`
	Packed    int64  `json:"packed"`
	Regen     int64  `json:"regen,omitempty"`
	Reclaimed int    `json:"reclaimed,omitempty"`
	Detached  bool   `json:"detached,omitempty"`
	Records   [4]int `json:"records,omitzero"`
}

func (x *stead) isDen() bool       { return x != nil && x.Item >= 5034 && x.Item <= 5035 }
func (x *stead) managedDen() bool  { return x.isDen() && x.Den.Host > 0 }
func (x *stead) capacityKeys() int { return 1000 * x.room() / product(archiveKey).Volume }
func (x *stead) alignmentGap(a *stead) float64 {
	if a == nil || a.Realm != x.Realm || a.Way != x.Way {
		return -1
	}
	return axis3{x.Pad[0] - a.Pad[0], x.Pad[1] - a.Pad[1], x.Pad[2] - a.Pad[2]}.length()
}
func (x *stead) canBind(a *stead, now int64) bool {
	if a == nil || a.Item != 6833 || !a.built(now) || a.Reinforced > now || a.Retirement > 0 || a.Realm >= SectorCount || a.security() != 0 || climate(a.Realm, a.Planet) != 1 {
		return false
	}
	gap := x.alignmentGap(a)
	return gap >= 0 && gap <= 10
}
func (t *workTx) attachDen(x *stead) string {
	p, h, now := t.p, t.h, t.now
	if !validSector(x.Realm) || x.security() != 0 || farKind(x.Way) != moored {
		return "仅限已控制的零安温带行星吊港附近"
	}
	var host *stead
	count := 0
	for _, f := range h.Yards {
		if f.expired(now) {
			continue
		}
		if f.Owner == p.ID && f.managedDen() && !f.Den.Detached {
			count++
		}
		if x.canBind(f, now) {
			host = f
		}
	}
	if host == nil {
		return "请在温带行星的在线轨道吊港 10 km 内部署"
	}
	for _, f := range h.Yards {
		if f.Den.Host == host.ID && !f.Den.Detached {
			return "这座轨道吊港已有边卫栖舱"
		}
	}
	if count >= p.subject(outpostSkill) {
		return "已达个人栖舱数量上限，每级边卫栖舱管理可经营一座"
	}
	x.Den = outpost{Host: host.ID, Tick: now + t.item.Placement.Wait + growthPeriod}
	x.Planet, x.MaxAge, x.Timer, x.Policy, x.Fee = host.Planet, 0, 0, "private", 0
	t.q.Service = host.ID
	return ""
}

func (x *stead) signedLease(l *ledger) bool {
	d := x.Den
	// Early mobile units had no host and remain ordinary movable cargo.
	if d.Host == 0 {
		return d == (outpost{}) && (!x.isDen() || x.MaxAge > 0)
	}
	if !x.isDen() || d.Host < 1 || d.Host >= x.ID || x.Corporation != 0 || x.Policy != "private" || x.Indoor || x.MaxAge != 0 || len(x.Guests) != 0 || x.Fee != 0 || x.Timer != 0 || !validSector(x.Realm) || x.security() != 0 || farKind(x.Way) != moored || !planetOK(x.Realm, x.Planet) || climate(x.Realm, x.Planet) != 1 || x.Finish != x.Born+3600 {
		return false
	}
	if a := l.Yards[d.Host]; d.Detached != (a == nil) || a != nil && (a.Item != 6833 || x.Planet != a.Planet || x.alignmentGap(a) < 0 || x.alignmentGap(a) > 10) {
		return false
	}
	if d.Disorder < 0 || d.Disorder > 100 || d.Growth < 0 || d.Growth > 100 || d.Tick < x.Finish+growthPeriod || d.Tick > 1<<52 || d.Packed < 0 || d.Packed > (1<<52)/hourDen || d.Regen < 0 || d.Regen > 1<<52 || d.Reclaimed < 0 || d.Reclaimed > 1440 {
		return false
	}
	for i, n := range d.Records {
		if n < 0 || n > 1<<41 || n != 0 && n%len(d.Records) != i {
			return false
		}
	}
	for k := range x.Locker {
		if k != archiveKey {
			return false
		}
	}
	return true
}
func outpostLevel(n int) int {
	switch {
	case n < 20:
		return 0
	case n < 40:
		return 1
	case n < 70:
		return 2
	case n < 100:
		return 3
	default:
		return 4
	}
}
func yieldBonus(n int) int    { return 5 * outpostLevel(n) }
func workforceLoss(n int) int { return [...]int{0, 0, 10, 20, 40}[outpostLevel(n)] }
func keyYield(id, tick int64, development int) int {
	// Uniform base hourly band followed by the development multiplier.
	raw := 65 + int(riftMix(int(id), int(tick)+511)%36)
	return raw * (100 + yieldBonus(development)) / 100
}
func (d *outpost) progress(t int64) {
	if t < d.Tick {
		return
	}
	n := 1 + int((t-d.Tick)/growthPeriod)
	d.Growth = min(100, d.Growth+n)
	d.Disorder = min(100, d.Disorder+n)
	d.Tick += int64(n) * growthPeriod
}
func (x *stead) evolve(now int64) *stead {
	if !x.managedDen() || now < x.Finish {
		return x
	}
	elapsed := (now - x.Finish) / hourDen
	harvest := !x.Den.Detached && (x.Den.Packed < elapsed || x.Den.Tick <= now)
	heal := x.Den.Regen > 0 && x.Den.Regen+60 <= now && x.Wounds[0] > 0
	if !harvest && !heal {
		return x
	}
	y := x.clone()
	d := &y.Den
	if harvest {
		cap := x.capacityKeys()
		total := x.Locker[archiveKey]
		// Once the hold fills there is no stockpile outside the hold. This
		// bounds work even after many years without a visitor.
		for d.Packed < elapsed && total < cap {
			d.Packed++
			d.progress(x.Finish + d.Packed*hourDen)
			total = min(cap, total+keyYield(x.ID, d.Packed, d.Growth))
		}
		y.Locker.add(archiveKey, total-x.Locker[archiveKey])
		d.Packed = elapsed
		d.progress(now)
	}
	if heal {
		minutes := min(1440, int((now-d.Regen)/60))
		top := y.hullLayers()[0]
		restore := (d.Reclaimed+minutes)*top/1440 - d.Reclaimed*top/1440
		y.Wounds[0] = max(0, x.Wounds[0]-restore)
		d.Reclaimed += minutes
		d.Regen += int64(minutes) * 60
		if y.Wounds[0] == 0 {
			d.Reclaimed, d.Regen = 0, 0
		}
		if y.Wounds[0]*2 < top && y.Reinforced <= now {
			y.Reinforced = 0
		}
	}
	return y
}
func (x *stead) collecting(now int64) bool {
	return x.built(now) && x.Reinforced <= now && x.Wounds[0]*2 < x.hullLayers()[0]
}

func (h *clearingHouse) headcount(m *stead, now int64) (int, int) {
	people := planetFlux(m.Realm, m.Planet).People
	if people != 0 {
		for _, f := range h.Yards {
			if f.Den.Host == m.ID && f.managedDen() && !f.Den.Detached && f.built(now) {
				disorder := f.Den
				disorder.progress(now)
				loss := workforceLoss(disorder.Disorder)
				return people * (100 - loss) / 100, loss
			}
		}
	}
	return people, 0
}
func (x *stead) holdBreak(now int64) {
	// One non-selectable six-hour window centered on the next day.
	jitter := int64(rand.IntN(6*3600+1) - 3*3600)
	x.Reinforced = now + 86400 + jitter
	x.Den.Tick += x.Reinforced - now
	x.Den.Regen = x.Reinforced
	x.Den.Reclaimed = 0
}
func (x *stead) handleDen(t *workTx) string {
	if x.Owner != t.p.ID {
		return "只有栖舱管理者可以操作"
	}
	switch t.req.Action {
	case "yardTake":
		if t.item == nil || t.item.ID != archiveKey || !x.collecting(t.now) {
			return "栖舱须已上线、退出强化且护盾高于 50%"
		}
		if !x.inRange(t.z, t.p, 2.5) {
			return "请接近栖舱至 2,500 m 以内"
		}
	case "yardRepair":
		if x.Reinforced > t.now {
			return "强化期间不能检修"
		}
		x.Den.Regen = 0
		x.Den.Reclaimed = 0
		x.Reinforced = 0
	case "yardScoop":
		if !x.collecting(t.now) {
			return "强化或修复中的栖舱不能回收"
		}
		if len(x.Locker) > 0 {
			return fmt.Sprintf("请先取出剩余 %d 份密存凭证", x.Locker[archiveKey])
		}
		t.q.Warning = "回收后发展进度归零，尚未完成的委托不再改善栖舱。"
	default:
		return "边卫栖舱仅供其管理者提取密存凭证、检修或回收"
	}
	return ""
}
