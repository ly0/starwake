package sim

import (
	"encoding/json"
	"testing"
)

func prepareTower(t *testing.T, w *World, p *pilot, k int) *stead {
	t.Helper()
	prepareSkipper(t, w, p, 7)
	p.Ranks[14] = 5
	teachDeck(t, w, p, 3, 3)
	return openMoor(t, w, p, k)
}
func TestFieldRelay(t *testing.T) {
	for _, key := range []int{5000, 5001, 5008, 5037} {
		w := New()
		tm := justiceClock(w)
		p := slotPilot(t, w, "kin", 240, 0)
		b := slotPilot(t, w, "stray", 240, 0)
		x := prepareTower(t, w, p, key)
		ref := x.ID
		req := workRequest{Action: "yardLink", Ticket: ref}
		*tm = x.Finish
		if key < 5002 {
			denyDeck(t, w, b, 0, req)
			doDeck(t, w, p, 0, req)
			denyDeck(t, w, p, 0, req)
			if p.RelayKey.Fixed != *tm+300 || p.RelayKey.Full <= *tm || w.hub.Airwaves[240].Drift <= *tm {
				t.Fatal("clocks", p.RelayKey)
			}
			w.Command(p.ID, Command{Op: "move", X: 40})
			w.Command(p.ID, Command{Op: "transferOrbit", Origin: 241, Item: 4, Value: 0})
			if p.Action != "idle" {
				t.Fatal("left", p.Action)
			}
			*tm += 240
			req.Action = "yardSample"
			denyDeck(t, w, p, 0, req)
		} else {
			w.hub.Airwaves = map[int]fieldStrength{240: {Influence: [4]int{30, 30, 0, 0}}}
		}
		w = deckReload(t, w)
		p, b = w.registry[p.ID], w.registry[b.ID]
		if key < 5002 && !p.fastening(*tm) {
			t.Fatal("lost restrictions")
		}
		z := p.grid
		x = w.hub.Yards[ref]
		for j, d := range x.thresholds() {
			*tm += int64(d - x.Field.Seconds)
			z.checkYards(5)
			r := z.space.raid
			if r == nil || r.Post != ref || r.Wave != j+1 || r.Remaining < 2 {
				t.Fatalf("item %d wave %d did not activate %+v", key, j, w.hub.Yards[ref].Field)
			}
			*tm += 12
			z.checkYards(10)
			if w.hub.Yards[ref].Field.Seconds != d {
				t.Fatal("progress despite hostile")
			}
			z.hitInvader(p, &r.units[0].Entity, 100000)
			if j == 0 {
				paid := p.Credits
				w = deckReload(t, w)
				p, b = w.registry[p.ID], w.registry[b.ID]
				z = p.grid
				z.checkYards(10)
				r = z.space.raid
				if r == nil || r.Remaining != r.Size-1 || r.units[0].HP != 0 || p.Credits != paid {
					t.Fatal("duplicated defeated group")
				}
			}
			for _, a := range r.units {
				if a.HP > 0 {
					z.hitInvader(p, &a.Entity, 100000)
				}
			}
			x = w.hub.Yards[ref]
			if z.space.raid != nil || x.waiting() {
				t.Fatal(x.Field)
			}
		}
		*tm += int64(x.analysisTime() - x.Field.Seconds)
		z.checkYards(15)
		x = w.hub.Yards[ref]
		if key >= 5002 {
			got := w.hub.Airwaves[240].Influence
			if x != nil || key == 5008 && got[1] != 29 || key == 5037 && got[0] != 31 {
				t.Fatal("influence", got)
			}
			deckReload(t, w)
			continue
		}
		if x == nil || x.Field.Ready != *tm || x.Field.Seconds != x.analysisTime() {
			t.Fatal("last", x)
		}
		w = deckReload(t, w)
		p, b = w.registry[p.ID], w.registry[b.ID]
		z = p.grid
		b.grid.command(b, Command{Op: "undock"})
		toPlanet(t, w, b)
		denyDeck(t, w, b, 0, req)
		if key == 5000 {
			c, _ := deckPreview(t, w, p, 0, req)
			doDeck(t, w, p, 0, req)
			badDeck(t, w, p, c)
			if p.Load[7079] != 5 || w.hub.Yards[ref] != nil {
				t.Fatal(p.Load)
			}
		} else {
			*tm += 120
			denyDeck(t, w, p, 0, req)
			z.checkYards(20)
			if w.hub.Yards[ref] != nil || len(w.hub.Safety) != 1 {
				t.Fatal("drop", w.hub.Yards[ref])
			}
			for id, x := range w.hub.Safety {
				if !x.Free || x.Sealed[7079] != 8 {
					t.Fatal("item", x)
				}
				doDeck(t, w, b, 7079, workRequest{Action: "yardRelease", Ticket: id, Count: 8})
				denyDeck(t, w, b, 7079, workRequest{Action: "yardRelease", Ticket: id, Count: 8})
			}
		}
		deckReload(t, w)
	}
}
func TestFieldShield(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	p := slotPilot(t, w, "relay", 240, 0)
	x := prepareTower(t, w, p, 5001)
	*tm = x.Finish
	req := workRequest{Action: "yardLink", Ticket: x.ID}
	p.RelayKey.Full = *tm + fullRecovery
	denyDeck(t, w, p, 0, req)
	p.RelayKey = fieldAccess{}
	w.hub.Airwaves = map[int]fieldStrength{240: {Drift: *tm + quietSpan}}
	denyDeck(t, w, p, 0, req)
	*tm += 120
	w.hub.Airwaves = nil
	doDeck(t, w, p, 0, req)
	z := p.grid
	*tm += 314
	z.checkYards(5)
	r := z.space.raid
	if r == nil {
		t.Fatal("no wave")
	}
	raw, _ := json.Marshal(w.hub.Yards[x.ID])
	z.damagePost(nil, &z.posts[x.ID].Entity, 10000000, &r.units[0].Entity, "pulse")
	if w.hub.Yards[x.ID] != nil || z.space.raid != nil || len(w.hub.Safety) > 0 {
		t.Fatal("interruption", string(raw))
	}
	deckReload(t, w)
}
