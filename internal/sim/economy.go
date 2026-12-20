package sim

import (
	"fmt"
	"math"
)

const maxBalance = 1_000_000_000_000

type contract struct {
	title, action string
	goal, reward  int
}

var contracts = [...]contract{
	{"星砂采集", "mine", 20, 2400},
	{"肃清掠袭者", "kill", 1, 4200},
	{"穿越星门", "jump", 1, 1800},
	{"星港供货", "sell", 30, 3600},
}

func (p *pilot) accept() {
	c := contracts[p.contract]
	p.Mission, p.Goal, p.Reward, p.Progress = c.title, c.goal, c.reward, 0
}

func (p *pilot) progress(action string, n int) {
	p.count(action, n)
	if p.Mission == "" || p.Progress >= p.Goal || action != contracts[p.contract].action {
		return
	}
	p.Progress = min(p.Goal, p.Progress+n)
	if p.Progress == p.Goal {
		p.notice(p.Mission + "已完成，可领取报酬")
	}
}

// Fitting indices and blueprint bits are persistent protocol values.
var fittings = [...]struct {
	name                                string
	hold, speed, shield, mining, attack int
}{
	{name: "均衡配置"},
	{name: "星砂精炼阵列", hold: 60, mining: 5},
	{name: "凝光护盾阵列", shield: 40, attack: 6},
	{name: "远航推进阵列", speed: 700, hold: 20},
}

func (p *pilot) restore() {
	wasBoosting := p.Rack.Switches.Drive != 0
	p.Rack.Switches = switchState{}
	p.boostHot = false
	if wasBoosting {
		p.setStats()
		p.dirty()
	}
	p.remainderGJ = 0
	p.energyCycle = 0
	p.Breach = 0
	p.Hull, p.Shield, p.Energy = p.MaxHull, p.MaxShield, 100
	p.regenDelay, p.BoostTicks, p.Boost = 0, 0, 0
}

// The regional terminal's bounded demand premium is always smaller than
// the bid/ask spread, so a pilot can't profit just by cycling the same stock.
func (z *sector) price() int { return z.basePrice + z.demand/50 }

