package sim

import (
	"fmt"
	"math"
)

// The latch, damage and remaining contents belong to a container at a
// deterministic point, not to a player's window. A second pilot sees the
// same open container. Only the first successful physical transfer can win.
const vaultCount = 5
const crateLootKM = 2.5

type vaultMark struct {
	Print    *doseParcel `json:"print,omitempty"`
	Index    int         `json:"index"`
	ID       string      `json:"id"`
	Name     string      `json:"name"`
	Gap      float64     `json:"gap"`
	Locked   bool        `json:"locked"`
	Busy     bool        `json:"busy,omitempty"`
	Open     bool        `json:"open"`
	Tries    int         `json:"tries"`
	Contents stockpile   `json:"contents,omitempty"`
}

func (s surveySite) maxCrates() int {
	switch farKind(s.Way) {
	case dataVault, artifact:
		return 3
	case derelict:
		return 5
	case chemicalLab, digitalLab, blackout:
		return 4
	}
	return 0
}
func (s surveySite) chances() int {
	if farKind(s.Way) == derelict || farKind(s.Way) == blackout {
		return 1
	}
	return 2
}
func (s surveySite) leftAttempts(i int) int { return s.chances() - ((s.Spoiled >> (2 * i)) & 3) }
func (s surveySite) validCrates() bool {
	n := s.maxCrates()
	if s.Caches>>n != 0 || s.Unlatched&^s.Caches != 0 || s.Spoiled>>(2*n) != 0 {
		return false
	}
	for i := 0; i < n; i++ {
		left := s.leftAttempts(i)
		if left < 0 || left == 0 && s.Caches&(1<<i) != 0 {
			return false
		}
	}
	return true
}
func (s surveySite) crateAt(i int) axis3 {
	if laboratory(farKind(s.Way)) {
		return s.labBerth(i)
	}
	if farKind(s.Way) == blackout {
		return s.quarantineBerth(i)
	}
	if i == 0 {
		return axis3{}
	}
	bearing := float64(riftMix(s.Way, 61)%10000)*math.Pi/5000 + 2*math.Pi*float64(i-1)/float64(s.maxCrates()-1)
	d := float64(9 + riftMix(s.Way, 262+i)%9)
	z := float64(riftMix(s.Way, 481+i)%7) - 3
	return axis3{x: d * math.Cos(bearing), y: d * math.Sin(bearing), z: z}
}
func (s surveySite) contents(i int) stockpile {
	kind := farKind(s.Way)
	if laboratory(kind) {
		return s.labCargo(i)
	}
	if kind == blackout {
		return s.researchCargo(i)
	}
	role := "index"
	if kind == artifact {
		role = "plate"
	} else if kind == derelict {
		role = "rune"
	}
	count := max(1, 1+s.Tier/2)
	if s.Realm < SectorCount && schoolSpace(s.Realm) {
		count = max(1, count/2)
	}
	result := stockpile{pickArticle("prize", role): count}
	// A deterministic per-container find, rolled once. Retries do not reroll.
	if (kind == artifact || kind == derelict) && !schoolSpace(s.Realm) {
		coin := riftMix(int(s.ID)+7919, i+13)
		if int(coin%100) < 3+s.Tier {
			result.add(annals, 1+int((coin>>11)%uint32(1+s.Tier/4)))
		}
	}
	if kind == dataVault && riftMix(int(s.ID), i)%2 == 0 {
		result.add(byBranch["filament"][int(riftMix(i, int(s.ID))%5)*7+1], 1)
	}
	// Only a sealed derelict beyond the starter systems can hold the
	// old harbor flight log. Scanning the same can again never rerolls.
	if kind == derelict && s.Tier >= 3 && !schoolSpace(s.Realm) && riftMix(int(s.ID)+58013, i+713)%1000 < 9 {
		result.add(oldHarborLog, 1)
	}
	s.rareFittings(result, i)
	s.pulseLot(result, i)
	s.bonusCargo(result, i)
	return result
}
func (z *sector) syncCrates(s surveySite) {
	if z.shelf == nil {
		z.shelf = &pocketStage{}
	}
	z.riftBeacon = nil
	if laboratory(farKind(s.Way)) {
		z.labStage(s)
	}
	for i, old := range z.shelf.crates {
		if s.Caches&(1<<i) == 0 {
			z.forgetAnchor(old)
			z.shelf.crates[i] = nil
			continue
		}
		e := old
		if e == nil {
			at := s.crateAt(i)
			id := z.localID(fmt.Sprintf("archive-%d", i))
			e = &Entity{ID: id, Kind: "archive", X: at.x, Y: at.y, Z: at.z, Variant: s.Tier, Immortal: true}
			if laboratory(farKind(s.Way)) {
				e.Variant = 9412 + i
			}
			z.shelf.crates[i] = e
			z.objects[e.ID] = e
			z.fresh = true
		}
		name := fmt.Sprintf("%s · %02d", siteApproach(s.Way), i+1)
		if laboratory(farKind(s.Way)) {
			name = s.labStation(i)
		}
		style := 0
		if s.Unlatched&(1<<i) != 0 {
			name += " · 已解封"
			style = 2
		} else {
			name += " · 密封节点"
			if s.guards(s.Way) {
				style = 1
			}
		}
		if name != e.Name || style != e.Livery {
			e.Name, e.Livery = name, style
			z.fresh = true
		}
		if z.riftBeacon == nil {
			z.riftBeacon = e
		}
	}
}
func (z *sector) reader(s surveySite, i int) *pilot {
	for _, other := range z.pilots {
		if d := other.lattice; d != nil && d.Site == s.ID && d.Index == i {
			return other
		}
	}
	return nil
}
func (z *sector) crate(i int) *Entity {
	if i >= 0 && i < vaultCount && z.shelf != nil {
		return z.shelf.crates[i]
	}
	return nil
}
func (s surveySite) readerModule(p *pilot) *article {
	role := "data"
	if farKind(s.Way) == artifact {
		role = "relic"
	}
	var best *article
	for _, id := range p.Equipment.Instruments[p.Active][8:] {
		a := product(id)
		if a == nil || a.Role != role && a.Role != "hybrid" {
			continue
		}
		if best == nil || a.n("packet") > best.n("packet") || a.n("packet") == best.n("packet") && a.n("integrity") > best.n("integrity") {
			best = a
		}
	}
	return best
}
func (s surveySite) analyzer(p *pilot) (float64, int, int, int) {
	a := s.readerModule(p)
	if a == nil {
		return 0, 0, 0, 0
	}
	power := a.n("packet") + p.analysisGrade(a)
	if p.Active == 3 {
		power += 5
	}
	return a.Stats["reach"] * .001, power, a.n("integrity") + 4*p.analysisGrade(a), a.n("aids")
}
func (s surveySite) cratesFor(p *pilot, r *roomDetails) {
	z := p.grid
	r.LinkKM, _, _, _ = s.analyzer(p)
	if z.shelf == nil {
		return
	}
	best := math.Inf(1)
	for i, e := range z.shelf.crates {
		if e == nil || s.Caches&(1<<i) == 0 {
			continue
		}
		reading := z.reader(s, i)
		mark := vaultMark{Index: i, ID: e.ID, Name: e.Name, Gap: distance(&p.ship, e), Locked: z.hasFix(p, e), Busy: reading != nil && reading != p, Open: s.Unlatched&(1<<i) != 0, Tries: s.leftAttempts(i)}
		if mark.Open {
			mark.Contents = s.contents(i)
			mark.Print = s.labPrint(i)
		}
		r.Vaults = append(r.Vaults, mark)
		if reading == p || mark.Gap < best {
			r.Object, r.Locked, r.Gap = e.ID, mark.Locked, mark.Gap
			best = mark.Gap
			if reading == p {
				best = -1
			}
		}
	}
}
func (z *sector) lostLink(p *pilot, s surveySite) bool {
	d := p.lattice
	if d == nil {
		return false
	}
	e := z.crate(d.Index)
	km, _, _, _ := s.analyzer(p)
	return e == nil || !z.hasFix(p, e) || p.Action == "align" || p.Action == "spool" || p.Action == "jump" || p.Hull == 0 || km == 0 || distance(&p.ship, e) > km
}
func (h *clearingHouse) closeReader(p *pilot, now int64, force bool) {
	if p.lattice == nil {
		return
	}
	if p.lattice.Watch != nil {
		h.checkScan(p, now, force)
		return
	}
	z := p.grid
	s := h.stage(z.realm(), z.info.Orbit)
	d := p.lattice
	if !s.live(now) || d.Site != s.ID || s.Caches&(1<<d.Index) == 0 || s.Unlatched&(1<<d.Index) != 0 {
		p.lattice = nil
		return
	}
	if force || z.lostLink(p, s) {
		h.spoil(p, s, now)
	}
}
func (p *pilot) checkReader(now int64, force bool) {
	if p.lattice == nil {
		return
	}
	h := &p.grid.world.hub
	h.Lock()
	h.closeReader(p, now, force)
	h.Unlock()
}
func (h *clearingHouse) cacheOrder(p *pilot, c Command, s surveySite, now int64) string {
	z := p.grid
	if farKind(s.Way) == blackout && s.Watch != 0 && s.Watch <= now {
		return "静默实验场已失效"
	}
	i := c.Slot
	if c.Mode != "decode" && c.Mode != "collect" {
		if p.lattice == nil || p.lattice.Site != s.ID {
			return "没有正在解析的封存介质"
		}
		i = p.lattice.Index
	}
	e := z.crate(i)
	if e == nil || s.Caches&(1<<i) == 0 || c.Target != "" && c.Target != e.ID {
		return "请选择仍在现场的封存介质"
	}
	if c.Mode == "collect" {
		if s.Unlatched&(1<<i) == 0 {
			return "这组介质尚未解封"
		}
		if distance(&p.ship, e) > crateLootKM {
			return "需接近该容器至 2.5 km 内"
		}
		if why := h.recoverDossier(p, s, i, now); why != "" {
			return why
		}
		s.Unlatched &^= 1 << i
		s.Caches &^= 1 << i
		if s.Caches == 0 {
			h.newClue(p, s, now)
			s.deplete(now)
		}
		h.setSite(s)
		z.syncCrates(s)
		p.progress("recover", 1)
		return ""
	}
	if s.Unlatched&(1<<i) != 0 {
		return "介质已解封，请靠近后提取物资"
	}
	if c.Mode != "abort" {
		if !z.hasFix(p, e) {
			return "请先锁定该密封节点"
		}
		km, _, _, _ := s.analyzer(p)
		if km == 0 {
			return "请装船对应的分析仪，并满足技能要求"
		}
		if distance(&p.ship, e) > km {
			return fmt.Sprintf("请接近该密封节点至 %.0f km 内", km)
		}
		if other := z.reader(s, i); other != nil && other != p {
			return "该介质正由另一名舰长解析"
		}
	}
	return h.decrypt(p, c, s, now)
}
