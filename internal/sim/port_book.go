package sim

import (
	"math"
	"unicode/utf8"
)

// A visit and a navigational leg have different meanings. A passenger
// may change berths without flying, and a ship may approach a port
// without ever being cleared to dock. Neither changes travel awards.
const rememberedPorts = 12
const approachPoints = 32

// Time in simulation ticks since guidance began, hull clearance in metres,
// speed in m/s, three axes relative to the port centre in metres,
// and the ship's actual bearing and elevation in hundredths of a degree.
// No pilot IDs or bookmarks. The pier offset belongs to a public station
// and determines its installed orientation relative to the docking beacon.
type portPoint [8]int

type portCall struct {
	At          int64       `json:"at"`
	Kind        string      `json:"kind"` // coast, withdraw, requested, auto, local, passenger
	System      int         `json:"system"`
	From        int         `json:"from"`
	To          int         `json:"to"`
	Hull        int         `json:"hull"`
	OriginQuay  int64       `json:"originQuay,omitempty"`
	ArrivalQuay int64       `json:"arrivalQuay,omitempty"`
	Boarded     int         `json:"boarded,omitempty"` // resulting vehicle + 1 for passenger journeys only
	Origin      string      `json:"origin,omitempty"`
	Name        string      `json:"name"`
	Citadel     bool        `json:"citadel,omitempty"`
	Model       int         `json:"model,omitempty"`
	RimM        int         `json:"rimM,omitempty"`
	Pier        [3]int      `json:"pier,omitzero"`
	Fit         int         `json:"fit,omitempty"`
	Livery      int         `json:"livery,omitempty"`
	Stand       int         `json:"stand,omitempty"`
	Gap         int         `json:"gap,omitempty"`
	Outside     bool        `json:"outside,omitempty"`
	Speed       int         `json:"speed,omitempty"`
	Align       int         `json:"align,omitempty"`
	Warp        int         `json:"warp,omitempty"`
	Ticks       int         `json:"ticks,omitempty"`
	Path        []portPoint `json:"path,omitempty"`
}
type portBook struct {
	Serial  int64      `json:"serial"`
	Entries []portCall `json:"entries"`
}

// Published pages and their samples stay immutable. A checkpoint may
// still be encoding a page while its pending request completes.
func (p *pilot) portSerial() int64 {
	if p.calls == nil {
		return 0
	}
	return p.calls.Serial
}
func (p *pilot) fileCall(v portCall, pending int64) int64 {
	if !v.valid() {
		return 0
	}
	var old []portCall
	if p.calls != nil {
		old = p.calls.Entries
	}
	if pending != 0 && p.portSerial() == pending && len(old) > 0 && old[0].Kind == "requested" && v.Kind == "auto" && old[0].Hull == v.Hull && old[0].System == v.System && old[0].To == v.To {
		old = old[1:]
	}
	id := p.portSerial() + 1
	if id > 1<<52 {
		id = 1
	}
	list := make([]portCall, 1+min(rememberedPorts-1, len(old)))
	list[0] = v
	copy(list[1:], old)
	p.calls = &portBook{Serial: id, Entries: list}
	return id
}

