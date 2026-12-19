package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

// Exercise the public warning decoder with genuine server records and
// adversarial ship positions. Distances are in km, samples either side
// of each boundary are 5 cm apart to avoid lossy millimetre ties.
func TestShipSystemsProjection(t *testing.T) {
	type sample struct {
		At   [3]float64 `json:"at"`
		ID   string     `json:"id"`
		Hit  bool       `json:"hit"`
		Burn bool       `json:"burn"`
	}
	type frame struct {
		Zone  fireZone `json:"zone"`
		Cases []sample `json:"cases"`
	}
	rows := []frame{}
	at := axis3{-73, 21, -41}
	hitCount, total := 0, 0
	p := &pilot{}
	p.ID = "origin"
	p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
	mark := &Entity{ID: "target", X: -34, Y: 60, Z: 43}
	for key := 7644; key <= 7671; key++ {
		a := product(key)
		if a.Branch != "solar" && a.Branch != "pike" && a.Branch != "remotePulse" {
			continue
		}
		for _, u := range []axis3{{1, 0, 0}, {0, 0, 1}, {-3, -2, 1}, {2, -1, 3}} {
			axis := u.direction()
			for _, age := range []int{0, 2, 11, 24} {
				if age != 0 && a.Role != "sweep" {
					continue
				}
				length := a.windup() + 300
				r := systemRun{runRecord: runRecord{ID: key, Key: int64(1 + len(rows)), Target: mark.ID, Length: length, Left: length - a.windup() - age},
					start: at, axis: axis, end: axis3{1, 4, -2}.direction(), source: mark}
				if a.Branch == "remotePulse" {
					r.end = at.add(axis.mul(71))
				}
				f := frame{Zone: r.zone(p, a)}
				tip := r.tip(a, age)
				d := tip.sub(at)
				v := d.direction()
				normal := v.cross(axis3{2, -1, -1}).direction()
				n := float64(a.radiusM()) * .001
				inspect := func(point axis3, id string) {
					hit := r.within(a, point, age, 0)
					burn := f.Zone.Drain > 0 && point.sub(at).length() <= .001*float64(f.Zone.Drain)
					if a.Role == "daystar" {
						hit = id == mark.ID
						burn = false
					}
					if hit {
						hitCount++
					}
					total++
					f.Cases = append(f.Cases, sample{[3]float64{point.x, point.y, point.z}, id, hit, burn})
				}
				if a.Role == "daystar" {
					inspect(markPosition(mark), mark.ID)
					inspect(markPosition(mark), "other")
					inspect(at, "other")
				} else {
					for _, fraction := range []float64{-.0005, .005, .08, .15, .333, .55, .92, .9995, 1.0005} {
						center := at.add(d.mul(fraction))
						radius := n
						if a.Role == "cone" {
							radius = fraction * d.length() * math.Tan(coneHalfAngle)
						}
						if a.Branch == "remotePulse" {
							center = tip
							normal = axis3{1 + fraction, fraction, -fraction}.direction()
						}
						for _, dist := range []float64{0, radius * .35, radius * .85, radius - .000025, radius + .000025, radius*1.3 + .01, radius + 10} {
							inspect(center.add(normal.mul(dist)), "other")
							inspect(center.add(normal.mul(-dist)), "other")
						}
					}
				}
				rows = append(rows, f)
			}
		}
	}
	if total < 10000 || hitCount < 5000 {
		t.Fatal("not enough samples", total, hitCount)
	}
	data, err := json.Marshal(rows)
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("node", "../../tests/shotzones.mjs", "--parity")
	cmd.Stdin = bytes.NewReader(data)
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v %s", err, output)
	}
	t.Logf("%d emitted frames, %d positions, %d impacts. %s", len(rows), total, hitCount, output)
}

func markPosition(m *Entity) axis3 {
	return axis3{m.X, m.Y, m.Z}
}
