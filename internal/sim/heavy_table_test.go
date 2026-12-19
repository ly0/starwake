package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// Obtain the offline firing table from the simulation itself. One snapshot
// per unique solution keeps the guide small enough to use without a server.
// No online characters or player-specific fitting data are consulted.
func TestHeavyGuide(t *testing.T) {
	_, p, _ := systemHull(t, 156)
	type bank struct {
		Rounds []int         `json:"rounds"`
		Hulls  map[int][]int `json:"hulls"`
	}
	var table struct {
		Guns   map[int]bank  `json:"guns"`
		Values [][18]float64 `json:"values"`
	}
	table.Guns = map[int]bank{}
	keys := map[[18]float64]int{}
	pairs, feeds, shots := 0, 0, 0
	for k := 7766; k < 7858; k++ {
		gun := product(k)
		if why := p.unmet(gun.Need); why != "" {
			t.Fatal(k, why)
		}
		b := bank{Hulls: map[int][]int{}}
		for n := 7858; n <= 8042; n++ {
			if !chargeMatches(gun, product(n)) {
				continue
			}
			if why := p.unmet(product(n).Need); why != "" {
				t.Fatal(n, why)
			}
			b.Rounds = append(b.Rounds, n)
			feeds++
		}
		for _, h := range gun.Flight.Ships {
			p.Active = h
			p.setEquipment(fittedShip{Hull: h})
			p.setStats()
			pairs++
			if b.Hulls[h] != nil {
				t.Fatal("duplicate hull", k, h)
			}
			for _, n := range b.Rounds {
				g := p.heavyProfile(gun, product(n), 0)
				v := [18]float64{g.Volley[0], g.Volley[1], g.Volley[2], g.Volley[3], float64(g.Steps), float64(g.Draw), float64(g.Reload), float64(g.Capacity),
					g.Reach, g.Falloff, g.Tracking, g.Velocity, g.Duration, g.Blast, g.Expansion, g.Exponent, g.Limit, g.fuseMetres}
				for i, r := range v {
					if r < 0 || math.IsNaN(r) || math.IsInf(r, 0) {
						t.Fatal("invalid result", k, h, n, i, r)
					}
				}
				if g.total() <= 0 || g.Capacity < 1 || g.Steps < 1 || g.Reach <= 0 || (g.Tracking == 0) == (g.Velocity == 0) {
					t.Fatal(k, h, n, v)
				}
				j, ok := keys[v]
				if !ok {
					j = len(table.Values)
					table.Values = append(table.Values, v)
					keys[v] = j
				}
				b.Hulls[h] = append(b.Hulls[h], j)
				shots++
			}
		}
		table.Guns[k] = b
	}
	if pairs != 1259 || feeds != 3003 {
		t.Fatal("incomplete table", pairs, feeds)
	}
	t.Logf("%d guns, %d hull pairs, %d feeds, %d solutions, %d unique", len(table.Guns), pairs, feeds, shots, len(keys))
	if path := os.Getenv("SW_GUN_TABLE"); path != "" {
		data, err := json.Marshal(&table)
		if err != nil {
			t.Fatal(err)
		}
		f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.Write(data); err != nil {
			t.Fatal(err)
		}
		if err = f.Close(); err != nil {
			t.Fatal(err)
		}
	}
}
