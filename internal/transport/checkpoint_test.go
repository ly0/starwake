package transport

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"starwake/internal/sim"
)

func exampleRows(count int) []profile {
	data := make([]profile, 0, count)
	for i := range count {
		id := fmt.Sprintf("u%016x", i)
		// Includes escaped HTML and unusual text as well as nested journal rows.
		state, err := json.Marshal(map[string]any{
			"memo": strings.Repeat("潮 < & > \u2028\t", i%85),
			"v":    i, "nested": []int{5, 4, 3}, "pilot": id,
		})
		if err != nil {
			panic(err)
		}
		data = append(data, profile{Hash: tokenHash(id), ID: id, Name: "Сибирь 海·星\n\"<>", State: state})
	}
	if count > 0 {
		data[0].World, _ = json.Marshal(map[string]any{"atlas": strings.Repeat("a星", count*32), "n": len(data)})
	}
	return data
}

func referenceSeal(dst io.Writer, rows []profile) error {
	h := sha256.New()
	enc := json.NewEncoder(h)
	for i := range rows {
		if err := enc.Encode(&rows[i]); err != nil {
			return err
		}
	}
	if len(rows) > 0 {
		rows[0].Seal = hex.EncodeToString(h.Sum(nil))
		defer func() { rows[0].Seal = "" }()
	}
	buf := bufio.NewWriterSize(dst, 64<<10)
	enc = json.NewEncoder(buf)
	for i := range rows {
		if err := enc.Encode(&rows[i]); err != nil {
			return err
		}
	}
	return buf.Flush()
}
func TestStreamedCheckpointExactBytes(t *testing.T) {
	for _, n := range []int{0, 1, 2, 17, 4096} {
		data := exampleRows(n)
		file := filepath.Join(t.TempDir(), "pilot-test")
		f, err := os.Create(file)
		if err != nil {
			t.Fatal(err)
		}
		if err = streamProfiles(f, data, nil); err != nil {
			t.Fatal(err)
		}
		if err = f.Close(); err != nil {
			t.Fatal(err)
		}
		var want bytes.Buffer
		if err := referenceSeal(&want, data); err != nil {
			t.Fatal(err)
		}
		raw, err := os.ReadFile(file)
		if err != nil || !bytes.Equal(raw, want.Bytes()) {
			t.Fatalf("JSONL not byte-exact n=%d have=%d want=%d err=%v", n, len(raw), want.Len(), err)
		}
		var store profiles
		if err = store.read(bytes.NewReader(raw)); err != nil {
			t.Fatal(err)
		}
		if len(store.names) != n {
			t.Fatal("incorrect count")
		}
		t.Logf("exact sealed rows=%d bytes=%d", n, len(raw))
	}
}

type heldImage struct {
	entered, wait chan struct{}
	world         []byte
	first         profile
}

func (im heldImage) Finish() {}
func (im heldImage) WriteWorld(b *bufio.Writer) error {
	close(im.entered)
	<-im.wait
	_, err := b.Write(im.world)
	return err
}
func (im heldImage) EncodePilot(id string, dst *json.Encoder) (bool, error) {
	if id != im.first.ID {
		return false, nil
	}
	return true, dst.Encode(im.first.State)
}
func TestCheckpointDuringNewSession(t *testing.T) {
	var p profiles
	p.file = filepath.Join(t.TempDir(), "pilots.jsonl")
	rows := exampleRows(2)
	first := rows[0]
	first.World = nil
	p.byHash.Store(first.Hash, &account{profile: first})
	wait, entered := make(chan struct{}), make(chan struct{})
	p.freeze = func() worldImage {
		if p.sessions.TryRLock() {
			p.sessions.RUnlock()
			t.Error("snapshot did not freeze admissions")
		}
		return heldImage{entered, wait, rows[0].World, first}
	}
	done := make(chan error, 1)
	go func() { done <- p.checkpoint() }()
	select {
	case <-entered:
	case <-time.After(5 * time.Second):
		t.Fatal("encode did not start")
	}
	if !p.sessions.TryRLock() {
		close(wait)
		t.Fatal("join blocked during encode")
	}
	p.byHash.Store(rows[1].Hash, &account{profile: rows[1]})
	p.sessions.RUnlock()
	close(wait)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(p.file)
	if err != nil || bytes.Contains(raw, []byte(rows[1].ID)) {
		t.Fatal("late join leaked into snapshot")
	}
	var old profiles
	if err := old.read(bytes.NewReader(raw)); err != nil || len(old.names) != 1 {
		t.Fatal(err)
	}
}
func TestCheckpointLegacyBodyNormalization(t *testing.T) {
	var store profiles
	rows := exampleRows(1)
	row := &rows[0]
	row.World = nil
	row.State = json.RawMessage(`{"b" : "x" }`)
	data, err := json.Marshal(row)
	if err != nil {
		t.Fatal(err)
	}
	data = bytes.Replace(data, []byte(`{"b":"x"}`), []byte(`{ "b" : "<&>" }`), 1)
	if err = store.read(bytes.NewReader(data)); err != nil {
		t.Fatal(err)
	}
	a, _ := store.byHash.Load(row.Hash)
	if got := string(a.(*account).State); got != `{"b":"\u003c\u0026\u003e"}` {
		t.Fatal(got)
	}
}

