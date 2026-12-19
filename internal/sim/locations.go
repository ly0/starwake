package sim

import (
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"strings"
)

// The 32 cockpit favourites are a separate quick bar. Large location
// folders live only in the private map service, not in player snapshots or
// public scene frames. Published folders and per-reader connection maps
// are immutable; checkpoints can safely retain their pointers.
const (
	maxFolders     = 30
	maxConnections = 30
	privateLimit   = 3000
	sharedLimit    = 500
	onlinePrivate  = 5
	onlineShared   = 3
	sharedDelay    = 120
	locationPage   = 36

	viewMarks   = 1
	addMarks    = 2
	manageMarks = 3
	adminMarks  = 4
)

type locationRequest struct {
	Seq      uint32 `json:"seq,omitempty"`
	Folder   int64  `json:"folder,omitempty"`
	Revision int64  `json:"revision,omitempty"`
	From     int64  `json:"from,omitempty"`
	Ref      int64  `json:"ref,omitempty"`
	Group    int64  `json:"group,omitempty"`
	TTL      int    `json:"ttl,omitempty"`
	Level    int    `json:"level,omitempty"`
	Owner    string `json:"owner,omitempty"`
	Name     string `json:"name,omitempty"`
	Memo     string `json:"memo,omitempty"`
	Shared   bool   `json:"shared,omitempty"`
	Guild    bool   `json:"guild,omitempty"`
	Query    string `json:"query,omitempty"`
	Page     int    `json:"page,omitempty"`
	Local    bool   `json:"local,omitempty"`
	Sub      int64  `json:"sub,omitempty"`
}
type locationBook struct {
	ID       int64           `json:"id"`
	Rev      int64           `json:"rev"`
	Name     string          `json:"name"`
	Owner    string          `json:"owner"`
	Shared   bool            `json:"shared,omitempty"`
	People   map[string]int  `json:"people,omitempty"`
	Charters map[int64]int   `json:"charters,omitempty"`
	Groups   []locationGroup `json:"groups,omitempty"`
	Default  int             `json:"default,omitempty"`
	Entries  []locationEntry `json:"entries,omitempty"`
}
type locationGroup struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	Default int    `json:"default,omitempty"`
}
type locationEntry struct {
	Ref         int64    `json:"ref"`
	Group       int64    `json:"group,omitempty"`
	Point       bookmark `json:"point"`
	Author      string   `json:"author"`
	Description string   `json:"description,omitempty"`
	At          int64    `json:"at"`
	Until       int64    `json:"until,omitempty"`
}

