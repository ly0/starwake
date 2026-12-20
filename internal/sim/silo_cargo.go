package sim

import (
	"fmt"
)

type siloAlarm struct {
	source, reach int
	text          string
}

// Queue cross-grid notices while holding the ledger. Never take a second
// grid lock in a weapons callback. The world drains this queue between steps.
func (h *clearingHouse) raiseAlarm(x *stead, run *raidBeam, hops int, now int64) {
	run.sent = hops
	level := "余量仓被接入"
	if run.Friendly {
		level = "授权舰船接入余量仓"
	}
	label := fmt.Sprintf("%s · %s %d 号行星 · %s · 剩余 %d 分钟", level, realmName(x.Realm), x.Planet, x.Title, (run.End-now+59)/60)
	h.alarms = append(h.alarms, siloAlarm{x.Realm, hops, label})
	if run.Start == now {
		if g := h.Network.Charters[x.Corporation]; g != nil {
			g.note(now, x.Realm, label, 0)
		}
	}
}
func (w *World) notifyOrbits() {
	h := &w.hub
	h.Lock()
	calls := h.alarms
	h.alarms = nil
	h.Unlock()
	for _, call := range calls {
		stars := map[int]bool{call.source: true}
		if call.reach > 0 {
			for _, s := range geo.Stars[call.source].Links {
				stars[s] = true
				if call.reach == 2 {
					for _, q := range geo.Stars[s].Links {
						stars[q] = true
					}
				}
			}
		}
		if call.reach == 1 {
			delete(stars, call.source)
		}
		for _, p := range w.registry {
			z := p.grid
			if !stars[z.realm()] {
				continue
			}
			z.Lock()
			p.notice(call.text)
			p.fresh = true
			z.Unlock()
		}
	}
}

func (z *sector) dropReagents(h *clearingHouse, x *stead, who string, n int, now int64) {
	if n <= 0 || !x.collects() {
		return
	}
	k := planetFlux(x.Realm, x.Planet).Material
	// Use the existing public can and manifest transfer machinery. There is no
	// direct delivery to the linking ship and no private first pick.
	at := x.siloPoint()
	at.z += 1.6
	role, _ := wreckClass(0)
	v := &flightWreck{
		ID: h.next(), System: x.Realm, Orbit: x.Way, Born: now, Face: initialHeading,
		Revision: 1, Reagent: k, Stacks: map[int]int{k: n},
		Lot: recoveryLot{Claim: who, Released: true, Packed: true, HP: 30, Role: role, Expiry: now + wreckLifetime,
			Rest: [3]float64{z.clamp(at.x), z.clamp(at.y), z.clamp(at.z)}},
	}
	if h.Wrecks == nil {
		h.Wrecks = map[int64]*flightWreck{}
	}
	h.Wrecks[v.ID] = v
	z.attachWreck(v, now)
}
