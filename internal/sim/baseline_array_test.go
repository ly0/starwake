package sim

import (
	"math"
	"testing"
)

func TestBaselineGeometry(t *testing.T) {
	v := surveyFlight{Probe: 7065, Radius: 1000, Count: 8, Pinpoint: true}
	if !v.layout(2, nil) {
		t.Fatal("default")
	}
	raw := v.solve(axis3{})
	if raw.Hits != 8 || raw.Rank != 4 || raw.response(4., 250) != 10000 {
		t.Fatalf("focus %+v", raw)
	}
	path := make([]int, 32)
	for n := 1; n <= 4; n++ {
		for i, r := range ringOffsets {
			if i >= n {
				r = aerial{1800, 1200, 300, 2}
			}
			copy(path[4*i:], r[:])
			path[4*i+3] = 2
		}
		if !v.layout(2, path) {
			t.Fatal("custom array rejected")
		}
		s := v.solve(axis3{})
		if s.Hits != n || s.Rank != n || s.response(100, 250) != []int{0, 2499, 4999, 7499, 10000}[n] {
			t.Fatal(n, s)
		}
	}
	for i := range path {
		path[i] = 0
	}
	v.layout(2, path)
	a := v.solve(axis3{})
	if a.Hits != 8 || a.Rank != 1 || a.response(200, 250) > 2499 {
		t.Fatal("collapsed array resolved target", a)
	}
	for i := 0; i < 8; i++ {
		k := ringOffsets[i]
		copy(path[4*i:], k[:])
		path[4*i+2] = 0
		path[4*i+3] = 2
	}
	v.layout(2, path)
	if q := v.solve(axis3{}); q.Rank != 3 || q.response(4, 250) == 10000 {
		t.Fatal("coplanar", q)
	}
	if q := v.solve(axis3{2000, 4000, 5000}); q.Hits != 0 || q.response(64, 250) != 0 {
		t.Fatal("out of reach")
	}
}
func TestBaselineInput(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := launchSurvey(t, w, "Voyager", 0)
	cmd := Command{Mode: "pulse", Work: &workRequest{Mode: "focus", Slot: 1}}
	for _, n := range []int{1, 4, 31, 33, 49} {
		cmd.Work.Path = make([]int, n)
		sounding(t, w, p, cmd, false)
	}
	for i, n := range []int{math.MaxInt, -2001, math.MinInt, 8} {
		cmd.Work.Path = make([]int, 32)
		cmd.Work.Path[i] = n
		sounding(t, w, p, cmd, false)
	}
	cmd.Work.Path = make([]int, 32)
	for i, k := range ringOffsets {
		copy(cmd.Work.Path[i*4:], k[:])
		cmd.Work.Path[4*i+3] = i
	}
	report := sounding(t, w, p, cmd, true)
	if len(report.Geometry) != 8 || report.Geometry[6][3] != 6 || !report.Focused || report.Ready <= *clock {
		t.Fatal("formation not echoed")
	}
	src := p.survey.radiators(p, *clock, nil)
	if len(src) != 8 {
		t.Fatal("missing probes at launch")
	}
	for _, u := range src {
		if u.point.sub(p.grid.chartPosition(&p.ship)).length() > .001 {
			t.Fatal("probe skipped launch")
		}
	}
	*clock = (p.survey.Arrive + 999) / 1000
	dst := p.survey.radiators(p, *clock, nil)
	if len(dst) != 8 || report.Ready <= *clock {
		t.Fatal("premature fix")
	}
	for i, u := range dst {
		c := p.survey.element(i)
		if c.radius != float64(int(250)<<i) || u.point.sub(c.at.mul(.001*kmAU)).length() > 0.001 {
			t.Fatal("wrong emission", i)
		}
	}
}
