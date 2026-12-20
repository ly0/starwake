package sim

import (
	"encoding/json"
	"slices"
)

// Callsigns belong to the whole star, including ships in transit and at
// private fixes. This directory must not describe ships, positions, grid
// membership, presence of a cloak or the pilot's standing with the viewer.
// Membership changes require exclusive World.mu. The single step worker
// for this system can update the public timer flag while holding its own
// grid lock. It serializes the root and every child grid in the same lane.
type localPilot struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Flag string `json:"flag,omitempty"`
}

// Only temporary public offences are broadcast system-wide. A permanent
// outlaw tag is a property of a visible contact, never of this directory.
func (l *justice) localFlag(now int64) string {
	if l.Criminal > now {
		return criminal
	}
	if l.Suspect > now {
		return suspect
	}
	return ""
}

func (home *sector) localIndex(id string) (int, bool) {
	return slices.BinarySearchFunc(home.locals, id, func(a localPilot, b string) int {
		if a.ID < b {
			return -1
		}
		if a.ID > b {
			return 1
		}
		return 0
	})
}

func (z *sector) attendance(p *pilot, here bool) {
	if z.separate() {
		return
	}
	home := &z.world.sectors[z.info.ID]
	i, exists := home.localIndex(p.ID)
	if here {
		p.localFlag = p.Law.localFlag(z.world.now())
		row := localPilot{ID: p.ID, Name: p.ship.Name, Flag: p.localFlag}
		if exists {
			home.locals[i] = row
		} else {
			home.locals = slices.Insert(home.locals, i, row)
		}
	} else if exists {
		home.locals = slices.Delete(home.locals, i, i+1)
	}
	home.localRevision++
}

// Called only by the system's step worker. Avoid scanning the whole
// roster or rebuilding a dictionary when timers simply count down.
func (z *sector) refreshLocal(p *pilot, now int64) {
	if z.separate() {
		return
	}
	flag := p.Law.localFlag(now)
	if flag == p.localFlag {
		return
	}
	home := &z.world.sectors[z.info.ID]
	if i, ok := home.localIndex(p.ID); ok {
		home.locals[i].Flag, p.localFlag = flag, flag
		home.localRevision++
		z.fresh = true
	}
}

// The exterior and the station interior are two audiences, just like two
// grids. A numerical dictionary version can coincide across them. Always
// reseed on an audience change, even if no one else changed their ship.
type sceneFeed struct {
	stream        *sectorStream
	plain, packed []byte
}

func (f *sceneFeed) publish(send func(string, []byte), p *pilot, scene *Scene) {
	if !p.compact {
		if f.plain == nil {
			f.plain, _ = json.Marshal(scene)
		}
		send(p.ID, f.plain)
		return
	}
	if f.stream == nil {
		f.stream = &sectorStream{}
	}
	if f.packed == nil {
		f.packed = f.stream.encode(scene)
	}
	if p.inConcourse != p.Docked || p.concourseKey != p.Citadel || p.dictionary != f.stream.version {
		send(p.ID, f.stream.descriptor)
		p.inConcourse, p.concourseKey, p.dictionary = p.Docked, p.Citadel, f.stream.version
	}
	send(p.ID, f.packed)
}

// A masked receiver has no public hull. The owner still needs their own
// full motion sample. Keep the public dictionary and shared body immutable.
// Exactly one private row may use the spare slot in the scratch entity list.
// Encoding and copying into new wire buffers finish before the next viewer.
func (z *sector) sendReception(send func(string, []byte), p *pilot, scene Scene, normalize func(Entity) Entity) {
	scene.Entities = append(scene.Entities, normalize(p.flightEntity()))
	if p.receiving() {
		scene.Reception = map[string]int{p.ID: p.entry.Steps}
	}
	if p.compact {
		if p.privateScope == nil {
			p.privateScope = &sectorStream{}
			p.dictionary = 0
		}
		out := p.privateScope.encode(&scene)
		if p.dictionary != p.privateScope.version {
			send(p.ID, p.privateScope.descriptor)
			p.dictionary = p.privateScope.version
		}
		send(p.ID, out)
	} else {
		out, _ := json.Marshal(&scene)
		send(p.ID, out)
	}
}

func (p *pilot) flightEntity() Entity {
	e := p.ship
	if b := p.insignia.Load(); b != nil {
		e.Badge = b.Tag
	}
	e.Fire, e.Flare, e.Barrier = p.Fire, p.Flare > 0, p.Barrier > 0
	e.HP, e.MaxHP, e.Shield = p.Hull, p.MaxHull, p.Shield
	e.Action, e.Target, e.Docked = p.Action, p.Target, p.Docked
	if p.Action == "mine" && !p.Sensors.Extracting {
		e.Action = "approach"
	}
	e.Face = p.face
	// Manual throttle settings and private waypoints travel in Self.
	// Observers only receive the visible exhaust and end velocity.
	if e.Action == "cruise" || e.Target == localFix || (p.Action == "spool" || p.crossing()) && midAddress(p.voyage.To) {
		e.Target = ""
	}
	return p.visibleMotion(e)
}
