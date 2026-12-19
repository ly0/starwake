package sim

import (
	"slices"
	"testing"
)

func TestOperationPublicVicinity(t *testing.T) {
	w, p, now := shipwright(t, 240)
	n := geo.Stars[p.sector].Links[0]
	other := onSurvey(t, w, "traveller", n, 0)
	before := w.hub.Serial
	near := runOrder(t, w, other, Command{Mode: "region"})
	if near.Nearby == nil || near.Nearby.Systems != len(nearbyGates(n, operationRadius)) || w.hub.Serial != before || len(w.hub.Battles) != 0 {
		t.Fatal("list created an encounter")
	}
	q := runOrder(t, w, p, Command{Mode: "accept", Value: opScoutContract})
	c := q.Journal.Ticket
	party := []string{p.ID, other.ID}
	read := func(team []string, plan int) *operationTrace {
		t.Helper()
		view := runOrder(t, w, other, Command{Mode: "region", Party: team})
		for i, r := range view.Nearby.Calls {
			if r.Plan == plan && r.Star == p.sector {
				return &view.Nearby.Calls[i]
			}
		}
		return nil
	}
	if r := read(nil, c.Plan); r != nil {
		t.Fatal("private job visible", r)
	}
	if r := read(party, c.Plan); r == nil || !r.Live || !r.Fleet || r.Personal || r.Restricted || r.Jumps != 1 || !slices.Equal(r.Route, []int{p.sector}) {
		t.Fatal("no allied mission", r)
	}
	runOrder(t, w, p, Command{Mode: "cancel", Price: 1, Value: c.Plan, Ref: c.ID})
	if r := read(party, c.Plan); r != nil {
		t.Fatal("cancelled job still listed", r)
	}
	site := operationStart(t, w, p, opPatrol)
	if r := read(nil, opPatrol); r == nil || r.Wave != 1 || r.Units != 1 || !r.Started || r.Until != site.record.Limit || r.Fleet {
		t.Fatal("remote contact", r)
	}
	w = deckReload(t, w)
	p, other = w.registry[p.ID], w.registry[other.ID]
	if r := read(party, opPatrol); r == nil || !r.Fleet || r.Units != 1 {
		t.Fatal("restored remote contact", r)
	}
	*now = site.record.Limit
	if r := read(party, opPatrol); r != nil {
		t.Fatal("expired alert advertised", r)
	}
	t.Log("nearby systems", near.Nearby.Systems, "sites", near.Nearby.Match)
}

func TestOperationRegionalRouteLimit(t *testing.T) {
	checks, blocked, diverted := 0, 0, 0
	for star := 0; star < SectorCount; star++ {
		shortest := nearbyGates(star, 5)
		var plain [SectorCount]int
		for _, leg := range shortest {
			plain[leg.Realm] = leg.Jumps + 1
		}
		for _, hull := range []int{0, 156} {
			// Independent frontier expansion, without the chart's predecessor logic.
			reach := map[int]int{star: 0}
			wave := []int{star}
			for d := 1; d <= operationRadius; d++ {
				var next []int
				for _, src := range wave {
					for _, dst := range geo.Stars[src].Links {
						if _, ok := reach[dst]; !ok && (!capital(hull) || geo.Stars[dst].Security < .5) {
							next = append(next, dst)
							reach[dst] = d
						}
					}
				}
				wave = next
			}
			got := operationPaths(star, hull)
			if len(got) != len(shortest) {
				t.Fatal("missing signals")
			}
			var seen [SectorCount]bool
			for i, leg := range got {
				if seen[leg.star] || plain[leg.star] < 1 || leg.depth+1 < plain[leg.star] || leg.depth > operationRadius {
					t.Fatal("broken bounds", leg)
				}
				seen[leg.star] = true
				if d, ok := reach[leg.star]; ok != (leg.previous >= 0) || ok && d != leg.depth {
					t.Fatal("route oracle", star, leg, hull)
				}
				if leg.previous < 0 {
					if !capital(hull) {
						t.Fatal("unnecessary restriction")
					}
					blocked++
					continue
				}
				if plain[leg.star]-1 < leg.depth {
					diverted++
				}
				jumps, risk := 0, 0
				for j := i; j > 0; j = got[j].previous {
					dst := got[j].star
					src := got[got[j].previous].star
					if !slices.Contains(geo.Stars[src].Links, dst) || capitalEntry(hull, dst) != "" {
						t.Fatal("impossible leg", src, dst)
					}
					jumps++
					if geo.Stars[dst].Security < .5 {
						risk++
					}
				}
				if jumps != leg.depth || risk != leg.risk {
					t.Fatal("wrong jumps", leg)
				}
				checks++
			}
		}
	}
	if blocked == 0 || checks == 0 {
		t.Fatal("no boundary coverage")
	}
	t.Log(checks, "routes", blocked, "barred within radius", diverted, "detours")
}
func TestOperationHourlyPremium(t *testing.T) {
	w, p, now := shipwright(t, 240)
	*now = (*now/3600+1)*3600 - 1
	for n := 0; n < 300 && operationDispatch(p.sector, *now) != opCache; n++ {
		*now += 3600
	}
	before := p.Credits
	a := planFor(opCache)
	view := runOrder(t, w, p, Command{Mode: "region"})
	row := view.Rows[a.ID-1]
	if row.Premium != a.Pay/4 || row.Through != *now+1 {
		t.Fatal("rate", row)
	}
	advertised := false
	for _, s := range view.Nearby.Calls {
		if s.Plan == opCache && s.Star == p.sector && s.Premium == row.Premium && !s.Live && s.Jumps == 0 {
			advertised = true
		}
		if s.Live || s.Premium == 0 || schoolSpace(s.Star) || s.Plan == opStronghold && geo.Stars[s.Star].Security >= .5 {
			t.Fatal("unavailable call advertised", s)
		}
	}
	if !advertised {
		t.Fatal("missing call")
	}
	v := opTurn(t, w, p, now, opCache)
	if v.Finish < row.Through || p.Credits-before != a.Pay+row.Premium || p.ServiceLog.History[0].Status != "增援加酬" {
		t.Fatal("premium at crossing", v.Finish, row.Through, p.Credits-before)
	}
	t.Log("bonus secured before rollover", p.Credits-before)
}
