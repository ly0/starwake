package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func readSiteSurvey(t testing.TB, w *World, p *pilot, item int, mode string, planet, moon int) *siteSurvey {
	t.Helper()
	r := workRequest{Page: "stead", Mode: mode, Planet: planet, Moon: moon}
	var d struct {
		Pages struct {
			Stead yardDetails `json:"stead"`
		}
	}
	if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "workshop", Item: item, Work: &r}), &d); err != nil {
		t.Fatal(err)
	}
	return d.Pages.Stead.Check
}

func TestAnchorageQuoteParity(t *testing.T) {
	w, p, now := fleetOwner(t)
	for _, k := range []int{5332, 5333, 5334, 5342, 5345, 5348, 6833, 6834} {
		w.hub.Markets.account(p.ID).at(p.berth()).addTraded(k, 1)
	}
	if readSiteSurvey(t, w, p, 0, "", 1, 1) != nil {
		t.Fatal("automatic sweep")
	}
	for pass := 0; pass < 4; pass++ {
		if pass == 1 {
			*now += anchorWeek
		}
		if pass == 2 {
			w.Command(p.ID, Command{Op: "undock"})
		}
		if pass == 3 {
			w.shiftRealm(p, mouth{1, 0}, 10)
			p.grid.dock(p)
			w.hub.Markets.account(p.ID).at(p.berth()).addTraded(5334, 1)
		}
		ref, credit, n, serial := w.hub.Markets.Investors[p.ID].articleOrder(), p.Credits, len(w.hub.Yards), w.hub.Serial
		page := readSiteSurvey(t, w, p, 0, "anchorage", 1, 1)
		if page == nil || !page.Complete || len(page.Checks) != 64 {
			t.Fatalf("incomplete %v", page)
		}
		ready, seen := 0, map[int]bool{}
		for _, row := range page.Checks {
			a := product(row.Item)
			if !a.deployable() || seen[a.ID] || a.Branch == "mobile" || row.Seconds <= 0 {
				t.Fatal("invalid card", row)
			}
			seen[a.ID] = true
			req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "corp", Planet: 1, Slot: 12}
			if (&stead{Item: a.ID}).lunarSeat() {
				req.Moon = 1
			}
			_, v := deckPreview(t, w, p, row.Item, req)
			q := v.Quote
			if q == nil || q.Blocked != row.Why {
				t.Fatal("verdict", pass, row, q)
			}
			if row.Why == "" {
				if row.Site != "" || row.Skills != "" || row.Stock < 1 || int(row.Seconds) != q.Wait || row.Haul != q.Charge {
					t.Fatal("terms", row, q)
				}
				ready++
			}
			if pass == 0 && a.ID == 5334 && (!strings.Contains(row.Site, "高安") || !strings.Contains(row.Why, "7 天")) {
				t.Fatal("independent checks", row)
			}
		}
		if (ready > 0) != (pass == 1 || pass == 3) {
			t.Fatal("unexpected inventory", pass, ready)
		}
		if w.hub.Markets.Investors[p.ID].articleOrder() != ref || p.Credits != credit || len(w.hub.Yards) != n || w.hub.Serial != serial {
			t.Fatal("survey signed a quotation")
		}
	}
}

func TestAnchorageExclusive(t *testing.T) {
	w, p, now := fleetOwner(t)
	*now += anchorWeek
	w.Command(p.ID, Command{Op: "undock"})
	w.shiftRealm(p, mouth{1, 0}, 10)
	p.grid.dock(p)
	b := w.hub.Markets.account(p.ID).at(p.berth())
	b.addTraded(sovereignCitadel, 2)
	r := workRequest{Action: "yardDeploy", Page: "stead", Mode: "corp", Planet: 1}
	c, v := deckPreview(t, w, p, sovereignCitadel, r)
	if c.Target == "" {
		t.Fatal("premature block", v.Quote)
	}
	// A different corporation registers a remote site after the quote.
	h := &w.hub
	site := &stead{Title: "飞地", Owner: "visitor", Item: sovereignCitadel, Corporation: p.guild() + 1, Realm: 2, Planet: 1, ID: h.next(), Born: *now, Finish: *now + 900}
	if !h.placeStead(site, *now) {
		t.Fatal("test site")
	}
	h.publishYard(site)
	badDeck(t, w, p, c)
	for _, progress := range []int64{1, 900, 40000} {
		*now += progress
		info := readSiteSurvey(t, w, p, sovereignCitadel, "license", 1, 1)
		if len(info.Checks) != 1 || !strings.Contains(info.Checks[0].Site, "全服") || info.Checks[0].Why != info.Checks[0].Site || b.Kits[sovereignCitadel] != 2 {
			t.Fatal("duplicate", info)
		}
		denyDeck(t, w, p, sovereignCitadel, r)
	}
	h.dismissPost(site)
	x := authorizeYard(t, w, p, sovereignCitadel, r)
	if x.Item != sovereignCitadel || h.Markets.account(p.ID).kits(p.berth())[x.Item] != 1 {
		t.Fatal("lost goods", x.Item, b.Kits, h.Markets.account(p.ID).kits(p.berth()))
	}
	denyDeck(t, w, p, sovereignCitadel, r)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	denyDeck(t, w, p, sovereignCitadel, r)
}
