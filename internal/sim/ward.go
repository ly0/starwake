package sim

import (
	"fmt"
	"slices"
)

const returnYear = 365 * 24 * 60 * 60

// A ward is a respawn address, independent of the body currently in use and
// of the jump-clone list. Zero in an older save means the actual school
// landing, not the political capital of the chosen culture.
func (p *pilot) firstPort() int {
	if p.Registry != nil {
		return p.Registry.Landing
	}
	return 0
}
func (p *pilot) homePort() int {
	if p.Institute != nil && p.Institute.Ward > 0 && validPort(p.Institute.Ward-1) {
		return p.Institute.Ward - 1
	}
	return p.firstPort()
}
func (g *charter) officePort() int {
	if g == nil {
		return -1
	}
	if g.Office > 0 {
		return g.Office - 1
	}
	return g.Home
}

type wardSummary struct {
	Version  int64          `json:"version"`
	Home     int            `json:"home"`
	School   int            `json:"school"`
	Office   int            `json:"office"`
	Cooldown int64          `json:"cooldown,omitempty"`
	Fleet    []int          `json:"fleet,omitempty"`
	Kept     []securedBerth `json:"kept,omitempty"`
}

func (t *workTx) wardReport() wardSummary {
	p := t.p
	r := wardSummary{Version: p.Equipment.Order, Home: p.homePort(), School: p.firstPort(), Office: t.h.Network.member(p.ID).officePort()}
	if p.Institute != nil {
		r.Cooldown = p.Institute.Reassign
	}
	for i, n := range p.Berths {
		if n == r.Home+1 && p.owns(i) && i != p.Active {
			r.Fleet = append(r.Fleet, i)
		}
	}
	for _, v := range p.Lockers {
		r.Kept = append(r.Kept, v.summary())
	}
	return r
}
func (t *workTx) setWard(a *faculty) string {
	p, r, q := t.p, t.req, t.q
	next := -1
	switch r.Mode {
	case "here":
		if !p.Docked || !validPort(t.local) || t.z.port.Kind != "station" {
			return "请先停靠在提供医疗服务的空间站"
		}
		next = t.local
	case "campus":
		next = p.firstPort()
	case "guild":
		next = t.h.Network.member(p.ID).officePort()
		switch {
		case !validPort(next):
			return "军团没有可用的总部办公室"
		case next == t.local:
			return "已在总部，请直接登记本站"
		case next == p.firstPort():
			return "可免费恢复学院母港"
		case a.Reassign > t.now:
			return fmt.Sprintf("军团远程登记仍需 %d 天", (a.Reassign-t.now+86399)/86400)
		}
		a.Reassign = t.now + returnYear
		q.Warning = "远程登记军团总部后，需等待 365 天才能再次使用这项服务。本站登记和返回学院不受影响。"
	default:
		return "请选择医疗母港"
	}
	if next < 0 || !validPort(next) || r.Port != next {
		return "目的地已变更，请重新选择"
	}
	if p.homePort() == next {
		return "这里已经是你的医疗母港"
	}
	if next == p.firstPort() && r.Mode == "campus" {
		a.Ward = 0
	} else {
		a.Ward = next + 1
	}
	q.Label = "登记医疗母港 · " + whereShip(next)
	if shelterAddress(next) {
		q.Warning += " 沉舟海没有星门，离开需要扫描虫洞或转存至其他克隆。"
	}
	return ""
}

// Death discards the active sockets and ordinary boosters, not the dose
// attached to training, reserve bodies or previously learned skills.
func (p *pilot) loseBody() {
	if p.Institute == nil {
		return
	}
	a := p.Institute.copy()
	a.Implants = [10]int{}
	a.Doses = slices.DeleteFunc(a.Doses, func(d activeDose) bool { return product(d.Item).n("travels") == 0 })
	p.Institute = a
	p.mind = a.effects()
	for i := range p.Equipment.Ships {
		p.checkPower(i)
	}
	for i, k := range p.Lockers {
		test := p.frameProbe(k)
		test.checkPower(k.Hull)
		k.Fit, k.Instruments = test.Equipment.Ships[k.Hull], test.Equipment.Instruments[k.Hull]
		k.Head, k.Lens, k.Groups = test.Rack.Head[k.Hull], test.Rack.Lens[k.Hull], test.Rack.Groups[k.Hull]
		p.Lockers[i] = k
	}
}

