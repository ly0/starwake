package sim

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode"
)

const (
	inboxLimit       = 64
	contactLimit     = 64
	legacySeats      = 80
	applicationLimit = 30
)

type dispatch struct {
	ID   int64  `json:"id"`
	From string `json:"from"`
	Name string `json:"name"`
	To   string `json:"to"`
	Text string `json:"text"`
	At   int64  `json:"at"`
	Read bool   `json:"read"`
}
type addressBook struct {
	Letters  []dispatch      `json:"letters,omitempty"`
	Contacts []string        `json:"contacts,omitempty"`
	Marks    map[string]int8 `json:"marks,omitempty"`
	Muted    []string        `json:"muted,omitempty"`
	Applied  int64           `json:"applied"`
	Last     int64           `json:"last"`
}
type identity struct {
	Alliance     string `json:"alliance,omitempty"`
	AllianceMark *int   `json:"allianceMark,omitempty"`
	ID           string `json:"id"`
	Name         string `json:"name"`
	Active       bool   `json:"active"`
	Location     int    `json:"location"`
	Orbit        int    `json:"orbit,omitempty"`
	Tag          string `json:"tag,omitempty"`
}
type banner struct {
	Projects [3]int
	ID       int64
	Tag      string
}
type society struct {
	Alliances map[int64]*alliance     `json:"alliances,omitempty"`
	Rosters   map[string]int64        `json:"rosters,omitempty"`
	Charters  map[int64]*charter      `json:"charters,omitempty"`
	Personal  map[string]*addressBook `json:"personal,omitempty"`
	Frontier  map[int]*territory      `json:"frontier,omitempty"`
}

func (s *society) prepare() {
	if s.Alliances == nil {
		s.Alliances = make(map[int64]*alliance)
	}
	if s.Rosters == nil {
		s.Rosters = make(map[string]int64)
	}
	if s.Charters == nil {
		s.Charters = make(map[int64]*charter)
	}
	if s.Personal == nil {
		s.Personal = make(map[string]*addressBook)
	}
	if s.Frontier == nil {
		s.Frontier = make(map[int]*territory)
	}
}
func (s *society) member(id string) *charter { return s.Charters[s.Rosters[id]] }
func (s *society) address(id string) *addressBook {
	if s.Personal[id] == nil {
		s.Personal[id] = &addressBook{}
	}
	return s.Personal[id]
}
func (s *society) muted(to, from string) bool {
	b := s.Personal[to]
	return b != nil && slices.Contains(b.Muted, from)
}

