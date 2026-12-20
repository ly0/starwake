package sim

import "fmt"

// A lock belongs to the departure pocket. Its rule is pinned at spawn:
// existing expeditions keep the gates that were advertised to their crews.
type gateCheck struct {
	Item   int  `json:"item"`
	Held   int  `json:"held"`
	Burns  bool `json:"burns"`
	Source bool `json:"source"`
}

func (s surveySite) gatePolicy() int {
	switch farKind(s.Way) {
	case recess:
		return s.Rooms - 1
	case compound:
		if s.Tier >= 7 {
			return 1
		}
		if s.Tier >= 4 {
			return -1
		}
	case expeditionTrail:
		return -1
	}
	return 0
}
func (s surveySite) checks(room int) bool {
	return room > 0 && room < s.Rooms && (s.Credential == room || s.Credential == -room)
}
func (s surveySite) reportCode(p *pilot, room int) *gateCheck {
	if !s.checks(room) {
		return nil
	}
	code := pickArticle("prize", "permit")
	return &gateCheck{code, p.Load[code], s.Credential > 0, s.Supplied&(1<<room) != 0 && s.Expended&(1<<room) == 0}
}
func (s surveySite) requestPass(p *pilot, c Command) (int, string) {
	k := s.reportCode(p, s.ordinal(p.grid.info.Orbit))
	if k == nil {
		return 0, ""
	}
	if k.Held <= 0 {
		if k.Source {
			return 0, "请先拾取本层补给中的监察通行码"
		}
		return 0, "需要在货舱携带监察通行码，可在前哨异常补给或市场取得"
	}
	if k.Burns {
		if c.Value != k.Item {
			return 0, "激活将消耗一枚监察通行码，请确认"
		}
		return k.Item, ""
	}
	return 0, ""
}
func (p *pilot) payPass(id int) {
	if id == 0 {
		return
	}
	prev := p.holdSpace(p.Load)
	p.Load.add(id, -1)
	p.Freight += p.holdSpace(p.Load) - prev
	p.notice("已消耗一枚监察通行码")
	p.dirty()
}
func (s surveySite) patrolCache(room int) stockpile {
	if farKind(s.Way) == dispatchSite {
		return s.caseCargo()
	}
	key := "shell"
	if s.Realm >= SectorCount {
		key = "blue"
	}
	goods := stockpile{pickArticle("prize", key): max(1, 1+s.Tier/2)}
	// District patrols provide a supply of codes independent of the locked site.
	if s.checks(room) || farKind(s.Way) == skirmish && !schoolSpace(s.Realm) {
		goods.add(pickArticle("prize", "permit"), 1)
	}
	if s.Tier >= 4 {
		v := byBranch["implant"]
		goods.add(v[int(riftMix(int(s.ID), room))%len(v)], 1)
	}
	s.pulseLot(goods, room)
	s.limiterLot(goods, room)
	s.bonusCargo(goods, room)
	return goods
}

// Validate the entire parcel before modifying hold space or a shared cache.
// The hull rounds up its total occupied volume once, not each individual stack.
func (p *pilot) stowReward(items stockpile) string {
	return p.stowWithPaper(items, 0)
}
func (p *pilot) stowWithPaper(items stockpile, extra int) string {
	if len(items) == 0 {
		return "补给已经取走"
	}
	for k, n := range items {
		if n < 1 || product(k) == nil || n > maxDeposit || p.Load[k] > maxDeposit-n {
			return "货舱堆叠已满"
		}
	}
	used := p.holdLitres(p.Load)
	delta := (used+items.litres()+999)/1000 - (used+999)/1000
	if delta+extra > p.room() {
		return fmt.Sprintf("还需腾出 %d m³ 货舱，物资仍留在原处", delta+extra-p.room())
	}
	for _, k := range items.ids() {
		p.Load.add(k, items[k])
		p.notice(fmt.Sprintf("回收 · %s × %d", product(k).Name, items[k]))
	}
	p.Freight += delta
	p.dirty()
	return ""
}
