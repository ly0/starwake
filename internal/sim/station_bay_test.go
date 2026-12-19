package sim

import (
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

func TestStationBaySweeps(t *testing.T) {
	// Compare the independently decoded browser hull dimensions, including
	// calibrated legacy vessels and the capsule, against the flight solids.
	node := `import {readFileSync} from 'node:fs'
    import {capsuleHull} from '../../web/capspec.js'
    import {stationFit} from '../../web/stationfit.js'
    const vessels=JSON.parse(readFileSync('catalog.json')).hulls.concat(capsuleHull)
    console.log(JSON.stringify(vessels.map((h,id)=>stationFit(h,id))))`
	raw, err := exec.Command("node", "--input-type=module", "-e", node).CombinedOutput()
	if err != nil {
		t.Fatal(err, string(raw))
	}
	var read []struct {
		Fits              bool
		Radius, Side, End float64
	}
	if err := json.Unmarshal(raw, &read); err != nil || len(read) != vehicleCount {
		t.Fatal(err, len(read))
	}
	if stationFits(-1) || stationFits(vehicleCount) || stationClearance(-1) == "" {
		t.Fatal("unknown hull authorised")
	}
	r := (stationBoreM - 2.*stationMarginM) / 2.
	if !throughBay(2*r, 2*r, 2*r, r) || throughBay(4500, 1380, 1770, r+.001) || throughBay(2*r+1, 40, 46, 2) || throughBay(40, 2*r+1, 40, 2) || throughBay(90, 45, 2*r+1, 2) {
		t.Fatal("outside clearance margin")
	}
	sites := physicalExamples(t, New())
	passed, denied, samples := 0, 0, 0
	minimum := math.Inf(1)
	for i, spec := range read {
		actual := portLibrary().radius[i]
		if spec.Fits != stationFits(i) || math.Abs(spec.Radius-actual*1000) > .00001 {
			t.Fatal("client and server disagree", i, spec, actual)
		}
		if berthRule(i, 1) != "" {
			if !supercapital(i) {
				t.Fatal(i, berthRule(i, 1))
			}
			denied++
			continue
		}
		if !stationFits(i) || spec.Side < stationMarginM || spec.End < stationMarginM {
			t.Fatal(i, spec)
		}
		minimum = min(minimum, spec.Side)
		passed++
		for n, z := range sites[:len(stationRadii)] {
			body := z.solid()
			c := axis3{z.port.X, z.port.Y, z.port.Z}
			out := body.outbound()
			begin := c.add(out.mul(actual + .58))
			middle := c.sub(out.mul((stationLeadM + .5*stationDepthM) / 1000))
			// The beacon may round to a different position at 10-metre
			// broadcast resolution. Inflate the entire path by the reserve.
			full := actual + float64(stationMarginM)/1000 + hullPadding
			if body.occupied(begin, full) || body.cast(begin, middle.sub(begin), full).hit() || body.cast(middle, begin.sub(middle), full).hit() || body.occupied(middle, full) {
				t.Fatalf("blocked bore %d hull %d r %.4f", n, i, full)
			}
			samples += 2
		}
	}
	if passed != 201 || denied != 14 || minimum < stationMarginM {
		t.Fatal(passed, denied, minimum)
	}
	// The opening is a passage between quays. Require real guide shoes at
	// the back and lateral exits at the front. Record the metal and the
	// gaps in local coordinates so a yaw change cannot invent a new port.
	const bearings = 192
	levels := [...]float64{.48, 1.72, 3.38, 5.12, 6.71, 7.99, 8.04}
	type survey [len(levels)][bearings]int
	shapes := make(map[survey]int)
	beams, exits := 0, 0
	for n, z := range sites[:len(stationRadii)] {
		body := z.solid()
		out := body.outbound()
		up := out.cross(body.x)
		sill := body.center.add(out.mul(body.model.scale - stationSetbackM*.001))
		if hit := body.cast(sill, out.mul(-10), .005); !hit.hit() || math.Abs(hit.fraction*10+.005-stationDepthM*.001) > .003 {
			t.Fatal("missing rear structure", n, hit)
		}
		var sample survey
		shoes, clear, solid := 0, 0, 0
		for i, level := range levels {
			at := sill.sub(out.mul(level))
			for j := 0; j < bearings; j++ {
				sn, cs := math.Sincos(2 * math.Pi * float64(j) / bearings)
				d := body.x.mul(cs * 7).add(up.mul(sn * 7))
				hit := body.cast(at, d, .001)
				if hit.hit() {
					gap := hit.fraction * 7
					if gap < stationBoreM*.0005-.004 {
						t.Fatal("intrusion", n, j, level, gap)
					}
					sample[i][j] = int(math.Round(gap * 100))
					solid++
					if i >= len(levels)-2 && gap < 3.56 {
						shoes++
					}
				} else if !body.cast(at, d, .145).hit() {
					// An actual tender can use this direction in either sense.
					if body.cast(at.add(d), d.mul(-1), .145).hit() {
						t.Fatal("one-way clearance", n, j, level)
					}
					clear++
				}
				beams++
			}
		}
		if shoes < 2 || clear < bearings || solid < 4 {
			t.Fatal("pier coverage", n, shoes, clear, solid)
		}
		if k, ok := shapes[sample]; ok {
			t.Fatal("repeated local bay", k, n)
		}
		shapes[sample] = n
		exits += clear
	}
	t.Logf("admitted %d, denied %d, %d bidirectional sweeps, %d wall probes, %d tender exits, %d shapes, smallest remaining half-width %.3f m", passed, denied, samples, beams, exits, len(shapes), minimum)
}

func TestStationServicePiers(t *testing.T) {
	// Check all local high-speed passages. The quay offsets used for
	// scheduled departures have to clear both the workers and the liner.
	var z sector
	checks := 0
	reserve := portLibrary().traffic[2] + hullPadding
	for id, star := range geo.Stars {
		for way := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			z.info = SectorInfo{ID: id, Orbit: way}
			z.port = radialAnchor(id, way)
			z.port.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
			z.port.Kind = "station"
			hub := axis3{z.port.X, z.port.Y, z.port.Z}
			body := z.solid()
			for _, lane := range z.packetLanes() {
				a := hub.add(lane.start)
				leg := lane.axis.mul(packetApronKM)
				if math.Hypot(lane.start.x, lane.start.y) < 4.7+reserve || body.occupied(a, reserve) || body.cast(a, leg, reserve).hit() {
					t.Fatal(id, way, a, leg)
				}
				checks++
			}
		}
	}
	if checks == 0 {
		t.Fatal("no scheduled lines")
	}
	t.Log(checks, "swept interstellar berths")
}
