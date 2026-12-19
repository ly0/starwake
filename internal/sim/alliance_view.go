package sim

import (
	"cmp"
	"slices"
	"strings"
)

type assemblyRecord struct {
	ID       int64     `json:"id"`
	Name     string    `json:"name"`
	Tag      string    `json:"tag"`
	Group    string    `json:"group"`
	Founded  int64     `json:"founded"`
	About    string    `json:"about,omitempty"`
	Count    int       `json:"count,omitempty"`
	Pilots   int       `json:"pilots,omitempty"`
	Holder   string    `json:"holder,omitempty"`
	Votes    int       `json:"votes,omitempty"`
	Backed   int64     `json:"backed,omitempty"`
	Since    int64     `json:"since,omitempty"`
	Offer    *petition `json:"offer,omitempty"`
	Standing *int      `json:"standing,omitempty"`
}

type councilView struct {
	Defense *defenseSheet `json:"defense,omitempty"`
	*assemblyRecord
	Applicant    *assemblyRecord  `json:"applicant,omitempty"`
	StandingList int              `json:"standingList,omitempty"`
	Revision     int64            `json:"revision,omitempty"`
	Executor     int64            `json:"executor,omitempty"`
	Chosen       int64            `json:"chosen,omitempty"`
	Executive    bool             `json:"executive,omitempty"`
	Cost         int              `json:"cost,omitempty"`
	Dues         int              `json:"dues,omitempty"`
	Required     int              `json:"required,omitempty"`
	Petitions    int              `json:"petitions,omitempty"`
	Accepted     int              `json:"accepted,omitempty"`
	Clock        int64            `json:"clock,omitempty"`
	Due          int64            `json:"due,omitempty"`
	PaidAt       int64            `json:"paidAt,omitempty"`
	Payer        string           `json:"payer,omitempty"`
	Closing      int64            `json:"closing,omitempty"`
	Auto         bool             `json:"auto,omitempty"`
	Cycle        int              `json:"cycle,omitempty"`
	Billed       int              `json:"billed,omitempty"`
	Amount       int              `json:"amount,omitempty"`
	Minutes      []allianceMinute `json:"minutes,omitempty"`
	Rows         []assemblyRecord `json:"rows,omitempty"`
	Matched      int              `json:"matched"`
	Offset       int              `json:"offset"`
	Kind         int              `json:"kind"`
}

func (s *society) card(id int64) assemblyRecord {
	name, tag, group := s.organization(id)
	r := assemblyRecord{ID: id, Name: name, Tag: tag, Group: group}
	if a := s.Alliances[id]; a != nil {
		r.Count = len(a.Members)
		r.Founded, r.About = a.Founded, a.About
		for g := range a.Members {
			r.Pilots += len(s.Charters[g].Members)
		}
		if x := s.Charters[a.Executor]; x != nil {
			r.Holder = x.Name
		}
	} else if g := s.Charters[id]; g != nil {
		r.Pilots = len(g.Members)
		r.Founded, r.About = g.Founded, g.About
		if a := s.Alliances[g.Alliance]; a != nil {
			r.Holder = a.Name
		}
	}
	return r
}

// A corporation's explicit diplomatic contact takes precedence over the
// alliance-wide entry. Retain a deliberate neutral, distinct from no entry.
func (s *society) stance(viewer *charter, other *charter) (int, bool) {
	if viewer == nil || other == nil || viewer.Alliance == 0 {
		return 0, false
	}
	if viewer.Alliance == other.Alliance {
		return 2, true
	}
	a := s.Alliances[viewer.Alliance]
	if n, ok := a.Relations[other.ID]; ok {
		return n, true
	}
	n, ok := a.Relations[other.Alliance]
	return n, ok
}

