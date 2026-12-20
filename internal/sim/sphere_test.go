package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"testing"
	"time"
)

func readyDictor(t *testing.T, w *World, p *pilot, hull, charge int) {
	t.Helper()
	p.deliverHull(hull)
	w.Command(p.ID, Command{Op: "board", Item: hull})
	if p.Active != hull {
		t.Fatal("board dictor", p.notices)
	}
	p.setEquipment(fittedShip{Hull: hull, Core: p.Fit})
	p.setStats()
	p.restore()
	if charge != 0 {
		armGun(t, w, p, 0, sphereBay, charge, 9)
	}
}
func dictorPair(t *testing.T, w *World, ids []string, system, hull, charge int, docked bool) (*pilot, *pilot) {
	t.Helper()
	p := slotPilot(t, w, ids[0], system, 0)
	p.Credits = 480_000_000
	p.Institute = newFaculty(w.now())
	for i, c := range harbors.Courses {
		if c.Bridge == 0 {
			p.Institute.Points[i] = courseThreshold(i, 5)
			p.Institute.Injected[i] = true
		}
	}
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	readyDictor(t, w, p, hull, charge)
	b := slotPilot(t, w, ids[1], system, 0)
	b.Institute = p.Institute.copy()
	b.Ranks = p.Ranks
	b.setEquipment(fittedShip{Hull: 0, Core: b.Fit})
	b.setStats()
	b.restore()
	if !docked {
		systemsAway(t, w, p, 28, 18)
		systemsAway(t, w, b, 36, 18)
		p.ship.Z, b.ship.Z = 6, 6
	}
	return p, b
}
func probeExercise(t *testing.T, hull, charge int) (*World, *pilot, *pilot, *int64) {
	t.Helper()
	w := New()
	clock := justiceClock(w)
	*clock = time.Now().Unix()
	w.millis = func() int64 { return *clock * 1000 }
	p, b := dictorPair(t, w, []string{"pilot", "companion"}, 1090, hull, charge, false)
	if p.grid.info.Security > 0 {
		t.Fatal(p.grid.info.Security)
	}
	return w, p, b, clock
}
func sphereLaunch(p *pilot) Command {
	c := launchDevice(p, 0)
	q := p.magazine(0)
	c.Price, c.Charge = q.Units, q.ID
	return c
}
func TestSphereRegistry(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	a := product(sphereBay)
	if !slices.Equal(a.Flight.Ships, []int{52, 53, 54, 55}) || a.n("cycleMS") != 5000 || a.early("reloadTime") != 300 || a.n("magazine") != 15000 || a.n("cpu") != 100 || a.n("mw") != 1 || a.n("drawGJ") != 0 || canLoop(a) {
		t.Fatal(a)
	}
	if !slices.Equal(a.Need, preflight{{137, 1}, {34, 5}}) {
		t.Fatal("launch skills", a.Need)
	}
	for h := range hullCount {
		fit := fittedShip{Hull: h}
		for _, id := range []int{sphereBay, -sphereBay} {
			_, why := fit.inspectSlots(p.Ranks, p.mind, p, meterRack{0: id})
			if (why == "") != (h >= 52 && h <= 55) {
				t.Fatal("fitting", h, id, why)
			}
			if _, why = fit.inspectSlots(p.Ranks, p.mind, p, meterRack{0: sphereBay, 1: id}); why == "" {
				t.Fatal("second bay", h, id)
			}
		}
	}
	for i, row := range [][4]int{{3, 20000, 600, 0}, {3, 10000, 900, 0}, {5, 15000, 10, -20}} {
		b := product(broadSphere + i)
		if !marketItem(b.ID) || mounted(b.ID) != nil || !chargeMatches(a, b) || roundsIn(a, b) != row[0] || b.n("radiusM") != row[1] || probeTicks(b.ID) != row[2] || b.n("velocity") != row[3] || !slices.Equal(b.Need, preflight{{94, 3}}) {
			t.Fatal("probe", b)
		}
	}
	for i := range harbors.Articles {
		b := &harbors.Articles[i]
		if chargeMatches(a, b) != sphereRound(b.ID) || chargeMatches(b, product(broadSphere)) != (b == a) {
			t.Fatal("charge leak", b.ID)
		}
	}
}

