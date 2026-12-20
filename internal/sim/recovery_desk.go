package sim

import (
	"fmt"
	"math"
	"slices"
)

// The global scene has silhouettes, hull state and access markings. Cargo
// never travels on the common stream. The personal survey may see a manifest
// only alongside its container, whether on an intact wreck or in a jettison.
type salvageEntry struct {
	Reagent     int         `json:"reagent,omitempty"`
	Operation   int         `json:"operation,omitempty"`
	Player      bool        `json:"player,omitempty"`
	Hull        int         `json:"hull,omitempty"`
	Born        int64       `json:"born,omitempty"`
	Revision    int64       `json:"rev,omitempty"`
	Items       []wreckItem `json:"items,omitempty"`
	Blocked     string      `json:"blocked,omitempty"`
	Risk        string      `json:"risk,omitempty"`
	Site        int64       `json:"site"`
	Serial      int         `json:"serial"`
	Packed      bool        `json:"packed,omitempty"`
	Full        bool        `json:"full,omitempty"`
	Name        string      `json:"name"`
	Target      string      `json:"target"`
	Gap         float64     `json:"gap"`
	Locked      bool        `json:"locked,omitempty"`
	Inside      bool        `json:"inside,omitempty"`
	ToolPenalty int         `json:"penalty"`
	Owner       string      `json:"owner,omitempty"`
	Access      string      `json:"access"`
	Expires     int64       `json:"expires"`
	Cargo       stockpile   `json:"cargo,omitempty"`
}
type headReading struct {
	Slot     int     `json:"slot"`
	Item     int     `json:"item"`
	Reach    int     `json:"reach"`
	Draw     int     `json:"draw"`
	Chance   float64 `json:"chance"`
	Target   string  `json:"target,omitempty"`
	Seconds  int     `json:"seconds,omitempty"`
	Attempts int     `json:"attempts,omitempty"`
}
type salvagePanel struct {
	Entries []salvageEntry `json:"entries"`
	Tools   []headReading  `json:"tools"`
	Rank    int            `json:"rank"`
	Bonus   float64        `json:"bonus"`
}
type recoveryCycle struct {
	object   *site
	due      uint64
	attempts int
	item     int
}
type salvageTimers [8]recoveryCycle