func (w *World) treatyView(p *pilot, g *charter, c Command, now int64) *councilView {
	s := &w.hub.Network
	detail := c.Origin == assemblySearch
	var a *alliance
	admin := false
	if g != nil {
		a = s.Alliances[g.Alliance]
		admin = g.Members[p.ID] >= 2
	}
	if !detail && a == nil && (g == nil || g.Petition == 0) {
		return nil
	}
	v := &councilView{}
	if a != nil {
		if !detail {
			return &councilView{assemblyRecord: &assemblyRecord{ID: a.ID, Name: a.Name, Tag: a.Tag}}
		}
		card := s.card(a.ID)
		v.assemblyRecord = &card
		v.Executor, v.Chosen, v.Revision = a.Executor, a.Members[g.ID].Supports, a.Revision
		v.Executive = a.Executor == g.ID && admin
		v.Required = (len(a.Members) + 1) / 2
		v.StandingList = len(a.Relations)
		v.Clock = now
		v.Due, v.PaidAt, v.Closing = a.Due, a.PaidAt, a.Closing
		v.Cycle, v.Amount, v.Billed, v.Auto = a.Cycle, a.fee(), a.Billed, a.Auto != 0
		if payer := s.Charters[a.Payer]; payer != nil {
			v.Payer = payer.Name
		}
		if v.Executive {
			for _, offer := range a.Petitions {
				if offer.Effective > 0 {
					v.Accepted++
				} else {
					v.Petitions++
				}
			}
		}
	} else if g != nil && g.Petition != 0 {
		candidate := s.Alliances[g.Petition]
		card := s.card(candidate.ID)
		offer := candidate.Petitions[g.ID]
		if !admin {
			offer.Note = ""
		}
		card.Offer = &offer
		v.Applicant = &card
	}
	if !detail {
		return v
	}
	v.Cost, v.Dues = formationCost, duesPerCharter
	v.Kind = c.Slot
	query := strings.ToLower(clean(c.Note, 30))
	matches := func(r assemblyRecord) bool {
		return query == "" || strings.Contains(strings.ToLower(r.Name+" "+r.Tag), query)
	}
	appendCard := func(r assemblyRecord) {
		if !matches(r) {
			return
		}
		if a != nil {
			if n, ok := a.Relations[r.ID]; ok {
				r.Standing = &n
			}
		}
		v.Rows = append(v.Rows, r)
	}
	switch c.Slot {
	case 9:
		if a != nil {
			v.Defense = w.hub.defenseReport(a, now)
		}
		return v
	case 0:
		for id, item := range s.Alliances {
			if len(item.Members) > 0 {
				appendCard(s.card(id))
			}
		}
	case 1:
		if a == nil {
			return v
		}
		votes := a.tally()
		for id, seat := range a.Members {
			r := s.card(id)
			r.Votes, r.Backed, r.Since = votes[id], seat.Supports, seat.Since
			r.Holder = ""
			if backed := s.Charters[seat.Supports]; backed != nil {
				r.Holder = backed.Name
			}
			appendCard(r)
		}
	case 2, 3:
		if !v.Executive {
			return v
		}
		for id, offer := range a.Petitions {
			if (c.Slot == 3) != (offer.Effective > 0) {
				continue
			}
			r := s.card(id)
			r.Offer = &offer
			appendCard(r)
		}
	case 4:
		if a == nil {
			return v
		}
		for i := len(a.History) - 1; i >= 0; i-- {
			if query == "" || strings.Contains(strings.ToLower(a.History[i].Label), query) {
				v.Minutes = append(v.Minutes, a.History[i])
			}
		}
		v.Matched = len(v.Minutes)
		lo, hi := spanOf(v.Matched, c.Value, true)
		v.Offset, v.Minutes = lo, v.Minutes[lo:hi]
		return v
	case 5:
		if a == nil {
			return v
		}
		for ref := range a.Relations {
			appendCard(s.card(ref))
		}
	case 6:
		if !v.Executive {
			return v
		}
		for id, item := range s.Alliances {
			if id != a.ID && len(item.Members) > 0 {
				appendCard(s.card(id))
			}
		}
		for id, item := range s.Charters {
			if item.Alliance != a.ID {
				appendCard(s.card(id))
			}
		}
	}
	slices.SortFunc(v.Rows, func(x, y assemblyRecord) int {
		switch c.Slot {
		case 1:
			if x.Votes != y.Votes {
				return cmp.Compare(y.Votes, x.Votes)
			}
		case 2, 3:
			if x.Offer.Submitted != y.Offer.Submitted {
				return cmp.Compare(x.Offer.Submitted, y.Offer.Submitted)
			}
		case 0:
			if x.Count != y.Count {
				return cmp.Compare(y.Count, x.Count)
			}
		}
		if x.Name != y.Name {
			return cmp.Compare(x.Name, y.Name)
		}
		return cmp.Compare(x.ID, y.ID)
	})
	v.Matched = len(v.Rows)
	lo, hi := spanOf(v.Matched, c.Value, true)
	v.Offset, v.Rows = lo, v.Rows[lo:hi]
	return v
}