func (p *pilot) checkPower(i int) {
	v, ok := parseEquipment(p.Equipment.Ships[i])
	if !ok {
		return
	}
	if _, issue := p.inspectShip(v, p.mind); issue == "" {
		return
	}
	// Keep the paid equipment with its hull. Only deactivate the circuits
	// that can be switched off, preserving installed modifications.
	for j, id := range p.Equipment.Instruments[i] {
		if id > 0 {
			p.Equipment.Instruments[i][j] = -id
		}
	}
	old := v
	for j := 0; j < firstRig; j++ {
		if v.Slots[j] != 0 {
			v.Slots[j] |= offline
		}
	}
	v.Primary = 0
	p.Rack.restow(old, v)
	p.Rack.Groups[i] = links{}
	p.Equipment.Ships[i] = v.encode()
	p.Equipment.Order++
	p.Rack.Order++
}

// A pilot normally has one working frame of each class. If a new medical
// body arrives without a local ship, the school issues a civilian starter.
// A previously fitted starter cannot be silently moved or overwritten.
// Its socket layout, actual paid modules, design, finish, wear and craft
// stay in an immutable dockside record. Consumables return to the existing
// pilot supply pool via removeHull (the same accounting as repackaging).
type retainedHull struct {
	Prismatic   *prismRack  `json:"prismatic,omitempty"`
	Magazines   gunDeck     `json:"magazines,omitzero"`
	Cutters     cuttingTray `json:"cutters,omitzero"`
	Quay        int64       `json:"quay,omitempty"`
	Hull        int         `json:"hull,omitempty"`
	Port        int         `json:"port"`
	Serial      int64       `json:"serial"`
	Fit         string      `json:"fit,omitempty"`
	Instruments meterRack   `json:"instruments,omitzero"`
	Wear        wearMap     `json:"wear,omitzero"`
	Paid        uint32      `json:"paid,omitempty"`
	Legacy      loadout     `json:"legacy,omitzero"`
	Paint       uint8       `json:"paint,omitempty"`
	Head        int         `json:"head,omitempty"`
	Lens        int         `json:"lens,omitempty"`
	Groups      links       `json:"groups,omitzero"`
	Craft       []airUnit   `json:"craft,omitempty"`
}

type securedBerth struct {
	Hull    int   `json:"hull,omitempty"`
	Port    int   `json:"port"`
	Serial  int64 `json:"serial"`
	Modules int   `json:"modules"`
	Craft   int   `json:"craft"`
}

func (v retainedHull) summary() securedBerth {
	k := securedBerth{Hull: v.Hull, Port: v.Port, Serial: v.Serial}
	if x, ok := parseEquipment(v.Fit); ok {
		for _, n := range x.Slots {
			if n != 0 {
				k.Modules++
			}
		}
	} else {
		for _, n := range v.Legacy {
			if n != 0 {
				k.Modules++
			}
		}
	}
	for _, n := range v.Instruments {
		if n != 0 {
			k.Modules++
		}
	}
	for _, n := range v.Craft {
		k.Craft += n.Count
	}
	return k
}
func (p *pilot) reserveHull(port, h int) retainedHull {
	e, b := &p.Equipment, &p.Rack
	frame := retainedHull{Magazines: p.Magazines[h], Cutters: p.Cutters[h], Quay: p.Quays[h], Hull: h, Port: port, Serial: e.Order + 1, Fit: e.Ships[h], Paid: e.Paid[h], Instruments: e.Instruments[h], Prismatic: e.Prismatic[h], Wear: e.Wear[h], Legacy: p.Installed[h], Paint: p.Paints[h], Head: b.Head[h], Lens: b.Lens[h], Groups: b.Groups[h]}
	for _, u := range p.Bay.Units {
		if u.Ship == h {
			frame.Craft = append(frame.Craft, u)
		}
	}
	p.unrigWings(h)
	p.removeHull(h)
	return frame
}

