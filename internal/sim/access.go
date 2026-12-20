package sim

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
)

// Access lists belong to the pilots who administer them. Profiles belong to
// a corporation. One list can be used by multiple corporations and profiles.
// IDs come from the world ledger. List zero is the immutable, corporation-
// relative list, never a wildcard. A structure without a profile retains its
// original single-site rules, including guest exclusions.
const (
	accessBlocked    = -1
	accessMember     = 1
	accessManager    = 2
	accessAdmin      = 3
	listLimit        = 1024
	profileLimit     = 64
	serviceLimit     = 32
	permissionSearch = 4
)

type accessEntry struct {
	At     int64  `json:"at"`
	Actor  string `json:"actor"`
	Detail string `json:"detail"`
}
type accessRecord struct {
	ID       int64         `json:"id"`
	Revision int64         `json:"revision"`
	Name     string        `json:"name"`
	About    string        `json:"about,omitempty"`
	Log      []accessEntry `json:"log,omitempty"`
}
type accessList struct {
	accessRecord
	Entries map[string]int `json:"entries"`
}
type facilityProfile struct {
	accessRecord
	Corporation int64 `json:"corp"`
	// service -> list ID -> hundredths of one percent
	Services map[string]map[int64]int `json:"services"`
}
type permissionSet struct {
	Lists    map[int64]*accessList      `json:"lists,omitempty"`
	Profiles map[int64]*facilityProfile `json:"profiles,omitempty"`
}
type permitService struct {
	Key   string `json:"key"`
	Label string `json:"label"`
	Tax   bool   `json:"tax"`
}

// A service is only offered when its actual operational conditions, equipment
// and permissions all agree. A rule does not bring a service online.
var permitServices = []permitService{
	{"dock", "停靠与系泊", false}, {"store", "个人仓储", false}, {"refit", "舰船整备", false},
	{"exchange", "建筑交易所", true}, {"forge", "通用制造", true}, {"yard", "大型舰船制造", true},
	{"drydock", "超级船坞", true}, {"invent", "发明", true}, {"refine", "提炼", true},
	{"alloy", "复合反应", true}, {"polymer", "聚合反应", true}, {"serum", "生化反应", true},
	{"passage", "跃桥通行", false}, {"beacon", "跃迁引导", false}, {"customs", "行星进出口", true},
	{gunneryAccess, "驻港火控", false},
	{"lunar", "月井交割", false}, {"reagents", "试剂安全仓与快速接入", false},
}

func serviceSpec(key string) permitService {
	for _, row := range permitServices {
		if row.Key == key {
			return row
		}
	}
	return permitService{}
}
func (a *accessRecord) record(now int64, actor, label string) {
	if len(a.Log) >= 96 {
		a.Log = slices.Delete(a.Log, 0, 1)
	}
	a.Log = append(a.Log, accessEntry{now, actor, label})
	a.Revision++
}
func (v *permissionSet) freeze() {
	v.Lists = copyMap(v.Lists)
	for _, l := range v.Lists {
		l.Log = slices.Clone(l.Log)
		l.Entries = maps.Clone(l.Entries)
	}
	v.Profiles = copyMap(v.Profiles)
	for _, f := range v.Profiles {
		f.Log = slices.Clone(f.Log)
		f.Services = maps.Clone(f.Services)
		for k, r := range f.Services {
			f.Services[k] = maps.Clone(r)
		}
	}
}
func (a *accessRecord) valid(id, serial int64, known map[string]string) bool {
	if a.ID != id || id < 1 || id > serial || a.Revision < 1 || a.Revision > 1<<52 || a.Name == "" || clean(a.Name, 36) != a.Name || clean(a.About, 180) != a.About || len(a.Log) != int(min(a.Revision, 96)) {
		return false
	}
	for _, row := range a.Log {
		if row.At < 1 || row.At > 1<<52 || row.Actor != "" && known[row.Actor] == "" || row.Detail == "" || len(row.Detail) > 1024 {
			return false
		}
	}
	return true
}
func pilotKey(id string) string       { return "p/" + id }
func organizationKey(id int64) string { return "o/" + strconv.FormatInt(id, 10) }
func (s *society) subjectLabel(key string, known map[string]string) (string, string) {
	if key == "*" {
		return "所有人", "公开"
	}
	if id, ok := strings.CutPrefix(key, "p/"); ok {
		return known[id], "驾驶员"
	}
	if v, ok := strings.CutPrefix(key, "o/"); ok {
		id, err := strconv.ParseInt(v, 10, 64)
		if err == nil && id > 0 && organizationKey(id) == key {
			n, _, g := s.organization(id)
			return n, g
		}
	}
	return "", ""
}
func validAccessRole(key string, role int) bool {
	switch role {
	case accessMember:
		return true
	case accessBlocked:
		return key != "*"
	case accessManager, accessAdmin:
		return strings.HasPrefix(key, "p/")
	}
	return false
}
func (l *ledger) validatePermissions(known map[string]string) error {
	a := l.Permits
	for id, b := range a.Lists {
		if b == nil || !b.valid(id, l.Serial, known) || len(b.Entries) > listLimit || a.Profiles[id] != nil {
			return errors.New("无效访问名单")
		}
		hasAdmin := false
		for k, v := range b.Entries {
			label, _ := l.Network.subjectLabel(k, known)
			if label == "" || !validAccessRole(k, v) {
				return errors.New("访问名单条目无效")
			}
			hasAdmin = hasAdmin || v == accessAdmin
		}
		if !hasAdmin {
			return errors.New("访问名单缺少管理员")
		}
	}
	counts := map[int64]int{}
	for id, p := range a.Profiles {
		if p == nil || !p.valid(id, l.Serial, known) || l.Network.Charters[p.Corporation] == nil || p.Services == nil {
			return errors.New("建筑配置归属无效")
		}
		counts[p.Corporation]++
		if counts[p.Corporation] > profileLimit {
			return errors.New("建筑配置数量无效")
		}
		for key, rules := range p.Services {
			spec := serviceSpec(key)
			if spec.Key == "" || len(rules) == 0 || len(rules) > serviceLimit {
				return errors.New("配置的服务无效")
			}
			for list, fee := range rules {
				if list != 0 && a.Lists[list] == nil || fee < 0 || fee > 10000 || !spec.Tax && fee != 0 {
					return errors.New("服务名单或费率无效")
				}
			}
		}
	}
	for _, x := range l.Yards {
		if x == nil {
			return errors.New("建筑记录无效")
		}
		if x.Profile != 0 {
			f := a.Profiles[x.Profile]
			if f == nil || f.Corporation != x.Corporation || x.mobile() {
				return errors.New("建筑访问配置不匹配")
			}
		}
	}
	return nil
}

