package transport

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// A running cockpit keeps its original script across a server restart.
// Only an old, returning browser gets a refresh tip. The same pilot must
// resume without a page reload or a second login in all cases.
func TestEquipmentBridgeRejoin(t *testing.T) {
	for _, tc := range []struct {
		name  string
		build int
		tip   string
	}{
		{"legacy", 138, "技能书"},
		{"previous", 139, "双件检视"},
		{"earlier", 140, "装备蓝图"},
		{"blueprints", 141, "舰船市场"},
		{"market", 142, "远港事务"},
		{"harbours", 143, "航标库"},
		{"consulate", 144, "抵达保护"},
		{"passage", 145, "探针装填"},
		{"compass", 146, "战列舰"},
		{"marina", 147, "泊位"},
		{"lantern", 148, "军团建筑"},
		{"shipyard", 149, "深空航标"},
		{"arrival", 153, "留在站外"},
		{"course", 154, "系留维修"},
		{"landing", 155, "电子战"},
		{"port history", 156, "到港记录"},
		{"industrial ports", 157, "新舰册"},
		{"fleet", 158, "旗舰系统"},
		{"systems", 159, "旗舰武器"},
		{"batteries", 160, "本舰特性"},
		{"traits and yards", 161, "装备射程"},
		{"yards", 162, "装备射程"},
		{"targeting", 163, "舰载机"},
		{"titans", 164, "Shift + A"},
		{"flight deck", 165, "独立窗口"},
		{"overview", 166, "会战热翼"},
		{"siege", 167, "Shift + J"},
		{"triage", 168, "新版站体及坞口，按 Shift + F"},
		{"foundry", 169, "坞口"},
		{"terminal", 170, "作战行动"},
		{"operations", 171, "支线星港"},
		{"current", 172, ""},
		{"newer", 173, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			h := start(t, dir)
			first := h.dial(t, "", "墨痕")
			who := read(t, first, "welcome")
			if who.ID == "" || who.Token == "" {
				t.Fatal("missing pilot")
			}
			h.stop(t)
			next := start(t, dir)
			defer next.stop(t)
			c, _, err := websocket.DefaultDialer.Dial(next.ws, nil)
			if err != nil {
				t.Fatal(err)
			}
			defer c.Close()
			send(t, c, map[string]any{"op": "join", "mode": "s3", "clientBuild": tc.build, "token": who.Token})
			if re := read(t, c, "welcome"); re.ID != who.ID || re.Name != who.Name || re.Online != 1 {
				t.Fatal("returning pilot changed")
			}
			c.SetReadDeadline(time.Now().Add(7 * time.Second))
			got := 0
			for {
				kind, data, err := c.ReadMessage()
				if err != nil {
					t.Fatal(err)
				}
				if kind == websocket.BinaryMessage {
					break
				}
				var event message
				if json.Unmarshal(data, &event) != nil || event.Type == "error" {
					t.Fatal("invalid snapshot")
				}
				if event.Type == "notice" && strings.Contains(event.Text, "刷新页面") {
					got++
					if tc.tip == "" || !strings.Contains(event.Text, tc.tip) || (tc.build < 140) != strings.Contains(event.Text, "航行轮盘") {
						t.Fatal("wrong update notice")
					}
				}
			}
			if (got == 1) != (tc.tip != "") || got > 1 {
				t.Fatalf("received %d update notices", got)
			}
		})
	}
}
