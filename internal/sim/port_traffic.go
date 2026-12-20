package sim

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"slices"
)

// Authors export the same berths used to fit the exterior meshes. Rows
// contain the outer sill, the horizontal departure normal and the mouth
// width. Distances are in fractions of the actual installation radius.
//
//go:embed port_lanes.json
var doorSurvey []byte

var installedDoors = func() (doors [14][][6]float64) {
	if err := json.Unmarshal(doorSurvey, &doors); err != nil {
		panic(err)
	}
	for _, set := range doors {
		if len(set) < 3 {
			panic("missing yard doors")
		}
		for _, q := range set {
			if math.Abs(math.Hypot(q[3], q[4])-1) > 1e-7 || q[5] <= 0 {
				panic("bad port heading")
			}
		}
	}
	return doors
}()

// Variant 5 is a local civilian working boat. Class names the NPC model,
// independently of the player ship roster. Never reuse a pilotage ID, a
// scheduled interstellar line, or a player's commercial contract.
const portWorker = 5

type workerType struct {
	name                                         string
	model, drive, hull, shield, signature, speed int
}

var workers = [...]workerType{
	{"泊潮 · 货运", 10, 5, 180, 110, 230, 360},
	{"雁灯 · 接驳", 17, 1, 54, 38, 43, 870},
	{"鹭巡 · 巡检", 9, 4, 118, 88, 93, 680},
	{"礁鲸 · 补给", 16, 2, 155, 92, 170, 410},
	{"鲸灯 · 测绘", 18, 6, 138, 104, 192, 515},
}

func portJob(e *Entity) *workerType {
	if e != nil && e.Kind == "trader" && e.Variant == portWorker {
		for i := range workers {
			if e.Class == workers[i].model {
				return &workers[i]
			}
		}
	}
	return nil
}

type portRun struct {
	*npc
	inner, outer axis3
	job          *workerType
	next         uint64
	registration int
	disrupted    bool
	leg          int
	bay          int
}

type portApron struct {
	host *Entity
	body structure
	runs []portRun
}

type portFleet struct {
	docks  []*portApron
	live   map[string]*portRun
	serial uint64
	last   uint64
}

// Choose corridors once per installation. Cast a swept hull from open
// space back to the first solid face of the station or gate. Both ends
// lie on the near side of that face. Do not use the transponder as a
// central waypoint through the structure.
func workerFor(host *Entity, i int) *workerType {
	k := i % len(workers)
	if host.Kind == "station" {
		switch {
		case i < 4:
			k = 0
		case i%11 == 5:
			k = 3
		case i%13 == 7:
			k = 4
		case i%3 == 0:
			k = 2
		default:
			k = 1
		}
	}
	if host.Kind == "gate" {
		k = 1 + i%2
	}
	return &workers[k]
}

func (a *portApron) route(i int) portRun {
	host := a.host
	job := workerFor(host, i)
	r := portRun{job: job, bay: i + 1}
	clearance := portLibrary().traffic[job.model-8] + hullPadding + .065
	phase := float64(i) * 2.399963229728653
	if host.Kind == "habitat" {
		base := axis3{host.X, host.Y, host.Z}
		scale := host.rim()
		var door, axis axis3
		width := 1.
		if key := host.Variant - 5332; key >= 0 && key < len(installedDoors) {
			set := installedDoors[key]
			j := i % len(set)
			line, _ := berthDoor(host.Variant, host.Face, scale, j)
			r.bay = line.number
			door, axis, width = line.sill, line.out, line.width
		} else {
			t, u := math.Sincos(phase)
			axis = axis3{u, t, 0}
			door = axis.mul(scale)
		}
		// Sibling departures keep independent lanes. Place the entire
		// hull beyond the support plane, even with a long, wide barge.
		side := axis3{-axis.y, axis.x, 0}
		count := len(a.runs)
		n := 1
		if key := host.Variant - 5332; key >= 0 && key < len(installedDoors) {
			n = count / len(installedDoors[key])
		}
		rank := float64(i*n/count) - .5*float64(n-1)
		lane := rank * min(1.65, max(.74, width*.12))
		r.inner = base.add(door).add(axis.mul(clearance)).add(side.mul(lane))
		run := min(31., 7+.17*scale) + float64(i%4)*.81
		r.outer = r.inner.add(axis.mul(run)).add(side.mul(lane * .96)).add(axis3{z: run * .16 * math.Cos(phase)})
	} else {
		r.inner, r.outer = a.workLane(i, clearance)
	}
	return r
}

