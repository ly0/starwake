package sim

// Until 0.145 four types of long-range probe used the wrong stowed volume
// (200 L). The corrected size is 1000 L. A previously legal hold must still
// open, even in a remote wormhole. Keep only the minimum number of legacy
// packs needed to do that. A pack cannot be traded, duplicated or refilled.
var longCases = [...]int{7066, 7106, 7107, 7323}

type compactCases [len(longCases)]int

func (c compactCases) stowed(s stockpile) int {
	n := 0
	for i, id := range longCases {
		n += min(c[i], s[id])
	}
	return n
}
func (p *pilot) holdLitres(s stockpile) int {
	litres := s.litres()
	if p.sleeves != (compactCases{}) {
		litres -= 800 * p.sleeves.stowed(s)
	}
	return litres
}
func (p *pilot) holdSpace(s stockpile) int { return (p.holdLitres(s) + 999) / 1000 }
func (p *pilot) openCases() {
	if p.sleeves != (compactCases{}) {
		for i, k := range longCases {
			p.sleeves[i] = min(p.sleeves[i], p.Load[k])
		}
	}
}
func (p *pilot) unpackOldHold(s *profile) bool {
	if s.HoldEdition < 0 || s.HoldEdition > 1 {
		return false
	}
	cases := s.Sleeves
	for i, id := range longCases {
		if cases[i] < 0 || cases[i] > p.Load[id] || (s.HoldEdition == 0 && cases[i] != 0) {
			return false
		}
	}
	if s.HoldEdition == 0 && s.Cargo >= 0 && s.Cargo <= p.Capacity && s.Cargo+p.Freight > p.Capacity {
		extra := p.Load.litres() - (p.Capacity-s.Cargo-p.Freight+p.Load.space())*1000
		for i, id := range longCases {
			if extra <= 0 {
				break
			}
			cases[i] = min((extra+799)/800, p.Load[id])
			extra -= cases[i] * 800
		}
	}
	p.sleeves = cases
	p.Freight += p.holdSpace(p.Load) - p.Load.space()
	return true
}

// A pre-update locker or personal exchange may also be full. Recognize the
// old bound on restore and on net removals only. All deposits, including
// purchases, must meet the corrected bound. Listed stock shares the quota.
func (s stockpile) fitsSavedRoom(room int) bool {
	n := s.litres()
	if n <= room*1000 {
		return true
	}
	for _, k := range longCases {
		n -= s[k] * 800
	}
	return n <= room*1000
}
