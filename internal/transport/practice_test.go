package transport

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"starwake/internal/sim"
)

func testClassSocket(t *testing.T, h *harness, route string, first any) *websocket.Conn {
	t.Helper()
	c, _, err := websocket.DefaultDialer.Dial(strings.TrimSuffix(h.ws, "/ws")+route, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	send(t, c, first)
	return c
}

type classMessage struct {
	message
	Practice bool
	Foundry  *sim.MillReport
	Phase    string
	Total    int
	Crew     []sim.Cadet
	Hull     int
	Slots    []struct{ Unit, Slot int }
	Revision int
}

func nextClass(t *testing.T, c *websocket.Conn, kind string) classMessage {
	t.Helper()
	c.SetReadDeadline(time.Now().Add(6 * time.Second))
	for {
		op, b, err := c.ReadMessage()
		if err != nil {
			t.Fatalf("waiting for %s: %v", kind, err)
		}
		if op != websocket.TextMessage {
			continue
		}
		var m classMessage
		if err := json.Unmarshal(b, &m); err != nil {
			t.Fatalf("reading %s: %v", kind, err)
		}
		if m.Token != "" {
			t.Fatal("credentials in training room")
		}
		if m.Type == kind {
			return m
		}
		if m.Type == "welcome" || m.Type == "error" {
			t.Fatalf("expected %s, got %s %s", kind, m.Type, m.Text)
		}
	}
}

func beginClass(t *testing.T, h *harness, hull int, challenge bool) *websocket.Conn {
	t.Helper()
	n := 0
	if challenge {
		n = 1
	}
	c := testClassSocket(t, h, "/practice", sim.Command{Op: "practice", Mode: "s2", Item: hull, Value: n})
	m := nextClass(t, c, "welcome")
	if !m.Practice || m.ID != "t0000000000000001" || m.Name != "星槎学员" || m.Online != 1 {
		t.Fatal("wrong class welcome", m.Type, m.Name)
	}
	roster := nextClass(t, c, "fleet")
	if roster.Code != "星槎救援队" || len(roster.Members) != 3 {
		t.Fatal("wrong crew", roster.Code, len(roster.Members))
	}
	state := nextClass(t, c, "lesson")
	if len(state.Crew) != 3 || state.Crew[0].Hull != hull || state.Phase != "core" || state.Total != 4+4*n {
		t.Fatal("wrong curriculum", state)
	}
	return c
}

func TestPracticeAdmission(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	cmd := sim.Command{Op: "practice", Mode: "s2", Item: 180}
	for _, first := range []any{
		sim.Command{Op: "join", Mode: "s2", Item: 180},
		sim.Command{Op: "practice", Item: 180},
		sim.Command{Op: "practice", Mode: "s2", Item: 186},
		sim.Command{Op: "practice", Mode: "s2", Item: 179},
		sim.Command{Op: "practice", Mode: "s2", Item: 180, Value: -1},
		sim.Command{Op: "practice", Mode: "s2", Item: 180, Value: 2},
		request{Command: cmd, Token: "private"},
		request{Command: cmd, Name: "其他驾驶员"},
		request{Command: cmd, Enrollment: &sim.EnrollmentChoice{}},
	} {
		c := testClassSocket(t, h, "/practice", first)
		if x := nextClass(t, c, "error"); x.Code != "practice" || x.Text == "" {
			t.Fatal("invalid course admitted", x)
		}
	}
	wrong := testClassSocket(t, h, "/ws", cmd)
	wrong.SetReadDeadline(time.Now().Add(3 * time.Second))
	if _, _, err := wrong.ReadMessage(); err == nil {
		t.Fatal("course on public socket")
	}
	if h.training.Load() != 0 || h.online.Load() != 0 || h.storage.rows != 0 {
		t.Fatal("rejected practice created a pilot")
	}
}

func TestPracticeWorldSeparation(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	defer h.stop(t)
	c := h.dial(t, "", "沉帆")
	m := read(t, c, "welcome")
	read(t, c, "self")
	first := beginClass(t, h, 180, false)
	second := beginClass(t, h, 185, true)
	if h.online.Load() != 1 || h.training.Load() != 2 {
		t.Fatal("population included class")
	}
	before := h.commands.Load()
	for _, cmd := range []sim.Command{
		{Op: "join"}, {Op: "rename"}, {Op: "move", X: 1000}, {Op: "board", Item: 183}, {Op: "sell", Item: 7689, Value: 1},
		{Op: "offer", Target: m.ID}, {Op: "give", Target: m.ID, Value: 1000}, {Op: "chat", Target: m.ID}, {Op: "practice"},
	} {
		send(t, first, cmd)
		if err := nextClass(t, first, "error"); !strings.Contains(err.Text, "演练") {
			t.Fatal("unsupported order", cmd.Op, err.Text)
		}
	}
	send(t, first, sim.Command{Op: "fleet", Note: "外部队伍"})
	if team := nextClass(t, first, "fleet"); team.Code != "星槎救援队" || len(team.Members) != 3 {
		t.Fatal("changed team", team)
	}
	for i, room := range []*websocket.Conn{first, second} {
		send(t, room, sim.Command{Op: "systemReadings"})
		v := nextClass(t, room, "systemReadings")
		if v.Hull != 180+i*5 || len(v.Slots) != 5 || v.Slots[0].Unit != 7621 {
			t.Fatal("wrong devices", v)
		}
		send(t, room, map[string]any{"op": "ping", "ts": 139 + i})
		if x := nextClass(t, room, "pong"); x.TS != int64(139+i) || x.Online != 1 {
			t.Fatal("crossed connection", x)
		}
	}
	if h.commands.Load() != before {
		t.Fatal("class activity on live server")
	}
	send(t, c, map[string]any{"op": "ping", "ts": 288})
	if x := read(t, c, "pong"); x.Online != 1 || x.TS != 288 {
		t.Fatal("real pilot disconnected")
	}
	if err := h.storage.checkpoint(); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(filepath.Join(dir, "pilots.jsonl"))
	if err != nil || !bytes.Contains(raw, []byte(m.ID)) || bytes.Contains(raw, []byte("t000000000000000")) || bytes.Contains(raw, []byte("星槎学员")) {
		t.Fatal("class stored or lost live owner", err)
	}
	first.Close()
	limit := time.Now().Add(3 * time.Second)
	for h.training.Load() != 1 && time.Now().Before(limit) {
		time.Sleep(time.Millisecond)
	}
	if h.training.Load() != 1 || h.online.Load() != 1 {
		t.Fatal("course leak")
	}
	send(t, second, map[string]any{"op": "ping", "ts": 777})
	if nextClass(t, second, "pong").TS != 777 {
		t.Fatal("other class lost")
	}
}

func TestPracticeRoomLimit(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	var rooms []*websocket.Conn
	for i := 0; i < 6; i++ {
		rooms = append(rooms, beginClass(t, h, 180+i, i%2 == 1))
	}
	extra := testClassSocket(t, h, "/practice", sim.Command{Op: "practice", Mode: "s2", Item: 180})
	if x := nextClass(t, extra, "error"); x.Code != "practice" || !strings.Contains(x.Text, "席位") {
		t.Fatal("queue limit", x)
	}
	rooms[1].Close()
	limit := time.Now().Add(4 * time.Second)
	for h.training.Load() != 5 && time.Now().Before(limit) {
		time.Sleep(time.Millisecond)
	}
	if h.training.Load() != 5 {
		t.Fatal("slot not returned")
	}
	beginClass(t, h, 181, false)
	if h.training.Load() != 6 || h.online.Load() != 0 {
		t.Fatal("incorrect room count")
	}
	// Shutdown must also reclaim sessions with an open browser socket.
}

func TestPracticeFoundryIsolation(t *testing.T) {
	dir := t.TempDir()
	h := start(t, dir)
	defer h.stop(t)
	pristine := h.commands.Load()
	for _, entry := range []any{
		sim.Command{Op: "practice", Mode: "s2", Item: 151, Charge: 2},
		sim.Command{Op: "practice", Mode: "s2", Item: 155, Charge: 7687},
		map[string]any{"op": "practice", "mode": "s2", "item": 152, "token": "invalid"},
	} {
		rejected := testClassSocket(t, h, "/practice", entry)
		if nextClass(t, rejected, "error").Code != "practice" {
			t.Fatal("expected rejection")
		}
		rejected.Close()
	}
	rooms := make([]*websocket.Conn, 2)
	for i := range rooms {
		ws := testClassSocket(t, h, "/practice", sim.Command{Op: "practice", Mode: "s2", Item: 152, Value: i})
		rooms[i] = ws
		if !nextClass(t, ws, "welcome").Practice {
			t.Fatal("missing practice marker")
		}
		team := nextClass(t, ws, "fleet")
		if team.Code != "熔潮工程队" || len(team.Members) != 3 {
			t.Fatal(team.Code, len(team.Members))
		}
		status := nextClass(t, ws, "lesson")
		if status.Foundry == nil || status.Foundry.Range != 216000 || status.Foundry.Platform != i || status.Phase != []string{"core", "pack"}[i] {
			t.Fatal(status.Phase, status.Foundry)
		}
		send(t, ws, sim.Command{Op: "systemReadings"})
		board := nextClass(t, ws, "systemReadings")
		if board.Hull != []int{152, 144}[i] {
			t.Fatal("hull", board.Hull)
		}
		if i == 0 {
			send(t, ws, sim.Command{Op: "systemCycle", Origin: 2, Ref: int64(board.Revision), Slot: 0, Value: 7627, Pulse: 1})
			if lesson := nextClass(t, ws, "lesson"); lesson.Phase != "ore" || lesson.Foundry.Active[1] {
				t.Fatal(lesson.Phase)
			}
		}
		for _, op := range []string{"give", "workshop", "board", "offer", "transferOrbit", "sell", "rename"} {
			send(t, ws, sim.Command{Op: op, Item: 1, Value: 1})
			if msg := nextClass(t, ws, "error"); !strings.Contains(msg.Text, "演练") {
				t.Fatal("unexpected operation", op, msg.Text)
			}
		}
	}
	if h.training.Load() != 2 || h.online.Load() != 0 || h.commands.Load() != pristine || len(h.world.Snapshot()) != 0 {
		t.Fatal("practice has polluted live state")
	}
	for _, ws := range rooms {
		ws.Close()
	}
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) && h.training.Load() != 0 {
		time.Sleep(10 * time.Millisecond)
	}
	if h.training.Load() != 0 {
		t.Fatal("classroom leaked")
	}
}
