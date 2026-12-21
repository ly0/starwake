package transport

import (
	"encoding/binary"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/gorilla/websocket"

	"starwake/internal/sim"
)

var upgrader = websocket.Upgrader{
	// Keep the default same-origin check. Pool transient frame buffers.
	ReadBufferSize: 1024, WriteBufferSize: 4096, WriteBufferPool: &sync.Pool{},
	HandshakeTimeout: 5 * time.Second,
}

type request struct {
	Stamp       int64                 `json:"stamp,omitempty"`
	Muster      musterSettings        `json:"muster,omitempty"`
	Enrollment  *sim.EnrollmentChoice `json:"enrollment,omitempty"`
	ClientBuild int                   `json:"clientBuild,omitempty"`
	sim.Command
	Token    string `json:"token"`
	Name     string `json:"name"`
	Text     string `json:"text"`
	Overview string `json:"overview,omitempty"`
	TS       int64  `json:"ts"`
}

type peer struct {
	// Live roster connections only, all under server.fleets.mu.
	musterReady, quiet      bool
	nextInvite, nextRequest time.Time
	nextOffer               map[string]time.Time
	mailbox                 map[int64]*application
	server                  *Server
	pilot                   *account
	team                    string               // owned by server.fleets
	lastMark                time.Time            // owned by server.fleets
	support                 watchState           // owned by server.fleets
	seat                    int                  // assigned by the fleet, under fleets.mu
	invitations             map[*peer]invitation // sender's outstanding offers, under fleets.mu
	conn                    *websocket.Conn
	queue                   chan packet
	bundle                  bool
	stale                   chan struct{}
	once                    sync.Once
}

func encode(v any) []byte {
	msg, err := json.Marshal(v)
	if err != nil {
		panic(err)
	} // Only known JSON-compatible responses.
	return msg
}

func (p *peer) enqueue(payload []byte) { p.push(packet{data: payload}) }

func (p *peer) push(payload packet) {
	select {
	case p.queue <- payload:
	default:
		// Never block a simulation worker or close the socket in its thread.
		p.once.Do(func() { p.server.slow.Add(1); close(p.stale) })
	}
}

func (p *peer) write() {
	defer p.conn.Close()
	// Regular scene frames arrive at least once a second. Piggyback the
	// heartbeat timer check there, avoiding a ticker per session. Do not put
	// a shared shutdown channel in the select: its lock would serialize all
	// the socket writers. Closing a session signals only its private channel.
	nextPing := time.Now().Add(25 * time.Second)
	for {
		var message packet
		select {
		case <-p.stale:
			return
		case message = <-p.queue:
		}
		now := time.Now()
		p.conn.SetWriteDeadline(now.Add(8 * time.Second))
		kind := websocket.TextMessage
		if sim.IsStreamFrame(message.data) {
			kind = websocket.BinaryMessage
		}
		if err := p.transmit(kind, message); err != nil {
			return
		}
		if !now.Before(nextPing) {
			if err := p.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
			nextPing = now.Add(25 * time.Second)
		}
	}
}

// S2 and S3 insert the private self record before the common scene body.
// A pooled websocket writer copies each piece exactly once. Never modify
// the underlying frame which is shared by all pilots in the sector.
func (p *peer) transmit(kind int, m packet) error {
	if m.owner == nil {
		return p.conn.WriteMessage(kind, m.data)
	}
	out, err := p.conn.NextWriter(websocket.BinaryMessage)
	if err != nil {
		return err
	}
	var head [28]byte
	copy(head[:26], m.data)
	head[1] = 2
	if sim.IsPackedSelf(m.owner) {
		head[1] = 3
	}
	binary.LittleEndian.PutUint16(head[26:], uint16(len(m.owner)))
	if _, err = out.Write(head[:]); err == nil {
		if _, err = out.Write(m.owner); err == nil {
			_, err = out.Write(m.data[26:])
		}
	}
	if err != nil {
		return err
	}
	return out.Close()
}

