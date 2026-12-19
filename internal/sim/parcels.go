package sim

import (
	"fmt"
	"slices"
	"strconv"
)

const packetLimit = 3
const packetUnits = 12

// Small consignments belong to the sender and never enter another
// player's inventory. Keep the quoted times and receipt in the same
// atomic pilot checkpoint as the debit. No process-local timers or
// second journal are needed for an unattended arrival.
type consignment struct {
	ID     int64  `json:"id"`
	Code   string `json:"code"`
	Origin int    `json:"origin"`
	Port   int    `json:"port"`
	Item   int    `json:"item"`
	Units  int    `json:"units"`
	Paid   int    `json:"paid"`
	Depart int64  `json:"depart"`
	Due    int64  `json:"due"`
}

func (l *packetLine) tariff(item, units int) int {
	if units <= 0 || units > packetUnits || item < 0 || item >= goodsCount || !codex.Goods[item].Tradable {
		return 0
	}
	return l.Fare + units*12 + (codex.Goods[item].Base*units+9)/10
}
func (c *career) validPackets() bool {
	if len(c.Packets) > packetLimit {
		return false
	}
	var last int64
	for _, v := range c.Packets {
		line := findLine(v.Origin, v.Port)
		if v.ID <= last || v.ID > c.Serial || line == nil || v.Code != line.Code || v.Paid <= 0 || v.Paid != line.tariff(v.Item, v.Units) || v.Depart < 5 || v.Depart > 1<<50 || v.Due != line.delivery(v.Depart) || v.Depart != line.next(v.Origin, v.Depart-5) {
			return false
		}
		last = v.ID
	}
	return true
}

func (z *sector) packetCommand(p *pilot, c Command, now int64) bool {
	switch c.Op {
	case "postPacket", "recallPacket", "takePacket":
	default:
		return false
	}
	if !p.Docked || z.port.Kind != "station" {
		p.notice("请先停靠对应的空间站")
		return true
	}
	port := z.berth()
	tick := z.world.millis() / TickMS
	if c.Op == "postPacket" {
		line := findLine(port, c.Slot)
		if line == nil || c.Origin != port || c.Ref != p.Serial+1 || p.Serial >= 1<<52 {
			p.notice("寄件港或运单已变化，请重新选班")
			return true
		}
		depart := line.next(port, tick)
		if c.Target != strconv.FormatInt(depart, 10) {
			p.notice("这班已截载，请查看下一班")
			return true
		}
		fee := line.tariff(c.Item, c.Value)
		if fee == 0 || fee != c.Price || len(p.Packets) >= packetLimit || c.Value > p.available(c.Item) || fee > p.Credits {
			p.notice("请核对货舱、寄件上限、费用和余额")
			return true
		}
		p.Serial++
		p.Packets = append(p.Packets, consignment{p.Serial, line.Code, port, c.Slot, c.Item, c.Value, fee, depart, line.delivery(depart)})
		p.adjust(c.Item, -c.Value)
		p.Credits -= fee
		p.write(now, "班轮寄件 · "+line.Code, -fee)
		p.notice(fmt.Sprintf("%s 收件 · %s × %d", line.Code, codex.Goods[c.Item].Name, c.Value))
		return true
	}
	for i, v := range p.Packets {
		if c.Ref != v.ID {
			continue
		}
		refund := c.Op == "recallPacket"
		if refund {
			if port != v.Origin || tick >= v.Depart || p.Credits > maxBalance-v.Paid {
				p.notice("只能在出发港开船前撤回，账户需可接收退款")
				return true
			}
		} else if port != v.Port || tick < v.Due {
			p.notice("请在到港后前往收件站提货")
			return true
		}
		if p.room() < v.Units {
			p.notice("货舱不足，请先入库其他货物")
			return true
		}
		p.adjust(v.Item, v.Units)
		p.Packets = slices.Delete(p.Packets, i, i+1)
		if refund {
			p.Credits += v.Paid
			p.write(now, "班轮退件 · "+v.Code, v.Paid)
			p.notice("寄件已撤回，货物和运费均已退还")
		} else {
			p.notice(fmt.Sprintf("已提货 · %s × %d", codex.Goods[v.Item].Name, v.Units))
		}
		return true
	}
	p.notice("运单已结清或不存在")
	return true
}
