package sim

import (
	"encoding/json"
	"strings"
	"sync"
	"testing"
)

type vaultTrial struct {
	*claimTrial
	key int64
}

func siloField(t *testing.T, w *World, now *int64, opened bool) *vaultTrial {
	t.Helper()
	r := orbitalTrial(t, w, now, true)
	trial := &vaultTrial{claimTrial: r}
	h := &w.hub
	for _, b := range orbitalView(t, r, 0).Ports {
		if b.Material == 0 {
			continue
		}
		x := h.yard(b.Port, *now).clone()
		if trial.key != 0 {
			x.Silo = siloClock{Open: *now + 3300}
			h.publishYard(x)
			continue
		}
		trial.key = x.ID
		x.Silo = siloClock{Open: *now - 300}
		if opened {
			x.Silo.Damage = 27500
		}
		h.publishYard(x)
		for i, p := range r.p {
			visitHook(t, w, p, x, 8+float64(i)*3)
			p.notices = nil
			p.face = p.face.turned(axis3{-1, 0, 0})
			p.dirty()
		}
		r.p[0].grid.checkYards(0)
	}
	if trial.key == 0 {
		t.Fatal("no fixture")
	}
	steps(w, 5)
	return trial
}
func (r *vaultTrial) contact() *Entity { return r.p[0].grid.objects[siloID(r.key)] }
func (r *vaultTrial) linkBeam(i int) Command {
	p := r.p[i]
	x := r.hub.Yards[r.key]
	c := Command{Op: "siphon", Target: siloID(r.key), Ref: r.key, RunID: x.Silo.Open, Mode: "start", Origin: p.sector + 1, Item: p.Active, Value: siloLink}
	if x.reagents(&r.hub, p.ID) {
		c.Value /= 2
	}
	return c
}
func (r *vaultTrial) openBeam(t *testing.T, i int) {
	t.Helper()
	c := r.linkBeam(i)
	p := r.p[i]
	r.Command(p.ID, c)
	run := r.hub.thefts[r.key]
	if run == nil || p.tapped != r.key || run.Pilot != p.ID || run.End != *r.tm+int64(c.Value) {
		t.Fatal("not connected", run, p.notices)
	}
}
func TestSiloPublicAndPrivateTimetable(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), false)
	h := &w.hub
	x := h.Yards[r.key]
	q := x.Silo.Open
	if !x.Silo.live(q) || x.Silo.live(q-1) || !x.Silo.live(q+7199) || x.Silo.live(q+7200) || !x.Silo.public(q-7200) || x.Silo.public(q-7201) {
		t.Fatal("window edges")
	}
	for i, p := range r.p {
		if m := h.siloCard(x, p.ID, false, q-7201); (m.Open != 0) != (i == 1) || m.Authorized != (i == 1) {
			t.Fatal("privacy", m)
		}
		if m := h.siloCard(x, p.ID, true, q-7201); m.Open != q {
			t.Fatal("grid schedule hidden")
		}
	}
	if len(h.openings(*r.tm, r.p[1].ID, true)) < 2 || len(h.openings(*r.tm, r.p[0].ID, true)) != 0 {
		t.Fatal("private list")
	}
	var snapshot struct {
		Raids []raidLanding `json:"raids"`
	}
	if err := json.Unmarshal(w.atlas(*r.tm, r.p[0].ID), &snapshot); err != nil || len(snapshot.Raids) < 2 || snapshot.Raids[0].Open != q || snapshot.Raids[1].Open <= *r.tm {
		t.Fatal(err, snapshot)
	}
	// An older public customs agreement is not a new reagent grant.
	guest := x.clone()
	guest.Profile = 0
	if guest.reagents(h, r.p[0].ID) || !guest.reagents(h, r.p[1].ID) {
		t.Fatal("unsafe default")
	}
	first := x.drawWindow(x.Finish)
	centre := 0
	for i := range 2048 {
		sample := x.clone()
		sample.ID = int64(i + 1)
		tick := sample.drawWindow(x.Finish).Open
		if tick-x.Finish < 3*siloDay || tick-x.Finish >= 4*siloDay {
			t.Fatal("draw", tick)
		}
		delta := (tick - int64(x.Timer)*3600 + siloDay) % siloDay
		if min(delta, siloDay-delta) <= 10800 {
			centre++
		}
	}
	if centre < 1270 || centre > 1520 {
		t.Fatal("unexpected dispersion", centre)
	}
	guest.Silo = first
	guest.Timer = (guest.Timer + 9) % 24
	if guest.raidWindow(first.Open+7199) != first {
		t.Fatal("redrew scheduled hour")
	}
	missed := guest.raidWindow(first.Open + 7200 + 100*siloDay)
	for guest.Silo.closes() <= first.Open+7200+100*siloDay {
		guest.Silo = guest.raidWindow(guest.Silo.closes())
	}
	if missed != guest.Silo {
		t.Fatal("skipping time changed schedule")
	}
	// The exposed stock persists over a missed window. Nothing can empty it through a form.
	owner := r.p[1]
	v := planetFlux(x.Realm, x.Planet)
	visitHook(t, w, owner, x, 2)
	req := workRequest{Action: "yardGather", Ticket: x.ID, Count: 1, Mode: "free"}
	denyDeck(t, w, owner, v.Material, req)
	req.Mode = "secured"
	visitHook(t, w, r.p[2], x, 2)
	denyDeck(t, w, r.p[2], v.Material, req)
	doDeck(t, w, owner, v.Material, req)
	u := h.Yards[x.ID]
	if u.Secured != x.Secured-1 || u.Surplus != x.Surplus {
		t.Fatal("wrong bay")
	}
	due := u.Silo.closes()
	next := h.yard(u.ID, due)
	if next.Silo.Open < due+3*siloDay || next.Surplus < u.Surplus || next.Silo.Damage != 0 {
		t.Fatal("lost stored reagents")
	}
}
func TestSiloShieldAndCargo(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), false)
	h, p := &w.hub, r.p[0]
	obj := r.contact()
	z := p.grid
	if obj == nil || obj.Immortal || obj.Shield != siloShield || z.signature(obj) != 400 || !z.canAttack(p, obj) {
		t.Fatal("target", obj)
	}
	acquireForTest(t, z, p, obj)
	x := h.Yards[r.key]
	before := x.Wounds
	host := z.posts[x.ID]
	z.resolveCivil(p, obj, 27000, "pulse", &p.ship)
	if obj.Shield != 3000 || h.Yards[r.key].Wounds != before || host.Shield != host.plating.Left[0] {
		t.Fatal("separate shield", obj, host)
	}
	w.Command(p.ID, r.linkBeam(0))
	if p.tapped != 0 {
		t.Fatal("opened at 10 percent")
	}
	z.resolveCivil(p, obj, 1, "pulse", &p.ship)
	p.velocityAt(axis3{3, 2, 0})
	r.openBeam(t, 0)
	if !p.shiftLocked() || !p.dockLocked() || p.Speed != 1000 || p.drive().limit > 1 {
		t.Fatal("motion lock", p.Speed)
	}
	p.rest()
	for _, op := range []string{"slip", "transferOrbit", "spool", "jump", "dock", "cloak", "veil", "boardEmpty", "eject"} {
		if !z.held(p, op, *r.tm) {
			t.Fatal("escape", op)
		}
	}
	for _, mode := range []string{"through", "bridge", "abyss", "joinAbyss", "step", "exit", "yard"} {
		q := sounding(t, w, p, Command{Mode: mode, Ref: r.yard}, false)
		if !strings.Contains(q.Status, "试剂") {
			t.Fatal(mode, q.Status)
		}
	}
	run := h.thefts[r.key]
	now := *r.tm
	for _, dt := range []int64{1, 119, 120, 299, 300, 599} {
		*r.tm = now + dt
		steps(w, 5)
		target := 0
		if dt >= 120 {
			target++
		}
		if dt >= 300 {
			target++
		}
		if run.sent != target || h.thefts[r.key] != run || len(h.Wrecks) != 0 {
			t.Fatal("wrong stage", dt, run.sent, p.notices)
		}
	}
	*r.tm = now + 600
	snapshot := h.yard(x.ID, *r.tm)
	steps(w, 5)
	v := h.Yards[x.ID]
	if v.Secured != snapshot.Secured || v.Surplus != 0 || v.Silo.Open <= *r.tm || !obj.Immortal || len(h.Wrecks) != 1 || p.siphoning() {
		t.Fatal("settlement", v.Secured, snapshot.Secured, v.Surplus, len(h.Wrecks))
	}
	var can *flightWreck
	for _, b := range h.Wrecks {
		can = b
	}
	key := planetFlux(x.Realm, x.Planet).Material
	if can.Stacks[key] != snapshot.Surplus || !can.Lot.Packed || !can.Lot.Released || p.Load[key] != 0 || can.Reagent != key {
		t.Fatal("cargo manifest", can)
	}
	r.reload(t)
	w = r.World
	h = &w.hub
	q := r.p[2]
	box := q.grid.find(can.entityID())
	if box == nil || !strings.Contains(box.Name, "试剂货柜") {
		t.Fatal("cargo container lost")
	}
	nearLoss(q, box, 2.51)
	take := Command{Mode: "takeWreck", Ref: can.ID, Target: box.ID, Trade: 1, Note: "stack", Slot: key, Price: 1}
	sounding(t, w, q, take, false)
	nearLoss(q, box, 2.45)
	prior := q.Cargo
	q.Cargo += q.room()
	all := take
	all.Note = "all"
	all.Price, all.Slot = 0, 0
	sounding(t, w, q, all, false)
	if q.Load[key] != 0 || h.Wrecks[can.ID].Revision != 1 || h.Wrecks[can.ID].Stacks[key] != snapshot.Surplus {
		t.Fatal("full hold consumed cargo")
	}
	q.Cargo = prior
	sounding(t, w, q, take, true)
	if q.Load[key] != 1 || h.Wrecks[can.ID].Stacks[key] != snapshot.Surplus-1 {
		t.Fatal("cargo transfer", q.Load)
	}
	sounding(t, w, q, take, false)
	*r.tm = can.Lot.Expiry
	steps(w, 25)
	if h.Wrecks[can.ID] != nil {
		t.Fatal("expired container still present")
	}
}
func TestSiloMutualExclusionAndBreak(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), true)
	h := &w.hub
	x := h.Yards[r.key]
	var wg sync.WaitGroup
	for i, p := range r.p {
		req := r.linkBeam(i)
		wg.Add(1)
		go func() { defer wg.Done(); w.Command(p.ID, req) }()
	}
	wg.Wait()
	beam := h.thefts[r.key]
	if beam == nil {
		for _, u := range r.p {
			t.Log(u.Docked, u.Active, u.Action, u.notices)
		}
		t.Fatal("nobody acquired")
	}
	for _, p := range r.p {
		if (p.tapped == r.key) != (beam.Pilot == p.ID) {
			t.Fatal("multiple links")
		}
	}
	u := w.registry[beam.Pilot]
	target := r.contact()
	u.ship.X = target.X + target.rim() + u.ship.rim() + 30.01
	u.ship.Y, u.ship.Z = target.Y, target.Z
	steps(w, 5)
	if h.thefts[r.key] != nil || u.ReleaseSilo != *r.tm+120 || u.tapped != 0 || h.Yards[r.key].Surplus != x.Surplus {
		t.Fatal("leash")
	}
	r.reload(t)
	u = r.registry[beam.Pilot]
	if !u.siphoning() || !u.shiftLocked() {
		t.Fatal("reload escaped cooldown")
	}
	*r.tm += 120
	steps(r.World, 5)
	if u.siphoning() {
		t.Fatal("release")
	}
	visitHook(t, r.World, r.p[1], x, 6)
	r.openBeam(t, 1)
	if !r.hub.thefts[r.key].Friendly || r.hub.thefts[r.key].sent != 2 {
		t.Fatal("expedited alarm")
	}
	user := r.p[1]
	data := r.Leave(user.ID)
	if r.hub.thefts[r.key] != nil || len(data) < 1 {
		t.Fatal("disconnect held a slot")
	}
	if err := r.JoinClient(user.ID, user.ship.Name, 0, data, "s3", 143); err != nil || !r.registry[user.ID].siphoning() {
		t.Fatal("reconnect", err)
	}
}

