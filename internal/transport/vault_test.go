package transport

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func TestVerifyAndRecover(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	for i := 0; i < 4; i++ {
		c := h.dial(t, "", fmt.Sprintf("领航%d", i))
		read(t, c, "welcome")
		send(t, c, map[string]any{"op": "train", "item": i})
		send(t, c, map[string]string{"op": "brief"})
		read(t, c, "brief")
	}
	if err := h.storage.checkpoint(); err != nil {
		t.Fatal(err)
	}
	src := filepath.Join(dir, "pilots.jsonl")
	out := t.TempDir()
	v, err := VerifySnapshot(src, out)
	if err != nil {
		t.Fatal(err)
	}
	if v.Pilots != 4 || v.Bytes <= 0 || !v.Sealed {
		t.Fatal("missing rows")
	}
	raw, err := os.ReadFile(src)
	if err != nil || v.SHA256 != fmt.Sprintf("%x", sha256.Sum256(raw)) {
		t.Fatal("wrong digest")
	}
	if _, err = VerifySnapshot(src, dir); err == nil {
		t.Fatal("restored into live server")
	}
	if _, err = VerifySnapshot(src, out); err == nil {
		t.Fatal("overwrote verified corpus")
	}
	h.stop(t)
	fn := filepath.Join(out, "pilots.jsonl")
	a, err := os.ReadFile(fn)
	if err != nil || !bytes.Equal(a, raw) {
		t.Fatal("not a consistent copy")
	}
	h = start(t, out)
	h.stop(t)
	again, err := VerifySnapshot(fn, "")
	if err != nil || again.Pilots != 4 {
		t.Fatal("server unable to load verified copy", err)
	}
	if err = os.WriteFile(fn, raw[:len(raw)/2], 0600); err != nil {
		t.Fatal(err)
	}
	clean := t.TempDir()
	if _, err = VerifySnapshot(fn, clean); err == nil {
		t.Fatal("accepted truncated copy")
	}
	if _, err = os.Stat(filepath.Join(clean, "pilots.jsonl")); !os.IsNotExist(err) {
		t.Fatal("published damaged file")
	}
}
