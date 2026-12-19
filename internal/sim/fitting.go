package sim

import (
	"encoding/base64"
	"fmt"
	"math"
	"slices"
	"strings"
)

// Physical indices are stable across hull changes. 0..7 high, 8..15 mid,
// 16..23 low, 24..26 rig and 27 the flight in the drone bay. A dark module
// occupies its socket and any hardpoint even though it draws no CPU or PG.
const (
	highRack = iota
	midRack
	lowRack
	rigRack
	droneBay
)

const (
	hardwareCount     = 128
	equipmentSlots    = 28
	droneSlot         = 27
	firstRig          = 24
	offline           = 128
	firstHead         = 21
	maxEquipmentOrder = 1<<52 - 1
	fitVersion        = "SW2-"
)

type frameSpec struct {
	Size, CPU, Turrets, Launchers, Calibration, Bay, Bandwidth, Bonus int
	Slots                                                             [4]int
	Role                                                              string
}
type partSpec struct {
	Edition                                                          string
	Series, Volume, Mass, Burn, Corp, LP                             int
	Name, Category, Icon, Active, Mount, Group                       string
	Position, CPU, PG, Cost, Calibration, Size, Limit, Energy, Ticks int
	ShieldExt                                                        bool
	Effect                                                           partEffects
	Hulls                                                            []int
	Requires                                                         [2]int
}
type partEffects struct {
	Shield, Armor, ShieldPct, HullPct, HoldPct, Energy, Mine, Scan, Link, Agility, Velocity, Strength int
	CPU, Grid, FlatGrid, ShieldResist, HullResist, Defense, Resolution, Signature, LockRange          int
	Salvage, PulseShield                                                                              int
}

func verifyHardware() {
	if hardwareCount > 128 || len(codex.Workshops) != workshopCount || len(codex.Hardware) != hardwareCount || len(codex.Frames) != hullCount {
		panic("incomplete fitting data")
	}
	for i, f := range codex.Frames {
		if f.Size < 1 || f.Size > 4 || f.CPU < 1 || f.Calibration < 0 || (f.Calibration == 0) != (f.Slots[3] == 0) || f.Turrets < 0 || f.Turrets > f.Slots[0] || f.Launchers < 0 || f.Launchers > f.Slots[0] || f.Slots[3] > 3 {
			panic(fmt.Sprintf("hull layout %d", i))
		}
		for _, n := range f.Slots {
			if n < 0 || n > 8 {
				panic("rack width")
			}
		}
	}
	names := map[string]bool{}
	for id, g := range codex.Hardware {
		if id == 0 {
			continue
		}
		if g.Series < 0 || g.Series >= id || (g.Series > 0 && (codex.Hardware[g.Series].Position != g.Position || g.Edition == "" || g.Requires[1] < 1)) ||
			g.Corp < 0 || g.Corp > workshopCount || (g.Corp != 0) != (g.LP > 0) || (g.Corp != 0) != (g.Edition == "fleet") || g.LP < 0 ||
			g.Volume < 1 || g.Mass < 0 || g.Burn < 0 || (g.Burn > 0 && g.Active != "boost") || names[g.Name] || g.Name == "" || g.Position < 0 || g.Position > 4 || g.Cost < 0 || g.CPU < 0 || g.PG < 0 ||
			(g.Position == rigRack) != (g.Calibration > 0 && g.Size > 0) ||
			(g.Position == rigRack && (g.CPU != 0 || g.PG != 0)) ||
			(g.Mount != "" && (g.Position != highRack || g.Mount != "turret" && g.Mount != "launcher")) ||
			g.Requires[0] < 0 || g.Requires[0] >= skillCount || g.Requires[1] < 0 || g.Requires[1] > 5 ||
			(g.Active != "" && (g.Energy <= 0 || g.Ticks <= 0)) {
			panic(fmt.Sprintf("equipment %d", id))
		}
		if id < moduleCount && (g.Name != codex.Modules[id].Name || g.Cost != codex.Modules[id].Cost) {
			panic("legacy item identity")
		}
		if h := headNumber(id); h >= 0 && (g.Name != codex.Emitters[h].Name || g.Cost != codex.Emitters[h].Price || g.Energy != codex.Emitters[h].Draw || g.Ticks != codex.Emitters[h].Cycle) {
			panic("emitter identity")
		}
		names[g.Name] = true
	}
}
func headNumber(id int) int {
	if id >= firstHead && id < firstHead+driveCount {
		return id - firstHead
	}
	return -1
}
func position(i int) int {
	if i == droneSlot {
		return droneBay
	}
	return i / 8
}

