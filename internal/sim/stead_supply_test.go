package sim

import (
	"encoding/json"
	"math"
	"slices"
	"testing"
)

func checkShelfPractice(t *testing.T, w *World, p *pilot, ticket int64) {
	t.Helper()
	orig := w.hub.Yards[ticket]
	if orig.Locker[5392] != 1 || orig.Vault[p.ID][5390] != 1 || orig.Vault[p.ID][5392] != 0 || orig.Locker[5390] != 0 {
		t.Fatal("starter bins")
	}
	req := workRequest{Page: "stead", Action: "yardFit", Bin: "private", Ticket: ticket}
	_, q := deckPreview(t, w, p, 5390, req)
	v := q.Quote
	if q.Port >= 0 || v.Blocked != "" || v.Fitting == nil || v.Fitting.Delta != -1 || v.Fitting.Before != 1 || v.Fitting.After != 0 || v.Charge != 0 || v.Plant.After.Fire.Trim.Velocity != 1.06 {
		t.Fatal(q.Port, v)
	}
	doDeck(t, w, p, 5390, req)
	denyDeck(t, w, p, 5392, req)
	req.Bin = "shared"
	doDeck(t, w, p, 5392, req)
	y := w.hub.Yards[ticket]
	u := y.wallParameters(p, w.now())
	if len(y.Parts) != len(orig.Parts)+2 || math.Abs(u.Trim.Velocity-1.06*(1+0.045*math.Exp(-1/(2.67*2.67)))) > 1e-12 {
		t.Fatal("second panel")
	}
	req.Action = "yardRemove"
	req.Node = len(y.Parts) - 1
	doDeck(t, w, p, 5392, req)
	y = w.hub.Yards[ticket]
	if y.Vault[p.ID][5390] != 0 || y.Locker[5392] != 1 || y.Parts[len(y.Parts)-1].Item != 5390 || orig.Vault[p.ID][5390] != 1 || orig.Locker[5392] != 1 {
		t.Fatal("shelf return")
	}
	w.Command(p.ID, deckWatch(p))
	deck := chair(t, w, p)
	if deck.Spec.Trim.Velocity != 1.06 || len(deck.Racks) != 7 || deck.Racks[0].Clip.Charge != 8324 {
		t.Fatal(deck.Spec)
	}
}

func TestShelfTransactions(t *testing.T) {
	w, p, b, base, _ := wallWorld(t, "wall")
	const id = 5390
	x := base.clone()
	if !x.reserve(p.ID, id, 1) || !x.reserve(b.ID, id, 2) {
		t.Fatal("no personal shelf")
	}
	x.Locker.add(id, 1)
	w.hub.publishYard(x)
	req := workRequest{Action: "yardFit", Page: "stead", Ticket: base.ID, Bin: "private", Mode: "offline"}
	for _, bad := range []string{"pilot", "locker", "shared ", "private:mate", "cargo", "PUBLIC"} {
		r := req
		r.Bin = bad
		denyDeck(t, w, p, id, r)
	}
	denyDeck(t, w, b, id, req)
	// The visitor can use this public berth, never its fitting resources.
	req.Bin = "shared"
	denyDeck(t, w, b, id, req)
	cmd, preview := deckPreview(t, w, p, id, req)
	if cmd.Target == "" || len(preview.Quote.Cargo) > 0 || len(preview.Quote.Changes) > 0 || len(preview.Quote.Vault) > 0 || preview.Quote.Fitting == nil || x.Locker[id] != 1 {
		t.Fatal("stock leaked in quote", preview.Quote)
	}
	first := len(x.Parts)
	doDeck(t, w, p, id, req)
	next := w.hub.Yards[x.ID]
	if next.Locker[id] != 0 || next.Parts[first].On || next.Vault[p.ID][id] != 1 || next.Vault[b.ID][id] != 2 {
		t.Fatal("source substitution")
	}
	var reply workView
	if err := json.Unmarshal(w.Command(p.ID, cmd), &reply); err != nil || reply.Done != "" || w.hub.Yards[x.ID] != next || next.Vault[p.ID][id] != 1 {
		t.Fatal(err, reply.Done)
	}
	req.Action = "yardEnable"
	req.Mode = ""
	req.Node = first
	denyDeck(t, w, p, id, req)
	req.Bin = ""
	doDeck(t, w, p, id, req)
	req.Action = "yardRemove"
	req.Bin = "private"
	doDeck(t, w, p, id, req)
	back := w.hub.Yards[x.ID]
	if back.Vault[p.ID][id] != 2 || back.Vault[b.ID][id] != 2 || !slices.Equal(back.Parts, x.Parts) {
		t.Fatal("custody mismatch")
	}
	if x.Locker[id] != 1 || x.Vault[p.ID][id] != 1 {
		t.Fatal("mutated snapshot")
	}
	_, raw := w.Checkpoint()
	restored := New()
	if err := restored.Restore(raw, w.hub.names); err != nil {
		t.Fatal(err)
	}
	after := restored.hub.Yards[x.ID]
	if after.Vault[p.ID][id] != 2 || after.Vault[b.ID][id] != 2 || after.Locker[id] != 0 {
		t.Fatal("lost stock on restart")
	}
}

