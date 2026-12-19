package transport

import (
	"bufio"
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"
)

// Bearer tokens only cross the WS connection. The server stores their hashes.
type account struct {
	mu sync.Mutex
	profile
}

type profile struct {
	Seal  string          `json:"seal,omitempty"`
	World json.RawMessage `json:"universe,omitempty"`
	Hash  string          `json:"hash"`
	ID    string          `json:"id"`
	Name  string          `json:"name"`
	State json.RawMessage `json:"state"`
}

type profiles struct {
	file     string
	save     sync.Mutex
	rows     int
	held     *os.File
	shared   json.RawMessage
	names    map[string]string
	freeze   func() worldImage
	sessions sync.RWMutex // blocks joins and leaves while capturing one consistent checkpoint
	byHash   sync.Map     // string -> *account
}

func (p *profiles) open(directory string) error {
	if err := os.MkdirAll(directory, 0700); err != nil {
		return err
	}
	guard, err := lockDir(directory)
	if err != nil {
		return err
	}
	p.held = guard
	p.file = filepath.Join(directory, "pilots.jsonl")
	f, err := os.Open(p.file)
	if errors.Is(err, os.ErrNotExist) {
		p.names = make(map[string]string)
		return nil
	}
	if err != nil {
		return err
	}
	defer f.Close()
	return p.read(f)
}

func (p *profiles) read(r io.Reader) error {
	p.names = make(map[string]string)
	dec := json.NewDecoder(bufio.NewReader(r))
	sig := ""
	h := sha256.New()
	hashed := json.NewEncoder(h)
	for {
		a := new(account)
		err := dec.Decode(a)
		if errors.Is(err, io.EOF) {
			if sig != "" && hex.EncodeToString(h.Sum(nil)) != sig {
				return errors.New("pilot checkpoint checksum mismatch")
			}
			return nil
		}
		if err != nil {
			return fmt.Errorf("decoding %s: %w", p.file, err)
		}
		if a.Seal != "" || len(a.World) > 0 {
			if len(p.names) != 0 || len(a.Seal) != 64 || len(a.World) == 0 {
				return errors.New("invalid universe header")
			}
			sig = a.Seal
			a.Seal = ""
			p.shared = a.World
		}
		if sig != "" {
			if err := hashed.Encode(&a.profile); err != nil {
				return err
			}
		}
		a.World = nil
		// Prepare offline rows for direct streaming, even if an older save
		// contains whitespace or literal HTML characters inside its raw state.
		a.State, err = json.Marshal(a.State)
		if err != nil {
			return err
		}
		if len(a.Hash) != 64 || len(a.ID) != 17 || a.Name == "" || p.names[a.ID] != "" || len(a.State) == 0 || string(a.State) == "null" {
			return fmt.Errorf("invalid or duplicate pilot in %s", p.file)
		}
		if _, dup := p.byHash.LoadOrStore(a.Hash, a); dup {
			return fmt.Errorf("duplicate account in %s", p.file)
		}
		p.names[a.ID] = a.Name
	}
}

func tokenHash(token string) string {
	hash := sha256.Sum256([]byte(token))
	return hex.EncodeToString(hash[:])
}

func (p *profiles) resolve(token, name string) (*account, string) {
	if token != "" {
		if a, ok := p.byHash.Load(tokenHash(token)); ok {
			return a.(*account), token
		}
		return nil, ""
	}
	var entropy [40]byte
	rand.Read(entropy[:])
	token = base64.RawURLEncoding.EncodeToString(entropy[:32])
	id := "u" + hex.EncodeToString(entropy[32:])
	if name == "" {
		name = "星航员-" + id[11:]
	}
	return &account{profile: profile{Hash: tokenHash(token), ID: id, Name: name}}, token
}

// Snapshot the membership and all balances together. Disk I/O runs outside
// the admission lock, and a partial file never replaces a valid checkpoint.
type worldImage interface {
	WriteWorld(*bufio.Writer) error
	EncodePilot(string, *json.Encoder) (bool, error)
	Finish()
}

