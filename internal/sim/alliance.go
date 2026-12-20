package sim

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"
)

const (
	formationCost  = 1_000_000_000
	duesPerCharter = 2_000_000
	accessionDelay = 24 * 3600
	assemblySearch = 3
	maxRelations   = 1024
)

type delegation struct {
	Since    int64 `json:"since"`
	Supports int64 `json:"supports"`
}
type petition struct {
	Submitted int64  `json:"submitted"`
	Ratified  int64  `json:"ratified,omitempty"`
	Effective int64  `json:"effective,omitempty"`
	Note      string `json:"note,omitempty"`
}
type allianceMinute struct {
	At    int64  `json:"at"`
	Label string `json:"label"`
	Cost  int    `json:"cost,omitempty"`
}
type alliance struct {
	Seat      senateSeat           `json:"seat,omitzero"`
	ID        int64                `json:"id"`
	Name      string               `json:"name"`
	Tag       string               `json:"tag"`
	About     string               `json:"about"`
	Founded   int64                `json:"founded"`
	Revision  int64                `json:"revision"`
	Executor  int64                `json:"executor"`
	Members   map[int64]delegation `json:"members"`
	Petitions map[int64]petition   `json:"petitions"`
	Relations map[int64]int        `json:"relations"`
	History   []allianceMinute     `json:"history,omitempty"`
	Cycle     int                  `json:"cycle"`
	Billed    int                  `json:"billed"`
	Due       int64                `json:"due"`
	PaidAt    int64                `json:"paidAt,omitempty"`
	Payer     int64                `json:"payer,omitempty"`
	Auto      int64                `json:"auto,omitempty"`
	Closing   int64                `json:"closing,omitempty"`
}

func (s *society) freezeAlliances() {
	s.Alliances = copyMap(s.Alliances)
	for _, a := range s.Alliances {
		a.Members = maps.Clone(a.Members)
		a.Petitions = maps.Clone(a.Petitions)
		a.Relations = maps.Clone(a.Relations)
		a.History = slices.Clone(a.History)
	}
}

// One calendar month from the founding time. Always start from the original
// day, so January 31 -> February 28/29 -> March 31, never March 3.
func billDate(start int64, cycle int) int64 {
	d := time.Unix(start, 0).UTC()
	last := time.Date(d.Year(), d.Month()+time.Month(cycle)+1, 0, d.Hour(), d.Minute(), d.Second(), 0, time.UTC)
	return last.AddDate(0, 0, min(0, d.Day()-last.Day())).Unix()
}
func serviceDay(now int64) int64 {
	dawn := now/86400*86400 + 11*3600
	if dawn <= now {
		dawn += 86400
	}
	return dawn
}
func (a *alliance) fee() int { return a.Billed * duesPerCharter }
func (a *alliance) note(now int64, message string, cost int) {
	if len(a.History) >= 96 {
		a.History = slices.Delete(a.History, 0, 1)
	}
	a.History = append(a.History, allianceMinute{now, message, cost})
	a.Revision++
}
func (a *alliance) tally() map[int64]int {
	votes := map[int64]int{}
	for _, seat := range a.Members {
		if seat.Supports != 0 {
			votes[seat.Supports]++
		}
	}
	return votes
}
func (a *alliance) elected() int64 {
	votes := a.tally()
	var current int64
	for id, n := range votes {
		if n*2 < len(a.Members) {
			continue
		}
		incumbent := n == votes[current] && id == a.Executor
		earlier := n == votes[current] && current != a.Executor && (a.Members[id].Since < a.Members[current].Since || a.Members[id].Since == a.Members[current].Since && id < current)
		if current == 0 || n > votes[current] || incumbent || earlier {
			current = id
		}
	}
	return current
}
func (a *alliance) election(s *society, now int64) {
	winner := a.elected()
	if winner == a.Executor {
		return
	}
	a.Auto = 0
	a.Executor = winner
	if winner == 0 {
		a.note(now, "执行席空缺，等待半数成员军团支持", 0)
		return
	}
	label := s.Charters[winner].Name + " 出任执行军团"
	a.note(now, label, 0)
	s.Charters[winner].note(now, s.Charters[winner].Home, "出任执行军团 · "+a.Name, 0)
}

