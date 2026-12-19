package sim

import (
	"cmp"
	"slices"
	"strings"
)

// Only direct managers can ask for a list's roster. Corporate officers may
// see a linked list's name and its decision without receiving that roster.
type permissionCard struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Revision int64  `json:"revision"`
	Count    int    `json:"count"`
	Uses     int    `json:"uses"`
	Rank     int    `json:"rank,omitempty"`
}
type permissionRow struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Kind string `json:"kind"`
	Rank int    `json:"rank"`
}
type managedSite struct {
	ID       int64  `json:"id"`
	Title    string `json:"title"`
	Location string `json:"location"`
	Model    string `json:"model"`
	Profile  int64  `json:"profile"`
	Policy   string `json:"policy"`
}
type serviceMatch struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Rate   int    `json:"rate"`
	Role   int    `json:"role"`
	Source string `json:"source,omitempty"`
}
type ruleSheet struct {
	permitService
	Matches []serviceMatch `json:"matches,omitempty"`
	Result  permitDecision `json:"result"`
}
type permissionsPanel struct {
	Corp     int64            `json:"corp,omitempty"`
	CanEdit  bool             `json:"canEdit"`
	Me       string           `json:"me"`
	Lists    []permissionCard `json:"lists,omitempty"`
	Profiles []permissionCard `json:"profiles,omitempty"`
	Selected *permissionCard  `json:"selected,omitempty"`
	About    string           `json:"about,omitempty"`
	Entries  []permissionRow  `json:"entries,omitempty"`
	History  []accessEntry    `json:"history,omitempty"`
	Sites    []managedSite    `json:"sites,omitempty"`
	Services []ruleSheet      `json:"services,omitempty"`
	Preview  string           `json:"preview,omitempty"`
	Pilot    string           `json:"pilot,omitempty"`
	Total    int              `json:"total"`
	From     int              `json:"from"`
	Slot     int              `json:"slot"`
}