func (s *society) validate(known map[string]string) error {
	for id, b := range s.Personal {
		if known[id] == "" || b == nil || len(b.Letters) > inboxLimit || len(b.Contacts) > contactLimit || len(b.Muted) > contactLimit || len(b.Marks) > contactLimit {
			return errors.New("invalid address book")
		}
		if b.Applied != 0 {
			g := s.Charters[b.Applied]
			if g == nil || !slices.Contains(g.Applications, id) {
				return errors.New("invalid guild application")
			}
		}
		for _, list := range [][]string{b.Contacts, b.Muted} {
			for _, other := range list {
				if known[other] == "" {
					return errors.New("invalid contact")
				}
			}
		}
		for target, mark := range b.Marks {
			if target == id || known[target] == "" || mark < -2 || mark > 2 || mark == 0 {
				return errors.New("invalid private pilot mark")
			}
		}
		for _, d := range b.Letters {
			if d.To != id && d.From != id || known[d.From] == "" || known[d.To] == "" || d.ID <= 0 || letterBody(d.Text) == "" {
				return errors.New("invalid correspondence")
			}
		}
	}
	for id, ref := range s.Rosters {
		if known[id] == "" || s.Charters[ref] == nil || s.Charters[ref].Members[id] == 0 {
			return errors.New("invalid affiliation")
		}
	}
	for key, g := range s.Charters {
		if g == nil || g.ID != key || g.ID <= 0 || !validSector(g.Home) || g.Office < 0 || !validPort(g.officePort()) || g.officePort()%SectorCount != g.Home || !validSector(g.Rally) || !validTag(g.Tag) || clean(g.Name, 18) == "" ||
			g.Bank < 0 || g.Bank > maxBalance || !g.validEstablishment() || len(g.Applications) > applicationLimit || len(g.Records) > 40 {
			return errors.New("invalid guild charter")
		}
		directors := 0
		for id, rank := range g.Members {
			if s.Rosters[id] != key || rank < 1 || rank > 3 {
				return errors.New("invalid guild rank")
			}
			if rank == 3 {
				directors++
			}
		}
		if directors != 1 {
			return errors.New("invalid guild director")
		}
		for _, v := range g.Projects {
			if v < 0 || v > 3 {
				return errors.New("invalid guild project")
			}
		}
		for _, id := range g.Applications {
			if s.Personal[id] == nil || s.Personal[id].Applied != key {
				return errors.New("invalid guild applicant")
			}
		}
	}
	for i, f := range s.Frontier {
		if !validSector(i) || f == nil || f.Claimed < 0 || f.Claimed >= 1<<44 || f.Sector != i || f.Owner != 0 && s.Charters[f.Owner] == nil || f.Contender != 0 && s.Charters[f.Contender] == nil ||
			f.Control < 0 || f.Control > 100 || f.Owner == f.Contender && f.Owner != 0 {
			return errors.New("invalid orbital charter")
		}
	}
	return nil
}
func validTag(tag string) bool {
	if tag == "" || clean(tag, 5) != tag {
		return false
	}
	for _, c := range tag {
		if !unicode.IsLetter(c) && !unicode.IsDigit(c) {
			return false
		}
	}
	return true
}

func (w *World) identify(viewer, id string) identity {
	h := &w.hub
	r := identity{ID: id, Name: h.names[id], Location: -1}
	g := h.Network.member(id)
	if g != nil {
		r.Tag = g.Tag
		if a := h.Network.Alliances[g.Alliance]; a != nil {
			r.Alliance = a.Tag
		}
		if n, ok := h.Network.stance(h.Network.member(viewer), g); ok {
			r.AllianceMark = &n
		}
	}
	// A contact can share their location by adding the viewer to their list.
	if p := w.registry[id]; p != nil && !h.Network.muted(id, viewer) {
		r.Active = true
		if viewer == id || g != nil && g.Members[viewer] > 0 ||
			h.Network.Personal[id] != nil && slices.Contains(h.Network.Personal[id].Contacts, viewer) {
			r.Location = p.sector
			r.Orbit = p.reportedOrbit()
		}
	}
	return r
}
func (w *World) signal(id string) {
	if p := w.registry[id]; p != nil {
		p.updates.Add(1)
	}
}
func (w *World) label(p *pilot) {
	g := w.hub.Network.member(p.ID)
	if g == nil {
		p.insignia.Store(nil)
	} else {
		p.insignia.Store(&banner{g.Projects, g.ID, g.Tag})
	}
}

func (p *pilot) guild() int64 {
	if b := p.insignia.Load(); b != nil {
		return b.ID
	}
	return 0
}

// Team chat and the local channel use the same mute rules as private mail.
func (w *World) Audience(id string, guild bool) []string {
	ids, _ := w.Channel(id, guild)
	return ids
}

