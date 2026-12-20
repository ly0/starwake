package sim

import "math"

const sovereignCitadel = 5340

// Jurisdiction, orbital geometry and the live limits below are checked
// under the ledger lock. The prior screen is never an authorization.
func (h *clearingHouse) holdsSystem(corp int64, realm int) bool {
	if corp <= 0 || realm < 0 || realm >= SectorCount {
		return false
	}
	f := h.Network.Frontier[realm]
	return f != nil && f.Owner == corp
}

func (h *clearingHouse) anchorSeconds(x *stead, now int64) int64 {
	v := x.model()
	switch {
	case x.fixed():
		extra, _ := h.foreignWatch(x, now)
		return 900 + int64(1+extra)*sovDay
	case x.starbase():
		return int64(max(5, v.n("anchor")/1000))
	case v.Role == "customs":
		return int64(max(1, v.n("anchor")/1000))
	case x.well():
		if x.security() == 0 && x.Realm < SectorCount && !h.holdsSystem(x.Corporation, x.Realm) {
			if g := h.Network.Charters[x.Corporation]; g != nil && g.Alliance != 0 {
				h.refreshDefense(now)
				if d := h.Watches[x.Realm]; d != nil && d.League == g.Alliance {
					return relayAnchor
				}
			}
			return 45 * 60 * 6
		}
		return 45 * 60
	case x.signalTower():
		extra, _ := h.foreignWatch(x, now)
		return relayAnchor * int64(1+extra)
	case x.Item == relayItem:
		return relayAnchor
	case v.Branch == "orbit" || v.Branch == "frontier" || x.regional():
		return 3600
	default:
		return 60
	}
}

func (t *workTx) placePermanent(x *stead, moon int) string {
	z, h, now := t.z, t.h, t.now
	v := x.model()
	if _, factor := h.foreignWatch(x, now); factor > 40 && v.n("size") == 2 {
		return "本地防御倍率超过 4.0，仅主权联盟可新锚定中型建筑"
	}
	if shattered(x.Realm) {
		return "破碎星系不允许锚定永久设施"
	}
	if x.Item != jurisdictionHub && (!planetOK(x.Realm, x.Planet) || climate(x.Realm, x.Planet) == 9) {
		return "请选择本星系的实际行星"
	}
	if x.security() >= .5 && v.n("size") == 4 && (v.Branch == "haven" || v.Branch == "works") {
		return "高安星系不能新锚定 XL 城塞或 XL 造船坞，请选择低安或零安星系"
	}
	switch {
	case v.Branch == "orbit":
		if v.Role == "customs" {
			if z.info.Security == 0 {
				return "零安主权区使用轨道吊港"
			}
		} else if z.info.Security != 0 || !validSector(x.Realm) {
			return "轨道吊港需要可争夺主权的零安星系"
		}
	case x.well():
		if x.security() >= .5 {
			return "自动月井只可建在低安、零安或渊海"
		}
	case x.regional() || v.Branch == "frontier":
		if z.info.Security != 0 || x.Realm >= SectorCount {
			return "需要零安主权星系"
		}
		if x.Item == jurisdictionHub {
			if why := h.registerCharter(x); why != "" {
				return why
			}
		} else if x.signalTower() {
			if f := h.Network.Frontier[x.Realm]; f == nil || f.Owner == 0 {
				return "请在已有主权的零安星系部署航路设施"
			}
		} else if !h.holdsSystem(x.Corporation, x.Realm) {
			return "本军团尚未掌握该星系的主权"
		}
	}
	if t.req.Site != nil {
		if !x.plotType() {
			return "该设施不能使用独立锚点"
		}
		return h.plot(x, t.req.Site, now, nil)
	} else if x.Item == jurisdictionHub {
		if moon != 0 {
			return "主星锚地不使用卫星泊位"
		}
		return h.placeStellar(x, t.req.Longitude, now)
	} else if x.lunarSeat() {
		if !hasSublunar(x.Realm, x.Planet) {
			return "该行星没有卫星采集锚点"
		}
		if moon < 0 || !h.placeMoon(x, max(1, moon), now) {
			if x.starbase() {
				return "请选择有空位的卫星，一颗卫星限一座控制塔"
			}
			return "请选择有空位的卫星，一颗卫星限一座精炼环厂或自动月井"
		}
	} else if !h.placeStead(x, now) {
		return "此行星没有足够的锚地间隔，请更换位置"
	}
	return ""
}

