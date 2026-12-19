package sim

// Legacy materials occupy one m³ per unit. Special minerals are accounted
// for in litres, so a mixed load is rounded only at the display boundary.
func (d *shipDeck) miningLitres() int {
	if d == nil {
		return 0
	}
	n := d.Mining.litres()
	for _, v := range d.Ore {
		if v < 0 || v > maxDeposit {
			return 1 << 40
		}
		n += 1000 * v
	}
	return n
}
func (p *pilot) dedicatedStore(k int) bool {
	return deckLimit(p.Active, miningStore) > 0 && (k >= ore && k <= iridium || k >= articleStart && storesKit(miningStore, product(k)))
}

func (p *pilot) minedUnits(k int) int {
	n := 0
	if k >= articleStart {
		n = p.Load[k]
	} else if k >= 0 && k < goodsCount {
		n = p.available(k)
	}
	if d := p.Decks[p.Active]; d != nil {
		if k >= ore && k <= iridium {
			n += d.Ore[k]
		} else {
			n += d.Mining[k]
		}
	}
	return n
}

func (p *pilot) miningRoom(k int) int {
	if p.dedicatedStore(k) {
		d := p.Decks[p.Active]
		free := max(0, p.deckCapacity(p.Active, miningStore)*1000-d.miningLitres())
		if k <= iridium {
			return free / 1000
		}
		held := 0
		if d != nil {
			held = d.Mining[k]
		}
		return min(maxDeposit-held, free/product(k).Volume)
	}
	if k >= 0 && k < goodsCount {
		return p.room()
	}
	if v := product(k); v != nil {
		return min(maxDeposit-p.Load[k], max(0, ((p.room()+p.holdSpace(p.Load))*1000-p.holdLitres(p.Load))/v.Volume))
	}
	return 0
}

// Use the same destination for volume checks and delivery. In particular
// a full mining hold must not silently divert ore into the general hold.
func (p *pilot) storeMined(k, n int) bool {
	if n <= 0 || n > p.miningRoom(k) {
		return false
	}
	if p.dedicatedStore(k) {
		d := p.Decks[p.Active].copy()
		if k <= iridium {
			d.Ore[k] += n
		} else {
			d.Mining.add(k, n)
		}
		if !p.acceptsDeck(p.Active, d) {
			return false
		}
		p.setDeck(p.Active, d)
		p.dirty()
		return true
	}
	if k >= articleStart {
		return p.rewardCargo(k, n)
	}
	p.adjust(k, n)
	return true
}

// Small, comparable owner-only snapshot. The contents of other ships and
// the identities of stored hulls never enter the public scene.
type oreGauge struct {
	Capacity int    `json:"capacity"`
	Litres   int    `json:"litres"`
	Ore      [4]int `json:"ore"`
}

func (p *pilot) mineralGauge() (v oreGauge) {
	v.Capacity = p.deckCapacity(p.Active, miningStore)
	if d := p.Decks[p.Active]; d != nil && v.Capacity > 0 {
		v.Ore = d.Ore
		v.Litres = d.miningLitres()
	}
	return
}

// The production confirmation lists the sum of usable material in both
// stores. Reserved order collateral in the general hold stays untouched.
func (p *pilot) takeInputs(k, n int) {
	loose := min(n, p.available(k))
	if loose > 0 {
		p.adjust(k, -loose)
	}
	if n > loose {
		d := p.Decks[p.Active].copy()
		d.Ore[k] -= n - loose
		p.setDeck(p.Active, d)
		p.dirty()
	}
}
