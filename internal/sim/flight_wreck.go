package sim

import (
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
)

// Player wrecks exist independently of a survey site's generation. Their
// cargo can contain several commodity namespaces. The header, manifest and
// audit log are published by replacement, never changed in a frozen save.
const hulkMark = 64

type flightWreck struct {
	Pieces   map[int]prismPiece `json:"pieces,omitempty"`
	Reagent  int                `json:"reagent,omitempty"`
	Mission  int64              `json:"mission,omitempty"`
	Plan     int                `json:"plan,omitempty"`
	Call     string             `json:"call,omitempty"`
	ID       int64              `json:"id"`
	System   int                `json:"system"`
	Orbit    int                `json:"orbit"`
	Born     int64              `json:"born"`
	Hull     int                `json:"hull"`
	Face     heading            `json:"face"`
	Lot      recoveryLot        `json:"lot"`
	Revision int64              `json:"rev"`
	Stacks   map[int]int        `json:"stacks,omitempty"`
}

func (v *flightWreck) entityID() string {
	tag := "frame-"
	if v.Lot.Packed {
		tag = "jetsam-"
	}
	return tag + strconv.FormatInt(v.ID, 36)
}
func wreckClass(id int) (int, int) {
	ship := codex.Hulls[id]
	if ship.Capital != 0 || ship.Length >= 2000 {
		return 4, 3
	}
	if ship.Length >= 300 {
		return 2, 2
	}
	return 1, 1
}
func (v *flightWreck) valid(id int64, known map[string]string) bool {
	if v == nil || id <= 0 || v.ID != id || !validPosition(v.System, v.Orbit) || farKind(v.Orbit) == abyss || v.Born < 0 || v.Hull < 0 || v.Hull >= hullCount || !v.Face.valid() || v.Revision < 1 || v.Revision >= 1<<52 {
		return false
	}
	if v.Reagent != 0 && ((v.Reagent != 7083 && v.Reagent != 7084) || v.Hull != 0 || v.Mission != 0 || !v.Lot.Packed || !v.Lot.Released || len(v.Stacks) != 1 || v.Stacks[v.Reagent] <= 0) {
		return false
	}
	if v.Mission == 0 {
		if v.Plan != 0 || v.Call != "" {
			return false
		}
	} else if v.Mission < 1 || v.Mission >= id || v.Hull == 0 || planFor(v.Plan) == nil || v.Orbit != operationWay(v.System, v.Plan, v.Mission) || v.Call == "" || len(v.Call) > 120 || strings.ContainsAny(v.Call, "\r\n\x00") {
		return false
	}
	f := v.Lot
	role, _ := wreckClass(v.Hull)
	if f.Index != 0 || f.Role != role || known[f.Claim] == "" || f.Expiry > 1<<52 || f.Expiry < v.Born+wreckLifetime || f.Expiry > v.Born+2*wreckLifetime || !f.Packed && f.Expiry != v.Born+wreckLifetime || f.Scrap < 0 || f.Scrap > 64 || v.Hull == 0 && f.Scrap != 0 || f.HP < 1 || f.HP > 30 || !fitsChart(v.System, v.Orbit, f.Rest[0], f.Rest[1], f.Rest[2]) || f.Packed && f.Taken || len(f.Contents) > 0 || f.Taken != (len(v.Stacks) == 0) || len(v.Stacks) > maxLossLines {
		return false
	}
	if len(v.Pieces) > 0 {
		if v.Mission != 0 || v.Reagent != 0 {
			return false
		}
		seen := map[int64]bool{}
		for k, f := range v.Pieces {
			if k < wreckPieceKey || k >= wreckPieceKey+maxLossLines || v.Stacks[k] != 1 || !f.valid() || seen[f.Serial] || f.Serial >= id {
				return false
			}
			seen[f.Serial] = true
		}
	}
	for k, n := range v.Stacks {
		if _, ok := v.Pieces[k]; ok {
			continue
		}
		if !transferable(k) || n < 1 || n > 4*maxDeposit {
			return false
		}
	}
	return true
}
func (l *ledger) checkWrecks(known map[string]string, tickets map[int64]string) error {
	for id, v := range l.Wrecks {
		if id > l.Serial || tickets[id] != "" || !v.valid(id, known) {
			return fmt.Errorf("invalid wreck %d", id)
		}
		tickets[id] = v.Lot.Claim
	}
	return l.checkLosses(known, tickets)
}
func (z *sector) attachWreck(w *flightWreck, now int64) *site {
	id := w.entityID()
	if z.objects[id] != nil || w.Lot.Expiry <= now {
		return nil
	}
	h := codex.Hulls[w.Hull]
	f := w.Lot
	_, tier := wreckClass(w.Hull)
	kind, name, radius := "wreck", h.Name+" · 残骸", (h.RadiusMM+999)/1000
	if f.Packed {
		kind, name, radius = "flotsam", h.Name+" · 货柜", 8
	}
	if w.Reagent != 0 {
		name = "试剂货柜 · " + product(w.Reagent).Name
	}
	if w.Mission > 0 {
		if f.Packed {
			name = w.Call + " · 货柜"
		} else {
			name = w.Call + " · 残骸"
		}
	}
	v := &site{Entity: Entity{ID: id, Name: name, Kind: kind, Class: w.Hull, RimM: radius, Variant: tier, Face: w.Face,
		X: f.Rest[0], Y: f.Rest[1], Z: f.Rest[2], HP: f.HP, MaxHP: 30, Lifetime: int(f.Expiry - now)},
		recovered: recoveryKey{Site: w.ID}, hulk: true}
	v.applyMarks(f)
	z.objects[id] = &v.Entity
	z.space.finds = append(z.space.finds, v)
	z.space.hulks++
	z.fresh, z.visibilityChanged = true, true
	return v
}
func (z *sector) archiveLoss(r *lossLog, at axis3, face heading) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	if r.Mode == "loss" || r.Mode == "vacant" {
		if !face.valid() {
			face = initialHeading
		}
		r.Wreck = h.next()
		role, tier := wreckClass(r.Hull)
		goods := r.remaining()
		scrap := 0
		if r.Hull != 0 {
			// Civilian replacement hulls can never be recycled for profit.
			scrap = tier*tier + int(riftMix(int(r.Wreck), r.Hull+159)%uint32(2+tier*2))
		}
		w := &flightWreck{ID: r.Wreck, System: r.System, Orbit: r.Orbit, Hull: r.Hull, Face: face, Born: r.At, Revision: 1, Stacks: goods, Pieces: r.fragments(),
			Lot: recoveryLot{Taken: len(goods) == 0, HP: 30, Scrap: scrap, Role: role, Claim: r.Owner, Expiry: r.At + wreckLifetime,
				Rest: [3]float64{z.clamp(at.x), z.clamp(at.y), z.clamp(at.z)}}}
		if h.Wrecks == nil {
			h.Wrecks = make(map[int64]*flightWreck)
		}
		h.Wrecks[w.ID] = w
		z.attachWreck(w, r.At)
	}
	h.fileLoss(r)
	if a := z.players[r.Sources[0].Pilot]; a != nil && a.ID != r.Owner {
		a.notice("战损报告已归档 · " + r.Name)
		a.fresh = true
	}
}