func TestSphereCoverage(t *testing.T) {
	for _, id := range []int{broadSphere, narrowSphere} {
		t.Run(fmt.Sprint(id), func(t *testing.T) {
			w, p, q, clock := probeExercise(t, 52, id)
			z := p.grid
			origin := p.position()
			cmd := sphereLaunch(p)
			q.course("align", "target")
			fireDevice(t, w, p, cmd)
			if q.Action != "idle" || !z.insideNet(p, *clock) || !z.insideNet(q, *clock) || p.magazine(0).Units != 2 || p.Energy != 100 {
				t.Fatal("bubble did not intercept", q.Action, q.notices, p.notices)
			}
			radius := product(id).n("radiusM")
			if read := z.readNet(q, *clock); read.Depth != 1 || read.Margin != 8000-radius || read.Source == "" {
				t.Fatal("read", read)
			}
			fields := z.localProbeFields()
			if len(fields) != 1 {
				t.Fatal(fields)
			}
			f := fields[0]
			e := z.objects[probeID(f.ID)]
			if e == nil || !e.Immortal || z.signature(e) != 90 || e.HP != 1000 || e.Variant != id || flightCenter(e) != origin || z.liability(q, e, *clock) != forbidden {
				t.Fatal("actor", e)
			}
			_, active := z.activeFields()
			if len(active) != 1 || active[0].Left != probeTicks(id) || active[0].Kind != "interdiction" || active[0].Radius != radius {
				t.Fatal(active)
			}
			q.ship.Z = origin.z + float64(radius)/1000
			q.ship.X = origin.x
			if !z.insideNet(q, *clock) {
				t.Fatal("edge")
			}
			q.ship.Z += .001
			if z.insideNet(q, *clock) {
				t.Fatal("outside")
			}
			q.ship.Z = origin.z
			if _, ok := z.leaveField(p, *clock); !ok {
				t.Fatal("no exit")
			}
			steps(w, 25)
			w.Command(p.ID, cmd)
			if p.magazine(0).Units != 2 {
				t.Fatal("replay spent second round")
			}
			w.shiftRealm(p, mouth{1090, gateGrid(1090, geo.Stars[1090].Links[0])}, 16)
			if z == p.grid || z.world.hub.Probes[f.ID].HP != 1000 || z.objects[e.ID] != e {
				t.Fatal("carrier departure removed charge")
			}
			steps(w, probeTicks(id)-26)
			if !z.insideNet(q, *clock) || z.objects[e.ID] != e {
				t.Fatal("early expiry", w.frame)
			}
			w.Tick(nil)
			if z.insideNet(q, *clock) || len(z.localProbeFields()) != 0 || len(w.hub.Probes) != 0 || z.objects[e.ID] != nil {
				t.Fatal("late expiry", w.frame)
			}
		})
	}
}

