package sim

// A flight has its own transmitter and receiver, separate from the
// building. A jammed pilot or NPC can still return fire at the jammer.
type patrolLink struct {
	target      *Entity
	kind        string
	power, slow float64
	span        int
	until       uint64
}

func (z *sector) stationEffect(d *fireDeck, f *guardWing, a *article, e *Entity, role string, span int, now int64) {
	q := z.players[e.ID]
	if q != nil {
		q.PendingTrace, d.helm.PendingTrace = now+900, now+900
	}
	if role == "drain" {
		if z.activeBus(e) {
			// The drone catalogue specifies GJ, not a percent of the receiver.
			z.neutralize(&f.Entity, d.helm, a, e, a.n("drain"), now)
		} else {
			z.impact(&f.Entity, e, "miss", 0)
		}
		return
	}
	b := patrolLink{target: e, span: span, until: z.world.frame + 1 + uint64(span)}
	switch role {
	case "jam":
		if q != nil && q.jamShield() || waveRoll(f.ID, e.ID, f.tube, z.world.frame) >= min(1., a.Stats["jam"]/z.waveStrength(e)) {
			z.impact(&f.Entity, e, "miss", 0)
			return
		}
		b.kind = "jammer"
	case "snare":
		b.kind = "web"
		b.power = -a.Stats["snare"]
	case "tether", "displace":
		b.kind = "interdict"
		b.power = float64(max(1, a.n("displace"), a.n("point")))
		if role == "tether" {
			b.slow = -a.Stats["tether"]
		}
	default:
		return
	}
	f.link = b
	z.impact(&f.Entity, e, "echo", 0)
}
func (z *sector) patrolSignals(frame uint64, now int64, fields map[*Entity]*signalField) map[*Entity]*signalField {
	for _, f := range z.patrols {
		b := f.link
		if b.target == nil {
			continue
		}
		e := b.target
		d := z.fireDecks[f.post]
		if frame >= b.until || f.mark != e || f.mode != "engage" || d == nil || d.token != f.watch || e != z.objects[e.ID] || z.stationTrack(d, e, now) != "" || f.blockedBy(z, e) != "" {
			f.link = patrolLink{}
			continue
		}
		if b.kind == "jammer" {
			if p := z.players[e.ID]; p != nil && p.jamShield() {
				f.link = patrolLink{}
				continue
			}
		}
		if fields == nil {
			fields = make(map[*Entity]*signalField)
		}
		s := fields[e]
		if s == nil {
			s = &signalField{}
			fields[e] = s
		}
		left := int(b.until - frame)
		switch b.kind {
		case "jammer":
			s.jams = append(s.jams, f.ID)
		case "web":
			s.pull = append(s.pull, b.power/100)
		case "interdict":
			s.points += int(b.power)
			if b.slow > 0 {
				s.pull = append(s.pull, b.slow/100)
				s.noteSource(waveSource{f.ID, f.Name, "web", left, b.span, waveNumber(b.slow)})
			}
		}
		s.count++
		s.noteSource(waveSource{f.ID, f.Name, b.kind, left, b.span, waveNumber(b.power)})
	}
	return fields
}

// Raiders assigned to screen the approach can defend their own flotilla.
// Staying with the shipment remains the priority for breachers, repair
// boats and the long-range ambush unless a jammer takes that option away.
func (z *sector) pierCounterfire(c *escortRoute, u *npc, role string, reach float64) *guardWing {
	if role != "strike" && z.npcAccepts(&u.Entity, c.ID) {
		return nil
	}
	best := z.npcReach(&u.Entity, reach)
	var mark *guardWing
	for _, f := range z.patrols {
		if f.post != c.post || f.mark == nil || f.mode != "engage" || f.HP <= 0 || f.recovery != nil || !z.npcAccepts(&u.Entity, f.ID) {
			continue
		}
		hostile := false
		for _, ally := range c.foes {
			if f.mark == &ally.Entity && ally.HP > 0 {
				hostile = true
				break
			}
		}
		if !hostile {
			continue
		}
		gap := distance(&u.Entity, &f.Entity)
		if gap < best || gap == best && (mark == nil || f.ID < mark.ID) {
			best = gap
			mark = f
		}
	}
	return mark
}