func (v locationEntry) current(now int64) bool { return v.Until == 0 || v.Until > now }
func (b *locationBook) limit() int {
	if b.Shared {
		return sharedLimit
	}
	return privateLimit
}
func (b *locationBook) branch(group int64) int {
	return slices.IndexFunc(b.Groups, func(v locationGroup) bool { return v.ID == group })
}
func (b *locationBook) entry(ref, now int64) int {
	if b == nil || ref <= 0 {
		return -1
	}
	return slices.IndexFunc(b.Entries, func(v locationEntry) bool { return v.Ref == ref && v.current(now) })
}
func (h *clearingHouse) level(b *locationBook, id string) int {
	if b == nil {
		return 0
	}
	if b.Owner == id {
		return adminMarks
	}
	if !b.Shared || h.Network.muted(b.Owner, id) || h.Network.muted(id, b.Owner) {
		return 0
	}
	return max(b.People[id], b.Charters[h.Network.Rosters[id]])
}
func (h *clearingHouse) tally(id string) (created, linked, personal, group int) {
	for key, live := range h.Readers[id] {
		b := h.Folders[key]
		if b == nil {
			continue
		}
		if id == b.Owner {
			created++
		}
		if b.Shared {
			linked++
			if live {
				group++
			}
		} else if live {
			personal++
		}
	}
	return
}
func (h *clearingHouse) connection(id string, ref int64, link, online bool) {
	if h.Readers == nil {
		h.Readers = map[string]map[int64]bool{}
	}
	li := maps.Clone(h.Readers[id])
	if link {
		if li == nil {
			li = map[int64]bool{}
		}
		li[ref] = online
	} else {
		delete(li, ref)
	}
	if len(li) > 0 {
		h.Readers[id] = li
	} else {
		delete(h.Readers, id)
	}
}
func validTerm(n int) bool { return n == 0 || n == 3*3600 || n == 2*86400 }
func pinValid(m bookmark) bool {
	return m.Name != "" && clean(m.Name, 36) == m.Name && validPosition(m.ID, m.Orbit) && farKind(m.Orbit) != abyss && fitsChart(m.ID, m.Orbit, m.X, m.Y, m.Z)
}
func (l *ledger) validFolders(known map[string]string) error {
	bad := errors.New("航标库记录异常")
	ids := map[int64]bool{}
	remember := func(n int64) bool {
		if n < 1 || n > l.Serial || ids[n] {
			return false
		}
		ids[n] = true
		return true
	}
	for id, b := range l.Folders {
		if b == nil || !remember(id) || id != b.ID || b.Rev < 1 || b.Rev > 1<<52 || b.Name == "" || clean(b.Name, 32) != b.Name || known[b.Owner] == "" || !validTerm(b.Default) || len(b.Groups) > 128 || len(b.Entries) > b.limit() {
			return bad
		}
		if _, ok := l.Readers[b.Owner][id]; !ok {
			return bad
		}
		if (!b.Shared && len(b.People)+len(b.Charters) > 0) || len(b.People)+len(b.Charters) > 512 {
			return bad
		}
		for pilot, k := range b.People {
			if known[pilot] == "" || pilot == b.Owner || k < 1 || k > adminMarks {
				return bad
			}
		}
		// A disbanded corporation never reuses its global ID.
		for corp, k := range b.Charters {
			if corp <= 0 || corp > l.Serial || k < 1 || k > adminMarks {
				return bad
			}
		}
		for _, g := range b.Groups {
			if !remember(g.ID) || !validTerm(g.Default) || g.Name == "" || clean(g.Name, 32) != g.Name {
				return bad
			}
		}
		for _, v := range b.Entries {
			if !remember(v.Ref) || !pinValid(v.Point) || known[v.Author] == "" || v.At <= 0 || v.At > 1<<52 || v.Until != 0 && (!validTerm(int(v.Until-v.At)) || v.Until <= v.At) || v.Group != 0 && b.branch(v.Group) < 0 || clean(v.Description, 96) != v.Description {
				return bad
			}
		}
	}
	for id, li := range l.Readers {
		if known[id] == "" || len(li) > maxFolders+maxConnections {
			return bad
		}
		for k := range li {
			if b := l.Folders[k]; b == nil || !b.Shared && b.Owner != id {
				return bad
			}
		}
		n, m, p, g := (&clearingHouse{ledger: *l}).tally(id)
		if n > maxFolders || m > maxConnections || p > onlinePrivate || g > onlineShared {
			return bad
		}
	}
	return nil
}

