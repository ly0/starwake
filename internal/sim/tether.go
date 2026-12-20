package sim

import "math"

// Clearance is measured to the two server surfaces, in km. Docking still
// needs its own order and final admission check at the 1 km boundary.
const (
	tetherRange     = 10.
	tetherPanel     = 25.
	tetherAfterJump = 30
	signalGrace     = 60
)

// A client sees the reason for its own failed link only. Other observers
// see the active source and repair beam, never access or equipment details.
type tetherReading struct {
	Source string    `json:"source,omitempty"`
	Gap    int       `json:"gap,omitempty"`
	Block  string    `json:"block,omitempty"`
	Active bool      `json:"active,omitempty"`
	Repair bool      `json:"repair,omitempty"`
	Until  int64     `json:"until,omitempty"`
	Guard  int64     `json:"guard,omitempty"`
	Work   shoreWork `json:"work,omitzero"`
}

type shoreLink struct {
	Departure bool   `json:"departure,omitempty"`
	Source    string `json:"source,omitempty"`
	Repair    bool   `json:"repair,omitempty"`
	Guard     bool   `json:"guard,omitempty"`
}

func (p *pilot) sheltered() bool {
	return p.PortClock.Guard > 0 || p.Tether.Active || p.Tether.Guard != 0
}

func (p *pilot) castLoose() {
	if p.Tether != (tetherReading{}) {
		p.Tether = tetherReading{}
		p.repairPulse = 0
		p.fresh = true
	}
}

// Jump protection and the inhibition after it are persisted as deadlines.
// Logging out must neither reset the protection nor waive the delay. Normal
// stargates, wormholes and intra-system warp do not start either clock.
func (p *pilot) guardJump(now int64) {
	p.Engine.Grace = now + signalGrace
	p.Engine.TetherAt = p.Engine.Grace + tetherAfterJump
	p.Tether = tetherReading{Guard: p.Engine.Grace, Until: p.Engine.TetherAt, Block: "arrival"}
	p.fresh = true
}

func (p *pilot) releaseJump(now int64) {
	if p.Engine.Grace == 0 {
		return
	}
	p.Engine.TetherAt = min(p.Engine.Grace, now) + tetherAfterJump
	p.Engine.Grace = 0
	p.castLoose()
	p.dirty()
}

func (p *pilot) activeOrders() bool {
	if p.Fire != "" {
		return true
	}
	for i := range p.Sensors.Tracks {
		if c := &p.Sensors.Tracks[i]; c.ID != "" && !c.Waiting {
			return true
		}
	}
	return false
}

func (p *pilot) controllingFighters() bool {
	for _, d := range p.air {
		if v := product(d.Variant); v != nil && v.Branch == "fighter" {
			return true
		}
	}
	return false
}

func (z *sector) obstructsTether(p *pilot) bool {
	return p.foldHeld() || z.insideNet(p, z.world.now())
}

func (z *sector) tetherBlock(p *pilot, now int64) string {
	switch {
	case p.Engine.Grace > now:
		return "arrival"
	case p.Engine.TetherAt > now:
		return "delay"
	case p.Law.Weapons > now || p.dockLocked() || p.running("leapField") != nil:
		return "weapons"
	case !p.inCapsule() && (z.factionPursuit(p) || z.info.Security >= .5 && p.Law.pending(now)):
		return "pursuit"
	case p.activeOrders():
		return "lock"
	case p.fastening(now) || z.operator == p.ID || p.SlingMS > 0:
		return "control"
	case p.controllingFighters():
		return "fighter"
	case z.obstructsTether(p):
		return "held"
	}
	return ""
}