// Restores to a free slot only. The caller already removed the active
// starter including its bay. The sealed slices themselves are never edited.
func (p *pilot) restoreHull(v retainedHull) {
	h := v.Hull
	e, b := &p.Equipment, &p.Rack
	p.Berths[h], p.Quays[h] = 0, 0
	p.registerHull(h, true)
	p.setCutters(h, v.Cutters)
	p.setDeckGuns(h, v.Magazines)
	if h != p.Active {
		p.Berths[h], p.Quays[h] = v.Port+1, v.Quay
	}
	e.Prismatic[h] = v.Prismatic
	e.Ships[h], e.Paid[h], e.Instruments[h], e.Wear[h] = v.Fit, v.Paid, v.Instruments, v.Wear
	p.Installed[h], p.Paints[h] = v.Legacy, v.Paint
	b.Head[h], b.Lens[h], b.Groups[h] = v.Head, v.Lens, v.Groups
	b.Loaded[h], b.Loading[h], b.Tuning[h], b.Side[h] = 0, 0, 0, [channelCount]uint16{}
	if len(v.Craft) > 0 {
		p.Bay.Units = append(p.Bay.Units, v.Craft...)
		slices.SortFunc(p.Bay.Units, func(a, b airUnit) int { return a.Serial - b.Serial })
	}
	if f, ok := parseEquipment(v.Fit); ok && h == p.Active {
		p.Fit = f.Core
	}
	e.Order++
	b.Order++
}

func (p *pilot) keptLicences() (held moduleStack) {
	for _, k := range p.storedFrames() {
		if v, ok := parseEquipment(k.Fit); ok && v.Hull == k.Hull {
			for n, c := range p.borrowedMask(v, k.Paid) {
				held[n] += c
			}
		}
	}
	return
}

// Check sealed frames in isolation against normal fit, channel, skill and
// bay rules. Validation cannot affect the live pilot or consume a serial.
func (p *pilot) validLockers() bool {
	if len(p.Lockers) == 0 && len(p.Decks) == 0 {
		return true
	}
	serials := map[int64]bool{}
	used := map[int]bool{}
	for _, u := range p.Bay.Units {
		used[u.Serial] = true
	}
	for _, k := range p.storedFrames() {
		if k.Hull < 0 || k.Hull >= hullCount || k.Serial <= 0 || k.Serial > p.Equipment.Order || serials[k.Serial] || (k.Port < 0 || !validShipBerth(k.Port+1, k.Quay)) || len(k.Craft) > 288 || k.Head < 0 || k.Head >= driveCount || k.Lens < 0 || k.Lens >= len(codex.Lenses) {
			return false
		}
		serials[k.Serial] = true
		if k.Fit != "" {
			if v, ok := parseEquipment(k.Fit); !ok || v.Hull != k.Hull {
				return false
			}
		}
		last := 0
		for _, u := range k.Craft {
			if u.Ship != k.Hull || u.Serial <= last || used[u.Serial] {
				return false
			}
			last = u.Serial
			used[u.Serial] = true
		}
		probe := p.frameProbe(k)
		if _, ok := probe.loadoutPower(k.Hull, k.Legacy); !ok && k.Legacy != (loadout{}) {
			return false
		}
		if !probe.validPaint() || !probe.Bay.valid(&probe.career) || !probe.Rack.valid(probe) || !probe.validEquipment() {
			return false
		}
	}
	return true
}
func (p *pilot) frameProbe(k retainedHull) *pilot {
	// pilot contains locks. Copy only the value sections needed for a fit.
	q := &pilot{career: p.career}
	q.Fit, q.Blueprints, q.Rack, q.mind = p.Fit, p.Blueprints, p.Rack, p.mind
	q.Rack.Switches = switchState{}
	q.Active = k.Hull
	q.Bay.Units = nil
	q.Lockers = nil
	q.Decks = nil
	q.restoreHull(k)
	return q
}

