package main

import "net"

func localDialer(port int) *net.Dialer {
	d := &net.Dialer{LocalAddr: &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: port}}
	enableReuse(d)
	return d
}
