package sim

import (
	"cmp"
	"slices"
	"strings"
)

const (
	orgCourse       = 80
	branchCourse    = 276
	unionCourse     = 277
	regionCourse    = 278
	rosterSearch    = 1
	directorySearch = 2
	rollPage        = 48
)

var managerCourses = [4]int{orgCourse, branchCourse, unionCourse, regionCourse}
var seatsPerGrade = [4]int{20, 100, 400, 2000}

// The charter holds a certified staffing level, independent of later CEO
// changes, implant loss, or training. Pre-certification charters keep 80 seats.
func (p *pilot) management() (ranks [4]int) {
	for j, subject := range managerCourses {
		if j > 0 && ranks[j-1] < 5 {
			break
		}
		ranks[j] = p.subject(subject)
	}
	return
}
func seats(ranks [4]int) int {
	total := 0
	for i, n := range ranks {
		total += n * seatsPerGrade[i]
	}
	return total
}
func (g *charter) capacity() int {
	if g.Establishment == [4]int{} {
		return legacySeats
	}
	return seats(g.Establishment)
}
func (g *charter) validEstablishment() bool {
	for i, n := range g.Establishment {
		if n < 0 || n > 5 || n != 0 && i > 0 && g.Establishment[i-1] != 5 {
			return false
		}
	}
	return len(g.Members) <= g.capacity()
}

type staffing struct {
	Levels    [4]int   `json:"levels"`
	Limit     int      `json:"limit"`
	Available int      `json:"available"`
	Total     int      `json:"total"`
	Online    int      `json:"online"`
	Matched   int      `json:"matched"`
	Offset    int      `json:"offset"`
	Rows      []string `json:"rows"`
}

func spanOf(total, requested int, active bool) (int, int) {
	if total == 0 || !active {
		return 0, min(rollPage, total)
	}
	// Compare with the last valid page before multiplying untrusted values.
	from := max(0, min(requested, (total-1)/rollPage)) * rollPage
	return from, min(total, from+rollPage)
}

// Include only one bounded page of identities. Keep the viewer's own rank in
// every response so permissions do not disappear after a search or page turn.
func (w *World) guildRoll(p *pilot, g *charter, c Command, include func(string)) (staffing, *charter) {
	roll := staffing{Levels: p.management()}
	roll.Available = seats(roll.Levels)
	if g == nil {
		return roll, nil
	}
	roll.Limit, roll.Total = g.capacity(), len(g.Members)
	filtered := c.Origin == rosterSearch
	term := ""
	if filtered {
		term = strings.ToLower(clean(c.Note, 30))
	}
	ids := make([]string, 0, len(g.Members))
	h := &w.hub
	for id, role := range g.Members {
		active := w.registry[id] != nil && !h.Network.muted(id, p.ID)
		if active {
			roll.Online++
		}
		if filtered && (c.Slot >= 1 && c.Slot <= 3 && role != c.Slot || c.Item == 1 && !active || c.Item == 2 && active) {
			continue
		}
		if term == "" || strings.Contains(strings.ToLower(h.names[id]), term) || strings.HasPrefix(strings.ToLower(id), term) {
			ids = append(ids, id)
		}
	}
	slices.SortFunc(ids, func(a, b string) int {
		if g.Members[a] != g.Members[b] {
			return cmp.Compare(g.Members[b], g.Members[a])
		}
		if h.names[a] != h.names[b] {
			return cmp.Compare(h.names[a], h.names[b])
		}
		return cmp.Compare(a, b)
	})
	lo, hi := spanOf(len(ids), c.Value, filtered)
	roll.Offset, roll.Matched = lo, len(ids)
	roll.Rows = ids[lo:hi]
	copy := *g
	copy.Members = map[string]int{p.ID: g.Members[p.ID]}
	include(p.ID)
	for _, id := range roll.Rows {
		copy.Members[id] = g.Members[id]
		include(id)
	}
	if g.Members[p.ID] < 2 {
		copy.Applications = nil
	}
	for _, id := range copy.Applications {
		include(id)
	}
	return roll, &copy
}
