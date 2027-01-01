package sim

const daystarTargets = "定向末日只能锁定旗舰和旗舰级货舰。攻击建筑请改用舰炮或导弹"

// The same hull check is used for inspection, activation and discharge.
// A structure with the same signature as a capital is still a structure.
func (z *sector) daystarHull(e *Entity) bool {
	if e == nil || e.Kind != "player" {
		return false
	}
	q := z.players[e.ID]
	return q != nil && e == &q.ship && (capital(q.Active) || freighter(q.Active))
}

func (z *sector) aimDaystar(p *pilot, e *Entity, r *systemRun) string {
	if !z.daystarHull(e) {
		return daystarTargets
	}
	if !z.hasFix(p, e) {
		return "定向末日需要持续锁定目标"
	}
	if risk := z.liability(p, e, z.world.now()); risk == forbidden || risk != r.risk || !p.Safety.permits(risk) {
		return "该目标的交战授权不足"
	}
	r.source = e
	return ""
}
