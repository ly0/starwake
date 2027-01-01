package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
)

type yardActor struct {
	silo    *Entity
	plating condition
	Entity
	id               int64
	veilFrom, veilTo int64
	disabled         bool
}

func (x *stead) shielded(now int64) bool {
	return x.InTrust || x.Reinforced > now || x.received(now) || x.fixed() && now >= x.Born+900 && now < x.Finish
}

// A titled hub may be removed on another grid by the campaign resolver
// or by the director's countdown. Retire the local actor and its live
// capture links together. Never replay an explosion for a new arrival.
func (z *sector) missingPost(id int64) {
	if b := z.posts[id]; b != nil && b.Variant == orbitalLift {
		z.impact(&b.Entity, &b.Entity, "shatter", 0)
		z.announce(b.Name + " · 轨道吊港已拆毁")
	}
	if b := z.posts[id]; b != nil && b.Variant == jurisdictionHub {
		z.stopLinks(id)
		if b.Chain != nil && b.Chain.War != nil {
			z.impact(&b.Entity, &b.Entity, "shatter", 0)
			z.announce(b.Name + " · 中枢解体，主权已解除")
		}
	}
	z.removePost(id)
}
func (z *sector) removePost(id int64) {
	z.loseStationWings(id)
	z.releaseDeck(z.fireDecks[id], "已离开驻港火控")
	z.leavePost(id)
	if id != 0 && id == z.strata.ID {
		z.clearBeds()
	}
	if z.antenna.ID == id {
		z.antenna = postProgress{}
	}
	if z.commandPost == id {
		z.commandPost = 0
		z.operator = ""
		z.defenseSlots = [4]int{}
	}
	if d := z.posts[id]; d != nil {
		if d.silo != nil {
			for _, p := range z.pilots {
				p.cease(d.silo.ID)
			}
			delete(z.objects, d.silo.ID)
			if z.coldStore == d.silo {
				z.coldStore = nil
			}
		}
		if z.district == &d.Entity {
			z.district = nil
		}
		z.unstaff(&d.Entity)
		delete(z.objects, d.ID)
		delete(z.posts, id)
		z.fresh = true
	}
}
func (z *sector) syncPost(x *stead, now int64) *yardActor {
	if z.posts == nil {
		z.posts = map[int64]*yardActor{}
	}
	a := z.posts[x.ID]
	if a == nil {
		a = &yardActor{id: x.ID}
		z.posts[x.ID] = a
		z.fresh = true
	}
	e := &a.Entity
	if e.ID != "" && (e.Face != x.installedFace() || e.Variant != x.Item || e.X != x.Pad[0] || e.Y != x.Pad[1] || e.Z != x.Pad[2]) {
		z.unstaff(e)
	}
	scale := x.hullLayers()
	kind := "habitat"
	if x.mobile() {
		kind = "depot"
	}
	hp := scale[1] + scale[2]
	a.plating = condition{Max: scale}
	for i, n := range scale {
		a.plating.Left[i] = max(0, n-x.Wounds[i])
	}
	*e = Entity{ID: postID(x.ID), Principal: x.Owner, Name: x.Title, Kind: kind, Variant: x.Item, RimM: int(x.rim() * 1000), X: x.Pad[0], Y: x.Pad[1], Z: x.Pad[2], MaxHP: hp, HP: hp - x.Wounds[1] - x.Wounds[2], Shield: scale[0] - x.Wounds[0], Badge: x.phase(now), Immortal: x.shielded(now) || z.world.hub.titled(x)}
	e.Face = x.installedFace()
	if x.Item == jurisdictionHub {
		z.district = e
	} else if z.district == e {
		z.district = nil
	}
	if x.InTrust {
		e.Principal = ""
		e.Chain = z.world.hub.claimInfo(x, now)
	} else if d := z.world.hub.warGuard(x); d != nil {
		e.Chain = z.world.hub.battleLink(d, z.world.hub.Campaigns[x.ID], nil, now)
		e.Badge = e.Chain.Status
	}
	a.disabled = !x.built(now) || !x.warm()
	// Use the same clock and state as the grid. A converted office keeps
	// its new exterior even while commissioning or under reinforcement.
	model := x.model()
	if model.Branch == "orbit" || model.Branch == "frontier" || x.regional() || x.starbase() {
		switch {
		case model.Role == "customs" && !x.Connected:
			e.Machinery = "frame"
		case a.disabled || e.Immortal && !z.world.hub.titled(x) || e.HP <= 0 || x.fieldService() && x.Reinforced != 0:
			e.Machinery = "standby"
		case x.Item == jammerItem && x.Radio.LiveAt > now:
			// Damage can change the badge while the exciter is warming up.
			// Transmit the actual energization state on both scene protocols.
			e.Machinery = "preheat"
		default:
			e.Machinery = "active"
		}
	}
	if x.model().Role == "veil" {
		a.veilFrom, a.veilTo = x.Finish, x.MaxAge
	}
	if mobileNet(x) {
		e.Machinery = "standby"
		if fieldOf(x).active(now) {
			e.Machinery = "active"
		}
	}
	if x.refinery() {
		z.stageMoon(x, now)
	}
	z.objects[e.ID] = e
	z.exposeSilo(a, x, now)
	if a.disabled || a.Immortal || e.HP <= 0 {
		z.unstaff(e)
	} else {
		z.staff(e)
	}
	return a
}
func (z *sector) showPosts(show func(Entity)) {
	if z.hoist != nil {
		show(*z.hoist)
	}
	for _, a := range z.pickets {
		if a != nil {
			show(a.Entity)
		}
	}
	if len(z.ruins) > 0 {
		ids := make([]int64, 0, len(z.ruins))
		for id := range z.ruins {
			ids = append(ids, id)
		}
		slices.Sort(ids)
		for _, id := range ids {
			show(*z.ruins[id])
		}
	}
	if len(z.posts) == 0 {
		return
	}
	ids := make([]int64, 0, len(z.posts))
	for k := range z.posts {
		ids = append(ids, k)
	}
	slices.Sort(ids)
	for _, k := range ids {
		show(z.posts[k].Entity)
		if s := z.posts[k].silo; s != nil {
			show(*s)
		}
	}
}
func (z *sector) checkYards(frame uint64) {
	// An arrival may be observed on any one of the five physics steps.
	// Populate a new citadel grid before processing its first combat step.
	if frame%5 != 0 && (z.yardsReady || !dockGrid(z.info.Orbit) && farKind(z.info.Orbit) != observationOrbit) {
		return
	}
	z.yardsReady = true
	now := z.world.now()
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	z.syncRuins(h, now)
	z.sweepPickets(h, now)
	z.inspectCitadelBerths(h, now)
	z.inspectWakes(h, now)
	if z.info.Security < .5 && validSector(z.realm()) && farKind(z.info.Orbit) != abyss {
		z.prismBeacon = h.surveyLights(now)[z.realm()]
	}
	z.navigation = nil
	if z.info.Security == 0 && validSector(z.realm()) && !z.separate() {
		z.navigation = h.radioStatus(z.realm(), now)
	}
	if len(h.Yards) == 0 && len(z.posts) == 0 {
		return
	}
	for id := range z.posts {
		if h.Yards[id] == nil {
			z.missingPost(id)
		}
	}
	operator := ""
	z.defenseSlots = [4]int{}
	for id, f := range h.Yards {
		if f.Item == jurisdictionHub && !f.Indoor && f.Realm == z.realm() && !z.separate() && !f.expired(now) && !f.received(now) {
			if z.navigation == nil {
				z.navigation = &navNotice{}
			}
			z.navigation.District, z.navigation.DistrictWay = id, f.Way
		}
		if f.Indoor || f.Way != z.info.Orbit || f.Realm != z.realm() {
			continue
		}
		if f.expired(now) {
			z.removePost(id)
			h.dismissPost(f, now)
			continue
		}
		x := h.yard(id, now)
		a := z.syncPost(x, now)
		if x.broadcast() && x.built(now) && !z.runPost(h, x, now) {
			continue
		}
		if x.broadcast() {
			z.antenna = h.Yards[id].reading()
		}
		if a.disabled || a.Immortal {
			continue
		}
		if p := z.players[z.operator]; x.ID == z.commandPost && p != nil && x.inRange(z, p, 30) && x.management(h, p.ID) && x.model().n("tubes") > 0 {
			operator = p.ID
			z.defenseSlots = x.wingSlots()
		}
		if x.model().Role == "tractor" {
			z.pullSalvage(a, x, h, now)
		}
		if (x.fixed() || x.starbase()) && x.citadelSize() == 0 {
			for _, p := range z.pilots {
				if p.fastening(now) || !x.inRange(z, p, 10) || !x.allows(h, p.ID) || p.Law.Weapons > now || p.Law.Criminal > now || p.Fire != "" || p.regenDelay > 0 || len(p.air) > 0 {
					continue
				}
				p.Energy = min(100, p.Energy+5)
				p.overhaul(max(1, p.MaxHull/30))
				p.Shield = min(p.MaxShield, p.Shield+max(1, p.MaxShield/30))
			}
		}
	}
	z.operator = operator
	if operator == "" {
		z.commandPost = 0
	}
}
func (z *sector) pullSalvage(a *yardActor, x *stead, h *clearingHouse, now int64) {
	field := x.model()
	if x.Picked > now {
		return
	}
	var wreck *site
	best := field.Stats["reach"] * .001
	for _, f := range z.space.finds {
		// A station tractor only has an article locker. Never feed it a
		// multi-bay wreck or it would silently erase the other namespaces.
		if f.hulk {
			continue
		}
		if f.Kind == "wreck" || f.Kind == "flotsam" {
			if f.recovered.Site != 0 {
				_, b, ok := z.recoveryRecord(h, f, now)
				if !ok || b.Taken || b.Claim != x.Owner && !b.Released && b.Claim != "" {
					continue
				}
			}
			if n := distance(&a.Entity, &f.Entity); n < best {
				best = n
				wreck = f
			}
		}
	}
	if wreck == nil {
		return
	}
	if best > 2.5 {
		delta := axis3{a.X - wreck.X, a.Y - wreck.Y, a.Z - wreck.Z}.clipped(field.Stats["pull"] * .001)
		wreck.X += delta.x
		wreck.Y += delta.y
		wreck.Z += delta.z
		if s, f, ok := z.recoveryRecord(h, wreck, now); ok {
			f.Rest = [3]float64{wreck.X, wreck.Y, wreck.Z}
			s.setRecord(f, now)
			h.setSite(s)
		}
		return
	}
	y := x.clone()
	if wreck.recovered.Site != 0 {
		s, f, ok := z.recoveryRecord(h, wreck, now)
		if !ok || f.Taken {
			return
		}
		for k, n := range f.Contents {
			if y.Locker[k] > maxDeposit-n {
				return
			}
			y.Locker.add(k, n)
		}
		if y.Locker.space() > y.room() {
			return
		}
		y.Picked = now + int64(max(1, field.n("ms")/1000))
		h.publishYard(y)
		f.Taken = true
		s.setRecord(f, now)
		h.setSite(s)
		z.impact(&a.Entity, &wreck.Entity, "salvage", 1)
		if f.Packed {
			z.retire(wreck)
			for _, p := range z.pilots {
				p.cease(wreck.ID)
			}
		} else {
			wreck.applyMarks(f)
		}
		z.fresh = true
		return
	}
	k := pickArticle("prize", "shell")
	if y.Locker[k] >= maxDeposit-5 {
		return
	}
	y.Locker.add(k, max(1, wreck.Variant))
	if y.Locker.space() > y.room() {
		return
	}
	y.Picked = now + int64(max(1, field.n("ms")/1000))
	h.publishYard(y)
	z.impact(&a.Entity, &wreck.Entity, "salvage", 1)
	z.retire(wreck)
}
func (z *sector) damagePost(p *pilot, e *Entity, n int, source *Entity, label string) {
	for i, a := range z.pickets {
		if a != nil && e == &a.Entity {
			z.damagePicket(i, p, n, source, label)
			return
		}
	}
	h := &z.world.hub
	now := z.world.now()
	var post *yardActor
	for _, a := range z.posts {
		if &a.Entity == e {
			post = a
			break
		}
	}
	if post == nil {
		return
	}
	h.Lock()
	defer h.Unlock()
	raw := h.yard(post.id, now)
	if fix := z.salvo.siege; fix != nil && p != nil {
		// A missile is already paid for. Never redirect it to a new
		// owner or hit a former enemy after an allegiance change.
		x, why := z.batteryPost(h, p, e, now)
		if why != "" || x.siegeLock() != *fix {
			p.Combat.Last = 0
			z.impact(source, e, "immune", 0)
			return
		}
	}
	z.applyPostDamage(h, raw, now, p, e, n, source, label)
}

