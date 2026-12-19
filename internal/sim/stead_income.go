package sim

// The pilot who anchored a structure is recorded for provenance. Access
// policy and the founder's current membership never redirect the proceeds.
func (x *stead) checkIncome(h *clearingHouse, amount int) string {
	if amount < 0 {
		return "服务费金额无效"
	}
	if amount == 0 {
		return ""
	}
	if x.Corporation != 0 {
		g := h.Network.Charters[x.Corporation]
		if g == nil {
			return "未找到业主军团"
		}
		if amount > maxBalance-g.Bank {
			return "业主军团金库余额将超出上限"
		}
	} else if amount > maxExcess-h.Markets.Investors[x.Owner].clearing() {
		return "业主待结算收入已满"
	}
	return ""
}

// Only called from the commit closure inside workbench's hub lock, after
// checkIncome. Jobs and reprocessing have no separate personal trade ticket.
func (t *workTx) payFacility(x *stead, reason string, amount int, record *receipt) {
	if amount == 0 {
		return
	}
	if x.Corporation != 0 {
		g := t.h.Network.Charters[x.Corporation]
		g.note(t.now, x.Realm, x.Title+" · "+reason, amount)
		t.z.world.bulletin(g)
		return
	}
	a := t.h.Markets.account(x.Owner)
	a.Proceeds += amount
	if record != nil {
		a.note(*record)
	}
}
