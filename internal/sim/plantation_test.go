package sim

import (
	"encoding/json"
	"reflect"
	"slices"
	"testing"
)

func TestLandCycleRange(t *testing.T) {
	for d, step := range map[int]int{1: 900, 24: 900, 25: 1800, 49: 1800, 50: 3600, 100: 7200, 200: 14400, 336: 14400} {
		if worksCycle(d) != step {
			t.Fatal(d)
		}
	}
	for _, row := range harbors.RawSet {
		for j, x := range row {
			if x < 0 || x >= 15 || slices.Contains(row[:j], x) {
				t.Fatal(row)
			}
		}
	}
	counts := [8]int{}
	for i := range geo.Stars {
		for j := 1; j <= geo.Stars[i].Planets; j++ {
			k := climate(i, j)
			if product(matchCenter(k)).n("world") != k {
				t.Fatal(k)
			}
			counts[k-1]++
		}
	}
	if slices.Contains(counts[:], 0) {
		t.Fatal(counts)
	}
	for _, x := range harbors.Recipes {
		level := product(x.Item).n("level")
		f := installationPin{ID: 2, Kind: []string{"", "basic", "advanced", "advanced", "tech"}[level], Item: x.Item}
		if !f.recipeFits(x.Item) {
			t.Fatal(x.Item)
		}
		input := installationPin{ID: 1, Kind: "pad"}
		c := colony{}
		for _, line := range x.Need {
			input.Store.add(line[0], line[1])
			c.Routes = append(c.Routes, surfaceLine{line[0], []int{1, 2}, line[1]})
		}
		c.Routes = append(c.Routes, surfaceLine{x.Item, []int{2, 1}, x.Units})
		c.Pins = []installationPin{input, f}
		c.commission(1)
		c.advance(int64(x.Seconds))
		if c.Pins[0].Store[x.Item] != 0 {
			t.Fatal("early")
		}
		c.advance(1 + int64(x.Seconds))
		if len(c.Pins[0].Store) != 1 || c.Pins[0].Store[x.Item] != x.Units || c.Pins[1].Next != 0 || c.Pins[1].Lost != 0 {
			t.Fatal(x, c.Pins)
		}
	}
}
func TestLandTerminal(t *testing.T) {
	w, officer, clock := fleetOwner(t)
	planet := 2
	x := customsLanding(t, w, officer, clock, planet)
	openLanding(t, w, officer, clock, x, 0)
	p := slotPilot(t, w, "tenant", 0, 0)
	kind := climate(0, planet)
	center := matchCenter(kind)
	r := workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 5000, Y: 5000}
	wrong := matchCenter(kind%8 + 1)
	acquire(t, w, p, wrong, 1)
	denyDeck(t, w, p, wrong, r)
	acquire(t, w, p, center, 1)
	_, info := deckPreview(t, w, p, center, r)
	if info.Quote.Blocked != "" {
		t.Fatal(info.Quote)
	}
	doDeck(t, w, p, center, r)
	denyDeck(t, w, p, center, r)
	denyDeck(t, w, p, center, workRequest{Action: "piUpgrade", Planet: planet})
	denyDeck(t, w, p, center, workRequest{Action: "piBuild", Planet: planet, Mode: "ecu", X: 5000, Y: 5001})
	r.Action = "piPreset"
	r.Count = 24
	raw := landMaterials(0, planet)[0]
	start := *clock
	doDeck(t, w, p, raw, r)
	old := w.Freeze()
	c := w.hub.Markets.Investors[p.ID].Lands[0]
	if _, why := c.budget(); why != "" {
		t.Fatal(why)
	}
	if c.Pins[1].Next != start+900 || len(c.Links) != 2 || len(c.Routes) != 3 {
		t.Fatal(c)
	}
	output := c.Pins[2].Item
	*clock += 899
	_, _ = deckPreview(t, w, p, raw, workRequest{Page: "planet", Planet: planet})
	if c.Pins[1].Moved != 0 {
		t.Fatal("early")
	}
	*clock += 4 * 3600
	w = deckReload(t, w)
	p = w.registry[p.ID]
	_, _ = deckPreview(t, w, p, raw, workRequest{Page: "planet", Planet: planet})
	next := w.hub.Markets.Investors[p.ID].Lands[0]
	if next.Pins[0].Store[output] < 20 || next.Pins[1].Moved == 0 || c.Pins[1].Moved != 0 {
		t.Fatal(next.Pins)
	}
	_, shared := old()
	var l ledger
	if json.Unmarshal(shared, &l) != nil || !reflect.DeepEqual(c, l.Markets.Investors[p.ID].Lands[0]) {
		t.Fatal("mutated old cut")
	}
	teachDeck(t, w, p, 54, 1)
	doDeck(t, w, p, center, workRequest{Action: "piUpgrade", Planet: planet})
	doDeck(t, w, p, 0, workRequest{Action: "piBuild", Planet: planet, Node: 1, Mode: "pad", X: 4510, Y: 4900})
	doDeck(t, w, p, output, workRequest{Action: "piMove", Planet: planet, Node: 1, Link: 4, Count: 20})
	denyDeck(t, w, p, output, workRequest{Action: "piMove", Planet: planet, Node: 4, Link: 1, Count: 10})
	ex := workRequest{Action: "piExport", Planet: planet, Node: 4, Count: 12}
	cmd, v := deckPreview(t, w, p, output, ex)
	if v.Quote.Charge != 5 {
		t.Fatal(v.Quote)
	}
	doDeck(t, w, p, output, ex)
	badDeck(t, w, p, cmd)
	doDeck(t, w, p, output, workRequest{Action: "piCollect", Planet: planet, Count: 12})
	v = doDeck(t, w, p, output, workRequest{Action: "redeem", Count: 12, Price: max(1, product(output).Price*7/10)})
	if v.Stock[output] != 0 {
		t.Fatal("duplicated product")
	}
	doDeck(t, w, p, output, workRequest{Action: "piLaunch", Planet: planet, Count: 1, Node: 1})
	*clock += 6 * 86400
	w = deckReload(t, w)
	p = w.registry[p.ID]
	_, _ = deckPreview(t, w, p, raw, workRequest{Page: "planet", Planet: planet})
	after := w.hub.Markets.Investors[p.ID].Lands[0]
	if len(after.Launches) != 0 || after.Pins[1].Next != 0 {
		t.Fatal(after)
	}
	u := after.copy()
	u.Routes[0].Path = []int{2, 2, 2, 1}
	if l := (&holding{Lands: []*colony{u}}); l.landsValid() {
		t.Fatal("accepted cycle")
	}
	doDeck(t, w, p, 0, workRequest{Action: "piRemove", Planet: planet})
	if len(w.hub.Markets.Investors[p.ID].Lands) != 0 {
		t.Fatal("decommission failed")
	}
}