// Called with sector and hub held. A scan remnant lives in an immutable
// survey site, a player wreck has its own lifetime and revision.
func (z *sector) saveRecovery(h *clearingHouse, v *site, s surveySite, f recoveryLot, now int64) {
	if !v.hulk {
		s.setRecord(f, now)
		h.setSite(s)
		return
	}
	a := h.Wrecks[s.ID]
	if a == nil {
		return
	}
	if f.HP <= 0 || now >= f.Expiry || f.Packed && f.Taken {
		delete(h.Wrecks, s.ID)
		return
	}
	w := *a
	if f.Released != a.Lot.Released || f.Packed != a.Lot.Packed {
		w.Revision++
	}
	w.Lot = f
	if f.Taken {
		w.Stacks = nil
		w.Pieces = nil
	}
	h.Wrecks[s.ID] = &w
}

func (w *flightWreck) read(k *salvageEntry, p *pilot) {
	k.Hull = w.Hull
	k.Player = w.Mission == 0 && w.Reagent == 0
	k.Reagent = w.Reagent
	k.Operation = w.Plan
	k.Born = w.Born
	if !k.Inside || !k.Full {
		return
	}
	k.Revision = w.Revision
	_, _, k.Blocked = p.planWreck(w.Stacks, w.Pieces)
	for _, id := range slices.Sorted(maps.Keys(w.Stacks)) {
		n := w.Stacks[id]
		if f, ok := w.Pieces[id]; ok {
			card := recoveryCard(f.Base)
			card.Name, card.Litres = f.name(), f.space()*1000
			take := 0
			if !p.inCapsule() && p.room() >= f.space() {
				take = 1
			}
			k.Items = append(k.Items, wreckItem{card, id, 1, take})
			continue
		}
		k.Items = append(k.Items, wreckItem{recoveryCard(id), id, n, p.collectable(id, n)})
	}
}
func (w *flightWreck) transfer(p *pilot, c Command) (*flightWreck, string) {
	if w.Revision != c.Trade || len(w.Stacks) == 0 {
		return nil, "货物已变化，请核对清单"
	}
	give := w.Stacks
	next := *w
	next.Revision++
	next.Stacks = nil
	next.Pieces = nil
	// Omission of a quantity means all only with the explicit all token.
	// The item key may be zero (ore).
	switch c.Note {
	case "all":
		if c.Slot != 0 || c.Price != 0 {
			return nil, "请重新确认取走全部"
		}
	case "stack":
		n, k := c.Price, c.Slot
		if n <= 0 || n > w.Stacks[k] {
			return nil, "可用数量不足，请核对清单"
		}
		give = map[int]int{k: n}
		next.Stacks = maps.Clone(w.Stacks)
		next.Pieces = maps.Clone(w.Pieces)
		delete(next.Pieces, k)
		if w.Stacks[k] == n {
			delete(next.Stacks, k)
		} else {
			next.Stacks[k] -= n
		}
	default:
		return nil, "请在残骸清单中指定货物"
	}
	if why := p.takeWreck(give, w.Pieces); why != "" {
		return nil, why
	}
	next.Lot.Taken = len(next.Stacks) == 0
	var units int
	for _, n := range give {
		units += n
	}
	p.notice(fmt.Sprintf("已收入货舱 · %d 项共 %d 件", len(give), units))
	return &next, ""
}

