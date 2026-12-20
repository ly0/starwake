package sim

import (
	"fmt"
	"slices"
)

// A route is an explicit instruction to draw from particular personal
// inventories. The preview and signed operation use the same allocator.
// Quantities in a pick list are positive. Only workQuote carries deltas.
type materialRoute struct {
	Key       string    `json:"key"`
	Available stockpile `json:"available,omitempty"`
	Private   stockpile `json:"private,omitempty"`
	Port      stockpile `json:"port,omitempty"`
	Hold      stockpile `json:"hold,omitempty"`
	Truss     stockpile `json:"truss,omitempty"`
	Missing   stockpile `json:"missing,omitempty"`
	Freight   int       `json:"freight"`
}

type materialDesk struct {
	Default string          `json:"default"`
	Picks   []materialRoute `json:"picks"`
	CanKeep bool            `json:"canKeep"`
}

type factoryReceipt struct {
	Feed     string `json:"feed,omitempty"`
	Delivery string `json:"delivery"`
	Freight  int    `json:"freight"`
	Install  int    `json:"install"`
}

func (t *workTx) canKeepOrder(x *stead) bool {
	return !x.mobile() && x.room() > 0 && x.warm() && x.workOffered(t, "store")
}

func (t *workTx) materialDesk(x *stead, m *assemblyPlan) *materialDesk {
	if m == nil || x.ID <= 0 {
		return nil
	}
	local := t.local >= 0 && t.p.sector == x.Realm && !x.mobile()
	dock := t.atCitadel(x)
	near := !local && t.local < 0 && !t.p.Docked && x.inRange(t.z, t.p, 5)
	remote := !local && !dock && !near && m.Reactor != nil && m.Reactor.Remote && m.Reactor.Distance == ""
	if !local && !dock && !near && !remote {
		return nil
	}
	// The old hull/component recipe starts with the tenant's stock.
	// Keep direct draw as the default on all legacy non-keel orders.
	vault := (local || dock) && x.room() > 0 && !x.mobile()
	desk := &materialDesk{Default: "local", CanKeep: t.canKeepOrder(x) && m.Hull == 0}
	if vault && m.BaseSeconds != 0 {
		desk.Default = "blend"
	}
	add := func(key string, usePrivate, hold bool, port int) {
		r := materialRoute{Key: key}
		for id, qty := range m.Inputs {
			need := qty
			take := func(into *stockpile, n int) {
				if n <= 0 {
					return
				}
				r.Available.add(id, n)
				used := min(need, n)
				into.add(id, used)
				need -= used
			}
			if usePrivate {
				take(&r.Private, x.Vault[t.p.ID][id])
			}
			if hold {
				free := max(0, t.p.Load[id]-t.p.reserved(id))
				// Preserve single-hold loads where possible. Split a line only
				// if neither hold can cover it alone.
				truss := 0
				if t.p.Active == 5 && isBulk(product(id)) {
					truss = t.p.Truss[id]
				}
				if truss < need && free >= need {
					take(&r.Hold, free)
					take(&r.Truss, truss)
				} else {
					take(&r.Truss, truss)
					take(&r.Hold, free)
				}
			}
			if port >= 0 {
				take(&r.Port, t.a.kits(port)[id])
				if n := r.Port[id]; n > 0 {
					r.Freight += industrialFreight(id, n)
				}
			}
			r.Missing.add(id, need)
		}
		desk.Picks = append(desk.Picks, r)
	}
	if remote {
		desk.Default = "private"
		add("private", true, false, -1)
		return desk
	}
	add("local", false, !local, t.local)
	if vault {
		add("private", true, false, -1)
		add("blend", true, !local, t.local)
	}
	if dock && validSector(x.Realm) && x.Realm == t.p.sector && validPort(x.Realm) {
		add("station", false, false, x.Realm)
		if vault {
			add("barge", true, false, x.Realm)
		}
	}
	return desk
}

func industrialFreight(id, n int) int {
	return max(15, (n*product(id).Volume+3999)/4000)
}

func (t *workTx) drawMaterials(x *stead, m *assemblyPlan) string {
	r, q := t.req, t.q
	d := t.materialDesk(x, m)
	if d == nil {
		return "请在本地空间站、设施内或距设施 5 km 内取料"
	}
	feed := r.Feed
	// Older clients set mode on station orders as well as while
	// docked in the yard. At a station the normal route already ships.
	if r.Mode == "barge" && feed == "" && t.atCitadel(x) && m.BaseSeconds != 0 {
		feed = "barge"
	}
	if feed == "" {
		feed = d.Default
	}
	i := slices.IndexFunc(d.Picks, func(p materialRoute) bool { return p.Key == feed })
	if i < 0 {
		return "当前地点不能使用所选取料仓，请重新选择"
	}
	route := d.Picks[i]
	if len(route.Missing) > 0 {
		first := 0
		for id := range route.Missing {
			if first == 0 || id < first {
				first = id
			}
		}
		return fmt.Sprintf("选定仓库还缺 %s × %d，共 %d 种物资未齐", product(first).Name, route.Missing[first], len(route.Missing))
	}
	if r.Dispatch == "private" && !d.CanKeep {
		return "此生产单无法交付至设施个人仓库，请检查仓储许可、供能和产品类型"
	}
	for id, n := range route.Private {
		private := x.Vault[t.p.ID]
		private.add(id, -n)
		if len(private) == 0 {
			delete(x.Vault, t.p.ID)
		}
		q.Vault.add(id, -n)
	}
	if len(route.Port) > 0 {
		if t.local < 0 {
			q.Port = x.Realm
		}
		for id, n := range route.Port {
			q.Changes.add(id, -n)
		}
	}
	for id, n := range route.Hold {
		q.Cargo.add(id, -n)
	}
	for id, n := range route.Truss {
		q.Bulk.add(id, -n)
	}
	q.Charge += route.Freight
	delivery := "local"
	if r.Dispatch == "private" {
		delivery = "private"
	}
	if m.Hull != 0 {
		delivery = "hull"
	}
	q.Factory = &factoryReceipt{Feed: feed, Delivery: delivery, Freight: route.Freight, Install: m.Fee}
	return ""
}

func (t *workTx) collectOrder(x *stead, j factoryJob) string {
	storage := t.req.Dispatch == "private" || t.req.Dispatch == "" && j.Private
	delivery := "local"
	if storage {
		if !t.canKeepOrder(x) {
			return "个人仓储未开放，请改为现场领取"
		}
		delivery = "private"
	}
	// Formula and product are one transaction. A full warehouse can
	// never strand the escrow or remove the job from the live queue.
	collect := func(id, n int) string {
		if storage {
			if !x.reserve(t.p.ID, id, n) {
				return "设施个人仓库空间或单项额度不足，请腾出空间或改为现场领取"
			}
			t.q.Vault.add(id, n)
			return ""
		}
		return t.supplyStead(x, id, n)
	}
	before := t.q.Charge
	if why := collect(j.Product, j.Units); why != "" {
		return why
	}
	if key := j.escrow(); key != 0 {
		if why := collect(key, 1); why != "" {
			return why
		}
		t.q.Warning = "返还 1 份生产配方，与成品一同交付。"
	}
	t.q.Factory = &factoryReceipt{Delivery: delivery, Freight: t.q.Charge - before}
	return ""
}
