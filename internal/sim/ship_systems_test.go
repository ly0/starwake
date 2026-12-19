package sim

import (
	"encoding/json"
	"fmt"
	"slices"
	"testing"
)

func systemHull(t *testing.T, h int) (*World, *pilot, *int64) {
	t.Helper()
	w, p, now := transport(t, h)
	p.setEquipment(fittedShip{Hull: h, Core: p.Fit})
	p.setStats()
	p.restore()
	return w, p, now
}
func mountSystem(t *testing.T, w *World, p *pilot, slot, item int) {
	t.Helper()
	acquire(t, w, p, item, 1)
	doDeck(t, w, p, item, workRequest{Page: "survey", Action: "rackMount", Mode: "vault", Slot: slot})
	if p.Equipment.Instruments[p.Active][slot] != item {
		t.Fatal("lost installed system", item, slot)
	}
}
func TestShipSystemsCatalog(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	var hardware, compatible, n int
	for id := 7619; id <= 7707; id++ {
		a := product(id)
		if a.Group != "capital" || a.Flight == nil || a.Art != id || a.Flight.Family <= 0 {
			t.Fatal(id)
		}
		rack := a.n("rack")
		if rack == 0 {
			if mounted(id) != nil || a.Branch != "reservoir" && a.Branch != "orderAmmo" {
				t.Fatal(id)
			}
			continue
		}
		hardware++
		if rack < 1 || rack > 3 || a.n("cycleMS") < 1 || a.n("cpu") < 1 || a.n("mw") < 1 || len(a.Flight.Ships) < 1 {
			t.Fatal(id)
		}
		slot := (rack - 1) * 8
		for h := range hullCount {
			v := fittedShip{Hull: h}
			var devices meterRack
			devices[slot] = id
			_, why := v.inspectSlots(p.Ranks, p.mind, p, devices)
			allowed := slices.Contains(a.Flight.Ships, h)
			if (why == "") != allowed {
				t.Errorf("%d on %d allowed=%t problem=%s", id, h, allowed, why)
			}
			if allowed {
				compatible++
			}
			n++
		}
	}
	if hardware != 70 || n != 70*hullCount {
		t.Fatal(hardware, n)
	}
	t.Log("checked", n, "combinations", compatible, "admitted")
}
func TestShipSystemsMarket(t *testing.T) {
	for id := 7619; id <= 7707; id++ {
		t.Run(fmt.Sprint(id), func(t *testing.T) {
			a := product(id)
			if a.n("rack") == 0 {
				w, p, _ := shipwright(t, 1)
				acquire(t, w, p, id, 1)
				doDeck(t, w, p, id, workRequest{Action: "load", Count: 1})
				if p.Load[id] != 1 {
					t.Fatal("missing supplies")
				}
				return
			}
			w, p, _ := systemHull(t, a.Flight.Ships[0])
			slot := (a.n("rack") - 1) * 8
			mountSystem(t, w, p, slot, id)
			read := func(off bool) {
				var d systemsBoard
				if e := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings"}), &d); e != nil || d.Hull != p.Active || len(d.Slots) != 1 || d.Revision != p.Equipment.Order || d.Channels != p.channelLimit() {
					t.Fatal("system readout", e, d)
				}
				row := d.Slots[0]
				item, count, draw := p.systemBill(a, 0)
				if row.Unit != id || row.Slot != slot || row.Steps != p.systemLength(a) || row.Fuel != item || row.Count != count || row.Draw != draw || row.Offline != off || row.CanRepeat != canLoop(a) {
					t.Fatal("readout mismatch", row)
				}
			}
			read(false)
			view := p.scienceView()
			if view.Slots[slot] != id || view.UsedCPU < 1 || view.UsedPG < 1 {
				t.Fatal(view)
			}
			doDeck(t, w, p, id, workRequest{Action: "rackOff", Slot: slot})
			if v := p.scienceView(); v.Slots[slot] != -id || v.UsedPG != 0 || v.UsedCPU != 0 {
				t.Fatal("offline draw", v)
			}
			read(true)
			doDeck(t, w, p, id, workRequest{Action: "rackOn", Slot: slot})
			doDeck(t, w, p, id, workRequest{Action: "rackLeave", Slot: slot})
			if v := p.scienceView(); v.Slots[slot] != 0 || v.UsedPG != 0 {
				t.Fatal("left fitted", v)
			}
		})
	}
}
func TestShipSystemsCompatibility(t *testing.T) {
	var old meterRack
	if err := json.Unmarshal([]byte("[7067,0,0,0,0,0,0,0,-7072,0,0,0,0,0,0,0]"), &old); err != nil || old[8] != -7072 || old[16] != 0 {
		t.Fatal(err, old)
	}
	for _, h := range []int{150, 151, 152, 172, 176, 180, 186, 192} {
		_, p, _ := systemHull(t, h)
		m := harbors.Systems.Cells[h-8][3]
		want := map[int]int{150: 3, 151: 2, 152: 3, 172: 2, 176: 3, 180: 2, 186: 2, 192: 3}
		if m != want[h] {
			t.Fatal(h, m)
		}
		var r meterRack
		for i := range m + 1 {
			r[i] = 7672 + i
		}
		v := fittedShip{Hull: h}
		if r.reserve(v, p, &rackUse{}) == "" {
			t.Fatal("excess command links", h)
		}
		r[m] *= -1
		if s := r.reserve(v, p, &rackUse{}); s != "" {
			t.Fatal(h, s)
		}
		v.Slots[m] = 21
		if r.reserve(v, p, &rackUse{}) == "" {
			t.Fatal("double-booked slot", h)
		}
	}
	w, p, _ := systemHull(t, 156)
	req := workRequest{Page: "survey", Action: "rackMount", Mode: "buy"}
	denyDeck(t, w, p, 7621, req)
	mountSystem(t, w, p, 0, 7619)
	req.Slot = 1
	denyDeck(t, w, p, 7620, req)
	req.Action = "rackDark"
	denyDeck(t, w, p, 7620, req)
	req.Slot = 16
	req.Action = "rackMount"
	denyDeck(t, w, p, 7637, req)
	mountSystem(t, w, p, 16, 7638)
	save := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ship.Name, -1, save); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.Active != 156 || p.Equipment.Instruments[156][16] != 7638 || p.Equipment.Instruments[156][0] != 7619 {
		t.Fatal("reconnect", p.Active, p.scienceView())
	}
}