// A closed segment, not just the boat's location at dispatch. In
// particular, reserve the launch mouths even while a boat is inside.
func laneDistance2(start, end, point axis3) float64 {
	v := end.sub(start)
	u := point.sub(start)
	t := min(1., max(0., u.dot(v)/max(v.dot(v), 1e-18)))
	d := u.sub(v.mul(t))
	return d.dot(d)
}

// Squared closest distance between two swept centre lines. For skew
// lines the interior minimum is the common perpendicular. For parallel
// or disjoint runs one of the four end points gives the minimum.
func laneSeparation2(a, b, c, d axis3) float64 {
	v, w := b.sub(a), d.sub(c)
	n := v.cross(w)
	u := c.sub(a)
	f := n.dot(n)
	if f > 1e-14 {
		t, s := u.cross(w).dot(n), u.cross(v).dot(n)
		if t >= 0 && t <= f && s >= 0 && s <= f {
			k := u.dot(n)
			return k * k / f
		}
	}
	return min(laneDistance2(a, b, c), laneDistance2(a, b, d), laneDistance2(c, d, a), laneDistance2(c, d, b))
}

// A loading wall may run along just one side of the bay. Try a spoke
// weighted by hull width first, then look for an unused section of quay.
// Reserve whole trajectories even during the period between shifts.
func (a *portApron) servicePier(i int, clearance float64, hub axis3) (axis3, axis3) {
	// Split the circumference in proportion to hull widths. Even the small
	// boats stay outside the clear throat. An open side can lead all the way
	// to the lower freight deck instead of stopping at the height of a rim.
	const radius = stationBoreM*.0005 + .51
	const depth = (stationLeadM + stationDepthM) * .001
	arc, total := 0., 0.
	for j := range a.runs {
		width := portLibrary().traffic[workerFor(a.host, j).model-8] + hullPadding + .036
		if j == i {
			arc = total + width*.5
		}
		total += width
	}
	first := arc*2*math.Pi/total + float64(a.host.Variant)*.39
	out := a.body.outbound()
	up := out.cross(a.body.x)
	limit := trafficPad("", a.host).sub(hub).length() - 1.46
	spread := min(.84, (limit-radius)*.65) * (.65 + .35*math.Cos(float64(i)*2.396))
	for turn := 0; turn < 192; turn++ {
		sn, cs := math.Sincos(first + float64(turn)*2.399963229728653)
		side := a.body.x.mul(cs).add(up.mul(sn))
		outer := radius + spread
		if turn > 0 {
			near := stationBoreM*.0005 + clearance + .036
			outer = near + min(1.65, limit-near-.018)*math.Mod(float64(turn)*.43857936, 1)
		}
		span := min(math.Sqrt(max(0, limit*limit-outer*outer)), 3.4+1.63*math.Sin(1.917*float64(i+turn)))
		if turn > 0 {
			span *= .28 + .72*math.Sin(1.493*float64(turn))
		}
		leave := hub.add(side.mul(outer)).add(out.mul(span))
		// A projection that only grazes a truss with the safety margin
		// does not provide a working surface for the actual vessel.
	heading:
		for _, end := range [...]float64{radius, radius + .49, radius - .17, radius + 1.25, radius + 2.7, radius + 4.6} {
			target := hub.add(side.mul(end)).sub(out.mul(depth + 1.1))
			delta := target.sub(leave)
			hit := a.body.cast(leave, delta, clearance)
			if !hit.hit() {
				continue
			}
			dir := delta.direction()
			step := delta.length()*hit.fraction - .025
			enter := leave.add(dir.mul(step))
			if step <= .5 || !a.body.cast(enter, dir.mul(.38), clearance-.065).hit() {
				continue
			}
			for j := 0; j < i; j++ {
				other := &a.runs[j]
				gap := clearance + portLibrary().traffic[other.job.model-8] + hullPadding
				if laneSeparation2(enter, leave, other.inner, other.outer) < gap*gap {
					continue heading
				}
			}
			return enter, leave
		}
	}
	return axis3{}, axis3{}
}

