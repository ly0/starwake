package sim

import (
	"math"
	"testing"
)

func TestLunarGeography(t *testing.T) {
	distinct := [20]int{}
	total := 0
	for id := 0; id < SectorCount+reachCount; id++ {
		for no := 1; no <= numWorlds(id); no++ {
			for m := 1; m <= moonCensus(id, no); m++ {
				total++
				j := moonWay(id, no, m)
				if j < 0 || !validPosition(hostStar(id), j) {
					t.Fatal(id, no, m)
				}
				origin := waySpace(hostStar(id), j)
				for _, tower := range []bool{false, true} {
					way := arcWay(id, no, m, tower)
					if !farValid(hostStar(id), way) || farValid(hostStar(id), way+1) {
						t.Fatal("arc", id, no, m, tower)
					}
					km := origin.sub(waySpace(hostStar(id), way)).length()
					if km < 24000 || km > 63000 || math.IsNaN(km) {
						t.Fatal("offset", km)
					}
				}
				data := lunarComposition(id, no, m)
				sum := 0
				for _, r := range data {
					k := (r.Ore - lunarFeed) / 3
					if k >= 4 && (id >= SectorCount || territorySecurity(id) >= .5) || r.Parts < 1 {
						t.Fatal(id, no, m, r)
					}
					distinct[k]++
					sum += r.Parts
				}
				if sum != 10000 {
					t.Fatal(sum)
				}
			}
		}
	}
	for _, n := range distinct {
		if n == 0 {
			t.Fatal(distinct)
		}
	}
	t.Log("surveyed moons", total, distinct)
}
