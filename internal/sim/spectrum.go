package sim

import "math"

// Only a pilot and its current grid share this state. Never attach it to a
// public entity or a save. Values are frozen after combine until the next
// network tick. Self reports contain copies, never live actor pointers.
type signalField struct {
	disruption                                   *weaponShift
	wash                                         int
	web, size, lock, turrets, launchers, defence float64
	points                                       int
	scram                                        bool
	phase                                        *article
	burn                                         int
	jams                                         []string
	blind                                        bool
	pull, paint, fog, shear, decoy               []float64
	in                                           []waveSource
	count                                        int
}

func (b *signalField) accepts(id string) bool {
	if b != nil && b.blind {
		return false
	}
	if b == nil || len(b.jams) == 0 {
		return true
	}
	for _, v := range b.jams {
		if id == v {
			return true
		}
	}
	return false
}

type waveSource struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Effect string  `json:"effect"`
	Left   int     `json:"left"`
	Span   int     `json:"span"`
	Power  float64 `json:"power"`
}
type waveStatus struct {
	Slot   int     `json:"slot"`
	Item   int     `json:"item"`
	Serial int64   `json:"serial"`
	Target string  `json:"target,omitempty"`
	State  string  `json:"state"`
	Repeat bool    `json:"repeat,omitempty"`
	Left   int     `json:"left"`
	Span   int     `json:"span"`
	Cost   int     `json:"cost"`
	Power  float64 `json:"power,omitempty"`
}

type waveReport struct {
	TransitMass int          `json:"transitMass,omitempty"`
	Focus       int          `json:"focus,omitempty"`
	Wash        int          `json:"wash,omitempty"`
	Out         []waveStatus `json:"out,omitempty"`
	In          []waveSource `json:"in,omitempty"`
	Count       int          `json:"count,omitempty"`
	Points      int          `json:"points,omitempty"`
	WingPoints  int          `json:"wingPoints,omitempty"`
	WingLeft    int          `json:"wingLeft,omitempty"`
	Core        int          `json:"core,omitempty"`
	Held        bool         `json:"held,omitempty"`
	Scram       bool         `json:"scram,omitempty"`
	Jammed      bool         `json:"jammed,omitempty"`
	Blind       bool         `json:"blind,omitempty"`
	Speed       int          `json:"speed"`
	Signature   int          `json:"signature"`
	Range       int          `json:"range"`
	Resolution  int          `json:"resolution"`
	Strength    float64      `json:"strength"`
	Web         float64      `json:"web,omitempty"`
	Shear       float64      `json:"shear,omitempty"`
	Decoy       float64      `json:"decoy,omitempty"`
	Boost       int          `json:"boost,omitempty"`
}

func waveSpan(a *article) int      { return max(1, (a.n("cycle")+TickMS-1)/TickMS) }
func waveNumber(n float64) float64 { return math.Round(n*10) / 10 }

func (b *signalField) receive(p *pilot, r *waveRun, frame uint64, anonymous bool) {
	a := r.device
	amount := .01 * r.power
	switch a.Role {
	case "shackle":
		b.scram = true
		fallthrough
	case "interdict":
		b.points += a.n("points")
	case "web":
		b.pull = append(b.pull, amount)
	case "illuminate":
		b.paint = append(b.paint, amount)
	case "dampen":
		b.fog = append(b.fog, amount)
	case "shear":
		b.shear = append(b.shear, amount)
	case "decoy":
		b.decoy = append(b.decoy, amount)
	case "jammer":
		b.jams = append(b.jams, p.ID)
	case "resolve":
		b.lock = 1 + amount
		b.defence = 1 + .01*a.Stats["reject"]
	case "surge":
		b.phase = a
		b.burn = int(r.until - frame)
	}
	if anonymous || onBoard(a) {
		return
	}
	// Expose the incoming effect, never the aggressor's equipment ID,
	// exact socket, private capacitor, auto-repeat or failed rolls.
	b.count++
	v := waveSource{p.ID, p.ship.Name, a.Role, int(r.until - frame), waveSpan(a), waveNumber(r.power)}
	if a.Role == "jammer" {
		v.Power = 0
	}
	b.noteSource(v)
}
func (b *signalField) noteSource(v waveSource) {
	const capSources = 24
	if len(b.in) < capSources {
		b.in = append(b.in, v)
		return
	}
	// Always keep at least one representative per effect, even under
	// concentrated fire from an arbitrarily large fleet.
	prev := -1
	for j, x := range b.in {
		if x.Effect == v.Effect {
			return
		}
		if prev < 0 {
			for k := 0; k < j; k++ {
				if x.Effect == b.in[k].Effect {
					prev = j
					break
				}
			}
		}
	}
	if prev >= 0 {
		b.in[prev] = v
	}
}

func (b *signalField) combine() {
	if b.disruption != nil {
		b.disruption.combine()
	}
	b.web = stacking(b.pull, -1)
	b.size = stacking(b.paint, 1)
	b.turrets = stacking(b.shear, -1)
	b.launchers = stacking(b.decoy, -1)
	b.lock = max(1, b.lock) * stacking(b.fog, -1)
	b.defence = max(1, b.defence)
	if b.scram {
		b.phase = nil
		b.burn = 0
	}
	if b.phase != nil {
		b.size *= 1 + .01*b.phase.Stats["bloom"]
	}
}