func TestSiloCredentialsAndArms(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), false)
	p, z := r.p[0], r.p[0].grid
	obj := r.contact()
	w.Command(p.ID, Command{Op: "attack", Target: obj.ID, Origin: p.sector + 1, Item: z.info.Orbit})
	steps(w, 1)
	if p.contactFor(obj.ID) == nil || obj.Shield != siloShield {
		t.Fatal("lock timing", p.Action, p.notices)
	}
	for range 600 {
		steps(w, 1)
		if obj.Shield < siloShield {
			break
		}
	}
	if obj.Shield >= siloShield {
		t.Fatal("no volley", p.Action, p.notices)
	}
	p.stopAt(obj.ID)
	acquireForTest(t, z, p, obj)
	z.resolveCivil(p, obj, siloShield-1, "pulse", &p.ship)
	if obj.HP != siloShield || obj.Shield != 0 || obj.Immortal {
		t.Fatal("no destructible frame", obj)
	}
	c := r.linkBeam(0)
	for _, mutate := range []func(*Command){
		func(q *Command) { q.Origin++ }, func(q *Command) { q.Item++ }, func(q *Command) { q.RunID++ },
		func(q *Command) { q.Target = postID(q.Ref) }, func(q *Command) { q.Ref++ }, func(q *Command) { q.Value /= 2 },
	} {
		q := c
		mutate(&q)
		w.Command(p.ID, q)
		if p.tapped != 0 {
			t.Fatal("forged connection", q)
		}
	}
	h := &w.hub
	x := h.Yards[r.key]
	d := &permitBench{t: t, w: w, p: r.p[1], f: h.Permits.Profiles[x.Profile]}
	d.send(Command{Mode: "createList", Note: "驻点护航"})
	d.l = h.Permits.Lists[h.Serial]
	if d.l == nil {
		t.Fatal("grant list", d.p.notices)
	}
	d.member(pilotKey(p.ID), 1)
	d.grant("customs", 0)
	if x.reagents(h, p.ID) {
		t.Fatal("customs leaked")
	}
	d.grant("reagents", 0)
	w.Command(p.ID, c)
	if p.tapped != 0 {
		t.Fatal("stale duration")
	}
	if !x.reagents(h, p.ID) || !z.siloInfo(p, *r.tm).Friendly {
		t.Fatal("no expedited access")
	}
	r.openBeam(t, 0)
	d.member(pilotKey(p.ID), 0)
	steps(w, 5)
	if p.tapped != 0 || p.ReleaseSilo != *r.tm+120 || h.Yards[x.ID].Surplus != x.Surplus {
		t.Fatal("grant not revoked")
	}
	*r.tm = x.Silo.closes() - siloLink + 1
	steps(w, 5)
	w.Command(p.ID, r.linkBeam(0))
	if p.tapped != 0 {
		t.Fatal("too late to finish")
	}
	*r.tm = x.Silo.closes()
	steps(w, 5)
	if obj.Silo.Open <= *r.tm || obj.Shield != siloShield || !obj.Immortal || z.canAttack(p, obj) {
		t.Fatal("expired window", obj)
	}
}