// Expired space must also age when its last visitor leaves. The step owns
// membership exclusively for the short deletion phase. Do not instantiate
// a fresh deep grid or wake the AI just to remove a forgotten container.
func (w *World) sweepWrecks() {
	now := w.now()
	w.hub.Lock()
	pending := false
	for _, v := range w.hub.Wrecks {
		if v.Lot.Expiry <= now {
			pending = true
			break
		}
	}
	w.hub.Unlock()
	if !pending {
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	w.hub.Lock()
	defer w.hub.Unlock()
	for id, v := range w.hub.Wrecks {
		if v.Lot.Expiry > now {
			continue
		}
		root := &w.sectors[v.System]
		z := root
		if midAddress(v.Orbit) {
			z = root.deep[v.Orbit]
		} else if v.Orbit > 0 {
			z = root.outer[v.Orbit-1]
		}
		if z != nil {
			if s := z.find(v.entityID()); s != nil && s.hulk && s.recovered.Site == id {
				z.retire(s)
				for _, p := range z.pilots {
					p.cease(s.ID)
				}
				z.fresh = true
			}
			if midAddress(v.Orbit) && len(z.pilots) == 0 && len(z.vacant) == 0 && z.space.hulks == 0 {
				root.closeGrid(z)
			}
		}
		delete(w.hub.Wrecks, id)
	}
}
