package sim

// A small private summary for the pilot's own hangar. Vault inventory,
// carried crates, fitted contracts and active sell orders have distinct
// custody. These counts never grant ownership or authorize assembly.
type hullDelivery struct {
	Here     int   `json:"here,omitempty"`
	Hold     int   `json:"hold,omitempty"`
	Contract int64 `json:"contract,omitempty"`
	Fitted   int   `json:"fitted,omitempty"`
	Away     int   `json:"away,omitempty"`
	First    int   `json:"first"`
}

func (p *pilot) localDeliveries(now int64) (moduleStack, map[int]hullDelivery) {
	if !p.Docked || p.grid == nil {
		return moduleStack{}, nil
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	port := p.berth()
	parts := h.Markets.atPort(p.ID, port)
	if p.grid.port.Kind != "station" {
		return parts, nil
	}
	var rows [hullCount]hullDelivery
	remote := func(i, port, count int) {
		d := &rows[i]
		if d.Away == 0 || port < d.First {
			d.First = port
		}
		d.Away += count
	}
	for i := 1; i < hullCount; i++ {
		rows[i].Hold = int(p.Crates[shipKey(i)])
	}
	if a := h.Markets.Investors[p.ID]; a != nil {
		for at, v := range a.Vaults {
			if v == nil {
				continue
			}
			for i := 1; i < hullCount; i++ {
				if n := v.Parcels[shipKey(i)]; n > 0 {
					if at == port {
						rows[i].Here = n
					} else {
						remote(i, at, n)
					}
				}
			}
		}
		for _, d := range a.Deeds {
			if d.Price != 0 && d.Expires > now {
				continue
			}
			if f, ok := parseEquipment(d.Code); ok && f.Hull > 0 && f.Hull < hullCount {
				i := f.Hull
				if d.Port != port {
					remote(i, d.Port, 1)
					continue
				}
				if rows[i].Fitted == 0 || d.ID < rows[i].Contract {
					rows[i].Contract = d.ID
				}
				rows[i].Fitted++
			}
		}
	}
	var waiting map[int]hullDelivery
	for k, v := range rows {
		if v == (hullDelivery{}) {
			continue
		}
		if waiting == nil {
			waiting = map[int]hullDelivery{}
		}
		waiting[k] = v
	}
	return parts, waiting
}
