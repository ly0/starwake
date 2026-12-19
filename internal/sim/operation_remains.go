package sim

// The four salvage optics circulate through wreck contracts and player
// orders. A fixed operation/slot pair rolls once, even after a reload.
func mandateSalvage(role string, seed uint32) int {
	if role != "rare" && role != "captain" {
		return 0
	}
	if role == "captain" && seed&15 != 0 || role == "rare" && seed&3 != 0 {
		return 0
	}
	return 8113 + int((seed>>12)&3)
}

// A battlefield is short lived. A derelict is a separately versioned cargo
// container and can outlive both combat and the fleet. Ship loss reports
// remain exclusive to pilots. Nothing in this path fabricates player losses.
func (g *operationGrid) drop(z *sector, e *Entity, m operationUnit) {
	z.impact(e, e, "shatter", 0)
	v := g.record
	if m.Role == "node" || m.Hull == 0 {
		return
	}
	// Extra alarm drones must not turn deliberately incorrect codes into
	// a source of unlimited wrecks and cargo.
	if v.plan().Rule == "hack" && m.Role == "light" && m.Slot > 3 {
		return
	}
	claim := (&guardCredit{score: m.Damage}).owner()
	if claim == "" {
		// The gun in a charge operation can finish an untouched opponent.
		// Give the recovered cargo to the largest capacitor contributor.
		best := 0
		if v.plan().Rule == "charge" {
			for id, c := range v.Crew {
				if c.Duties > 0 && !c.Sabotage && (c.Duties > best || c.Duties == best && id < claim) {
					best, claim = c.Duties, id
				}
			}
		}
		if claim == "" {
			return
		}
	}
	role, tier := wreckClass(m.Hull)
	now := z.world.now()
	seed := riftMix(int(v.ID), v.Star*256+m.Slot)
	items := map[int]int{titanium: tier + int(seed%3)}
	if m.Style == 4 || m.Role == "rare" || m.Role == "captain" {
		items[iridium] = 1 + tier
	}
	if v.plan().combatLink() {
		items[7076+int(seed%2)] = 1
	}
	if lens := mandateSalvage(m.Role, seed); lens != 0 {
		items[lens] = 1
	}
	if m.Role == "medic" {
		items[sealant] = 1
	}
	face := e.Face
	if !face.valid() {
		face = initialHeading
	}
	f := recoveryLot{HP: 30, Role: role, Claim: claim, Expiry: now + wreckLifetime, Rest: [3]float64{z.clamp(e.X), z.clamp(e.Y), z.clamp(e.Z)}, Scrap: tier*2 + int((seed>>8)%4)}
	w := &flightWreck{Mission: v.ID, Plan: v.Plan, Call: m.Call, Hull: m.Hull, System: z.info.ID, Orbit: z.info.Orbit, Face: face, Born: now, Revision: 1, Stacks: items, Lot: f}
	g.remains = append(g.remains, w)
}
func (g *operationGrid) writeRemains(z *sector, h *clearingHouse) {
	if len(g.remains) == 0 {
		return
	}
	if h.Wrecks == nil {
		h.Wrecks = map[int64]*flightWreck{}
	}
	for _, v := range g.remains {
		v.ID = h.next()
		h.Wrecks[v.ID] = v
		z.attachWreck(v, v.Born)
	}
	g.remains = nil
}
