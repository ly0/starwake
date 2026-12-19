package transport

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"starwake/internal/sim"
	"strconv"
	"testing"
)

func TestGalaxyRepresentations(t *testing.T) {
	plain, tag := sim.Galaxy(false)
	for _, v := range []struct {
		accept, cache string
		zipped        bool
		code          int
	}{
		{"", "", false, 200}, {"gzip", "old", true, 200}, {"deflate, GZIP;q=0.6", "", true, 200},
		{"br, gzip;q=0", "", false, 200}, {"gzip", tag, false, 304}, {"", tag, false, 304},
	} {
		req := httptest.NewRequest(http.MethodGet, "/galaxy.json", nil)
		req.Header.Set("Accept-Encoding", v.accept)
		req.Header.Set("If-None-Match", v.cache)
		rec := httptest.NewRecorder()
		serveGalaxy(rec, req)
		r := rec.Result()
		if r.StatusCode != v.code || r.Header.Get("ETag") != tag || r.Header.Get("Vary") != "Accept-Encoding" || (r.Header.Get("Content-Encoding") == "gzip") != v.zipped {
			t.Fatalf("incorrect negotiation for %q: %v %d", v.accept, r.Header, r.StatusCode)
		}
		if v.code == 304 {
			if rec.Body.Len() != 0 {
				t.Fatal("body on 304")
			}
			continue
		}
		if r.Header.Get("Content-Length") != strconv.Itoa(rec.Body.Len()) {
			t.Fatal("wrong length")
		}
		var source io.Reader = rec.Body
		if v.zipped {
			gz, err := gzip.NewReader(source)
			if err != nil {
				t.Fatal(err)
			}
			defer gz.Close()
			source = gz
		}
		data, err := io.ReadAll(source)
		if err != nil || !bytes.Equal(data, plain) {
			t.Fatalf("response differs from simulator: %v", err)
		}
	}
}