func (a *portApron) workLane(i int, clearance float64) (axis3, axis3) {
	host := a.host
	hub := axis3{host.X, host.Y, host.Z}
	c := a.body.center
	from := c.sub(hub)
	if host.Kind == "station" {
		return a.servicePier(i, clearance, hub)
	}
	// Inspect the rim of the gate inside its survey orbit.
	limit := host.rim() + 3.96
	best := -1.
	var enter, leave axis3
	for j := 0; j < 384; j++ {
		// A low discrepancy set keeps the flight levels separated and gives
		// each type of station its own orientation. Retry a blocked heading
		// without moving any of the berths already allocated.
		k := i + j*len(a.runs)
		sn, cs := math.Sincos(float64(k)*2.399963229728653 + float64(host.Variant)*.39)
		h := 2*math.Mod(float64(k)*.43857936+.47, 1.) - 1
		tilt := math.Sqrt(1 - h*h)
		axis := a.body.world(axis3{cs * tilt, h, sn * tilt}).direction()
		v := from.dot(axis)
		reach := math.Sqrt(max(0., limit*limit-from.dot(from)+v*v)) - v
		if reach < 1.45 {
			continue
		}
		start := c.add(axis.mul(min(11.45, reach)))
		aim := c.add(axis.mul(.3))
		delta := aim.sub(start)
		hit := a.body.cast(start, delta, clearance)
		if !hit.hit() {
			continue
		}
		aim = start.add(delta.mul(hit.fraction)).add(axis.mul(.025))
		length := start.sub(aim).dot(axis)
		if length < .5 || a.body.occupied(start, clearance) ||
			!a.body.cast(aim, axis.mul(-.37), clearance-.065).hit() {
			continue
		}
		score := 1.
		for j := 0; j < i; j++ {
			r := &a.runs[j]
			gap := clearance + portLibrary().traffic[r.job.model-8] + .15
			score = min(score, laneSeparation2(aim, start, r.inner, r.outer)/(gap*gap))
			if score <= best {
				break
			}
		}
		if score > best {
			best, enter, leave = score, aim, start
			if best >= 1 {
				break
			}
		}
	}
	return enter, leave
}

func workerCount(z *sector, e *Entity) int {
	switch e.Kind {
	case "station":
		if z.info.Orbit == 0 {
			return 45
		}
		return 24
	case "gate":
		return 4
	case "habitat":
		k := e.Variant - 5332
		if k >= 0 && k < len(installedDoors) {
			return len(installedDoors[k]) * 3
		}
	}
	return 0
}

func (z *sector) staff(e *Entity) {
	n := workerCount(z, e)
	if n == 0 || z.resumeShift(e) {
		return
	}
	if z.portShips == nil {
		z.portShips = &portFleet{live: make(map[string]*portRun, n)}
	}
	f := z.portShips
	for _, d := range f.docks {
		if d.host == e {
			return
		}
	}
	a := &portApron{host: e, body: z.solid(), runs: make([]portRun, n)}
	f.docks = append(f.docks, a)
	for i := range a.runs {
		r := a.route(i)
		if r.inner == r.outer {
			a.runs = a.runs[:i]
			break
		}
		r.registration = 100 + (z.info.ID*413+z.info.Orbit*19+i*113)%900
		a.runs[i] = r
		a.begin(z, &a.runs[i], i, true)
	}
}

// Spawn only the initial in-progress shift along a run. Later departures
// always start from rest at the berth. Every sortie has a new object ID
// so old locks and queued weapon cycles cannot transfer to another hull.
func (a *portApron) begin(z *sector, r *portRun, i int, first bool) {
	f := z.portShips
	job := r.job
	place := r.inner
	r.leg, r.disrupted = 0, false
	heading := r.outer.sub(r.inner)
	if first {
		share := float64((i*61+z.info.ID*31+z.info.Orbit*13+35)%97+1) / 98
		place = place.add(heading.mul(share))
		if i%2 != 0 {
			r.leg = 2
			heading = heading.mul(-1)
		}
	}
	f.serial++
	id := fmt.Sprintf("hv%x-%x-%x-%x", z.info.ID, z.info.Orbit, z.launchFrame, f.serial)
	name := fmt.Sprintf("%s %03d", job.name, r.registration)
	action := "move"
	if r.leg == 2 {
		action = "dock"
	}
	r.npc = &npc{Entity: Entity{Kind: "trader", Variant: portWorker, Class: job.model, ID: id, Name: name, Target: a.host.ID, Action: action,
		Badge: fmt.Sprintf("%02d 号泊位", r.bay), Face: initialHeading.turned(heading), X: place.x, Y: place.y, Z: place.z,
		RimM: int(math.Ceil(portLibrary().traffic[job.model-8] * 1000)), HP: job.hull, MaxHP: job.hull, Shield: job.shield}}
	f.live[id] = r
	z.objects[id] = &r.Entity
	z.fresh = true
}

