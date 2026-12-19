package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

// Observe the public scene sent to
// a third pilot. No service, development profile, or live save is involved.
type contactAssessment struct {
	State                                        string
	Standing                                     int
	Public, Patrol, WitnessRisk, ParticipantRisk string
	DockRefused, JumpRefused                     bool
}
type securityBand struct {
	Name                                         string
	System, Tier, Threshold                      int
	Stars, Grids, Ports, Gates, Belts, Asteroids int
	ResidentPiratePorts, ResidentPirateGrids     int
	GuardedBelts, Visited, WithPatrol            int
	VisitsOne, VisitsTwo                         int
	Cases                                        []contactAssessment
}

func observePublicDecisions(t *testing.T, c *securityBand) {
	limit := c.Threshold
	w := New()
	clock := justiceClock(w)
	p := onSurvey(t, w, "witness-subject", c.System, 0)
	q := onSurvey(t, w, "witness-partner", c.System, 0)
	r := onSurvey(t, w, "witness-neutral", c.System, 0)
	z := p.grid
	if z.info.ID != c.System || z.port.Kind != "station" || p.Docked || p.grid != q.grid || p.grid != r.grid {
		t.Fatal("fixture", c.System, z.info, p.Docked)
	}
	for _, test := range []struct {
		state          string
		standing       int
		public, patrol string
		dock, jump     bool
	}{
		{"clear", 0, "", "", false, false},
		{"above", limit + 1, "", "", false, false},
		{"threshold", limit, "", "marshal", false, false},
		{"below", limit - 1, "", "marshal", false, false},
		{"near", -494, "", "marshal", false, false},
		{"rounded", -495, "outlaw", "marshal", true, false},
		{"outlaw", -500, "outlaw", "marshal", true, false},
		{"suspect", 0, "suspect", "", false, false},
		{"criminal", 0, "criminal", "police", true, true},
		{"duel", 0, "", "", false, false},
		{"expired", 0, "", "", false, false},
	} {
		z.dismissPatrol(p)
		p.Law, q.Law, r.Law = justice{Standing: test.standing}, justice{}, justice{}
		p.ship.X, p.ship.Y, p.ship.Z = -25, 10, 0
		q.ship.X, q.ship.Y, q.ship.Z = -23, 10, 0
		r.ship.X, r.ship.Y, r.ship.Z = -21, 10, 0
		p.rest()
		q.rest()
		r.rest()
		switch test.state {
		case "suspect":
			p.Law.Suspect = *clock + 120
		case "criminal":
			p.Law.Criminal = *clock + 120
		case "duel":
			if !reciprocate(p, q, *clock) {
				t.Fatal("reciprocate")
			}
		case "expired":
			p.Law.Criminal = *clock
		}
		z.fresh = true
		w.Tick(nil)
		if p.escortGuard != nil {
			t.Fatal("patrol arrived early", c.Tier, test.state)
		}
		if test.state == "criminal" {
			*clock += [...]int64{18, 13, 9, 6, 5}[c.Tier-5]
		} else {
			*clock += 5
		}
		var public Scene
		w.Tick(func(id string, b []byte) {
			if id == r.ID && bytes.Contains(b, []byte(`"type":"scene"`)) {
				if err := json.Unmarshal(b, &public); err != nil {
					t.Fatal(err)
				}
			}
		})
		result := contactAssessment{State: test.state, Standing: p.Law.Standing,
			WitnessRisk: z.liability(r, &p.ship, *clock), ParticipantRisk: z.liability(q, &p.ship, *clock),
			DockRefused: z.held(p, "dock", *clock), JumpRefused: z.held(p, "jump", *clock)}
		seen := 0
		for _, e := range public.Entities {
			if e.ID == p.ID {
				result.Public = e.Flag
				seen++
			}
			if e.Kind == "guard" && (e.Flag == "police" || e.Flag == "marshal" || e.Flag == "sentry") {
				if result.Patrol != "" || e.Target != p.ID || e.Immortal || e.Shield != officerShield || e.HP <= 0 {
					t.Fatalf("invalid public patrol %#v", e)
				}
				result.Patrol = e.Flag
			}
		}
		risk, partner := "", ""
		if test.public == "" {
			risk = criminal
			if test.state != "duel" {
				partner = criminal
			}
		}
		if seen != 1 || public.Sector.ID != c.System || result.Public != test.public || result.Patrol != test.patrol ||
			result.WitnessRisk != risk || result.ParticipantRisk != partner ||
			result.JumpRefused != test.jump || result.DockRefused != test.dock {
			t.Fatalf("tier %d scene %v seen %d expected %+v got %+v", c.Tier, public.Sector, seen, test, result)
		}
		c.Cases = append(c.Cases, result)
	}
}

