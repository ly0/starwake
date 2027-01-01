package sim

import (
	"encoding/json"
	"testing"
)

func siegeGrid(t *testing.T) (*World, *pilot, *pilot, *pilot) {
	t.Helper()
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w := New()
	names := map[string]string{}
	for i, id := range c.IDs {
		names[id] = c.Names[i]
	}
	if err := w.Restore(c.Ledger, names); err != nil {
		t.Fatal(err)
	}
	// Only the test clock runs faster than wall time. Keep the normal
	// relationship between rounds, post rate limits and repair deadlines.
	begin := w.now()
	w.now = func() int64 { return begin + int64(w.frame)/5 }
	w.millis = func() int64 { return begin*1000 + int64(w.frame)*200 }
	for i, id := range c.IDs {
		if err := w.JoinClient(id, names[id], 0, c.Data[i], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, 8)
	p, d, q := w.registry[c.IDs[0]], w.registry[c.IDs[1]], w.registry[c.IDs[2]]
	b := p.grid.assault
	if b == nil || b.Lead != p.ID || b.Post != d.Citadel || b.Hostile != q.ID || !b.flagship(p.grid) {
		t.Fatal("missing commander, gunnery seat or defending dreadnought")
	}
	return w, p, d, q
}

func wingOrder(p *pilot, mode string) Command {
	return Command{Op: "siegeOrder", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: p.grid.assault.Post, Mode: mode}
}

func TestSiegeCommandAndSelection(t *testing.T) {
	w, p, d, q := siegeGrid(t)
	z := p.grid
	b := z.assault
	order := wingOrder(p, "siege")
	for _, id := range []string{d.ID, q.ID} {
		w.Command(id, order)
	}
	for _, change := range []func(*Command){
		func(c *Command) { c.Mode = "win" },
		func(c *Command) { c.Origin++ },
		func(c *Command) { c.Item++ },
		func(c *Command) { c.Ref++ },
		func(c *Command) { c.Target = b.lines[1][0].ID },
		func(c *Command) { c.Mode = "screen"; c.Target = b.lines[0][0].ID },
		func(c *Command) { c.Mode = "screen"; c.Target = q.ID },
		func(c *Command) { c.Mode = "screen"; c.Target = "gone" },
	} {
		c := order
		change(&c)
		w.Command(p.ID, c)
	}
	targetDevice(t, w, p, b.port)
	c := launchDevice(p, 3)
	c.Target = b.port.ID
	w.Command(p.ID, c)
	steps(w, 225)
	p.compact = false
	var scene Scene
	w.Tick(func(id string, payload []byte) {
		if id == p.ID {
			var m Scene
			if json.Unmarshal(payload, &m) == nil && m.Type == "scene" {
				scene = m
			}
		}
	})
	r := scene.Siege
	if r == nil || r.Order != "" || r.Tick != 0 || r.Left != 1020000 || r.Left != r.Initial ||
		r.Strength != [2]int{56, 40} || r.Escorts != 8 || r.Medics != 4 || p.Load[7115] != 50000 || p.magazine(0).Units != 15 {
		t.Fatal("unauthorized start or bad deployment", r)
	}
	seen := map[string]bool{}
	for _, e := range scene.Entities {
		if !fleetContact(&e) {
			continue
		}
		if seen[e.ID] || z.objects[e.ID] == nil || e.Action != "" || e.Wake != (wake{}) {
			t.Fatal("duplicate or moving contact", e.ID)
		}
		seen[e.ID] = true
	}
	if len(seen) != 96 {
		t.Fatal("both wings visible", len(seen))
	}
	focus := &b.lines[1][10]
	c = wingOrder(p, "screen")
	c.Target = focus.ID
	w.Command(p.ID, c)
	steps(w, 1)
	if b.focus != focus.ID || b.opponent(z, 0, 1, 0) != focus || z.movingMark(focus).v.length() == 0 {
		t.Fatal("failed to mark a moving escort", b.focus, p.notices)
	}
	for range 200 {
		if b.focus == "" {
			break
		}
		w.Tick(nil)
	}
	if b.focus != "" || focus.HP > 0 || z.objects[focus.ID] != nil || !bomberTarget(b, b.opponent(z, 0, 1, 0)) {
		t.Fatal("did not resume screening")
	}
	w.Command(p.ID, c)
	if b.focus != "" {
		t.Fatal("retargeted a wreck")
	}
	w.Command(p.ID, wingOrder(p, "cover"))
	if bomberTarget(b, b.opponent(z, 0, 1, 0)) || !bomberTarget(b, b.opponent(z, 0, 32, 0)) {
		t.Fatal("cover priorities")
	}
	p.Shield = p.MaxShield - 4000
	b.support(z, p, &b.lines[0][8])
	cover := p.Shield
	w.Command(p.ID, order)
	p.Shield = p.MaxShield - 4000
	b.support(z, p, &b.lines[0][8])
	if p.Shield >= cover || p.Shield == p.MaxShield-4000 || b.opponent(z, 0, 1, 0) != b.port {
		t.Fatal("cover or siege order ineffective")
	}
}

func bomberTarget(b *siegeBattle, target *Entity) bool {
	for i := range b.active[1] {
		if target == &b.lines[1][i] {
			return bomber(i)
		}
	}
	return false
}

func TestSiegeDreadnoughtAndCeaseFire(t *testing.T) {
	w, p, _, q := siegeGrid(t)
	z := p.grid
	b := z.assault
	targetDevice(t, w, p, b.port)
	targetDevice(t, w, p, &q.ship)
	for i := range 3 {
		c := titanRound(p, i, b.port)
		c.Pulse = 2
		r := fireDevice(t, w, p, c)
		stop := launchDevice(p, i)
		stop.Pulse, stop.RunID = 3, r.Key+1
		w.Command(p.ID, stop)
		if !r.Repeat {
			t.Fatal("stopped the wrong cycle")
		}
		stop.RunID = r.Key
		w.Command(p.ID, stop)
		if r.Repeat {
			t.Fatal("did not stop cycling")
		}
	}
	c := launchDevice(p, 3)
	c.Target = q.ID
	r := fireDevice(t, w, p, c)
	if r.Delay <= 0 || p.Load[7115] != 0 {
		t.Fatal("doomsday warmup or fuel")
	}
	steps(w, r.Delay-1)
	if !b.flagship(z) || b.order != "siege" || p.Combat.Queued != 3 {
		t.Fatal("early flagship loss or recalled missiles")
	}
	steps(w, 35)
	if b.flagship(z) || b.report(z).Hostile != "" || p.contactFor(b.port.ID) == nil || b.port.HP < 900000 || b.port.HP > b.initial-65000 || b.result != "" {
		t.Fatal("capital kill affected the port", b.report(z))
	}
	steps(w, 105)
	for i := range 3 {
		if p.magazine(i).Units != siegeRounds-1 {
			t.Fatal("unexpected second shot", i)
		}
	}
}

// Use the normal desk and its actual launchers, including their cooldowns.
// Orders affect target choice only. Neither side gets scripted damage.
func TestSiegeDefenseAndOutcome(t *testing.T) {
	for _, mode := range []string{"repeat", "hold"} {
		t.Run(mode, func(t *testing.T) {
			w, p, d, _ := siegeGrid(t)
			z := p.grid
			b := z.assault
			targetDevice(t, w, p, b.port)
			w.Command(d.ID, deckWatch(d))
			w.Command(d.ID, wallBid(t, w, d, "lock", -1, p.ID))
			track := z.fireDecks[b.Post].contact(p.ID)
			if track == nil {
				t.Fatal("missing gunner lock", d.notices)
			}
			steps(w, track.Left+1)
			if mode == "hold" {
				w.Command(p.ID, wingOrder(p, "siege"))
			} else {
				for i := range 3 {
					c := titanRound(p, i, b.port)
					c.Pulse = 2
					fireDevice(t, w, p, c)
				}
			}
			var last uint64
			var escortHits, portHits, personal, allied, losses, peak int
			for i := 0; i < 5*420 && b.result == ""; i++ {
				within := i % 165
				if within == 0 || within == 2 || within == 4 {
					slot := []int{4, 0, 6}[within/2]
					w.Command(d.ID, wallBid(t, w, d, "once", slot, p.ID))
				}
				w.Tick(nil)
				peak = max(peak, len(b.salvos))
				if x := w.hub.Yards[b.Post]; x != nil && x.Applied > x.model().n("rate") {
					t.Fatal("shared damage cap exceeded", x.Applied)
				}
				for _, v := range z.effects {
					if v.Seq <= last {
						continue
					}
					last = v.Seq
					if v.Victim == p.ID && v.Amount > 0 {
						if v.Source == b.port.ID {
							portHits++
						} else if v.Effect == "tide" {
							escortHits++
						}
					}
					if v.Victim != b.port.ID {
						continue
					}
					if v.Effect == "shatter" {
						losses++
					}
					if v.Source == p.ID {
						personal += v.Parts[2]
					} else {
						allied += v.Parts[2]
					}
				}
				if i == 100 && (b.port.HP < 900000 || b.result != "" || z.ruins[b.Post] != nil) {
					t.Fatal("first salvo ended the assault")
				}
			}
			r := b.report(z)
			if r.Tick < 180*5 || r.Strength[0] >= 56 || r.Strength[1] >= 56 || r.Wave != 2 || portHits < 12 || escortHits < 20 || peak < 30 || len(b.salvos) != 0 {
				t.Fatal("expected prolonged two-sided combat", r, portHits, escortHits, peak)
			}
			w.Command(p.ID, wingOrder(p, "cover"))
			if b.order != "siege" {
				t.Fatal("orders accepted after result")
			}
			if mode == "hold" {
				if r.Result != "lost" || b.port.HP <= 0 || losses != 0 || z.ruins[b.Post] != nil || p.Active == siegeTitan || personal != 0 || allied == 0 {
					t.Fatal("withholding fire should put the Titan at risk", r, losses, personal, allied)
				}
				return
			}
			if r.Result != "won" || r.Left != 0 || losses != 1 || z.ruins[b.Post] == nil || personal < 350000 || allied < 300000 || personal+allied != b.initial || p.Load[7115] != 50000 {
				t.Fatal("live fire did not account for the loss", r, losses, personal, allied)
			}
			for i := range 3 {
				if n := siegeRounds - p.magazine(i).Units; n < 7 || n > 10 {
					t.Fatal("unexpected rounds per bank", n)
				}
			}
		})
	}
}

func TestSiegeWingClearance(t *testing.T) {
	_, p, _, q := siegeGrid(t)
	z := p.grid
	b := z.assault
	b.order = "siege"
	// Keep even destroyed contacts on their courses through both arrivals.
	// Measure the gap between hulls, including the two real command ships.
	for tick := 0; tick <= 5*420; tick += 5 {
		b.tick = tick
		if tick == 85*5 || tick == 170*5 {
			b.wave++
			b.joined[b.wave] = tick
			b.deploy(z, 1, siegeVan+8*b.wave)
		}
		hulls := []*Entity{&p.ship, &q.ship, b.port}
		for side := range b.lines {
			for i := range b.active[side] {
				b.position(side, i)
				e := &b.lines[side][i]
				for _, m := range hulls {
					if distance(e, m) < 1 {
						t.Fatal("unsafe wing spacing", tick, e.Name, m.Name, distance(e, m))
					}
				}
				hulls = append(hulls, e)
			}
		}
	}
}
