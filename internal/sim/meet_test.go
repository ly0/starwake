package sim

import (
	"bytes"
	"math"
	"sync"
	"testing"
)

func TestMeetPin(t *testing.T) {
	w := New()
	a := join(t, w, "A", 0)
	b := join(t, w, "B", 16)
	c := join(t, w, "C", 0)
	gate := gateGrid(0, 16)
	w.Command(a.ID, Command{Op: "transferOrbit", Origin: 1, Value: gate})
	steps(w, spoolTicks+flightTime(0, 0, gate)/2)
	w.Command(a.ID, Command{Op: "bookmark", Mode: "pass", Origin: 1, Value: gate, Note: "极昼西岸"})
	point := a.Markers[0]
	check := backToMark(point, 0, 0)
	altered := check
	altered.Z += .000001
	if _, err := w.OfferPin(a.ID, b.ID, altered); err != ErrMeetChanged {
		t.Fatal("coordinate must match", err)
	}
	q, err := w.OfferPin(a.ID, b.ID, check)
	if err != nil || q.Name() != point.Name || q.System() != 0 {
		t.Fatal(q, err)
	}
	if _, _, err = w.AcceptPin(a.ID, c.ID, q); err != ErrMeetUnavailable {
		t.Fatal("wrong recipient")
	}
	if _, _, err = w.AcceptPin(c.ID, b.ID, q); err != ErrMeetUnavailable {
		t.Fatal("wrong sender")
	}
	if _, _, err = w.AcceptPin(a.ID, b.ID, PinOffer{}); err != ErrMeetUnavailable {
		t.Fatal("empty offer")
	}
	if len(b.Markers)+len(c.Markers) > 0 {
		t.Fatal("implicit copy")
	}
	book := w.hub.Network.address(b.ID)
	book.Muted = []string{a.ID}
	if _, _, err = w.AcceptPin(a.ID, b.ID, q); err != ErrMeetUnavailable {
		t.Fatal("muted since issue")
	}
	if _, err = w.OfferPin(a.ID, b.ID, check); err != ErrMeetUnavailable {
		t.Fatal("muted before issue")
	}
	book.Muted = nil
	for range bookmarkLimit {
		b.Markers = append(b.Markers, bookmark{ID: 16, Name: "home"})
	}
	if _, _, err = w.AcceptPin(a.ID, b.ID, q); err != ErrMeetFull {
		t.Fatal("over capacity")
	}
	b.Markers = nil
	w.Command(b.ID, Command{Op: "transferOrbit", Origin: 17, Value: gateGrid(16, 0)})
	steps(w, spoolTicks+1)
	if b.Action != "cross" {
		t.Fatal("active flight required")
	}
	before := b.Self
	before.Revision++ // One log update. All flight fields must be unaffected.
	state := w.Save(b.ID)
	if n, added, err := w.AcceptPin(a.ID, b.ID, q); err != nil || n != 0 || !added {
		t.Fatal(n, added, err)
	}
	if n, added, err := w.AcceptPin(a.ID, b.ID, q); err != nil || n != 0 || added {
		t.Fatal("duplicate", n, added, err)
	}
	if len(b.Markers) != 1 || b.Markers[0] != point || b.Self != before || bytes.Equal(state, w.Save(b.ID)) {
		t.Fatal("incorrect pin transfer", b.Markers, b.Self, before)
	}
	steps(w, flightTime(16, 0, gateGrid(16, 0)))
	w.Command(a.ID, Command{Op: "bookmark", Mode: "remove", Item: 0, Note: point.Name})
	if len(a.Markers) != 0 {
		t.Fatal("remove after offer")
	}
	if _, _, err := w.AcceptPin(a.ID, b.ID, q); err != ErrMeetChanged {
		t.Fatal("retired point")
	}
	snapshot := w.Leave(b.ID)
	if err := w.JoinSession(b.ID, b.ID, -1, snapshot, "s3"); err != nil {
		t.Fatal(err)
	}
	b = w.registry[b.ID]
	if len(b.Markers) != 1 || b.Markers[0] != point {
		t.Fatal("copy did not persist")
	}
}

