package sim

import "errors"

// Results survive a lost title and a dissolved alliance. They only refer to
// the former owner's public tag, never a pilot, fitting or private ledger.
const verdictLimit = 32

type verdict struct {
	Site   int64  `json:"site"`
	Star   int    `json:"star"`
	Tag    string `json:"tag"`
	From   int64  `json:"from"`
	Muster int64  `json:"muster,omitempty"`
	End    int64  `json:"end"`
	Factor int    `json:"factor"`
	Won    int    `json:"won,omitempty"`
	Lost   int    `json:"lost,omitempty"`
	Result string `json:"result"`
}

func (v verdict) valid(serial int64) bool {
	if v.Site <= 0 || v.Site > serial || !validSector(v.Star) || !validTag(v.Tag) || v.From <= 0 || v.End < v.From || v.End > 1<<44 || v.Factor < 10 || v.Factor > defenseCeiling || v.Won < 0 || v.Won > 1<<40 || v.Lost < 0 || v.Lost > 1<<40 {
		return false
	}
	if v.Muster != 0 && (v.Muster <= v.From || v.Muster > v.End) {
		return false
	}
	if v.Muster == 0 && (v.Won > 0 || v.Lost > 0) {
		return false
	}
	score := firstScore + scorePerNode*(v.Won-v.Lost)
	switch v.Result {
	case "守住指挥网络":
		return score >= 100 && score < 100+nodeCapacity*scorePerNode
	case "指挥网络失守":
		return score <= 0 && score > -nodeCapacity*scorePerNode
	case "中枢恢复控制":
		return v.Muster == 0
	case "联盟主权解除", "自毁完成":
		return score > 0 && score < 100
	}
	return false
}
func (l *ledger) validVerdicts() error {
	if len(l.Verdicts) > verdictLimit {
		return errors.New("invalid campaign archive length")
	}
	for _, v := range l.Verdicts {
		if !v.valid(l.Serial) {
			return errors.New("invalid campaign archive entry")
		}
	}
	return nil
}
func (h *clearingHouse) recordEnd(x *stead, now int64, reason string) {
	d := h.warGuard(x)
	if d == nil {
		return
	}
	a := h.Network.Alliances[d.League]
	if a == nil {
		return
	}
	v := verdict{Site: d.Hub, Star: x.Realm, Tag: a.Tag, From: d.Since, End: now, Factor: d.factor(now, a.Seat.Realm == x.Realm+1), Result: reason}
	if s := h.Campaigns[d.Hub]; s != nil {
		v.From, v.Factor, v.Muster, v.Won, v.Lost = s.Began, s.Factor, s.At, s.Won, s.Lost
	}
	if len(h.Verdicts) == verdictLimit {
		copy(h.Verdicts, h.Verdicts[1:])
		h.Verdicts = h.Verdicts[:verdictLimit-1]
	}
	h.Verdicts = append(h.Verdicts, v)
}