func TestSphereImpulse(t *testing.T) {
	w, p, q, _ := probeExercise(t, 55, washSphere)
	z := p.grid
	v := q.drive().limit
	fireDevice(t, w, p, sphereLaunch(p))
	if len(z.localProbeFields()) != 1 || z.insideNet(q, w.now()) || z.readNet(p, w.now()).Depth != 0 {
		t.Fatal("speed field inhibited warp")
	}
	steps(w, 9)
	if q.field != nil || q.drive().limit != v {
		t.Fatal("premature web")
	}
	q.ship.X = p.ship.X + 15
	w.Tick(nil)
	if len(z.probeActors) > 0 || len(w.hub.Probes) > 0 || q.systems == nil || q.systems.wash != 150 || q.field == nil || q.field.wash != 150 || q.foldHeld() || q.scrambled() || math.Abs(q.drive().limit-.8*v) > .001 || p.field == nil || p.field.wash != 150 {
		t.Fatal("impulse", z.readSignals(q), v, q.drive().limit)
	}
	q.ship.X = p.ship.X + 15.001
	steps(w, 15)
	if q.field.wash != 135 {
		t.Fatal("leaving field cancelled debuff")
	}
	fireDevice(t, w, p, sphereLaunch(p))
	steps(w, 10)
	if q.field.wash != 125 || p.field.wash != 150 || p.field.web != .8 {
		t.Fatal("refresh or boundary", q.field, p.field)
	}
	q.ship.X = p.ship.X + 1
	steps(w, 124)
	if q.field.wash != 1 {
		t.Fatal("last tick")
	}
	steps(w, 1)
	if q.field != nil || p.field.wash != 25 || q.drive().limit != v {
		t.Fatal("late arrival affected", q.field, p.field)
	}
	steps(w, 25)
	if p.field != nil {
		t.Fatal("residue")
	}
}

func TestSphereBlast(t *testing.T) {
	w, p, q, _ := probeExercise(t, 53, broadSphere)
	fireDevice(t, w, p, sphereLaunch(p))
	z := q.grid
	f := z.localProbeFields()[0]
	original := w.hub.nets.current.Load()
	if z.blastProbes(p.position().add(axis3{2.001, 0, 0}), 2, 1000) != 0 || z.blastProbes(p.position(), 1, 999) != 1 || w.hub.Probes[f.ID].HP != 1 || z.objects[probeID(f.ID)].HP != 1 {
		t.Fatal("partial damage")
	}
	if z.blastProbes(p.position(), 1, 1) != 1 || len(z.probeActors) != 0 || len(w.hub.Probes) != 0 || z.insideNet(q, w.now()) {
		t.Fatal("field remained")
	}
	if len((*original)[mouth{z.realm(), z.info.Orbit}]) != 1 || (*original)[mouth{z.realm(), z.info.Orbit}][0].Integrity != 1000 {
		t.Fatal("altered historical geometry")
	}
}

func TestSphereColdStart(t *testing.T) {
	w, p, q, clock := probeExercise(t, 54, narrowSphere)
	fireDevice(t, w, p, sphereLaunch(p))
	z := q.grid
	id := z.localProbeFields()[0].ID
	steps(w, 11)
	image := w.hub.frozen()
	steps(w, 14)
	if image.Probes[id].Left != 889 || w.hub.frozen().Probes[id].Left != 875 {
		t.Fatal("capture alias")
	}
	data, err := json.Marshal(image)
	if err != nil {
		t.Fatal(err)
	}
	next := New()
	nextClock := justiceClock(next)
	*nextClock = *clock + 4
	known := map[string]string{p.ID: p.ship.Name, q.ID: q.ship.Name}
	if err := next.Restore(data, known); err != nil {
		t.Fatal(err)
	}
	if next.hub.Probes[id].due != 880 {
		t.Fatal("restore", next.hub.Probes[id])
	}
	steps(next, 880)
	if len(next.hub.Probes) > 0 || len(next.hub.nets.fields(z.realm(), z.info.Orbit)) > 0 {
		t.Fatal("expiry in empty universe")
	}
	old := image.Probes[id]
	for i := 0; i < 7; i++ {
		bad := old
		switch i {
		case 0:
			bad.Owner = "unknown"
		case 1:
			bad.Item = sphereBay
		case 2:
			bad.HP = 1001
		case 3:
			bad.Left = 901
		case 4:
			bad.At[0] = 1e9
		case 5:
			bad.System = -1
		case 6:
			bad.System = 0
		}
		image.Probes[id] = bad
		if image.validate(known) == nil {
			t.Error("accepted invalid record", i)
		}
	}
}

