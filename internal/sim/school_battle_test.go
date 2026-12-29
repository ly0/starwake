package sim

import (
	"encoding/json"
	"testing"
)

func enterArmada(t *testing.T) (*World, *pilot) {
	t.Helper()
	c, err := NewRehearsal("armada")
	if err != nil {
		t.Fatal(err)
	}
	if len(c.IDs) != 3 || len(c.Stops) != 3 || len(c.Data) != 3 || len(c.Names) != 3 || c.Course != "armada" {
		t.Fatal("invalid class")
	}
	w := New()
	names := map[string]string{}
	for i, id := range c.IDs {
		names[id] = c.Names[i]
	}
	if err := w.Restore(c.Ledger, names); err != nil {
		t.Fatal(err)
	}
	if err := w.JoinClient(c.IDs[0], c.Names[0], 0, c.Data[0], "s3", 143); err != nil {
		t.Fatal(err)
	}
	p := w.registry[c.IDs[0]]
	if p.grid.info.Orbit != mainLane(0, 1) || p.Docked || p.sheltered() || p.Active != 156 || p.Fire != "" {
		t.Fatal("wrong battle station")
	}
	return w, p
}

func TestArmadaAdmission(t *testing.T) {
	w, p := enterArmada(t)
	z := p.grid
	var scene Scene
	p.compact = false
	w.Tick(func(id string, packet []byte) {
		if id != p.ID {
			return
		}
		var m Scene
		if json.Unmarshal(packet, &m) == nil && m.Type == "scene" {
			scene = m
		}
	})
	q := scene.Armada
	if q == nil || q.Tick != 1 || q.Result != "" || q.Flags[0] == q.Flags[1] || z.armada == nil {
		t.Fatal("first shared cue", q)
	}
	if q.Centre != [3]float64{battleCentre.x, battleCentre.y, battleCentre.z} {
		t.Fatal("wrong reference frame")
	}
	var counts [2]int
	for _, e := range scene.Entities {
		if !fleetContact(&e) {
			continue
		}
		j := 0
		if e.Kind == "pirate" {
			j = 1
		}
		counts[j]++
		actor := z.objects[e.ID]
		spec := codex.Hulls[e.Class]
		if actor == nil || actor.HP < 1 || e.RimM != (spec.RadiusMM+999)/1000 || z.signature(actor) != spec.Receiver.Signature || e.Wake[3] == 0 || e.Target == "" {
			t.Fatal("incomplete contact", e.ID)
		}
		if ref := z.movingMark(actor); ref.v.length() == 0 {
			t.Fatal("stationary intercept", e.ID)
		}
	}
	if counts != [2]int{56, 56} || z.objects[q.Escort] == nil || z.objects[q.Flags[1]].Class != 199 || z.objects[q.Flags[0]].Class != 192 {
		t.Fatal("missing formation", counts)
	}
	// The same planetary grid and even a survey world must remain empty.
	for _, survey := range []bool{false, true} {
		real := New()
		ordinary := join(t, real, "observer", 0)
		real.hub.SurveySchool = survey
		real.Command(ordinary.ID, Command{Op: "undock"})
		real.placeInRealm(ordinary, mouth{0, armadaOrbit}, battleCentre)
		steps(real, 8)
		if ordinary.grid.armada != nil || ordinary.grid.armada.report() != nil {
			t.Fatal("exercise visible outside the school")
		}
		for _, e := range ordinary.grid.objects {
			if fleetContact(e) {
				t.Fatal("leaked actor", e.ID)
			}
		}
	}
}

