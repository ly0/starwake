//go:build unix

package transport

import (
	"fmt"
	"os"
	"path/filepath"
	"syscall"
)

func lockDir(path string) (*os.File, error) {
	f, err := os.OpenFile(filepath.Join(path, ".starwake.lock"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	if err = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		f.Close()
		return nil, fmt.Errorf("cannot acquire exclusive save lock at %s: %w", path, err)
	}
	return f, nil
}
func (p *profiles) release() {
	if p.held != nil {
		_ = p.held.Close()
		p.held = nil
	}
}