func welcome(id, name string, online int64) map[string]any {
	return map[string]any{"type": "welcome", "id": id, "name": name, "online": online,
		"drives":        sim.FoldDrives(),
		"keelRadii":     sim.KeelRadii(),
		"flightBounds":  sim.FlightBounds(),
		"responseGuide": sim.ResponseGuide(),
		"features":      map[string]bool{"fleetSeat": true, "fleetAid": true, "fleetCalls": true, "overviewLinks": true, "squadVector": true, "fireBands": true, "offsetMove": true, "portbook": true, "passenger": true, "playerWrecks": true, "capsule": true, "wakes": true, "solidApproach": true, "trim": true, "inertia": true, "wing": true, "wingPlan": true, "pilotage": true, "gateCenter": true, "outerRange": true, "markSlip": true, "rangeSlip": true, "movingSweep": true, "relaySurvey": true, "rescue": true, "designs": true, "lightRun": true, "keel": true, "targeting": true, "lockBox": true, "guidedDrive": true, "mining": true, "berthing": true, "stores": true, "castoff": true, "gateFlight": true, "justice": true, "emitters": true, "safety": true, "privateMarks": true, "gateVeil": true, "gateRim": true, "policeWatch": true, "publicHulls": true, "equipment": true, "skillbooks": true, "studyPlans": true, "equipmentMarket": true, "stationQuotes": true, "partCompare": true, "industryPrints": true, "shipMarket": true, "fleetRegister": true, "enrollment": true, "workshop": true, "operations": true, "rally": true},
	}
}

