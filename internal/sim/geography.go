package sim

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strconv"
)

// Created offline by tools/cartography.mjs. Both the nav computer and the
// server use the exact same file: projected distance never implies adjacency.
//
//go:embed galaxy.json
var skyData []byte
var compressedSky []byte
var skyTag string

type starRecord struct {
	ID, Group, Region, Star, Planets int
	Name                             string
	X, Y, Z, Security                float64
	Apron                            [3]float64 // port alignment relative to founding survey
	Links, Gates                     []int
	Companion                        *[2]int        // existing port and the appended port sharing its host
	Belts                            [][2]int       // fixed orbit, principal mineral
	Ways                             [][7]int       // x,y km, planet, moon, surface, station specialty, z km
	Bodies                           [][4]int       // true x,y,z and radius in km, planets followed by moons
	FormerHub                        *[3]int        // founding position of a relocated primary port (x,y,z in km)
	FeederSurvey                     []int          // local deep-space sites reassigned after the primary port survey
	OriginGates                      map[int][7]int // immutable coordinates of relocated gates for historical survey readings
}

var geo struct {
	Version    int
	LYPerUnit  float64
	WarpSpeed  [vehicleCount]float64
	Anchorages []anchorage
	Stars      []starRecord
	Regions    []struct {
		Name    string
		Capital int
		Groups  []int
	}
	Groups []struct {
		Name    string
		Region  int
		Members []int
	}
	Offices []struct {
		Name  string
		Model int
	}
}

func init() {
	if err := json.Unmarshal(skyData, &geo); err != nil {
		panic(err)
	}
	if geo.Version != 2 || len(geo.Anchorages) != 16 || geo.LYPerUnit <= 0 || len(geo.Stars) != SectorCount || len(geo.Offices) != 7 {
		panic("incompatible galaxy")
	}
	geo.WarpSpeed[capsuleClass] = capsuleWarp
	initMarkSpeeds()
	for _, rate := range geo.WarpSpeed {
		if rate <= 0 || rate > 20 {
			panic("invalid fold speed")
		}
	}
	for i, s := range geo.Stars {
		pastGates := 5 + len(s.Bodies) + len(s.Links)
		ways := pastGates
		if s.Companion != nil {
			ways++
		}
		if s.ID != i || s.Star < 0 || s.Star >= 7 || s.Region != i%16 || len(s.Ways) > orbitCount || len(s.Ways) < 5+s.Planets || len(s.Links) == 0 || len(s.Gates) != len(s.Links) || s.Gates[0] != 5+len(s.Bodies) || len(s.Ways) != ways {
			panic(fmt.Sprintf("invalid system %d", i))
		}
		if pair := s.Companion; pair != nil {
			established, extra := pair[0], pair[1]
			if established < 0 || established >= s.Gates[0] || extra != pastGates {
				panic(fmt.Sprintf("invalid port addresses in system %d", i))
			}
			head, tail := s.Ways[established], s.Ways[extra]
			if head[5] == 0 || tail[5] < 2 || tail[5] >= len(geo.Offices) || head[5] == tail[5] || head[2] == 0 || head[2] != tail[2] || head[3] != tail[3] || head[4] != tail[4] || s.bodyIndex(extra) != s.bodyIndex(established) {
				panic(fmt.Sprintf("invalid companion orbit in system %d", i))
			}
		}
		seenOre := [4]bool{}
		seenBelt := [orbitCount]bool{}
		for _, belt := range s.Belts {
			way, material := belt[0], belt[1]
			if (way != 2 && way < 5) || way >= s.Gates[0] || seenBelt[way] || s.Ways[way][5] != 0 ||
				material < ore || material > iridium || seenOre[material] || (material == ice) != (way == 2) ||
				material == iridium && s.Security >= .5 {
				panic(fmt.Sprintf("invalid belt in system %d at %d", i, way))
			}
			seenBelt[way], seenOre[material] = true, true
		}
		if !seenOre[ice] || !seenOre[ore] || !seenOre[titanium] || seenOre[iridium] != (s.Security < .5) {
			panic(fmt.Sprintf("incomplete mineral survey in system %d", i))
		}
		if old := s.FormerHub; old != nil {
			here := s.Ways[0]
			if here[2] <= 0 || here[2] > s.Planets || here[3] != 0 || here[5] != 1 || here[4] == 1 || here[4] == 6 || s.Companion != nil && s.Companion[0] == 0 {
				panic(fmt.Sprintf("invalid primary port in %d", i))
			}
			world := s.Bodies[here[2]-1]
			origin := axis3{float64(world[0]), float64(world[1]), float64(world[2])}
			oldP := axis3{float64(old[0]), float64(old[1]), float64(old[2])}
			current := axis3{float64(here[0]), float64(here[1]), float64(here[6])}
			if math.Abs(oldP.sub(origin).length()-float64(world[3])-32100) > 1 || current.sub(origin).length() < float64(world[3])+2299 || current.sub(oldP).length() < 3050 {
				panic(fmt.Sprintf("invalid primary port orbit in %d", i))
			}
		}
		for j, site := range s.FeederSurvey {
			old, ok := s.OriginGates[site]
			if !ok || site < s.Gates[0] || site >= pastGates || old[2] != 0 || s.Ways[site][2] == 0 || (j > 0 && s.FeederSurvey[j-1] >= site) {
				panic(fmt.Sprintf("invalid local gate survey in %d", i))
			}
		}
		for site, anchor := range s.OriginGates {
			if site < s.Gates[0] || site >= pastGates || anchor == [7]int{} || anchor[5] != 0 || anchor[3] != 0 || anchor[2] < 0 || anchor[2] > s.Planets {
				panic(fmt.Sprintf("invalid archived gate %d in %d", site, i))
			}
			w := s.Ways[site]
			if anchor == w {
				panic(fmt.Sprintf("duplicate archived gate %d in %d", site, i))
			}
		}
		for k, dest := range s.Links {
			if !validSector(dest) || dest == i || !slices.Contains(geo.Stars[dest].Links, i) || s.Gates[k] != s.Gates[0]+k || hasStation(i, s.Gates[k]) || s.Ways[s.Gates[k]][3] != 0 {
				panic(fmt.Sprintf("invalid gate %d to %d", i, dest))
			}
		}
	}
	var encoded bytes.Buffer
	w := gzip.NewWriter(&encoded)
	if _, err := w.Write(skyData); err != nil {
		panic(err)
	}
	if err := w.Close(); err != nil {
		panic(err)
	}
	skyTag = fmt.Sprintf(`W/"%x"`, sha256.Sum256(skyData))
	compressedSky = encoded.Bytes()
}