func TestMeetPinCheckpoint(t *testing.T) {
	w := New()
	a := join(t, w, "A", 0)
	b := join(t, w, "B", 0)
	w.Command(a.ID, Command{Op: "bookmark", Mode: "add", Note: "港外"})
	c := backToMark(a.Markers[0], 0, 0)
	var group sync.WaitGroup
	for k := range 6 {
		group.Add(1)
		go func() {
			defer group.Done()
			for range 50 {
				switch k {
				case 0:
					w.Tick(nil)
				case 1:
					w.Capture()
				case 2:
					w.Command(b.ID, Command{Op: "stop"})
				default:
					q, err := w.OfferPin(a.ID, b.ID, c)
					if err != nil {
						t.Error(err)
						return
					}
					if _, _, err = w.AcceptPin(a.ID, b.ID, q); err != nil {
						t.Error(err)
						return
					}
				}
			}
		}()
	}
	group.Wait()
	if len(b.Markers) != 1 || b.Markers[0] != a.Markers[0] {
		t.Fatal(b.Markers)
	}
}

func TestMeetWing(t *testing.T) {
	w := New()
	a, b := join(t, w, "one", 0), join(t, w, "two", 0)
	makeOffer := func(m bookmark) PinOffer {
		a.Markers = []bookmark{m}
		q, err := w.OfferPin(a.ID, b.ID, backToMark(m, 0, 0))
		if err != nil {
			t.Fatal(err)
		}
		return q
	}
	if _, ok := makeOffer(bookmark{Orbit: 0, Name: "港区"}).Wing(1); ok {
		t.Fatal("facility")
	}
	point := bookmark{Orbit: 33832974, X: -.42, Y: .59, Z: 2.56, Name: "南冰洋海峡西端第壹贰叁肆伍陆柒 捌玖拾"}
	nearEdge := point
	nearEdge.X = 46.1
	if _, ok := makeOffer(nearEdge).Wing(2); ok {
		t.Fatal("near local boundary")
	}
	q := makeOffer(point)
	for _, s := range []int{-1, 0, FleetLimit + 1} {
		if _, ok := q.Wing(s); ok {
			t.Fatal("invalid", s)
		}
	}
	dist := func(u, v bookmark) float64 { return math.Hypot(math.Hypot(u.X-v.X, u.Y-v.Y), u.Z-v.Z) }
	var line []bookmark
	for i := 1; i <= FleetLimit; i++ {
		wing, ok := q.Wing(i)
		if !ok || math.Abs(dist(point, wing.point)-2) > 1e-6 || wing.point.Name != clean(wing.point.Name, 24) {
			t.Fatal(i, wing, ok)
		}
		if _, ok := wing.Wing(i); ok {
			t.Fatal("additive shift")
		}
		for _, other := range line {
			if dist(wing.point, other) < 1.49 {
				t.Fatal(i, other, wing)
			}
		}
		line = append(line, wing.point)
	}
	wing, _ := q.Wing(2)
	if _, fresh, err := w.AcceptPin(a.ID, b.ID, wing); err != nil || !fresh || b.Markers[0] != wing.point {
		t.Fatal("arrangement", err)
	}
	a.Markers = nil
	if _, _, err := w.AcceptPin(a.ID, b.ID, wing); err != ErrMeetChanged {
		t.Fatal("stale", err)
	}
	saved := w.Leave(b.ID)
	if err := w.JoinSession(b.ID, b.ID, 0, saved, "test"); err != nil {
		t.Fatal(err)
	}
	b = w.registry["two"]
	if len(b.Markers) != 1 || b.Markers[0] != wing.point {
		t.Fatal("reload", b.Markers)
	}
	w.Command(b.ID, backToMark(wing.point, 0, 0))
	finishAtExit(t, w, b, wing.point.Orbit)
	if b.grid.info.Orbit != point.Orbit || b.ship.X != wing.point.X || b.ship.Y != wing.point.Y || b.ship.Z != wing.point.Z {
		t.Fatal("did not arrive at slot", b.grid.info.Orbit, b.ship, wing.point)
	}
}
