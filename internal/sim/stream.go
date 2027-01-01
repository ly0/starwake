package sim

import (
	"encoding/binary"
	"encoding/json"
	"math"
)

// S1 uses a reliable in-order WebSocket. A sector-wide, immutable dictionary
// persists across frames. A new member or a revised identity receives the
// dictionary before the next frame. No positional delta chains or retained
// per-peer history are required. Plain JSON peers may share the same sector.
type signature struct {
	RimM      int    `json:"rimM,omitempty"`
	Principal string `json:"principal,omitempty"`
	Immortal  bool   `json:"immortal,omitempty"`
	Machinery string `json:"machinery,omitempty"`
	Flag      string `json:"flag,omitempty"`
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	Name      string `json:"name"`
	Badge     string `json:"badge,omitempty"`
	MaxHP     int    `json:"maxHp,omitempty"`
	Class     int    `json:"class,omitempty"`
	Variant   int    `json:"variant,omitempty"`
	Livery    int    `json:"livery,omitempty"`
}

func signatureOf(e *Entity) signature {
	return signature{e.RimM, e.Principal, e.Immortal, e.Machinery, e.Flag, e.ID, e.Kind, e.Name, e.Badge, e.MaxHP, e.Class, e.Variant, e.Livery}
}

type sectorStream struct {
	localRevision uint64
	base          []signature
	version       uint32
	index         map[string]int
	descriptor    []byte
}

func (s *sectorStream) matches(entities []Entity) bool {
	if s.version == 0 || len(entities) != len(s.base) {
		return false
	}
	for i := range entities {
		if signatureOf(&entities[i]) != s.base[i] {
			return false
		}
	}
	return true
}
func (s *sectorStream) update(scene *Scene) {
	if s.localRevision == scene.localRevision && s.matches(scene.Entities) {
		return
	}
	s.localRevision = scene.localRevision
	if s.index == nil {
		s.index = make(map[string]int)
	}
	clear(s.index)
	s.base = s.base[:0]
	for i := range scene.Entities {
		key := signatureOf(&scene.Entities[i])
		s.base = append(s.base, key)
		s.index[key.ID] = i + 1
	}
	s.version++
	if s.version == 0 {
		s.version++
	}
	s.descriptor, _ = json.Marshal(struct {
		Type      string        `json:"type"`
		Version   uint32        `json:"v"`
		Sector    SectorInfo    `json:"sector"`
		Neighbors []SectorInfo  `json:"neighbors"`
		Base      []signature   `json:"base"`
		Lines     []*packetLine `json:"lines,omitempty"`
		Local     []localPilot  `json:"local,omitempty"`
	}{"scope", s.version, scene.Sector, scene.Neighbors, s.base, scene.Lines, scene.Local})
}

var codes = map[string]uint16{
	"": 0, "idle": 1, "move": 2, "patrol": 3, "orbit": 4, "dock": 5, "docked": 6,
	"jump": 7, "mine": 8, "attack": 9, "approach": 10, "align": 11, "slip": 12,
	"hold": 13, "link": 14, "scan": 15, "recover": 16, "salvage": 17,
}

const (
	hasHP uint16 = 1 << (iota + 5)
	hasShield
	hasLifetime
	hasOffer
	hasUnits
	hasTarget
	hasFire
	isDocked
	isBarrier
	isFlare
)

func putString(b []byte, s string) []byte {
	b = binary.AppendUvarint(b, uint64(len(s)))
	return append(b, s...)
}
func (s *sectorStream) ref(b []byte, id string) []byte {
	n := s.index[id]
	b = binary.AppendUvarint(b, uint64(n))
	if n == 0 {
		return putString(b, id)
	}
	return b
}

