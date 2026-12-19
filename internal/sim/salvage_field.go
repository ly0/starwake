package sim

import (
	"fmt"
	"maps"
	"math"
)

// An active guard group has at most four waves of up to six craft.
// A permanent bit (within this site) prevents a retreat, timeout or server
// restart from reissuing loot for a ship that has already been destroyed.
// The book, its rows and their cargo are immutable once published. All
// edits below replace values so a concurrent save does not see later edits.
const (
	salvageSlots  = 6
	wreckLifetime = 2 * 60 * 60
	firstCell     = 7332
	firstTool     = 7336
)

type restingField struct {
	Retired uint32        `json:"retired"`
	Items   []recoveryLot `json:"items,omitempty"`
}
type recoveryLot struct {
	Contents stockpile  `json:"contents"`
	Scrap    int        `json:"scrap,omitempty"`
	Index    int        `json:"index"`
	Role     int        `json:"role"`
	Claim    string     `json:"claim,omitempty"`
	Expiry   int64      `json:"expiry"`
	HP       int        `json:"hp"`
	Rest     [3]float64 `json:"rest"`
	Taken    bool       `json:"taken,omitempty"`
	Released bool       `json:"released,omitempty"`
	Packed   bool       `json:"packed,omitempty"`
}
type recoveryKey struct {
	Site  int64
	Index int
}

func (s surveySite) salvageZone() bool {
	if s.Realm < SectorCount {
		return false
	}
	switch farKind(s.Way) {
	case skirmish, artifact, dataVault, derelict, nebula, outcrop, frostField:
		return true
	}
	return false
}
func (s surveySite) retired() uint32 {
	if s.Resting == nil {
		return 0
	}
	return s.Resting.Retired
}
func (s surveySite) hasRemains(now int64) bool {
	if r := s.Resting; r != nil {
		for _, v := range r.Items {
			if v.Expiry > now {
				return true
			}
		}
	}
	return false
}
func (s surveySite) recordAt(at int) (recoveryLot, bool) {
	if r := s.Resting; r != nil {
		for _, v := range r.Items {
			if v.Index == at {
				return v, true
			}
		}
	}
	return recoveryLot{}, false
}
func (s *surveySite) setRecord(f recoveryLot, now int64) {
	b := &restingField{Retired: s.retired() | 1<<f.Index}
	if s.Resting != nil {
		b.Items = make([]recoveryLot, 0, len(s.Resting.Items)+1)
		for _, k := range s.Resting.Items {
			if k.Index != f.Index && k.Expiry > now {
				b.Items = append(b.Items, k)
			}
		}
	}
	if f.HP > 0 && f.Expiry > now && !(f.Packed && f.Taken) {
		b.Items = append(b.Items, f)
	}
	s.Resting = b
}
func (s surveySite) validRecoveries(names map[string]string) bool {
	b := s.Resting
	if b == nil {
		return true
	}
	if !s.salvageZone() || b.Retired == 0 || len(b.Items) > 24 || s.Rooms != 1 {
		return false
	}
	// Derive roster membership independently of the saved retirement bits.
	cleared := s.clearing(s.Way)
	s.Clear = 0
	v := groupFor(s, s.Way)
	if v == nil {
		return false
	}
	var allowed uint32
	roles := [24]int{}
	for wave := 1; wave <= s.watchWaves(); wave++ {
		roster := v.pattern(wave)
		shift := (wave - 1) * salvageSlots
		mask := uint32((1<<len(roster))-1) << shift
		if !cleared && wave > s.Wave+1 {
			break
		}
		if !cleared && wave == s.Wave+1 && b.Retired&mask == mask {
			return false
		}
		allowed |= mask
		copy(roles[shift:], roster)
	}
	if b.Retired&^allowed != 0 {
		return false
	}
	var seen uint32
	for _, x := range b.Items {
		if x.Index < 0 || x.Index >= len(roles) || roles[x.Index] != x.Role || x.Role < 1 || x.Role > 4 || x.Claim != "" && names[x.Claim] == "" || x.HP < 1 || x.HP > 30 || x.Packed && x.Taken || x.Expiry < s.Born || x.Expiry > 1<<52 {
			return false
		}
		manifest, n := s.recoveryDrop(x.Index, x.Role)
		if !maps.Equal(x.Contents, manifest) || x.Scrap != n {
			return false
		}
		mask := uint32(1) << x.Index
		if seen&mask != 0 || b.Retired&mask == 0 {
			return false
		}
		for _, c := range x.Rest {
			if math.IsNaN(c) || math.Abs(c) > 10000 {
				return false
			}
		}
		seen |= mask
	}
	return true
}

// One award per hull. These probabilities and quantities tune Starwake's
// economy. A fit affects time to retrieve salvage, never its value.
type guardCredit struct {
	index int
	score map[string]int
}

