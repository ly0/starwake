package sim

import (
	"fmt"
	"math"
	"slices"
)

// Access belongs to the present pilot on this grid. It is not persistent
// and never transfers to the next owner of a hull. Each service uses two
// independent permission bits: fleet and player corporation.
type mobileBayAccess struct {
	key  int64
	hull int
	mask int
}

const (
	yardFitBit   = 1
	yardStockBit = 4
	yardBoardBit = 16
)

type sharedService struct {
	Pilot       string         `json:"pilot"`
	Hull        int            `json:"hull"`
	Name        string         `json:"name"`
	Permissions int            `json:"permissions"`
	Key         int64          `json:"key"`
	Range       int            `json:"range"`
	Workshop    string         `json:"workshop,omitempty"`
	Frames      []securedBerth `json:"frames,omitempty"`
	Stock       stockpile      `json:"stock,omitempty"`
	Free        int            `json:"free,omitempty"`
}

func (p *pilot) offersBays() int {
	flags := 0
	if deckLimit(p.Active, 0) > 0 {
		flags |= 3*yardFitBit | 3*yardBoardBit
	}
	if deckLimit(p.Active, fleetStore) > 0 {
		flags |= 3 * yardStockBit
	}
	return flags
}
func (p *pilot) besideBay(now int64) bool {
	return !p.Docked && p.Hull > 0 && !p.masked() && !p.receiving() && !p.crossing() && !p.veiled() && p.SlingMS == 0 && p.handoffLeft() == 0 && p.Action != "slip" && p.Action != "spool" && p.Action != "jump" && p.TransferUntil <= now && p.Shuttle.Total == 0 && !p.grid.separate() && farKind(p.grid.info.Orbit) != abyss && p.run == nil && p.practice == nil && p.launch == nil
}
func (p *pilot) getBay(q *pilot, party []string, now int64) int {
	if p == nil || q == nil || p == q || q.service.mask == 0 || q.Active != q.service.hull || p.grid != q.grid ||
		!q.besideBay(now) || !p.besideBay(now) {
		return 0
	}
	m := 0
	if p.permitsRide(q, party) {
		m |= yardFitBit | yardStockBit | yardBoardBit
	}
	if g := p.guild(); g > 0 && g == q.guild() {
		m |= (yardFitBit | yardStockBit | yardBoardBit) * 2
	}
	return m & q.service.mask & q.offersBays()
}
func (t *workTx) listBays(d *fleetDesk) {
	p := t.p
	d.Permissions = p.service.mask
	d.Token = p.service.key
	d.Access = p.offersBays()
	if !p.besideBay(t.now) {
		return
	}
	for _, q := range t.z.pilots {
		m := p.getBay(q, t.party, t.now)
		if m == 0 {
			continue
		}
		gap := distance(&p.ship, &q.ship)
		if gap > 10 {
			continue
		}
		v := sharedService{Pilot: q.ID, Hull: q.Active, Name: q.ship.Name, Permissions: m, Key: q.service.key, Range: int(math.Ceil(gap * 1000))}
		if gap <= bridgeKM {
			if m&(3*yardFitBit) != 0 {
				v.Workshop = p.fittingProblem(t.now)
			}
			deck := q.Decks[q.Active]
			if m&(3*yardBoardBit) != 0 && deck != nil {
				for _, s := range deck.Frames {
					v.Frames = append(v.Frames, s.summary())
				}
			}
			if m&(3*yardStockBit) != 0 {
				v.Free = deckLimit(q.Active, fleetStore) * 1000
				if deck != nil {
					v.Stock = deck.Fleet
					v.Free -= deck.Fleet.litres()
				}
			}
		}
		d.Bays = append(d.Bays, v)
	}
}