func (p *profiles) capture() ([]profile, worldImage) {
	p.sessions.Lock()
	defer p.sessions.Unlock()
	image := p.freeze()
	records := make([]profile, 0, p.rows)
	p.byHash.Range(func(_, value any) bool {
		a := value.(*account)
		a.mu.Lock()
		records = append(records, a.profile)
		a.mu.Unlock()
		return true
	})
	p.rows = len(records)
	return records, image
}

func (p *profiles) checkpoint() error {
	p.save.Lock()
	defer p.save.Unlock()
	records, image := p.capture()
	dir := filepath.Dir(p.file)
	f, err := os.CreateTemp(dir, ".pilots-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	defer f.Close()
	if err = streamProfiles(f, records, image); err != nil {
		return err
	}
	image.Finish()
	if err = f.Sync(); err != nil {
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	// Keep the most recent committed generation without copying large files.
	// The link is private and always points to a complete prior generation.
	previous := filepath.Join(dir, "pilots.previous.jsonl")
	staging := f.Name() + ".prev"
	if err = os.Link(p.file, staging); err == nil {
		defer os.Remove(staging)
		if err = os.Rename(staging, previous); err != nil {
			return err
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if err = os.Rename(f.Name(), p.file); err != nil {
		return err
	}
	d, err := os.Open(dir)
	if err != nil {
		return err
	}
	defer d.Close()
	return d.Sync()
}

// streamProfiles produces the same JSONL and seal as json.Encoder on []profile.
// The first pass simultaneously writes and hashes the canonical unsealed
// bytes. Backpatch only the digest on the private temp file, before fsync.
// Online pilots come directly from the frozen image, one at a time.
// Offline state is normalized by read() or the simulation on disconnect.
func streamProfiles(f *os.File, rows []profile, image worldImage) error {
	if len(rows) == 0 {
		return nil
	}
	const placeholder = `{"seal":"0000000000000000000000000000000000000000000000000000000000000000",`
	if image == nil && len(rows[0].World) == 0 {
		return errors.New("missing universe checkpoint")
	}
	if _, err := io.WriteString(f, placeholder); err != nil {
		return err
	}
	h := sha256.New()
	h.Write([]byte{'{'})
	b := bufio.NewWriterSize(io.MultiWriter(f, h), 256<<10)
	b.WriteString(`"universe":`)
	if image != nil {
		if err := image.WriteWorld(b); err != nil {
			return err
		}
	} else if _, err := b.Write(rows[0].World); err != nil {
		return err
	}
	b.WriteByte(',')
	type nameplate struct {
		Hash string `json:"hash"`
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	var identity nameplate
	var scratch bytes.Buffer
	enc := json.NewEncoder(&scratch)
	for i := range rows {
		p := &rows[i]
		identity = nameplate{p.Hash, p.ID, p.Name}
		scratch.Reset()
		if err := enc.Encode(&identity); err != nil {
			return err
		}
		head := scratch.Bytes()
		head = head[:len(head)-1] // Encoder appends a newline.
		if i == 0 {
			head = head[1:]
		}
		b.Write(head[:len(head)-1])
		b.WriteString(`,"state":`)
		state := p.State
		if image != nil {
			scratch.Reset()
			live, err := image.EncodePilot(p.ID, enc)
			if err != nil {
				return err
			}
			if live {
				state = bytes.TrimSuffix(scratch.Bytes(), []byte{'\n'})
			}
		}
		if len(state) == 0 || string(state) == "null" {
			return errors.New("missing pilot state")
		}
		if _, err := b.Write(state); err != nil {
			return err
		}
		b.WriteString("}\n")
	}
	if err := b.Flush(); err != nil {
		return err
	}
	_, err := f.WriteAt([]byte(hex.EncodeToString(h.Sum(nil))), int64(len(`{"seal":"`)))
	return err
}
