package sim

import (
	"fmt"
)

// A journal coordinate is private to its recipient. Ships and structures
// already at that location remain present on the normal directional scan.
type itinerary struct {
	Origin int   `json:"origin"`
	First  int   `json:"first"`
	Stage  int   `json:"stage"`
	Parts  int   `json:"parts"`
	Arc    int64 `json:"arc"`
}

func (s surveySite) hasClue() bool {
	return s.Owner != "" && (farKind(s.Way) == expeditionTrail || s.Log != nil)
}
func (s surveySite) validClue() bool {
	x := s.Log
	if x == nil {
		return farKind(s.Way) != expeditionTrail || s.Owner != "" && validSector(s.Realm)
	}
	if x.Arc < 1 || x.Arc >= s.ID || !validSector(x.Origin) || !validSector(x.First) || !validSector(s.Realm) || s.Realm == x.Origin ||
		s.Owner == "" || schoolSpace(s.Realm) || schoolSpace(x.Origin) || schoolSpace(x.First) || s.Until > s.Born+86400 || x.Stage < 1 || x.Stage > x.Parts {
		return false
	}
	switch farKind(s.Way) {
	case expeditionTrail:
		return x.Parts == 1 || x.Parts == 4
	case dataVault, artifact:
		return x.Parts == 1
	}
	return false
}
func (s surveySite) clueTitle() string {
	if s.Log == nil {
		return fmt.Sprintf("夜航者的密令 · %d/10", s.Tier)
	}
	switch farKind(s.Way) {
	case artifact:
		return "琥珀底片 · 秘藏遗迹"
	case dataVault:
		return "回声抄本 · 隐秘数据站"
	}
	if s.Log.Parts == 1 {
		return fmt.Sprintf("暗影船坞 · %d/10", s.Tier)
	}
	return [...]string{"断讯的押运船", "信使的遗书", "弃置的观测塔", "最后的驳船"}[s.Log.Stage-1]
}
func (s surveySite) clueGoal() string {
	switch farKind(s.Way) {
	case artifact:
		return "带上遗迹解析器，读取琥珀底片。"
	case dataVault:
		return "带上数据解析器，回收遗留的航路记录。"
	}
	if s.Clear >= s.Rooms {
		return "警戒已解除，返回末层收取补给。"
	}
	if s.Log == nil || s.Log.Parts == 1 {
		return "通过加速轨道，清理末层警戒并回收封存货物。"
	}
	return [...]string{
		"在残骸附近找到货运清单，追查失踪船队。",
		"穿过残存护航队，检查信使留下的航行记录。",
		"从观测塔回收求救信号，查找失踪的驳船。",
		"解除最后一层警戒，在驳船附近打捞特殊补给。",
	}[s.Log.Stage-1]
}

