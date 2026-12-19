//go:build !darwin && !linux

package main

import "net"

func enableReuse(*net.Dialer) {}