// The caller holds the exchange lock. All incoming fire shares this
// second's budget, reinforcement boundaries and evacuation transaction.
func (z *sector) applyPostDamage(h *clearingHouse, raw *stead, now int64, p *pilot, e *Entity, n int, source *Entity, label string) {
	if raw == nil || raw.expired(now) {
		return
	}
	if raw.shielded(now) || h.titled(raw) {
		if p != nil {
			p.Combat.Last = 0
		}
		z.impact(source, e, "limit", 0)
		return
	}
	x := raw.clone()
	if x.Pulse != now {
		x.Pulse = now
		x.Applied = 0
	}
	if x.signalTower() && n > 0 {
		n = max(1, n*4/5)
	}
	if cap := x.model().n("rate"); cap > 0 && !x.fieldService() {
		n = min(n, max(0, cap-x.Applied))
	}
	if n <= 0 {
		if p != nil {
			p.Combat.Last = 0
		}
		z.impact(source, e, "limit", 0)
		return
	}
	x.Applied += n
	if x.signalTower() {
		x.radioHit(now, n)
	}
	layers := x.hullLayers()
	if x.fixed() && x.built(now) {
		x.Recover = now + 900
	}
	depleted := false
	var paid healthBands
	for i, cap := range layers {
		if cap == 0 || x.Wounds[i] >= cap {
			continue
		}
		ratio := 100
		if x.fieldService() && i < 2 {
			ratio = 25
		}
		if x.managedDen() && i < 2 {
			ratio -= x.model().n("absorb")
		}
		portion := min(cap-x.Wounds[i], max(1, n*ratio/100))
		prior := x.Wounds[i]
		x.Wounds[i] += portion
		if x.surgeShell() && i < 2 && x.Wounds[i] == cap {
			x.Shell.Excess[i] = 0
		}
		paid[i] = portion
		n = max(0, n-(portion*100+ratio-1)/ratio)
		if x.managedDen() && i == 0 {
			x.Den.Regen, x.Den.Reclaimed = now, 0
			if x.Wounds[i] == cap && x.Reinforced == 0 && x.built(now) {
				x.holdBreak(now)
				z.announce(x.Title + " 进入强化防护")
				break
			}
		}
		if i == 0 && x.model().Role == "depot" && x.Wounds[i]*4 >= 3*cap && raw.Wounds[i]*4 < 3*cap {
			x.Wounds[i] = (3*cap + 3) / 4
			paid[i] = x.Wounds[i] - prior
			x.Reinforced = now + 48*3600
			break
		}
		if x.Wounds[i] >= cap {
			if i == 1 && x.poweredShell() && x.Reinforced == 0 && x.built(now) {
				x.reinforceField(now)
				z.announce(x.Title + " 进入强化防护，服务离线")
				break
			}
			if i == 2 {
				depleted = true
				break
			}
			if x.model().Branch == "orbit" && x.built(now) && i == 0 {
				base := now + 86400
				shift := int64((x.Timer-int(base/3600)%24+24)%24) * 3600
				x.Reinforced = base - base%3600 + shift
				break
			}
			if x.fixed() && x.built(now) && !x.stripped(now) && (i == 1 || x.warm() && x.model().n("size") > 2) {
				base := now + 86400
				if i == 1 {
					base += 86400
				}
				shift := int64((x.Timer-int(base/3600)%24+24)%24) * 3600
				x.Reinforced = base - base%3600 + shift
				x.Recover = x.Reinforced + 900
				x.Retirement = 0
				z.announce(fmt.Sprintf("%s 进入强化防护", x.Title))
				break
			}
		}
		if n == 0 {
			break
		}
	}
	// Only broadcast the damage actually accepted by this structure.
	// Reinforcement can truncate a pulse in the middle of a layer.
	// Record in pre-impact units before a power drop rescales stored damage.
	z.layerImpact(source, e, label, paid.sum(), paid)
	if p != nil {
		p.Combat.Last = paid.sum()
	}
	supplyChange := (x.Item == 6833 && depleted) || (x.managedDen() && (depleted || x.Den.Tick != raw.Den.Tick))
	if supplyChange {
		h.meterGrid(x.Realm, now)
		defer h.meterGrid(x.Realm, now)
	}
	if depleted {
		if x.Item == 5129 {
			h.removeSectorRoutes(x.Realm, now)
		}
		z.impact(source, e, "shatter", 0)
		ruined := h.leaveRuin(x, now)
		if ruined != "" {
			z.effects[len(z.effects)-1].Wreck = ruined
		}
		if x.model().Branch == "orbit" && x.built(now) {
			h.loseCustoms(x)
		}
		if x.managedDen() && rand.IntN(2) == 0 {
			x.Locker = nil
		}
		if x.Item == 6833 {
			if rand.IntN(2) == 0 {
				z.dropReagents(h, x, x.Owner, x.Secured+x.Surplus, now)
			}
			for _, v := range h.Yards {
				if v.Den.Host == x.ID {
					h.yard(v.ID, now)
				}
			}
		}
		h.evacuate(x, now)
		if x.heavyGrid() {
			h.stopDrydocks(x.Realm, now)
		}
		h.dismissPost(x, now)
		z.removePost(x.ID)
		if ruined != "" {
			z.syncRuins(h, now)
			z.announce(x.Title + " 已被摧毁 · 废墟保留 2 小时")
		} else {
			z.announce(x.Title + " 已解体")
		}
		if p != nil {
			p.cease(e.ID)
		}
		return
	}
	x.pauseMoon(now)
	if x.heavyGrid() && (x.Reinforced > now || x.Recover > now) {
		h.stopDrydocks(x.Realm, now)
	}
	h.publishYard(x)
	z.syncPost(x, now)
	z.fresh = true
}

