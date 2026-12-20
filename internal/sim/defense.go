package sim

import "math"

// An encounter's lineage describes the available craft, patrol doctrine,
// and uniforms. All rolls are pinned to the stored site and chamber.
type wardGroup struct {
	Banner                          string `json:"banner"`
	Detail                          string `json:"detail"`
	flavor, pressure, bearing, tier int
	split                           bool
	waves                           int
}

const (
	wardShoal = iota
	wardToll
	wardFoundry
	wardPrivateer
	wardAutomata
	wardCrystal
	wardTide
	wardPrism
	wardHollow
	wardLattice
	wardDistillery
	wardMirror
)

var lineages = [...]struct{ name, summary string }{
	{"远礁游群", "轻型机动舰占多数，倾向分散环绕。"},
	{"旧港关防队", "多用重型舰封锁轨道，护盾较厚。"},
	{"铸潮工程团", "维修舰会优先照顾受损更重的同伴。"},
	{"流明私掠队", "成对行动，常有快速增援。"},
	{"无声织群", "无护盾，装甲自行复原。会重新选择威胁，可能转向在场无人机。"},
	{"光珀回声", "轻型舰数量较多，容易受局部环境塔影响。"},
	{"落潮编队", "使用重型舰拦截，护盾较厚。"},
	{"千面守卫", "喜欢结队航行，维修舰支援前锋。"},
	{"空壳信使", "偏好高速机动，可能转向在场无人机。"},
	{"网格守望者", "以坚固的装甲和增援守住转接门。"},
	{"琉砂缉私团", "第一批护卫沿外缘展开，第二批携带修复舰和重型守望舰。"},
	{"镜港密卫", "修复舰跟随首批拦截舰，第二波重型舰队从侧翼增援。"},
}