// The compact string is safe to send in chat. Neither the checksum nor
// the client's preview is evidence of ownership or available resources.
type fittedShip struct {
	Hull, Core, Primary, Lens int
	Slots                     [equipmentSlots]uint8
}

func (v fittedShip) encode() string {
	var raw [equipmentSlots + 5]byte
	raw[0] = byte(v.Hull*4 + v.Core)
	raw[1], raw[2] = byte(v.Primary), byte(v.Lens|(v.Hull&192))
	copy(raw[3:], v.Slots[:])
	n := len(raw) - 2
	x := drawingCheck(raw[:n])
	raw[n], raw[n+1] = byte(x>>8), byte(x)
	return fitVersion + base64.RawURLEncoding.EncodeToString(raw[:])
}
func parseEquipment(code string) (fittedShip, bool) {
	var v fittedShip
	if len(code) != 48 || !strings.HasPrefix(code, fitVersion) {
		return v, false
	}
	a, err := base64.RawURLEncoding.Strict().DecodeString(code[4:])
	if err != nil || len(a) != equipmentSlots+5 {
		return v, false
	}
	v.Hull, v.Core = int(a[0])/4+int(a[2]&192), int(a[0])%4
	v.Primary, v.Lens = int(a[1]), int(a[2]&63)
	copy(v.Slots[:], a[3:])
	return v, v.encode() == code && v.wellFormed()
}
func (v fittedShip) wellFormed() bool {
	if v.Hull < 0 || v.Hull >= hullCount || v.Core < 0 || v.Core >= len(fittings) || v.Lens < 0 || v.Lens >= len(codex.Lenses) || v.Primary < 0 || v.Primary > equipmentSlots {
		return false
	}
	f := codex.Frames[v.Hull]
	found, selected := false, false
	for i, raw := range v.Slots {
		if raw == 0 {
			continue
		}
		id := int(raw & 127)
		if id == 0 || id >= hardwareCount {
			return false
		}
		g, r := codex.Hardware[id], position(i)
		if g.Position != r || r != droneBay && i%8 >= f.Slots[r] || r >= rigRack && raw >= offline {
			return false
		}
		if r == droneBay && (f.Bay < 15 || f.Bandwidth < 15) {
			return false
		}
		if r == rigRack && g.Size != f.Size || len(g.Hulls) > 0 && !slices.Contains(g.Hulls, v.Hull) {
			return false
		}
		if raw < offline && headNumber(id) >= 0 {
			found = true
			if v.Primary == i+1 {
				selected = true
			}
		}
	}
	return found && selected || !found && v.Primary == 0
}
func (v fittedShip) primaryHead() int {
	if v.Primary <= 0 || v.Primary > equipmentSlots {
		return -1
	}
	return headNumber(int(v.Slots[v.Primary-1]))
}
func (v *fittedShip) chooseHead() {
	if v.primaryHead() >= 0 {
		return
	}
	v.Primary = 0
	for i, id := range v.Slots {
		if headNumber(int(id)) >= 0 {
			v.Primary = i + 1
			break
		}
	}
}

type rackUse struct {
	CPU         float64 `json:"cpu"`
	UsedCPU     float64 `json:"usedCPU"`
	PG          float64 `json:"pg"`
	UsedPG      float64 `json:"usedPG"`
	Calibration int     `json:"calibration"`
	Turrets     int     `json:"turrets"`
	Launchers   int     `json:"launchers"`
}

func rounded(x float64) float64 { return math.Floor(x*100+.500001) / 100 }