func (h *clearingHouse) reviseLocation(p *pilot, c Command, r *locationRequest, now int64) string {
	if r == nil || h.Serial > 1<<52-16 {
		return "航标服务暂不可用"
	}
	name := clean(r.Name, 32)
	id := p.ID
	b := h.Folders[r.Folder]
	n, links, private, shared := h.tally(id)
	live, linked := h.Readers[id][r.Folder]
	if c.Mode == "create" {
		if n >= maxFolders || r.Shared && links >= maxConnections {
			return "最多创建 30 个文件夹、连接 30 个共享文件夹"
		}
		if name == "" || !validTerm(r.TTL) {
			return "请输入文件夹名称，最多 32 字"
		}
		if h.Folders == nil {
			h.Folders = map[int64]*locationBook{}
		}
		b = &locationBook{ID: h.next(), Rev: 1, Owner: id, Name: name, Shared: r.Shared, Default: r.TTL}
		h.Folders[b.ID] = b
		h.connection(id, b.ID, true, b.Shared && shared < onlineShared || !b.Shared && private < onlinePrivate)
		r.Folder = b.ID
		return ""
	}
	if c.Mode == "disconnect" && linked && b != nil && b.Owner != id {
		h.connection(id, b.ID, false, false)
		r.Folder = 0
		return ""
	}
	if c.Mode == "offline" && linked {
		h.connection(id, b.ID, true, false)
		return ""
	}
	level := h.level(b, id)
	if level == 0 {
		return "文件夹不存在或没有访问权限"
	}
	switch c.Mode {
	case "connect":
		if linked || !b.Shared || links >= maxConnections {
			return "已连接或达到共享连接上限"
		}
		h.connection(id, b.ID, true, shared < onlineShared)
		return ""
	case "online":
		if !linked {
			return "请先连接文件夹"
		}
		if !live && (b.Shared && shared >= onlineShared || !b.Shared && private >= onlinePrivate) {
			return "最多同时启用 5 个个人和 3 个共享文件夹"
		}
		h.connection(id, b.ID, true, true)
		return ""
	}
	if !linked || r.Revision != b.Rev || b.Rev >= 1<<52-1 {
		return "航标库已变动，请刷新重试"
	}
	if level < addMarks {
		return "当前权限仅限查看与跃迁"
	}
	x := *b
	x.Rev++
	if c.Mode == "rename" || c.Mode == "delete" || c.Mode == "grant" {
		if level < adminMarks {
			return "需要管理员权限"
		}
		switch c.Mode {
		case "rename":
			if name == "" {
				return "请输入有效的文件夹名称"
			}
			x.Name = name
		case "delete":
			if r.Name != b.Name {
				return "请重新确认要删除的文件夹"
			}
			for pilot, li := range h.Readers {
				if _, ok := li[b.ID]; ok {
					h.connection(pilot, b.ID, false, false)
				}
			}
			delete(h.Folders, b.ID)
			r.Folder = 0
			return ""
		case "grant":
			if !b.Shared || r.Level < 0 || r.Level > adminMarks {
				return "权限设置不适用"
			}
			if r.Guild {
				g := r.Ref
				if r.Level > 0 && (g <= 0 || h.Network.Charters[g] == nil) {
					return "未找到军团"
				}
				x.Charters = maps.Clone(b.Charters)
				if r.Level == 0 {
					delete(x.Charters, g)
				} else {
					if x.Charters == nil {
						x.Charters = map[int64]int{}
					}
					x.Charters[g] = r.Level
				}
			} else {
				target := r.Owner
				if target == b.Owner || h.names[target] == "" || r.Level != 0 && (h.Network.muted(target, id) || h.Network.muted(id, target)) {
					return "请填写其他飞行员的有效编号"
				}
				x.People = maps.Clone(b.People)
				if r.Level == 0 {
					delete(x.People, target)
				} else {
					if x.People == nil {
						x.People = map[string]int{}
					}
					x.People[target] = r.Level
				}
			}
			if len(x.Charters)+len(x.People) > 512 {
				return "访问清单已满"
			}
		}
		h.Folders[b.ID] = &x
		return ""
	}
	if !live {
		return "请先启用文件夹"
	}
	if !validTerm(r.TTL) {
		return "可选 3 小时、2 天或永久"
	}
	x.Groups = slices.Clone(b.Groups)
	x.Entries = slices.DeleteFunc(slices.Clone(b.Entries), func(e locationEntry) bool { return !e.current(now) })
	group := x.branch(r.Group)
	if r.Group != 0 && group < 0 {
		return "子文件夹已移除"
	}
	switch c.Mode {
	case "section", "relabel", "flatten":
		if level < manageMarks {
			return "需要管理权限"
		}
		if c.Mode == "section" {
			if r.Group != 0 || name == "" || len(x.Groups) >= 128 {
				return "只能在根目录下新建有效子文件夹"
			}
			x.Groups = append(x.Groups, locationGroup{h.next(), name, r.TTL})
		} else if group < 0 {
			return "请选择子文件夹"
		} else if c.Mode == "relabel" {
			if name == "" {
				return "文件夹名称无效"
			}
			x.Groups[group].Name = name
		} else {
			for j := range x.Entries {
				if x.Entries[j].Group == r.Group {
					x.Entries[j].Group = 0
				}
			}
			x.Groups = slices.Delete(x.Groups, group, group+1)
		}
	case "edit", "remove", "keep":
		j := x.entry(r.Ref, now)
		if j < 0 {
			return "航标不存在或已过期"
		}
		v := &x.Entries[j]
		if v.Author != id && level < manageMarks {
			return "只能编辑自己保存的航标"
		}
		if c.Mode == "remove" {
			x.Entries = slices.Delete(x.Entries, j, j+1)
		} else if c.Mode == "keep" {
			v.Until = 0
		} else {
			if name == "" || clean(r.Memo, 96) != r.Memo {
				return "名称或说明无效"
			}
			v.Point.Name, v.Description, v.Group = name, r.Memo, r.Group
		}
	case "here", "favourite", "copy", "wreck":
		if len(x.Entries) >= b.limit() {
			return "此文件夹已满"
		}
		v := locationEntry{Group: r.Group, Author: id, At: now, Description: clean(r.Memo, 96)}
		if r.TTL != 0 {
			v.Until = now + int64(r.TTL)
		}
		switch c.Mode {
		case "here":
			if p.sector+1 != c.Origin || p.grid.info.Orbit != c.Item || p.crossing() || p.Action == "slip" || p.Docked {
				return "请在航区内保存本舰当前坐标"
			}
			v.Point = bookmark{p.grid.info.Orbit, p.sector, name, p.ship.X, p.ship.Y, p.ship.Z}
		case "wreck":
			if p.sector+1 != c.Origin || p.grid.info.Orbit != c.Item || p.crossing() || p.Action == "slip" || p.Docked {
				return "请在残骸或货柜所在航区内保存位置"
			}
			// A location is a fixed point. Never use the pilot's position
			// or coordinates supplied by a client for an object bookmark.
			s := p.grid.find(c.Target)
			if _, _, ok := p.grid.recoveryRecord(h, s, now); !ok {
				return "残骸或货柜已消失，请重新选择"
			}
			v.Point = bookmark{p.grid.info.Orbit, p.sector, name, s.X, s.Y, s.Z}
		case "favourite":
			q := p.matchMark(c)
			if q == nil {
				return "快捷航标已变更"
			}
			v.Point = *q
		case "copy":
			src := h.Folders[r.From]
			j := src.entry(r.Ref, now)
			if j < 0 || !h.Readers[id][r.From] || h.level(src, id) < addMarks {
				return "来源已过期、未启用或无复制权限"
			}
			item := src.Entries[j]
			if src.Shared && item.At+sharedDelay > now {
				return "共享航标尚未完成同步"
			}
			v.Point = item.Point
			if r.Memo == "" {
				v.Description = item.Description
			}
		}
		if name != "" {
			v.Point.Name = name
		}
		if !pinValid(v.Point) || r.Name != "" && name == "" || r.Memo != "" && v.Description == "" {
			return "此处无法保存或名称、说明无效"
		}
		if group >= 0 {
			x.Groups[group].Default = r.TTL
		} else {
			x.Default = r.TTL
		}
		v.Ref = h.next()
		x.Entries = append(x.Entries, v)
		r.Ref = v.Ref
	default:
		return "未知航标操作"
	}
	h.Folders[b.ID] = &x
	return ""
}

