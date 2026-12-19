package sim

import "encoding/json"

// The zero value is the strict setting, including for version 1 profiles
// written before safety existed. This is private pilot state, not a flag.
type safetyLevel uint8

const (
	safetyFull safetyLevel = iota
	safetyPartial
	safetyOff
)

func (level safetyLevel) permits(risk string) bool {
	switch risk {
	case "":
		return true
	case suspect:
		return level == safetyPartial || level == safetyOff
	case criminal:
		return level == safetyOff
	default:
		return false
	}
}

func (p *pilot) allowRisk(risk string) bool {
	if p.Safety.permits(risk) {
		return true
	}
	if risk == suspect {
		p.notice("交战保护已拦截 · 该操作会触发嫌疑标记")
	} else {
		p.notice("交战保护已拦截 · 该操作会触发刑事标记")
	}
	return false
}

// Require the previous setting and current grid. A delayed button press
// must not relax a newer choice, spend energy, or start a pending action.
func (z *sector) changeSafety(p *pilot, c Command) {
	if schoolSpace(z.info.ID) {
		p.Safety = safetyFull
		p.notice("归航学区锁定完全保护")
		return
	}
	if c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Ref != int64(p.Safety)+1 {
		p.notice("航区或保护设置已变化，请重新选择")
		return
	}
	var next safetyLevel
	switch c.Mode {
	case "green":
		next = safetyFull
	case "yellow":
		next = safetyPartial
	case "red":
		next = safetyOff
	default:
		p.notice("未知的交战保护设置")
		return
	}
	if p.Safety == next {
		return
	}
	p.Safety = next
	// Revoke only unspent, newly prohibited authorisations. Leave other
	// navigation orders, sensor tracks and already committed effects intact.
	if p.stats.Equipment != nil {
		revoked := 0
		for j, circuit := range p.circuits {
			if !next.permits(circuit.risk) {
				revoked |= 1 << j
			}
		}
		if revoked != 0 {
			p.stopChannels(revoked)
		}
	} else if !next.permits(p.consent) {
		p.holdFire()
		if p.Action == "attack" {
			p.stop()
		}
	}
	if p.emitters != nil {
		for i := range p.emitters {
			r := &p.emitters[i]
			if r.device != nil && !next.permits(r.risk) {
				r.quench()
			}
		}
		p.fresh = true
	}
	if !next.permits(p.linkRisk) {
		p.Sensors.Link, p.linkRisk = "", ""
	}
	p.notice("交战保护 · " + [...]string{"完全保护", "部分保护", "保护关闭"}[next])
}

// A private request can tell the assisting pilot only the risk of this
// action. In particular, do not reveal a remote peer id, a timer or a score.
func (z *sector) checkAssistance(p *pilot, c Command, now int64) []byte {
	q := z.players[c.Target]
	if c.Ref <= 0 || q == nil || p == q || c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || !z.scannable(p, &q.ship) {
		p.notice("请重新选择本航区的在航舰船")
		return nil
	}
	if p.stats.Abilities&(1<<3) == 0 || q.Shield >= q.MaxShield || distance(&p.ship, &q.ship) > shieldLinkKM {
		p.notice("请安装护盾传输设备，并选择 16 km 内护盾受损的舰船")
		return nil
	}
	b, _ := json.Marshal(struct {
		Type   string `json:"type"`
		Ref    int64  `json:"ref"`
		Target string `json:"target"`
		Risk   string `json:"risk"`
	}{"aidCheck", c.Ref, c.Target, z.assistanceRisk(p, q, now)})
	return b
}

// A shared opponent does not make an otherwise neutral helper a third
// party. A single unmatched private engagement is enough to change the
// outcome. Neither side's affiliations confer extra rights.
func (z *sector) assistanceRisk(p, q *pilot, now int64) string {
	if z.info.Security <= 0 {
		return ""
	}
	tag := q.Law.tag(now)
	if tag == criminal {
		return criminal
	}
	for _, r := range q.Law.Rights {
		if r.Until > now && r.Peer != p.ID && !p.Law.right(r.Peer, now) {
			if z.info.Security >= .5 {
				return criminal
			}
			return suspect
		}
	}
	if tag == suspect || tag == "outlaw" {
		return suspect
	}
	return ""
}

func (z *sector) shareShield(p, q *pilot, c Command, now int64) bool {
	if q == nil || q == p || q.noRemote() || !z.scannable(p, &q.ship) || q.Shield >= q.MaxShield || distance(&p.ship, &q.ship) > shieldLinkKM {
		p.notice("请选择 16 km 内另一艘护盾受损的舰船")
		return false
	}
	risk := z.assistanceRisk(p, q, now)
	if !p.allowRisk(risk) {
		return false
	}
	// Item identifies the fitted module on activate. Slot is the grid
	// number plus one, so zero can retain the legacy, lawful-only path.
	if c.Mode != risk || (risk != "" || c.Origin != 0 || c.Slot != 0) && (c.Origin != z.info.ID+1 || c.Slot != z.info.Orbit+1) {
		p.notice("支援条件已变化，未传输护盾")
		return false
	}
	if !z.linkReady(p, &q.ship, risk) {
		return false
	}
	if risk != "" {
		z.offense(p, &q.ship, risk, now)
	}
	if q.Law.Weapons > now {
		p.Law.Weapons = max(p.Law.Weapons, q.Law.Weapons)
	}
	amount := min(q.MaxShield-q.Shield, adjusted(p.stats.Link, q.remoteRate()*p.pulseFactor(52)))
	q.Shield += amount
	q.fresh = true
	p.progress("assist", 1)
	z.impact(&p.ship, &q.ship, "link", amount)
	z.support(p, q, amount)
	p.notice("护盾同步至 " + q.ship.Name)
	q.notice(p.ship.Name + " 为你投射了护盾")
	return true
}
