package sim

import (
	"math"
	"testing"
)

func TestRehearsalAdmission(t *testing.T) {
	for _, bad := range []string{"", "../cast", "user", "Relay", "1", "cast ", "--data"} {
		if _, e := NewRehearsal(bad); e == nil {
			t.Fatal("unlisted course", bad)
		}
	}
	for _, course := range []string{"cast", "contract", "relay", "approach", "silence", "break", "balance", "sweep", "watch", "arc", "signal", "ripple", "undertow", "sortie", "aircover", "refit", "salvage", "furnace", "slipway", "dew", "cordon", "cask", "retort", "landfall", "redsalt", "blueice", "cinder", "mare", "coral", "ringmoon", "cloudsea", "jetstream"} {
		t.Run(course, func(t *testing.T) {
			c, err := NewRehearsal(course)
			if err != nil {
				t.Fatal(err)
			}
			if c.Course != course || len(c.Stops) != 3 || len(c.IDs) != 3 || len(c.Names) != 3 || len(c.Data) != 3 {
				t.Fatal("incomplete exercise")
			}
			names := map[string]string{}
			for i, id := range c.IDs {
				names[id] = c.Names[i]
			}
			w := New()
			if e := w.Restore(c.Ledger, names); e != nil {
				t.Fatal(e)
			}
			// Chrome admits the student first. Each remote gate must already
			// work before any local receiver or range officer has joined.
			if e := w.JoinClient(c.IDs[0], c.Names[0], 0, c.Data[0], "s3", 143); e != nil {
				t.Fatal(e)
			}
			steps(w, 10)
			p := w.registry[c.IDs[0]]
			s := c.Stops[0]
			gate, other := w.hub.Yards[s.Gate], w.hub.Yards[c.Stops[1].Gate]
			sector := s.Sector
			if s.Lab != nil && s.Lab.Site != 0 {
				sector = s.Lab.Sector
			}
			if s.Landing != nil {
				sector = s.Landing.Sector
			}
			if p.sector != sector || gate == nil || other == nil || gate.Bridge != other.ID || other.Bridge != gate.ID || !gate.warm() || !other.warm() {
				t.Fatal("missing alliance route")
			}
			switch course {
			case "cast", "contract":
				plan := &sitePlan{Way: gate.Way, Ref: s.Gate, East: 574061, North: 83615, Up: -67420, Bearing: 107}
				req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "corp", Planet: s.Planet, Site: plan}
				if course == "cast" {
					if p.Active != 5 || p.Docked || p.Truss[beaconItem] != 1 {
						t.Fatal("cargo")
					}
					denyDeck(t, w, p, beaconItem, req)
					w.Command(p.ID, Command{Op: "explore", Mode: "castPoint", Origin: p.sector + 1, Item: p.grid.info.Orbit, Work: &req, Value: beaconItem})
					if p.Action != "spool" {
						t.Fatal("departure", p.Action, p.notices)
					}
					for i := 0; i < 2300 && p.Action != "idle"; i++ {
						steps(w, 1)
					}
					if p.Action != "idle" || p.grid.info.Orbit != gate.Way {
						t.Fatal("placement", p.Action)
					}
				} else if !p.Docked {
					t.Fatal("port")
				}
				x := authorizeYard(t, w, p, beaconItem, req)
				if x.Azimuth != 107 || x.Way != gate.Way || x.Corporation != gate.Corporation {
					t.Fatal("anchoring")
				}
			case "relay":
				if math.Abs(gate.distance(p.grid, p)-1.25) > .01 {
					t.Fatal("distance", p.position(), gate.distance(p.grid, p))
				}
				f := w.hub.relayView(gate, p, w.now())
				if f.Halt != "" || f.Problem != "" || f.Outbound.Denied != "" {
					t.Fatal(f.Halt, f.Problem, f.Outbound.Denied)
				}
				q, b := f.Outbound, f.Inbound
				w.Command(p.ID, Command{Op: "explore", Mode: "bridge", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Ref: gate.ID, RunID: f.Paired, Slot: q.Home + 1, Price: q.Cost, Lane: b.Home + 1, Trade: int64(b.Cost), Target: b.Denied})
				if p.sector != other.Realm || !p.receiving() {
					t.Fatal("transit", p.notices)
				}
			case "cloudsea", "jetstream":
				testSkySurvey(t, w, p, s, course)
			case "landfall", "redsalt", "blueice", "cinder", "mare", "coral", "ringmoon":
				testHomeLanding(t, w, p, s, course)
			case "dew", "cordon", "cask", "retort":
				testLabShift(t, w, p, course, s)
			case "salvage", "slipway", "furnace":
				testShipyardShift(t, w, p, course, s.Fort)
			case "signal", "ripple", "undertow":
				testPracticeSignals(t, w, c)
			case "refit":
				if !p.Docked || p.Citadel != s.Fort {
					t.Fatal("not moored", p.Citadel)
				}
				checkShelfPractice(t, w, p, s.Fort)
			case "sortie", "aircover":
				testWingClass(t, w, p, course)
			case "arc":
				if !p.Docked || p.Citadel != s.Fort || len(p.grid.vacant) != 6 {
					t.Fatal("arc post", p.Citadel, s)
				}
				w.Command(p.ID, deckWatch(p))
				v := chair(t, w, p)
				if len(v.Racks) != 2 || v.Racks[0].Mount != arcUnit || v.Racks[0].Block != "" || v.Spec.ArcCount != 10 {
					t.Fatal(v.Spec, v.Racks)
				}
				var entry *Entity
				for _, u := range p.grid.vacant {
					if u.Body.Class == 156 {
						entry = &u.Body
					}
				}
				if entry == nil {
					t.Fatal("missing lead")
				}
				w.Command(p.ID, wallBid(t, w, p, "lock", -1, entry.ID))
				lock := p.grid.fireDecks[s.Fort].contact(entry.ID)
				if lock == nil {
					t.Fatal("no lock", p.notices)
				}
				steps(w, lock.Left)
				if path := p.grid.arcPath(entry, 10, w.now()); len(path) != 6 {
					t.Fatal("opening", path)
				}
				w.Command(p.ID, wallBid(t, w, p, "ignite", 0, entry.ID))
				steps(w, 69)
				if len(p.grid.vacant) != 0 {
					t.Fatal("still afloat", p.notices)
				}
			case "watch":
				if !p.Docked || p.Citadel != s.Fort || s.Fort == 0 || w.hub.Yards[s.Fort].Corporation != p.guild() {
					t.Fatal("watch officer", p.Citadel, s)
				}
				w.Command(p.ID, deckWatch(p))
				v := chair(t, w, p)
				if len(v.Racks) != 7 || v.Racks[1].Rounds != 5 || v.Stock[flakID] != 3000 || v.Racks[0].Clip.Units != 66 || v.Racks[1].Loading != 0 {
					t.Fatal("armory", v.Racks, v.Stock)
				}
			case "approach":
				x := w.hub.Yards[s.Light]
				if x.distance(p.grid, p) < 1200 {
					t.Fatal("short approach", p.position())
				}
				if why := p.grid.callOnYard(p, s.Light, w.now(), 0); why != "" || p.Action != "align" {
					t.Fatal(why, p.Action)
				}
				for i := 0; i < 1500 && p.Action != "idle"; i++ {
					steps(w, 1)
				}
				if gap := x.distance(p.grid, p); gap > 3 || p.Action != "idle" {
					t.Fatal("arrival", gap, p.Action)
				}
			case "silence":
				doDeck(t, w, p, jammerSystem, workRequest{Page: "stead", Action: "yardEnable", Ticket: s.Arrays[0]})
				q := w.hub.radioStatus(s.Sector, w.now())
				if q.Count != 3 || q.Beacons != 1 || q.Pending < w.now()+298 || q.Jammer != s.Arrays[0] {
					t.Fatal(q)
				}
			case "break":
				if !w.hub.Yards[s.Arrays[0]].has("barrier", w.now()) || w.hub.Yards[s.Light].warm() {
					t.Fatal("barrier")
				}
				doDeck(t, w, p, jammerSystem, workRequest{Page: "stead", Action: "yardDisable", Ticket: s.Arrays[0]})
				doDeck(t, w, p, beaconSystem, workRequest{Page: "stead", Action: "yardEnable", Ticket: s.Light})
				if !w.hub.Yards[s.Light].warm() {
					t.Fatal("beacon offline")
				}
			case "balance":
				doDeck(t, w, p, jammerGrid, workRequest{Action: "yardPrioritize", Page: "stead", Ticket: s.Hub, Node: 2, Link: 0})
				if w.hub.Yards[s.Hub].Parts[0].Item != jammerGrid {
					t.Fatal("power order")
				}
			case "sweep":
				q := sounding(t, w, p, Command{}, true).Recon
				e := p.grid.objects[postID(s.Hub)]
				if q == nil || len(q.Choices) != 3 || e == nil || p.Active != 3 || distance(e, &p.ship) > 3 {
					t.Fatal("survey contact", p.position())
				}
				cmd := Command{Mode: "surveyPost", Target: e.ID, Ref: s.Hub, Slot: 8, Value: 7091, RunID: p.Equipment.Order}
				sounding(t, w, p, cmd, false)
				targetDevice(t, w, p, e)
				d := sounding(t, w, p, cmd, true).Recon
				if d == nil || d.Board == nil || d.Active == nil || d.Active.Ref != s.Hub {
					t.Fatal("connection", d)
				}
			}
		})
	}
}