type safetyLot struct {
	Ruin        int64      `json:"ruin,omitempty"`
	Piece       prismPiece `json:"piece,omitzero"`
	Corporation int64      `json:"corp,omitempty"`
	ID          int64      `json:"id"`
	Owner       string     `json:"owner"`
	Realm       int        `json:"realm"`
	Way         int        `json:"way"`
	Drop        int64      `json:"drop"`
	Sealed      stockpile  `json:"sealed"`
	Title       string     `json:"title"`
	Free        bool       `json:"free"`
}

func (h *clearingHouse) evacuate(x *stead, now int64) {
	if h.Safety == nil {
		h.Safety = map[int64]safetyLot{}
	}
	var ruin int64
	if _, ok := h.Ruins[x.ID]; ok {
		ruin = x.ID
	}
	pack := func(owner string, corp int64, b stockpile, free bool) {
		if len(b) == 0 {
			return
		}
		origin := int64(0)
		if free {
			origin = ruin
			corp = 0
		}
		k := h.next()
		h.Safety[k] = safetyLot{Ruin: origin, ID: k, Owner: owner, Corporation: corp, Realm: x.Realm, Way: x.Way, Drop: now, Sealed: b, Title: x.Title, Free: free}
	}
	lost := x.Realm >= SectorCount || x.stripped(now) || x.mobile() || x.starbase()
	if len(x.PrismLoads) > 0 {
		for id, b := range h.PrismBank {
			if b.Yard != x.ID {
				continue
			}
			k := h.next()
			origin := int64(0)
			if lost {
				origin = ruin
			}
			h.Safety[k] = safetyLot{Ruin: origin, ID: k, Owner: b.Owner, Realm: x.Realm, Way: x.Way, Drop: now, Title: x.Title, Free: lost, Piece: b.Piece}
			h.leaveShelf(id)
		}
	}
	for _, o := range x.Stalls {
		pack(o.Pilot, 0, stockpile{o.Item: o.Count}, lost)
	}
	for id, b := range x.Vault {
		pack(id, 0, b, lost)
	}
	pack(x.Owner, x.Corporation, x.Locker, lost)
	pack(x.Owner, x.Corporation, x.Hangar.rescue(), lost)
	for _, j := range x.Jobs {
		if key := j.escrow(); key != 0 {
			pack(j.User, 0, stockpile{key: 1}, lost)
		}
		if j.Until <= now && j.Pause == 0 && harbors.Keels[j.Product].Hull == 0 {
			pack(j.User, 0, stockpile{j.Product: j.Units}, lost)
		}
	}
	free := stockpile{}
	if x.well() {
		free.add(lunarBrace, 1)
		if a := x.Pump; a != nil {
			if a.Gas > 0 {
				free.add(wellGas, max(1, a.Gas/2))
			}
			for k, n := range a.Bin {
				if n > 0 {
					free.add(k, max(1, n/2))
				}
			}
		}
	}
	if x.Kernel > 0 {
		free.add(x.Kernel, 1)
	}
	for i, m := range x.Parts {
		if !x.factoryService() && product(m.Item).Slot != 5 && riftMix(int(x.ID), i)%2 == 0 {
			free.add(m.Item, 1)
			if m.Clip.Units > 0 {
				free.add(m.Clip.Charge, m.Clip.Units)
			}
		}
	}
	if x.Fuel > 0 {
		// Preserve the old half-stock salvage budget and return the actual grades.
		rest := *x
		rest.burnBlocks(x.Fuel - max(1, x.Fuel/2))
		for id, n := range rest.blockStacks() {
			free.add(id, n)
		}
	}
	pack(x.Owner, 0, free, true)
}
func (t *workTx) releaseLot() string {
	h, r, now, q := t.h, t.req, t.now, t.q
	b, ok := h.Safety[r.Ticket]
	if !ok {
		return "未找到安全转移包裹"
	}
	if b.Free {
		if t.p.Docked || t.z.realm() != b.Realm || t.z.info.Orbit != b.Way || b.Drop+wreckLifetime <= now {
			return "残存物资已经失效或不在当前航区"
		}
		if b.Ruin != 0 && !t.nearRuin(b) {
			return "请在滑跃结束后靠近废墟，距外缘 2,500 米内才能拾取"
		}
	} else {
		if !b.entitled(h, t.p.ID) || t.local < 0 || b.Drop+5*86400 > now {
			return "物资尚在转移，需等待 5 天并到站领取"
		}
		if b.Realm != t.p.sector && b.Drop+20*86400 > now {
			return "前 20 天只能在原星系取回"
		}
	}
	if b.Piece.Serial != 0 || r.Action == "prismClaim" {
		return t.claimPrism(b)
	}
	v := t.item
	if v == nil || r.Count <= 0 || b.Sealed[v.ID] < r.Count {
		return "物资包裹中没有足够数量"
	}
	if b.Free {
		if t.p.Active == 5 && isBulk(v) {
			q.Bulk = stockpile{v.ID: r.Count}
		} else {
			q.Cargo = stockpile{v.ID: r.Count}
		}
	} else {
		fee := .005
		if b.Realm != t.p.sector {
			fee = .15
		}
		q.Charge = int(math.Ceil(float64(v.Price*r.Count) * fee))
		q.Changes = stockpile{v.ID: r.Count}
	}
	q.Label = "领取资产 · " + v.Name
	t.apply = func(_ *holding) {
		b.Sealed = b.Sealed.copy()
		b.Sealed.add(v.ID, -r.Count)
		if len(b.Sealed) == 0 {
			delete(h.Safety, b.ID)
		} else {
			h.Safety[b.ID] = b
		}
	}
	return ""
}