func (b *portBook) valid() bool {
	if b == nil {
		return true
	}
	if b.Serial < 1 || b.Serial > 1<<52 || len(b.Entries) == 0 || len(b.Entries) > rememberedPorts {
		return false
	}
	for _, v := range b.Entries {
		if !v.valid() {
			return false
		}
	}
	return true
}
func portLabel(v string) bool {
	return len(v) > 0 && len(v) <= 240 && utf8.ValidString(v) && utf8.RuneCountInString(v) <= 60
}
func (v portCall) valid() bool {
	if v.At < 0 || v.At > 1<<52 || !validSector(v.System) || v.From < 0 || v.From > 1<<38 || v.To < 0 || v.To > 1<<38 || !portLabel(v.Name) || v.Hull < 0 || v.Hull >= vehicleCount || v.Model < 0 || v.Model > 1<<24 {
		return false
	}
	to := v.System + v.To*SectorCount
	if v.Citadel && !citadelPort(to) || !v.Citadel && !validPort(to) {
		return false
	}
	if v.Gap < 0 || v.Gap > 2000000 || v.Speed < 0 || v.Speed > 1<<24 || v.Ticks < 0 || v.Ticks > 1<<40 || v.Warp < 0 || v.Warp > 1<<32 || v.Align < 0 || v.Align > 1<<40 || v.Outside && (!v.Citadel || v.Gap != 1000) || v.Stand < 0 || v.Stand > maxArrivalKM || len(v.Path) > approachPoints+1 {
		return false
	}
	if v.RimM < 0 || v.RimM > 1000000 || v.Fit < 0 || v.Fit >= len(fittings) || v.Livery < 0 || v.Livery >= len(codex.Paints) || v.Citadel && v.Pier != [3]int{} {
		return false
	}
	if len(v.Path) == 0 && (v.Pier != [3]int{} || v.RimM != 0 || v.Livery != 0 || v.Fit != 0) {
		return false
	}
	for _, m := range v.Pier {
		if m < -1000000 || m > 1000000 {
			return false
		}
	}
	if v.OriginQuay != 0 || v.ArrivalQuay != 0 {
		if v.Kind != "passenger" || v.From != v.To || !v.Citadel || v.OriginQuay < 1 || v.ArrivalQuay < 1 || v.OriginQuay == v.ArrivalQuay || v.OriginQuay > 1<<52 || v.ArrivalQuay > 1<<52 {
			return false
		}
	}
	if v.Kind == "passenger" {
		from := v.System + v.From*SectorCount
		return (from != to || v.OriginQuay > 0) && (citadelPort(from) || validPort(from)) && (v.Citadel || citadelPort(from)) && portLabel(v.Origin) &&
			v.Boarded > 0 && v.Boarded <= vehicleCount && v.Ticks > 0 && v.Warp == 0 && v.Align == 0 && v.Gap == 0 && v.Stand == 0 && v.Speed == 0 && len(v.Path) == 0 && v.Model == 0
	}
	if v.Origin != "" || v.Boarded != 0 || !validPosition(v.System, v.From) {
		return false
	}
	switch v.Kind {
	case "requested", "withdraw", "coast":
		return v.From != v.To && v.Warp > 0 && v.Ticks == 0 && len(v.Path) == 0 && (v.Stand == 0 || v.Kind == "coast")
	case "auto":
		if v.From == v.To || v.Warp == 0 {
			return false
		}
	case "local":
		if v.From != v.To || v.Warp != 0 || v.Align != 0 {
			return false
		}
	default:
		return false
	}
	if v.Ticks == 0 || v.Stand != 0 || len(v.Path) < 2 || v.Path[0][0] != 0 || v.Path[0][1] != v.Gap || v.Path[0][2] != v.Speed || v.Path[len(v.Path)-1][0] != v.Ticks {
		return false
	}
	last := -1
	for _, a := range v.Path {
		if a[0] <= last || a[1] < 0 || a[1] > 2000000 || a[2] < 0 || a[2] > 1<<24 {
			return false
		}
		if h := (heading{a[6], a[7]}); h != (heading{}) && !h.valid() {
			return false
		}
		for _, d := range a[3:6] {
			if d < -1000000 || d > 1000000 {
				return false
			}
		}
		last = a[0]
	}
	return !v.Citadel || v.Path[len(v.Path)-1][1] <= 1000
}

// Save an observed arrival even when the last berth check rejects the
// command. Only the matching live request can replace this observation.
func (p *pilot) logPortExit(from int, v transit, f *inboundFlight, fix *bookmark, ms int64, withdrawn bool) {
	if f == nil || (f.Kind != "station" && f.Kind != "citadel") || v.Frames <= 0 || f.Ticks != v.Frames {
		return
	}
	row := portCall{At: ms, Kind: "coast", System: p.sector, From: from, To: p.grid.info.Orbit, Hull: p.Active,
		Stand: f.Stand, Speed: int(math.Round(f.Exit)), Gap: f.Gap, Outside: f.EdgeOutside, Align: v.alignSteps, Warp: v.Frames}
	if f.Kind == "citadel" {
		if fix == nil {
			return
		}
		row.Name, row.Citadel, row.Model = fix.Name, true, f.Port.Variant
	} else {
		row.Name, row.Model = p.grid.port.Name, p.grid.port.Variant
	}
	if withdrawn {
		row.Kind = "withdraw"
	} else if f.Dock {
		row.Kind = "requested"
	}
	id := p.fileCall(row, 0)
	if id != 0 && row.Kind == "requested" && p.landing.automatic {
		p.landing.pending = id
	}
}