func followSector(start, first, seed int, finale bool) int {
	band := nightClass(first)
	best, weight := -1, -1
	for _, v := range nearbyGates(start, 6) {
		if v.Jumps < 2 || schoolSpace(v.Realm) || first == v.Realm {
			continue
		}
		next := nightClass(v.Realm)
		score := int(riftMix(v.Realm, seed) % 1000)
		if finale && next > band || !finale && next == band {
			score += 1500
		}
		if next > band+1 {
			score -= 300
		}
		if score > weight {
			best, weight = v.Realm, score
		}
	}
	return best
}
func (h *clearingHouse) newClue(p *pilot, s surveySite, now int64) {
	if !validSector(s.Realm) || schoolSpace(s.Realm) || !s.live(now) {
		return
	}
	leg := itinerary{Origin: s.Realm, First: s.Realm, Stage: 1, Parts: 1, Arc: s.ID}
	kind := expeditionTrail
	draw := riftMix(int(s.ID), int(pilotPhase(p.ID)))
	grade := min(10, s.Tier+2)
	switch farKind(s.Way) {
	case skirmish, recess:
		if draw%4 != 0 {
			return
		}
		if farKind(s.Way) == recess {
			leg.Parts = 4
			grade = min(10, s.Tier+1)
		}
	case expeditionTrail:
		if s.Owner != p.ID || s.Log == nil || s.Log.Stage >= s.Log.Parts {
			return
		}
		if draw%2 != 0 {
			p.notice("远征结束 · 此处的记录未能指向下一站")
			return
		}
		leg.Arc, leg.Stage, leg.Parts, leg.First = s.Log.Arc, s.Log.Stage+1, s.Log.Parts, s.Log.First
		grade = min(10, s.Tier+1)
	case artifact, dataVault:
		if s.Detector < 5080 || s.Detector > 5082 || draw%10 != 0 {
			return
		}
		kind = farKind(s.Way)
	default:
		return
	}
	dest := followSector(s.Realm, leg.First, int(draw>>3), leg.Stage == 4)
	if dest < 0 {
		return
	}
	next := h.createSite(dest, kind, grade, now)
	next.Owner, next.Until, next.Log = p.ID, now+86400, &leg
	h.setSite(next)
	p.notice(fmt.Sprintf("远征日志 · %s %d/%d · %s · 24 小时内有效", next.title(), leg.Stage, leg.Parts, realmName(dest)))
}
func (s surveySite) bonusCargo(items stockpile, i int) {
	if s.Log == nil {
		return
	}
	if farKind(s.Way) == expeditionTrail {
		if i != s.Rooms || s.Log.Stage < s.Log.Parts {
			return
		}
		items.add(pickArticle("prize", "rune"), s.Log.Parts)
		items.add(pickArticle("prize", "permit"), 1)
	} else if i != 0 {
		return
	}
	// A full group of lines for a small vessel, delivered as tradable cargo.
	weather := int(riftMix(int(s.Log.Arc), s.Realm) % 5)
	tier := clamp(s.Tier/2, 1, 5)
	items.add(byBranch["filament"][7*weather+tier], 3)
}
func (s surveySite) trailReport() trailMessage {
	t := trailMessage{Name: s.title(), Sector: s.Realm, Code: tagFor(s.ID, s.Realm), Until: s.Until,
		Ref: s.ID, Stage: 1, Parts: 1, Security: geo.Stars[s.Realm].Security, Goal: s.clueGoal(), Jumps: -1,
		Ready: s.clearing(s.Way+s.Rooms) && farKind(s.Way) == expeditionTrail, Class: s.accessSize(), Tier: s.Tier}
	if s.Log != nil {
		t.Stage, t.Parts = s.Log.Stage, s.Log.Parts
		t.Start = realmName(s.Log.Origin)
	}
	return t
}
func calculateLegs(q *surveySheet) {
	if !validSector(q.Realm) || len(q.Paths) == 0 {
		return
	}
	var done [SectorCount]bool
	var dist [SectorCount]uint16
	var worst [SectorCount]float64
	var via [SectorCount]int
	from := q.Realm
	done[from] = true
	worst[from] = geo.Stars[from].Security
	line := []int{from}
	for i := 0; i < len(line); i++ {
		current := line[i]
		for _, next := range geo.Stars[current].Links {
			w := min(worst[current], geo.Stars[next].Security)
			if done[next] {
				if dist[next] == dist[current]+1 && w > worst[next] {
					worst[next] = w
					via[next] = current
				}
				continue
			}
			done[next] = true
			via[next] = current
			dist[next] = dist[current] + 1
			worst[next] = w
			line = append(line, next)
		}
	}
	for i, t := range q.Paths {
		if done[t.Sector] {
			q.Paths[i].Jumps = int(dist[t.Sector])
			q.Paths[i].Low = worst[t.Sector]
			path := make([]int, 1+dist[t.Sector])
			goal := t.Sector
			for j := len(path) - 1; j >= 0; j-- {
				path[j] = goal
				goal = via[goal]
			}
			q.Paths[i].Route = path
		}
	}
}
func (h *clearingHouse) departClue(p *pilot, c Command, now int64) string {
	z := p.grid
	if !validSector(z.realm()) || farKind(z.info.Orbit) == abyss {
		return "请先返回常规星系"
	}
	for _, s := range h.Sites {
		if s.ID != c.Ref || s.Realm != z.realm() || !s.hasClue() || s.Owner != p.ID || !s.live(now) || !s.occupied() {
			continue
		}
		if !z.pathAllowed(p, s.Way) || !z.departSignal(p, s.Way, c.RangeKM) {
			return "暂时无法前往远征入口"
		}
		return ""
	}
	return "本地没有这条有效的远征坐标"
}