func (z *sector) market(p *pilot, c Command) {
	if !p.Docked {
		p.notice("请先停靠空间站")
		return
	}
	if c.Value < 0 {
		p.notice("数量无效")
		return
	}
	before := p.Credits
	defer func() {
		if p.Credits != before {
			label := map[string]string{"fabricate": "制造阵列", "upgrade": "升级核心", "buy": "采购 · 星砂矿", "sell": "出售 · 星砂矿", "transfer": "星港转账", "trade": "同港交易"}[c.Op]
			p.write(z.world.now(), label, p.Credits-before)
		} else if c.Op == "fit" || c.Op == "give" || c.Op == "offer" {
			p.dirty()
		}
	}()
	switch c.Op {
	case "fabricate":
		if c.Value == 0 || c.Value >= len(fittings) {
			p.notice("请选择有效阵列")
			return
		}
		if p.Blueprints&(1<<c.Value) != 0 {
			p.notice("已制造该阵列，可直接装配")
			return
		}
		if p.Cargo-p.ship.Units < 60 || p.Credits < 3000 {
			p.notice("制造需要 60 单位未挂单星砂矿和 3,000 CR")
			return
		}
		p.Cargo -= 60
		p.Credits -= 3000
		p.Blueprints |= 1 << c.Value
		p.notice("已制造" + fittings[c.Value].name + "，可在港内装配")
	case "fit":
		if c.Value >= len(fittings) || p.Blueprints&(1<<c.Value) == 0 {
			p.notice("请先制造该阵列")
			return
		}
		if p.loaded() > p.capacityFor(c.Value) {
			p.notice("新装配舱位不足，请先卸货")
			return
		}
		p.Fit = c.Value
		if v, ok := parseEquipment(p.Equipment.Ships[p.Active]); ok {
			v.Core = p.Fit
			p.setEquipment(v)
			p.dirty()
		}
		p.setStats()
		p.restore()
		p.notice("已切换至" + fittings[p.Fit].name)
	case "upgrade":
		cost := p.Level * 5000
		if p.Level == 10 {
			p.notice("舰船已达到最高等级")
			return
		}
		if p.Credits < cost {
			p.notice("余额不足")
			return
		}
		p.Credits -= cost
		p.Level++
		p.setStats()
		p.restore()
		p.notice(fmt.Sprintf("舰船已升级至 %d 级", p.Level))
	case "buy":
		price := z.price() + 12
		if c.Price > 0 && c.Price < price {
			p.notice("星砂卖价变动，请重新确认")
			return
		}
		n := c.Value
		if n == 0 {
			n = min(p.room(), p.Credits/price)
		}
		if n == 0 || n > p.room() || n > p.Credits/price {
			p.notice("货舱空间或余额不足")
			return
		}
		z.recordOre("ask", price, n)
		p.Credits -= n * price
		p.Cargo += n
		z.demand = min(200, z.demand+n)
		p.notice(fmt.Sprintf("购入 %d 单位星砂矿，支付 %d", n, n*price))
	case "sell":
		if c.Price > 0 && c.Price > z.price() {
			p.notice("星砂收购价变动，请重新确认")
			return
		}
		n := c.Value
		if n == 0 {
			n = p.Cargo - p.ship.Units
		}
		if n == 0 || n > p.Cargo-p.ship.Units {
			p.notice("可售星砂矿不足，请先取消挂单或采集")
			return
		}
		revenue := n * z.price()
		if p.Credits > maxBalance-revenue {
			p.notice("账户已达限额")
			return
		}
		z.recordOre("bid", z.price(), n)
		p.Credits += revenue
		p.Cargo -= n
		p.progress("sell", n)
		z.demand = max(-200, z.demand-n)
		p.notice(fmt.Sprintf("售出 %d 单位星砂矿，收入 %d", n, revenue))
	case "offer":
		if c.Value == 0 {
			p.ship.Offer, p.ship.Units = 0, 0
			p.notice("挂单已撤回")
			return
		}
		if c.Value > 1_000_000 || c.X < 1 || c.X > float64(p.Cargo) || math.Trunc(c.X) != c.X {
			p.notice("请检查挂单数量和单价")
			return
		}
		p.ship.Offer, p.ship.Units = c.Value, int(c.X)
		p.notice("星砂矿已挂单，离港或下线将自动撤回")
	case "transfer", "give", "trade":
		u := z.players[c.Target]
		if u == nil || u == p || !u.Docked || u.Citadel != p.Citadel || c.Value <= 0 {
			p.notice("请选择同站舰长并输入正整数数量")
			return
		}
		n := c.Value
		switch c.Op {
		case "transfer":
			if n > p.Credits || maxBalance-u.Credits < n {
				p.notice("余额不足或对方已达限额")
				return
			}
			p.Credits -= n
			u.Credits += n
			u.write(z.world.now(), "收到转账 · "+p.ship.Name, n)
			p.notice(fmt.Sprintf("已向 %s 转账 %d", u.ship.Name, n))
			u.notice(fmt.Sprintf("收到 %s 的转账 %d", p.ship.Name, n))
		case "give":
			if n > p.Cargo-p.ship.Units || n > u.room() {
				p.notice("可用货物或对方舱位不足")
				return
			}
			p.Cargo -= n
			u.Cargo += n
			p.notice(fmt.Sprintf("已向 %s 交付 %d 单位星砂矿", u.ship.Name, n))
			u.notice(fmt.Sprintf("收到 %s 交付的 %d 单位星砂矿", p.ship.Name, n))
		case "trade":
			if n > u.ship.Units || u.ship.Offer <= 0 || c.Y != float64(u.ship.Offer) {
				p.notice("挂单数量或价格已变更，请刷新")
				return
			}
			total := n * u.ship.Offer
			if n > p.room() || total > p.Credits || total > maxBalance-u.Credits {
				p.notice("请检查余额与舱位")
				return
			}
			p.Cargo += n
			u.Cargo -= n
			u.ship.Units -= n
			if u.ship.Units == 0 {
				u.ship.Offer = 0
			}
			u.Credits += total
			u.write(z.world.now(), "同港交易 · "+p.ship.Name, total)
			p.Credits -= total
			p.notice(fmt.Sprintf("购自 %s，支付 %d", u.ship.Name, total))
			u.notice(fmt.Sprintf("%s 买入 %d 单位，收入 %d", p.ship.Name, n, total))
		}
		u.fresh = true
	}
}
