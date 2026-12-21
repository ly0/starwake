package sim

import (
	"errors"
	"fmt"
	"slices"
)

// Clinic is a single-operator flight exercise. It always constructs its own
// universe. There is deliberately no way to attach a course to a saved
// world, load a pilot record, or redeem anything outside this connection.
// One event loop owns the course and its helpers, including between steps.
type Clinic struct {
	world    *World
	students [3]*pilot
	state    Lesson
	current  []treatment
	rounds   [][]treatment
	begin    uint64
	last     uint64
}

type Cadet struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Hull int    `json:"hull"`
}
type treatment struct {
	Seat    int    `json:"seat"`
	Channel string `json:"kind"`
	Done    bool   `json:"done,omitempty"`
}
type Lesson struct {
	Type      string      `json:"type"`
	Crew      []Cadet     `json:"crew"`
	Phase     string      `json:"phase"`
	Tasks     []treatment `json:"tasks,omitempty"`
	Round     int         `json:"round"`
	Rounds    int         `json:"rounds"`
	Completed int         `json:"completed"`
	Total     int         `json:"total"`
	Convoy    *WingReport `json:"convoy,omitempty"`
	Foundry   *MillReport `json:"foundry,omitempty"`
	Duration  int         `json:"duration"`
	Elapsed   int         `json:"elapsed"`
	Repaired  int         `json:"repaired"`
	Pulses    int         `json:"pulses"`
}

func NewClinic(hull int, challenge bool) (*Clinic, error) {
	if hull < 180 || hull > 185 {
		return nil, errors.New("请从演练机库选择一艘辅助旗舰")
	}
	c := &Clinic{world: New(), state: Lesson{Type: "lesson", Phase: "core"}}
	c.state.Crew = []Cadet{
		{"t0000000000000001", "星槎学员", hull},
		{"t0000000000000002", "雁回", 156},
		{"t0000000000000003", "飞霜", 172},
	}
	mission := func(i int, k string) treatment { return treatment{Seat: i, Channel: k} }
	if challenge {
		c.rounds = [][]treatment{
			{mission(1, "shield"), mission(2, "armor")},
			{mission(2, "power"), mission(1, "hull")},
			{mission(1, "armor"), mission(2, "shield")},
			{mission(2, "hull"), mission(1, "power")},
		}
		c.state.Duration = 90
	} else {
		c.rounds = [][]treatment{
			{mission(1, "shield")}, {mission(2, "armor")}, {mission(1, "power")}, {mission(2, "hull")},
		}
	}
	c.state.Rounds = len(c.rounds)
	for _, wave := range c.rounds {
		c.state.Total += len(wave)
	}
	for seat, row := range c.state.Crew {
		if err := c.embark(seat, row); err != nil {
			return nil, err
		}
	}
	return c, nil
}

func (c *Clinic) embark(seat int, row Cadet) error {
	var devices meterRack
	switch seat {
	case 0:
		devices = meterRack{7621, 7639, 7640, 7641, 7642}
	case 1:
		devices = meterRack{7619}
	case 2:
		devices = meterRack{7639}
	}
	// Keep the approach clear of the orbital port, its traffic lanes
	// and both ships' collision bounds. The clinic uses kilometres.
	pad := [3]axis3{{-48, 46, 0}, {-34, 49, 1.8}, {-39, 31, -2.8}}[seat]
	p, err := exerciseHull(c.world, row, devices, pad)
	if err != nil {
		return err
	}
	c.students[seat] = p
	return nil
}

// Equip a disposable academy ship. The actual slot, grid, fitting and
// skill checks are identical to preflight. This is only called at setup.
func exerciseHull(w *World, row Cadet, devices meterRack, pad axis3) (*pilot, error) {
	if err := w.JoinClient(row.ID, row.Name, 1, nil, "s2", 169); err != nil {
		return nil, err
	}
	p := w.registry[row.ID]

	if !p.Docked {
		p.grid.dock(p)
	}
	p.Institute = newFaculty(w.now())
	for i, course := range harbors.Courses {
		if course.Bridge == 0 {
			p.Institute.Points[i] = courseThreshold(i, 5)
			p.Institute.Injected[i] = true
		}
	}
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	p.deliverHull(row.Hull)
	w.Command(p.ID, Command{Op: "board", Item: row.Hull})
	if p.Active != row.Hull {
		return nil, fmt.Errorf("演练舰船 %d 无法登舰", row.Hull)
	}
	fit := fittedShip{Hull: row.Hull, Core: p.Fit}
	p.setEquipment(fit)
	p.setStats()
	if a := product(devices[0]); a != nil && (a.Role == "core" || a.Role == "triage") {
		fuel, cost, _ := p.systemBill(a, 0)
		amount := cost * (1 + 719999/a.n("cycleMS"))
		if a.Role == "triage" {
			amount = 375
		}
		p.Load = p.Load.copy()
		before := p.holdSpace(p.Load)
		p.Load.add(fuel, amount)
		p.Freight += p.holdSpace(p.Load) - before
		if p.room() < 0 {
			return nil, fmt.Errorf("演练燃料超出货舱限制")
		}
	}
	if _, why := fit.inspectSlots(p.Ranks, p.mind, p, devices); why != "" {
		return nil, fmt.Errorf("演练装配 %d · %s", row.Hull, why)
	}
	p.Equipment.Instruments[p.Active] = devices
	p.Equipment.Order++
	p.setStats()
	p.restore()
	w.Command(p.ID, Command{Op: "undock"})
	if p.Docked {
		return nil, fmt.Errorf("演练舰船 %d 无法离港", row.Hull)
	}
	// This scenario begins at the rescue site after the transfer.
	p.unmoor()
	p.clearPortClock()
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = pad.x, pad.y, pad.z
	p.face = p.face.turned(axis3{1, 0, 0})
	p.restore()
	p.notices = nil
	p.dirty()
	return p, nil
}

