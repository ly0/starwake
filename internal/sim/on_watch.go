package sim

// A completed case can leave one visible unit on a public grid. The
// second outing in that grid can receive a faster response. Two minutes
// is a Starwake design choice. No closed case or offender is broadcast.
const watchMillis = 120_000

type watchReading struct {
	ID    string `json:"id"`
	Until int64  `json:"untilMs"`
	Delay int64  `json:"seconds"`
}

type localWatch struct {
	watchReading
	hull *npc
}

// Membership changes own World.mu. The step worker otherwise owns this
// grid's watch. Other grids read only the root expiry, never a ship or ID.
func (z *sector) leaveWatch(a *npc) {
	if a == nil || a.Flag != "police" || z.info.Security < .5 || midAddress(z.info.Orbit) {
		return
	}
	now := z.world.millis()
	z.clearExpiredWatch(now)
	end := now + watchMillis
	if z.watch == nil {
		// dock() has released the pursuer. Keep its identity and motion so
		// the last pursuit sample leads continuously into deceleration.
		a.Target, a.Action = "", "idle"
		a.Fire, a.Flare, a.Barrier = "", false, false
		a.cooldown = 0
		z.watch = &localWatch{
			watchReading: watchReading{ID: a.ID, Until: end},
			hull:         a,
		}
		z.objects[a.ID] = &a.Entity
		z.watch.Delay = z.responseSeconds()
	} else {
		// There is only one watch slot per grid. A second settlement
		// extends the duty of the existing unit without duplicating it.
		z.watch.Until = max(z.watch.Until, end)
	}
	home := &z.world.sectors[z.info.ID]
	for last := home.watchExpires.Load(); end > last; last = home.watchExpires.Load() {
		if home.watchExpires.CompareAndSwap(last, end) {
			break
		}
	}
	z.fresh, z.visibilityChanged = true, true
}

func (z *sector) clearExpiredWatch(now int64) {
	post := z.watch
	if post == nil || post.Until > now {
		return
	}
	if z.objects[post.ID] == &post.hull.Entity {
		delete(z.objects, post.ID)
	}
	z.watch = nil
	z.fresh, z.visibilityChanged = true, true
}

func (z *sector) watchTick() {
	if z.watch == nil {
		return
	}
	z.clearExpiredWatch(z.world.millis())
	if z.watch == nil {
		return
	}
	a := z.watch.hull
	z.chargeOfficer(a)
	if a.helm.velocity.length() < .00001 {
		a.helm = npcHelm{}
		return
	}
	a.helm.advance(z.trafficSpace(&a.Entity), &a.Entity, npcDrive(4, 3600), axis3{})
}