func TestShelfReturnedCharge(t *testing.T) {
	w, p, _, x, _ := wallWorld(t, "wall")
	req := workRequest{Action: "yardRemove", Node: 1, Page: "stead", Ticket: x.ID, Bin: "private"}
	_, q := deckPreview(t, w, p, 5393, req)
	if f := q.Quote.Fitting; f == nil || f.Rounds != 9 || f.Charge != 8325 || f.Delta != 1 || f.Before != 0 || f.After != 1 || q.Quote.Key == "" {
		t.Fatal("missing refund", q.Quote)
	}
	before := x.Locker[8325]
	doDeck(t, w, p, 5393, req)
	y := w.hub.Yards[x.ID]
	if y.Locker[8325] != before+9 || y.Vault[p.ID][5393] != 1 || y.Vault[p.ID][8325] != 0 || x.Parts[1].Clip.Units != 9 {
		t.Fatal("refund destination")
	}
	req = workRequest{Action: "yardFit", Page: "stead", Ticket: x.ID, Bin: "private"}
	doDeck(t, w, p, 5393, req)
	z := w.hub.Yards[x.ID]
	if z.Vault[p.ID][5393] != 0 || z.Parts[len(z.Parts)-1].Clip != (wallMagazine{}) || z.Locker[8325] != before+9 {
		t.Fatal("reloaded without payment")
	}
}

func TestShelfCapacityAndConcurrentManagement(t *testing.T) {
	w, p, _, site := trimWorld(t, "trimDock")
	x := site.clone()
	x.Locker.add(5390, 2)
	x.Locker.add(5485, 1)
	w.hub.publishYard(x)
	req := workRequest{Action: "yardFit", Page: "stead", Ticket: x.ID, Bin: "shared"}
	cmd, v := deckPreview(t, w, p, 5390, req)
	if v.Quote.Blocked != "" || v.Quote.Fitting == nil || v.Quote.Fitting.Before != 2 {
		t.Fatal(v.Quote)
	}
	y := x.clone()
	y.Locker.add(5390, -1)
	w.hub.publishYard(y)
	var result workView
	if err := json.Unmarshal(w.Command(p.ID, cmd), &result); err != nil || result.Done != "" || w.hub.Yards[x.ID] != y {
		t.Fatal("stale fitting", err, result.Done)
	}
	doDeck(t, w, p, 5390, req)
	doDeck(t, w, p, 5485, req)
	q := w.hub.Yards[x.ID].clone()
	q.Locker.add(5370, q.room()/4000)
	w.hub.publishYard(q)
	req.Action = "yardRemove"
	req.Node = 1
	denyDeck(t, w, p, 5390, req)
	req.Node = 2
	denyDeck(t, w, p, 5485, req)
	req.Bin = ""
	doDeck(t, w, p, 5485, req)
	if w.hub.Yards[x.ID].Locker[5485] != 0 || w.hub.Yards[x.ID].Vault[p.ID][5485] != 0 {
		t.Fatal("recovered burnt rig")
	}
}