func (z *sector) lawfulWreck(p *pilot, owner string, now int64) bool {
	if owner == "" || p.ID == owner || p.Law.right(owner, now) {
		return true
	}
	// A third party's active offence permits access. Never read mutable
	// law state across grids without its lock.
	q := z.players[owner]
	return q != nil && q.Law.tag(now) != ""
}
func (h *clearingHouse) claimKind(p *pilot, f recoveryLot, party []string, now int64) string {
	if f.Released || f.Claim == "" {
		return "shared"
	}
	if f.Claim == p.ID {
		return "own"
	}
	if co := h.Network.Rosters[p.ID]; co > 0 && co == h.Network.Rosters[f.Claim] {
		return "company"
	}
	z := p.grid
	if slices.Contains(party, p.ID) && slices.Contains(party, f.Claim) {
		if q := z.world.registry[f.Claim]; q != nil && q.grid.realm() == z.realm() {
			return "fleet"
		}
	}
	if z.lawfulWreck(p, f.Claim, now) {
		return "legal"
	}
	return "other"
}
func (z *sector) theft(p *pilot, v *site, now int64) {
	// Theft incurs a suspect flag. No gun was fired, no limited
	// engagement with the victim is started and there is no security hit.
	if p.Law.Criminal <= now {
		p.Law.Criminal = 0
		p.Law.Suspect = now + felonySeconds
		p.notice("嫌疑标记 15 分钟 · 取走他人物资，所有飞行员均可合法攻击你")
	}
	p.write(now, "未获授权取货 · "+v.Name, 0)
	p.fresh, z.fresh = true, true
}
func (p *pilot) reclaimer(slot int) *article {
	if slot < 0 || slot >= 8 {
		return nil
	}
	a := product(p.Equipment.Instruments[p.Active][slot])
	if a == nil || a.Role != "reclaimer" || p.subject(40) < a.Need[0][1] {
		return nil
	}
	return a
}
func (p *pilot) baseRecovery(a *article) float64 {
	return a.Stats["recoverChance"]*float64(p.subject(40)) + p.mind["salvage"]
}
func (h *clearingHouse) recoverySheet(p *pilot, now int64, party []string) *salvagePanel {
	z := p.grid
	if len(z.space.finds) == 0 || p.Docked {
		return nil
	}
	var q *salvagePanel
	for _, site := range z.space.finds {
		if site.recovered.Site == 0 {
			continue
		}
		s, f, ok := z.recoveryRecord(h, site, now)
		if !ok {
			continue
		}
		if q == nil {
			q = &salvagePanel{Rank: p.subject(40), Bonus: p.mind["salvage"]}
		}
		gap := distance(&p.ship, &site.Entity)
		k := salvageEntry{Site: s.ID, Serial: f.Index + 1, Packed: f.Packed, Full: !f.Taken, Name: site.Name, Target: site.ID, Gap: gap, Locked: z.hasFix(p, &site.Entity), ToolPenalty: f.access(), Expires: f.Expiry, Access: h.claimKind(p, f, party, now), Owner: h.names[f.Claim], Inside: gap <= crateLootKM}
		if k.Full && k.Access == "other" && z.info.Security > 0 {
			k.Risk = suspect
		}
		if site.hulk {
			h.Wrecks[s.ID].read(&k, p)
		}
		if !f.Taken && k.Inside {
			k.Cargo = f.Contents
		}
		q.Entries = append(q.Entries, k)
	}
	if q == nil {
		return nil
	}
	for i := 0; i < 8; i++ {
		a := p.reclaimer(i)
		if a == nil {
			continue
		}
		r := headReading{Slot: i, Item: a.ID, Reach: a.n("reach"), Draw: p.moduleCost(a.n("draw")), Chance: p.baseRecovery(a)}
		if p.salvagers != nil {
			t := p.salvagers[i]
			if t.object != nil && a.ID == t.item {
				r.Target = t.object.ID
				r.Attempts = t.attempts
				if z.launchFrame < t.due {
					r.Seconds = int((t.due - z.launchFrame + 4) / 5)
				}
			}
		}
		q.Tools = append(q.Tools, r)
	}
	return q
}
func (z *sector) recoveryOrder(h *clearingHouse, p *pilot, c Command, now int64) string {
	if p.Docked || p.crossing() || p.receiving() || p.Action == "slip" || p.Action == "spool" || p.masked() {
		return "请先结束航程或解除隐匿"
	}
	v := z.find(c.Target)
	s, f, ok := z.recoveryRecord(h, v, now)
	if !ok || s.ID != c.Ref {
		return "残骸或货柜已离开原位，请重新选择"
	}
	switch c.Mode {
	case "takeWreck":
		if f.Taken {
			return "货物已被取走"
		}
		if distance(&p.ship, &v.Entity) > crateLootKM {
			return "请先接近货物至 2.5 km 内"
		}
		foreign := h.claimKind(p, f, c.Party, now) == "other"
		risk := foreign && z.info.Security > 0
		if foreign && c.Value != 1 {
			return "货物归其他舰长，请确认后再取走"
		}
		if risk && (!p.Safety.permits(suspect) || c.Lane != 1) {
			return "交战保护 · 取走他人物品将触发 15 分钟嫌疑标记，请检查保护设置并确认"
		}
		if v.hulk {
			next, why := h.Wrecks[s.ID].transfer(p, c)
			if why != "" {
				return why
			}
			h.Wrecks[s.ID] = next
			f = next.Lot
		} else {
			if why := p.stowReward(f.Contents); why != "" {
				return why
			}
			f.Taken = true
		}
		if risk {
			z.theft(p, v, now)
		}
		if f.Packed && f.Taken {
			z.retire(v)
			for _, pilot := range z.pilots {
				pilot.cease(v.ID)
			}
		} else {
			v.applyMarks(f)
		}
		if f.Taken {
			p.progress("recover", 1)
		}
	case "freeWreck":
		if f.Claim != p.ID || f.Released || f.Taken {
			return "仅归属舰长可放弃未领取的货物"
		}
		f.Released = true
		v.applyMarks(f)
		p.notice("已向所有人开放这批货物")
	case "stripWreck":
		if f.Packed {
			return "漂浮货柜只含物资，无法打捞"
		}
		return z.toggleSalvage(p, v, f, c.Slot, c.Value)
	default:
		return "未知回收指令"
	}
	z.saveRecovery(h, v, s, f, now)
	z.fresh = true
	return ""
}
func (z *sector) cycleCheck(p *pilot, v *site, a *article, penalty int) string {
	if !z.hasFix(p, &v.Entity) {
		return "请先完成残骸锁定"
	}
	if distance(&p.ship, &v.Entity) > a.Stats["reach"]*.001 {
		return fmt.Sprintf("请先进入打捞器范围 %d km", a.n("reach")/1000)
	}
	if p.baseRecovery(a)+float64(penalty) <= 0 {
		return "打捞成功率为零，请提升残骸打捞技能或更换设备"
	}
	return ""
}
func (z *sector) toggleSalvage(p *pilot, v *site, f recoveryLot, slot, action int) string {
	a := p.reclaimer(slot)
	if a == nil {
		return "请先在高槽安装并上线打捞器"
	}
	if p.salvagers != nil && p.salvagers[slot].object != nil {
		if p.salvagers[slot].object != v || action != 0 {
			return "该槽位正在作业，请先停用"
		}
		p.salvagers[slot] = recoveryCycle{}
		p.notice("打捞器已停用")
		return ""
	}
	if action != 1 {
		return "该打捞器未启动"
	}
	if why := z.cycleCheck(p, v, a, f.access()); why != "" {
		return why
	}
	cost := p.moduleCost(a.n("draw"))
	if p.Energy < cost {
		return "电容不足，无法启动打捞器"
	}
	p.Energy -= cost
	if p.salvagers == nil {
		p.salvagers = &salvageTimers{}
	}
	p.salvagers[slot] = recoveryCycle{object: v, due: z.launchFrame + uint64(airFrames(a.n("cycle"))), item: a.ID}
	p.notice(fmt.Sprintf("高槽 %d · 开始打捞", slot+1))
	return ""
}