func (c *Clinic) World() *World { return c.world }
func (c *Clinic) Lesson() Lesson {
	v := c.state
	v.Tasks = slices.Clone(c.current)
	return v
}
func (c *Clinic) ended() bool { return c.state.Phase == "saved" || c.state.Phase == "timeout" }

// Score only a settled pulse witnessed on the server, once. Issuing an
// order, naming a target, starting a cycle or raising a natural recharge
// is insufficient. Effects can remain in a snapshot for several frames.
func (c *Clinic) Evaluate() {
	if c.ended() {
		return
	}
	p := c.students[0]
	z := p.grid
	s := &c.state
	if s.Phase == "core" {
		if p.running("triage") == nil {
			return
		}
		c.begin = c.world.frame
		c.last = z.sequence
		s.Phase = "rescue"
		c.dispatch()
	}
	ticks := int(c.world.frame - c.begin)
	s.Elapsed = ticks * TickMS / 1000
	if s.Duration > 0 && s.Elapsed >= s.Duration {
		s.Phase = "timeout"
		return
	}
	for _, e := range z.effects {
		if e.Seq <= c.last || e.Source != p.ID {
			continue
		}
		for i, r := range c.current {
			if r.Done || e.Victim != c.students[r.Seat].ID {
				continue
			}
			ok := r.Channel == "power" && e.Effect == "supply"
			if e.Effect == "link" {
				ok = r.Channel == "shield" && e.Parts[shieldBand] > 0 ||
					r.Channel == "armor" && e.Parts[armorBand] > 0 ||
					r.Channel == "hull" && e.Parts[frameBand] > 0
			}
			if !ok {
				continue
			}
			c.current[i].Done = true
			s.Completed++
			if e.Effect == "supply" {
				s.Pulses++
			} else {
				s.Repaired += e.Parts.sum()
			}
		}
	}
	c.last = z.sequence
	pending := false
	for _, v := range c.current {
		if v.Done {
			continue
		}
		pending = true
		// A student may spend minutes reading the fitting before firing.
		// Keep an unresolved training casualty serviceable even when the
		// ship would otherwise regenerate to full. Never overwrite a pulse
		// already scored above, nor modify the student's own resources.
		q := c.students[v.Seat]
		switch v.Channel {
		case "shield":
			if q.Shield*10 >= q.MaxShield*9 {
				q.Shield = max(1, q.MaxShield/2)
				q.regenDelay = 30
				q.dirty()
			}
		case "power":
			if q.Energy >= 90 {
				q.Energy, q.remainderGJ = 20, 0
				q.dirty()
			}
		}
	}
	if pending {
		return
	}
	if s.Round == s.Rounds {
		s.Phase = "saved"
		return
	}
	c.dispatch()
}

// The course controls only the casualties and their requests. The
// student's target locks, module states, range, legal checks, charges,
// capacitor, motion and repair outcomes belong to normal flight code.
func (c *Clinic) dispatch() {
	s := &c.state
	c.current = c.rounds[s.Round]
	s.Round++
	for _, r := range c.current {
		p := c.students[r.Seat]
		v := p.condition()
		switch r.Channel {
		case "shield":
			p.Shield = min(p.Shield, max(1, p.MaxShield/9))
			p.regenDelay = 30
		case "armor":
			p.Hull -= min(v.Left[armorBand], v.Max[armorBand]/2)
		case "hull":
			n := min(v.Left[frameBand]-1, v.Max[frameBand]/3)
			p.Hull -= n
			p.Breach += n
		case "power":
			p.Energy = 3
			p.remainderGJ = 0
		}
		p.dirty()
	}
}