// Keep the old request name for saved starters. The server resolves the type
// from the sealed record and never takes its contents from the requester.
func (t *workTx) reclaimStarter() string {
	p, r, q := t.p, t.req, t.q
	i := slices.IndexFunc(p.Lockers, func(x retainedHull) bool { return x.Serial == r.Ticket })
	if i < 0 || !p.Docked || p.Lockers[i].Port != p.berth() || p.Lockers[i].Quay != p.Citadel {
		return "请前往原停靠站提取封存舰"
	}
	if r.Link != int(p.Equipment.Order) || p.Equipment.Order >= maxEquipmentOrder-1 || p.Rack.Order >= maxEquipmentOrder-1 {
		return "装配记录已更新"
	}
	v := p.Lockers[i]
	h := v.Hull
	already := p.owns(h)
	if already && !p.here(h) {
		return "已有同型舰停在" + whereShip(p.Berths[h]-1) + "，请先将它驶回本站或打包"
	}
	if !already {
		if why := p.canCommission(h); why != "" {
			return why
		}
	}
	if h == p.Active && (p.loaded() != 0 || p.Manifest != 0 || p.Sealed != 0) {
		return "请先清空当前舰货舱并交付托运物品，或换乘其他舰船"
	}
	if !p.Decks[h].empty() {
		return "请先清空同型舰的专用舱"
	}
	if saltCount(p.Engine.Tanks[h]) > 0 || h == 5 && len(p.Truss) > 0 {
		return "请先卸下跳跃燃料和建筑物资"
	}
	total := len(v.Craft)
	for _, u := range p.Bay.Units {
		if u.Ship != h {
			total++
			continue
		}
		if u.Moor != nil || p.air[u.Serial] != nil {
			return "请先收回仍在外的机体"
		}
	}
	if total > 288 {
		return "现有机库已满，请先取出部分机体"
	}
	q.Label = "提取封存舰 · " + codex.Hulls[h].Name
	if already {
		q.Label = "换回封存舰 · " + codex.Hulls[h].Name
		q.Warning = "本站原有的" + codex.Hulls[h].Name + "将连同装配、涂装和机库封存。可随时换回。"
	}
	t.apply = func(_ *holding) {
		if already {
			p.Lockers[i] = p.reserveHull(p.berth(), h)
			p.Lockers[i].Quay = p.Citadel
		} else {
			p.Lockers = slices.Delete(p.Lockers, i, i+1)
		}
		p.restoreHull(v)
		p.checkPower(h)
		if f, ok := parseEquipment(p.Equipment.Ships[h]); ok {
			for j := range channelCount {
				p.Rack.fill(f, j)
			}
		}
		if h == p.Active {
			p.Rack.Switches = switchState{}
			p.setStats()
			p.restore()
		}
		p.dirty()
	}
	return ""
}

// Choose a hull physically in the medical ward. Never fetch the free
// starter (or its fitted assets) from a remote berth for the pilot.
func (p *pilot) boardWard(port int, lost int) {
	p.hospital = port + 1
	if lost == 0 {
		p.registerHull(0, true)
		p.Berths[0], p.Quays[0] = port+1, 0
		p.setEquipment(civilianFitting(0, p.Fit))
	}
	for i, n := range p.Berths {
		if i != lost && p.owns(i) && n == port+1 {
			p.Active = i
			p.Berths[i] = 0
			if v, ok := parseEquipment(p.Equipment.Ships[i]); ok {
				p.Fit = v.Core
			}
			return
		}
	}
	if lost != 0 && p.Berths[0] > 0 {
		where := p.Berths[0] - 1
		k := p.reserveHull(where, 0)
		p.Lockers = append(p.Lockers, k)
		p.notice("初始舰已封存在" + whereShip(where) + "，可在医疗母港页查看")
	}
	p.Active = 0
	p.registerHull(0, true)
	p.Berths[0], p.Quays[0] = 0, 0
	if !p.equipped(0) && p.Installed[0] == (loadout{}) && p.Rack.Head[0] == 0 && p.Rack.Lens[0] == 0 {
		p.setEquipment(civilianFitting(0, p.Fit))
	}
	if v, ok := parseEquipment(p.Equipment.Ships[0]); ok {
		p.Fit = v.Core
	}
}
