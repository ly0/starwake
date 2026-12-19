package sim

import (
	"bytes"
	"math"
	"os"
	"os/exec"
	"testing"
)

// Decode every address independently with the bridge rules. Matching a
// frequency histogram alone would miss a pair of transposed systems.
func TestStationLayout(t *testing.T) {
	node := `import { portList, stars } from '../../web/galaxy.js'
	import { structureType } from '../../web/dimensions.js'
	import catalog from './catalog.json' with {type:'json'}
	process.stdout.write(Buffer.from(stars.flatMap(s => portList(s.id).map(w => structureType(s.id,w,catalog).style))))`
	bridge, err := exec.Command("node", "--input-type=module", "-e", node).Output()
	if err != nil {
		t.Fatal(err)
	}
	var designs []byte
	for id, star := range geo.Stars {
		seen := [len(stationRadii)]bool{}
		for way := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			k := portModel(id, way, codex.Sectors[id%len(codex.Sectors)].PortClass)
			if seen[k] {
				t.Fatalf("duplicate style %d in system %d", k, id)
			}
			seen[k] = true
			designs = append(designs, byte(k))
		}
	}
	if len(designs) != 15206 || !bytes.Equal(designs, bridge) {
		t.Fatalf("wrong port designs server %d bridge %d", len(designs), len(bridge))
	}
}

// A modelling regression on a rotated or sub-metre-offset surface can
// escape a test which looks at one representative per model. Check both
// directions and leave the full manoeuvring allowance at each real pier.
// The legal test deliberately uses low-security eligibility so we check
// physical clearance independently of the local privilege.
func TestSatellitePassage(t *testing.T) {
	full := os.Getenv("SW_STATION_FLEET") == "full"
	var totals [5]int
	survey, systems, passages := 0, 0, 0
	library := portLibrary()
	var clear []float64
	for i, r := range library.radius {
		if !stationFits(i) {
			if !supercapital(i) || berthRule(i, 1) == "" {
				t.Fatal("unexpected exclusion", i)
			}
			continue
		}
		if berthRule(i, 1) != "" || supercapital(i) {
			t.Fatal("unexpected admission", i)
		}
		clear = append(clear, r)
	}
	if len(clear) != 201 || len(library.radius)-len(clear) != 14 {
		t.Fatal("incomplete hull register")
	}
	for id, star := range geo.Stars {
		var applied uint8
		for way, w := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			survey++
			h := radialAnchor(id, way)
			h.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
			k := portModel(id, way, h.Variant)
			s := portBody(id, way, &h)
			out := s.outbound()
			published := axis3{math.Round(h.X*100) / 100, math.Round(h.Y*100) / 100, h.Z}
			reference := s.center.add(out.mul(float64(stationRadii[k]+stationLeadM-stationSetbackM) * .001))
			if s.model != &library.models[k] || reference.sub(published).length() > 1e-9 || math.Abs(out.z) > .21 || math.Abs(out.length()-1) > 1e-9 {
				t.Fatal("mismatched station", id, way, k)
			}
			if k >= 13 && k < 18 {
				j := k - 13
				if way == 0 || w[5] != [5]int{6, 6, 2, 3, 4}[j] || applied&(1<<j) != 0 {
					t.Fatal("incorrect service", id, way, k)
				}
				applied |= 1 << j
				totals[j]++
			} else if !full {
				continue
			}
			c := flightCenter(&h)
			dest := c.sub(out.mul((stationLeadM + 0.5*stationDepthM) / 1000))
			for _, r := range clear {
				start := c.add(out.mul(r + .58))
				guard := r + stationMarginM*.001 + hullPadding
				if s.occupied(start, guard) || s.occupied(dest, guard) || s.cast(start, dest.sub(start), guard).hit() || s.cast(dest, start.sub(dest), guard).hit() {
					t.Fatal("blocked", id, way, k, r)
				}
				passages += 2
			}
		}
		if applied != compactSites[id] {
			t.Fatal("expected local service missing", id, applied)
		}
		if applied != 0 {
			systems++
		}
	}
	t.Log("NPC ports", survey, "systems with replacements", systems, "coverage", totals, "bidirectional sweeps", passages)
	wanted := 871938
	if full {
		wanted = survey * len(clear) * 2
	}
	if totals != [5]int{80, 99, 1043, 504, 443} || systems != 1622 || survey != 15206 || passages != wanted {
		t.Fatal("incomplete coverage")
	}
}

// A saved position may now sit inside a crane. Only an obstructed fix
// may move. Check a newly blocked point and a clear one on every variant
// through the actual save, disconnect and reconnect operations.
func TestSatelliteRejoin(t *testing.T) {
	w := New()
	examples := physicalExamples(t, w)
	for k := 0; k < gateModelStart; k++ {
		z := examples[k]
		body := z.solid()
		near := flightCenter(&z.port).add(axis3{z: 2.8})
		// Use a vertex of the actual collision mesh. Prefer vertices in
		// the working band outside the loading collar.
		var inside axis3
		for j := 0; j < body.model.count; j++ {
			v := vertexAt(body.model.faces[18*j:], body.model.unit)
			if v.z > 0 && math.Hypot(v.x, v.y) > 6 && v.z < body.model.scale-4 {
				inside = body.center.add(body.world(v))
				break
			}
		}
		if inside == (axis3{}) || !body.occupied(inside, .01) {
			t.Fatal("no test fixture", k)
		}
		for _, pos := range []axis3{inside, near} {
			old := profile{Version: 1, Sector: z.info.ID, Orbit: z.info.Orbit, Level: 1, Hull: 76, Shield: 99, Energy: 57, Credits: 234567, X: pos.x, Y: pos.y, Z: pos.z}
			blob := old.encode()
			var final axis3
			for attempt := 0; attempt < 2; attempt++ {
				if err := w.JoinSession("approach", "approach", 0, blob, "s3"); err != nil {
					t.Fatal(err)
				}
				p := w.registry["approach"]
				f := p.flightSpace()
				if p.Docked || p.grid.info.ID != old.Sector || p.grid.info.Orbit != old.Orbit || p.Credits != old.Credits || p.Hull != old.Hull || p.Energy != old.Energy || p.Shield != old.Shield {
					t.Fatal("unexpected save changes", k, old.Orbit, p.grid.info.Orbit)
				}
				actual := p.position()
				if f.body.occupied(actual, f.radius) || f.body.inPlating(actual) || (attempt > 0 && final != actual) || (pos == near) != (actual == pos) {
					t.Fatal("wrong clearance", k, attempt, pos, actual, final)
				}
				final = actual
				blob = w.Leave(p.ID)
			}
			t.Logf("station %d correction %.2f m", k, 1000*pos.sub(final).length())
		}
	}
}