// The speaker's realm is sampled under the same membership lock as the
// channel audience. A delayed packet cannot enroll a speaker in a new room.
func (w *World) Channel(id string, guild bool) ([]string, int) {
	if guild {
		return w.ChatRoom(id, "union")
	}
	return w.ChatRoom(id, "chat")
}
func (w *World) ChatRoom(id, room string) ([]string, int) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return nil, 0
	}
	w.hub.Lock()
	defer w.hub.Unlock()
	s := &w.hub.Network
	var ids []string
	if room == "coalition" {
		w.settleAlliances(w.now())
		if g := s.member(id); g != nil && g.Alliance != 0 {
			for other := range w.registry {
				if cg := s.member(other); cg != nil && cg.Alliance == g.Alliance && !s.muted(other, id) {
					ids = append(ids, other)
				}
			}
		}
	} else if room == "union" {
		if g := s.member(id); g != nil {
			for other := range g.Members {
				if w.registry[other] != nil && !s.muted(other, id) {
					ids = append(ids, other)
				}
			}
		}
	} else if room == "chat" {
		w.sectors[p.sector].eachPilot(func(u *pilot) {
			if p.grid.connected(u.grid) && !s.muted(u.ID, id) {
				ids = append(ids, u.ID)
			}
		})
	}
	return ids, p.grid.realm()
}
func (w *World) Audible(to, from string) bool {
	w.hub.Lock()
	defer w.hub.Unlock()
	return !w.hub.Network.muted(to, from)
}

func (b *addressBook) put(d dispatch) {
	if len(b.Letters) == inboxLimit {
		b.Letters = slices.Delete(b.Letters, 0, 1)
	}
	b.Letters = append(b.Letters, d)
}

// Preserve internal line breaks while applying the same printable-text
// and code point budget used for names and announcements.
func letterBody(s string) string {
	s = strings.TrimSpace(strings.ReplaceAll(s, "\r\n", "\n"))
	if clean(strings.ReplaceAll(s, "\n", " "), 240) == "" {
		return ""
	}
	return s
}
func (z *sector) contact(p *pilot, c Command, now int64) {
	w := z.world
	h := &w.hub
	s := &h.Network
	b := s.address(p.ID)
	if c.Mode == "read" || c.Mode == "delete" {
		for i := range b.Letters {
			if b.Letters[i].ID != c.Ref {
				continue
			}
			if c.Mode == "read" {
				b.Letters[i].Read = true
			} else {
				b.Letters = slices.Delete(b.Letters, i, i+1)
			}
			w.signal(p.ID)
			return
		}
		return
	}
	other := c.Target
	if other == p.ID || h.names[other] == "" {
		p.notice("查无对应的其他舰长")
		return
	}
	switch c.Mode {
	case "mark":
		// Only the owner receives the address book. Marking someone never
		// follows, mutes, messages, identifies our location or grants rights.
		// Zero removes the entry. Ref is the previous mark offset by three,
		// so an omitted or stale value cannot overwrite the current mark.
		old := b.Marks[other]
		if c.Item < -2 || c.Item > 2 || c.Ref != int64(old)+3 {
			p.notice("私人标记已变化或无法识别，请刷新通讯录后重试")
			return
		}
		if int(old) == c.Item {
			return
		}
		if c.Item == 0 {
			delete(b.Marks, other)
			p.notice("已清除私人标记")
		} else {
			if old == 0 && len(b.Marks) >= contactLimit {
				p.notice("私人标记已满，请先清除一项")
				return
			}
			if b.Marks == nil {
				b.Marks = make(map[string]int8)
			}
			b.Marks[other] = int8(c.Item)
			p.notice("私人标记已保存 · 不改变交战许可")
		}
	case "mail":
		text := letterBody(c.Note)
		if text == "" || now-b.Last < 3 {
			p.notice("请输入 1–240 字，每 3 秒可发送一封")
			return
		}
		if s.muted(other, p.ID) || s.muted(p.ID, other) {
			p.notice("当前无法投递")
			return
		}
		d := dispatch{h.next(), p.ID, p.ship.Name, other, text, now, false}
		s.address(other).put(d)
		d.Read = true
		b.put(d)
		b.Last = now
		w.signal(other)
		p.notice("信件已存入对方邮箱")
	case "follow", "unfollow", "mute", "unmute":
		list := &b.Contacts
		if c.Mode == "mute" || c.Mode == "unmute" {
			list = &b.Muted
		}
		i := slices.Index(*list, other)
		if c.Mode == "mute" || c.Mode == "follow" {
			if i >= 0 {
				return
			}
			if len(*list) >= contactLimit {
				p.notice("名单已满")
				return
			}
			*list = append(*list, other)
		} else if i >= 0 {
			*list = slices.Delete(*list, i, i+1)
		}
		p.notice("通讯录已更新")
	default:
		return
	}
	w.signal(p.ID)
}

