package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestPortRuin(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, defender, e := titanGrid(t, c)
	now := w.now()
	w.now = func() int64 { return now }
	w.millis = func() int64 { return now * 1000 }
	z, id := p.grid, defender.Citadel
	original := w.hub.Yards[id]
	targetDevice(t, w, p, e)
	shot := launchDevice(p, 0)
	shot.Target = e.ID
	run := fireDevice(t, w, p, shot)
	steps(w, run.Delay-1)
	if len(w.hub.Ruins) != 0 || len(z.ruins) != 0 {
		t.Fatal("early wreck")
	}
	steps(w, 1)
	wreck := z.objects[ruinID(id)]
	if wreck == nil || wreck != z.ruins[id] || wreck.Kind != "wreck" || wreck.Variant != e.Variant || wreck.X != e.X || wreck.Y != e.Y || wreck.Z != e.Z || wreck.RimM != e.RimM || wreck.Face != e.Face || !wreck.Immortal || wreck.Badge != "可拾取" || wreck.Lifetime != 7200 {
		t.Fatalf("ruin placement: %+v", wreck)
	}
	losses := 0
	for _, x := range z.effects {
		if x.Effect == "shatter" && x.Victim == e.ID && x.Wreck == wreck.ID {
			losses++
		}
	}
	if losses != 1 || z.find(wreck.ID) != nil || z.objects[e.ID] != nil || z.liability(p, wreck, now) != forbidden {
		t.Fatalf("wrong wreck or receipt: %d", losses)
	}
	var open, private safetyLot
	for _, b := range w.hub.Safety {
		if b.Free {
			open = b
		} else {
			private = b
		}
	}
	if open.Ruin != id || open.Sealed[original.Kernel] != 1 || private.ID == 0 || private.Ruin != 0 || len(private.Sealed) == 0 {
		t.Fatalf("public and protected lots: %+v, %+v", open, private)
	}
	data, book := w.Checkpoint()
	names := map[string]string{}
	for i, id := range c.IDs {
		names[id] = c.Names[i]
	}
	restored := New()
	restored.now, restored.millis = w.now, w.millis
	if err := restored.Restore(book, names); err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		pilotID := c.IDs[i]
		if err := restored.JoinClient(pilotID, names[pilotID], 0, data[pilotID], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	w = restored
	steps(w, 5)
	p = w.registry[p.ID]
	z = p.grid
	e = z.objects[wreck.ID]
	if e == nil || e.Name != wreck.Name || z.objects[postID(id)] != nil {
		t.Fatal("wreck did not survive restart")
	}
	for _, hit := range z.effects {
		if hit.Effect == "shatter" {
			t.Fatal("replayed a previous explosion")
		}
	}
	var room int
	z.showPosts(func(obj Entity) {
		if obj.ID == e.ID {
			room++
		}
	})
	if room != 1 {
		t.Fatal("missing or duplicate public landmark")
	}
	var k int
	for item, n := range open.Sealed {
		if n > 1 && (k == 0 || product(item).Volume < product(k).Volume) {
			k = item
		}
	}
	if k == 0 {
		t.Fatal("empty public installation")
	}
	if z.find(e.ID) != nil {
		t.Fatal("port registered a second salvage or drone site")
	}
	var details yardDetails
	details.planRuinLoad(p, private)
	if details.RuinRoom != nil {
		t.Fatal("protected cargo in the public loading plan")
	}
	details.planRuinLoad(p, open)
	if details.RuinRoom[5372] != 3 || details.RuinRoom[original.Kernel] != 0 {
		t.Fatalf("unexpected loading plan for %d m³: %+v", p.room(), details.RuinRoom)
	}
	before := p.Load[k]
	request := workRequest{Action: "yardRelease", Ticket: open.ID, Count: 1}
	doDeck(t, w, p, k, request)
	if p.Load[k] != before+1 || w.hub.Safety[open.ID].Sealed[k] != open.Sealed[k]-1 || len(w.hub.Safety[private.ID].Sealed) != len(private.Sealed) {
		t.Fatal("partial salvage did not debit the original lot")
	}
	for item := range private.Sealed {
		denyDeck(t, w, p, item, workRequest{Action: "yardRelease", Ticket: private.ID, Count: 1})
		break
	}
	now += wreckLifetime - 1
	steps(w, 6)
	if e.Lifetime != 1 || z.objects[e.ID] != e {
		t.Fatal("early retirement", e.Lifetime)
	}
	stale, _ := deckPreview(t, w, p, k, request)
	now++
	steps(w, 6)
	if z.objects[e.ID] != nil || len(z.ruins) != 0 || len(w.hub.Ruins) != 0 || len(w.hub.Safety) != 1 || w.hub.Safety[private.ID].ID == 0 {
		t.Fatal("two hour expiry touched protected cargo or retained stale lots")
	}
	w.Command(p.ID, stale)
	if p.Load[k] != before+1 {
		t.Fatal("executed expired quote")
	}
}

func TestPortRuinModels(t *testing.T) {
	for item := 5332; item <= 5345; item++ {
		w := New()
		now := justiceClock(w)
		p := slotPilot(t, w, "portowner", 1, 0)
		x := openIndustrialDock(t, w, p, item)
		if w.hub.leaveRuin(x, x.Finish-1) != "" {
			t.Fatal("construction frame dropped a complete port", item)
		}
		if key := w.hub.leaveRuin(x, *now); key != ruinID(x.ID) {
			t.Fatal("lost port", item, key)
		}
		r := w.hub.Ruins[x.ID]
		if !r.valid() || r.Item != item || r.Pad != x.Pad || r.Way != x.Way || r.Face != x.installedFace() {
			t.Fatalf("invalid port orientation or orbit for %d: %+v", item, r)
		}
	}
}

func TestPortRuinProvenance(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, d, e := titanGrid(t, c)
	id := d.Citadel
	names := map[string]string{}
	for i, name := range c.Names {
		names[c.IDs[i]] = name
	}
	z := p.grid
	z.damagePost(p, e, e.HP, &p.ship, "pulse")
	r := w.hub.Ruins[id]
	if r.Item != 5340 || !r.valid() {
		t.Fatal("ordinary guns did not leave a wreck")
	}
	_, snapshot := w.Checkpoint()
	for _, name := range []string{"link protected lot", "wrong port", "other sector", "bad position", "unknown model", "revive port"} {
		t.Run(name, func(t *testing.T) {
			var state ledger
			if err := json.Unmarshal(snapshot, &state); err != nil {
				t.Fatal(err)
			}
			switch name {
			case "link protected lot", "wrong port":
				for k, b := range state.Safety {
					if name == "link protected lot" && !b.Free {
						b.Ruin = id
					}
					if name == "wrong port" && b.Free {
						b.Ruin = state.Serial + 1
					}
					state.Safety[k] = b
				}
			case "revive port":
				state.Ruins[c.Stops[1].Fort] = r
			default:
				bad := r
				if name == "other sector" {
					bad.Realm = -1
				}
				if name == "bad position" {
					bad.Pad[0] = 1e15
				}
				if name == "unknown model" {
					bad.Item = 0
				}
				state.Ruins[id] = bad
			}
			if err := state.validate(names); err == nil || !strings.Contains(err.Error(), "port") {
				t.Fatalf("invalid wreck accepted or unrelated rejection: %v", err)
			}
		})
	}
	// Keep the charred shell on grid when other salvagers have emptied it.
	for k, b := range w.hub.Safety {
		if b.Free {
			delete(w.hub.Safety, k)
		}
	}
	steps(w, 6)
	if z.ruins[id] == nil || z.ruins[id].Badge != "已拾空" {
		t.Fatal("empty landmark")
	}
}