func groupFor(s surveySite, way int) *wardGroup {
	if !s.guards(way) {
		return nil
	}
	kind := farKind(way)
	seed := int(riftMix(int(s.ID)+2523, way))
	pressure := 1 + (s.Tier-1)/4
	var which int
	switch {
	case kind == chemicalLab:
		which = wardDistillery
	case kind == digitalLab:
		which = wardMirror
	case kind == dispatchSite:
		which = caseWard[s.Mission.variant()]
		pressure = 2
	case kind == abyss:
		which = wardCrystal + (int(riftMix(int(s.ID), 2914)%5)+s.Weather+farStage(way)*2)%5
		pressure = 1 + s.Tier/3
	case s.Realm >= SectorCount:
		which = wardAutomata
		pressure = clamp((nightClass(s.Realm)+1)/2, 1, 3)
		if nightClass(s.Realm) == 13 || kind == outcrop || kind == frostField {
			pressure = 1
		}
	default:
		star := geo.Stars[s.Realm]
		which = int(riftMix(star.Group, star.Region+481) % 4)
		if kind == derelict {
			which = wardFoundry
		}
	}
	f := lineages[which]
	headline := f.summary
	if s.splitWatch() {
		headline = "多舰分配锁定目标，近身环绕。只锁定舰船，不攻击无人机。"
	}
	return &wardGroup{f.name, headline, which, pressure, seed, s.Tier, s.splitWatch(), s.watchWaves()}
}
func (v *wardGroup) pattern(wave int) []int {
	// Each entry selects one of the existing server-driven behaviour roles.
	if v.flavor == wardDistillery || v.flavor == wardMirror {
		return v.labWing(wave)
	}
	out := []int{1, 1}
	choice := (v.bearing + wave) % 3
	switch wave {
	case 1:
		if v.tier > 0 && (v.flavor == wardToll || v.flavor == wardTide || v.flavor == wardLattice && choice == 1) {
			out = []int{2}
		}
		if v.pressure >= 2 {
			out = append(out, 1)
		}
		if v.pressure >= 3 {
			out = append(out, 2)
		}
	case 2:
		switch v.flavor {
		case wardToll, wardTide, wardLattice:
			out = []int{2, 1}
		case wardShoal, wardCrystal, wardHollow:
			out = []int{1, 1, 1}
		case wardPrivateer:
			out = []int{1, 2}
		default:
			out = []int{2, 3}
		}
		if v.pressure >= 2 {
			out = append(out, 1+choice%2)
		}
		if v.pressure >= 3 {
			out = append(out, 3)
		}
	case 4:
		if v.waves == 4 {
			return []int{1, 3, 2, 1}
		}
	case 3:
		if v.waves == 4 {
			return []int{4}
		}
		out = []int{4}
		if v.pressure >= 2 {
			out = append(out, 3)
		}
		if v.pressure >= 3 {
			out = append(out, 2)
		}
		if v.pressure >= 2 && (v.flavor == wardShoal || v.flavor == wardPrivateer || v.flavor == wardHollow) {
			out = append(out, 1)
		}
	}
	return out
}
func (v *wardGroup) parameters(variant int) (string, int, int) {
	body := [...]int{0, 62, 126, 66, 346}[variant]
	shield := [...]int{0, 11, 36, 18, 112}[variant]
	switch v.flavor {
	case wardAutomata:
		body += shield
		shield = 0
	case wardToll, wardTide:
		shield += shield / 3
	case wardLattice:
		body += body / 8
	case wardHollow, wardShoal:
		if variant == 1 {
			body = 55
		}
	}
	return v.Banner + " · " + [...]string{"", "巡游", "护卫", "修复", "守望"}[variant], body, shield
}
func (v *wardGroup) deploy(wave int, add func(string, int, int, int, float64)) {
	craft := v.pattern(wave)
	phase := float64((v.bearing+wave*67)%360) * math.Pi / 180
	for i, variant := range craft {
		name, body, shield := v.parameters(variant)
		add(name, variant, body, shield, phase+2*math.Pi*float64(i)/float64(len(craft)))
	}
}
func (v *wardGroup) offset(e *Entity, angle float64) {
	radius := 5. + float64((v.bearing+e.Variant*47)%4) + float64(v.pressure-1)*1.8
	e.X, e.Y, e.Z = radius*math.Cos(angle), radius*math.Sin(angle), 1.5*math.Cos(angle*1.5)
}
func (r *encounter) automata() bool { return r.ward != nil && r.ward.flavor == wardAutomata }
func (z *sector) wardMend(r *encounter, a *npc, frame uint64) {
	if r.automata() && a.HP > 0 && a.HP < a.MaxHP && frame%15 == uint64(a.Variant) && z.energize(&a.Entity, 1) {
		// Active armour maintenance is bounded. The support vessel can
		// restore other entities through the regular repair simulation.
		z.mendVessel(&a.Entity, &a.Entity, 1+r.ward.pressure)
	}
}

// Independent sentries may change focus between pilots and active craft.
// A return order, loss of control or departure removes this option.
func (z *sector) patrolAir(r *encounter, a *npc, prey *pilot) bool {
	if r.ward == nil || r.ward.distributed() || !r.automata() && r.ward.flavor != wardHollow || a.Variant != 1 {
		return false
	}
	var target *sortie
	var unit *airUnit
	best := min(12., distance(&a.Entity, &prey.ship)+2)
	for j := range prey.Bay.Units {
		u := &prey.Bay.Units[j]
		d := prey.air[u.Serial]
		if d == nil || d.HP <= 0 || d.mode != "engage" && d.mode != "assist" || d.Target == "" {
			continue
		}
		if d.mode == "engage" && z.objects[d.Target] == nil {
			continue
		}
		gap := distance(&a.Entity, &d.Entity)
		if d.ID == a.Target {
			gap -= 1
		}
		if gap < best {
			target, unit, best = d, u, gap
		}
	}
	if target == nil {
		return false
	}
	a.Action, a.Target = "attack", target.ID
	_, close := z.follow(a, &target.Entity, npcDrive(1, 1900), 5.5)
	if close && a.cooldown == 0 && z.energize(&a.Entity, 2) {
		z.breakWing(prey, unit, target, 2+2*r.ward.pressure, &a.Entity, "pulse")
		a.cooldown = 10
	}
	return true
}