func (s *Server) socket(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	select {
	case <-s.stop:
		s.mu.Unlock()
		http.Error(w, "closing", http.StatusServiceUnavailable)
		return
	default:
		s.workers.Add(1)
		s.mu.Unlock()
	}
	defer s.workers.Done()
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer conn.Close()
	conn.SetReadLimit(2048)
	conn.SetReadDeadline(time.Now().Add(8 * time.Second))
	var first request
	if conn.ReadJSON(&first) != nil {
		return
	}
	conn.SetWriteDeadline(time.Now().Add(8 * time.Second))
	reject := func(code, msg string) {
		conn.WriteJSON(map[string]string{"type": "error", "code": code, "text": msg})
	}
	// Training sessions never enter the account resolver, online map or
	// durable world. Equally, a practice request on /ws cannot create a pilot.
	if r.URL.Path == "/practice" {
		s.practice(conn, first, reject)
		return
	}
	if first.Op != "join" {
		return
	}
	name := strings.TrimSpace(first.Name)
	if first.Token == "" && name != "" && !validName(name) {
		reject("name", "呼号限 1–14 个文字、数字、空格、短横线或下划线")
		return
	}
	a, token := s.storage.resolve(first.Token, name)
	if a == nil {
		reject("token", "此身份凭证无效")
		return
	}
	p := &peer{server: s, pilot: a, conn: conn, bundle: first.Mode == "s2" || first.Mode == "s3", queue: make(chan packet, 16), stale: make(chan struct{})}
	if _, exists := s.clients.LoadOrStore(a.ID, p); exists {
		reject("online", "此星航员已在另一窗口上线")
		return
	}
	defer s.clients.Delete(a.ID)
	// A connection registered after the shutdown sweep must also exit.
	select {
	case <-s.stop:
		return
	default:
	}
	s.storage.sessions.RLock()
	if first.Enrollment != nil && first.Token == "" && len(a.State) == 0 {
		err = s.world.Enroll(a.ID, a.Name, *first.Enrollment, first.Mode, first.ClientBuild)
	} else {
		err = s.world.JoinClient(a.ID, a.Name, -1, a.State, first.Mode, first.ClientBuild)
	}
	if err == nil && first.Token == "" {
		s.storage.byHash.Store(a.Hash, a)
	}
	s.storage.sessions.RUnlock()
	if err != nil {
		reject("join", err.Error())
		return
	}
	count := s.online.Add(1)
	defer func() {
		s.storage.sessions.RLock()
		a.State = s.world.Leave(a.ID)
		s.storage.sessions.RUnlock()
		s.online.Add(-1)
	}()
	// Send welcome first, even if a tick already enqueued snapshots.
	hello := welcome(a.ID, a.Name, count)
	hello["token"] = token
	hello["features"].(map[string]bool)["muster"] = true
	err = conn.WriteJSON(hello)
	if err != nil {
		return
	}
	if first.Mode == "s3" && first.ClientBuild < 172 && first.Token != "" {
		// A predecessor can reconnect without loading the new JavaScript.
		// Motion and timing remain authoritative even on an older bridge.
		text := "已重新接入。刷新页面后按 B，打开舰船市场，可交易包装舰船或发布整装合同。"
		if first.ClientBuild >= 149 {
			text = "已重新接入。请刷新页面以显示新航程、正确读取深空航标，并在跃迁途中选择留在站外。"
		}
		if first.ClientBuild == 171 {
			text = "已重新接入。请刷新页面以显示支线星港的站体、进港航道和新尺寸。"
		}
		if first.ClientBuild == 170 {
			text = "已重新接入。请刷新页面，按 J 选择「作战行动」或按 Shift + Y。"
		}
		if first.ClientBuild == 168 {
			text = "已重新接入。请刷新页面以显示新版站体及坞口，按 Shift + F 打开采矿与压缩。"
		}
		if first.ClientBuild == 169 {
			text = "已重新接入。请刷新页面以显示新版站体。停靠后点击「坞口」查看本舰净空。"
		}
		if first.ClientBuild == 167 {
			text = "已重新接入。刷新页面后按 F 加入舰队，按 Shift + J 监看友舰或呼叫支援。"
		}
		if first.ClientBuild == 166 {
			text = "已重新接入。刷新页面后按 I，在舰船整备中巡览无畏舰。展厅里按 G 可预览会战热翼。"
		}
		if first.ClientBuild == 165 {
			text = "已重新接入。刷新页面后右键总览标签，可打开独立窗口并分享总览方案。"
		}
		if first.ClientBuild == 163 || first.ClientBuild == 164 {
			text = "已重新接入。刷新页面后按 Shift + A 管理舰载机，可在太空中跟随中队，查看弹药和返航进度。"
		}
		if first.ClientBuild == 161 || first.ClientBuild == 162 {
			text = "已重新接入。刷新页面后，出港按 Ctrl + D 查看装备射程，按住 Q 在空白处两次点击设定航点。"
		}
		if first.ClientBuild == 160 {
			text = "已重新接入。刷新页面后按 Shift + F，查看本舰特性、技能加成和舰队投送能力。"
		}
		if first.ClientBuild == 159 {
			text = "已重新接入。刷新页面后按 Shift + F 进入舰载系统，装填旗舰武器或配置集群微跳。"
		}
		if first.ClientBuild == 158 {
			text = "已重新接入。请刷新页面以查看旗舰系统及新版航区边界。"
		}
		if first.ClientBuild == 157 {
			text = "已重新接入。请刷新页面以载入新舰册、工业泊位及太空舱识别更新。"
		}
		if first.ClientBuild == 156 {
			text = "已重新接入。刷新页面后按 Alt + M 打开航迹簿，在「到港记录」查看本人的停靠和客运行程。"
		}
		if first.ClientBuild == 155 {
			text = "已重新接入。刷新页面后选中城塞可预览站外落点，也可在舰船整备中装配电子战设备。"
		}
		if first.ClientBuild == 154 {
			text = "已重新接入。刷新页面可查看舰体战损与系留维修进度。"
		}
		if first.ClientBuild == 148 {
			text = "已重新接入。刷新页面后按 G，打开军团建筑，查看城塞位置、权限和燃料。"
		}
		if first.ClientBuild == 147 {
			text = "已重新接入。刷新页面后按 Shift+O 选择 XL 城塞泊位，泰坦和超级航母可按 D 返航。"
		}
		if first.ClientBuild == 146 {
			text = "已重新接入。请刷新页面后按 I 查看新船坞、战列舰与旗舰。"
		}
		if first.ClientBuild == 145 {
			text = "已重新接入。刷新页面后按 Shift+X 查看探针装填、在外数量和回收状态。"
		}
		if first.ClientBuild == 144 {
			text = "已重新接入。刷新页面后按 Shift+X 查看抵达保护与虫洞交接倒计时。"
		}
		if first.ClientBuild == 143 {
			text = "已重新接入。刷新页面后按 Shift+L 打开航标库，可保存坐标、共享虫洞出口。"
		}
		if first.ClientBuild == 142 {
			text = "已重新接入。刷新页面后按 Shift+O 打开远港事务，管理建筑、机群、行星与克隆。"
		}
		if first.ClientBuild < 141 {
			text = "已重新接入。刷新页面后可在 B 交易舰船、技能书与装备蓝图。"
		}
		if first.ClientBuild < 140 {
			text = "已重新接入。刷新页面后可使用双件检视、航行轮盘和装备蓝图。"
		}
		if first.ClientBuild < 139 {
			text = "已重新接入。刷新页面后可使用槽位装配、技能书、装备市场、双件检视和航行轮盘。原有交战保护设置已保留。"
		}
		if err := conn.WriteJSON(map[string]string{"type": "notice", "text": text}); err != nil {
			return
		}
	}
	conn.SetReadDeadline(time.Now().Add(70 * time.Second))
	conn.SetPongHandler(func(string) error { return conn.SetReadDeadline(time.Now().Add(70 * time.Second)) })
	finished := make(chan struct{})
	go func() { p.write(); close(finished) }()
	if first.ClientBuild >= 325 {
		s.fleets.mu.Lock()
		p.musterReady = true
		s.fleets.mu.Unlock()
	}
	p.read()
	s.fleets.leave(p)
	p.once.Do(func() { close(p.stale) })
	<-finished
}