func TestArmadaLossAndCounterfire(t *testing.T) {
	for _, joinFight := range []bool{false, true} {
		w, p := enterArmada(t)
		z := p.grid
		initial := p.Shield
		w.Tick(nil)
		b := z.armada
		if b == nil {
			t.Fatal("exercise absent")
		}
		enemy := &b.lines[1][0]
		var seq uint64
		var fired, retaliated, detonated bool
		losses := map[string]string{}
		for !b.over && b.tick < 720 {
			if joinFight && b.tick == 67 {
				w.Command(p.ID, Command{Op: "attack", Target: enemy.ID})
			}
			w.Tick(nil)
			if len(z.effects) > 96 || len(b.salvos) > 40 {
				t.Fatal("unbounded volley")
			}
			for _, v := range z.signalsInFlight() {
				if v.Start > w.frame || v.End <= w.frame || z.objects[v.Ship] == nil || z.objects[v.Mark] == nil {
					t.Fatal("stale in-flight contact")
				}
			}
			for _, v := range z.effects {
				if v.Seq <= seq {
					continue
				}
				seq = v.Seq
				if v.Effect == "shatter" {
					if losses[v.Victim] != "" || v.Wreck == "" || z.objects[v.Wreck] == nil || z.objects[v.Wreck].Kind != "wreck" || z.objects[v.Victim] != nil {
						t.Fatal("loss without unique salvage", v.Victim)
					}
					losses[v.Victim] = v.Wreck
				}
				if v.Amount > 0 && v.Parts.sum() != v.Amount {
					t.Fatal("invalid layer receipt", v.Effect)
				}
				if v.Effect == "tide" && v.Amount > 0 {
					detonated = true
				}
				if v.Source == p.ID && v.Victim == enemy.ID && v.Amount > 0 {
					fired = true
				}
				if v.Source == enemy.ID && v.Victim == p.ID && v.Amount > 0 {
					retaliated = true
				}
			}
		}
		want, loser := "lost", 0
		if joinFight {
			want, loser = "held", 1
		}
		if b.report().Result != want || b.tick < 300 || losses[b.lines[loser][0].ID] == "" || len(losses) < 32 || !detonated || fired != joinFight || retaliated != joinFight || (p.Shield < initial) != joinFight {
			t.Fatal("exercise outcome", want, b.tick, len(losses), fired, retaliated)
		}
		winner := &b.lines[1-loser][0]
		hp := winner.HP
		w.Command(p.ID, Command{Op: "attack", Target: winner.ID})
		steps(w, 48)
		if len(z.signalsInFlight()) != 0 || len(b.salvos) != 0 || winner.HP != hp || hp <= 0 || p.Fire != "" || z.scannable(p, winner) {
			t.Fatal("ceasefire")
		}
		b.show(func(e Entity) {
			if e.Action != "idle" || e.Target != "" || e.Wake != (wake{}) || !e.Immortal {
				t.Fatal("active after end", e.ID)
			}
		})
	}
}

func TestArmadaTorpedoes(t *testing.T) {
	w, p := enterArmada(t)
	z := p.grid
	w.Tick(nil)
	b := z.armada
	from, to := &b.lines[0][2], &b.lines[1][2]
	alive := to.HP + to.Shield
	v := resonance{Ship: from.ID, Mark: to.ID, Start: w.frame, End: w.frame + 10}
	b.salvos = []resonance{v}
	b.arrive(z)
	if len(b.salvos) != 1 || to.HP+to.Shield != alive {
		t.Fatal("early hit")
	}
	w.frame = v.End
	b.arrive(z)
	b.arrive(z)
	if len(b.salvos) != 0 || alive-(to.HP+to.Shield) != fleetWarhead {
		t.Fatal("missing or repeated hit")
	}
	for _, e := range []*Entity{from, to} {
		delete(z.objects, e.ID)
		b.salvos = []resonance{v}
		b.arrive(z)
		if len(b.salvos) != 0 || alive-(to.HP+to.Shield) != fleetWarhead {
			t.Fatal("hit after retirement")
		}
		z.objects[e.ID] = e
	}
}

func TestArmadaClearance(t *testing.T) {
	type body struct {
		at  axis3
		rim float64
	}
	// Check even the paths of ships which normally fall before the end.
	var fleet [1 + 2*lineSize]body
	radius := func(class int) float64 { return float64(codex.Hulls[class].RadiusMM) * .000001 }
	fleet[0] = body{battleCentre.add(axis3{-4.5, -2, .74}), radius(156)}
	for k := 0; k < 625; k++ {
		n := 1
		for side := range 2 {
			for i := range lineSize {
				pos, _ := battleRun(i, side, float64(k)*flightStep)
				class, _, _ := fleetClass(i, side)
				r := radius(class)
				for j, q := range fleet[:n] {
					if pos.sub(q.at).length() < r+q.rim {
						t.Fatal("overlapping ships", k, n, j)
					}
				}
				fleet[n] = body{pos, r}
				n++
			}
		}
	}
}
