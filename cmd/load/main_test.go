package main

import "testing"

func TestOwnerIdentity(t *testing.T) {
	const owner = "u1234567890abcdef"
	b := append([]byte{'P', 3, 1, 17}, owner...)
	span := int64(len(b))
	if !privateID(b, span, owner) || privateID(b, span, "u1234567890abcde0") || privateID(b, span-1, owner) {
		t.Fatal("owner identity check")
	}
	for n := 0; n < len(b); n++ {
		if privateID(b[:n], span, owner) {
			t.Fatal("truncated owner accepted")
		}
	}
	b[3] = 0xff
	if privateID(b, span, owner) {
		t.Fatal("out-of-range owner length")
	}
}
