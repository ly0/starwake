package sim

import (
	"slices"
	"strings"
)

// A drawing describes the hull, core and six numbered sockets. It contains
// neither pilot data nor prices. Only the server resolves a quote to a ship.
const designAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
const designLimit = 12
const maxDrawing = (1 << 53) - 1

type shipDesign struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Code string `json:"code"`
}

// Current identifies the active fit. Destination protects equipment already
// fitted to a different ship. Unlock and Command.Price are exact, not caps.
type RefitBid struct {
	Current     string `json:"current"`
	Destination string `json:"destination"`
	Unlock      int    `json:"unlock"`
}

// Ten bits catch transcription errors in the portable SW1 drawing number.
// The checksum is never evidence of ownership, cost or feasibility.
func drawingCheck(s []byte) int {
	x := 0
	for _, b := range s {
		x ^= int(b) << 2
		for range 8 {
			x <<= 1
			if x&1024 != 0 {
				x ^= 0x633
			}
		}
	}
	return x
}

func drawing(class, fit int, v loadout) string {
	if class < 0 || class >= hullCount || fit < 0 || fit >= len(fittings) {
		return ""
	}
	a := []byte("SW1-00-000000-00")
	a[4], a[5] = designAlphabet[class&31], designAlphabet[fit|class>>5<<2]
	for i, id := range v {
		a[i+7] = designAlphabet[id]
	}
	sum := drawingCheck(a[:13])
	a[14], a[15] = designAlphabet[sum>>5], designAlphabet[sum&31]
	return string(a)
}

func readDrawing(code string) (int, int, loadout, bool) {
	if len(code) != 16 {
		return 0, 0, loadout{}, false
	}
	digit := func(index int) int { return strings.IndexByte(designAlphabet, code[index]) }
	if digit(4) < 0 || digit(5) < 0 {
		return 0, 0, loadout{}, false
	}
	class, fit := digit(4)+((digit(5)>>2)<<5), digit(5)&3
	if class < 0 || class >= hullCount || fit < 0 || fit >= len(fittings) {
		return 0, 0, loadout{}, false
	}
	var v loadout
	seen := 0
	for i := range v {
		id := digit(7 + i)
		if id == 0 {
			continue
		}
		if i >= codex.Hulls[class].Sockets || id < 0 || id >= moduleCount || seen&(1<<id) != 0 {
			return 0, 0, loadout{}, false
		}
		v[i] = id
		seen |= 1 << id
	}
	return class, fit, v, code == drawing(class, fit, v)
}

func (p *career) validDesigns() bool {
	if p.NextDesign < 0 || p.NextDesign > maxDrawing || len(p.Designs) > designLimit {
		return false
	}
	var last int64
	for i, v := range p.Designs {
		if v.ID <= last || v.ID > p.NextDesign || v.Name == "" || v.Name != clean(v.Name, 20) {
			return false
		}
		if !validPlan(v.Code) {
			return false
		}
		for _, other := range p.Designs[:i] {
			if other.Name == v.Name || other.Code == v.Code {
				return false
			}
		}
		last = v.ID
	}
	return true
}

// Unowned and over-budget designs can be saved in space. No transaction is
// attempted until a separately confirmed refit at the physical berth.
func (p *pilot) manageDesign(c Command) {
	switch c.Mode {
	case "save":
		name := clean(c.Note, 20)
		if !validPlan(c.Target) || name == "" {
			p.notice("请核对方案码和名称，名称最多 20 字")
			return
		}
		for _, v := range p.Designs {
			if v.Code == c.Target {
				p.notice("这套配置已存为「" + v.Name + "」")
				return
			}
			if v.Name == name {
				p.notice("已存在同名配装方案")
				return
			}
		}
		if len(p.Designs) >= designLimit || p.NextDesign == maxDrawing {
			p.notice("方案库已满，请先移除旧方案")
			return
		}
		p.NextDesign++
		p.Designs = append(p.Designs, shipDesign{p.NextDesign, name, c.Target})
		p.dirty()
		p.notice("已保存配装 · " + name)
	case "drop":
		for i, v := range p.Designs {
			if v.ID == c.Ref && v.Name == c.Note && v.Code == c.Target {
				p.Designs = slices.Delete(p.Designs, i, i+1)
				p.dirty()
				p.notice("已移除方案 · " + v.Name)
				return
			}
		}
		p.notice("方案库已更新，请重新选择")
	}
}

func (z *sector) applyDesign(p *pilot, c Command, now int64) {
	if !p.Docked || z.port.Kind != "station" || c.Origin != z.berth()+1 {
		p.notice("请在当前停靠的空间站重新确认换装")
		return
	}
	class, fit, parts, ok := readDrawing(c.Target)
	bid := c.Refit
	if !ok || bid == nil || p.equipped(p.Active) || p.equipped(class) || bid.Current != drawing(p.Active, p.Fit, p.Installed[p.Active]) ||
		bid.Destination != drawing(class, p.Fit, p.Installed[class]) {
		p.notice("配装有变，请重新核对方案")
		return
	}
	if c.Target == bid.Current {
		p.notice("当前配置与方案一致")
		return
	}
	if !p.owns(class) || p.Blueprints&(1<<fit) == 0 {
		p.notice("请先取得目标舰船和核心阵列")
		return
	}
	if !p.here(class) {
		p.notice("请在舰船停靠的空间站操作")
		return
	}
	unlock, cost := 0, 0
	for _, id := range parts {
		if p.has(id) {
			continue
		}
		m := codex.Modules[id]
		if p.building("module", id) || m.Cost == 0 {
			p.notice("请先在工业台完成 " + m.Name + " 并取货")
			return
		}
		unlock |= 1 << id
		cost += m.Cost
	}
	if bid.Unlock != unlock || c.Price != cost {
		p.notice("所需授权或金额变动，请重新核价")
		return
	}
	if p.Credits < cost {
		p.notice("余额不足，未更改装配")
		return
	}

	// Work on a value copy. Validate the final arrangement directly so
	// a full hold can be moved between two viable cargo configurations.
	trial := p.career
	trial.Devices |= unlock
	if _, ok := trial.loadoutPower(class, parts); !ok {
		p.notice("反应堆功率不足，未更改装配")
		return
	}
	if p.holdWith(class, fit, parts) < p.loaded() {
		p.notice("目标货舱不足，请先卸货")
		return
	}

	p.Credits -= cost
	p.Devices = trial.Devices
	p.parkHull(p.Active, class)
	p.Active, p.Fit, p.Installed[class] = class, fit, parts
	p.setStats()
	p.restore()
	name := codex.Hulls[class].Name
	if cost > 0 {
		p.write(now, "整备授权 · "+name, -cost)
	} else {
		p.dirty()
	}
	p.notice(name + " · 整套装配已就位")
}