func TestSphereReceipt(t *testing.T) {
	w, p, q, _ := probeExercise(t, 53, broadSphere)
	z := p.grid
	base := sphereLaunch(p)
	for j := 0; j < 13; j++ {
		c := base
		switch j {
		case 0:
			c.Ref++
		case 1:
			c.Pulse = 2
		case 2:
			c.Charge = washSphere
		case 3:
			c.Origin++
		case 4:
			c.Slot = 7
		case 5:
			c.RunID = 4
		case 6:
			c.Price--
		case 7:
			c.Value++
		case 8:
			c.Note = "delayed"
		case 9:
			c.Mode = "criminal"
		case 10:
			c.Target = q.ID
		case 11:
			c.Item++
		case 12:
			c.Party = []string{p.ID}
		}
		w.Command(p.ID, c)
		if len(w.hub.Probes) != 0 || p.magazine(0).Units != 3 || p.systems != nil && p.systems.slots[0].ID != 0 {
			t.Fatal("invalid command released probe", j)
		}
	}
	for _, security := range []float64{.1, .4, .5, 1} {
		z.info.Security = security
		w.Command(p.ID, base)
		if len(w.hub.Probes) > 0 || p.magazine(0).Units != 3 {
			t.Fatal("empire", security)
		}
	}
	z.info.Security = 0
	supplyShip(t, p, washSphere, 10)
	var read systemsBoard
	if err := json.Unmarshal(z.readSystems(p, q.ID, w.now()), &read); err != nil {
		t.Fatal(err)
	}
	if len(read.Slots) != 1 || read.Slots[0].Gun == nil || read.Slots[0].Gun.Capacity != 3 || read.Slots[0].Reach != 20000 || read.Slots[0].Buff != 600 || read.Slots[0].Delay != 0 || read.Stock[washSphere] != 10 || read.Slots[0].CanRepeat {
		t.Fatal("status", read)
	}
	fireDevice(t, w, p, base)
	w.Command(p.ID, gunFeed(p, 0, washSphere))
	if p.Load[washSphere] != 10 || p.magazine(0).ID != broadSphere {
		t.Fatal("reload during cycle")
	}
	steps(w, 24)
	w.Command(p.ID, sphereLaunch(p))
	if p.magazine(0).Units != 2 {
		t.Fatal("early discharge")
	}
	steps(w, 1)
	fireDevice(t, w, p, sphereLaunch(p))
	steps(w, 25)
	fireDevice(t, w, p, sphereLaunch(p))
	steps(w, 25)
	if len(w.hub.Probes) != 3 || p.magazine(0) != (chamberLoad{}) || z.readNet(q, w.now()).Depth != 3 {
		t.Fatal("magazine emptied", p.magazine(0), z.readNet(q, w.now()))
	}
	w.Command(p.ID, sphereLaunch(p))
	if len(w.hub.Probes) != 3 {
		t.Fatal("phantom round")
	}
	oldRef := p.Equipment.Order
	cmd := gunFeed(p, 0, washSphere)
	w.Command(p.ID, cmd)
	if p.Equipment.Order != oldRef+1 || p.Load[washSphere] != 5 || p.magazine(0).Units != 5 || p.systems == nil || !p.systems.slots[0].Reloading || p.systems.slots[0].Left != 300 {
		t.Fatal("sixty second reload", p.notices)
	}
	w.Command(p.ID, cmd)
	if p.Load[washSphere] != 5 {
		t.Fatal("duplicate reload")
	}
	steps(w, 299)
	w.Command(p.ID, sphereLaunch(p))
	if p.magazine(0).Units != 5 {
		t.Fatal("armed before 60s")
	}
	steps(w, 1)
	fireDevice(t, w, p, sphereLaunch(p))
	if p.magazine(0).Units != 4 {
		t.Fatal("not armed")
	}
}
func TestSphereResumption(t *testing.T) {
	for _, round := range []int{broadSphere, narrowSphere, washSphere} {
		t.Run(fmt.Sprint(round), func(t *testing.T) {
			w, p, q, now := probeExercise(t, 52, round)
			fireDevice(t, w, p, sphereLaunch(p))
			steps(w, 2)
			back := screenReload(t, w, now, 1)
			a, b := back.registry[p.ID], back.registry[q.ID]
			n := a.systems
			if n == nil || n.slots[0].Left != 18 || a.magazine(0) != p.magazine(0) || len(a.grid.probeActors) != 1 || len(back.hub.Probes) != 1 {
				t.Fatal("bad resumption", n, a.magazine(0))
			}
			if round == washSphere {
				steps(back, 3)
				if b.field == nil || b.field.wash == 0 {
					t.Fatal("restored pulse", b.position(), b.notices)
				}
				cold := screenReload(t, back, now, 5)
				c := cold.registry[b.ID]
				steps(cold, 1)
				if c.field == nil || c.field.wash != 124 {
					t.Fatal("cold wash", c.field, c.controlView(false))
				}
			} else if !b.grid.insideNet(b, *now) {
				t.Fatal("restored bubble")
			}
		})
	}
}
func TestSphereReloadReceipt(t *testing.T) {
	w, p, _, now := probeExercise(t, 53, narrowSphere)
	supplyShip(t, p, washSphere, 8)
	before := p.Freight
	w.Command(p.ID, gunFeed(p, 0, washSphere))
	if p.magazine(0).Units != 5 || p.Load[washSphere] != 3 || p.Load[narrowSphere] != 9 || p.Freight != before {
		t.Fatal("mixed custody", p.Load, p.magazine(0))
	}
	back := screenReload(t, w, now, 19)
	a := back.registry[p.ID]
	if a.systems == nil || a.systems.slots[0].Left != 205 || !a.systems.slots[0].Reloading || a.Load[washSphere] != 3 {
		t.Fatal("reload lockout", a.controlView(false))
	}
	steps(back, 204)
	back.Command(a.ID, sphereLaunch(a))
	if a.magazine(0).Units != 5 {
		t.Fatal("relog exploit")
	}
	steps(back, 1)
	fireDevice(t, back, a, sphereLaunch(a))
}

