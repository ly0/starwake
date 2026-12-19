package sim

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"sync"
	"sync/atomic"
	"time"
)

type pilotRow struct {
	id   string
	data profile
}

// Image is a transaction-consistent read view. The store has no mutable
// references to the ledger. Lazy indexing and encoding run outside all
// world and admission locks.
type Image struct {
	rows                []pilotRow
	ledger              ledger
	once                sync.Once
	index               map[string]*profile
	persist             *atomic.Pointer[CaptureTimes]
	start, taken, ready time.Time
}

// EncodePilot returns false for an offline account (its normalized bytes
// are already held by the account store).
func (im *Image) EncodePilot(id string, dst *json.Encoder) (bool, error) {
	im.once.Do(func() {
		im.index = make(map[string]*profile, len(im.rows))
		for i := range im.rows {
			r := &im.rows[i]
			im.index[r.id] = &r.data
		}
	})
	r := im.index[id]
	if r == nil {
		return false, nil
	}
	return true, dst.Encode(r)
}
func (im *Image) Finish() {
	im.persist.Store(&CaptureTimes{im.taken.Sub(im.start).Milliseconds(), im.ready.Sub(im.taken).Milliseconds(), time.Since(im.ready).Milliseconds()})
}

// The first JSONL row contains a potentially very large ledger, with tens
// of thousands of long trade histories. Encode one account or venue at a
// time. Keep Go's lexical key order, HTML escaping and omitempty behavior.
type jsonStream struct {
	b       *bufio.Writer
	scratch bytes.Buffer
	enc     *json.Encoder
}

func (s *jsonStream) token(v any, trim bool) error {
	s.scratch.Reset()
	if err := s.enc.Encode(v); err != nil {
		return err
	}
	raw := bytes.TrimSuffix(s.scratch.Bytes(), []byte{'\n'})
	if trim {
		if len(raw) < 2 || raw[len(raw)-1] != '}' {
			return errors.New("unexpected ledger shape")
		}
		raw = raw[:len(raw)-1]
	}
	_, err := s.b.Write(raw)
	return err
}
func writeBook[K comparable, T any](s *jsonStream, m map[K]*T, toKey func(K) string) error {
	type pair struct {
		key   string
		value *T
	}
	entries := make([]pair, 0, len(m))
	for id, v := range m {
		entries = append(entries, pair{toKey(id), v})
	}
	slices.SortFunc(entries, func(a, b pair) int {
		if a.key < b.key {
			return -1
		}
		if a.key > b.key {
			return 1
		}
		return 0
	})
	s.b.WriteByte('{')
	for n, p := range entries {
		if n != 0 {
			s.b.WriteByte(',')
		}
		if err := s.token(p.key, false); err != nil {
			return err
		}
		s.b.WriteByte(':')
		if err := s.token(p.value, false); err != nil {
			return err
		}
	}
	return s.b.WriteByte('}')
}
func (im *Image) WriteWorld(dst *bufio.Writer) error {
	s := jsonStream{b: dst}
	s.enc = json.NewEncoder(&s.scratch)
	// All other ledger fields retain their normal JSON representations.
	prefix := struct {
		*ledger
		Markets *markets `json:"markets,omitempty"`
	}{&im.ledger, nil}
	if err := s.token(&prefix, true); err != nil {
		return err
	}
	dst.WriteString(`,"markets":{`)
	m := im.ledger.Markets
	if len(m.Investors) > 0 {
		dst.WriteString(`"investors":`)
		if err := writeBook(&s, m.Investors, func(k string) string { return k }); err != nil {
			return err
		}
	}
	if len(m.Venues) > 0 {
		if len(m.Investors) > 0 {
			dst.WriteByte(',')
		}
		dst.WriteString(`"venues":`)
		if err := writeBook(&s, m.Venues, strconv.Itoa); err != nil {
			return err
		}
	}
	_, err := dst.WriteString("}}")
	return err
}
