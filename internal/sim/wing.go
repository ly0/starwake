package sim

import (
	"errors"
	"fmt"
	"math"
)

// One public, in-system flight. The convoy number comes from the
// server. No destination, heading, position or energy is client-owned.
type ConvoyLeg struct {
	Ref    int64 `json:"ref"`
	System int   `json:"system"`
	From   int   `json:"from"`
	To     int   `json:"to"`
}

func (l ConvoyLeg) valid() bool {
	public := func(w int) bool {
		return validOrbit(l.System, w) && (hasStation(l.System, w) || exitAt(l.System, w) >= 0)
	}
	return l.Ref > 0 && l.From != l.To && public(l.From) && public(l.To)
}

type WingSeat struct {
	Number int     `json:"number,omitempty"`
	Pilot  string  `json:"pilot"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Z      float64 `json:"z"`
	ShiftM int     `json:"shiftM,omitempty"`
}

// Immutable, common to consenting ships. Only the owner snapshot needs
// the formation. The launch positions are already in the same grid frame.
type Wing struct {
	Formation WingPlan  `json:"formation,omitzero"`
	Plot      *WingPlot `json:"plot,omitempty"`
	clock     flightSpec
	Pace      int        `json:"pace"`
	Seats     []WingSeat `json:"seats"`
}

func (p *pilot) pace() int {
	if p.Wing != nil {
		return p.Wing.Pace
	}
	return p.Class
}

func (p *pilot) destination(system, from int, hub *Entity) axis3 {
	if p.Drop != nil {
		return p.Drop.point()
	}
	if p.Wing != nil {
		for _, q := range p.Wing.Seats {
			if q.Pilot == p.ID {
				return q.point()
			}
		}
	}
	point := landingPoint(p.ID, system, from, p.voyage.To, hub, p.OrbitKM, p.Lane, p.Fix)
	if p.ship.RimM == 0 || p.Fix != nil || !validOrbit(system, p.voyage.To) {
		return point
	}
	to := p.voyage.To
	at := axis3{hub.X, hub.Y, hub.Z}
	offset := point.sub(at)
	if offset.length() == 0 {
		return point
	}
	r := offset.length() + p.ship.rim()
	point = at.add(offset.direction().mul(r))
	if hasStation(system, to) {
		h := *hub
		h.Variant = codex.Sectors[system%len(codex.Sectors)].PortClass
		return portBody(system, to, &h).clearRay(at, point, r, p.ship.rim()+.012)
	}
	if dest := exitAt(system, to); dest >= 0 {
		return gateBody(system, to, dest).clearRay(at, point, r, p.ship.rim()+.012)
	}
	return point
}

// The centre is on the local traffic side. Two chevrons, on a sphere
// at the same radius, keep all craft out of jump / docking range. The
// split vertical approach also leaves room for solo arrivals in-plane.
func (l ConvoyLeg) seat(id string, k int) WingSeat {
	hub := radialAnchor(l.System, l.To)
	a := math.Atan2(hub.X, hub.Y)
	var az, el float64
	switch {
	case k == 0:
		el = .145
	case k == 11:
		el = -.145
	default:
		sign := 1.
		if k%2 == 0 {
			sign = -1
		}
		bearing := [...]float64{.202, .403, .606, .204, .408}
		rise := [...]float64{.229, .312, .396, -.22, -.295}
		pair := (k - 1) / 2
		az, el = sign*bearing[pair], rise[pair]
	}
	sin, cos := math.Sincos(a + az)
	up, flat := math.Sincos(el)
	r := gateDropKM + hub.rim()
	return WingSeat{Pilot: id, X: hub.X - r*flat*sin, Y: hub.Y - r*flat*cos, Z: hub.Z + r*up}
}

type Readiness struct {
	Number int    `json:"number,omitempty"`
	Pilot  string `json:"pilot"`
	Class  int    `json:"class"`
	Ready  bool   `json:"ready"`
}

var errWingChanged = errors.New("同行成员离线、改变航向或状态已变，编队折航取消")

func (l ConvoyLeg) here(p *pilot) bool {
	return p != nil && p.sector == l.System && p.grid.info.Orbit == l.From
}

func (l ConvoyLeg) check(p *pilot) error {
	switch {
	case p.grid != nil && p.grid.insideNet(p, p.grid.world.now()):
		return errors.New("牵滞场内无法编队折航")
	case p.foldHeld():
		return errors.New(p.heldReason())
	case p.grid != nil && p.fastening(p.grid.world.now()):
		return errors.New("连接分析台期间无法同行")
	case p.veiled():
		return errors.New("请先解除光隐")
	case p.Docked:
		return errors.New("请先离港，再确认同行")
	case p.grid != nil && p.grid.info.Security >= .5 && p.Law.pending(p.grid.world.now()):
		return errors.New("高安刑事追缉期间不能编队折航")
	case p.run != nil:
		return errors.New("计时航程中不能参加编队折航")
	case p.Action != "idle" && (p.Action != "standby" || p.voyage.To != l.To):
		return errors.New("请先停止当前操作，再确认同行")
	case p.Energy < reducedCost(foldCost(l.System, l.From, l.To, p.Class), p.subject(108)):
		return fmt.Errorf("编队折航需要 %d 点电容", reducedCost(foldCost(l.System, l.From, l.To, p.Class), p.subject(108)))
	}
	return nil
}

// Enrolment only aligns the requesting ship. Any subsequent course
// change invalidates its consent, even if it then realigns to this gate.
func (w *World) EnrolWing(id string, l ConvoyLeg) error {
	return w.EnrolFormation(id, l, WingPlan{}, id)
}

func (w *World) EnrolFormation(id string, l ConvoyLeg, plan WingPlan, lead string) error {
	if !l.valid() {
		return errors.New("同行仅限本星系两处不同的空间站或星门")
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if !l.here(p) {
		return errors.New("请先抵达同行的出发航区")
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	if err := l.check(p); err != nil {
		return err
	}
	if p.bound != 0 {
		return errors.New("已有同行约定")
	}
	commander := z.players[lead]
	if commander == nil || (lead != id && (commander.bound != l.Ref || commander.wingChoice != plan || commander.Action != "standby" || commander.voyage.To != l.To)) {
		return errWingChanged
	}
	if err := plan.allowed(commander); err != nil {
		return err
	}
	if plan.Shape == relativeWing && p.position().sub(commander.position()).length() > relativeReachKM {
		return errOutsideWing
	}
	// Reuse a vacant number without moving a pilot who already consented.
	number := 0
	if plan.Shape != closeWing {
		var used [FleetLimit + 1]bool
		for _, q := range z.players {
			if q.bound == l.Ref {
				used[q.wingNumber] = true
			}
		}
		for k := 1; k <= FleetLimit; k++ {
			if !used[k] {
				number = k
				break
			}
		}
		if number == 0 || (number == 1) != (lead == id) {
			return errWingChanged
		}
	}
	z.standby(p, l.To)
	p.unmoor()
	p.bound, p.wingNumber, p.wingChoice = l.Ref, number, plan
	z.fresh, p.fresh = true, true
	return nil
}

func (w *World) WithdrawWing(id string, ref int64) {
	if ref <= 0 {
		return
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	if p := w.registry[id]; p != nil {
		z := p.grid
		z.Lock()
		defer z.Unlock()
		if p.bound == ref && p.Action == "standby" {
			p.stop()
			z.fresh, p.fresh = true, true
		}
	}
}

// Inspect or commit one immutable manifest. Lock order matches simulation
// ticks. A pilot cannot lose charge, disconnect or change commands between
// the last preflight check and the last passenger crossing the threshold.
func (w *World) CheckWing(l ConvoyLeg, ids []string, commit bool) ([]Readiness, int, error) {
	return w.CheckFormation(l, ids, WingPlan{}, nil, commit)
}

// When a crew is still assembling a spacing problem is advisory. A fire
// order and the release tick always validate the latest geometry again.
func (w *World) CheckFormation(l ConvoyLeg, ids []string, plan WingPlan, plot *WingPlot, commit bool) ([]Readiness, int, error) {
	if plot != nil {
		*plot = WingPlot{}
	}
	if !l.valid() || len(ids) < 1 || len(ids) > FleetLimit || (commit && len(ids) < 2) {
		return nil, 0, errWingChanged
	}
	if commit {
		w.step.Lock()
		defer w.step.Unlock()
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	leader := w.registry[ids[0]]
	if !l.here(leader) {
		return nil, 0, errWingChanged
	}
	z := leader.grid
	z.Lock()
	defer z.Unlock()
	if err := plan.allowed(leader); err != nil {
		return nil, 0, err
	}
	pace := leader.Class
	clock := leader.flightSpec()
	list := make([]Readiness, len(ids))
	for i, id := range ids {
		p := z.players[id]
		if p == nil || p.bound != l.Ref || p.wingChoice != plan || plan.Shape != closeWing && (p.wingNumber == 1) != (i == 0) || p.Action != "standby" || p.voyage.To != l.To || l.check(p) != nil {
			return nil, 0, errWingChanged
		}
		for _, q := range list[:i] {
			if q.Pilot == id {
				return nil, 0, errWingChanged
			}
		}
		ready := p.readyForFold()
		if commit && !ready {
			return nil, 0, errors.New("还有同行成员尚未定向")
		}
		list[i] = Readiness{Pilot: id, Class: p.Class, Ready: ready, Number: p.wingNumber}
		spec := p.flightSpec()
		if spec.Rate < clock.Rate || spec.Rate == clock.Rate && spec.Cruise < clock.Cruise {
			pace, clock = p.Class, spec
		}
	}
	var line wingLine
	if plan.Shape != closeWing {
		var err error
		line, err = z.lineWing(l, ids, plan, clock, plot)
		if err != nil {
			if !commit && plot != nil {
				plot.Problem = err.Error()
				if errors.Is(err, errOutsideWing) {
					plot.Offsets = nil
				}
				return list, pace, nil
			}
			return nil, 0, err
		}
	}
	if commit {
		group := &Wing{Pace: pace, clock: clock, Seats: make([]WingSeat, len(ids)), Formation: plan}
		if plan.Shape == closeWing {
			for i, id := range ids {
				group.Seats[i] = l.seat(id, i)
			}
			z.spaceWing(l.To, group.Seats)
			if !z.fitApproach(l.To, group.Seats, nil) {
				return nil, 0, errApproachBusy
			}
		} else {
			for i, id := range ids {
				group.Seats[i].Pilot = id
			}
			if err := z.placeWing(l, line, group.Seats); err != nil {
				return nil, 0, err
			}
			for i, id := range ids {
				group.Seats[i].Number = z.players[id].wingNumber
			}
			if plan.Shape == relativeWing {
				frozen := WingPlot{Offsets: make([][3]int, len(ids))}
				for i, h := range line.hulls[:line.count] {
					frozen.Offsets[i] = line.frame.metres(h.offset)
				}
				group.Plot = &frozen
			}
		}
		// Use one immutable field revision and activation instant for the entire
		// fleet. An owner can dismantle an installation on another worker.
		nets, now := z.world.hub.nets.routes(), z.world.now()
		for i, id := range ids {
			p := z.players[id]
			p.approachNet = netOrder{at: now, screened: p.running(nullifierRole) != nil}
			if !p.bypassNet() {
				p.approachNet = netOrder{book: nets, at: now, from: z.chartPosition(&p.ship)}
			}
			p.voyage = transit{To: l.To}
			// Every seat was checked against its own current velocity above.
			z.enterFold(p, group, nil, w.frame+1)
			if p.Inbound != nil && p.Inbound.Intercept != nil {
				continue
			}
			pad := " · 距航标 7.8 km 退出折航"
			if group.Seats[i].ShiftM > 0 || p.ship.RimM > 0 {
				pad = " · 已分配编队泊位"
			}
			if plan.Shape != closeWing && p.Inbound != nil {
				pad = fmt.Sprintf(" · %s %02d · 距外缘 %.2f km", formationNames[plan.Shape], group.Seats[i].Number, float64(p.Inbound.Gap)/1000)
			}
			p.notice("编队折航 · " + wayName(l.System, l.To) + pad + group.Seats[i].notice())
		}
	}
	return list, pace, nil
}