func (v *guardCredit) record(p *pilot, n int) {
	if v == nil || p == nil || n < 1 {
		return
	}
	if v.score == nil {
		v.score = map[string]int{}
	}
	v.score[p.ID] += n
}
func (v *guardCredit) owner() string {
	id := ""
	for k, n := range v.score {
		if n > v.score[id] || n == v.score[id] && k < id {
			id = k
		}
	}
	return id
}
func (s surveySite) recoveryDrop(ordinal, role int) (goods stockpile, scrap int) {
	c := nightClass(s.Realm)
	if c > 6 {
		c = 1
	}
	seed := int(s.ID)*2371 + s.Realm
	roll := func(ix, n int) int { return int(riftMix(seed, 719+ordinal*939+ix) % uint32(n)) }
	grades := []int{firstCell, firstCell + 1}
	if role == 2 || role == 4 {
		grades = append(grades, firstCell+2)
	}
	if role == 4 && c >= 3 {
		grades = append(grades, firstCell+3)
	}
	goods = stockpile{}
	goods.add(grades[roll(1, len(grades))], 1+roll(2, 1+c/3))
	if role == 4 {
		goods.add(firstCell, 1+roll(6, c))
		if c >= 4 && roll(4, 100) < 3 {
			goods.add(firstTool+3, 1)
		} else if roll(5, 100) < 7 {
			goods.add(firstTool+2, 1)
		}
	}
	if roll(3, 100) >= 12 {
		scrap = 1 + roll(0, 3+c) + role/2
	}
	return goods, scrap
}
func (z *sector) fallAt(r *encounter, e *Entity, score *guardCredit) {
	z.impact(e, e, "shatter", 0)
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	s := h.stage(z.realm(), z.info.Orbit)
	if !s.live(now) || s.ID != z.pocketID || !s.salvageZone() || !s.guards(s.Way) || s.retired()&(1<<score.index) != 0 {
		return
	}
	f := recoveryLot{Index: score.index, Role: e.Variant, Claim: score.owner(), HP: 30, Rest: [3]float64{e.X, e.Y, e.Z}, Expiry: now + wreckLifetime}
	f.Contents, f.Scrap = s.recoveryDrop(f.Index, f.Role)
	s.setRecord(f, now)
	r.fallen = s.retired()
	h.setSite(s)
	z.addRemnant(s, f, now)
}
func (x recoveryLot) access() int {
	if x.Role == 4 {
		return -20
	}
	if x.Role == 2 {
		return -10
	}
	return 0
}
func (s surveySite) canisterID(f recoveryLot) string {
	typ := "w"
	if f.Packed {
		typ = "l"
	}
	return fmt.Sprintf("%s%x-%x", typ, s.ID, f.Index)
}
func (z *sector) addRemnant(s surveySite, f recoveryLot, now int64) *site {
	id := z.localID(s.canisterID(f))
	if z.objects[id] != nil {
		return nil
	}
	name := []string{"", "巡游", "护卫", "修复", "守望"}[f.Role]
	tier := 1
	if f.Role == 2 {
		tier = 2
	} else if f.Role == 4 {
		tier = 3
	}
	kind, title := "wreck", "无声织群 · "+name+"残骸"
	if f.Packed {
		kind, title = "flotsam", "封存货柜 · "+name
	}
	a := &site{Entity: Entity{ID: id, Kind: kind, Name: title, Variant: tier, HP: f.HP, MaxHP: 30,
		X: f.Rest[0], Y: f.Rest[1], Z: f.Rest[2], Lifetime: int(f.Expiry - now)}, recovered: recoveryKey{s.ID, f.Index}}
	a.applyMarks(f)
	z.objects[id] = &a.Entity
	z.space.finds = append(z.space.finds, a)
	z.fresh = true
	return a
}
func (v *site) applyMarks(f recoveryLot) {
	// The public marker reveals only presence and right of first access.
	// Exact quantities become available in the close-range survey report.
	v.Principal = f.Claim
	v.Livery = 4 | (f.Role << 3)
	if v.hulk {
		v.Livery |= hulkMark
	}
	if !f.Taken {
		v.Livery |= 1
	}
	if f.Released || f.Claim == "" {
		v.Livery |= 2
	}
	v.expiry = f.Expiry
}
func (z *sector) recoverGrid(s surveySite, now int64) {
	if s.Resting == nil {
		return
	}
	for _, f := range s.Resting.Items {
		if now >= f.Expiry {
			continue
		}
		if z.objects[z.localID(s.canisterID(f))] == nil {
			z.addRemnant(s, f, now)
		}
	}
}

// The caller owns the current sector and the ledger lock. Never use a
// stale network id or an index from a different site to release cargo.
func (z *sector) recoveryRecord(h *clearingHouse, v *site, now int64) (surveySite, recoveryLot, bool) {
	if v == nil || v.recovered.Site == 0 || z.objects[v.ID] != &v.Entity {
		return surveySite{}, recoveryLot{}, false
	}
	if v.hulk {
		w := h.Wrecks[v.recovered.Site]
		if w == nil || w.System != z.info.ID || w.Orbit != z.info.Orbit || w.entityID() != v.ID || w.Lot.Expiry <= now {
			return surveySite{}, recoveryLot{}, false
		}
		return surveySite{ID: w.ID}, w.Lot, true
	}
	s := h.stage(z.realm(), z.info.Orbit)
	f, ok := s.recordAt(v.recovered.Index)
	return s, f, ok && s.ID == v.recovered.Site && now < f.Expiry && z.localID(s.canisterID(f)) == v.ID
}
func (z *sector) retireFrame(h *clearingHouse, v *site, s surveySite, f recoveryLot, now int64) {
	z.retire(v)
	for _, p := range z.pilots {
		p.cease(v.ID)
	}
	if f.Taken {
		f.HP = 0
	} else {
		f.Packed = true
		f.Expiry = now + wreckLifetime
		f.HP = 30
	}
	z.saveRecovery(h, v, s, f, now)
	if !f.Taken {
		if v.hulk {
			z.attachWreck(h.Wrecks[s.ID], now)
		} else {
			z.addRemnant(s, f, now)
		}
	}
	z.fresh = true
}
func (z *sector) impactRemnant(v *site) {
	if v == nil || v.recovered.Site == 0 {
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	s, f, ok := z.recoveryRecord(h, v, now)
	if !ok {
		return
	}
	f.HP = v.HP
    if f.HP<=0{z.logRecorder(h,nil,v,now)}
	z.saveRecovery(h, v, s, f, now)
}
