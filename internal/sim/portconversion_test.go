package sim

import (
	"encoding/json"
	"maps"
	"strings"
	"testing"
)

func archivedPort(t *testing.T, w *World, id string, realm int) (*pilot, *charter) {
	t.Helper()
	p := slotPilot(t, w, id, realm, 0)
	g := found(t, w, p, "泊川")
	p.Credits = 1_000_000_000
	f := &territory{Owner: g.ID, Sector: realm, Name: g.Tag}
	w.hub.Network.Frontier[realm] = f
	p.grid.border = f
	p.grid.showRelay()
	return p, g
}

func TestConversionRegister(t *testing.T) {
	if len(historicPorts) != 147 {
		t.Fatal(len(historicPorts))
	}
	var distribution [5]int
	var regions [16]bool
	for _, r := range historicPorts {
		s := geo.Stars[r]
		if s.Security != 0 || s.FormerHub == nil || portRegister[r] != 5335+min(4, s.Star) || !validPort(r) || schoolSpace(r) || shattered(r) {
			t.Fatalf("invalid archived port %d", r)
		}
		regions[s.Region] = true
		distribution[portRegister[r]-5335]++
	}
	for _, ok := range regions {
		if !ok {
			t.Fatal("missing region")
		}
	}
	if distribution != [5]int{47, 29, 26, 10, 35} {
		t.Fatal(distribution)
	}
	w, p, _ := fleetOwner(t)
	before := w.hub.Serial
	for k := 5332; k <= 5340; k++ {
		x := product(k)
		key, _ := factoryDomain(x)
		if x.Field != (k >= 5335) || (key == "") != legacyCitadel(k) {
			t.Fatal("invalid provenance", k, x.Field, key)
		}
		if k >= 5335 {
			denyDeck(t, w, p, k, workRequest{Action: "dealer", Count: 1, Price: x.Price})
		}
		if legacyCitadel(k) && x.Batch[0] != 0 {
			t.Fatal(k, "unexpected blueprint")
		}
	}
	if w.hub.Serial != before || len(w.hub.Conversions) != 0 {
		t.Fatal("dealer minted archived assets")
	}
}

func TestConversionTermsAndRestoration(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, g := archivedPort(t, w, "archivist", 316)
	k := portRegister[316]
	credit := p.Credits
	r := workRequest{Page: "stead", Action: "yardRebuild", Mode: "corp", Planet: 1, Slot: 10, Aim: "晏泊复兴港"}
	denyDeck(t, w, p, k, r)
	*now += anchorWeek
	for _, wrong := range []int{0, 5335, 5340, 5011, 6020, 5347} {
		denyDeck(t, w, p, wrong, r)
	}
	wrong := r
	wrong.Action = "yardDeploy"
	denyDeck(t, w, p, k, wrong)
	f := w.hub.Network.Frontier[316]
	f.Owner = 0
	denyDeck(t, w, p, k, r)
	f.Owner = g.ID
	c, v := deckPreview(t, w, p, k, r)
	if v.Quote.Key == "" || v.Quote.Charge != product(k).Price || len(v.Quote.Changes) > 0 || !strings.Contains(v.Quote.Warning, g.Tag) {
		t.Fatalf("wrong conversion %+v", v.Quote)
	}
	f.Contender = 10001
	badDeck(t, w, p, c)
	f.Contender = 0
	p.Credits = 0
	badDeck(t, w, p, c)
	p.Credits = credit
	g.Members[p.ID] = 1
	badDeck(t, w, p, c)
	g.Members[p.ID] = 3
	check := readSiteSurvey(t, w, p, k, "license", 1, 1)
	if len(check.Checks) != 1 || !check.Checks[0].Rebuild || check.Checks[0].Refusal != "" || check.Checks[0].Why == "" {
		t.Fatal("live check confused stock with entitlement", check)
	}
	if len(w.hub.Conversions) != 0 {
		t.Fatal("preview consumed entitlement")
	}
	x := authorizeYard(t, w, p, k, r)
	receipt := w.hub.Conversions[316]
	if x.Corporation != g.ID || receipt.Yard != x.ID || receipt.Item != k || receipt.At != *now || receipt.By != g.Tag || p.Credits != credit-product(k).Price || x.Finish != *now+900+86400 || w.hub.Markets.account(p.ID).kits(316)[k] != 0 {
		t.Fatal("incorrect conversion", receipt, x.Corporation, p.Credits)
	}
	badDeck(t, w, p, c)
	denyDeck(t, w, p, k, r)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	denyDeck(t, w, p, k, r)
	if got := w.hub.Conversions[316]; got != receipt {
		t.Fatal(got)
	}
	// An existing kit can still be anchored independently; even loss of the
	// first yard and change of control cannot revive the archive.
	delete(w.hub.Yards, x.ID)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	denyDeck(t, w, p, k, r)
	w.hub.Markets.account(p.ID).at(316).addTraded(k, 1)
	authorizeYard(t, w, p, k, wrong)
	if w.hub.Conversions[316] != receipt {
		t.Fatal("ordinary anchoring disturbed receipt")
	}
	l := w.hub.frozen()
	delete(w.hub.Conversions, 316)
	if len(l.Conversions) != 1 {
		t.Fatal("concurrent save aliases live archive")
	}
	for _, bad := range []portConversion{{}, {Yard: l.Serial + 1, Item: k, At: *now, By: g.Tag}, {Yard: x.ID, Item: 5335, At: *now, By: g.Tag}, {Yard: x.ID, Item: k, At: -1, By: g.Tag}, {Yard: x.ID, Item: k, At: *now, By: ""}} {
		l.Conversions[316] = bad
		if l.checkConversions() == nil {
			t.Fatalf("accepted corrupt receipt %+v", bad)
		}
	}
}