func newestCard(x, y permissionCard) int { return cmp.Compare(y.ID, x.ID) }
func (h *clearingHouse) corporateProfiles(g *charter) []permissionCard {
	var out []permissionCard
	if g == nil {
		return nil
	}
	used := map[int64]int{}
	for _, x := range h.Yards {
		if x.Corporation == g.ID && x.Profile != 0 {
			used[x.Profile]++
		}
	}
	for _, f := range h.Permits.Profiles {
		if f.Corporation == g.ID {
			out = append(out, permissionCard{ID: f.ID, Name: f.Name, Revision: f.Revision, Count: len(f.Services), Uses: used[f.ID]})
		}
	}
	slices.SortFunc(out, newestCard)
	return out
}
func (h *clearingHouse) permissionsView(p *pilot, g *charter, c Command) *permissionsPanel {
	if c.Origin != permissionSearch {
		return nil
	}
	a := &h.Permits
	v := &permissionsPanel{Me: pilotKey(p.ID), Slot: c.Slot}
	if g != nil {
		v.Corp = g.ID
		v.CanEdit = g.Members[p.ID] >= 2
		if v.CanEdit {
			v.Profiles = h.corporateProfiles(g)
		}
	}
	for _, b := range a.Lists {
		if rank := b.Entries[v.Me]; rank >= accessManager {
			v.Lists = append(v.Lists, permissionCard{ID: b.ID, Name: b.Name, Revision: b.Revision, Count: len(b.Entries), Rank: rank})
		}
	}
	slices.SortFunc(v.Lists, newestCard)
	choices := v.Lists
	if c.Slot >= 4 {
		choices = v.Profiles
	}
	for _, card := range choices {
		if c.Ref == 0 || card.ID == c.Ref {
			v.Selected = &card
			break
		}
	}
	if v.Selected == nil {
		return v
	}
	key := v.Selected.ID
	search := strings.ToLower(clean(c.Note, 30))
	match := func(text string) bool { return strings.Contains(strings.ToLower(text), search) }
	var book *accessList
	var entries []accessEntry
	if c.Slot < 4 {
		book = a.Lists[key]
		v.About = book.About
		v.Selected.Uses = a.references(key)
		entries = book.Log
	} else {
		f := a.Profiles[key]
		v.About = f.About
		entries = f.Log
		id := c.Target
		if h.names[id] == "" {
			id = p.ID
		}
		v.Preview, v.Pilot = h.names[id], id
		g2 := h.Network.member(id)
		for _, spec := range permitServices {
			sheet := ruleSheet{permitService: spec, Result: f.decide(h, id, spec.Key)}
			for list, rate := range f.Services[spec.Key] {
				row := serviceMatch{ID: list, Name: "本军团", Rate: rate}
				if list == 0 {
					if g2 == g {
						row.Role, row.Source = accessMember, g.Name
					}
				} else {
					l := a.Lists[list]
					row.Name = l.Name
					role, via := l.resolve(g2, id)
					if l.Entries[v.Me] >= accessManager {
						row.Role = role
						row.Source, _ = h.Network.subjectLabel(via, h.names)
					} else if role > 0 {
						row.Role = accessMember
					}
				}
				sheet.Matches = append(sheet.Matches, row)
			}
			slices.SortFunc(sheet.Matches, func(x, y serviceMatch) int { return cmp.Compare(x.ID, y.ID) })
			v.Services = append(v.Services, sheet)
		}
	}
	switch c.Slot {
	case 3, 7:
		v.Total = len(entries)
		start, end := spanOf(v.Total, c.Value, true)
		v.From = start
		for i := start; i < end; i++ {
			x := entries[len(entries)-1-i]
			x.Actor = h.names[x.Actor]
			v.History = append(v.History, x)
		}
	case 5:
		for _, x := range h.Yards {
			if x.InTrust || x.Corporation != g.ID || x.mobile() {
				continue
			}
			row := managedSite{x.ID, x.Title, realmName(x.Realm), x.model().Name, x.Profile, x.Policy}
			if match(row.Title + " " + row.Location + " " + row.Model) {
				v.Sites = append(v.Sites, row)
			}
		}
		slices.SortFunc(v.Sites, func(x, y managedSite) int { return cmp.Compare(x.ID, y.ID) })
		v.Total = len(v.Sites)
		start, end := spanOf(v.Total, c.Value, true)
		v.From, v.Sites = start, v.Sites[start:end]
	case 0, 1, 2, 6:
		add := func(k string, rank int) {
			name, kind := h.Network.subjectLabel(k, h.names)
			if !match(name + " " + kind + " " + k) {
				if !strings.HasPrefix(k, "o/") {
					return
				}
				id := int64(0)
				for _, d := range k[2:] {
					id = id*10 + int64(d-'0')
				}
				_, tag, _ := h.Network.organization(id)
				if !match(tag) {
					return
				}
			}
			v.Entries = append(v.Entries, permissionRow{k, name, kind, rank})
		}
		if c.Slot == 2 || c.Slot == 6 {
			if search != "" {
				for id, name := range h.names {
					if match(name) || match(id) {
						k := pilotKey(id)
						var role int
						if book != nil {
							role = book.Entries[k]
						}
						add(k, role)
					}
				}
				if book != nil {
					for id := range h.Network.Charters {
						k := organizationKey(id)
						add(k, book.Entries[k])
					}
					for id := range h.Network.Alliances {
						k := organizationKey(id)
						add(k, book.Entries[k])
					}
				}
			}
		} else {
			for k, val := range book.Entries {
				add(k, val)
			}
		}
		slices.SortFunc(v.Entries, func(a, b permissionRow) int {
			if a.Rank != b.Rank {
				return cmp.Compare(b.Rank, a.Rank)
			}
			if a.Name != b.Name {
				return cmp.Compare(a.Name, b.Name)
			}
			return cmp.Compare(a.Key, b.Key)
		})
		v.Total = len(v.Entries)
		start, end := spanOf(v.Total, c.Value, true)
		v.Entries, v.From = v.Entries[start:end], start
	}
	return v
}