func TestGridJurisdictionCensus(t *testing.T) {
	var by [10]securityBand
	w := New()
	for i, star := range geo.Stars {
		tier := int(math.Round(star.Security * 10))
		if tier < 0 || tier > 9 {
			t.Fatal("tier", tier)
		}
		c := &by[tier]
		if c.Stars == 0 {
			c.System = i
			c.Name = star.Name
			c.Tier = tier
		}
		c.Stars++
		home := &w.sectors[i]
		if home.objects == nil {
			home.init()
		}
		for k := range star.Ways {
			z := home.arrival(k)
			if k > 0 {
				home.outer[k-1] = nil
			}
			c.Grids++
			port, gate := z.port.Kind == "station", z.gate.Kind == "gate"
			if port {
				c.Ports++
			}
			if gate {
				c.Gates++
			}
			if port && gate {
				t.Fatal("gate at station", i, k)
			}
			pirates, guarded := false, false
			for _, e := range z.objects {
				if e.Kind == "guard" && e.HP > 0 {
					guarded = true
				}
				if e.Kind == "pirate" || e.Kind == "raider" || e.Kind == "warden" {
					pirates = true
				}
				if e.Kind == "asteroid" {
					if port || gate || z.field == nil {
						t.Fatal("local deposit", i, k)
					}
					c.Asteroids++
				}
			}
			if pirates {
				c.ResidentPirateGrids++
				if port {
					c.ResidentPiratePorts++
				}
				if port || tier >= 5 {
					t.Fatal("persistent hostiles", i, k)
				}
			}
			if z.field == nil {
				continue
			}
			c.Belts++
			if guarded {
				c.GuardedBelts++
			}
			if len(z.rocks) != 12 || port || gate {
				t.Fatal("belt", i, k)
			}
			if tier < 5 {
				continue
			}
			// Inject only activity, allow the server to choose the visit.
			miner := &pilot{}
			miner.ID = "test-extractor"
			miner.ship = z.rocks[0].Entity
			z.pilots = []*pilot{miner}
			z.traceMiners(1)
			if z.field.encounter.next != 0 {
				t.Fatal("inactive visit", i, k)
			}
			miner.Action = "mine"
			miner.Sensors.Extracting = true
			z.traceMiners(2)
			at := z.field.encounter.next
			if tier == 9 {
				z.traceMiners(10000)
				if at != 0 || z.field.encounter.next != 0 || z.crew[0].HP > 0 || z.crew[1].HP > 0 {
					t.Fatal("quiet visit", i, k)
				}
				continue
			}
			if at <= 2 {
				t.Fatal("visit not scheduled", i, k)
			}
			z.traceMiners(at - 1)
			if z.crew[0].HP > 0 || z.crew[1].HP > 0 {
				t.Fatal("early visit", i, k)
			}
			z.traceMiners(at)
			visitors := 0
			patrolling := false
			for _, e := range z.objects {
				flag, _ := z.disposition(e, 0)
				if flag == "patrol" && e.HP > 0 {
					patrolling = true
				}
				if flag == "belt" {
					if e.Kind != "pirate" || e.HP <= 0 || e.Target != miner.ID {
						t.Fatal("bad visit", i, k)
					}
					visitors++
				}
			}
			if visitors == 1 {
				c.VisitsOne++
			} else if visitors == 2 {
				c.VisitsTwo++
			} else {
				t.Fatal("visitors", i, k, visitors)
			}
			c.Visited++
			if patrolling {
				c.WithPatrol++
			}
			z.traceMiners(z.field.encounter.end)
			for _, e := range z.objects {
				if e.Kind == "pirate" {
					t.Fatal("stranded", i, k)
				}
			}
		}
	}
	for tier, threshold := range map[int]int{9: -250, 8: -300, 7: -350, 6: -400, 5: -450} {
		c := &by[tier]
		c.Threshold = threshold
		if c.Stars == 0 || c.Belts == 0 {
			t.Fatal("tier", tier)
		}
		observePublicDecisions(t, c)
		if len(c.Cases) != 11 || c.Belts != c.GuardedBelts || c.Visited != c.WithPatrol || c.Visited != c.VisitsOne+c.VisitsTwo ||
			tier == 9 && c.Visited != 0 || tier < 9 && c.Visited != c.Belts {
			t.Fatalf("unexpected high-security response at tier %d: %+v", tier, c)
		}
	}
	all := []securityBand{}
	if by[0].Stars != 281 || by[0].Belts == 0 || by[0].ResidentPiratePorts != 0 || by[0].Visited != 0 {
		t.Fatal("invalid frontier", by[0])
	}
	for tier := 9; tier >= 0; tier-- {
		c := by[tier]
		if c.Stars == 0 {
			continue
		}
		t.Logf("tier=%d systems=%d grids=%d ports=%d gates=%d belts=%d encounters=%d withPatrol=%d cases=%d", tier, c.Stars, c.Grids, c.Ports, c.Gates, c.Belts, c.Visited, c.WithPatrol, len(c.Cases))
		all = append(all, c)
	}
	encoded, err := json.Marshal(all)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("Grid census %s", encoded)
}