// A specific pilot overrides corporation, then alliance, then public. Block
// only rejects this one list. Independent grants combine using the best rate.
func (l *accessList) resolve(g *charter, id string) (int, string) {
	if l == nil {
		return 0, ""
	}
	if k := pilotKey(id); l.Entries[k] != 0 {
		return l.Entries[k], k
	}
	if g != nil {
		if k := organizationKey(g.ID); l.Entries[k] != 0 {
			return l.Entries[k], k
		}
		if g.Alliance != 0 {
			if k := organizationKey(g.Alliance); l.Entries[k] != 0 {
				return l.Entries[k], k
			}
		}
	}
	if v := l.Entries["*"]; v != 0 {
		return v, "*"
	}
	return 0, ""
}

type permitDecision struct {
	Granted bool  `json:"granted"`
	Basis   int   `json:"basis"`
	List    int64 `json:"list"`
}

func (f *facilityProfile) decide(h *clearingHouse, id, key string) permitDecision {
	var best permitDecision
	g := h.Network.member(id)
	for ref, fee := range f.Services[key] {
		var yes bool
		if ref == 0 {
			yes = g != nil && g.ID == f.Corporation
		} else {
			role, _ := h.Permits.Lists[ref].resolve(g, id)
			yes = role > 0
		}
		if yes && (!best.Granted || fee < best.Basis || fee == best.Basis && ref < best.List) {
			best = permitDecision{true, fee, ref}
		}
	}
	return best
}
func (x *stead) access(h *clearingHouse, id, key string) permitDecision {
	if x.InTrust {
		return permitDecision{}
	}
	if key == gunneryAccess && (x.Profile == 0 || x.management(h, id)) {
		return permitDecision{Granted: x.management(h, id)}
	}
	if x.Profile == 0 {
		return permitDecision{Granted: x.legacyAccess(h, id), Basis: x.Fee * 100}
	}
	f := h.Permits.Profiles[x.Profile]
	if f == nil || f.Corporation != x.Corporation {
		return permitDecision{}
	}
	return f.decide(h, id, key)
}
func (x *stead) allows(h *clearingHouse, id string) bool           { return x.access(h, id, "dock").Granted }
func (x *stead) permitted(h *clearingHouse, id, key string) bool   { return x.access(h, id, key).Granted }
func (x *stead) percentBasis(h *clearingHouse, id, key string) int { return x.access(h, id, key).Basis }
func (x *stead) workBasis(t *workTx, key string) int {
	if x.Profile == 0 {
		return x.Fee * 100
	}
	return x.percentBasis(t.h, t.p.ID, key)
}

// Static catalogue projections may omit a ledger. Executing any job always
// requires the hub and revalidates the service even after an earlier quote.
func (x *stead) workOffered(t *workTx, key string) bool {
	if t.h == nil {
		return x.Profile == 0
	}
	return x.permitted(t.h, t.p.ID, key)
}
func serviceLevy(total, basis int) int { return (total/10000)*basis + (total%10000)*basis/10000 }
func (h *clearingHouse) removeAffiliation(id, now int64) {
	key := organizationKey(id)
	name, _, _ := h.Network.organization(id)
	for _, b := range h.Permits.Lists {
		if b.Entries[key] != 0 {
			delete(b.Entries, key)
			b.record(now, "", name+" 已解散，移除条目")
		}
	}
	for k, p := range h.Permits.Profiles {
		if p.Corporation == id {
			delete(h.Permits.Profiles, k)
		}
	}
}
func (a *permissionSet) references(list int64) int {
	n := 0
	for _, f := range a.Profiles {
		for _, rules := range f.Services {
			if _, ok := rules[list]; ok {
				n++
				break
			}
		}
	}
	return n
}
func (h *clearingHouse) assigned(profile int64) int {
	n := 0
	for _, x := range h.Yards {
		if x.Profile == profile {
			n++
		}
	}
	return n
}
func formatTariff(rate int) string { return fmt.Sprintf("%d.%02d%%", rate/100, rate%100) }