func TestConversionAllSitesAndArchiveVisibility(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, g := archivedPort(t, w, "foundry", 316)
	*now += anchorWeek
	r := workRequest{Page: "stead", Action: "yardRebuild", Mode: "corp", Planet: 1, Slot: 12}
	_, v := deckPreview(t, w, p, 0, workRequest{Page: "stead", Mode: "archives"})
	data, _ := json.Marshal(v.Pages["stead"])
	var page yardDetails
	if err := json.Unmarshal(data, &page); err != nil || len(page.Records) != 147 || !page.Records[0].Ours {
		t.Fatal(err, len(page.Records))
	}
	base := maps.Clone(w.hub.Network.Frontier)
	for _, realm := range historicPorts {
		if realm != 316 {
			w.Command(p.ID, Command{Op: "undock"})
			w.shiftRealm(p, mouth{realm, 0}, 10)
			p.grid.dock(p)
			w.hub.Network.Frontier[realm] = &territory{Sector: realm, Owner: g.ID, Name: g.Tag}
		}
		p.Credits = 1_000_000_000
		k := portRegister[realm]
		_, v := deckPreview(t, w, p, k, r)
		if v.Quote.Blocked != "" {
			ok := false
			for j := 2; j <= numWorlds(realm); j++ {
				next := r
				next.Planet = j
				_, q := deckPreview(t, w, p, k, next)
				if q.Quote.Key != "" {
					ok = true
					break
				}
			}
			if !ok {
				t.Fatal("unusable archive", realm, k, v.Quote.Blocked)
			}
		}
	}
	w.hub.Network.Frontier = base
	if len(w.hub.Conversions) > 0 || len(w.hub.Yards) > 0 {
		t.Fatal("reconnaissance created assets")
	}
}

func TestConversionStockOrdersAndPendingJobs(t *testing.T) {
	w, p, now := fleetOwner(t)
	buyer := slotPilot(t, w, "collector", 0, 0)
	buyer.Credits = maxBalance / 2
	for k := 5335; k <= 5340; k++ {
		stageOrder(w, p, 0, stockpile{k: 1})
		price := product(k).Price
		ask := doDeck(t, w, p, k, workRequest{Action: "ask", Price: price, Count: 1, Days: 30})
		if len(ask.Open) != 1 {
			t.Fatal(ask.Open)
		}
		w = deckReload(t, w)
		p, buyer = w.registry[p.ID], w.registry[buyer.ID]
		doDeck(t, w, buyer, k, workRequest{Action: "takeAsk", Price: price, Count: 1, Ticket: ask.Open[0].ID})
		if w.hub.Markets.account(buyer.ID).kits(0)[k] != 1 || w.hub.Markets.account(p.ID).kits(0)[k] != 0 {
			t.Fatal("loss or duplication", k)
		}
	}
	d := openIndustrialDock(t, w, p, 5342)
	d.Jobs = []factoryJob{{ID: w.hub.next(), User: p.ID, Product: 5335, Units: 1, Service: "forge", Since: *now, Until: *now + 120}}
	job := d.Jobs[0]
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*now += 121
	get := workRequest{Action: "yardDeliver", Ticket: d.ID, Node: int(job.ID)}
	doDeck(t, w, p, 0, get)
	denyDeck(t, w, p, 0, get)
	if w.hub.Markets.account(p.ID).kits(0)[5335] != 1 {
		t.Fatal("lost an existing job")
	}
	for k := 5335; k <= 5339; k++ {
		denyDeck(t, w, p, k, workRequest{Action: "yardBuild", Page: "stead", Ticket: d.ID, Count: 1})
	}
}

func TestConversionSingularIndustry(t *testing.T) {
	id, sites := poweredSystem(t)
	w, p, now := shipwright(t, id)
	x := openIndustrialDock(t, w, p, 5343)
	acquire(t, w, p, 5405, 1)
	doDeck(t, w, p, 5405, workRequest{Action: "yardFit", Ticket: x.ID})
	heavyNetwork(t, w, p, now, sites)
	doDeck(t, w, p, 5405, workRequest{Action: "yardEnable", Ticket: x.ID, Node: 1})
	r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Count: 1}
	_, v := deckPreview(t, w, p, 5340, r)
	raw, _ := json.Marshal(v.Pages["stead"])
	var y yardDetails
	if err := json.Unmarshal(raw, &y); err != nil {
		t.Fatal(err)
	}
	m := y.Tech
	if m == nil || !m.Measured || m.Why != "" || m.Service != "drydock" || m.Ceiling != 1 || len(m.Inputs) != 23 || m.Seconds < 86400 || m.Units != 1 {
		t.Fatal(m)
	}
	stageOrder(w, p, id, m.Inputs)
	over := r
	over.Count++
	denyDeck(t, w, p, 5340, over)
	doDeck(t, w, p, 5340, r)
	if jobs := w.hub.Yards[x.ID].Jobs; len(jobs) != 1 || jobs[0].Product != 5340 || jobs[0].Until != *now+int64(m.Seconds) {
		t.Fatal(jobs)
	}
	t.Log("singular industry", m.Seconds, "s", len(m.Inputs), "inputs")
}