// S1-S3 share the same fixed entity record. Keep normal flights byte
// identical. Every outlying contact carries its full coordinates this
// frame, without any retained high bits or base update. Saturate the
// legacy projection instead of ever wrapping through the origin.
func compactCell(v int) int { const edge = int(localLimitKM * 100); return max(-edge, min(edge, v)) }
func (s *sectorStream) entity(b []byte, e *Entity, x, y int) []byte {
	b = binary.LittleEndian.AppendUint16(b, uint16(int16(compactCell(x))))
	b = binary.LittleEndian.AppendUint16(b, uint16(int16(compactCell(y))))
	i := len(b)
	b = append(b, 0, 0)
	f, ok := codes[e.Action]
	if !ok {
		f = 31
		b = putString(b, e.Action)
	}
	if e.HP != 0 {
		f |= hasHP
		b = binary.AppendUvarint(b, uint64(e.HP))
	}
	if e.Shield != 0 {
		f |= hasShield
		b = binary.AppendUvarint(b, uint64(e.Shield))
	}
	if e.Lifetime != 0 {
		f |= hasLifetime
		b = binary.AppendUvarint(b, uint64(e.Lifetime))
	}
	if e.Offer != 0 {
		f |= hasOffer
		b = binary.AppendUvarint(b, uint64(e.Offer))
	}
	if e.Units != 0 {
		f |= hasUnits
		b = binary.AppendUvarint(b, uint64(e.Units))
	}
	if e.Target != "" {
		f |= hasTarget
		b = s.ref(b, e.Target)
	}
	if e.Fire != "" {
		f |= hasFire
		b = s.ref(b, e.Fire)
	}
	if e.Docked {
		f |= isDocked
	}
	if e.Barrier {
		f |= isBarrier
	}
	if e.Flare {
		f |= isFlare
	}
	binary.LittleEndian.PutUint16(b[i:], f)
	return b
}
func (s *sectorStream) encode(scene *Scene) []byte {
	s.update(scene)
	b := make([]byte, 0, len(scene.Entities)*12+64)
	b = append(b, 'S', 1)
	b = binary.LittleEndian.AppendUint32(b, s.version)
	b = binary.LittleEndian.AppendUint16(b, uint16(scene.Sector.ID))
	b = binary.LittleEndian.AppendUint16(b, uint16(scene.Price))
	b = binary.LittleEndian.AppendUint64(b, scene.Frame)
	b = binary.LittleEndian.AppendUint64(b, uint64(scene.Sampled))
	// Sparse, absolute heights in units of 10 m. The optional JSON
	// extension keeps old stream decoders in sync and needs no data
	// on a level grid. Omission resets height to zero on every frame.
	var heights [][2]int
	var outskirts [][3]int
	var axes [][3]int
	var wakes [][5]int32
	var contacts [][4]int
	var chains map[int]*linkDisplay
	var silos map[int]*siphonReport
	for i := range scene.Entities {
		e := &scene.Entities[i]
		x, y := int(math.Round(e.X*100)), int(math.Round(e.Y*100))
		b = s.entity(b, e, x, y)
		if compactCell(x) != x || compactCell(y) != y {
			outskirts = append(outskirts, [3]int{i, x, y})
		}
		if e.Silo != nil {
			if silos == nil {
				silos = map[int]*siphonReport{}
			}
			silos[i] = e.Silo
		}
		if e.Chain != nil {
			if chains == nil {
				chains = make(map[int]*linkDisplay)
			}
			chains[i] = e.Chain
		}
		if e.Wake != (wake{}) {
			q := e.Wake
			wakes = append(wakes, [5]int32{int32(i), q[0], q[1], q[2], q[3]})
			if q[3]&glanced != 0 && e.Touch != ([3]int32{}) {
				contacts = append(contacts, [4]int{i, int(e.Touch[0]), int(e.Touch[1]), int(e.Touch[2])})
			}
		}
		if e.Face != (heading{}) {
			axes = append(axes, [3]int{i, e.Face[0], e.Face[1]})
		}
		if e.Z != 0 {
			heights = append(heights, [2]int{i, int(math.Round(e.Z * 100))})
		}
	}
	if scene.Siege != nil || scene.Armada != nil || len(scene.Nodes) > 0 || len(chains) > 0 || len(silos) > 0 || len(scene.Fields) > 0 || len(scene.Hazards) > 0 || len(scene.Tethers) > 0 || scene.Reef != 0 || scene.Navigation != nil || scene.Watch != nil || len(scene.Flashes) > 0 || len(scene.Signals) > 0 || len(scene.Cuts) > 0 || len(wakes) > 0 || len(axes) > 0 || len(heights) > 0 || len(outskirts) > 0 || len(scene.Lights) > 0 || len(scene.Pulses) > 0 || scene.Reception != nil || scene.Weather != nil || scene.Traffic != nil || scene.Zone != nil || scene.Rift != nil || scene.Rescue != nil || scene.Convoy != nil || len(scene.Skims) > 0 || len(scene.Effects) > 0 {
		options, _ := json.Marshal(struct {
			Nodes      []nodeSignal          `json:"nodes,omitempty"`
			Silos      map[int]*siphonReport `json:"silos,omitempty"`
			Chains     map[int]*linkDisplay  `json:"chains,omitempty"`
			Tethers    map[string]shoreLink  `json:"tethers,omitempty"`
			Wakes      [][5]int32            `json:"wakes,omitempty"`
			Contacts   [][4]int              `json:"contacts,omitempty"`
			Axes       [][3]int              `json:"axes,omitempty"`
			Heights    [][2]int              `json:"heights,omitempty"`
			Outskirts  [][3]int              `json:"outskirts,omitempty"`
			Pulses     []GatePulse           `json:"pulses,omitempty"`
			Lights     []FoldLight           `json:"lights,omitempty"`
			Reception  map[string]int        `json:"reception,omitempty"`
			Weather    *plasmaWeather        `json:"weather,omitempty"`
			Traffic    []int                 `json:"traffic,omitempty"`
			Rescue     *rescueStatus         `json:"rescue,omitempty"`
			Convoy     *crossing             `json:"convoy,omitempty"`
			Zone       *territory            `json:"zone,omitempty"`
			Rift       *raidState            `json:"rift,omitempty"`
			Skims      []Skim                `json:"skims,omitempty"`
			Cuts       []orePulse            `json:"cuts,omitempty"`
			Signals    []resonance           `json:"signals,omitempty"`
			Fields     []hullField           `json:"fields,omitempty"`
			Hazards    []fireZone            `json:"hazards,omitempty"`
			Effects    []Impact              `json:"effects,omitempty"`
			Flashes    []gateFlash           `json:"flashes,omitempty"`
			Reef       int                   `json:"reef,omitempty"`
			Navigation *navNotice            `json:"navigation,omitempty"`
			Watch      *watchReading         `json:"watch,omitempty"`
			Armada     *fleetReport          `json:"armada,omitempty"`
			Siege      *siegeReport          `json:"siege,omitempty"`
		}{scene.Nodes, silos, chains, scene.Tethers, wakes, contacts, axes, heights, outskirts, scene.Pulses, scene.Lights, scene.Reception, scene.Weather, scene.Traffic, scene.Rescue, scene.Convoy, scene.Zone, scene.Rift, scene.Skims, scene.Cuts, scene.Signals, scene.Fields, scene.Hazards, scene.Effects, scene.Flashes, scene.Reef, scene.Navigation, scene.Watch, scene.Armada, scene.Siege})
		b = append(b, options...)
	}
	return b
}
func IsStreamFrame(b []byte) bool { return len(b) >= 26 && b[0] == 'S' && b[1] == 1 }