func TestSphereGateApproach(t *testing.T) {
 for _, pass:=range []string{"early", "drag", "late", "removed","shuttle","pulse"} {
 t.Run(pass,func(t *testing.T){
  charge:=broadSphere
  if pass=="pulse" {charge=washSphere}
  w,p,q,_:=probeExercise(t,54,charge)
  if pass=="shuttle"{q.Active=204}
  dest,way,end,d:=makeNetGate(t,w,q,"auto")
  offset:=91.
  if pass=="early"{offset=-91}
  center:=end.add(d.mul(offset))
  w.placeInRealm(p,mouth{1090,way},center)
  fire:=func(){
   t.Helper()
   w.Command(p.ID,sphereLaunch(p))
   if len(w.hub.Probes)!=1||len(p.grid.probeActors)!=1{t.Fatal("not deployed",p.notices)}
  }
  if pass!="late"{fire()}
  w.Command(q.ID,gateOrderForTest(1090,dest,true))
  if q.Action!="spool"||q.voyage.After!="jump"{t.Fatal("gate",q.Action,q.notices)}
  switch pass{
  case "late":fire()
  case "removed":
   if p.grid.blastProbes(p.position(),2,1000)!=1{t.Fatal("missing blast")}
  }
  for i:=0;i<1000&&q.Action=="spool";i++{steps(w,1)}
  if q.Action!="cross"||q.Inbound==nil{t.Fatal("missing course",q.Action,q.notices)}
  intercept:=q.Inbound.Intercept
  switch pass{
  case "late","shuttle","pulse":
   if intercept!=nil||q.voyage.After!="jump"{t.Fatal("unwanted capture",intercept,q.voyage)}
   return
  }
  if intercept==nil||intercept.Shift!=int((offset-20)*1000)||q.voyage.After!=""||q.GateMode!=""{t.Fatal("wrong gate intercept",intercept,q.voyage)}
  finishAtExit(t,w,q,way)
  if q.Action=="jump"||q.Docked||math.Abs(q.position().sub(center).length()-20)>.002{t.Fatal("bad edge",q.position(),q.Action)}
 })
 }
}