func (z *sector) networkCommand(p *pilot, c Command, now int64) bool {
	if c.Op != "contact" && c.Op != "guild" && c.Op != "claimZone" && c.Op != "alliance" && c.Op != "access" {
		return false
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	z.world.settleAlliances(now)
	switch c.Op {
	case "access":
		p.notice(z.world.editPermissions(p, c, now))
	case "alliance":
		z.assembly(p, c, now)
	case "contact":
		z.contact(p, c, now)
	case "guild":
		z.corporate(p, c, now)
	case "claimZone":
		z.claimZone(p, c, now)
	}
	return true
}

func (z *sector) networkDetails(p *pilot, c Command, now int64) json.RawMessage {
	w := z.world
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	w.settleAlliances(now)
	s := &h.Network
	b := s.Personal[p.ID]
	if b == nil {
		b = &addressBook{}
	}
	g := s.member(p.ID)
	search := strings.ToLower(clean(c.Note, 30))
	var people []identity
	if search != "" {
		if h.names[c.Note] != "" {
			people = append(people, w.identify(p.ID, c.Note))
		} else {
			for id, name := range h.names {
				if strings.Contains(strings.ToLower(name), search) || strings.HasPrefix(id, search) {
					people = append(people, w.identify(p.ID, id))
					if len(people) == 16 {
						break
					}
				}
			}
		}
	}
	lookup := make(map[string]identity)
	include := func(id string) {
		if _, ok := lookup[id]; !ok {
			lookup[id] = w.identify(p.ID, id)
		}
	}
	for _, v := range b.Letters {
		include(v.From)
		include(v.To)
	}
	for _, id := range b.Contacts {
		include(id)
	}
	for _, id := range b.Muted {
		include(id)
	}
	for id := range b.Marks {
		include(id)
	}
	type listing struct {
		ID      int64  `json:"id"`
		Name    string `json:"name"`
		Tag     string `json:"tag"`
		About   string `json:"about"`
		Members int    `json:"members"`
		Points  int    `json:"points"`
		Home    int    `json:"home"`
		Owns    int    `json:"owns"`
		Seats   int    `json:"seats"`
	}
	var list []listing
	owns := make(map[int64]int)
	var sites []territory
	for _, f := range s.Frontier {
		if f.Owner != 0 {
			owns[f.Owner]++
		}
		if f.Contender != 0 || g != nil && g.ID == f.Owner {
			sites = append(sites, *f)
		}
	}
	for _, u := range s.Charters {
		if search != "" && !strings.Contains(strings.ToLower(fmt.Sprint(u.Name, " ", u.Tag)), search) && b.Applied != u.ID {
			continue
		}
		list = append(list, listing{u.ID, u.Name, u.Tag, u.About, len(u.Members), u.Points, u.Home, owns[u.ID], u.capacity()})
	}
	slices.SortFunc(list, func(a, b listing) int {
		if a.Points == b.Points {
			return cmp.Compare(a.ID, b.ID)
		}
		return cmp.Compare(b.Points, a.Points)
	})
	slices.SortFunc(sites, func(a, b territory) int { return cmp.Compare(b.Until, a.Until) })
	roll, visible := w.guildRoll(p, g, c, include)
	diplomacy := w.treatyView(p, g, c, now)
	start, end := spanOf(len(list), c.Value, c.Origin == directorySearch)
	data, _ := json.Marshal(map[string]any{
		"type": "social", "rev": p.updates.Load(), "time": now, "guild": visible, "book": b, "lookup": lookup, "directory": list[start:end],
		"roll": roll, "count": len(list), "offset": start, "origin": c.Origin,
		"treaty":  diplomacy,
		"permits": h.permissionsView(p, g, c),
		"people":  people, "sites": sites[:min(64, len(sites))], "query": c.Note,
		"premises": h.corporateAssets(g, p.ID, now),
	})
	return data
}
