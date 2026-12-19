package sim

import (
	"bytes"
	"encoding/json"
	"strconv"
	"testing"
)

func markPilot(id string, before, after int) Command {
	return Command{Op: "contact", Mode: "mark", Target: id, Ref: int64(before) + 3, Item: after}
}

func TestPrivateMarksAndPermission(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a, b, c := join(t, w, "river", 0), join(t, w, "snow", 0), join(t, w, "wind", 0)
	view := func(w *World, id string) addressBook {
		t.Helper()
		var msg struct{ Book addressBook }
		if err := json.Unmarshal(w.Details(id, Command{Mode: "social"}), &msg); err != nil {
			t.Fatal(err)
		}
		return msg.Book
	}
	old := 0
	rev := b.updates.Load()
	for _, level := range []int{-2, -1, 0, 1, 2, -2} {
		w.Command(a.ID, markPilot(b.ID, old, level))
		old = level
		ab := view(w, a.ID)
		if int(ab.Marks[b.ID]) != level || len(ab.Contacts) > 0 || len(ab.Muted) > 0 || len(ab.Letters) > 0 {
			t.Fatal("mark unexpectedly changed another part of directory", ab)
		}
		if len(view(w, b.ID).Marks) > 0 || len(view(w, c.ID).Marks) > 0 || len(view(w, b.ID).Letters) > 0 || b.updates.Load() != rev {
			t.Fatal("private mark signalled to another pilot")
		}
		if w.identify(a.ID, b.ID).Location >= 0 || w.identify(b.ID, a.ID).Location >= 0 {
			t.Fatal("mark shared a location")
		}
		for _, status := range []string{"neutral", "suspect", "outlaw", "criminal", "duel"} {
			a.Law, b.Law = justice{}, justice{}
			risk := ""
			switch status {
			case "neutral":
				risk = criminal
			case "suspect":
				b.Law.Suspect = *now + 10
			case "criminal":
				b.Law.Criminal = *now + 10
			case "outlaw":
				b.Law.Standing = -495
			case "duel":
				if !reciprocate(a, b, *now) {
					t.Fatal("duel setup")
				}
			}
			if got := a.grid.liability(a, &b.ship, *now); got != risk {
				t.Fatal(level, status, got, risk)
			}
		}
		a.Law, b.Law = justice{}, justice{}
	}
	for _, op := range []Command{markPilot(b.ID, 0, 2), markPilot(b.ID, -2, 3), markPilot(b.ID, -2, -3), markPilot(a.ID, 0, 2), markPilot("unknown", 0, -1), {Op: "contact", Mode: "mark", Target: b.ID, Item: 2}} {
		w.Command(a.ID, op)
	}
	if ab := view(w, a.ID); len(ab.Marks) != 1 || ab.Marks[b.ID] != -2 {
		t.Fatal("invalid or stale mark was accepted", ab)
	}
	// Evaluate a deferred checkpoint only after mutating the live map.
	frozen := w.Freeze()
	w.Command(a.ID, markPilot(b.ID, -2, 1))
	w.Command(a.ID, markPilot(c.ID, 0, 2))
	pilots, record := frozen()
	restored := New()
	names := map[string]string{a.ID: a.ID, b.ID: b.ID, c.ID: c.ID}
	if err := restored.Restore(record, names); err != nil {
		t.Fatal(err)
	}
	for id, state := range pilots {
		if bytes.Contains(state, []byte("\"marks\"")) {
			t.Fatal("mark leaked into the per-ship state")
		}
		if err := restored.Join(id, id, -1, state); err != nil {
			t.Fatal(err)
		}
	}
	if seen := view(restored, a.ID); len(seen.Marks) != 1 || seen.Marks[b.ID] != -2 {
		t.Fatal("frozen book changed", seen)
	}
	if seen := view(restored, c.ID); len(seen.Marks) != 0 {
		t.Fatal("third party read a private mark")
	}
	restored.Command(a.ID, markPilot(b.ID, -2, 0))
	_, record = restored.Checkpoint()
	if bytes.Contains(record, []byte("\"marks\"")) {
		t.Fatal("empty local marks should be omitted from older book format")
	}
}

func TestPrivateMarkCapacityAndValidation(t *testing.T) {
	w := New()
	a := join(t, w, "reader", 0)
	indexed := map[string]string{a.ID: a.ID}
	for i := 0; i <= contactLimit; i++ {
		id := "p" + strconv.Itoa(i)
		indexed[id] = id
		w.hub.names[id] = id
		w.Command(a.ID, markPilot(id, 0, -1))
	}
	net := &w.hub.Network
	book := net.address(a.ID)
	if len(book.Marks) != contactLimit || book.Marks["p64"] != 0 {
		t.Fatal("mark limit")
	}
	w.Command(a.ID, markPilot("p21", -1, 2))
	if book.Marks["p21"] != 2 {
		t.Fatal("full book rejected existing entry")
	}
	w.Command(a.ID, markPilot("p20", -1, 0))
	w.Command(a.ID, markPilot("p64", 0, 2))
	if len(book.Marks) != contactLimit || book.Marks["p64"] != 2 {
		t.Fatal("clearing did not release entry")
	}
	if err := net.validate(indexed); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []map[string]int8{{"p20": 3}, {"p20": -3}, {"p20": 0}, {a.ID: 1}, {"other": 1}} {
		book.Marks = bad
		if net.validate(indexed) == nil {
			t.Fatal("invalid mark accepted", bad)
		}
	}
}