// Galaxy returns a read-only representation of the public star chart.
func Galaxy(compressed bool) ([]byte, string) {
	if compressed {
		return compressedSky, skyTag
	}
	return skyData, skyTag
}

func validOrbit(id, i int) bool { return validSector(id) && i >= 0 && i < len(geo.Stars[id].Ways) }
func hasStation(id, i int) bool {
	return validOrbit(id, i) && geo.Stars[id].Ways[i][5] != 0 || shelterIndex(id, i) >= 0
}

// All legacy indices are the primary port of a system. Higher digits
// identify the *physical* berth; a change of berth never moves inventory.
func validPort(id int) bool { return id >= 0 && hasStation(id%SectorCount, id/SectorCount) }
func (z *sector) berth() int {
	if z.port.Kind != "station" {
		if z.seaHarbour() {
			return shelterPort(0)
		}
		return z.info.ID
	}
	return z.info.ID + SectorCount*z.info.Orbit
}
func (z *sector) specialty() int {
	if n := shelterIndex(z.info.ID, z.info.Orbit); n >= 0 {
		return shelterSites[n].Office
	}
	if midAddress(z.info.Orbit) || farAddress(z.info.Orbit) {
		return 0
	}
	return geo.Stars[z.info.ID].Ways[z.info.Orbit][5]
}
func (p *pilot) specialty() int {
	if p.grid == nil {
		return 1
	}
	return p.grid.specialty()
}
func (p *pilot) berth() int {
	if p.grid == nil {
		return p.sector
	}
	if p.Citadel != 0 {
		return p.sector + SectorCount*p.grid.info.Orbit
	}
	return p.grid.berth()
}

var numerals = [...]string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"}

func planetName(id, i int) string {
	s := &geo.Stars[id]
	w := s.Ways[i]
	n := s.Name + " " + numerals[w[2]]
	if w[3] != 0 {
		n += "-" + strconv.Itoa(w[3])
	}
	return n
}
func stationName(id, i int) string {
	if n := shelterIndex(id, i); n >= 0 {
		return shelterSites[n].label()
	}
	s := &geo.Stars[id]
	if i == 0 {
		base := codex.Sectors[s.Region].Station
		if id == geo.Regions[s.Region].Capital {
			return base
		}
		return s.Name + " · " + base
	}
	return planetName(id, i) + " · " + geo.Offices[s.Ways[i][5]].Name
}
func wayName(id, i int) string {
	if farAddress(i) {
		return farLabel(id, i)
	}
	if midAddress(i) {
		return geo.Stars[id].Name + " · 深空"
	}
	if dest := exitAt(id, i); dest >= 0 {
		return "星门 · " + geo.Stars[dest].Name
	}
	if hasStation(id, i) {
		return stationName(id, i)
	}
	if i == 4 && geo.Stars[id].Star == 5 {
		return "吸积盘内缘"
	}
	if i < 5 {
		return codex.Orbits[i].Name
	}
	return planetName(id, i)
}
func gateGrid(id, dest int) int {
	s := &geo.Stars[id]
	k := slices.Index(s.Links, dest)
	if k < 0 {
		return -1
	}
	return s.Gates[k]
}

// A close port at a moon references the same physical body as the
// established berth. Its new grid ID is outside the celestial index.
func (s *starRecord) bodyIndex(i int) int {
	if pair := s.Companion; pair != nil && pair[1] == i {
		i = pair[0]
	}
	w := s.Ways[i]
	if w[3] != 0 {
		return i - 5
	}
	return w[2] - 1
}
func exitAt(id, i int) int {
	if !validOrbit(id, i) {
		return -1
	}
	s := &geo.Stars[id]
	slot := i - s.Gates[0]
	if slot < 0 || slot >= len(s.Links) {
		return -1
	}
	return s.Links[slot]
}
func gateID(id, dest int) string {
	return "o" + strconv.Itoa(gateGrid(id, dest)) + "-gate-" + strconv.Itoa(dest)
}
func (z *sector) gateFor(dest int) *Entity {
	if gateGrid(z.info.ID, dest) != z.info.Orbit {
		return nil
	}
	e := z.objects[gateID(z.info.ID, dest)]
	if e == nil || e.Kind != "gate" || e.Variant != dest+1 {
		return nil
	}
	return e
}
