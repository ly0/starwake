//go:build darwin || linux

package main

import (
	"net"
	"syscall"
)

// Use the same client port for distinct loopback destinations. No changes
// to global socket settings or available ephemeral port range are necessary.
func enableReuse(d *net.Dialer) {
	d.Control = func(_, _ string, raw syscall.RawConn) error {
		var optionErr error
		err := raw.Control(func(fd uintptr) {
			optionErr = syscall.SetsockoptInt(int(fd), syscall.SOL_SOCKET, syscall.SO_REUSEADDR, 1)
			if optionErr == nil {
				optionErr = reusePort(int(fd))
			}
		})
		if err != nil {
			return err
		}
		return optionErr
	}
}
