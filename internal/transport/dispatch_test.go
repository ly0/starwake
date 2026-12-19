package transport

import (
	"testing"
)

func TestDispatcherBindsOneSession(t *testing.T) {
	s := &Server{}
	d := newDispatcher(s)
	a := &peer{server: s, queue: make(chan packet, 8)}
	b := &peer{server: s, queue: make(chan packet, 8)}
	s.clients.Store("a", a)
	d.sinks[0]("a", []byte("scope"))
	d.sinks[0]("a", []byte("position"))
	d.sinks[0]("a", []byte("self"))
	d.sinks[1]("gone", []byte("dropped"))
	s.clients.Store("a", b)
	if len(a.queue) != 0 || len(b.queue) != 0 {
		t.Fatal("early send")
	}
	d.deliver()
	if len(a.queue) != 3 || len(b.queue) != 0 {
		t.Fatal("delivery crossed session")
	}
	if string((<-a.queue).data) != "scope" || string((<-a.queue).data) != "position" || string((<-a.queue).data) != "self" {
		t.Fatal("message order")
	}
	d.sinks[0]("a", []byte("next"))
	d.deliver()
	if len(a.queue) != 0 || len(b.queue) != 1 || string((<-b.queue).data) != "next" {
		t.Fatal("stale binding")
	}
}

func TestDispatcherNeverMixesOwners(t *testing.T) {
	s := &Server{}
	d := newDispatcher(s)
	a := &peer{server: s, queue: make(chan packet, 8), bundle: true}
	b := &peer{server: s, queue: make(chan packet, 8), bundle: true}
	s.clients.Store("a", a)
	s.clients.Store("b", b)
	scene := make([]byte, 27)
	scene[0] = 'S'
	scene[1] = 1
	statusA := []byte(`{"type":"self","hull":4}`)
	statusB := []byte(`{"type":"self","hull":7}`)
	d.sinks[1]("a", scene)
	d.sinks[1]("b", statusB) // not adjacent to b's scene
	d.sinks[1]("a", statusA)
	d.sinks[1]("a", scene)
	d.sinks[1]("a", statusA)
	d.sinks[1]("b", scene)
	d.sinks[1]("b", statusB)
	d.deliver()
	if len(a.queue) != 3 || len(b.queue) != 2 {
		t.Fatal("wrong pairing")
	}
	if (<-a.queue).owner != nil || string((<-a.queue).data) != string(statusA) || string((<-b.queue).data) != string(statusB) {
		t.Fatal("non-adjacent messages were bundled")
	}
	if string((<-a.queue).owner) != string(statusA) || string((<-b.queue).owner) != string(statusB) || scene[1] != 1 {
		t.Fatal("private payload mixed, shared scene mutated")
	}
}
