package transport

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

type harness struct {
	*Server
	http *httptest.Server
	ws   string
}

func start(t *testing.T, directory string) *harness {
	t.Helper()
	s, err := New(directory, t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(s.Handler())
	return &harness{s, server, "ws" + strings.TrimPrefix(server.URL, "http") + "/ws"}
}

func (h *harness) stop(t *testing.T) {
	t.Helper()
	h.http.Close()
	if err := h.Close(); err != nil {
		t.Error(err)
	}
}

type message struct {
	Type, ID, Name, Token, Text, Code, Target, Action string
	Online, Credits, Cargo                            int
	Docked                                            bool
	Change                                            struct {
		Cause string
		Left  int
	}
	TS      int64
	Members []struct {
		ID, Name string
		Sector   int
	}
}

func send(t *testing.T, c *websocket.Conn, value any) {
	t.Helper()
	if err := c.WriteJSON(value); err != nil {
		t.Fatal(err)
	}
}

func read(t *testing.T, c *websocket.Conn, want string) message {
	t.Helper()
	c.SetReadDeadline(time.Now().Add(3 * time.Second))
	for {
		var m message
		if err := c.ReadJSON(&m); err != nil {
			t.Fatalf("waiting for %q: %v", want, err)
		}
		if m.Type == want {
			return m
		}
		if m.Type == "error" || m.Type == "welcome" {
			t.Fatalf("unexpected %q: %s", m.Type, m.Text)
		}
	}
}

func (h *harness) dial(t *testing.T, token, name string) *websocket.Conn {
	t.Helper()
	c, _, err := websocket.DefaultDialer.Dial(h.ws, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	send(t, c, map[string]string{"op": "join", "token": token, "name": name})
	return c
}

func TestReconnectAndCheckpoint(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	c := h.dial(t, "", "海潮")
	welcome := read(t, c, "welcome")
	if welcome.Name != "海潮" || welcome.ID == "" || welcome.Token == "" || welcome.Online != 1 {
		t.Fatal("welcome mismatch")
	}
	if read(t, h.dial(t, welcome.Token, ""), "error").Code != "online" {
		t.Fatal("duplicate login admitted")
	}
	if read(t, h.dial(t, "invalid", ""), "error").Code != "token" {
		t.Fatal("unknown token accepted")
	}
	if read(t, h.dial(t, "", "<>"), "error").Code != "name" {
		t.Fatal("invalid name accepted")
	}
	read(t, c, "scene")
	if got := read(t, c, "self"); got.ID != welcome.ID {
		t.Fatal("self mismatch")
	}
	send(t, c, map[string]string{"op": "rename", "name": "西风"})
	if read(t, c, "renamed").Name != "西风" {
		t.Fatal("rename failed")
	}
	send(t, c, map[string]any{"op": "ping", "ts": int64(1234567890123)})
	if pong := read(t, c, "pong"); pong.TS != 1234567890123 || pong.Online != 1 {
		t.Fatal("pong mismatch")
	}
	send(t, c, map[string]any{"op": "move", "x": 20, "y": -20})
	waitSelf(t, c, func(m message) bool { return m.Action == "move" })
	if err := h.storage.checkpoint(); err != nil {
		t.Fatal(err)
	}
	f, err := os.ReadFile(filepath.Join(dir, "pilots.jsonl"))
	if err != nil || bytes.Contains(f, []byte(welcome.Token)) || !bytes.Contains(f, []byte(welcome.ID)) {
		t.Fatal("bad live checkpoint")
	}
	// Leave a WS open during shutdown, then recover it on a new server.
	h.stop(t)
	h = start(t, dir)
	defer h.stop(t)
	c = h.dial(t, welcome.Token, "伪名")
	saved := read(t, c, "welcome")
	if saved.ID != welcome.ID || saved.Name != "西风" || saved.Token != welcome.Token {
		t.Fatal("reconnect lost account")
	}
}

func TestChatAndFleet(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	a, b := h.dial(t, "", "幽蓝"), h.dial(t, "", "云端")
	aa, bb := read(t, a, "welcome"), read(t, b, "welcome")
	send(t, a, map[string]string{"op": "chat", "text": "  安全  航行  "})
	if got := read(t, b, "chat"); got.ID != aa.ID || got.Name != "幽蓝" || got.Text != "安全 航行" {
		t.Fatal("wrong chat")
	}
	for _, c := range []*websocket.Conn{a, b} {
		send(t, c, map[string]string{"op": "fleet", "text": "极光"})
		read(t, c, "fleet")
	}
	if got := read(t, a, "fleet"); got.Code != "极光" || len(got.Members) != 2 {
		t.Fatal("member list mismatch")
	}
	send(t, b, map[string]string{"op": "broadcast", "target": "p1"})
	if got := read(t, a, "focus"); got.ID != bb.ID || got.Target != "p1" {
		t.Fatal("focus mismatch")
	}
	b.Close()
	if got := read(t, a, "fleet"); len(got.Members) != 1 || got.Members[0].ID != aa.ID {
		t.Fatal("stale member")
	}
	send(t, a, map[string]string{"op": "fleet", "text": ""})
	if m := read(t, a, "error"); !strings.Contains(m.Text, "加入舰队交接中") {
		t.Fatal(m)
	}
	waitSelfWithin(t, a, 15*time.Second, func(m message) bool { return m.Change.Left == 0 })
	send(t, a, map[string]string{"op": "fleet", "text": ""})
	if got := read(t, a, "fleet"); len(got.Members) != 0 || got.Code != "" {
		t.Fatal("did not leave")
	}
}

func TestRejectForeignOrigin(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	_, resp, err := websocket.DefaultDialer.Dial(h.ws, http.Header{"Origin": {"https://other.example"}})
	if resp == nil || err == nil || resp.StatusCode != http.StatusForbidden {
		t.Fatal("foreign origin allowed")
	}
	resp.Body.Close()
}

func TestMalformedStorage(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "pilots.jsonl"), []byte("{"), 0600); err != nil {
		t.Fatal(err)
	}
	if s, err := New(dir, t.TempDir()); err == nil {
		s.Close()
		t.Fatal("corrupt profiles overwritten")
	}
}

