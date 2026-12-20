package sim

import (
	"fmt"
	"math"
	"slices"
)

type roomDetails struct {
	Clouds     []cloudReading `json:"clouds,omitempty"`
	Reef       int            `json:"reef,omitempty"`
	Objective  string         `json:"objective,omitempty"`
	Waves      int            `json:"waves,omitempty"`
	Prism      *prismInfo     `json:"prism,omitempty"`
	Ward       *wardGroup     `json:"ward,omitempty"`
	Caution    bool           `json:"caution,omitempty"`
	Access     *gateCheck     `json:"access,omitempty"`
	Parcel     stockpile      `json:"parcel,omitempty"`
	Flare      *flareSite     `json:"flare,omitempty"`
	Vaults     []vaultMark    `json:"vaults,omitempty"`
	LinkKM     float64        `json:"linkKm,omitempty"`
	Local      []windReading  `json:"local,omitempty"`
	Centre     [3]float64     `json:"centre,omitzero"`
	Boxes      []prizeMark    `json:"boxes,omitempty"`
	ID         int64          `json:"id"`
	Locked     bool           `json:"locked,omitempty"`
	Object     string         `json:"object"`
	Tag        string         `json:"tag"`
	Kind       string         `json:"kind"`
	Title      string         `json:"title"`
	Stage      int            `json:"stage"`
	Tier       int            `json:"tier"`
	MaxClass   int            `json:"maxClass"`
	Rooms      int            `json:"rooms"`
	Gap        float64        `json:"gap"`
	Open       bool           `json:"open"`
	Empty      bool           `json:"empty"`
	Spoils     bool           `json:"spoils"`
	Caches     int            `json:"caches"`
	Ore        int            `json:"ore"`
	Until      int64          `json:"until"`
	Weather    int            `json:"weather"`
	Penalty    int            `json:"penalty,omitempty"`
	Radius     int            `json:"radius,omitempty"`
	Collectors []cloudGauge   `json:"collectors,omitempty"`
	Drift      int            `json:"drift,omitempty"`
	Lab        *labSurvey     `json:"lab,omitempty"`
	Decode     *decodeView    `json:"decode,omitempty"`
}

