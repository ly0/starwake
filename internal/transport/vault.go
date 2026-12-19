package transport

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"starwake/internal/sim"
)

// SnapshotInfo never includes credentials, names or personal information.
type SnapshotInfo struct {
	Pilots int
	Bytes  int64
	Sealed bool
	SHA256 string
}

// VerifySnapshot reads one committed generation through a single file
// descriptor, even if the live server commits a newer generation mid-read.
// It optionally restores the verified bytes into a fresh data directory.
// The source file is never edited and an existing archive is never replaced.
func VerifySnapshot(source, destination string) (SnapshotInfo, error) {
	var out SnapshotInfo
	f, err := os.Open(source)
	if err != nil {
		return out, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return out, err
	}
	if !info.Mode().IsRegular() || info.Size() == 0 {
		return out, errors.New("expected a non-empty, regular checkpoint file")
	}
	sum := sha256.New()
	var tee io.Writer = sum
	var temp *os.File
	if destination != "" {
		if err = os.MkdirAll(destination, 0700); err != nil {
			return out, err
		}
		guard, e := lockDir(destination)
		if e != nil {
			return out, e
		}
		defer guard.Close()
		temp, err = os.CreateTemp(destination, ".verify-*")
		if err != nil {
			return out, err
		}
		defer os.Remove(temp.Name())
		defer temp.Close()
		tee = io.MultiWriter(sum, temp)
	}
	store := profiles{file: source}
	if err = store.read(io.TeeReader(f, tee)); err != nil {
		return out, err
	}
	if len(store.names) == 0 {
		return out, errors.New("no pilot records")
	}
	out.Sealed = len(store.shared) > 0
	world := sim.New()
	if err = world.Restore(store.shared, store.names); err != nil {
		return out, fmt.Errorf("universe: %w", err)
	}
	// Loading one pilot at a time also works for more than one sector's
	// online population saved at the same port over several offline sessions.
	store.byHash.Range(func(_, value any) bool {
		a := value.(*account)
		if err = world.Join(a.ID, a.Name, -1, a.State); err != nil {
			err = fmt.Errorf("unable to reload pilot number %d: %w", out.Pilots+1, err)
			return false
		}
		if len(world.Leave(a.ID)) == 0 {
			err = errors.New("profile re-encoding failed")
			return false
		}
		out.Pilots++
		return true
	})
	if err != nil {
		return out, err
	}
	out.Bytes = info.Size()
	out.SHA256 = hex.EncodeToString(sum.Sum(nil))
	if temp != nil {
		if err = temp.Sync(); err != nil {
			return out, err
		}
		if err = temp.Close(); err != nil {
			return out, err
		}
		// Hard-link publication is atomic and fails with EEXIST if already used.
		if err = os.Link(temp.Name(), filepath.Join(destination, "pilots.jsonl")); err != nil {
			return out, err
		}
		dir, e := os.Open(destination)
		if e != nil {
			return out, e
		}
		defer dir.Close()
		if err = dir.Sync(); err != nil {
			return out, err
		}
	}
	return out, nil
}
