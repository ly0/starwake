package sim

func parcelDays(n int) bool { return n == 1 || n == 3 || n == 7 || n == 14 || n == 30 }
func (z *sector) priceParcel(p *pilot, r *parcelReport, d *printStore, a *holding, now int64) *parcelQuote {
	req, port := *r.Request, r.Port
	k, n, price := req.Key, req.Count, req.Price
	q := &parcelQuote{Port: req.Port}
	if !r.Docked {
		return q.block("停靠空间站后可以交易")
	}
	if !isParcel(k) || n < 1 || n > maxOrderSize || price < 0 || price > parcelCeiling(k) || req.Ticket < 0 || req.Ticket > 1<<52 || !validPort(req.Port) || len(req.Action) > 12 {
		return q.block("请核对交易品种、单价、数量和交割站")
	}
	if r.Ref >= maxEquipmentOrder {
		return q.block("交易流水已满")
	}
	s := p.commodity(k)
	i := s.Item
	h := &z.world.hub
	m := &h.Markets
	v := m.Venues[req.Port]
	if req.Port != port {
		switch req.Action {
		case "takeAsk", "accept":
			if !z.marketsAt(req.Port) {
				return q.block("请前往卖家所在星域办理")
			}
		case "cancel": // Only withdraw the owner's existing escrow at its original port.
		default:
			return q.block("请前往" + whereShip(req.Port) + "办理")
		}
	}
	switch req.Action {
	case "settle":
		q.Collect = min(maxBalance-p.Credits, a.clearing())
		if q.Collect <= 0 {
			return q.block("暂无可提取资金或账户已满")
		}
	case "dealer":
		if s.Dealer == 0 {
			return q.block("无零售库存，请查看玩家卖单、合同或自行制造")
		}
		if price != s.Dealer {
			return q.block("零售价已改变，请重新核对")
		}
		if r.Stock[k] > maxDeposit-n {
			return q.block("本港标准品仓库已满")
		}
		q.Debit = n * s.Dealer
	case "load", "store":
		if req.Action == "load" {
			if n > r.Stock[k] {
				return q.block("本港标准品库存不足")
			}
			if s.Volume*n > p.room() || int(p.Crates[k])+n > 65535 {
				return q.block("舰船货舱空间不足")
			}
		} else {
			if n > int(p.Crates[k]) {
				return q.block("随舰包装库存不足")
			}
			if r.Stock[k] > maxDeposit-n {
				return q.block("本港标准品仓库已满")
			}
		}
	case "use", "pack":
		pack := req.Action == "pack"
		if pack && r.Stock[k] > maxDeposit-n {
			return q.block("本港标准品仓库已满")
		}
		if !pack && r.Stock[k] < n {
			return q.block("本港标准品库存不足")
		}
		switch s.Kind {
		case "hull":
			if n != 1 {
				return q.block("每次仅能处理一艘已组装舰船")
			}
			if pack {
				if why := p.hullReady(i); why != "" {
					return q.block(why)
				}
				q.Fit = p.installedKey(i)
				if fit, ok := parseEquipment(q.Fit); ok {
					q.strip(fit, p.Equipment.Paid[i], m.atPort(p.ID, port))
				}
			} else {
				if why := p.canCommission(i); why != "" {
					return q.block(why)
				}
			}
		case "book":
			if p.Books.Order >= maxEquipmentOrder {
				return q.block("图书流水已满")
			}
			books := p.Books.Depots[port]
			if pack {
				if n > int(books[i]) {
					return q.block("书库内未注入的技能书不足")
				}
				q.FromDepot = n
			} else if int(books[i])+n > 255 || len(p.Books.Depots) >= 128 && books == (shelf{}) {
				return q.block("请先腾出技能书库空间")
			}
		case "pack":
			if p.Rack.Order >= maxEquipmentOrder {
				return q.block("补给流水已满")
			}
			if pack {
				if n > r.Sellable[k] {
					return q.block("可用备舱不足整包，已装载的部分不计入")
				}
			} else {
				if !p.Rack.has(i) {
					return q.block("请先在装配窗口安装对应设备")
				}
				trial := p.Rack
				trial.Stock[i] += n * s.Units
				if !trial.valid(p) {
					return q.block("可用备舱容量不足")
				}
			}
		case "plate":
			if d.Ref >= maxEquipmentOrder {
				return q.block("蓝图档案流水已满")
			}
			if pack {
				for _, b := range d.Blueprints {
					if b.Item == i && b.Port == port && b.Sealed && b.Runs == 0 && b.Offer == 0 && !d.busy(b.ID) {
						q.Serials = append(q.Serials, b.ID)
						if len(q.Serials) == n {
							break
						}
					}
				}
				if len(q.Serials) != n {
					return q.block("原封蓝图不足，已使用的原件和副本请走蓝图合同")
				}
			} else if d.occupied()+n > blueprintLimit {
				return q.block("请先腾出蓝图档案位")
			}
		}
	case "cancel":
		if v != nil {
			for _, o := range v.Orders {
				if o.Owner == p.ID && o.ID == req.Ticket && o.Item == parcelOffset+k && o.Units == n && o.Price == price && o.Expires > now {
					if o.Side == "buy" {
						q.Clear = n * price
					} else {
						q.Left = n
					}
					return q
				}
			}
		}
		return q.block("订单已经成交、到期或余量变化")
	case "bid", "ask", "takeAsk", "takeBid":
		if price <= 0 {
			return q.block("请输入有效的每件价格")
		}
		instant := req.Action == "takeAsk" || req.Action == "takeBid"
		buy := req.Action == "bid" || req.Action == "takeAsk"
		if !instant && (!parcelDays(req.Days) || req.Ticket != 0) {
			return q.block("请选择有效的挂单期限")
		}
		if !instant && (r.OpenCount >= maxListings || v != nil && len(v.Orders) >= venueLimit) {
			return q.block("挂单数已达上限，请先撤回旧单")
		}
		if buy {
			q.Debit = n * price
		} else if n > r.Stock[k] {
			if s.Kind != "book" || r.Stock[k]+r.Sellable[k] < n {
				return q.block("本港可出售库存不足，请先将物品打包入库")
			}
			if p.Books.Order >= maxEquipmentOrder {
				return q.block("图书流水已满")
			}
			q.FromDepot = n - r.Stock[k]
		}
		best := m.bestOrders(req.Port, parcelOffset+k, p.ID, buy, price, now)
		if instant && (len(best) == 0 || best[0].ID != req.Ticket || best[0].Price != price || best[0].Units < n) {
			return q.block("最优订单或可成交数量已变化，请刷新")
		}
		if why := m.fillTerms(q, best, a, k, n, price, buy); why != "" {
			return q.block(why)
		}
		if instant && q.Left != 0 {
			return q.block("报价不足以立即成交")
		}
	case "offer", "accept", "recall", "relist", "launch", "strip":
		if s.Kind != "hull" || n != 1 {
			return q.block("每份合同只交割一艘整装舰船")
		}
		if req.Action == "offer" || req.Action == "relist" {
			if price == 0 || !parcelDays(req.Days) {
				return q.block("请核对合同报价和期限")
			}
			if v != nil && len(v.Hulls) >= hullOfferLimit {
				return q.block("本站整装合同已满")
			}
		}
		if (req.Action == "offer" || req.Action == "accept") && a != nil && len(a.Deeds) >= deedLimit {
			return q.block("请先整理整装舰船寄存处")
		}
		switch req.Action {
		case "offer":
			if why := p.hullReady(i); why != "" {
				return q.block(why)
			}
			fit, why := p.offeredFit(i)
			if why != "" {
				return q.block(why)
			}
			q.Fit = fit.encode()
		case "accept":
			owner := m.deedSeller(req.Port, req.Ticket)
			seller := m.Investors[owner]
			b := seller.deed(req.Ticket)
			if owner == "" || owner == p.ID || b == nil || b.Port != req.Port || b.Expires <= now || b.Price != price || b.Price <= 0 {
				return q.block("整装合同已变更、过期或属于本人")
			}
			if seller.Proceeds > maxExcess-price || seller.Deals >= maxEquipmentOrder {
				return q.block("卖方待清算金额或流水已达上限")
			}
			q.seller, q.Fit, q.Debit = owner, b.Code, price
		default:
			b := a.deed(req.Ticket)
			if b == nil || b.Port != port {
				return q.block("请在整装舰船的寄存站办理")
			}
			q.Fit = b.Code
			if req.Action == "recall" {
				if b.Price == 0 || b.Price != price {
					return q.block("合同已撤回或到期")
				}
			} else if b.Price != 0 {
				return q.block("请先撤回整装合同")
			}
		}
		fit, ok := parseEquipment(q.Fit)
		if !ok || fit.Hull != i {
			return q.block("舰型与合同不符")
		}
		if req.Action == "launch" {
			if why := p.canCommission(i); why != "" {
				return q.block(why)
			}
			if p.Blueprints&(1<<fit.Core) == 0 {
				return q.block("请先取得该核心阵列授权")
			}
			if _, why := fit.inspectWith(p.Ranks, p.mind); why != "" {
				return q.block(why)
			}
		} else if req.Action == "strip" {
			if r.Stock[k] >= maxDeposit || p.Equipment.Order >= maxEquipmentOrder {
				return q.block("机库或装备流水已满")
			}
			q.strip(fit, fit.tangible(), m.atPort(p.ID, port))
		}
	default:
		return q.block("请选择交易操作")
	}
	if q.Debit > p.Credits {
		return q.block("钱包余额不足以支付全款")
	}
	return q
}