// Called on the source grid before a ledger lock is acquired. No vacant
// hull is published even momentarily during direct maintenance boarding.
func (z *sector) orderBay(p *pilot, c Command, now int64) string {
	if c.Op == "bayOpen" {
		if c.RunID != p.service.key || c.Pulse < 0 || c.Pulse & ^p.offersBays() != 0 {
			return "维护舰或权限已变，请刷新"
		}
		if c.Pulse == 0 {
			p.service = mobileBayAccess{}
			p.notice("已关闭所有舰外访问权限")
			return ""
		}
		if !p.besideBay(now) || p.inCapsule() || p.systemSerial >= 1<<52-2 {
			return "当前航行状态不能开放舰外访问"
		}
		p.systemSerial++
		p.service = mobileBayAccess{p.systemSerial, p.Active, c.Pulse}
		p.notice("访问权限已更新 · 离开航区、停靠或断线后自动关闭")
		return ""
	}
	q := z.players[c.Target]
	m := p.getBay(q, c.Party, now)
	if q == nil || m == 0 || q.service.key <= 0 || c.RunID != q.service.key || distance(&p.ship, &q.ship) > bridgeKM || q.systemSerial >= 1<<52-2 {
		return "请靠近至 2,500 m 内，核对最新的舰队或军团权限"
	}
	if p.Law.Weapons > now || p.Law.pending(now) || p.Law.Intercept > 0 || p.Law.Criminal > now || p.PendingTrace > now || p.dockLocked() {
		return "交战、追缉或舰体限制期间无法移交"
	}
	if c.Mode == "board" {
		if m&(3*yardBoardBit) == 0 || !p.inCapsule() || p.Equipment.Order >= maxEquipmentOrder-1 || p.Rack.Order >= maxEquipmentOrder-1 || p.escortGuard != nil || p.PodDeadline != 0 {
			return "请驾驶太空舱，确认拥有登舰权限并停止自毁"
		}
		d := q.Decks[q.Active].copy()
		at := slices.IndexFunc(d.Frames, func(v retainedHull) bool { return v.Serial == c.Ref && v.Hull == c.Charge })
		if at < 0 {
			return "维护舱中的舰船已变更"
		}
		frame := d.Frames[at]
		vacancy := z.emptyLaunch(q.ID, &q.ship, frame)
		if vacancy == nil {
			return "附近没有安全的出舱位置"
		}
		next, why := p.arrivalFit(vacancy)
		if why != "" {
			return why
		}
		d.Frames = slices.Delete(d.Frames, at, at+1)
		q.setDeck(q.Active, d)
		old := len(p.Lockers)
		z.clearVehicle(p)
		p.notice(z.embark(p, next, vacancy, now, old))
		q.write(now, p.ship.Name+" 已从维护舱登舰 · "+codex.Hulls[frame.Hull].Name, 0)
		q.notice(p.ship.Name + " 已从维护舱登舰")
	} else {
		if p.inCapsule() || m&(3*yardStockBit) == 0 || c.Mode != "take" && c.Mode != "store" {
			return "当前没有舰队机库移交权限"
		}
		a := product(c.Charge)
		if a == nil || !storesKit(fleetStore, a) || c.Pulse <= 0 || c.Pulse > maxDeposit {
			return "请核对物资种类和数量"
		}
		d := q.Decks[q.Active].copy()
		l := p.Load.copy()
		n, action := c.Pulse, "存入"
		if c.Mode == "take" {
			n = -n
			action = "取走"
		}
		if l[a.ID]-n < 0 || l[a.ID]-n > maxDeposit || d.Fleet[a.ID]+n < 0 || d.Fleet[a.ID]+n > maxDeposit {
			return "可用库存已变化"
		}
		l.add(a.ID, -n)
		d.Fleet.add(a.ID, n)
		extra := p.holdSpace(l) - p.holdSpace(p.Load)
		if !q.acceptsDeck(q.Active, d) || !l.valid(maxDeposit) || l.space() > maxDeposit || extra > p.room() {
			return "舰队机库或随舰货舱容量不足"
		}
		p.Load = l
		p.Freight += extra
		q.setDeck(q.Active, d)
		line := fmt.Sprintf("%s%s × %d", action, a.Name, c.Pulse)
		p.write(now, q.ship.Name+" · "+line, 0)
		q.write(now, p.ship.Name+" · "+line, 0)
		p.notice(line)
		q.notice(p.ship.Name + " · " + line)
	}
	q.systemSerial++
	q.service.key = q.systemSerial
	p.dirty()
	q.dirty()
	p.fresh, q.fresh = true, true
	return ""
}