// A failed cycle rechecks power. Moving away, losing lock, switching hulls
// or a competing recovery cancels the cycle without issuing any goods.
func recoveredOn(seed int, frame uint64, difficulty float64) bool {
	chance := int(math.Round(math.Min(100, math.Max(0, difficulty)) * 100))
	return int(riftMix(seed, int(frame))%10000) < chance
}
func (z *sector) processSalvage(p *pilot, frame uint64) {
	alive := false
	bank := p.salvagers
	for i, start := range bank {
		if start.object == nil {
			continue
		}
		a := p.reclaimer(i)
		v := start.object
		stop := func(note string) {
			bank[i] = recoveryCycle{}
			if note != "" {
				p.notice(fmt.Sprintf("高槽 %d · %s", i+1, note))
			}
		}
		if a == nil || start.item != a.ID || z.objects[v.ID] != &v.Entity || v.expiry <= z.world.now() {
			stop("")
			continue
		}
		penalty := [4]int{0, 0, -10, -20}[v.Variant]
		if why := z.cycleCheck(p, v, a, penalty); why != "" {
			stop(why)
			continue
		}
		if start.due > frame {
			alive = true
			continue
		}
		seed := int(pilotPhase(p.ID)) + int(v.recovered.Site)*191 + v.recovered.Index*107 + i*1937
		if !recoveredOn(seed, frame, p.baseRecovery(a)+float64(penalty)) {
			cost := p.moduleCost(a.n("draw"))
			if p.Energy < cost {
				stop("电容不足，打捞器已停止")
				continue
			}
			bank[i].due = frame + uint64(airFrames(a.n("cycle")))
			bank[i].attempts++
			p.Energy -= cost
			if start.attempts == 0 {
				p.notice("本轮未能分离材料，打捞器自动重试")
			}
			alive = true
			continue
		}
		h := &z.world.hub
		h.Lock()
		now := z.world.now()
		s, f, ok := z.recoveryRecord(h, v, now)
		if !ok || f.Packed {
			h.Unlock()
			stop("")
			continue
		}
		if f.Scrap > p.room() {
			h.Unlock()
			stop("货舱空间不足，残骸仍在原处")
			continue
		}
		z.logRecorder(h, p, v, now)
		z.retireFrame(h, v, s, f, now)
		h.Unlock()
		if f.Scrap > 0 {
			p.adjust(salvage, f.Scrap)
		}
		p.progress("salvage", 1)
		z.impact(&p.ship, &v.Entity, "salvage", f.Scrap)
		text := "打捞成功，未发现可用零件"
		if f.Scrap > 0 {
			text = fmt.Sprintf("打捞成功 · 获得 %d 份残骸零件", f.Scrap)
		}
		if !f.Taken {
			text += "，未取物资置于原位货柜"
		}
		stop(text)
	}
	if !alive {
		p.salvagers = nil
	}
}
func (z *sector) droneSalvage(p *pilot, d *sortie, v *site) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	s, f, ok := z.recoveryRecord(h, v, now)
	if !ok || f.Packed {
		d.mode = "recall"
		return
	}
	z.logRecorder(h, p, v, now)
	z.retireFrame(h, v, s, f, now)
	d.mode = "recall"
	if f.Scrap > 0 {
		d.haul = salvage
		d.amount = f.Scrap
	} else {
		p.progress("salvage", 1)
		p.notice("无人机打捞成功，未发现可用零件")
	}
	if !f.Taken {
		p.notice("残骸转为原位货柜，靠近后可提取原有货物")
	}
	z.impact(&d.Entity, &v.Entity, "salvage", f.Scrap)
}

func recoveryDroneChance(p *pilot, a *article, tier int) float64 {
	// Hull/implant bonuses on ship modules do not apply to a drone.
	return a.Stats["scrap"]*(1+float64(p.subject(38))) + float64(p.subject(39)) + float64([4]int{0, 0, -10, -20}[tier])
}

// Private per-frame readings keep the high-slot controls responsive even
// with the scanner closed. A packed scene never carries pilots' targets.
type salvageRing struct {
	Slot     int    `json:"slot"`
	Item     int    `json:"item"`
	Site     int64  `json:"site"`
	Target   string `json:"target"`
	Left     int    `json:"left"`
	Attempts int    `json:"attempts"`
}

func (p *pilot) highRings(frame uint64) *[]salvageRing {
	if p.salvagers == nil {
		return nil
	}
	var out []salvageRing
	for slot, job := range p.salvagers {
		if job.object != nil && job.due > frame {
			out = append(out, salvageRing{slot, job.item, job.object.recovered.Site, job.object.ID, int(job.due - frame), job.attempts})
		}
	}
	if len(out) == 0 {
		return nil
	}
	return &out
}