type folderCard struct {
	ID     int64  `json:"id"`
	Rev    int64  `json:"rev"`
	Owner  string `json:"owner,omitempty"`
	Name   string `json:"name,omitempty"`
	Shared bool   `json:"shared,omitempty"`
	Live   bool   `json:"live"`
	Level  int    `json:"level"`
	Count  int    `json:"count"`
	Local  int    `json:"local"`
}
type readerGrant struct {
	Name  string `json:"name"`
	User  string `json:"user,omitempty"`
	Guild int64  `json:"guild,omitempty"`
	Level int    `json:"level"`
}
type pinLedger struct {
	Reset     bool              `json:"reset,omitempty"`
	Type      string            `json:"type"`
	Seq       uint32            `json:"seq,omitempty"`
	Time      int64             `json:"time"`
	Selected  int64             `json:"selected"`
	Last      int64             `json:"last,omitempty"`
	Done      string            `json:"done,omitempty"`
	Problem   string            `json:"problem,omitempty"`
	Folders   []folderCard      `json:"folders,omitempty"`
	Sections  []locationGroup   `json:"sections,omitempty"`
	Guild     int64             `json:"guild,omitempty"`
	Granted   []readerGrant     `json:"granted,omitempty"`
	Personal  int               `json:"personal"`
	Shared    int               `json:"shared"`
	Owned     int               `json:"owned"`
	Linked    int               `json:"linked"`
	Default   int               `json:"default"`
	Entries   []locationEntry   `json:"entries,omitempty"`
	CallSigns map[string]string `json:"calls,omitempty"`
	Page      int               `json:"page"`
	Pages     int               `json:"pages"`
	Total     int               `json:"total"`
}

