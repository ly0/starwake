package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"sync"

	"starwake/internal/transport"
)

// In-process runs retain HTTP, WS framing and the entire gameplay path. Each
// connection uses a fresh synchronous net.Pipe rather than a kernel TCP socket.
type listener struct {
	pending chan net.Conn
	done    chan struct{}
	once    sync.Once
}

func (l *listener) Accept() (net.Conn, error) {
	select {
	case c := <-l.pending:
		return c, nil
	case <-l.done:
		return nil, net.ErrClosed
	}
}

func (l *listener) Addr() net.Addr { return &net.TCPAddr{} }
func (l *listener) Close() error   { l.once.Do(func() { close(l.done) }); return nil }

func (l *listener) dial(ctx context.Context, _, _ string) (net.Conn, error) {
	client, server := net.Pipe()
	var err error
	select {
	case l.pending <- server:
		return client, nil
	case <-l.done:
		err = net.ErrClosed
	case <-ctx.Done():
		err = ctx.Err()
	}
	client.Close()
	server.Close()
	return nil, err
}

func startPipe() (*listener, func()) {
	directory, err := os.MkdirTemp("", "starwake-benchmark-*")
	if err != nil {
		log.Fatal(err)
	}
	s, err := transport.New(directory, "web")
	if err != nil {
		log.Fatal(err)
	}
	l := &listener{pending: make(chan net.Conn), done: make(chan struct{})}
	server := http.Server{Handler: s.Handler()}
	go func() {
		if err := server.Serve(l); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Print(err)
		}
	}()
	inspector.Transport = &http.Transport{DialContext: l.dial}
	return l, func() {
		server.Close()
		if err := s.Close(); err != nil {
			log.Printf("shutdown checkpoint: %v", err)
		}
		if err := os.RemoveAll(directory); err != nil {
			log.Print(err)
		}
	}
}
