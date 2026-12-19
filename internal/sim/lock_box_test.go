package sim

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
)

func TestAcquisitionBox(t *testing.T) {
	w := New()
	p, q := join(t, w, "watcher", 0), join(t, w, "wing", 0)
	z := p.grid
	steps(w, 3)
	req := Command{Op: "lock", Origin: p.sector + 1, Item: z.info.Orbit, Value: p.Active + 1, Ref: int64(w.frame), Targets: []string{"port", q.ID, "beacon", "g1"}}
	var info brief
	if err := json.Unmarshal(w.Details(p.ID, Command{Op: "brief"}), &info); err != nil || info.Channels != 4 {
		t.Fatal("capacity", info.Channels, err)
	}
	action, target, charge := p.Action, p.Target, p.Energy
	w.Command(p.ID, req)
	for i, id := range req.Targets {
		if c := p.Sensors.Tracks[i]; c.ID != id || c.Left <= 0 || c.Total != c.Left || c.Waiting {
			t.Fatal(id, c, p.notices)
		}
	}
	if p.Action != action || p.Target != target || p.Energy != charge || p.Fire != "" || p.Sensors.Fire != "" || q.Sensors != (sensorBank{}) {
		t.Fatal("box moved, fired or affected another receiver")
	}
	z.checkContacts(p, true)
	z.checkContacts(p, true)
	before := p.Sensors
	w.Command(p.ID, req)
	if p.Sensors != before {
		t.Fatal("duplicate request changed the countdown")
	}
	if !z.hasFix(p, &z.port) && p.Sensors.Tracks[0].Left >= p.Sensors.Tracks[1].Left {
		t.Fatal("conflated independent scans")
	}
	req.Op = "unlock"
	req.Targets = []string{"port", "g1"}
	w.Command(p.ID, req)
	if p.contactFor("port") != nil || p.contactFor("g1") != nil || p.Sensors.Tracks[1] != before.Tracks[1] || p.Sensors.Tracks[2] != before.Tracks[2] {
		t.Fatal("unlock touched unrelated sensor")
	}
	req.Op = "lock"
	req.Targets = []string{"t1", "port", "g1"}
	w.Command(p.ID, req)
	if p.Sensors.Tracks[0].ID != "t1" || p.Sensors.Tracks[3].ID != "port" || p.contactFor("g1") != nil {
		t.Fatal("ordered channel fill", p.Sensors)
	}
}

func TestAcquisitionBoxIntegrity(t *testing.T) {
	w := New()
	p := join(t, w, "shield", 0)
	z := p.grid
	steps(w, 30)
	cmd := Command{Op: "lock", Origin: p.sector + 1, Item: z.info.Orbit, Value: p.Active + 1, Ref: int64(w.frame), Targets: []string{"port", "g1"}}
	for i, edit := range []func(*Command){
		func(c *Command) { c.Origin++ }, func(c *Command) { c.Item++ }, func(c *Command) { c.Value++ },
		func(c *Command) { c.Ref++ }, func(c *Command) { c.Ref -= 26 }, func(c *Command) { c.Ref = -1 },
		func(c *Command) { c.Target = "t1" }, func(c *Command) { c.Targets = []string{} },
		func(c *Command) { c.Targets = append(c.Targets, c.Targets[0]) },
		func(c *Command) { c.Targets = append(c.Targets, "") },
		func(c *Command) { c.Targets = append(c.Targets, strings.Repeat("x", 65)) },
		func(c *Command) { c.Targets = append(c.Targets, p.ID) },
		func(c *Command) {
			for j := range lockChannels {
				c.Targets = append(c.Targets, fmt.Sprint(j))
			}
		},
	} {
		c := cmd
		c.Targets = slices.Clone(cmd.Targets)
		edit(&c)
		w.Command(p.ID, c)
		if p.Sensors != (sensorBank{}) {
			t.Fatal("partial invalid lock", i)
		}
		w.Command(p.ID, cmd)
		if p.contactFor("port") == nil {
			t.Fatal("control")
		}
		before := p.Sensors
		c.Op = "unlock"
		w.Command(p.ID, c)
		if p.Sensors != before {
			t.Fatal("partial invalid release", i)
		}
		p.clearSensors()
	}
	before := p.Action
	z.objects["t1"].X = p.ship.X + 1000
	cmd.Targets = []string{"t1", "absent", "port", "g1"}
	w.Command(p.ID, cmd)
	if p.Sensors.Tracks[0].ID != "port" || p.Sensors.Tracks[1].ID != "g1" || p.contactFor("t1") != nil || p.Action != before {
		t.Fatal("left range, departed contact or changed movement", p.Sensors)
	}
}

func TestAcquisitionBoxJamming(t *testing.T) {
	w := New()
	p := join(t, w, "watch", 0)
	z := p.grid
	p.field = &signalField{jams: []string{"t1"}, lock: 1}
	req := Command{Op: "lock", Origin: p.sector + 1, Item: z.info.Orbit, Value: p.Active + 1, Ref: int64(w.frame), Targets: []string{"port", "t1", "g1"}}
	w.Command(p.ID, req)
	if p.Sensors.Tracks[0].ID != "t1" || p.Sensors.Tracks[1].ID != "" {
		t.Fatal("ignored ECM", p.Sensors, p.notices)
	}
	p.field = nil
	z.command(p, Command{Op: "unlock", Origin: p.sector + 1, Item: z.info.Orbit, Target: "t1"})
	if p.Sensors != (sensorBank{}) {
		t.Fatal("single target compatibility")
	}
}
