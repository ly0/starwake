package transport

import (
	"net/http"
	"starwake/internal/sim"
	"strconv"
	"strings"
)

func serveGalaxy(w http.ResponseWriter, r *http.Request) {
	gzip := false
	for _, coding := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		name, parameters, _ := strings.Cut(coding, ";")
		if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
			continue
		}
		quality := 1.
		if _, value, ok := strings.Cut(parameters, "="); ok {
			quality, _ = strconv.ParseFloat(strings.TrimSpace(value), 64)
		}
		gzip = quality > 0
	}
	body, tag := sim.Galaxy(gzip)
	h := w.Header()
	h.Set("Cache-Control", "public, no-cache")
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Vary", "Accept-Encoding")
	h.Set("ETag", tag)
	if r.Header.Get("If-None-Match") == tag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	if gzip {
		h.Set("Content-Encoding", "gzip")
	}
	h.Set("Content-Length", strconv.Itoa(len(body)))
	_, _ = w.Write(body)
}