// Choose by distance, with stable IDs resolving equal clearances. A nearer
// hostile battery must not shadow an authorized second harbour. Read current
// credentials and power state under the ledger lock, not the cached roster.
func (z *sector) shore(p *pilot, now int64) (v tetherReading) {
	if p.Docked || p.crossing() || p.Action == "slip" || p.masked() || p.Hull <= 0 {
		return
	}
	if p.Engine.TetherAt > now {
		v.Until = p.Engine.TetherAt
		v.Block = "delay"
		if p.Engine.Grace > now {
			v.Guard, v.Block = p.Engine.Grace, "arrival"
		}
	}
	if !dockGrid(z.info.Orbit) || len(z.posts) == 0 {
		return
	}
	h := &z.world.hub
	var best int64
	var gap float64
	var denied string
	var inside bool
	h.Lock()
	defer h.Unlock()
	for id, a := range z.posts {
		d := distance(&a.Entity, &p.ship)
		if d > tetherPanel {
			continue
		}
		x := h.Yards[id]
		if !x.matchesBerth(z.info.ID, z.info.Orbit, now) {
			continue
		}
		why := ""
		switch {
		case !x.allows(h, p.ID):
			why = "access"
		case !x.built(now) || x.Retirement != 0 || x.stripped(now):
			why = "offline"
		case x.hangarRule(p.Active) != "":
			why = "hull"
		case d > tetherRange+1e-9:
			why = "range"
		}
		ok := why == ""
		if best == 0 || ok && !inside || ok == inside && (d < gap || d == gap && id < best) {
			best, gap, denied, inside = id, d, why, ok
		}
	}
	if best == 0 {
		return
	}
	v.Source = z.posts[best].ID
	v.Gap = int(math.Round(gap * 1000))
	if v.Block != "" {
		return
	}
	if denied != "" {
		v.Block = denied
		return
	}
	v.Block = z.tetherBlock(p, now)
	if v.Block == "weapons" {
		v.Until = p.Law.Weapons
	}
	v.Active = v.Block == ""
	return
}

func (z *sector) refreshTether(p *pilot, now int64) {
	if p.PortClock.Guard > 0 && (p.Action != "idle" && p.Action != "castoff" || p.activeOrders() || p.masked() || len(p.air) > 0 || p.interruptsCloak() || p.SlingMS > 0) {
		p.uncover()
	}
	if p.Engine.Grace != 0 && (now >= p.Engine.Grace || p.Docked || p.Action != "idle" || p.activeOrders() || p.masked() || len(p.air) > 0 || p.SlingMS > 0) {
		p.releaseJump(now)
	}
	if p.Engine.TetherAt != 0 && p.Engine.TetherAt <= now {
		p.Engine.TetherAt = 0
	}
	if !dockGrid(z.info.Orbit) && p.Engine.TetherAt == 0 && p.Tether == (tetherReading{}) {
		return
	}
	was := p.Tether
	next := z.shore(p, now)
	if next.Active && was.Active && was.Source == next.Source {
		next.Repair = was.Repair
	} else {
		p.repairPulse = 0
		next.Repair = next.Active && p.needsShoreRepair()
	}
	p.Tether = next
	if was.Source != next.Source || was.Block != next.Block || was.Active != next.Active || was.Guard != next.Guard {
		p.fresh, z.fresh = true, true
	}
}

func (p *pilot) needsShoreRepair() bool {
	if p.Hull < p.MaxHull || p.Shield < p.MaxShield || p.Energy < 100 || p.Equipment.Wear[p.Active] != (wearMap{}) {
		return true
	}
	for i := range p.Bay.Units {
		u := &p.Bay.Units[i]
		if p.serviceable(u) && (u.Lost > 0 || u.Wear != 0 || u.Shield < u.shieldMax()) {
			return true
		}
	}
	return false
}

// Once per second of continuous protection. Repeated commands and high
// snapshot rates cannot speed the repairs up. This is a one-shot service:
// after reaching full charge, using the drive will not restart the beam.
func (p *pilot) serviceShore() {
	if !p.Tether.Active || !p.Tether.Repair {
		return
	}
	p.repairPulse++
	if p.repairPulse < shorePeriod {
		return
	}
	p.repairPulse = 0
	p.overhaul(shoreIncrement(p.MaxHull))
	p.Shield = min(p.MaxShield, p.Shield+shoreIncrement(p.MaxShield))
	p.Energy = min(100, p.Energy+shoreCharge)
	if p.Energy == 100 {
		p.remainderGJ = 0
	}
	changed := false
	// Worn-out modules stay offline. Repairs do not change the fit, clear
	// cooldowns or automatically re-enable equipment.
	if w := &p.Equipment.Wear[p.Active]; *w != (wearMap{}) {
		for i, n := range w {
			w[i] = n - min(n, shoreModule)
		}
		if p.Equipment.Order < maxEquipmentOrder {
			p.Equipment.Order++
		}
		changed = true
	}
	for i := range p.Bay.Units {
		u := &p.Bay.Units[i]
		if !p.serviceable(u) {
			continue
		}
		limit := u.shieldMax()
		if u.Lost == 0 && u.Wear == 0 && u.Shield >= limit {
			continue
		}
		u.Shield = min(limit, u.Shield+shoreIncrement(limit))
		u.Lost = max(0, u.Lost-shoreIncrement(u.hitpoints()))
		if u.Lost == 0 && u.Shield == limit {
			u.Wear = 0
		}
		changed = true
	}
	p.Tether.Repair = p.needsShoreRepair()
	if changed {
		p.dirty()
	}
	p.fresh = true
}