func validName(name string) bool {
	if name == "" || utf8.RuneCountInString(name) > 14 {
		return false
	}
	for _, r := range name {
		if !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune(" -_", r) {
			return false
		}
	}
	return true
}

func (p *peer) problem(text string) {
	p.enqueue(encode(map[string]string{"type": "error", "text": text}))
}

func (p *peer) read() {
	s, a := p.server, p.pilot
	var lastChat, lastPin, lastWing time.Time
	window := time.Now()
	n := 0
	details := 0
	for {
		var m request
		if p.conn.ReadJSON(&m) != nil {
			return
		}
		now := time.Now()
		if now.Sub(window) >= time.Second {
			window = now
			n, details = 0, 0
		}
		n++
		if n > 32 {
			return
		}
		if m.Op == "fleetServices" || m.Op == "bayUse" || m.Op == "systemCycle" && m.Command.UsesRoster() || m.Op == "bridgeRide" || m.Op == "commandJump" || m.Op == "systemClone" || m.Op == "compress" || m.Op == "brief" && (m.Mode == "survey" || m.Mode == "workshop") || m.Op == "workshop" {
			s.fleets.mu.Lock()
			if p.team != "" {
				for member := range s.fleets.teams[p.team] {
					m.Command.Party = append(m.Command.Party, member.pilot.ID)
				}
			}
			s.fleets.mu.Unlock()
		}
		switch m.Op {
		case "brief":
			details++
			if details <= 10 {
				if b := s.world.Details(a.ID, m.Command); len(b) > 0 {
					p.enqueue(b)
				}
			}
		case "ping":
			p.enqueue(encode(map[string]any{"type": "pong", "online": s.online.Load(), "ts": m.TS}))
		case "rename":
			name := strings.TrimSpace(m.Name)
			if !validName(name) {
				p.problem("呼号限 1–14 个文字、数字、空格、短横线或下划线")
				continue
			}
			s.storage.sessions.RLock()
			a.mu.Lock()
			a.Name = name
			s.world.Rename(a.ID, name)
			a.mu.Unlock()
			s.storage.sessions.RUnlock()
			p.enqueue(encode(map[string]string{"type": "renamed", "name": name}))
			s.fleets.refresh(p, true)
		case "fleet":
			s.fleets.change(p, m.Text)
		case "muster":
			if len(m.Target) > 64 || len(m.Mode) > 16 || len(m.Note) > 14*utf8.UTFMax {
				p.problem("无效的入队请求")
				continue
			}
			s.fleets.musterOrder(p, m, now)
			s.commands.Add(1)
		case "fleetSeat":
			s.fleets.moveSeat(p, m.Command, now)
			s.commands.Add(1)
		case "rally":
			s.fleets.rallyOrder(p, m.Command, now)
			s.commands.Add(1)
		case "fleetCall":
			s.fleets.callOrder(p, m.Command, now)
			s.commands.Add(1)
		case "fleetAid":
			s.fleets.supportOrder(p, m.Command, now)
			s.commands.Add(1)
		case "wing":
			if m.Mode == "offer" {
				if now.Sub(lastWing) < 750*time.Millisecond {
					p.problem("发送过于频繁")
					continue
				}
				lastWing = now
			}
			s.fleets.sail(p, m.Command, now)
			s.commands.Add(1)
		case "meet":
			if len(m.Target) > 64 || len(m.Note) > 96 || len(m.Mode) > 12 {
				p.problem("无效的会合请求")
				continue
			}
			if m.Mode == "offer" {
				if now.Sub(lastPin) < 750*time.Millisecond {
					p.problem("发送过于频繁")
					continue
				}
				lastPin = now
			}
			s.fleets.meet(p, m.Command, now)
			s.commands.Add(1)
		case "roster":
			s.fleets.refresh(p, false)
		case "chat", "broadcast", "team", "union", "coalition":
			if now.Sub(lastChat) < 750*time.Millisecond {
				p.problem("发送过于频繁")
				continue
			}
			lastChat = now
			if m.Op == "broadcast" {
				if m.Target == "" || len(m.Target) > 64 {
					p.problem("无效的目标")
					continue
				}
				sector, orbit := s.world.Position(a.ID)
				s.fleets.publish(p, encode(map[string]any{"type": "focus", "name": a.Name, "id": a.ID, "target": m.Target, "sector": sector, "orbit": orbit}))
				continue
			}
			text := strings.Join(strings.Fields(m.Text), " ")
			event := map[string]any{"type": m.Op, "id": a.ID, "name": a.Name}
			if m.Overview != "" {
				var valid bool
				if text, valid = overviewCaption(m.Overview); !valid {
					p.problem("总览方案无效，请重新分享")
					continue
				}
				event["overview"] = m.Overview
			} else if text == "" || utf8.RuneCountInString(text) > 160 {
				p.problem("每条通讯限 1–160 个字")
				continue
			}
			event["text"] = text
			if m.Op == "team" {
				s.fleets.publish(p, encode(event))
				continue
			}
			ids, realm := s.world.ChatRoom(a.ID, m.Op)
			if m.Op == "chat" && realm >= sim.SectorCount {
				event["realm"] = realm
			}
			payload := encode(event)
			if m.Op == "union" && len(ids) == 0 {
				p.problem("请先加入军团")
			}
			if m.Op == "coalition" && len(ids) == 0 {
				p.problem("仅限正式联盟成员")
			}
			for _, id := range ids {
				s.send(id, payload)
			}
		case "join":
			p.problem("星航员已上线")
		default:
			// Rename carries a 24-code-point display name in Target.
			// Other operations address IDs and keep their smaller limit.
			limit := 64
			if m.Op == "bookmark" && m.Mode == "rename" {
				limit = 24 * utf8.UTFMax
			}
			if len(m.Target) > limit || len(m.Op) > 24 || len(m.Mode) > 32 || len(m.Note) > 960 {
				return
			}
			if m.Op == "explore" || m.Op == "operations" {
				s.fleets.mu.Lock()
				for peer := range s.fleets.teams[p.team] {
					m.Command.Party = append(m.Command.Party, peer.pilot.ID)
				}
				s.fleets.mu.Unlock()
			}
			if reply := s.world.Command(a.ID, m.Command); len(reply) > 0 {
				p.enqueue(reply)
			}
			if m.Op == "contact" && (m.Mode == "mute" || m.Mode == "unmute") {
				s.fleets.contactChanged(p, now)
			}
			s.commands.Add(1)
		}
	}
}
