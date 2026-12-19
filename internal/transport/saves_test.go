package transport

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestStoreExclusiveSealAndBackup(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	if s, err := New(dir, ""); err == nil {
		s.Close()
		t.Fatal("two planet owners in same directory")
	}
	c := h.dial(t, "", "白矮星")
	u := read(t, c, "welcome")
	send(t, c, map[string]any{"op": "train", "item": 1})
	send(t, c, map[string]string{"op": "brief"})
	read(t, c, "brief")
	if err := h.storage.checkpoint(); err != nil {
		t.Fatal(err)
	}
	h.stop(t)
	path := filepath.Join(dir, "pilots.jsonl")
	data, err := os.ReadFile(path)
	if err != nil || !bytes.Contains(data, []byte("seal")) || !bytes.Contains(data, []byte("universe")) || bytes.Contains(data, []byte(u.Token)) {
		t.Fatal("invalid sealed state", err)
	}
	prev, err := os.ReadFile(filepath.Join(dir, "pilots.previous.jsonl"))
	if err != nil || !bytes.Contains(prev, []byte("study")) {
		t.Fatal("previous state missing")
	}
	bad := bytes.Replace(data, []byte("白矮星"), []byte("冒用者"), 1)
	if !json.Valid(bad) || os.WriteFile(path, bad, 0600) != nil {
		t.Fatal("test setup")
	}
	if s, err := New(dir, ""); err == nil {
		s.Close()
		t.Fatal("checksum not checked")
	}
	if err = os.WriteFile(path, prev, 0600); err != nil {
		t.Fatal(err)
	}
	h = start(t, dir)
	defer h.stop(t)
	c = h.dial(t, u.Token, "")
	if got := read(t, c, "welcome"); got.Name != "白矮星" {
		t.Fatal("backup did not restore")
	}
}
