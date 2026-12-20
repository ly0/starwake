package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"os/exec"
	"reflect"
	"testing"
)

func sampleOwner() Self {
	return Self{Type: "self", ID: "u90fa7446ce901ba9", Action: "orbit", Target: "uabababababababab", Mission: "穿越星门", Credits: 96000, Cargo: 10, Capacity: 120, Hull: 104, MaxHull: 132, Shield: 70, MaxShield: 80, Energy: 98, Speed: 1100, MaxSpeed: 1350, Level: 4, Fit: 1, Blueprints: 5, Progress: 3, Goal: 12, Reward: 4800, AttackRange: 11.2, Comms: 2, Revision: 23}
}

func TestPackedOwnerParity(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for decoder parity")
	}
	type casePair struct {
		Self    Self   `json:"json"`
		Payload []byte `json:"payload"`
	}
	var pairs []casePair
	add := func(v Self) {
		data := v.packet(true)
		if !IsPackedSelf(data) {
			t.Fatal("unexpected fallback", v)
		}
		pairs = append(pairs, casePair{v, data})
	}
	add(Self{Type: "self"})
	regular := sampleOwner()
	add(regular)
	b, _ := json.Marshal(regular)
	if len(pairs[1].Payload)*3 > len(b) {
		t.Fatal("owner size regression")
	}
	t.Logf("owner %d bytes, JSON %d", len(pairs[1].Payload), len(b))
	// Populate every field so new additions cannot silently disappear.
	all := Self{Type: "self", Duty: watch{true, 47, 9, 32000}, CD: [4]int{9, 17, 0, 109}}
	v := reflect.ValueOf(&all).Elem()
	for i := 1; i < v.NumField(); i++ {
		x := v.Field(i)
		switch x.Kind() {
		case reflect.String:
			x.SetString("领航\n号 <01> 🌐")
		case reflect.Int, reflect.Int64:
			x.SetInt(104238745023 + int64(i))
		case reflect.Uint32, reflect.Uint64:
			x.SetUint(128475 + uint64(i))
		case reflect.Bool:
			x.SetBool(true)
		case reflect.Float64:
			x.SetFloat(math.Pi / float64(i+1))
		}
	}
	// A lane is a bounded byte enum that only exists while in flight.
	all.Action, all.Lane, all.OrbitKM = "cross", laneReference, 100
	// A P3 peer also accepts S2 owner records inside a binary frame.
	for _, state := range []Self{
		{Type: "self", Pier: pierAdvice{Berth: 2, Total: 6, Out: heading{27100, 0}, Gap: 625}},
		all,
		{Type: "self", PodDeadline: 1797499860123, Class: capsuleClass},
		{Type: "self", SlingMS: 1100},
		{Type: "self", Breach: 19, Hull: 56, MaxHull: 100},
		{Type: "self", Rack: battery{Switches: switchState{Patch: 35, Repair: 3}}},
		{Type: "self", Citadel: 1<<48 + 27, Docked: true},
		{Type: "self", DockName: "鹭岛 · 港务处", Docked: true},
		{Type: "self", Shuttle: passengerTrip{Hull: 199, Port: 4097, From: 1, Quay: 12345, Name: "鹭岛", Ticks: 12, Total: 29}},
		{Type: "self", Reclaim: &[]salvageRing{{2, firstTool, 5179, "w-sea", 50, 1}}},
		{Type: "self", Selene: moonReading{ID: 78, Ray: [3]int{4, -29, 37}, Due: 1893333333}},
		{Type: "self", PrismBeacon: beaconNotice{Code: "L-221", Closes: 1912222222, Stage: 2}},
		{Type: "self", Crystal: crystalReading{Held: 12, Stage: 2, Target: "A-1"}},
		{Type: "self", Optics: opticalState{Device: 7128, Since: 1873333221}},
		{Type: "self", Interdiction: netReading{Source: "yard-17", Margin: -24, Depth: 2, Immune: true}},
		{Type: "self", Antenna: postProgress{ID: 19560, Goal: 40, Seconds: 3}},
		{Type: "self", Distortion: signalEffects{Slow: [2]int{15, 5}}}, {Type: "self", CellFraction: .375}, {Type: "self", Rack: battery{Switches: switchState{Hot: 2}}, Sensors: sensorBank{Runs: [channelCount]string{1: "ship"}}}, {Type: "self", GateWait: 17}, {Type: "self", GateMode: "auto", Action: "cross", OrbitKM: 10}, {Type: "self", BoostTicks: 29, Boost: 6}, {Type: "self", Alignment: &alignment{Target: initialHeading, Limit: 1800, Left: 3}}} {
		var decoded Self
		if raw := state.packet(true); IsPackedSelf(raw) || json.Unmarshal(raw, &decoded) != nil || !reflect.DeepEqual(state, decoded) {
			t.Fatal("lost extended owner fields", decoded, state)
		}
	}
	all.CellFraction, all.BoostTicks, all.GateMode, all.GateWait, all.SlingMS, all.PodDeadline = 0, 0, "", 0, 0, 0
	all.Citadel, all.DockName, all.Breach = 0, "", 0
	add(all)
	for _, mark := range []bookmark{
		{0, 63, "港首", 0, 0, 0},
		{34, 63, "灯塔\n●", -7.8, 10.4, -8.1274268},
		{47, 4095, "第三轴", 48, -48, 0},
		{12, 12, "外侧", -192, 192, -192},
	} {
		for _, action := range []string{"spool", "cross"} {
			fix := sampleOwner()
			fix.Action = action
			fix.Target = fmt.Sprintf("way-%d", mark.Orbit)
			fix.Fix = &mark
			fix.Phase = .725
			add(fix)
		}
	}
	for n := 0; n < 128; n++ {
		e := sampleOwner()
		e.SectorScan = -1
		e.Sync = n
		e.Revision = 1<<50 + uint64(n)
		e.Comms = math.MaxUint32
		e.AttackRange = 0
		if n&1 != 0 {
			e.Docked = true
		}
		if n&2 != 0 {
			e.Duty = watch{Points: n, Link: 12}
		}
		if n&4 != 0 {
			e.AttackRange = math.Pi
		}
		if n&8 != 0 {
			e.Phase = math.Nextafter(.5, 1)
		}
		if n&16 != 0 {
			e.CD[3] = 120
		}
		if n&32 != 0 {
			e.Manifest = 1 << 52
			e.Sealed = 440
			e.Arrival = 1820057351
		}
		if n&64 != 0 {
			e.Action, e.Lane, e.OrbitKM = "spool", 1+(n%4), 1+(n%100)
		}
		add(e)
	}
	input, err := json.Marshal(pairs)
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(node, "../../tests/owner.mjs")
	cmd.Stdin = bytes.NewReader(input)
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %s", err, output)
	}
	t.Log(string(output))
}
func BenchmarkOwner(b *testing.B) {
	v := sampleOwner()
	b.Run("json", func(b *testing.B) {
		for b.Loop() {
			json.Marshal(v)
		}
	})
	b.Run("packed", func(b *testing.B) {
		for b.Loop() {
			v.packed()
		}
	})
}