func BenchmarkSeal(b *testing.B) {
	rows := exampleRows(12000)
	for _, kind := range []string{"double", "stream"} {
		b.Run(kind, func(b *testing.B) {
			f, err := os.Create(filepath.Join(b.TempDir(), "seal"))
			if err != nil {
				b.Fatal(err)
			}
			defer f.Close()
			b.ReportAllocs()
			b.ResetTimer()
			for i := 0; i < b.N; i++ {
				if _, err = f.Seek(0, io.SeekStart); err != nil {
					b.Fatal(err)
				}
				if kind == "stream" {
					err = streamProfiles(f, rows, nil)
				} else {
					err = referenceSeal(f, rows)
				}
				if err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func TestWholeStreamIncludesOfflineAndLivePilots(t *testing.T) {
	w := sim.New()
	data := exampleRows(48)
	for i := range data {
		d := &data[i]
		d.World = nil
		if err := w.JoinSession(d.ID, d.Name, i/8, nil, "s3"); err != nil {
			t.Fatal(err)
		}
		w.Command(d.ID, sim.Command{Op: "train", Item: 1})
		w.Command(d.ID, sim.Command{Op: "dock"})
	}
	for range 60 {
		w.Tick(nil)
	}
	for i := range data {
		d := &data[i]
		w.Command(d.ID, sim.Command{Op: "vendor", Mode: "buy", Item: 1, Value: 2, Price: 5000})
		if i%3 == 0 {
			d.State = w.Leave(d.ID)
		} else {
			w.Command(d.ID, sim.Command{Op: "order", Mode: "sell", Item: 1, Value: 2, Price: 350})
			d.State = nil
		}
	}
	reference := append([]profile(nil), data...)
	live, shared := w.Checkpoint()
	reference[0].World = shared
	if len(live) != 32 || !bytes.Contains(shared, []byte(`"orders"`)) {
		t.Fatal("fixture")
	}
	for i := range reference {
		if current, ok := live[reference[i].ID]; ok {
			reference[i].State = current
		}
	}
	image := w.Capture()
	for i := range data {
		w.Command(data[i].ID, sim.Command{Op: "order", Mode: "buy", Item: 1, Value: 1, Price: 355})
		w.Leave(data[i].ID)
	}
	file := filepath.Join(t.TempDir(), "save")
	f, err := os.Create(file)
	if err != nil {
		t.Fatal(err)
	}
	if err = streamProfiles(f, data, image); err != nil {
		f.Close()
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	var want bytes.Buffer
	if err = referenceSeal(&want, reference); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want.Bytes()) {
		t.Fatal("mixed checkpoint differs")
	}
	report, err := VerifySnapshot(file, "")
	if err != nil || !report.Sealed || report.Pilots != len(data) {
		t.Fatal("mixed profiles failed to reload", report.Pilots, err)
	}
	t.Logf("sealed bytes=%d live=%d offline=%d", len(got), len(live), report.Pilots-len(live))
}