func (p *pilot) logPassenger(t passengerTrip, origin string, at int64) {
	if t.From < 0 || t.Port < 0 {
		return
	}
	if origin == "" {
		origin = whereShip(t.From)
	}
	entry := portCall{At: at, Kind: "passenger", System: p.sector, From: t.From / SectorCount, To: t.Port / SectorCount,
		Hull: t.Source, Boarded: p.Active + 1, Origin: origin, Name: t.Name, Citadel: t.Quay != 0, Ticks: t.Total}
	if t.From == t.Port {
		entry.OriginQuay = t.OriginQuay
		entry.ArrivalQuay = t.Quay
	}
	p.fileCall(entry, 0)
}

// Only the currently active approach owns a mutable sampler. It is
// decimated at powers of two, so even a very long approach has bounded
// space. Both endpoints are always recorded, including one-step captures.
type portTrack struct {
	centre axis3
	rim    float64
	step   uint64
	count  int
	points [approachPoints]portPoint
}

func measurePort(p *pilot, centre axis3, tick int, gap, speed int) portPoint {
	d := p.position().sub(centre)
	return portPoint{tick, gap, speed, int(math.Round(1000 * d.x)), int(math.Round(1000 * d.y)), int(math.Round(1000 * d.z)), p.face[0], p.face[1]}
}
func startPortTrack(p *pilot, e *Entity, gap int) *portTrack {
	t := &portTrack{centre: axis3{e.X, e.Y, e.Z}, rim: e.rim() + p.ship.rim(), step: 1, count: 1}
	t.points[0] = measurePort(p, t.centre, 0, gap, p.Speed)
	return t
}
func (t *portTrack) observe(p *pilot, elapsed uint64) {
	if t == nil || elapsed == 0 || elapsed%t.step != 0 {
		return
	}
	if t.count == len(t.points) {
		t.step *= 2
		t.count /= 2
		for i := 1; i < t.count; i++ {
			t.points[i] = t.points[i*2]
		}
	}
	gap := int(math.Round(max(0, p.position().sub(t.centre).length()-t.rim) * 1000))
	t.points[t.count] = measurePort(p, t.centre, int(elapsed), gap, p.Speed)
	t.count++
}
func (z *sector) logBerth(p *pilot, e *Entity, a landingStart, final int) {
	if a.track == nil || a.steps == 0 || a.target == "" || a.target != e.ID {
		return
	}
	t := a.track
	n := t.count
	path := make([]portPoint, n+1)
	copy(path, t.points[:n])
	path[n] = measurePort(p, t.centre, int(a.steps), final, int(math.Round(p.velocity.length()*1000)))
	row := portCall{At: z.world.sampled, Kind: "local", System: p.sector, From: z.info.Orbit, To: z.info.Orbit, Hull: p.Active, Name: e.Name,
		Citadel: e.Kind == "habitat", Model: e.Variant, Gap: a.gap, Speed: a.speed, Outside: a.edgeOutside, Ticks: int(a.steps), Path: path}
	row.RimM, row.Livery = e.RimM, p.ship.Livery
	if p.Active != capsuleClass {
		row.Fit = p.Fit
	}
	if !row.Citadel {
		row.Pier = [3]int{int(math.Round(e.X * 1000)), int(math.Round(e.Y * 1000)), int(math.Round(e.Z * 1000))}
	}
	if a.automatic && a.pending != 0 && p.portSerial() == a.pending {
		prior := p.calls.Entries[0]
		row.Kind, row.From, row.Align, row.Warp = "auto", prior.From, prior.Align, prior.Warp
	}
	if p.fileCall(row, a.pending) != 0 {
		p.dirty()
	}
}