// Fitting cost modifiers are independent of effect stacking. Compute at
// full precision. Round totals only at the common display / admission edge.
func (g partSpec) resources(r [skillCount]int) (float64, float64) {
	cpu, pg := float64(g.CPU), float64(g.PG)
	if g.Mount != "" && g.Active == "emitter" {
		cpu *= 1 - .05*float64(r[18])
		pg *= 1 - .02*float64(r[19])
	}
	if g.ShieldExt {
		pg *= 1 - .05*float64(r[16])
	}
	return cpu, pg
}
func (v fittedShip) inspect(r [skillCount]int) (rackUse, string) { return v.inspectWith(r, nil) }
func (v fittedShip) inspectWith(r [skillCount]int, b neuralEffects) (rackUse, string) {
	return v.inspectSlots(r, b, nil, meterRack{})
}
func (v fittedShip) inspectSlots(r [skillCount]int, b neuralEffects, p *pilot, kit meterRack) (rackUse, string) {
	f, h := codex.Frames[v.Hull], codex.Hulls[v.Hull]
	out := rackUse{}
	cpu, pg, flat := 1., 1., 0
	var counts [hardwareCount]int
	var links int
	issue := ""
	for _, s := range v.Slots {
		if s == 0 {
			continue
		}
		id := int(s & 127)
		g := codex.Hardware[id]
		family := id
		if g.Series != 0 {
			family = g.Series
		}
		counts[family]++
		if g.Mount == "turret" {
			out.Turrets++
		}
		if g.Mount == "launcher" {
			out.Launchers++
		}
		if g.Limit > 0 && counts[family] > g.Limit && issue == "" {
			issue = fmt.Sprintf("%s 同系列最多装配 %d 件", g.Name, g.Limit)
		}
		if len(g.Hulls) > 0 && !slices.Contains(g.Hulls, v.Hull) && issue == "" {
			issue = g.Name + " 不适用于该舰型"
		}
		if s >= offline {
			continue
		}
		if g.Active == "link" {
			links++
		}
		if n := g.Requires; r[n[0]] < n[1] && issue == "" {
			issue = fmt.Sprintf("%s 需要%s %d 级", g.Name, codex.Skills[n[0]].Name, n[1])
		}
		a, b := g.resources(r)
		if freighter(v.Hull) && id == 1 {
			a = 0
		}
		out.UsedCPU += a
		out.UsedPG += b
		out.Calibration += g.Calibration
		cpu *= 1 + .01*float64(g.Effect.CPU)
		pg *= 1 + .01*float64(g.Effect.Grid)
		flat += g.Effect.FlatGrid
	}
	if p != nil && kit != (meterRack{}) {
		if why := kit.reserve(v, p, &out); issue == "" {
			issue = why
		}
	}
	out.CPU = rounded(float64(f.CPU) * (1 + .05*float64(r[14])) * cpu * b.mult("cpu"))
	out.PG = rounded(float64(h.Power+7*r[9]+flat) * (1 + .05*float64(r[15])) * pg * b.mult("grid"))
	out.UsedCPU = rounded(out.UsedCPU * b.less("cpuSave"))
	out.UsedPG = rounded(out.UsedPG * b.less("gridSave"))
	if issue == "" {
		switch {
		case out.Turrets > f.Turrets:
			issue = "炮台挂点不足"
		case out.Launchers > f.Launchers:
			issue = "发射器挂点不足"
		case out.Calibration > f.Calibration:
			issue = "校准值不足"
		case v.Slots[droneSlot] != 0 && (f.Bay < 15 || f.Bandwidth < 15):
			issue = "无人机挂舱或带宽不足"
		case links > 1:
			issue = "仅可同时启用一套远程回充器"
		case out.UsedCPU > out.CPU:
			issue = fmt.Sprintf("CPU 不足 %.2f tf", out.UsedCPU-out.CPU)
		case out.UsedPG > out.PG:
			issue = fmt.Sprintf("能量栅格不足 %.2f MW", out.UsedPG-out.PG)
		}
	}
	return out, issue
}
