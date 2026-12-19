package sim

import (
	"fmt"
	"testing"
)

func transport(t *testing.T, i int) (*World, *pilot, *int64) {
	t.Helper()
	w, p, now := shipwright(t, 1)
	p.deliverHull(i)
	w.Command(p.ID, Command{Op: "board", Item: i})
	if p.Active != i {
		t.Fatal(i, p.notices)
	}
	return w, p, now
}
func loadSpecial(p *pilot, action string, i, n int) workRequest {
	return workRequest{Page: "holds", Action: action, Link: p.Active, Ticket: p.Citadel, Node: i, Count: n, Mode: "station"}
}
func TestMaintenanceRun(t *testing.T) {
	for _, host := range []int{150, 152, 156, 172, 180, 186, 192, 212} {
		t.Run(fmt.Sprint(host), func(t *testing.T) {
			w, p, now := transport(t, host)
			sub := 208
			p.deliverHull(sub)
			v := p.Equipment.Ships[sub]
			if v == "" {
				t.Fatal("missing slot fit")
			}
			if !canCarry(host, sub) {
				t.Fatal(host, "no carriage")
			}
			in := loadSpecial(p, "yardShipIn", sub, 1)
			c, b := deckPreview(t, w, p, 0, in)
			if b.Holds.Capacities[0] != codex.Hulls[host].Hangar || b.Quote.Blocked != "" || len(b.Holds.Frames) != 0 || !p.owns(sub) {
				t.Fatal("preview", b.Quote)
			}
			doDeck(t, w, p, 0, in)
			badDeck(t, w, p, c)
			if p.owns(sub) || len(p.Decks[host].Frames) != 1 || p.Decks[host].Frames[0].Fit != v {
				t.Fatal("packing")
			}
			w.Command(p.ID, Command{Op: "board", Item: sub})
			if p.Active != host {
				t.Fatal("boarded a carried hull")
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			w.Command(p.ID, leaveAt(p))
			if p.owns(sub) || p.hullReady(host) == "" || !p.inCapsule() {
				t.Fatal("swapped frame or packed host", p.notices)
			}
			_, m := deckPreview(t, w, p, 0, workRequest{Page: "holds"})
			if m.Holds.Taken != 0 {
				t.Fatal("capsule got deck")
			}
			*now += capsuleTransferSeconds
			w.Command(p.ID, Command{Op: "board", Item: host})
			if p.Active != host {
				t.Fatal("cannot reboard", p.notices)
			}
			if p.TransferUntil > *now {
				denyDeck(t, w, p, 0, loadSpecial(p, "yardShipOut", int(p.Decks[host].Frames[0].Serial), 1))
				*now = p.TransferUntil
			}
			if host == 212 {
				w.Command(p.ID, Command{Op: "undock"})
				w.shiftRealm(p, mouth{0, 0}, 12)
				p.grid.dock(p)
			}
			out := loadSpecial(p, "yardShipOut", int(p.Decks[host].Frames[0].Serial), 1)
			doDeck(t, w, p, 0, out)
			denyDeck(t, w, p, 0, out)
			if !p.owns(sub) || p.Equipment.Ships[sub] != v || !p.here(sub) || p.Decks[host] != nil {
				t.Fatal("did not follow host")
			}
			deckReload(t, w)
		})
	}
}

func TestMaintenanceTransfer(t *testing.T) {
	w, p, now := transport(t, 212)
	p.deliverHull(200)
	code := p.Equipment.Ships[200]
	doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 200, 1))
	w.Command(p.ID, Command{Op: "undock"})
	p.ship.X, p.ship.Y, p.ship.Z = 34, 39, 29
	v := unpilot(t, w, p)
	if p.Decks[212] != nil || len(v.Hold.Deck.Frames) != 1 {
		t.Fatal("ejected without stored frame")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*now += capsuleTransferSeconds + 2
	v = p.grid.vacant[v.Body.ID]
	w.Command(p.ID, enterOrder(p, v))
	if p.Active != 212 || p.Decks[212] == nil || len(p.Decks[212].Frames) != 1 || p.Decks[212].Frames[0].Fit != code {
		t.Fatal("reboard", p.notices)
	}
	*now += capsuleTransferSeconds + 2
	item := p.Decks[212].Frames[0]
	d := loadSpecial(p, "yardLaunchShip", int(item.Serial), 1)
	doDeck(t, w, p, 0, d)
	if len(p.grid.vacant) != 1 || p.Decks[212] != nil || p.owns(200) {
		t.Fatal("launch duplicated")
	}
	denyDeck(t, w, p, 0, d)
	for _, other := range p.grid.vacant {
		if other.Frame.Hull != 200 || other.Frame.Fit != code || distance(&p.ship, &other.Body) < 1 {
			t.Fatal("unsafe release")
		}
	}
	deckReload(t, w)
}
func TestMaintenanceRestrictions(t *testing.T) {
	w, p, _ := transport(t, 152)
	for _, id := range []int{0, 1, 200, 204, 136, 140, 150, 172, 192, 212, 213} {
		if id != 0 {
			p.deliverHull(id)
		}
		denyDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", id, 1))
	}
	for _, id := range []int{144, 148, 208} {
		p.deliverHull(id)
		doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", id, 1))
	}
	if p.Decks[152].shipSpace() != codex.Hulls[144].Volume+codex.Hulls[148].Volume+codex.Hulls[208].Volume {
		t.Fatal("packaged volume used")
	}
	if canCarry(150, 150) || canCarry(212, 212) || canCarry(204, 204) {
		t.Fatal("cycle")
	}
	p.deliverHull(151)
	p.setDeck(151, &shipDeck{Ore: [4]int{1}})
	denyDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 151, 1))
	w, p, _ = transport(t, 150)
	p.deliverHull(208)
	doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 208, 1))
	p.deliverHull(208)
	doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 208, 1))
	p.deliverHull(204)
	denyDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 204, 1))
	if p.Decks[150].shipSpace() != 400000 {
		t.Fatal("capacity")
	}
}

