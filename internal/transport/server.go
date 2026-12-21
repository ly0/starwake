// Package transport serves a shared world and a browser client. Simulation
// workers publish immutable snapshots to a bounded queue for each player.
package transport

import (
	"encoding/json"
	"log"
	"net/http"
	"runtime/metrics"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"starwake/internal/sim"
)

type Server struct {
	world   *sim.World
	storage profiles
	fleets  fleets
	clients sync.Map // id -> *peer
	web     string

	stop       chan struct{}
	mu         sync.Mutex
	workers    sync.WaitGroup
	online     atomic.Int64
	training   atomic.Int64
	ticks      atomic.Int64
	late       atomic.Int64
	maxTick    atomic.Int64
	lastTick   atomic.Int64
	physics    atomic.Int64
	dispatch   atomic.Int64
	saveTime   atomic.Int64
	slow       atomic.Int64
	commands   atomic.Int64
	saves      atomic.Int64
	saveErrors atomic.Int64
	saveEpoch  atomic.Uint64
	timing     clockStats
}

// New starts the simulation. The data directory should be private to one server.
func New(data, web string) (*Server, error) {
	s := &Server{web: web, stop: make(chan struct{})}
	if err := s.storage.open(data); err != nil {
		s.storage.release()
		return nil, err
	}
	s.world = sim.New()
	if err := s.world.Restore(s.storage.shared, s.storage.names); err != nil {
		s.storage.release()
		return nil, err
	}
	s.storage.names = nil
	s.storage.shared = nil
	s.storage.freeze = func() worldImage { return s.world.Capture() }
	s.workers.Add(2)
	go s.run()
	go s.savePeriodically()
	return s, nil
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /ws", s.socket)
	mux.HandleFunc("GET /practice", s.socket)
	mux.HandleFunc("GET /catalog.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(sim.Catalog())
	})
	mux.HandleFunc("GET /territory.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(sim.TerritoryData())
	})
	mux.HandleFunc("GET /enrollment.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(sim.Enrollment())
	})
	mux.HandleFunc("GET /galaxy.json", serveGalaxy)
	static := http.FileServer(http.Dir(s.web))
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "/.") || (r.URL.Path != "/" && strings.HasSuffix(r.URL.Path, "/")) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		static.ServeHTTP(w, r)
	})
	return mux
}

func (s *Server) savePeriodically() {
	defer s.workers.Done()
	timer := time.NewTicker(30 * time.Second)
	defer timer.Stop()
	for {
		select {
		case <-s.stop:
			return
		case <-timer.C:
			start := time.Now()
			s.saveEpoch.Add(1)
			if err := s.storage.checkpoint(); err != nil {
				log.Printf("profile checkpoint: %v", err)
				s.saveErrors.Add(1)
			} else {
				s.saves.Add(1)
				s.saveTime.Store(time.Since(start).Milliseconds())
			}
			s.saveEpoch.Add(1)
		}
	}
}

// Close drains hijacked WebSockets before the last checkpoint. net/http's
// Shutdown alone would not wait for these handlers.
func (s *Server) Close() error {
	s.mu.Lock()
	close(s.stop)
	s.mu.Unlock()
	s.clients.Range(func(_, value any) bool {
		p := value.(*peer)
		p.once.Do(func() { close(p.stale) })
		return true
	})
	s.workers.Wait()
	defer s.storage.release()
	return s.storage.checkpoint()
}

// Physics always steps at 5 Hz. At higher populations decimate only recurring
// scene/self snapshots. The simulator staggers them across sectors.
func (s *Server) every() int {
	if s.online.Load() > 3000 {
		return 2
	}
	return 1
}

func (s *Server) run() {
	defer s.workers.Done()
	const period = sim.TickMS * time.Millisecond
	out := newDispatcher(s)
	timer := time.NewTicker(period)
	defer timer.Stop()
	for {
		select {
		case <-s.stop:
			return
		case scheduled := <-timer.C:
			epoch := s.saveEpoch.Load()
			begin := time.Now()
			s.world.StepBatched(&out.sinks, s.every())
			done := time.Now()
			out.deliver()
			s.fleets.departures(time.Now())
			s.fleets.transmitCalls(time.Now())
			if s.ticks.Load()%5 == 0 {
				s.fleets.expireMuster(time.Now())
			}
			if s.ticks.Load()%2 == 0 {
				s.fleets.transmitSupport(time.Now())
			}
			end := time.Now()
			s.timing.observe(s.ticks.Load()+1, scheduled, begin, done, end, epoch&1 != 0 || s.saveEpoch.Load() != epoch)
			s.physics.Store(done.Sub(begin).Microseconds())
			s.dispatch.Store(end.Sub(done).Microseconds())
			duration := end.Sub(begin)
			if duration > period {
				s.late.Add(1)
			}
			if us := duration.Microseconds(); us > s.maxTick.Load() {
				s.maxTick.Store(us)
			}
			s.ticks.Add(1)
			s.lastTick.Store(duration.Microseconds())
		}
	}
}

func (s *Server) send(id string, message []byte) {
	if c, ok := s.clients.Load(id); ok {
		c.(*peer).enqueue(message)
	}
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	m := []metrics.Sample{{Name: "/gc/heap/live:bytes"}, {Name: "/gc/cycles/total:gc-cycles"}, {Name: "/cpu/classes/gc/total:cpu-seconds"}}
	metrics.Read(m)
	json.NewEncoder(w).Encode(map[string]any{
		"gcCycles": m[1].Value.Uint64(), "liveMiB": m[0].Value.Uint64() >> 20, "gcMs": int64(m[2].Value.Float64() * 1000),
		"physicsMs": float64(s.physics.Load()) / 1000, "dispatchMs": float64(s.dispatch.Load()) / 1000,
		"stepMs": float64(s.lastTick.Load()) / 1000, "saveMs": s.saveTime.Load(), "capture": s.world.CaptureTimes(),
		"timing": s.timing.snapshot(), "service": "starwake", "online": s.online.Load(),
		"ticks": s.ticks.Load(), "tickMs": sim.TickMS, "snapshotEvery": s.every(),
		"slowConsumers": s.slow.Load(), "overruns": s.late.Load(),
		"maxTickMs": float64(s.maxTick.Load()) / 1000,
		"commands":  s.commands.Load(), "checkpoints": s.saves.Load(), "saveErrors": s.saveErrors.Load(),
	})
}