func (h *clearingHouse) folderView(p *pilot, r locationRequest, now int64) pinLedger {
	who := p.ID
	q := pinLedger{Type: "locations", Seq: r.Seq, Time: now, Selected: r.Folder, Guild: h.Network.Rosters[who], CallSigns: map[string]string{}}
	q.Owned, q.Linked, q.Personal, q.Shared = h.tally(who)
	local := p.grid.realm()
	for id, live := range h.Readers[who] {
		b := h.Folders[id]
		v := folderCard{ID: id, Live: live, Shared: b.Shared, Level: h.level(b, who)}
		if v.Level > 0 {
			v.Rev, v.Name, v.Owner = b.Rev, b.Name, b.Owner
			q.CallSigns[b.Owner] = h.names[b.Owner]
			for _, e := range b.Entries {
				if e.current(now) {
					v.Count++
					if realmOf(e.Point.ID, e.Point.Orbit) == local {
						v.Local++
					}
				}
			}
		}
		q.Folders = append(q.Folders, v)
	}
	slices.SortFunc(q.Folders, func(a, b folderCard) int { return int(a.ID - b.ID) })
	i := slices.IndexFunc(q.Folders, func(f folderCard) bool { return f.ID == r.Folder })
	if i < 0 && len(q.Folders) > 0 {
		i = 0
		q.Selected = q.Folders[i].ID
	}
	if i < 0 || q.Folders[i].Level == 0 {
		return q
	}
	b := h.Folders[q.Selected]
	q.Default = b.Default
	q.Sections = b.Groups
	if q.Folders[i].Level >= adminMarks {
		for id, n := range b.People {
			q.Granted = append(q.Granted, readerGrant{User: id, Name: h.names[id], Level: n})
		}
		for id, n := range b.Charters {
			name := "已解散军团"
			if g := h.Network.Charters[id]; g != nil {
				name = g.Name
			}
			q.Granted = append(q.Granted, readerGrant{Guild: id, Name: name, Level: n})
		}
		slices.SortFunc(q.Granted, func(a, b readerGrant) int {
			if a.Guild != b.Guild {
				return int(a.Guild - b.Guild)
			}
			return strings.Compare(a.User, b.User)
		})
	}
	if !q.Folders[i].Live {
		return q
	}
	search := strings.ToLower(clean(r.Query, 64))
	matches := []int{}
	for j := len(b.Entries) - 1; j >= 0; j-- {
		x := &b.Entries[j]
		if !x.current(now) || r.Sub != 0 && x.Group != r.Sub {
			continue
		}
		realm := realmOf(x.Point.ID, x.Point.Orbit)
		if r.Local && realm != local {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(x.Point.Name+" "+x.Description+" "+h.names[x.Author]+" "+realmName(realm)), search) {
			continue
		}
		matches = append(matches, j)
	}
	q.Total = len(matches)
	q.Pages = max(1, (q.Total+locationPage-1)/locationPage)
	q.Page = clamp(r.Page, 0, q.Pages-1)
	start := q.Page * locationPage
	for _, j := range matches[start:min(q.Total, start+locationPage)] {
		v := b.Entries[j]
		q.Entries = append(q.Entries, v)
		q.CallSigns[v.Author] = h.names[v.Author]
	}
	return q
}
func (z *sector) locations(p *pilot, c Command, now int64, change bool) []byte {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	r := locationRequest{}
	if c.Pins != nil {
		r = *c.Pins
	}
	issue, done := "", ""
	if change {
		issue = h.reviseLocation(p, c, &r, now)
		if issue == "" {
			done = c.Mode
		}
	}
	// Deliver the mutation receipt together with the first unfiltered page.
	// A second read could otherwise overtake the visible acknowledgement
	// and briefly hide a newly saved or copied point behind old filters.
	reset := false
	switch done {
	case "create", "connect", "disconnect", "delete", "flatten", "here", "favourite", "copy", "wreck":
		r.Query, r.Sub, r.Local, r.Page = "", 0, false, 0
		reset = true
	}
	v := h.folderView(p, r, now)
	v.Done, v.Problem, v.Reset = done, issue, reset
	if done == "here" || done == "favourite" || done == "copy" || done == "wreck" {
		v.Last = r.Ref
	}
	raw, _ := json.Marshal(v)
	return raw
}

