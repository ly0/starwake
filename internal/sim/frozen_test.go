package sim

import (
	"bytes"
	"testing"
)

// Preserve both nested records and keys throughout the JSON encode. This
// test exercises repeated snapshots without an intervening write too.
func TestFrozenLedgerRemainsIsolated(t *testing.T) {
	w := New()
	h := &w.hub
	m := &h.Markets
	a := m.account("a")
	a.at(0).Items[0] = 16
	a.note(receipt{Price: 14})
	a.Open[1] = 0
	v := m.exchange(0, 123)
	v.tick(0, printTick{123, 14, 1, "sell"})
	v.Orders = append(v.Orders, &order{ID: 1, Owner: "a", Item: 0, Price: 21, Units: 2, Side: "sell", Expires: 999})
	s := &h.Network
	s.Personal["a"] = &addressBook{Letters: []dispatch{{Text: "A"}}, Contacts: []string{"b"}, Muted: []string{"c"}}
	s.Charters[1] = &charter{ID: 1, Applications: []string{"c"}, Members: map[string]int{"a": 3}, Records: []entry{{Balance: 75}}}
	s.Rosters["a"] = 1
	s.Frontier[3] = &territory{Sector: 3, Owner: 1, Name: "A"}
	original := h.ledger.encode()
	copy1 := h.frozen()
	copy2 := h.frozen()
	v = m.exchange(0, 125)
	v.Activity[0][0].Volume++
	v.Orders[0].Price = 200
	m.match(v, 0, &order{ID: 2, Owner: "b", Item: 0, Price: 201, Units: 2, Side: "buy", Expires: 999}, 124)
	a = m.account("a")
	a.at(0).Items[0] = 1
	a.Tape[0].Price = 900
	s.Rosters["a"] = 0
	s.Frontier[3].Name = "B"
	s.Personal["a"].Letters[0].Text = "B"
	s.Personal["a"].Muted[0] = "a"
	s.Personal["a"].Contacts = nil
	s.Charters[1].Members["a"] = 1
	s.Charters[1].Applications[0] = "b"
	s.Charters[1].Records[0].Balance = 1
	if bytes.Equal(h.ledger.encode(), original) || a.Proceeds != 400 {
		t.Fatal("trade test did not mutate the current ledger")
	}
	if !bytes.Equal(copy1.encode(), original) || !bytes.Equal(copy2.encode(), original) {
		t.Fatal("checkpoint aliased a live mutable field")
	}
}