func (z *sector) retireRun(r *portRun, destroyed bool) {
	if r.npc == nil {
		return
	}
	for _, p := range z.pilots {
		p.cease(r.ID)
	}
	delete(z.objects, r.ID)
	delete(z.portShips.live, r.ID)
	delete(z.spectra, &r.Entity)
	r.next = z.launchFrame + uint64(32+r.registration%42)
	if destroyed {
		r.next = z.launchFrame + uint64(450+r.registration%150)
		r.registration = 100 + (r.registration-100+317)%900
	}
	r.npc = nil
	z.fresh = true
}

func (z *sector) unstaff(e *Entity) {
	if z.portShips == nil {
		return
	}
	f := z.portShips
	for i, a := range f.docks {
		if a.host != e {
			continue
		}
		for j := range a.runs {
			z.retireRun(&a.runs[j], false)
		}
		f.docks = slices.Delete(f.docks, i, i+1)
		return
	}
}

func (z *sector) staffPort() {
	if z.port.Kind == "station" {
		z.staff(&z.port)
	} else if z.gate.Kind == "gate" {
		z.staff(&z.gate)
	}
}

func (z *sector) portShip(e *Entity) *portRun {
	if z.portShips != nil && e != nil && e.Kind == "trader" && e.Variant == portWorker {
		if r := z.portShips.live[e.ID]; r != nil && &r.Entity == e {
			return r
		}
	}
	return nil
}

func (z *sector) showPortShips(show func(Entity)) {
	if z.portShips == nil {
		return
	}
	for _, a := range z.portShips.docks {
		for i := range a.runs {
			r := &a.runs[i]
			if r.npc != nil && r.HP > 0 {
				show(r.helm.visibleMotion(r.Entity))
			}
		}
	}
}

// A live worker uses the ordinary NPC acceleration and braking controller.
// Webs change its speed envelope. A damaged boat turns for its own berth,
// keeping its velocity through the reversal. Reaching the outer rendezvous
// entails a short loading/inspection stop, then an inbound trip.
func (z *sector) movePortShips(frame uint64) {
	if z.portShips == nil {
		return
	}
	z.portShips.last = frame
	z.advanceShift(frame, len(z.keels) > 0)
}

func (z *sector) advanceShift(frame uint64, trace bool) {
	for _, a := range z.portShips.docks {
		alert := z.reserveMouth(a.host.ID)
		for i := range a.runs {
			r := &a.runs[i]
			if r.npc == nil {
				if !alert && frame >= r.next {
					a.begin(z, r, i, false)
				}
				continue
			}
			if alert && r.leg != 2 {
				r.disrupted = true
				r.leg, r.Action = 2, "dock"
				r.helm.burn, r.helm.lane = manoeuvre{}, nil
			}
			if r.leg == 1 {
				if frame < r.next {
					continue
				}
				r.leg, r.Action = 2, "dock"
			}
			dest := r.outer
			if r.leg == 2 {
				dest = r.inner
			}
			goal := Entity{X: dest.x, Y: dest.y, Z: dest.z}
			prior := crewFix{axis3{r.X, r.Y, r.Z}, r.helm.velocity}
			drive := npcDrive(r.job.drive, float64(r.job.speed))
			// Each nominal route was swept in full during dispatch. A
			// deflection, an electronic effect or a hit invalidates that
			// guarantee until the next complete stop on the surveyed line.
			r.disrupted = r.disrupted || r.helm.lights&glanced != 0 || z.spectra[&r.Entity] != nil
			var at bool
			if r.disrupted {
				_, at = z.guideBerth(&r.helm, &r.Entity, &goal, drive, 0)
			} else {
				_, at = r.helm.land(freeFlight{limit: z.limitKM()}, &r.Entity, &goal, drive, 0)
			}
			if at {
				if r.leg == 2 {
					z.retireRun(r, false)
				} else {
					r.disrupted = false
					r.leg, r.Action, r.next = 1, "hold", frame+uint64(15+r.registration%29)
				}
			} else if trace {
				z.traceCrew(r.npc, prior)
			}
		}
	}
}

// Destruction is committed by the same damage path for weapons and drones.
// A new contact can be dispatched later. The wreck is immediately available
// for normal salvage and does not award a pirate bounty.
func (z *sector) workerHit(e *Entity, gone bool) bool {
	r := z.portShip(e)
	if r == nil {
		return false
	}
	if gone {
		z.wreck(e)
		z.announce(e.Name + " 已被击毁 · 港务署正在调派替补")
		z.retireRun(r, true)
	} else if r.leg != 2 {
		r.disrupted = true
		r.leg, r.Action = 2, "dock"
		r.helm.burn, r.helm.lane = manoeuvre{}, nil
	}
	return true
}