// Resolve access at the command, independently of what the reader last saw
// on screen. Neither an old link nor an echoed vector grants navigation.
func (p *pilot) flightMark(c Command) *bookmark {
	if c.Pins == nil {
		return p.matchMark(c)
	}
	if p.grid == nil {
		return nil
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	r := c.Pins
	b := h.Folders[r.Folder]
	if !h.Readers[p.ID][r.Folder] || h.level(b, p.ID) < viewMarks {
		return nil
	}
	now := p.grid.world.now()
	j := b.entry(r.Ref, now)
	if j < 0 {
		return nil
	}
	e := b.Entries[j]
	if b.Shared && now < e.At+sharedDelay {
		return nil
	}
	v := e.Point
	if v.Orbit != c.Slot || v.ID+1 != c.Origin || v.Name != c.Note || v.X != c.X || v.Y != c.Y || v.Z != c.Z {
		return nil
	}
	return &v
}

type localReference struct {
	Folder int64  `json:"folder"`
	Title  string `json:"title"`
	Shared bool   `json:"shared,omitempty"`
	locationEntry
}
type localResponse struct {
	Type  string           `json:"type"`
	Time  int64            `json:"time"`
	Realm int              `json:"realm"`
	Marks []localReference `json:"marks,omitempty"`
	Total int              `json:"total"`
}

// Right-click shortcuts use current-system pins across all active folders.
// Bound the response independently of the pilots' total directory size.
func (z *sector) shortList(p *pilot, now int64) localResponse {
	q := localResponse{Type: "shortList", Time: now, Realm: z.realm()}
	if farKind(z.info.Orbit) == abyss {
		return q
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	const displayMax = 48
	for id, live := range h.Readers[p.ID] {
		b := h.Folders[id]
		if !live || h.level(b, p.ID) < viewMarks {
			continue
		}
		for i := len(b.Entries) - 1; i >= 0; i-- {
			e := b.Entries[i]
			if !e.current(now) || b.Shared && e.At+sharedDelay > now || realmOf(e.Point.ID, e.Point.Orbit) != q.Realm {
				continue
			}
			q.Total++
			if len(q.Marks) == displayMax && q.Marks[displayMax-1].Ref > e.Ref {
				continue
			}
			n, _ := slices.BinarySearchFunc(q.Marks, e.Ref, func(a localReference, b int64) int { return int(b - a.Ref) })
			q.Marks = slices.Insert(q.Marks, n, localReference{b.ID, b.Name, b.Shared, e})
			if len(q.Marks) > displayMax {
				q.Marks = q.Marks[:displayMax]
			}
		}
	}
	return q
}
