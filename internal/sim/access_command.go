package sim

import (
	"fmt"
	"strings"
)

// Called with the same world ledger lock as applications, departures and
// settlement. Editing a list is a personal power. Editing a profile or
// assigning facilities requires a current officer of the owning corporation.
func (w *World) editPermissions(p *pilot, c Command, now int64) string {
	h := &w.hub
	v := &h.Permits
	g := h.Network.member(p.ID)
	me := pilotKey(p.ID)
	defer w.signal(p.ID)
	if v.Lists == nil {
		v.Lists = map[int64]*accessList{}
	}
	if v.Profiles == nil {
		v.Profiles = map[int64]*facilityProfile{}
	}
	validName := func(list bool) string {
		name := clean(c.Note, 36)
		if name == "" {
			return ""
		}
		if list {
			for _, l := range v.Lists {
				if l.Entries[me] >= accessManager && strings.EqualFold(l.Name, name) {
					return ""
				}
			}
		} else {
			for _, f := range v.Profiles {
				if f.Corporation == g.ID && strings.EqualFold(f.Name, name) {
					return ""
				}
			}
		}
		return name
	}
	if c.Mode == "createList" {
		name := validName(true)
		if name == "" {
			return "名单名称为空、重复或超过 36 字"
		}
		if v.supervised(p.ID) >= profileLimit {
			return "每位驾驶员最多管理 64 张名单"
		}
		l := &accessList{accessRecord: accessRecord{ID: h.next(), Name: name}, Entries: map[string]int{me: accessAdmin}}
		l.record(now, p.ID, "创建访问名单")
		v.Lists[l.ID] = l
		return "已创建访问名单 · " + name
	}
	if strings.HasPrefix(c.Mode, "list") {
		l := v.Lists[c.Ref]
		if l == nil || l.Entries[me] < accessManager {
			return "没有名单管理权限"
		}
		if c.RunID != l.Revision {
			return "访问名单已变动，请重新核对"
		}
		admin := l.Entries[me] == accessAdmin
		var result string
		switch c.Mode {
		case "listRole":
			label, kind := h.Network.subjectLabel(c.Target, h.names)
			role := c.Slot
			old := l.Entries[c.Target]
			if label == "" || role == old || role != 0 && !validAccessRole(c.Target, role) {
				return "名单对象或身份无效，或未发生变化"
			}
			if !admin && (old >= accessManager || role >= accessManager) {
				return "名单主管只能管理普通成员和屏蔽条目"
			}
			if old == accessAdmin && role != accessAdmin {
				other := false
				for k, x := range l.Entries {
					if k != c.Target && x == accessAdmin {
						other = true
						break
					}
				}
				if !other {
					return "请先指定另一位管理员"
				}
			}
			if old == 0 && len(l.Entries) >= listLimit {
				return "访问名单已满"
			}
			if id, ok := strings.CutPrefix(c.Target, "p/"); ok {
				if role >= accessManager && old < accessManager && v.supervised(id) >= profileLimit {
					return "该驾驶员管理的名单已达上限"
				}
				w.signal(id)
			}
			if role == 0 {
				delete(l.Entries, c.Target)
			} else {
				l.Entries[c.Target] = role
			}
			result = kind + " · " + label + " · " + map[int]string{-1: "屏蔽", 0: "移除", 1: "成员", 2: "主管", 3: "管理员"}[role]
		case "listName", "listAbout", "listDelete":
			if !admin {
				return "该操作需要名单管理员权限"
			}
			if c.Mode == "listDelete" {
				if v.references(l.ID) > 0 {
					return "仍有建筑配置在使用这张名单"
				}
				w.notifyList(l)
				delete(v.Lists, l.ID)
				return "名单已删除"
			}
			if c.Mode == "listName" {
				name := validName(true)
				if name == "" {
					return "名称重复或无效"
				}
				result = l.Name + " 更名为 " + name
				l.Name = name
			} else {
				x := clean(c.Note, 180)
				if x == "" && c.Note != "" {
					return "说明限 180 字"
				}
				l.About = x
				result = "更新名单说明"
			}
		default:
			return "未识别的名单操作"
		}
		l.record(now, p.ID, result)
		w.notifyList(l)
		return result
	}
	if g == nil || g.ID != c.Trade || g.Members[p.ID] < 2 {
		return "请由本军团团长或执行官管理配置"
	}
	if c.Mode == "createProfile" || c.Mode == "copyProfile" {
		name := validName(false)
		if name == "" {
			return "配置名称为空、重复或超过 36 字"
		}
		n := 0
		for _, f := range v.Profiles {
			if f.Corporation == g.ID {
				n++
			}
		}
		if n >= profileLimit {
			return "本团的建筑配置已满"
		}
		rules := map[string]map[int64]int{}
		about := ""
		if c.Mode == "copyProfile" {
			from := v.Profiles[c.Ref]
			if from == nil || from.Corporation != g.ID || c.RunID != from.Revision {
				return "来源配置已更新或不可用"
			}
			for k, x := range from.Services {
				rules[k] = make(map[int64]int, len(x))
				for id, rate := range x {
					rules[k][id] = rate
				}
			}
			about = from.About
		} else if c.Slot == 1 {
			for _, row := range permitServices {
				if row.Key == gunneryAccess {
					continue
				}
				rules[row.Key] = map[int64]int{0: 0}
			}
		} else if c.Slot != 0 {
			return "请选择空白或本团配置"
		}
		f := &facilityProfile{accessRecord: accessRecord{ID: h.next(), Name: name, About: about}, Corporation: g.ID, Services: rules}
		f.record(now, p.ID, "创建建筑配置")
		v.Profiles[f.ID] = f
		w.bulletin(g)
		return "已创建建筑配置 · " + f.Name
	}
	f := v.Profiles[c.Ref]
	if f == nil || f.Corporation != g.ID || f.Revision != c.RunID {
		return "建筑配置已改变或不可用，请重新核对"
	}
	var msg string
	switch c.Mode {
	case "profileName":
		name := validName(false)
		if name == "" {
			return "名称重复或无效"
		}
		msg = f.Name + " 更名为 " + name
		f.Name = name
	case "profileAbout":
		about := clean(c.Note, 180)
		if about == "" && c.Note != "" {
			return "说明限 180 字"
		}
		f.About = about
		msg = "更新配置说明"
	case "profileDelete":
		if h.assigned(f.ID) > 0 {
			return "请先为名下建筑更换配置或恢复独立策略"
		}
		delete(v.Profiles, f.ID)
		w.bulletin(g)
		return "建筑配置已删除"
	case "serviceAdd", "serviceRemove":
		spec := serviceSpec(c.Target)
		if spec.Key == "" || c.Price < 0 || c.Price > 10000 || !spec.Tax && c.Price != 0 {
			return "服务类型或费率无效"
		}
		ref := int64(c.Value)
		rules := f.Services[spec.Key]
		_, exists := rules[ref]
		title := "本军团"
		if ref != 0 {
			b := v.Lists[ref]
			if b == nil {
				return "找不到该访问名单"
			}
			if c.Mode == "serviceAdd" && !exists && (b.Entries[me] < accessManager || b.Revision != int64(c.Item)) {
				return "请使用仍有管理权的最新名单"
			}
			title = b.Name
		}
		msg = spec.Label + " · " + title
		if c.Mode == "serviceRemove" {
			if !exists {
				return "没有对应的服务条目"
			}
			delete(rules, ref)
			if len(rules) == 0 {
				delete(f.Services, spec.Key)
			}
			msg = "解除授权 · " + msg
		} else {
			if len(rules) >= serviceLimit && !exists {
				return "每项服务最多可关联 32 张名单"
			}
			if rules == nil {
				rules = map[int64]int{}
				f.Services[spec.Key] = rules
			}
			rules[ref] = c.Price
			msg = "开放 · " + msg
			if spec.Tax {
				msg += " · " + formatTariff(c.Price)
			}
		}
	case "assign", "detach":
		if len(c.Parts) < 1 || len(c.Parts) > 48 {
			return "请勾选 1 至 48 座本团建筑"
		}
		changes := map[int64]*stead{}
		for _, pair := range c.Parts {
			id, prev := int64(pair[0]), int64(pair[1])
			x := h.Yards[id]
			if x == nil || x.InTrust || x.Corporation != g.ID || x.mobile() || x.expired(now) || x.received(now) || x.Profile != prev || changes[id] != nil || (c.Mode == "detach") != (prev == f.ID) {
				return "建筑归属或配置已变化，本次未更改任何建筑"
			}
			changes[id] = x
		}
		for _, x := range changes {
			y := x.clone()
			if y.Profile != 0 && y.Profile != f.ID {
				old := v.Profiles[y.Profile]
				old.record(now, p.ID, y.Title+" 已转用 "+f.Name)
			}
			y.Profile = f.ID
			if c.Mode == "detach" {
				y.Profile = 0
			}
			h.publishYard(y)
		}
		msg = fmt.Sprintf("应用到 %d 座建筑", len(changes))
		if c.Mode == "detach" {
			msg = fmt.Sprintf("恢复 %d 座建筑的独立策略", len(changes))
		}
		if len(changes) == 1 {
			msg += " · " + changes[int64(c.Parts[0][0])].Title
		}
		g.note(now, g.Home, f.Name+" · "+msg, 0)
	default:
		return "未识别的访问配置操作"
	}
	f.record(now, p.ID, msg)
	w.bulletin(g)
	return msg
}
func (v *permissionSet) supervised(id string) int {
	count := 0
	for _, l := range v.Lists {
		if l.Entries[pilotKey(id)] >= accessManager {
			count++
		}
	}
	return count
}
func (w *World) notifyList(l *accessList) {
	for k, role := range l.Entries {
		if role >= accessManager {
			w.signal(strings.TrimPrefix(k, "p/"))
		}
	}
	for _, f := range w.hub.Permits.Profiles {
		for _, rules := range f.Services {
			if _, used := rules[l.ID]; used {
				w.bulletin(w.hub.Network.Charters[f.Corporation])
				break
			}
		}
	}
}