type siteSurvey struct {
	Longitude int              `json:"longitude,omitempty"`
	Chart     *plotSurvey      `json:"chart,omitempty"`
	Planet    int              `json:"planet"`
	Moon      int              `json:"moon"`
	Complete  bool             `json:"complete,omitempty"`
	Checks    []sitePermission `json:"checks"`
}

type sitePermission struct {
	Solar   *solarSurvey `json:"solar,omitempty"`
	Delay   int          `json:"delay,omitempty"`
	Factor  int          `json:"factor,omitempty"`
	Rebuild bool         `json:"rebuild,omitempty"`
	Refusal string       `json:"refusal,omitempty"`
	Item    int          `json:"item"`
	Seconds int64        `json:"seconds"`
	Haul    int          `json:"haul,omitempty"`
	Source  string       `json:"source"`
	Stock   int          `json:"stock,omitempty"`
	Site    string       `json:"site,omitempty"`
	Hull    string       `json:"hull,omitempty"`
	Why     string       `json:"why,omitempty"`
	Skills  string       `json:"skills,omitempty"`
}

// Survey one article when its deployment sheet is open. Assess the
// full portfolio only when explicitly requested. Never expose private
// authorizations, actors, quote keys, serial numbers or remote inventories.
func (t *workTx) deploymentSurvey() *siteSurvey {
	p, h, r, z := t.p, t.h, t.req, t.z
	info := &siteSurvey{Longitude: r.Longitude, Planet: r.Planet, Moon: r.Moon, Complete: r.Mode == "anchorage"}
	corp := h.Network.Rosters[p.ID]
	for i := range harbors.Articles {
		a := &harbors.Articles[i]
		if !info.Complete && a != t.item || !a.deployable() || a.Branch == "mobile" {
			continue
		}
		x := &stead{Item: a.ID, Owner: p.ID, Corporation: corp, Realm: z.realm(), Planet: r.Planet}
		row := sitePermission{Item: a.ID, Seconds: h.anchorSeconds(x, t.now), Skills: p.unmet(a.Need)}
		row.Delay, row.Factor = h.foreignWatch(x, t.now)
		order := workRequest{Action: "yardDeploy", Page: "stead", Mode: "corp", Planet: r.Planet, Slot: 12}
		if x.plotType() && !info.Complete {
			order.Site = r.Site
			info.Chart = t.siteMap(x, r.Site)
		}
		if x.Item == jurisdictionHub {
			order.Longitude = r.Longitude
			order.Planet = 0
		}
		if x.Item == relayItem {
			order.Node = r.Node
		}
		if x.lunarSeat() {
			order.Moon = r.Moon
		}
		switch {
		case t.local >= 0 && p.Citadel == 0:
			row.Source, row.Stock = "station", t.a.kits(t.local)[a.ID]
			row.Haul = max(15, int(math.Ceil(float64(a.Volume)/4000)))
		case p.Active == 5 && isBulk(a) && p.Truss[a.ID] > 0:
			row.Source, row.Stock = "truss", p.Truss[a.ID]
		default:
			row.Source, row.Stock = "cargo", p.Load[a.ID]
		}
		// Check the terrain independently, so a member without a kit or
		// anchoring rights can still plan a deployment for the CEO.
		switch {
		case schoolSpace(p.sector):
			row.Site = "归航学区不开放设施部署"
		case farKind(z.info.Orbit) == abyss:
			row.Site = "深渊内无法部署固定设施"
		default:
			check := *t
			check.req = order
			row.Site = check.placePermanent(x, order.Moon)
			row.Solar = x.solarSurvey()
			if row.Site == "" {
				row.Site = h.newSiteCheck(x, t.now)
			}
		}
		if x.citadelSize() > 0 {
			row.Hull = x.hangarRule(p.Active)
		}
		trial := *t
		trial.item, trial.req, trial.apply = a, order, nil
		trial.view = &workView{Ref: t.view.Ref, Item: a.ID, Port: t.local}
		trial.prepare()
		row.Why = trial.q.Blocked
		if legacyCitadel(a.ID) && portRegister[x.Realm] == a.ID {
			trial.req.Action = "yardRebuild"
			trial.prepare()
			row.Rebuild, row.Refusal = true, trial.q.Blocked
		}
		info.Checks = append(info.Checks, row)
		if !info.Complete {
			break
		}
	}
	return info
}