func (s *society) validateAlliances(serial int64) error {
	invalid := errors.New("invalid alliance register")
	names := map[string]bool{}
	tags := map[string]bool{}
	for id, g := range s.Charters {
		if id > serial || s.Alliances[id] != nil || g.Alliance != 0 && g.Petition != 0 {
			return invalid
		}
		if g.Alliance != 0 {
			a := s.Alliances[g.Alliance]
			if a == nil || a.Members[id].Since == 0 {
				return invalid
			}
		}
		if g.Petition != 0 {
			a := s.Alliances[g.Petition]
			if a == nil || a.Petitions[id].Submitted == 0 {
				return invalid
			}
		}
	}
	for id, a := range s.Alliances {
		if a == nil || id <= 0 || id > serial || a.ID != id || a.Founded <= 0 || a.Founded > 1<<42 || a.Revision < 1 || a.Revision > 1<<52 || a.Name == "" || clean(a.Name, 24) != a.Name || !validTag(a.Tag) || clean(a.About, 240) != a.About || a.Cycle < 1 || a.Cycle > 120000 || a.Due != billDate(a.Founded, a.Cycle) || a.Billed < 1 || a.Billed > maxBalance/duesPerCharter || len(a.History) > 96 || a.Members == nil || a.Petitions == nil || a.Relations == nil || len(a.Relations) > maxRelations {
			return invalid
		}
		name, tag := strings.ToUpper(a.Name), strings.ToUpper(a.Tag)
		if names[name] || tags[tag] {
			return invalid
		}
		names[name], tags[tag] = true, true
		if (a.PaidAt == 0) != (a.Payer == 0) || a.Payer < 0 || a.Payer > serial || a.PaidAt != 0 && (a.PaidAt < billDate(a.Founded, a.Cycle-1) || a.PaidAt >= serviceDay(a.Due)) || a.Auto != 0 && a.Auto != a.Executor || a.Executor != a.elected() {
			return invalid
		}
		if len(a.Members) == 0 {
			if a.Closing <= 0 || len(a.Petitions) > 0 || a.Auto != 0 || a.Executor != 0 {
				return invalid
			}
		} else if a.Closing != 0 && (a.Closing != serviceDay(a.Due) || a.PaidAt != 0) {
			return invalid
		}
		for member, seat := range a.Members {
			if s.Charters[member] == nil || s.Charters[member].Alliance != id || seat.Since < a.Founded || seat.Since > 1<<42 || seat.Supports != 0 && a.Members[seat.Supports].Since == 0 {
				return invalid
			}
		}
		for g, offer := range a.Petitions {
			if s.Charters[g] == nil || s.Charters[g].Petition != id || offer.Submitted < a.Founded || offer.Submitted > 1<<42 || clean(offer.Note, 200) != offer.Note || offer.Ratified == 0 && offer.Effective != 0 || offer.Ratified != 0 && (offer.Ratified < offer.Submitted || offer.Ratified > 1<<42 || offer.Effective != offer.Ratified+accessionDelay) {
				return invalid
			}
		}
		for ref, grade := range a.Relations {
			if ref == id || s.Charters[ref] == nil && s.Alliances[ref] == nil || grade < -2 || grade > 2 {
				return invalid
			}
		}
		for _, m := range a.History {
			if m.At < a.Founded || m.At > 1<<42 || m.Cost < 0 || m.Cost > maxBalance || m.Label == "" || m.Label != clean(m.Label, 180) {
				return invalid
			}
		}
	}
	return nil
}

func (w *World) alertAssembly(a *alliance) {
	for id := range a.Members {
		w.bulletin(w.hub.Network.Charters[id])
	}
}
func (w *World) discardDiplomacy(id, now int64) {
	for _, a := range w.hub.Network.Alliances {
		if _, ok := a.Relations[id]; ok {
			delete(a.Relations, id)
			a.note(now, "已注销组织的外交记录移除", 0)
			w.alertAssembly(a)
		}
	}
}

func (w *World) cancelApplication(g *charter, now int64, why string) {
	s := &w.hub.Network
	a := s.Alliances[g.Petition]
	if a == nil {
		return
	}
	delete(a.Petitions, g.ID)
	g.Petition = 0
	g.note(now, g.Home, why+" · "+a.Name, 0)
	a.note(now, g.Name+" · "+why, 0)
	w.bulletin(g)
	w.alertAssembly(a)
}

func (w *World) admitCorporation(a *alliance, g *charter, now int64) {
	delete(a.Petitions, g.ID)
	g.Alliance, g.Petition = a.ID, 0
	w.hub.recheckDefense(now)
	// Each new seat backs the sitting executor until its CEO votes otherwise.
	a.Members[g.ID] = delegation{now, a.Executor}
	g.note(now, g.Home, "正式加入联盟 · "+a.Name, 0)
	a.note(now, g.Name+" 正式入盟", 0)
	a.election(&w.hub.Network, now)
	w.alertAssembly(a)
}

