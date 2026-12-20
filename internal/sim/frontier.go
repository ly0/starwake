package sim

import (
	"encoding/json"
	"fmt"
)

type territory struct {
	Nexus     int64  `json:"nexus,omitempty"`
	Claimed   int64  `json:"claimed,omitempty"`
	Sector    int    `json:"sector"`
	Owner     int64  `json:"owner"`
	Name      string `json:"name"`
	Contender int64  `json:"contender"`
	Attacker  string `json:"attacker"`
	Control   int    `json:"control"`
	Until     int64  `json:"until"`
	Safe      int64  `json:"safe"`
	Attack    int    `json:"attack"`
	Defend    int    `json:"defend"`
}

func (z *sector) showRelay() {
	if z.border == nil {
		return
	}
	z.relay = Entity{ID: "relay", Kind: "relay", Name: "边界中继 · 轨道锚", X: 29, Y: 17.5}
	z.objects["relay"] = &z.relay
}
func (z *sector) removeRelay() {
	delete(z.objects, "relay")
	delete(z.world.hub.Network.Frontier, z.info.ID)
	z.border = nil
}
func (z *sector) claimZone(p *pilot, c Command, now int64) {
	if z.info.Orbit != 0 {
		p.notice("边界事务仅在本星系中心港办理")
		return
	}
	w := z.world
	h := &w.hub
	g := h.Network.member(p.ID)
	if !p.Docked || g == nil || c.Ref != g.ID || g.Members[p.ID] < 2 || z.info.Security >= .5 {
		p.notice("需由军团执行官在低安星港发起")
		return
	}
	f := h.Network.Frontier[z.info.ID]
	if f != nil && f.Nexus != 0 {
		p.notice("辖区由主权中枢维持，请从远港设施管理中枢")
		return
	}
	if c.Mode != "release" && z.info.Security == 0 {
		p.notice("无主零安星系请先投放辖区中枢，再由联盟成员接管")
		return
	}
	if c.Mode == "release" {
		if c.Value != 0 && c.Value != z.info.ID {
			p.notice("请确认要放弃的领地")
			return
		}
		if f != nil && f.Owner == g.ID && f.Contender == 0 && g.Members[p.ID] == 3 {
			h.removeSectorRoutes(f.Sector, now)
			h.stopDrydocks(f.Sector, now)
			z.removeRelay()
			h.recheckDefense(now)
			g.note(now, z.info.ID, p.ship.Name+" 放弃本地中继", 0)
			w.bulletin(g)
			z.announce("领地中继已拆除")
		} else {
			p.notice("仅团长能在休战时放弃领地")
		}
		return
	}
	if c.Mode != "deploy" || c.Value != z.info.ID {
		p.notice("请核对部署星系")
		return
	}
	if f != nil && (f.Owner == g.ID || f.Safe > now || f.Contender != 0) {
		p.notice("中继已受控制、处于保护期或正在争夺")
		return
	}
	if p.Items[anchor] < 1 || g.Bank < 10000 {
		p.notice("部署需要舰上 1 枚轨道锚与军团金库 10,000 CR")
		return
	}
	if f == nil {
		f = &territory{Sector: z.info.ID}
		h.Network.Frontier[z.info.ID] = f
		z.border = f
		z.showRelay()
	}
	p.adjust(anchor, -1)
	g.note(now, z.info.ID, p.ship.Name+" 开启中继争夺", -10000)
	f.Contender = g.ID
	f.Attacker = g.Tag
	f.Control = 0
	f.Until = now + 300
	w.bulletin(g)
	w.bulletin(h.Network.Charters[f.Owner])
	z.announce(g.Tag + " 开始争夺中继 · 请在 5 分钟内控制 6 km 范围")
}
func (z *sector) runBorder() {
	f := z.border
	if f == nil || f.Contender == 0 {
		return
	}
	w := z.world
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	now := w.now()
	by := h.Network.Charters[f.Contender]
	owner := h.Network.Charters[f.Owner]
	f.Attack, f.Defend = 0, 0
	for _, p := range z.pilots {
		if p.inCapsule() || p.Docked || p.masked() || p.crossing() || p.Action == "slip" || distance(&p.ship, &z.relay) > 6 {
			continue
		}
		group := p.guild()
		if group == f.Contender {
			f.Attack++
		} else if group != 0 && group == f.Owner {
			f.Defend++
		}
	}
	if f.Until > now {
		lead := clamp(f.Attack-f.Defend, -4, 4)
		if lead > 0 {
			f.Control = min(100, f.Control+1+lead+by.Projects[2])
		} else if lead < 0 {
			f.Control = max(0, f.Control+lead*2)
		}
		if f.Control < 100 {
			return
		}
	}
	if f.Control == 100 {
		if owner != nil {
			h.removeSectorRoutes(f.Sector, now)
			h.stopDrydocks(f.Sector, now)
			owner.note(now, z.info.ID, "失去中继控制权", 0)
		}
		f.Claimed = now
		f.Owner, f.Name = by.ID, by.Tag
		h.recheckDefense(now)
		f.Safe = now + 3600
		by.Points += 400
		by.note(now, z.info.ID, "占领 "+z.info.Name, 0)
		z.announce(fmt.Sprintf("%s 获得中继控制权 · 成员每轮采矿 +3", by.Tag))
	} else {
		by.note(now, z.info.ID, "中继争夺失败", 0)
		z.announce("争夺超时 · 中继链路已释放")
		if f.Owner == 0 {
			z.removeRelay()
		} else {
			f.Safe = now + 600
		}
	}
	f.Contender = 0
	f.Attacker = ""
	f.Control = 0
	f.Until = 0
	f.Attack = 0
	f.Defend = 0
	w.bulletin(by)
	w.bulletin(owner)
}

// Public map intelligence has no individual positions or private balances.
// Routes are appended only for a seated member of the viewing alliance.
func (w *World) atlas(now int64, viewer ...string) json.RawMessage {
	type occupancy struct {
		ID    int `json:"id"`
		Total int `json:"total"`
	}
	var occupied []occupancy
	for i := range w.sectors {
		if n := w.sectors[i].population; n > 0 {
			occupied = append(occupied, occupancy{i, n})
		}
	}
	w.hub.Lock()
	defer w.hub.Unlock()
	info := map[string]any{"type": "atlas", "time": now, "live": occupied, "ownership": w.hub.Network.Frontier, "phasings": w.hub.surveyLights(now)}
	who := ""
	if len(viewer) == 1 {
		who = viewer[0]
	}
	if rows := w.hub.openings(now, who, false); len(rows) > 0 {
		info["raids"] = rows
	}
	if rows := w.hub.publicWatches(now); len(rows) > 0 {
		info["watches"] = rows
	}
	if rows := w.hub.relayMap(who, now); len(rows) > 0 {
		info["bridges"] = rows
	}
	if rows := w.hub.campaignBeacons(now); len(rows) > 0 {
		info["campaigns"] = rows
	}
	if len(viewer) == 1 {
		if g := w.hub.Network.member(viewer[0]); g != nil && g.Alliance != 0 {
			info["workforce"] = w.hub.workforceWindow(nil, g.Alliance, now)
		}
	}
	b, _ := json.Marshal(info)
	return b
}