func TestSpecialHoldVolumes(t *testing.T) {
	for _, pair := range [][4]int{{213, plantStore, 5343, 5}, {150, miningStore, 7135, 0}, {150, miningStore, 7135, 5}, {151, miningStore, 7135, 2}, {172, fleetStore, 7017, 5}} {
		h, slot, id, rank := pair[0], pair[1], pair[2], pair[3]
		w, p, _ := transport(t, h)
		p.Institute.Points[268] = courseThreshold(268, rank)
		p.setStats()
		// Compute the boundary independently from the capacity used by the transaction.
		limit := deckLimit(h, slot)
		if slot == miningStore {
			limit = (limit*(100+rank*5) + 50) / 100
		}
		if p.deckCapacity(h, slot) != limit {
			t.Fatal(h, slot, limit, p.deckCapacity(h, slot))
		}
		n := min(maxDeposit-1, limit*1000/product(id).Volume)
		t.Log("hull", h, "grade", rank, "fits", n, "rejects", n+1)
		if n <= 0 {
			t.Fatal("no room")
		}
		stageOrder(w, p, p.berth(), stockpile{id: n + 1})
		ask := loadSpecial(p, "yardKitIn", 0, n+1)
		ask.Slot = slot
		denyDeck(t, w, p, id, ask)
		ask.Count = n
		old := p.loaded()
		c, q := deckPreview(t, w, p, id, ask)
		if q.Quote.Changes[id] != -n || q.Quote.Blocked != "" {
			t.Fatal(q.Quote)
		}
		doDeck(t, w, p, id, ask)
		badDeck(t, w, p, c)
		if !p.acceptsDeck(h, p.Decks[h]) || p.Decks[h].within(h) != (limit == deckLimit(h, slot)) || p.loaded() != old {
			t.Fatal("ordinary capacity charged")
		}
		w = deckReload(t, w)
		p = w.registry[p.ID]
		if (*p.Decks[h].stock(slot))[id] != n {
			t.Fatal("wrong amount")
		}
		ask.Action = "yardKitOut"
		doDeck(t, w, p, id, ask)
		if p.Decks[h] != nil || w.hub.Markets.Investors[p.ID].kits(p.berth())[id] != n+1 {
			t.Fatal("duplication")
		}
		if slot != fleetStore {
			stageOrder(w, p, p.berth(), stockpile{7370: 1})
			ask.Action = "yardKitIn"
			ask.Count = 1
			denyDeck(t, w, p, 7370, ask)
		}
	}
}

func TestMaintenanceLoss(t *testing.T) {
	w, p, now := transport(t, 172)
	p.deliverHull(200)
	doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", 200, 1))
	stageOrder(w, p, p.berth(), stockpile{7017: 2})
	ask := loadSpecial(p, "yardKitIn", 0, 2)
	ask.Slot = fleetStore
	doDeck(t, w, p, 7017, ask)
	w.Command(p.ID, Command{Op: "undock"})
	p.ship.X, p.ship.Y, p.ship.Z = 35, 41, 19
	p.grid.loseShip(p, &Entity{Kind: "pirate", Name: "失控哨戒艇"}, *now)
	if p.owns(172) || p.owns(200) || p.Decks[172] != nil || !p.inCapsule() {
		t.Fatal("carrier survived")
	}
	if len(p.grid.vacant) > 1 {
		t.Fatal("duplicate survivor")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if len(p.Decks) != 0 {
		t.Fatal("resurrected cargo")
	}
}
