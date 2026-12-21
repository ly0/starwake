package transport

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
	"time"

	"starwake/internal/sim"
)

func newTrialWing(t *testing.T) *classroom {
	t.Helper()
	course, err := sim.NewWingSchool()
	if err != nil {
		t.Fatal(err)
	}
	r := &classroom{server: &Server{world: course.World()}, course: course, convoy: true}
	for _, x := range course.Lesson().Crew {
		p := &peer{server: r.server, pilot: &account{profile: profile{ID: x.ID, Name: x.Name}}, queue: make(chan packet, 1024), stale: make(chan struct{})}
		r.crew = append(r.crew, p)
		r.server.fleets.assign(p, "飞行课")
	}
	return r
}

func TestWingFormationConsent(t *testing.T) {
	r := newTrialWing(t)
	f := &r.server.fleets
	a, b, c := r.crew[0], r.crew[1], r.crew[2]
	now := time.Now()
	offer := sim.Command{Op: "wing", Mode: "offer", Note: a.team, Origin: 2, Value: 29, Formation: sim.WingPlan{Shape: 5}}
	f.sail(a, offer, now)
	d := f.flights[a.team]
	if d == nil {
		t.Fatal("missing proposal")
	}
	join := offer
	join.Mode, join.Ref, join.Slot = "join", d.Ref, d.Edition
	altered := join
	altered.Formation.Shape = 0
	f.sail(b, altered, now)
	if len(d.pilots) != 1 {
		t.Fatal("legacy client did not consent to this layout")
	}
	f.sail(b, join, now)
	f.sail(c, join, now)
	if len(d.pilots) != 2 || d.pilots[1] != b {
		t.Fatal("stale preflight consent")
	}
	for _, p := range r.crew {
		var plot bool
		for len(p.queue) > 0 {
			raw := (<-p.queue).data
			if bytes.Contains(raw, []byte(`"wingPlot"`)) {
				plot = true
			}
		}
		if plot != (p == a || p == b) {
			t.Fatal("position privacy", p.pilot.ID)
		}
	}
	for range 35 {
		r.server.world.Tick(nil)
		now = now.Add(200 * time.Millisecond)
		f.departures(now)
	}
	altered.Mode, altered.Slot = "fire", d.Edition
	f.sail(a, altered, now)
	if !d.release.IsZero() {
		t.Fatal("changed plan during fire")
	}
	// Drop updates that were queued while this pilot was still signed.
	for len(b.queue) > 0 {
		<-b.queue
	}
	altered.Mode = "leave"
	f.sail(b, altered, now)
	if len(d.pilots) != 1 {
		t.Fatal("withdraw blocked by changed plan")
	}
	for len(b.queue) > 0 {
		if raw := (<-b.queue).data; bytes.Contains(raw, []byte(`"wingPlot"`)) {
			t.Fatal("withdrawn pilot received private plot")
		}
	}
}

func TestWingSchoolRoundTrip(t *testing.T) {
	r := newTrialWing(t)
	f := &r.server.fleets
	p := r.crew[0]
	now := time.Now()
	step := func() { r.server.world.Tick(nil); now = now.Add(time.Millisecond * sim.TickMS); r.update(now) }
	for ix, plan := range []sim.WingPlan{{Shape: 4, Size: 30, Gap: 3}, {Shape: 5}} {
		m := sim.Command{Op: "wing", Mode: "offer", Origin: 2, Note: p.team, Formation: plan}
		if ix == 0 {
			m.Value = 29
		} else {
			m.Item = 29
		}
		r.wingOrder(m, now)
		d := f.flights[p.team]
		if d == nil {
			t.Fatal("no offer", ix)
		}
		for range 90 {
			step()
		}
		if len(d.Members) != 12 || d.Problem != "" {
			t.Fatal("seats", d.Members, d.Problem)
		}
		for _, b := range d.Members {
			if !b.Ready {
				t.Fatal("alignment", b)
			}
		}
		m.Mode, m.Ref, m.Slot = "fire", d.Ref, d.Edition
		r.wingOrder(m, now)
		for range 15 {
			step()
		}
		if r.course.Lesson().Phase != "cross" {
			t.Fatal("preflight cancelled", r.course.Lesson().Phase, d.Problem)
		}
		for range 500 {
			step()
			if r.course.Lesson().Phase != "cross" {
				break
			}
		}
		lesson := r.course.Lesson()
		if lesson.Completed != ix+1 || lesson.Convoy.Arrived != 12 || lesson.Convoy.Drift != 0 || lesson.Convoy.Nearest < 945 || lesson.Convoy.Orbit != m.Value {
			t.Fatal("landing", lesson.Phase, *lesson.Convoy)
		}
		t.Log(lesson.Phase, *lesson.Convoy)
	}
}

func TestWingSchoolPrivate(t *testing.T) {
	root := t.TempDir()
	h := start(t, root)
	cmd := sim.Command{Op: "practice", Mode: "s2", Note: "wing"}
	c := testClassSocket(t, h, "/practice", cmd)
	if hello := nextClass(t, c, "welcome"); !hello.Practice || hello.Token != "" {
		t.Fatal("invalid practice")
	}
	if lesson := nextClass(t, c, "lesson"); lesson.Phase != "outbound" || len(lesson.Crew) != 12 {
		t.Fatal(lesson)
	}
	send(t, c, sim.Command{Op: "dock"})
	if problem := nextClass(t, c, "error"); problem.Text == "" {
		t.Fatal("non-flight action")
	}
	c.Close()
	h.stop(t)
	data, err := os.ReadFile(filepath.Join(root, "pilots.jsonl"))
	if err != nil && !os.IsNotExist(err) || bytes.Contains(data, []byte("领航学员")) {
		t.Fatal("persistent practice seat", err)
	}
}
