package sim

// All durations below are in 200 ms simulation steps. Real-time cutoffs
// and the immobilisation window use the same UTC clock as the other sites.
func (g *operationGrid) objective(z *sector, now int64) (bool, string) {
	v := g.record
	a := v.plan()
	if g.ally != nil && g.ally.HP <= 0 {
		return false, g.ally.Name + " 被击毁"
	}
	if v.Trigger&opRunnerLost != 0 {
		if v.Plan == opCustoms {
			return false, "未完成查验或拦截，货船已离境"
		}
		return false, "运输舰带着物资逃离了拦截区"
	}
	if v.Trigger&opCoreDown != 0 {
		return true, "主目标已摧毁"
	}
	if a.Rule == "head" && v.Trigger&opLeaderDown != 0 {
		return true, "领航舰已被击毁"
	}
	if v.Next > 0 {
		v.Next--
		if v.Next == 0 {
			g.deploy(z)
		}
	}
	empty := true
	for _, u := range g.raid.units {
		if u.HP > 0 {
			empty = false
			break
		}
	}
	extra := v.Wave < a.Waves && v.Next == 0
	if a.coastal() {
		return g.coastalObjective(extra)
	}
	switch a.Rule {
	case "sweep", "duel", "swarm", "head":
		if empty && v.Wave == a.Waves {
			return true, "航区已肃清"
		}
		if extra {
			if empty {
				v.Next = 20
			} else if a.Rule == "head" && v.Wave == 2 {
				v.Next = 125
			}
		}
	case "guard":
		if v.Plan == opAid {
			if v.Elapsed >= 150*5 {
				return true, "伤员已转运至安全航线"
			}
			if extra {
				v.Next = 165
			}
		} else if empty {
			if v.Wave == a.Waves {
				return true, "拖轮成功脱险"
			}
			if extra {
				v.Next = 25
			}
		}
	case "charge":
		if v.Energy >= 100 {
			if v.Repairing == 0 {
				v.Repairing = 25
				z.announce("蓄能完成 · 主炮将在 5 秒后开火")
			} else {
				v.Repairing--
				if v.Repairing == 0 {
					z.impact(g.ally, &g.raid.source.Entity, "nova", 0)
					for _, u := range g.raid.units {
						if u.HP > 0 {
							z.impact(g.ally, &u.Entity, "pulse", u.HP+u.Shield)
							g.shoot(z, nil, &u.Entity, u.HP+u.Shield)
						}
					}
					return true, "友军主炮击穿封锁线"
				}
			}
		} else {
			v.Repairing = 0
		}
		if extra {
			v.Next = 165
		}
	case "hack":
		if v.Window > 0 {
			v.Window--
			if v.Window == 0 {
				v.Codes = [2]int{}
				v.Errors = min(20000, v.Errors+1)
				z.announce("防护已恢复 · 请重新入侵两座发射器")
			}
		}
		if extra && (v.Window > 0 || v.Elapsed >= v.Wave*450) {
			v.Next = 105
		}
	case "mother", "bastion", "relay":
		if extra {
			if v.Wave == 1 && g.counts("node") < 2 {
				v.Next = 25
			}
			if v.Wave > 1 {
				for _, u := range g.raid.units {
					if g.meta[&u.Entity].Role == "core" && u.HP > 0 && u.HP*(a.Waves-1) <= u.MaxHP*(a.Waves-v.Wave) {
						v.Next = 15
						break
					}
				}
			}
		}
	case "haul", "recover":
		if _, units := v.freight(); v.Delivered == units {
			return true, "物资已全部交接"
		}
		if extra {
			if a.Rule == "recover" {
				v.Next = 230
			} else if g.counts("runner") == 0 {
				v.Next = 60
			}
		}
	case "mine":
		if v.Spent == [3]int{opRockLot, opRockLot, opRockLot} {
			return true, "全部矿壳已回收"
		}
		if extra {
			v.Next = 260
		}
	case "research":
		if v.Linked == 0 {
			return false, ""
		}
		// A disconnected capital cannot advance the uplink while wingmen
		// remain on grid. The UTC mission deadline keeps running. Once the
		// connection is established any eligible hull may guard the scan.
		if v.Synced < opContactSeconds {
			p := z.players[v.LinkPilot]
			g.carrierAbsent = p == nil
			if p == nil {
				return false, ""
			}
			if p.inCapsule() || p.Hull <= 0 || p.Active != v.LinkHull || p.crossing() || p.masked() || p.RelayKey.Site != v.ID || distance(&p.ship, g.ally) > 2.5 {
				return false, "连接舰已失去同步"
			}
			v.Synced = max(v.Synced, min(opContactSeconds, opContactSeconds+opReleaseSeconds-int(p.RelayKey.Fixed-now)))
			if v.Synced < opContactSeconds {
				return false, ""
			}
			v.Release = p.RelayKey.Fixed
		}
		present := false
		for _, p := range z.pilots {
			if !p.inCapsule() && eligible(z, p, g.raid, opPayKM) {
				present = true
				break
			}
		}
		if present && !g.jamming() {
			v.Scan++
			if v.Scan >= opScanSeconds*5 {
				return true, "已截获完整蜂群序列"
			}
			if extra && v.Scan >= [...]int{12, 114, 230, 360, 485}[v.Wave]*5 {
				g.deploy(z)
			}
		}
	}
	return false, ""
}
func (z *sector) tickOperation(frame uint64) {
	g := z.battle
	v, now := g.record, z.world.now()
	if v.Finish != 0 {
		if g.raid != nil {
			g.raid.Time = max(0, int(v.Finish+60-now)) * 5
		}
		return
	}
	success, why := false, ""
	if now >= v.Limit {
		why = "超过行动期限"
	} else {
		v.Elapsed = min(500000, v.Elapsed+1)
		g.updateRocks(z)
		if v.Plan == opDrives {
			g.driveScene(z)
		}
		// Damage, loss and criminal response can acquire the economic ledger.
		// Never dispatch combat while holding it.
		if v.Trigger&opCoreDown == 0 && !(v.plan().Rule == "head" && v.Trigger&opLeaderDown != 0) {
			g.moveEnemies(z, frame)
		}
		success, why = g.objective(z, now)
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	if old := h.Battles[v.key()]; old == nil || old.ID != v.ID || old.Finish != 0 {
		z.purgeOperation()
		return
	}
	if why != "" {
		g.settle(z, h, now, success, why)
		return
	}
	g.sync(z, now)
	g.store(z, h)
}