func (z *sector) advanceSignals(frame uint64, now int64) {
	if !z.radiating && z.spectra == nil && len(z.projections) == 0 && len(z.shocks) == 0 && len(z.patrols) == 0 {
		return
	}
	var next map[*Entity]*signalField
	z.radiating = false
	// All renewals read the previous completed sample. No outcome depends
	// on whether the victim or the source happens to tick first.
	for _, p := range z.pilots {
		if p.emitters == nil {
			continue
		}
		live := false
		for i := range p.emitters {
			r := &p.emitters[i]
			if z.pulseArray(p, i, r, frame, now) {
				e := r.ref
				if next == nil {
					next = make(map[*Entity]*signalField)
				}
				b := next[e]
				if b == nil {
					b = &signalField{}
					next[e] = b
				}
				b.receive(p, r, frame, e.Kind != "player")
			}
			if r.device != nil {
				live = true
			}
		}
		if !live {
			p.emitters = nil
		}
		p.fresh = true
		z.radiating = z.radiating || live
	}
	next = z.washSignals(frame, next)
	next = z.towerSignals(frame, now, next)
	next = z.patrolSignals(frame, now, next)
	next = z.shockSignals(frame, next)
	z.spectra = next
	for _, b := range next {
		b.combine()
	}
	for _, p := range z.pilots {
		b := next[&p.ship]
		if p.field == nil && b == nil {
			continue
		}
		p.applyField(b)
	}
}

func (p *pilot) applyField(b *signalField) {
	old := p.field
	held := p.foldHeld()
	before := p.drive()
	p.field = b
	if p.scrambled() {
		if p.BoostTicks > 0 && p.Rack.Switches.Drive == 19 {
			p.BoostTicks, p.Boost, p.Rack.Switches.Drive = 0, 0, 0
			p.boostHot = false
			p.setStats()
			p.dirty()
			p.notice("扰频切断了微型跃迁推进器")
		}
		if p.emitters != nil {
			for i := range p.emitters {
				r := &p.emitters[i]
				if r.device != nil && r.device.Role == "surge" && !r.cold {
					r.stop(p, "近距扰频切断推进器")
				}
			}
		}
	}
	if !held && p.foldHeld() {
		p.notice(p.heldReason())
	}
	if held && !p.foldHeld() {
		p.notice("折航核心已恢复稳定")
	}
	if b != nil && b.blind && (old == nil || !old.blind) {
		p.notice("范围阻塞 · 干扰期间无法锁定任何目标")
	} else if b != nil && !b.blind && len(b.jams) > 0 && (old == nil || len(old.jams) == 0 || old.blind) {
		p.notice("感应器受干扰 · 可锁定干扰源反击")
	}
	if old != nil && len(old.jams) > 0 && (b == nil || len(b.jams) == 0) {
		p.notice("感应器恢复 · 可重新锁定目标")
	}
	if !p.inCapsule() {
		p.tuneReach()
	}
	if before != p.drive() {
		p.reviewPass()
		if p.Alignment != nil {
			p.showAlignment()
		}
	}
	p.fresh = true
}

func (z *sector) readSignals(p *pilot) *waveReport {
	hit := p.lockedField()
	blind := p.fieldEffect("castBlind") != nil
	if p.Docked || (!blind && hit.count == 0 && p.running(fieldRole) == nil && !p.quenching() && p.emitters == nil && p.field == nil && p.haze.Held == 0 && !p.phaseDrive() && p.running(stabilizerRole) == nil) {
		return nil
	}
	t := &waveReport{WingPoints: p.haze.wingPressure(), WingLeft: p.haze.Held, Points: p.pointPressure(), Core: p.coreStrength(), Held: p.foldHeld(), Scram: p.scrambled(),
		Speed: int(math.Round(1000 * p.drive().limit)), Signature: z.signature(&p.ship),
		Range: int(math.Round(1000 * p.radioReach())), Resolution: p.scanResolution(), Strength: waveNumber(p.sensorStrength())}
	if b := p.field; b != nil {
		t.Wash = b.wash
		t.Count, t.In, t.Jammed = b.count, b.in, len(b.jams) > 0
		t.Web, t.Shear, t.Decoy = waveNumber(100*(1-b.web)), waveNumber(100*(1-b.turrets)), waveNumber(100*(1-b.launchers))
		t.Boost = b.burn
	}
	t.Blind = blind || p.field != nil && p.field.blind
	t.Jammed = t.Jammed || t.Blind
	if p.quenching() {
		t.TransitMass = p.launchMass()
	}
	if hit.count > 0 {
		t.Focus = hit.count
		t.Count += hit.count
		copy := signalField{in: append([]waveSource(nil), t.In...)}
		for _, v := range hit.sources {
			copy.noteSource(v)
		}
		t.In = copy.in
	}
	if p.emitters != nil {
		for i, r := range p.emitters {
			a := r.device
			if a == nil {
				continue
			}
			s := waveStatus{Slot: i + 8, Item: a.ID, Serial: r.serial, State: "active", Repeat: r.repeat,
				Cost: p.moduleCost(a.n("draw")), Power: waveNumber(r.power), Span: waveSpan(a)}
			if !onBoard(a) {
				s.Target = r.id
			}
			if r.until > z.launchFrame {
				s.Left = int(r.until - z.launchFrame)
			}
			switch {
			case r.cold:
				s.State = "cooling"
			case r.until == 0:
				s.State = "acquire"
			case !r.hit:
				s.State = "miss"
			}
			t.Out = append(t.Out, s)
		}
	}
	return t
}