func (w *World) removeSignatory(a *alliance, g *charter, now int64, why string) {
	s := &w.hub.Network
	w.hub.revokeTransport(a.ID, g.ID, 0, now)
	delete(a.Members, g.ID)
	w.passTitles(a, g, now)
	g.Alliance = 0
	w.hub.recheckDefense(now)
	for id, seat := range a.Members {
		if seat.Supports == g.ID {
			seat.Supports = 0
			a.Members[id] = seat
		}
	}
	a.note(now, g.Name+" · "+why, 0)
	g.note(now, g.Home, why+" · "+a.Name, 0)
	w.bulletin(g)
	a.election(s, now)
	if len(a.Members) == 0 {
		a.Closing = serviceDay(now)
		for _, id := range slices.Sorted(maps.Keys(a.Petitions)) {
			w.cancelApplication(s.Charters[id], now, "联盟已无成员，入盟申请撤销")
		}
	}
	w.alertAssembly(a)
}

func (w *World) dissolve(a *alliance, now int64) {
	w.hub.revokeTransport(a.ID, 0, 0, now)
	w.passTitles(a, nil, now)
	s := &w.hub.Network
	for _, id := range slices.Sorted(maps.Keys(a.Petitions)) {
		w.cancelApplication(s.Charters[id], now, "联盟已解散")
	}
	for id := range a.Members {
		g := s.Charters[id]
		g.Alliance = 0
		g.note(now, g.Home, "联盟因逾期未支付月费解散 · "+a.Name, 0)
		w.bulletin(g)
	}
	w.hub.removeAffiliation(a.ID, now)
	for id, run := range w.hub.Claims {
		if run.Side == a.ID {
			delete(w.hub.Claims, id)
		}
	}
	delete(s.Alliances, a.ID)
	w.hub.recheckDefense(now)
	w.discardDiplomacy(a.ID, now)
}
func (w *World) chargeDues(a *alliance, at int64, automatic bool) bool {
	g := w.hub.Network.Charters[a.Executor]
	if a.PaidAt != 0 || g == nil || g.Bank < a.fee() || automatic && a.Auto != g.ID {
		return false
	}
	label := "缴纳联盟月费"
	if automatic {
		label = "自动扣缴联盟月费"
	}
	g.note(at, g.Home, label+" · "+a.Name, -a.fee())
	a.note(at, g.Name+" "+label, a.fee())
	a.PaidAt, a.Payer, a.Closing = at, g.ID, 0
	w.alertAssembly(a)
	return true
}

func (a *alliance) next() int64 {
	at := a.Due
	if a.Closing > 0 {
		at = a.Closing
	}
	for _, x := range a.Petitions {
		if x.Effective > 0 {
			at = min(at, x.Effective)
		}
	}
	return at
}

// Run missed events in timestamp order, also on an empty server and at restore.
// A maintenance cut-off wins ties. Accessions at the invoice boundary are
// counted in the new monthly invoice, not added retroactively to the old one.
func (w *World) settleAlliances(now int64) {
	h := &w.hub
	defer w.launchCampaigns(now)
	defer h.refreshDefense(now)
	if h.nextAlliance > now || len(h.Network.Alliances) == 0 {
		return
	}
	s := &h.Network
	h.nextAlliance = 1 << 52
	for _, id := range slices.Sorted(maps.Keys(s.Alliances)) {
		a := s.Alliances[id]
		for {
			at := a.next()
			if at > now {
				h.nextAlliance = min(h.nextAlliance, at)
				break
			}
			if a.Closing > 0 && a.Closing <= at {
				w.dissolve(a, at)
				break
			}
			for _, ref := range slices.Sorted(maps.Keys(a.Petitions)) {
				if x := a.Petitions[ref]; x.Effective != 0 && x.Effective <= at {
					w.admitCorporation(a, s.Charters[ref], at)
				}
			}
			if a.Closing != 0 || at < a.Due {
				continue
			}
			if a.PaidAt == 0 && !w.chargeDues(a, at, true) {
				a.Closing = serviceDay(a.Due)
				a.note(at, "月费逾期，维护前仍可补缴", 0)
				w.alertAssembly(a)
				continue
			}
			a.Cycle++
			issued := max(at, a.PaidAt)
			a.Due = billDate(a.Founded, a.Cycle)
			a.PaidAt, a.Payer = 0, 0
			a.Billed = len(a.Members)
			a.note(issued, fmt.Sprintf("第 %d 期月费已出账 · %d 个军团", a.Cycle, a.Billed), 0)
			w.alertAssembly(a)
		}
	}
}