func TestSiloStructureAndAlarms(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), true)
	z, e := r.p[0].grid, r.contact()
	body := z.solid()
	if body.model == nil || body.model.reach != e.rim() || body.model.count < 36000 || body.center != (axis3{e.X, e.Y, e.Z}) {
		t.Fatal("wrong surface", body, e)
	}
	hits, open := 0, 0
	for i := -20; i <= 20; i++ {
		for j := -20; j <= 20; j++ {
			pos := body.center.add(axis3{float64(i) * .021, float64(j) * .021, -.55})
			ray := axis3{z: 1.1}
			hit := body.cast(pos, ray, .003)
			if !hit.hit() {
				open++
				continue
			}
			if hit.fraction < .1 || hit.fraction > .9 || hit.normal.length() < .99 {
				t.Fatal(hit)
			}
			hits++
		}
	}
	if hits < 180 || open < 400 {
		t.Fatal("solid angles", hits, open)
	}
	star := z.realm()
	nearby := map[int]int{star: 0}
	a := geo.Stars[star].Links[0]
	for _, one := range geo.Stars[star].Links {
		nearby[one] = 1
	}
	second, third := -1, -1
	for n := range nearby {
		if n == star {
			continue
		}
		for _, two := range geo.Stars[n].Links {
			if _, seen := nearby[two]; !seen {
				second = two
				break
			}
		}
	}
	for n := range SectorCount {
		if !validPort(n) || schoolSpace(n) || n == star {
			continue
		}
		if _, seen := nearby[n]; seen {
			continue
		}
		found := false
		for _, j := range geo.Stars[n].Links {
			if _, ok := nearby[j]; ok {
				found = true
			}
		}
		if !found {
			third = n
			break
		}
	}
	if second < 0 || third < 0 {
		t.Fatal("insufficient distance")
	}
	list := []*pilot{r.p[2], slotPilot(t, w, "first", a, 0), slotPilot(t, w, "second", second, 0), slotPilot(t, w, "third", third, 0)}
	notice := func(message string, expected ...bool) {
		t.Helper()
		for i, p := range list {
			actual := false
			for _, s := range p.notices {
				actual = actual || strings.Contains(s, message)
			}
			if actual != expected[i] {
				t.Fatal("wrong reach", i, p.notices)
			}
			p.notices = nil
		}
	}
	for _, p := range list {
		p.notices = nil
	}
	r.openBeam(t, 0)
	steps(w, 5)
	notice("余量仓被接入", true, false, false, false)
	*r.tm += 120
	steps(w, 5)
	notice("余量仓被接入", false, true, false, false)
	*r.tm += 180
	steps(w, 5)
	notice("余量仓被接入", true, true, true, false)
	w.Command(r.p[0].ID, Command{Op: "siphon", Mode: "break", Ref: r.key, Target: e.ID})
	if r.p[0].tapped != 0 || r.p[0].ReleaseSilo != *r.tm+120 {
		t.Fatal("voluntary severance")
	}
	r.openBeam(t, 1)
	steps(w, 5)
	notice("授权舰船接入余量仓", true, true, true, false)
}

func TestSiloHostLoss(t *testing.T) {
	w := New()
	r := siloField(t, w, justiceClock(w), true)
	p, z, h := r.p[0], r.p[0].grid, &r.hub
	r.openBeam(t, 0)
	x := h.Yards[r.key].clone()
	x.Wounds = x.hullLayers()
	x.Wounds[2]--
	h.publishYard(x)
	body := z.syncPost(x, *r.tm)
	z.damagePost(p, &body.Entity, 1, &p.ship, "pulse")
	steps(w, 5)
	if z.coldStore != nil || z.objects[siloID(x.ID)] != nil || z.solid().model != nil || h.Yards[x.ID] != nil || p.tapped != 0 || p.ReleaseSilo != *r.tm+siloExit || len(h.thefts) > 0 {
		t.Fatal("orphaned after impact", p.tapped, p.ReleaseSilo, len(h.thefts))
	}
	if len(h.Wrecks) > 1 {
		t.Fatal("stock duplicated")
	}
	for _, can := range h.Wrecks {
		if !can.Lot.Released || can.Stacks[planetFlux(x.Realm, x.Planet).Material] != x.Surplus+x.Secured {
			t.Fatal("partial host loss")
		}
	}
	r.reload(t)
}