func (p *pilot) canCommission(i int) string {
	if why := berthRule(i, p.berth()); why != "" {
		return why
	}
	if i == 7 && shelterAddress(p.berth()) {
		return "沉舟海不能组装旗舰"
	}
	if p.owns(i) {
		return "同舰型已有一艘组装舰船，请先打包或寄售该舰"
	}
	if p.Equipment.Order >= maxEquipmentOrder || p.Rack.Order >= maxEquipmentOrder {
		return "整备流水已满"
	}
	if p.building("ship", i) {
		return "船坞已有同型舰船在建，请先取件"
	}
	return ""
}

// Price-time priority is identical to markets.match. Evaluate the whole
// path, including repeated fills for the same offline owner, before escrow.
func (m *markets) fillTerms(q *parcelQuote, orders []*order, a *holding, k, n, price int, buy bool) string {
	changes := map[string]int{}
	q.Left = n
	for _, o := range orders {
		qty := min(q.Left, o.Units)
		owner := m.Investors[o.Owner]
		amount := qty * o.Price
		q.Total += amount
		if buy {
			changes[o.Owner] += amount
			q.Clear += qty * (price - o.Price)
			if owner.Proceeds > maxExcess-changes[o.Owner] || a.clearing() > maxExcess-q.Clear || a.parcelCount(q.Port, k) > maxDeposit-(n-q.Left+qty) {
				return "交割库存或待清算金额已满"
			}
		} else {
			changes[o.Owner] += qty
			q.Clear += amount
			if a.clearing() > maxExcess-q.Clear || owner.clearing() > maxExcess || owner.parcelCount(q.Port, k) > maxDeposit-changes[o.Owner] {
				return "交割库存或待清算金额已满"
			}
		}
		q.Fills = append(q.Fills, parcelFill{o.ID, qty, o.Price})
		q.Left -= qty
		if q.Left == 0 {
			break
		}
	}
	return ""
}
