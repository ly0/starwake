package transport

import (
	"slices"
	"time"

	"starwake/internal/sim"
)

const briefingTime = 2 * time.Minute
const releaseDelay = 3 * time.Second

// At most one proposal per squad. Membership is the actual connection,
// not a display name, fleet code, character on reconnect or reused seat.
type departure struct {
	sim.ConvoyLeg
	Formation sim.WingPlan `json:"formation,omitzero"`
	// Never encode private launch vectors in the common roster.
	plot      sim.WingPlot
	Problem   string          `json:"problem,omitempty"`
	Members   []sim.Readiness `json:"members"`
	Edition   int             `json:"edition"`
	Pace      int             `json:"pace"`
	Left      int             `json:"left"`
	Countdown int             `json:"countdown,omitempty"`

	pilots           []*peer
	expires, release time.Time
}

func (d *departure) ids() []string {
	ids := make([]string, len(d.pilots))
	for i, p := range d.pilots {
		ids[i] = p.pilot.ID
	}
	return ids
}

func (d *departure) check(now time.Time, commit bool) (bool, error) {
	prev, pace, seconds, remaining := d.Members, d.Pace, d.Countdown, d.Left
	problem := d.Problem
	records, limit, err := d.pilots[0].server.world.CheckFormation(d.ConvoyLeg, d.ids(), d.Formation, &d.plot, commit)
	d.Problem = d.plot.Problem
	if err != nil {
		return false, err
	}
	d.Members, d.Pace = records, limit
	ceil := func(end time.Time) int { return max(0, int((end.Sub(now)+time.Second-1)/time.Second)) }
	d.Left = ceil(d.expires)
	if !d.release.IsZero() {
		d.Countdown = ceil(d.release)
	}
	// Refresh moving vectors with the one-second briefing clock, not every
	// simulation step. A safety change is published immediately.
	return problem != d.Problem || !slices.Equal(prev, records) || pace != d.Pace || seconds != d.Countdown || remaining != d.Left, nil
}

// All functions below run with fleets.mu held except sail and departures.
func (f *fleets) endFlight(code, text string, launched bool) {
	d := f.flights[code]
	delete(f.flights, code)
	msg := encode(map[string]any{"type": "wingEnd", "code": code, "ref": d.Ref, "text": text, "launched": launched})
	for _, q := range d.pilots {
		if !launched {
			q.server.world.WithdrawWing(q.pilot.ID, d.Ref)
		}
		q.enqueue(msg)
	}
}

func (f *fleets) stepOut(p *peer) {
	d := f.flights[p.team]
	if d == nil {
		return
	}
	i := slices.Index(d.pilots, p)
	if i < 0 {
		return
	}
	if i == 0 || !d.release.IsZero() {
		f.endFlight(p.team, "有成员退出，本次编队折航已取消", false)
		return
	}
	p.server.world.WithdrawWing(p.pilot.ID, d.Ref)
	d.Edition++
	d.pilots = slices.Delete(d.pilots, i, i+1)
	if _, err := d.check(time.Now(), false); err != nil {
		f.endFlight(p.team, err.Error(), false)
	}
}

func (f *fleets) sail(p *peer, c sim.Command, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	code := p.team
	if code == "" || !f.teams[code][p] || c.Note != code {
		p.problem("舰队已变更，请重新选择")
		return
	}
	d := f.flights[code]
	if d != nil && d.release.IsZero() && !d.expires.After(now) {
		f.endFlight(code, "等待同行确认超时，编队折航已取消", false)
		f.roster(code, nil)
		d = nil
	}
	stale := func() {
		p.problem("同行航程已变化，请检查航段、阵型和成员")
		f.roster(code, p)
	}
	leg := sim.ConvoyLeg{Ref: c.Ref, System: c.Origin - 1, From: c.Item, To: c.Value}
	if c.Mode == "offer" {
		if d != nil || leg.Ref != 0 {
			stale()
			return
		}
		f.nextFlight++
		leg.Ref = f.nextFlight
		d = &departure{ConvoyLeg: leg, Formation: c.Formation, expires: now.Add(briefingTime)}
	} else if d == nil || leg != d.ConvoyLeg || c.Mode != "leave" && (c.Formation != d.Formation ||
		c.Mode == "join" && d.Formation.Shape != 0 && c.Slot != d.Edition) {
		stale()
		return
	}
	switch c.Mode {
	case "offer", "join":
		if !d.release.IsZero() || slices.Contains(d.pilots, p) {
			stale()
			return
		}
		lead := p.pilot.ID
		if len(d.pilots) != 0 {
			lead = d.pilots[0].pilot.ID
		}
		if err := p.server.world.EnrolFormation(p.pilot.ID, leg, d.Formation, lead); err != nil {
			p.problem(err.Error())
			return
		}
		d.Edition++
		d.pilots = append(d.pilots, p)
		if f.flights == nil {
			f.flights = make(map[string]*departure)
		}
		f.flights[code] = d
	case "leave":
		if !slices.Contains(d.pilots, p) {
			stale()
			return
		}
		f.stepOut(p)
		f.roster(code, nil)
		return
	case "fire":
		if d.pilots[0] != p || !d.release.IsZero() || c.Slot != d.Edition {
			stale()
			return
		}
		if _, err := d.check(now, false); err != nil {
			f.endFlight(code, err.Error(), false)
			f.roster(code, nil)
			return
		}
		if d.Problem != "" {
			p.problem(d.Problem)
			f.roster(code, nil)
			return
		}
		if len(d.pilots) < 2 || slices.ContainsFunc(d.Members, func(q sim.Readiness) bool { return !q.Ready }) {
			p.problem("至少两艘舰船确认并定向就绪后才能出发")
			return
		}
		d.release = now.Add(releaseDelay)
	default:
		p.problem("无效的同行指令")
		return
	}
	if _, err := d.check(now, false); err != nil {
		f.endFlight(code, err.Error(), false)
	}
	f.roster(code, nil)
}

// The server's simulation loop is the sole timekeeper, including the
// final charge checks and launch. No polling client or goroutine timer.
func (f *fleets) departures(now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for code, d := range f.flights {
		commit := !d.release.IsZero() && !d.release.After(now)
		if d.release.IsZero() && !d.expires.After(now) {
			f.endFlight(code, "等待同行确认超时，编队折航已取消", false)
		} else if changed, err := d.check(now, commit); err != nil {
			f.endFlight(code, err.Error(), false)
		} else if commit {
			f.endFlight(code, "编队折航开始 · 到达后各自接管", true)
		} else if !changed {
			continue
		}
		f.roster(code, nil)
	}
}
