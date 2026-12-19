package sim

import (
	"fmt"
	"testing"
)

// Execute a signed multi-run order for each component, including the
// transition through an offline checkpoint and full shipment to the port.
func TestKeelComponents(t *testing.T) {
	count := 0
	for k, recipe := range harbors.Keels {
		if recipe.Hull != 0 {
			continue
		}
		count++
		t.Run(fmt.Sprint(k), func(t *testing.T) {
			w, p, now := shipwright(t, 1)
			x := openIndustrialDock(t, w, p, 5342)
			equipYard(t, w, p, x, 5407)
			r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Count: 2}
			m := shipyardPlan(t, w, p, k, r)
			if m.Why != "" || m.Units != 2*recipe.Units || m.Hull != 0 || m.Service != "forge" || m.Seconds <= 0 || !m.Measured || len(m.Inputs) != len(recipe.Inputs) {
				t.Fatal("plan", k, m)
			}
			denyDeck(t, w, p, k, r)
			for id, used := range m.Inputs {
				if used < 2 || used > 2*recipe.Inputs[id] {
					t.Fatal("material", k, id, used)
				}
			}
			stageOrder(w, p, 1, m.Inputs)
			c, v := deckPreview(t, w, p, k, r)
			if c.Target == "" || v.Quote.Charge < m.Fee {
				t.Fatal("estimate", v.Quote)
			}
			before := p.Credits
			doDeck(t, w, p, k, r)
			badDeck(t, w, p, c)
			if p.Credits != before-v.Quote.Charge || len(w.hub.Markets.Investors[p.ID].kits(1)) != 0 {
				t.Fatal("debit", k)
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			x = w.hub.Yards[x.ID]
			if len(x.Jobs) != 1 || x.Jobs[0].Product != k || x.Jobs[0].Units != m.Units {
				t.Fatal("pending", x.Jobs)
			}
			j := x.Jobs[0]
			claim := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)}
			*now = j.Until - 1
			denyDeck(t, w, p, k, claim)
			*now++
			doDeck(t, w, p, k, claim)
			denyDeck(t, w, p, k, claim)
			if w.hub.Markets.Investors[p.ID].kits(1)[k] != m.Units || len(w.hub.Yards[x.ID].Jobs) > 0 {
				t.Fatal("delivery")
			}
		})
	}
	if count != 65 {
		t.Fatal(count)
	}
}

// Build, commission, and undock every military and industrial capital.
// The eleven civilian station recipes are covered by TestKeelFreighters.
func TestKeelPatterns(t *testing.T) {
	outer, sites := poweredSystem(t)
	total, heavy, conversions := 0, 0, 0
	for i := range hullCount {
		if !capital(i) {
			continue
		}
		total++
		k := pattern(i)
		parent := harbors.Keels[k].Parent
		if parent != 0 {
			conversions++
		}
		if supercapital(i) {
			heavy++
		}
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			system := 1
			if supercapital(i) {
				system = outer
			}
			w, p, now := shipwright(t, system)
			x := openIndustrialDock(t, w, p, 5343)
			var grid *stead
			if supercapital(i) {
				grid = heavyNetwork(t, w, p, now, sites)
				equipYard(t, w, p, x, 5405)
			} else {
				equipYard(t, w, p, x, 5415)
			}
			r := workRequest{Action: "yardBuild", Ticket: x.ID, Page: "stead", Count: 1, Mode: "barge"}
			if parent != 0 {
				denyDeck(t, w, p, k, r)
				p.deliverHull(parent)
				w.Command(p.ID, Command{Op: "board", Item: parent})
				if p.Active != parent {
					t.Fatal("cannot commission parent", p.notices)
				}
				w.Command(p.ID, Command{Op: "undock"})
				orderCitadel(w, p, x)
				untilMoored(t, w, p, x)
				w.Command(p.ID, leaveAt(p))
				if !p.inCapsule() {
					t.Fatal("failed to berth parent")
				}
			}
			m := shipyardPlan(t, w, p, k, r)
			if m.Why != "" || m.Hull != i || m.Parent != parent || m.Inputs[k] != 1 || m.LaunchOnly != supercapital(i) {
				t.Fatal("plan", m)
			}
			stageOrder(w, p, system, m.Inputs)
			doDeck(t, w, p, k, r)
			if p.owns(i) || parent != 0 && p.owns(parent) {
				t.Fatal("commissioned too early")
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			x = w.hub.Yards[x.ID]
			j := x.Jobs[0]
			claim := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)}
			denyDeck(t, w, p, k, claim)
			if grid != nil {
				*now += 3600
				x = w.hub.yard(x.ID, *now)
				for *now < j.Until {
					hours := min(72, int((j.Until-*now+3599)/3600))
					n := hours * 90
					stageOrder(w, p, system, stockpile{7084: n})
					doDeck(t, w, p, 7084, workRequest{Action: "yardKeep", Ticket: grid.ID, Count: n, Mode: "shared"})
					*now = min(j.Until, *now+int64(hours*3600))
					x = w.hub.yard(x.ID, *now)
					if !x.Parts[1].On {
						t.Fatal("shutdown", x.Jobs)
					}
				}
			} else {
				*now = j.Until
			}
			if p.Citadel == 0 {
				denyDeck(t, w, p, k, claim)
				w.Command(p.ID, Command{Op: "undock"})
				orderCitadel(w, p, x)
				untilMoored(t, w, p, x)
			}
			doDeck(t, w, p, k, claim)
			if p.Quays[i] != x.ID || !p.here(i) || !p.owns(i) {
				t.Fatal("missing hull", i)
			}
			denyDeck(t, w, p, k, claim)
			w = deckReload(t, w)
			p = w.registry[p.ID]
			w.Command(p.ID, Command{Op: "board", Item: i})
			if p.Active != i {
				t.Fatal("board", p.notices)
			}
			if parent != 0 {
				w.Command(p.ID, Command{Op: "undock"})
				if !p.Docked || p.TransferUntil <= *now {
					t.Fatal("capsule handoff cooldown missing")
				}
				*now = p.TransferUntil
			}
			w.Command(p.ID, Command{Op: "undock"})
			if p.Docked || p.Citadel != 0 || p.Class != i {
				t.Fatal("deployment", p.notices)
			}
		})
	}
	if total != 48 || heavy != 14 || conversions != 8 {
		t.Fatal(total, heavy, conversions)
	}
}
