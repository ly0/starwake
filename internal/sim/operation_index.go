package sim

// Slots are derived from the ledger, never persisted. A constellation has
// one shared front per phase, a private agent site belongs to its contractor,
// and other beacons are shared by everyone in the same system. Store only
// keys: a combat tick replaces the frozen value each time it commits.
type operationSlot struct {
	Domain int
	Plan   int
	Holder string
}

func (a *operationPlan) place(star int, holder string) operationSlot {
	if a.siege() {
		star = geo.Stars[star].Group
	}
	if !a.solo() {
		holder = ""
	}
	return operationSlot{star, a.ID, holder}
}
func (v *operationRecord) place() operationSlot { return v.plan().place(v.Star, v.Originator) }
func (h *clearingHouse) addArea(key areaID, star int) {
	if h.opRegions[star] == nil {
		h.opRegions[star] = map[areaID]struct{}{}
	}
	h.opRegions[star][key] = struct{}{}
}
func (h *clearingHouse) indexOperations() {
	if h.opSlots != nil {
		return
	}
	h.opSlots = make(map[operationSlot]areaID, len(h.Battles))
	h.opRegions = make(map[int]map[areaID]struct{})
	for key, v := range h.Battles {
		h.addArea(key, v.Star)
		slot := v.place()
		if prior := h.Battles[h.opSlots[slot]]; prior == nil || prior.ID < v.ID {
			h.opSlots[slot] = key
		}
	}
}
func (h *clearingHouse) delOperation(key areaID) {
	if v := h.Battles[key]; v != nil {
		if s := v.place(); h.opSlots[s] == key {
			delete(h.opSlots, s)
		}
		delete(h.Battles, key)
		delete(h.opRegions[v.Star], key)
		if len(h.opRegions[v.Star]) == 0 {
			delete(h.opRegions, v.Star)
		}
	}
}
func (h *clearingHouse) operationIn(star int, a *operationPlan, id string, party []string, now int64) *operationRecord {
	if len(h.Battles) == 0 {
		return nil
	}
	h.indexOperations()
	find := func(owner string) *operationRecord {
		k, ok := h.opSlots[a.place(star, owner)]
		if !ok {
			return nil
		}
		v := h.Battles[k]
		if v == nil || v.canReopen(now) || a.solo() && v.Finish != 0 {
			return nil
		}
		if a.siege() {
			f := h.frontAt(star, now)
			if !f.active(now) || v.Front != f.ID || opAdvance+f.Cleared != a.ID {
				return nil
			}
		}
		return v
	}
	// An assigned mission takes precedence over assisting a fleetmate.
	if v := find(id); v != nil || !a.solo() {
		return v
	}
	var chosen *operationRecord
	for _, mate := range party {
		if v := find(mate); v != nil && (chosen == nil || v.ID < chosen.ID) {
			chosen = v
		}
	}
	return chosen
}
func (h *clearingHouse) operationAt(p *pilot, a *operationPlan, party []string, now int64) *operationRecord {
	return h.operationIn(p.sector, a, p.ID, party, now)
}