func (s surveySite) ordinal(way int) int {
	if sealedWay(way) {
		return farStage(way)
	}
	return farStage(way) + 1
}
func (s surveySite) clearing(way int) bool { return s.Clear >= s.ordinal(way) }
func (s surveySite) guards(way int) bool {
	if s.clearing(way) {
		return false
	}
	switch farKind(way) {
	case skirmish, compound, recess, expeditionTrail, abyss, derelict, dispatchSite, chemicalLab, digitalLab:
		return true
	case outcrop, frostField:
		return s.Realm >= SectorCount && nightClass(s.Realm) != 12
	case nebula:
		return s.Realm >= SectorCount
	case dataVault, artifact:
		return s.Reef > 0 || s.Realm >= SectorCount && nightClass(s.Realm) >= 4 && nightClass(s.Realm) != 12 && nightClass(s.Realm) != 13
	}
	return false
}
func (s surveySite) accessSize() int {
	if !sealedWay(s.Way) {
		return 3
	}
	if s.Tier <= 2 {
		return 1
	}
	if s.Tier <= 4 {
		return 2
	}
	return 3
}
func (h *clearingHouse) roomReport(p *pilot, now int64) *roomDetails {
	z := p.grid
	way := z.info.Orbit
	if !farAddress(way) {
		return nil
	}
	s := h.stage(z.realm(), way)
	if !s.live(now) {
		return nil
	}
	level := s.ordinal(way)
	r := &roomDetails{ID: s.ID, Stage: level, Tag: tagFor(s.ID, s.Realm), Tier: s.Tier, MaxClass: s.accessSize(), Title: s.title(), Rooms: s.Rooms, Gap: p.position().length(), Open: !s.defended(way, now), Empty: !s.occupied(), Caches: s.Caches, Until: s.Until, Ore: s.Ore, Weather: s.Weather}
	if z.riftBeacon != nil {
		r.Object = z.riftBeacon.ID
		r.Locked = z.hasFix(p, z.riftBeacon)
	}
	r.Reef = s.Reef
	if s.Reef > 0 {
		r.Objective = enclaves[s.Reef].Objective
	}
	if s.defended(way, now) {
		r.Waves = s.watchWaves()
		r.Ward = groupFor(s, way)
	}
	r.Spoils = s.Supplied&(1<<level) != 0 && s.Expended&(1<<level) == 0
	r.Access = s.reportCode(p, level)
	if r.Spoils {
		r.Parcel = s.patrolCache(level)
	}
	switch farKind(way) {
	case prismField:
		r.Kind = "phase"
		r.Prism = z.veinReport(h, p, s, now)
	case outcrop, frostField:
		r.Kind = "ore"
		r.Caution = s.guards(way) && !s.defended(way, now)
	case skirmish:
		r.Kind = "anomaly"
	case compound, expeditionTrail, recess, dispatchSite:
		r.Kind = "deadspace"
	case dataVault:
		r.Kind = "data"
	case artifact:
		r.Kind = "relic"
	case chemicalLab, digitalLab:
		r.Kind, r.Lab = "laboratory", s.labReport()
	case derelict:
		r.Kind = "vault"
	case blackout:
		r.Kind = "covert"
		r.Flare = s.flareMark(z, p, now)
	case nebula:
		r.Kind = "gas"
		r.Caution = s.guards(way) && !s.defended(way, now)
		p.cloudPanel(s, r)
	case abyss:
		r.Kind = "abyss"
		r.Radius = shellRadius
		pt := centreOf(way)
		r.Centre = [3]float64{pt.x, pt.y, pt.z}
		r.Spoils = false
		s.boxReport(p, r)
		z.windReport(p, r)
		r.Penalty = s.penalty()
	}
	if s.maxCrates() > 0 {
		s.cratesFor(p, r)
	}
	if p.lattice != nil && p.lattice.Site == s.ID && s.Caches&(1<<p.lattice.Index) != 0 {
		r.Decode = p.lattice.publicView()
	}
	return r
}
func (z *sector) syncBeacon(kind, name string, variant int) {
	if b := z.riftBeacon; b != nil {
		if b.Kind == kind && b.Name == name && b.Variant == variant {
			return
		}
		delete(z.objects, b.ID)
		z.riftBeacon = nil
	}
	if kind != "" {
		b := &Entity{ID: z.localID("field"), Kind: kind, Name: name, Variant: variant, Immortal: true}
		z.riftBeacon = b
		z.objects[b.ID] = b
	}
	z.fresh = true
}
func (z *sector) deployWatch(s surveySite) {
	level := clamp(1+(s.Tier-1)/4, 1, 3)
	scale := 40 + 16*s.Tier
	if farKind(s.Way) == abyss {
		scale = 24 + s.Tier*29
	}
	if farKind(s.Way) == outcrop || farKind(s.Way) == frostField {
		scale = 35
		level = 1
	}
	if schoolSpace(s.Realm) {
		scale = 22
	}
	r := &encounter{ward: groupFor(s, z.info.Orbit), raidState: raidState{Level: level, Name: s.title(), Wave: s.Wave, ID: z.localID("field"), Next: 15, Time: 3000}, source: &site{Entity: Entity{ID: z.localID("field"), Name: "警戒浮标", Kind: "breach"}}, credit: map[string]int{}, restored: map[string]int{}, scale: scale}
	if farKind(z.info.Orbit) == abyss {
		r.ends = s.Until
		r.Time = max(0, 5*int(s.Until-z.world.now()))
	}
	r.Waves, r.Reef, r.fallen = s.watchWaves(), s.Reef, s.retired()
	if r.Wave >= r.Waves {
		r.Wave = r.Waves - 1
	}
	z.space.raid = r
	if s.Reef > 0 {
		z.announce(s.title() + " · " + enclaves[s.Reef].Objective)
	} else {
		z.announce(fmt.Sprintf("发现警戒群 · 第 %d 层，清除后开放通行", s.ordinal(z.info.Orbit)))
	}
}
func (z *sector) disperse() {
	z.enclaveForm = 0
	if farKind(z.info.Orbit) == prismField {
		z.lode = crystalReading{}
		z.charging = nil
		for _, p := range z.pilots {
			p.linkedPrism = 0
		}
	}
	z.discardChamber()
	if r := z.space.raid; r != nil {
		for _, a := range r.units {
			delete(z.objects, a.ID)
		}
		z.space.raid = nil
	}
	for i := range z.rocks {
		delete(z.objects, z.rocks[i].ID)
	}
	z.rocks = nil
	z.clearSecondaryCloud()
	z.syncBeacon("", "", 0)
}
func (z *sector) farPulse(frame uint64) {
	if farKind(z.info.Orbit) == controlSite {
		z.openNode()
		return
	}
	if farKind(z.info.Orbit) == operationField {
		z.openOperation()
		return
	}
	way := z.info.Orbit
	if !farAddress(way) || farKind(way) == consulateDesk || farKind(way) == shelterDock || farKind(way) == mooringArc || farKind(way) == moored || farKind(way) == outerPlanet {
		return
	}
	if frame%5 != 0 && z.pocketID != 0 && farKind(way) != nebula && z.apertureUntil == 0 {
		return
	}
	now := z.world.now()
	h := &z.world.hub
	// Resolve environmental damage with the sector still held, but only
	// after releasing the ledger. Death may settle a courier contract,
	// remove blueprints, archive a loss and request a medical transfer.
	var after func()
	h.Lock()
	defer func() {
		h.Unlock()
		if after != nil {
			after()
		}
	}()
	if farKind(way) == aperture {
		x, side := h.tunnelAt(z.realm(), way, now)
		if side < 0 {
			z.apertureUntil = 0
			z.disperse()
			return
		}
		z.pocketID = x.ID
		z.syncBeacon("hole", "虫洞 · "+x.title(side), nightClass(x.Ends[1-side].Realm))
		mass, life := x.condition(now)
		style := mass | life<<2
		if z.apertureUntil > frame {
			style |= 16
		} else {
			z.apertureUntil = 0
		}
		if z.riftBeacon.Livery != style {
			z.riftBeacon.Livery = style
			z.fresh = true
		}
		return
	}
	s := h.stage(z.realm(), way)
	z.recoverGrid(s, now)
	if !s.live(now) {
		if farKind(way) == nebula {
			for _, p := range z.pilots {
				p.intakes = intakeTimers{}
			}
		}
		z.disperse()
		if farKind(way) == abyss {
			after = func() { z.abyssFall(now) }
		}
		return
	}
	z.pocketID = s.ID
	z.enclaveForm = s.Reef
	if resourceSite(way) && s.Watch == 0 && len(z.pilots) > 0 && s.guards(way) {
		h.alertSite(s.Realm, way, now)
		s = h.stage(s.Realm, way)
	}
	if s.defended(way, now) && s.occupied() && z.space.raid == nil && now >= z.quietAfter {
		z.deployWatch(s)
	}
	switch farKind(way) {
	case prismField:
		z.updateVein(h, s, now)
	case outcrop, frostField:
		if farKind(way) == frostField {
			z.syncBeacon("quarry", "碎冰潮锚", s.Tier)
		} else {
			z.syncBeacon("quarry", "碎晶潮锚", s.Tier)
		}
		if len(z.rocks) == 0 && s.Ore > 0 {
			z.rocks = make([]deposit, 6)
			for i := range z.rocks {
				x := float64(i) * math.Pi / 3
				oreID := s.oreAt(i, z.info.Security)
				d := &z.rocks[i]
				n := s.Hearts[i]
				d.Entity = Entity{ID: z.localID(fmt.Sprintf("reefs-%d", i)), Kind: "asteroid", Name: codex.Goods[oreID].Name + " · 残星", Variant: oreID, HP: n, MaxHP: (1 + s.Tier) * map[bool]int{false: 200, true: 600}[shattered(s.Realm)], X: 11 * math.Cos(x), Y: 9 * math.Sin(x), Z: 1.4 * math.Sin(x*2)}
				z.objects[d.ID] = &d.Entity
			}
		}
	case nebula:
		z.syncClouds(s)
		after = z.harvestCloud(h, s, frame, now)
	case dataVault, artifact, derelict, blackout, chemicalLab, digitalLab:
		z.syncCrates(s)
		if farKind(way) == blackout {
			z.covertPulse(h, s, now)
		}
		for _, p := range z.pilots {
			h.closeReader(p, now, false)
		}
		return
	case compound, recess, expeditionTrail, dispatchSite:
		if s.ordinal(way) == s.Rooms {
			z.syncBeacon("archive", "监守者的储柜", s.Tier)
		} else {
			z.syncBeacon("rail", "加速轨道 · "+s.title(), s.ordinal(way))
		}
	case skirmish:
		z.syncBeacon("archive", "余烬信标", s.Tier)
	case abyss:
		z.syncBeacon("rail", "深渊 · 转接门", s.Weather)
		z.prepareHolds(s)
		z.fillSky(way)
		after = func() { z.abyssWeather(s, now) }
	}
	if z.riftBeacon != nil && (z.riftBeacon.Kind == "rail" || z.riftBeacon.Kind == "archive") {
		locked := 0
		if s.guards(way) {
			locked = 1
		}
		if z.riftBeacon.Livery != locked {
			z.riftBeacon.Livery = locked
			z.fresh = true
		}
	}
}
func (p *pilot) rewardCargo(id, n int) bool {
	if product(id) == nil || n <= 0 || p.Load[id] > maxDeposit-n {
		return false
	}
	used := p.holdLitres(p.Load)
	diff := (used+n*product(id).Volume+999)/1000 - (used+999)/1000
	if diff > p.room() {
		return false
	}
	p.Load.add(id, n)
	p.Freight += diff
	p.notice(fmt.Sprintf("回收 · %s × %d", product(id).Name, n))
	p.dirty()
	return true
}
func (z *sector) clearRoom(r *encounter, success bool) {
	for _, v := range r.units {
		delete(z.objects, v.ID)
	}
	z.space.raid = nil
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	way := z.info.Orbit
	s := h.stage(z.realm(), way)
	if !s.live(now) || s.ID != z.pocketID || !s.defended(way, now) {
		return
	}
	if !success {
		z.quietAfter = now + 30
		z.announce("警戒群将在 30 秒后重新集结")
		return
	}
	room := s.ordinal(way)
	s.Clear = room
	s.Wave = 0
	if farKind(way) != abyss && !laboratory(farKind(way)) {
		s.Supplied |= 1 << room
	}
	if room == s.Rooms && farKind(way) != abyss {
		s.Until = min(s.Until, now+3600)
		if farKind(way) == dispatchSite {
			h.finishOrder(&s, z, r, now)
		}
	}
	h.setSite(s)
	if farKind(way) == abyss {
		z.announce("警戒解除 · 转接门供能完成，储藏舱需单独开启")
		return
	}
	for _, p := range z.pilots {
		if r.credit[p.ID]+r.restored[p.ID] == 0 {
			continue
		}
		if s.Realm >= SectorCount {
			p.notice("渊海没有通缉赏金 · 回收现场补给，可将寂静磁芯运往轨道学宫")
			continue
		}
		bounty := min(maxBalance-p.Credits, (1+s.Tier)*840*(100+h.advantage(p))/100)
		p.Credits += bounty
		p.write(now, "警戒区清理", bounty)
		p.learnStanding(12)
		if laboratory(farKind(way)) {
			p.notice(fmt.Sprintf("警戒解除 · %d CR · 使用档案分析仪读取各舱，提取距离 2.5 km", bounty))
			continue
		}
		p.notice(fmt.Sprintf("警戒解除 · %d CR · 补给箱归先拾取者", bounty))
		if s.Clear == s.Rooms {
			h.newClue(p, s, now)
		}
	}
	z.announce("警戒解除 · 可操作附近设施")
}
func (w *World) roomOrder(p *pilot, c Command, now int64) string {
	z, h := p.grid, &w.hub
	way := z.info.Orbit
	if p.Docked || p.crossing() || p.receiving() || p.Action == "slip" || p.Action == "spool" {
		return "请先结束当前航程"
	}
	if c.Mode == "abyss" || c.Mode == "joinAbyss" {
		return w.openAbyss(p, c, now)
	}
	s := h.stage(z.realm(), way)
	if !s.live(now) || s.ID != c.Ref {
		return "信号已经失效，请重新扫描"
	}
	if s.Owner != "" && s.Owner != p.ID && !slices.Contains(s.Crew[:], p.ID) {
		return "没有该次远征的通行权"
	}
	if farKind(way) == abyss && (c.Mode == "loot" || c.Mode == "reclaim") {
		return h.takeHold(p, c, s)
	}
	if s.defended(way, now) {
		return "区域尚未解除警戒"
	}
	if c.Mode == "step" || c.Mode == "exit" {
		if p.position().length() > 100 {
			return "请接近加速轨道至 100 km 内"
		}
		if farKind(way) == abyss {
			return w.abyssStep(p, c, s, now)
		}
		if !sealedWay(way) || c.Mode == "exit" || farStage(way) >= s.Rooms {
			return "已经抵达终点"
		}
		if p.inCapsule() || codex.Frames[p.Active].Size > s.accessSize() {
			return "舰体超出该区域的通行等级"
		}
		cost, why := s.requestPass(p, c)
		if why != "" {
			return why
		}
		if !z.rideRail(p, 10+10*int(riftMix(way, 91)%3)) {
			return "无法启动加速轨道"
		}
		p.payPass(cost)
		return ""
	}
	switch c.Mode {
	case "decode", "open", "utility", "abort", "collect":
		if s.maxCrates() == 0 {
			return "该区域没有可解析的节点"
		}
		return h.cacheOrder(p, c, s, now)
	}
	if c.Mode == "gas" {
		return p.ventGas(s, c)
	}
	if p.position().length() > 5 {
		return "请靠近设施至 5 km 内"
	}
	switch c.Mode {
	case "loot":
		room := s.ordinal(way)
		if s.Supplied&(1<<room) == 0 || s.Expended&(1<<room) != 0 {
			return "暂无战利品或已被同场舰长取走"
		}
		if why := p.stowReward(s.patrolCache(room)); why != "" {
			return why
		}
		s.Expended |= 1 << room
		if s.Clear >= s.Rooms && s.Caches == 0 && s.Ore == 0 && farKind(way) != abyss {
			s.deplete(now)
		}
		h.setSite(s)
	default:
		return "请选择当前区域允许的操作"
	}
	return ""
}
