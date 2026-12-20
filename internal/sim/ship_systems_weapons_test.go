package sim

import (
	"fmt"
	"math"
	"testing"
)

func TestShipSystemsAreaWeapons(t *testing.T) {
	for k := 7644; k <= 7671; k++ {
		t.Run(fmt.Sprint(k), func(t *testing.T) {
			a := product(k)
			w, p, _ := systemHull(t, a.Flight.Ships[0])
			mountSystem(t, w, p, 0, k)
			if a.Role == "pike" {
				mountSystem(t, w, p, 1, 7619)
				supplyShip(t, p, 7689, 250)
			}
			fuel, n, _ := p.systemBill(a, 0)
			supplyShip(t, p, fuel, n)
			systemsAway(t, w, p, -80, 65)
			z := p.grid
			z.info.Security = 0
			q := systemsMate(t, w, p, "rival", 156, 20)
			far := systemsMate(t, w, p, "east", 8, 49)
			far.ship.Y -= 60
			if a.Role == "sweep" {
				far.ship.Y += 35
			}
			c := launchDevice(p, 0)
			c.Target = q.ID
			if a.Role == "daystar" {
				c.Target = far.ID
				w.Command(p.ID, c)
				c.Target = q.ID
				w.Command(p.ID, c)
				if p.Energy != 100 || p.systems != nil {
					t.Fatal("illegal direct strike")
				}
				targetDevice(t, w, p, &q.ship)
			}
			if a.Role == "pike" {
				w.Command(p.ID, c)
				if p.Energy != 100 || p.systems != nil {
					t.Fatal("without siege")
				}
				fireDevice(t, w, p, launchDevice(p, 1))
			}
			if a.Role == "sweep" {
				c.Note = far.ID
			}
			if a.Role == "weather" {
				c.Target = ""
			}
			r := fireDevice(t, w, p, c)
			if n > 0 && (p.Load[fuel] != 0 || fuel >= saltStart && fuel <= saltStart+3 && p.Engine.Tanks[p.Active][fuel-saltStart] != 0) {
				t.Fatal("fuel debit", fuel, n, p.Load)
			}
			if a.Role == "weather" {
				if q.fieldEffect("weather") != a || far.fieldEffect("weather") != a || p.fieldEffect("weather") != a || !p.dockLocked() || p.anchored() {
					t.Fatal("weather effect", r)
				}
				steps(w, r.Length)
				if p.fieldEffect("weather") != nil || q.fieldEffect("weather") != nil {
					t.Fatal("weather persisted")
				}
				return
			}
			if a.Branch != "remotePulse" && (!p.anchored() || p.systems.exhaust < 600) {
				t.Fatal("firing lock")
			}
			wait := r.Delay
			zones, _ := z.activeFields()
			if wait == 0 || len(zones) != 1 || zones[0].Key != r.Key || zones[0].From == zones[0].To {
				t.Fatalf("no telegraph %v %v", zones, p.notices)
			}
			energy := q.Energy
			hp := q.Shield + q.Hull
			steps(w, wait-1)
			for _, fx := range z.effects {
				if fx.Burst != nil {
					t.Fatal("release during windup")
				}
			}
			if hp != q.Shield+q.Hull || q.Energy != energy || q.fieldEffect("remotePulse") != nil {
				t.Fatal("early damage")
			}
			steps(w, 1)
			var burst *fireZone
			for _, fx := range z.effects {
				if fx.Burst != nil {
					if burst != nil {
						t.Fatal("duplicate emission")
					}
					burst = fx.Burst
				}
			}
			if burst == nil || burst.Warmup != wait || burst.Delay != 0 || burst.Weapon != k || burst.Key != zones[0].Key || burst.From != zones[0].From || burst.Shape == "" || a.Role == "daystar" && burst.Mark != q.ID || a.Role == "cone" && burst.Half != 30 {
				t.Fatalf("discharge differs from warning %#v", burst)
			}
			switch {
			case a.Role == "daystar":
				if !q.inCapsule() {
					t.Fatalf("strike did not destroy combatant %d %v", q.Hull, q.notices)
				}
			case a.Branch == "remotePulse":
				if a.Role == "castDrain" {
					if q.Energy >= energy {
						t.Fatal("no capacitor loss")
					}
				} else if a.Role == "castHold" {
					if !z.insideNet(q, w.now()) || z.insideNet(far, w.now()) || q.fieldEffect("castHold") != nil {
						t.Fatal("projected field, not a ship debuff")
					}
					q.ship.X += 21
					if z.insideNet(q, w.now()) {
						t.Fatal("projected sphere followed ship")
					}
					steps(w, a.early("doomsdayAOEDuration"))
					if z.netContains(r.end, w.now()) || len(z.wakes) != 0 {
						t.Fatal("stale volume")
					}
				} else if a.Role == "castBlind" {
					if q.fieldEffect(a.Role) != nil && q.canSense(p.ID) {
						t.Fatal("jam")
					}
				} else if q.fieldEffect(a.Role) != a {
					t.Fatal("no effect", q.notices, p.notices)
				}
				if far.fieldEffect(a.Role) != nil {
					t.Fatal("range leakage")
				}
			default:
				if q.Hull+q.Shield >= hp {
					t.Fatal("no strike", q.Hull, q.Shield, q.notices, p.notices)
				}
				if a.Role == "pike" && (!q.dockLocked() || q.remoteRate() != .5 || !q.shiftLocked()) {
					t.Fatal("no suppression")
				}
				if a.Role == "sweep" {
					e := r.tip(a, a.early("doomsdayDamageDuration"))
					d := separationVector(&p.ship, &far.ship)
					if e.sub(r.start).separation(d) > 1e-5 {
						t.Fatal("incomplete sweep")
					}
				}
			}
			if a.Branch != "remotePulse" {
				steps(w, 150-wait)
				if p.systems.anchor != 0 || !r.Cold || r.Left < 1 || !p.dockLocked() {
					t.Fatal("recovery", r)
				}
			}
		})
	}
}
func TestShipSystemsEscapeCone(t *testing.T) {
	w, p, _ := systemHull(t, 192)
	mountSystem(t, w, p, 0, 7660)
	supplyShip(t, p, 7689, 2000)
	systemsAway(t, w, p, 0, 56)
	p.grid.info.Security = 0
	q := systemsMate(t, w, p, "runner", 12, 16)
	c := launchDevice(p, 0)
	c.Target = q.ID
	r := fireDevice(t, w, p, c)
	if !r.within(product(7660), q.position(), 0, 0) {
		t.Fatal("aim")
	}
	q.ship.Y -= 25
	steps(w, 150)
	if q.Shield != q.MaxShield || q.Hull != q.MaxHull || p.anchored() {
		t.Fatal("target tracking an area")
	}
}
func TestShipSystemsDanger(t *testing.T) {
	w, p, _ := systemHull(t, 192)
	mountSystem(t, w, p, 0, 7648)
	supplyShip(t, p, 7113, 50000)
	systemsAway(t, w, p, 0, 45)
	p.grid.info.Security = .3
	q := systemsMate(t, w, p, "peaceful", 156, 20)
	targetDevice(t, w, p, &q.ship)
	c := launchDevice(p, 0)
	c.Target = q.ID
	w.Command(p.ID, c)
	c.Mode = suspect
	w.Command(p.ID, c)
	if p.systems != nil || p.Energy != 100 || p.isotopes() != 50000 {
		t.Fatal("unauthorized blast")
	}
	p.Safety = safetyPartial
	r := fireDevice(t, w, p, c)
	w.Command(p.ID, Command{Op: "unlock", Target: q.ID, Item: p.grid.info.Orbit, Origin: p.sector + 1})
	steps(w, r.Delay)
	if q.Shield != q.MaxShield || p.Law.Suspect != 0 {
		t.Fatal("lost lock")
	}
}
func TestShipSystemsCommand(t *testing.T) {
	for charge := 7690; charge <= 7705; charge++ {
		t.Run(fmt.Sprint(charge), func(t *testing.T) {
			k := 7672
			for product(k).n("chargeType") != product(charge).Flight.Family {
				k++
				if k > 7676 {
					t.Fatal("family")
				}
			}
			w, p, _ := systemHull(t, 152)
			mountSystem(t, w, p, 0, k)
			mountSystem(t, w, p, 1, 7627)
			supplyShip(t, p, 7687, 750)
			supplyShip(t, p, charge, 1)
			systemsAway(t, w, p, -50, 70)
			q := systemsMate(t, w, p, "receiver", 144, 35)
			other := systemsMate(t, w, p, "other", 145, 20)
			fireDevice(t, w, p, launchDevice(p, 1))
			c := launchDevice(p, 0)
			c.Party = []string{p.ID, q.ID}
			c.Charge = 7687
			w.Command(p.ID, c)
			if p.systems.slots[0].ID != 0 || p.Load[charge] != 1 {
				t.Fatal("wrong charge")
			}
			c.Charge = charge
			fireDevice(t, w, p, c)
			payload := product(charge)
			id := int(payload.factor("warfareBuff1ID"))
			want := payload.factor("warfareBuff1Multiplier")
			// 60 s base, +50% specialist duration. The industrial
			// capital adds 5% mining or 3% shield per trained level.
			// The active core adds 30% mining strength, not duration.
			life := 450
			if k == 7674 {
				want *= 1.3 * 1.25
				life = 563
			} else if k == 7675 {
				want *= 1.15
				life = 518
			}
			if math.Abs(q.fleetValue(id)-want) > .00001 || p.Load[charge] != 0 || other.fieldEffect("orderAmmo") != nil {
				t.Fatal("payload", q.fleetValue(id), want)
			}
			q.broadcast(payload, 300, .7)
			if math.Abs(q.fleetValue(id)-want) > .00001 || len(q.systems.buffs) != 1 {
				t.Fatal("duplicate")
			}
			if q.systems.buffs[0].Left != life {
				t.Fatal("command life", q.systems.buffs[0], life)
			}
			steps(w, life-1)
			if q.fieldEffect("orderAmmo") == nil {
				t.Fatal("ended early")
			}
			steps(w, 1)
			if q.fieldEffect("orderAmmo") != nil {
				t.Fatal("expired command")
			}
		})
	}
}
func TestShipSystemsTow(t *testing.T) {
	w, p, _ := systemHull(t, 152)
	mountSystem(t, w, p, 0, 7643)
	systemsAway(t, w, p, -50, 65)
	q := systemsMate(t, w, p, "owner", 8, 25)
	v := lossTarget(t, w, q, p)
	targetDevice(t, w, p, &v.Entity)
	c := launchDevice(p, 0)
	c.Target = v.ID
	c.Pulse = 2
	c.Party = []string{q.ID, p.ID}
	before := v.X
	r := fireDevice(t, w, p, c)
	steps(w, 4)
	if math.Abs(v.X-before+2.4) > 1e-6 || v.Y != p.ship.Y || r.Left != 21 {
		t.Fatal("velocity", v.X, before, v.Y, p.ship.Y)
	}
	f := w.hub.Wrecks[v.recovered.Site]
	if f == nil || f.Lot.Rest[0] != v.X {
		t.Fatal("saved position")
	}
	steps(w, 21)
	if f.Lot.Rest[0] == v.X {
		t.Fatal("lot was not copy-on-write")
	}
}