func waitSelf(t *testing.T, c *websocket.Conn, done func(message) bool) message {
	t.Helper()
	return waitSelfWithin(t, c, 6*time.Second, done)
}

func waitSelfWithin(t *testing.T, c *websocket.Conn, budget time.Duration, done func(message) bool) message {
	t.Helper()
	timeout := time.Now().Add(budget)
	for {
		m := read(t, c, "self")
		if done(m) {
			return m
		}
		if time.Now().After(timeout) {
			t.Fatalf("timeout waiting for pilot update, last action %q", m.Action)
		}
	}
}

// Two ordinary WS sessions complete a market purchase. A separate server
// reloads the live checkpoint before the original process shuts down.
func TestPilotTradeAcrossCheckpoint(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	defer h.stop(t)
	seller, buyer := h.dial(t, "", "左舷"), h.dial(t, "", "右舷")
	a, b := read(t, seller, "welcome"), read(t, buyer, "welcome")
	for _, c := range []*websocket.Conn{seller, buyer} {
		send(t, c, map[string]string{"op": "boost"})
		send(t, c, map[string]string{"op": "dock"})
	}
	docked := func(m message) bool { return m.Docked }
	// The simultaneous approaches include boost expiry and braking.
	waitSelfWithin(t, seller, 14*time.Second, docked)
	before := waitSelfWithin(t, buyer, 14*time.Second, docked)
	send(t, seller, map[string]any{"op": "buy", "value": 3})
	send(t, seller, map[string]any{"op": "offer", "x": 3, "value": 125})
	// A pong confirms both preceding requests have been handled.
	send(t, seller, map[string]string{"op": "ping"})
	read(t, seller, "pong")
	stock := waitSelf(t, seller, func(m message) bool { return m.Cargo == 3 })
	send(t, buyer, map[string]any{"op": "trade", "target": a.ID, "value": 2, "y": 125})
	purchased := waitSelf(t, buyer, func(m message) bool { return m.Cargo == 2 })
	if purchased.Credits != before.Credits-250 {
		t.Fatal("buyer balance mismatch")
	}
	if err := h.storage.checkpoint(); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, "pilots.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	restoredDir := t.TempDir()
	if err = os.WriteFile(filepath.Join(restoredDir, "pilots.jsonl"), data, 0600); err != nil {
		t.Fatal(err)
	}
	restored := start(t, restoredDir)
	defer restored.stop(t)
	seller, buyer = restored.dial(t, a.Token, ""), restored.dial(t, b.Token, "")
	read(t, seller, "welcome")
	read(t, buyer, "welcome")
	x, y := read(t, seller, "self"), read(t, buyer, "self")
	if x.Cargo != 1 || y.Cargo != 2 || x.Credits != stock.Credits+250 || y.Credits != purchased.Credits {
		t.Fatal("trade missing after recovery")
	}
}

func TestCloseDrainsConnectedSocketsAndCanReopen(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	var peers []*websocket.Conn
	for i := 0; i < 32; i++ {
		c, _, err := websocket.DefaultDialer.Dial(h.ws, nil)
		if err != nil {
			t.Fatal(err)
		}
		send(t, c, map[string]string{"op": "join", "mode": "s2"})
		read(t, c, "welcome")
		peers = append(peers, c)
	}
	finished := make(chan error, 1)
	h.http.Close()
	go func() { finished <- h.Close() }()
	select {
	case err := <-finished:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(4 * time.Second):
		t.Fatal("shutdown blocked on idle session")
	}
	if h.online.Load() != 0 || h.slow.Load() != 0 {
		t.Fatal("did not drain sessions cleanly")
	}
	for _, c := range peers {
		c.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
		for {
			if _, _, err := c.ReadMessage(); err != nil {
				break
			}
		}
		c.Close()
	}
	next := start(t, dir)
	next.stop(t)
}
