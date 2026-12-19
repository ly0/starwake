// Command server runs one simulation shared by all HTTP/WebSocket listeners.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"starwake/internal/transport"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8787", "one or more HTTP listen addresses separated by commas")
	web := flag.String("web", "web", "static frontend directory")
	data := flag.String("data", "data", "profile storage directory")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := serve(ctx, *addr, *data, *web); err != nil {
		log.Fatal(err)
	}
}

func serve(ctx context.Context, addrs, data, web string) error {
	var listeners []net.Listener
	for _, address := range strings.Split(addrs, ",") {
		listener, err := net.Listen("tcp", strings.TrimSpace(address))
		if err != nil {
			return err
		}
		defer listener.Close()
		listeners = append(listeners, listener)
	}
	s, err := transport.New(data, web)
	if err != nil {
		return err
	}
	h := &http.Server{
		Handler:           s.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	failures := make(chan error, len(listeners))
	for _, listener := range listeners {
		log.Printf("http://%s/", listener.Addr())
		go func() { failures <- h.Serve(listener) }()
	}
	select {
	case <-ctx.Done():
	case err = <-failures:
		err = fmt.Errorf("serving: %w", err)
	}
	log.Print("Draining sessions and saving pilot profiles")
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return errors.Join(err, h.Shutdown(shutdown), s.Close())
}
