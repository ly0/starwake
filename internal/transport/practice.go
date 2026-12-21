package transport

import (
	"bytes"
	"time"

	"github.com/gorilla/websocket"
	"starwake/internal/sim"
)

// practice runs on a private server without a profile store or a saver.
// Only this connection's pilot can issue input. The course controls
// the other ships and settles requests through the private world.
type exercise interface {
	World() *sim.World
	Evaluate()
	Lesson() sim.Lesson
}

type classroom struct {
	server    *Server
	course    exercise
	industry  bool
	convoy    bool
	lastOffer time.Time
	crew      []*peer
	ids       []string
	last      []byte
}

func (s *Server) practice(conn *websocket.Conn, first request, reject func(string, string)) {
	if first.Op != "practice" || first.Mode != "s2" || first.Token != "" || first.Name != "" || first.Enrollment != nil || first.Value < 0 || first.Value > 1 {
		reject("practice", "演练入口无效，请重新选择舰船")
		return
	}
	defer s.training.Add(-1)
	if s.training.Add(1) > 6 {
		reject("practice", "本机六个演练席位均在使用，请稍后再试")
		return
	}
	var lesson exercise
	var err error
	industry := first.Item >= 150 && first.Item <= 155
	name := "星槎救援队"
	convoy := first.Note == "wing" && first.Item == 0 && first.Value == 0 && first.Charge == 0
	if convoy {
		lesson, err = sim.NewWingSchool()
		name = "星原试航队"
	} else if industry {
		lesson, err = sim.NewFoundry(first.Item, first.Value == 1, first.Charge)
		name = "熔潮工程队"
	} else {
		lesson, err = sim.NewClinic(first.Item, first.Value == 1)
	}
	if err != nil {
		reject("practice", err.Error())
		return
	}
	room := &classroom{server: &Server{world: lesson.World()}, course: lesson, industry: industry, convoy: convoy, crew: make([]*peer, len(lesson.Lesson().Crew))}
	for i, x := range lesson.Lesson().Crew {
		room.ids = append(room.ids, x.ID)
		room.crew[i] = &peer{server: room.server, pilot: &account{profile: profile{ID: x.ID, Name: x.Name}}, queue: make(chan packet, 64), stale: make(chan struct{})}
	}
	student := room.crew[0]
	student.conn = conn
	hello := welcome(student.pilot.ID, student.pilot.Name, 1)
	hello["practice"] = true
	delete(hello["features"].(map[string]bool), "fleetCalls")
	if conn.WriteJSON(hello) != nil {
		return
	}
	conn.SetReadDeadline(time.Now().Add(70 * time.Second))
	conn.SetPongHandler(func(string) error { return conn.SetReadDeadline(time.Now().Add(70 * time.Second)) })
	writeDone := make(chan struct{})
	go func() { student.write(); close(writeDone) }()
	incoming := make(chan request, 32)
	quit := make(chan struct{})
	go func() {
		defer close(incoming)
		for {
			var m request
			if err := conn.ReadJSON(&m); err != nil {
				return
			}
			select {
			case incoming <- m:
			case <-quit:
				return
			}
		}
	}()
	defer func() {
		close(quit)
		student.once.Do(func() { close(student.stale) })
		<-writeDone
		// Writer shutdown closed the connection, so the reader must exit too.
		for range incoming {
		}
	}()
	room.server.fleets.mu.Lock()
	// Seat the simulated crew first, so the student receives one full roster.
	for _, q := range room.crew[1:] {
		room.server.fleets.assign(q, name)
	}
	room.server.fleets.assign(student, name)
	room.server.fleets.mu.Unlock()
	ticker := time.NewTicker(sim.TickMS * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(12 * time.Minute)
	defer deadline.Stop()
	window := time.Now()
	n, briefs := 0, 0
	room.update(window)
	for {
		select {
		case <-s.stop:
			return
		case <-student.stale:
			return
		case <-deadline.C:
			return
		case t := <-ticker.C:
			room.server.world.Tick(func(id string, data []byte) {
				if id == student.pilot.ID {
					student.enqueue(data)
				}
			})
			room.update(t)
		case req, ok := <-incoming:
			if !ok {
				return
			}
			now := time.Now()
			if now.Sub(window) >= time.Second {
				n, briefs = 0, 0
				window = now
			}
			n++
			if n > 32 || len(req.Target) > 64 || len(req.Note) > 128 || len(req.Mode) > 32 || len(req.Op) > 32 {
				return
			}
			if req.Op == "brief" {
				briefs++
				if briefs > 10 {
					continue
				}
			}
			room.order(req, now)
			if req.Op == "systemCycle" || req.Op == "compress" && room.industry {
				room.update(now)
			}
		}
	}
}

func (r *classroom) order(m request, now time.Time) {
	p := r.crew[0]
	id := p.pilot.ID
	c := m.Command
	if c.UsesRoster() {
		c.Party = r.ids
	}
	if r.convoy {
		switch c.Op {
		case "wing":
			r.wingOrder(c, now)
			return
		case "ping", "brief", "roster", "fleet", "stop":
		default:
			p.problem("试航演练中按 F 打开编队折航，可调整阵型或停船")
			return
		}
	}
	var response []byte
	switch c.Op {
	case "ping":
		response = encode(map[string]any{"type": "pong", "online": 1, "ts": m.TS})
	case "brief":
		// This is the cockpit's normal read-only briefing, including the
		// training ship's fitting and the real equipment configuration page.
		response = r.server.world.Details(id, c)
	case "fleetAid":
		if !r.industry {
			r.server.fleets.supportOrder(p, c, now)
		}
	case "compress":
		if !r.industry {
			p.problem("救援演练未开放矿物加工")
			return
		}
		response = r.server.world.Command(id, c)
	case "fleet", "roster":
		r.server.fleets.refresh(p, false)
	case "systemCycle", "systemReadings", "fleetServices", "aidCheck", "fireBands", "lock", "unlock", "stop":
		response = r.server.world.Command(id, c)
	default:
		if r.industry {
			p.problem("本次演练开放舰队、货舱查看和矿物压缩")
		} else {
			p.problem("演练中仅开放目标锁定、监看与支援设备")
		}
	}
	if len(response) > 0 {
		p.enqueue(response)
	}
}

func (r *classroom) update(now time.Time) {
	if r.convoy {
		r.wingStep(now)
	}
	r.course.Evaluate()
	lesson := r.course.Lesson()
	var wanted [sim.FleetLimit]string
	if lesson.Phase == "rescue" {
		for _, v := range lesson.Tasks {
			if !v.Done {
				wanted[v.Seat] = v.Channel
			}
		}
	}
	// The combat and fleet controllers are called sequentially between
	// flight ticks. Nothing outside this session can address these peers.
	for i := 1; i < len(r.crew); i++ {
		q := r.crew[i]
		f := &r.server.fleets
		if a := q.support.call; a != nil && a.kind != wanted[i] {
			f.supportOrder(q, sim.Command{Op: "fleetAid", Mode: "clear", Ref: a.ref, Note: q.team}, now)
		}
		if wanted[i] != "" && q.support.call == nil && now.Sub(q.support.lastCall) >= 1500*time.Millisecond {
			f.supportOrder(q, sim.Command{Op: "fleetAid", Mode: wanted[i], Note: q.team}, now)
		}
	}
	r.server.fleets.transmitSupport(now)
	for _, q := range r.crew[1:] {
		for len(q.queue) > 0 {
			<-q.queue
		}
	}
	if raw := encode(lesson); !bytes.Equal(r.last, raw) {
		r.last = raw
		r.crew[0].enqueue(raw)
	}
}
