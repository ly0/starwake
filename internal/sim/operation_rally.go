package sim

// Recruitment is an opt-in communications service, not a source of game
// objects. Asking about a plan cannot accept it, spawn a site, spend money,
// or reveal a party's assigned mission. Only gate distances leave this API.
type RallyArea struct {
	Star   int
	Gates  map[int]int
	Barred string
}

func (w *World) RallyScope(id string, plan int) RallyArea {
	out := RallyArea{Star: -1, Barred: "驾驶员不在通常航区"}
	w.mu.RLock()
	p := w.registry[id]
	if p == nil {
		w.mu.RUnlock()
		return out
	}
	z := p.grid
	z.Lock()
	hull := p.Active
	if !z.separate() {
		out.Star = p.sector
		out.Barred = ""
		if p.inCapsule() {
			out.Barred = "请先登舰"
		}
		if p.crossing() || p.Action == "slip" || p.Action == "spool" {
			out.Barred = "请在抵达后操作"
		}
		if out.Barred == "" && plan != 0 {
			a := planFor(plan)
			if a == nil || a.solo() || a.ID == opDuel {
				out.Barred = "私人委托与单舰截击不开放公开招募"
			} else {
				h, now := &w.hub, w.now()
				h.Lock()
				site := h.operationAt(p, a, nil, now)
				out.Barred = p.operationRestriction(a, site, h.frontAt(p.sector, now), h.interference(p.sector), now)
				h.Unlock()
			}
		}
	}
	z.Unlock()
	w.mu.RUnlock()
	if out.Star >= 0 {
		out.Gates = make(map[int]int)
		for _, v := range operationPaths(out.Star, hull) {
			if v.previous >= 0 {
				out.Gates[v.star] = v.depth
			}
		}
	}
	return out
}
