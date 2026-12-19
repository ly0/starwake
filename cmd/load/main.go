// Command load exercises a local disposable Starwake server over real WebSockets.
// It accepts loopback ports only. Every session creates a new persistent pilot.
package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
	"starwake/internal/transport"
)

type health struct {
	Timing                                                                                           transport.StepStats
	GCCycles, LiveMiB, GCMs, SaveMs                                                                  int64
	StepMs, PhysicsMs, DispatchMs                                                                    float64
	Capture                                                                                          struct{ ProfilesMs, LedgerMs, EncodeMs int64 }
	Service                                                                                          string
	Online, Ticks, TickMs, SnapshotEvery, Overruns, SlowConsumers, Commands, Checkpoints, SaveErrors int64
	MaxTickMs                                                                                        float64
}

var inspector = &http.Client{
	Timeout:       10 * time.Second,
	Transport:     &http.Transport{Proxy: nil},
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

func inspect(address string) health {
	resp, err := inspector.Get("http://" + address + "/health")
	if err != nil {
		log.Fatal(err)
	}
	defer resp.Body.Close()
	var h health
	if err := json.NewDecoder(resp.Body).Decode(&h); err != nil || h.Service != "starwake" {
		log.Fatalf("Expected Starwake at %s", address)
	}
	return h
}

type counter = atomic.Int64

type distribution [10001]counter
type state struct {
	online, joined, failed, disconnected        counter
	firstScene, firstSelf, firstPong, errors    counter
	profiles, training, orders, filled, queries counter
	age, gap                                    distribution
	steady                                      atomic.Bool
	scenes, selves, received, sent              counter
	scopeBytes, sceneBytes, ownerBytes          counter
	latency                                     distribution // RTT in ms, final bucket also counts larger samples
}

func (s *state) failure(err error) {
	if s.failed.Add(1) < 5 {
		log.Print(err)
	}
}

type config struct {
	addresses []string
	pipe      *listener
	source    int
	interval  time.Duration
	workload  string
	stream    bool
	bundle    bool
	packed    bool
}

var (
	sceneType = []byte(`"type":"scene"`)
	selfType  = []byte(`"type":"self"`)
	pongType  = []byte(`"type":"pong"`)
	errorType = []byte(`"type":"error"`)
	moves     = [][]byte{
		[]byte(`{"op":"move","x":-8,"y":10}`),
		[]byte(`{"op":"mine","target":"a1"}`),
		[]byte(`{"op":"attack","target":"p1"}`),
		[]byte(`{"op":"move","x":12,"y":-6}`),
		[]byte(`{"op":"orbit","target":"port"}`),
	}
)

func (c *config) connect(ctx context.Context, index int) (*websocket.Conn, string, error) {
	d := websocket.Dialer{ReadBufferSize: 1024, WriteBufferSize: 256, HandshakeTimeout: 10 * time.Second}
	if c.pipe != nil {
		d.NetDialContext = c.pipe.dial
	} else if c.source > 0 {
		d.NetDialContext = localDialer(c.source + index/len(c.addresses)).DialContext
	}
	address := c.addresses[index%len(c.addresses)]
	conn, resp, err := d.DialContext(ctx, "ws://"+address+"/ws", nil)
	if err != nil {
		if resp != nil {
			resp.Body.Close()
		}
		return nil, "", err
	}
	conn.SetReadDeadline(time.Now().Add(10 * time.Second))
	join := []byte(`{"op":"join"}`)
	if c.packed {
		join = []byte(`{"op":"join","mode":"s3"}`)
	} else if c.bundle {
		join = []byte(`{"op":"join","mode":"s2"}`)
	} else if c.stream {
		join = []byte(`{"op":"join","mode":"s1"}`)
	}
	if err = conn.WriteMessage(websocket.TextMessage, join); err == nil {
		var hello struct{ Type, Text, ID string }
		if err = conn.ReadJSON(&hello); err == nil {
			if hello.Type == "welcome" && hello.ID != "" {
				conn.SetReadDeadline(time.Time{})
				return conn, hello.ID, nil
			}
			err = fmt.Errorf("expected welcome: %q %q", hello.Type, hello.Text)
		}
	}
	conn.Close()
	return nil, "", err
}

// The first P3 string is the immutable pilot ID. Check it before
// attributing any private update to this socket, even during ramp.
func privateID(b []byte, span int64, id string) bool {
	if len(b) < 4 || b[0] != 'P' || b[1] != 3 || b[2]&192 != 0 {
		return false
	}
	n, k := binary.Uvarint(b[3:])
	i := 3 + k
	return k > 0 && n == uint64(len(id)) && int64(i+len(id)) <= span && i+len(id) <= len(b) && string(b[i:i+len(id)]) == id
}
func (s *state) reader(conn *websocket.Conn, owner string, stream, bundle, packed bool) {
	var previous uint64
	var dictionary uint32
	version := byte(1)
	if bundle {
		version = 2
		if packed {
			version = 3
		}
	}
	var last int64
	var seenScene, seenSelf, seenPong, seenProfile bool
	buf := make([]byte, 160)
	for {
		kind, reader, err := conn.NextReader()
		if err != nil {
			return
		}
		n, err := io.ReadFull(reader, buf)
		total := int64(n)
		if err == nil {
			rest, err := io.Copy(io.Discard, reader)
			if err != nil {
				return
			}
			total += rest
		} else if err != io.ErrUnexpectedEOF && err != io.EOF {
			return
		}
		measured := s.steady.Load()
		if measured {
			s.received.Add(total)
		}
		data := buf[:n]
		switch {
		case bytes.HasPrefix(data, []byte(`{"type":"scope"`)):
			if !stream {
				s.errors.Add(1)
				return
			}
			start := len(`{"type":"scope","v":`)
			end := bytes.IndexByte(data[start:], ',')
			if end <= 0 {
				s.errors.Add(1)
				return
			}
			ver, err := strconv.ParseUint(string(data[start:start+end]), 10, 32)
			if err != nil || ver == 0 {
				s.errors.Add(1)
				return
			}
			dictionary = uint32(ver)
			if measured {
				s.scopeBytes.Add(total)
			}
		case kind == websocket.BinaryMessage || bytes.Contains(data, sceneType):
			if stream && (kind != websocket.BinaryMessage || len(data) < 26 || data[0] != 'S' || data[1] != version || dictionary == 0 || binary.LittleEndian.Uint32(data[2:]) != dictionary) {
				s.errors.Add(1)
				return
			}
			if stream {
				frame := binary.LittleEndian.Uint64(data[10:])
				if frame <= previous {
					s.errors.Add(1)
					return
				}
				previous = frame
			}
			if measured {
				s.sceneBytes.Add(total)
			}
			if bundle {
				validSelf := len(data) >= 43 && ((packed && data[28] == 'P' && data[29] == 3) || (!packed && bytes.HasPrefix(data[28:], []byte(`{"type":"self"`))))
				if !validSelf {
					s.errors.Add(1)
					return
				}
				span := int64(binary.LittleEndian.Uint16(data[26:]))
				if span+28 >= total || span < 15 || packed && !privateID(data[28:], span, owner) {
					s.errors.Add(1)
					return
				}
				if measured {
					s.ownerBytes.Add(span)
				}
				if measured {
					if !seenSelf {
						seenSelf = true
						s.firstSelf.Add(1)
					}
					s.selves.Add(1)
				}
			}
			if measured && !seenScene {
				seenScene = true
				s.firstScene.Add(1)
			}
			if measured {
				s.scenes.Add(1)
				if stream {
					now := time.Now().UnixMilli()
					sample := int64(binary.LittleEndian.Uint64(data[18:]))
					s.age[min(max(now-sample, 0), 10000)].Add(1)
					if last > 0 {
						s.gap[min(max(now-last, 0), 10000)].Add(1)
					}
					last = now
				}
			}
		case bytes.Contains(data, selfType):
			if measured && !seenSelf {
				seenSelf = true
				s.firstSelf.Add(1)
			}
			if measured {
				s.selves.Add(1)
			}
		case bytes.Contains(data, pongType):
			if measured {
				var p struct{ TS int64 }
				if json.Unmarshal(data, &p) == nil && p.TS > 0 {
					if !seenPong {
						seenPong = true
						s.firstPong.Add(1)
					}
					ms := time.Now().UnixMilli() - p.TS
					s.latency[min(max(ms, 0), 10000)].Add(1)
				}
			}
		case bytes.Contains(data, errorType):
			s.errors.Add(1)
		default:
			s.acknowledge(data, &seenProfile)
		}
	}
}

func (s *state) client(ctx context.Context, c config, index int, ready *sync.WaitGroup) {
	conn, owner, err := c.connect(ctx, index)
	if err != nil {
		s.failure(err)
		ready.Done()
		return
	}
	defer conn.Close()
	s.online.Add(1)
	s.joined.Add(1)
	ready.Done()
	ended := make(chan struct{})
	go func() { s.reader(conn, owner, c.stream, c.bundle, c.packed); close(ended) }()
	ticker := time.NewTicker(c.interval)
	defer ticker.Stop()
	defer func() {
		s.online.Add(-1)
		if ctx.Err() == nil {
			s.disconnected.Add(1)
		}
		conn.Close()
		<-ended
	}()
	if c.workload == "career" {
		conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
		if writeCareer(conn) != nil {
			return
		}
	}
	for action := index; ; action++ {
		select {
		case <-ctx.Done():
			return
		case <-ended:
			return
		case <-ticker.C:
			conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			start := time.Now().UnixMilli()
			m := moves[action%len(moves)]
			var extra []byte
			if c.workload == "career" {
				m, extra = careerCommand(index, action-index)
			}
			err := conn.WriteMessage(websocket.TextMessage, m)
			if len(extra) > 0 && err == nil {
				err = conn.WriteMessage(websocket.TextMessage, extra)
				if s.steady.Load() {
					s.queries.Add(1)
				}
			}
			if err != nil {
				return
			}
			if s.steady.Load() {
				s.sent.Add(1)
			}
			if conn.WriteJSON(struct {
				Op string `json:"op"`
				TS int64  `json:"ts"`
			}{"ping", start}) != nil {
				return
			}
		}
	}
}

func (d *distribution) report(label string) {
	var samples int64
	for i := range d {
		samples += d[i].Load()
	}
	quantile := func(p int64) int {
		if samples == 0 {
			return -1
		}
		var n int64
		for i := range d {
			n += d[i].Load()
			if n*100 >= samples*p {
				return i
			}
		}
		return -1
	}
	log.Printf("%s samples=%d p50=%dms p95=%dms p99=%dms max=%dms", label, samples, quantile(50), quantile(95), quantile(99), quantile(100))
}

func main() {
	if !run() {
		os.Exit(1)
	}
}

func run() bool {
	inProcess := flag.Bool("pipe", false, "use an isolated in-process Starwake server and WebSockets over net.Pipe")
	ports := flag.String("ports", "18787", "comma-separated listener ports of an empty, disposable server on 127.0.0.1")
	n := flag.Int("n", 100, "number of simultaneous pilots")
	rate := flag.Int("rate", 1000, "target joins/s")
	duration := flag.Duration("hold", 20*time.Second, "measurement period after ramp")
	var c config
	flag.DurationVar(&c.interval, "interval", 5*time.Second, "send one flight command and one ping each interval")
	flag.IntVar(&c.source, "source", 0, "first explicit client port (macOS, shared between listeners); 0 uses OS defaults")
	flag.StringVar(&c.workload, "workload", "flight", "flight or career (market, research, surveying, patrols, atlas and contacts), optionally with -s1, -s2 or -s3")
	flag.Parse()
	c.packed = strings.HasSuffix(c.workload, "-s3")
	c.bundle = c.packed || strings.HasSuffix(c.workload, "-s2")
	c.stream = c.bundle || strings.HasSuffix(c.workload, "-s1")
	if c.stream {
		c.workload = c.workload[:len(c.workload)-3]
	}
	if c.workload != "career" && c.workload != "flight" {
		log.Fatal("invalid workload")
	}
	log.Printf("workload=%s compact=%t bundled=%t packed=%t", c.workload, c.stream, c.bundle, c.packed)
	if *n <= 0 || *n > 100000 || *rate <= 0 || *rate > 10000 || c.interval < time.Second || *duration < time.Second {
		log.Fatal("unsupported limits")
	}
	if *inProcess {
		var closeServer func()
		c.pipe, closeServer = startPipe()
		defer closeServer()
		log.Print("IN-PROCESS NET.PIPE - excludes TCP, TLS and network devices")
	}
	for _, v := range strings.Split(*ports, ",") {
		port, err := strconv.Atoi(v)
		if err != nil || port < 1024 || port > 65535 {
			log.Fatal("invalid port")
		}
		addr := net.JoinHostPort("127.0.0.1", v)
		if h := inspect(addr); h.Online != 0 {
			log.Fatal("use an empty test server")
		}
		c.addresses = append(c.addresses, addr)
	}
	if c.source != 0 && (c.source < 1024 || c.source+(*n-1)/len(c.addresses) > 65535) {
		log.Fatal("invalid source port range")
	}
	s := new(state)
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	go func() {
		t := time.NewTicker(5 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				if s.steady.Load() {
					st := inspect(c.addresses[0])
					log.Printf("online=%d tick=%d late=%d step=%.1fms (sim/dispatch %.1f/%.1fms) peak=%.1fms gc=%d gcCPU=%dms live=%dMiB save=%dms capture=%+v", st.Online, st.Ticks, st.Overruns, st.StepMs, st.PhysicsMs, st.DispatchMs, st.MaxTickMs, st.GCCycles, st.GCMs, st.LiveMiB, st.SaveMs, st.Capture)
				} else {
					log.Printf("online=%d failed=%d disconnected=%d", s.online.Load(), s.failed.Load(), s.disconnected.Load())
				}
			}
		}
	}()
	var ready, clients sync.WaitGroup
	begin := time.Now()
	for index := 0; index < *n && ctx.Err() == nil; index++ {
		// Time-based pacing avoids a giant burst from a slow ticker.
		if wait := time.Until(begin.Add(time.Second * time.Duration(index) / time.Duration(*rate))); wait > 0 {
			time.Sleep(wait)
		}
		clients.Add(1)
		ready.Add(1)
		go func() { defer clients.Done(); s.client(ctx, c, index, &ready) }()
	}
	ready.Wait()
	if ctx.Err() != nil {
		return false
	}
	h0 := inspect(c.addresses[0])
	log.Printf("ramp=%s joined=%d online=%d failed=%d server=%+v", time.Since(begin), s.joined.Load(), s.online.Load(), s.failed.Load(), h0)
	start := time.Now()
	s.steady.Store(true)
	select {
	case <-ctx.Done():
		return false
	case <-time.After(*duration):
	}
	s.steady.Store(false)
	seconds := time.Since(start).Seconds()
	h1 := inspect(c.addresses[0])
	log.Printf("hold=%.3fs online=%d unique scene/self=%d/%d disconnected=%d errors=%d server=%+v", seconds, s.online.Load(), s.firstScene.Load(), s.firstSelf.Load(), s.disconnected.Load(), s.errors.Load(), h1)
	log.Printf("ticks=%d late=%d commands sent=%d server commands=%d scenes=%d self=%d rx=%.1fMB/s", h1.Ticks-h0.Ticks, h1.Overruns-h0.Overruns, s.sent.Load(), h1.Commands-h0.Commands, s.scenes.Load(), s.selves.Load(), float64(s.received.Load())/seconds/1e6)
	log.Printf("clients with a measured pong=%d", s.firstPong.Load())
	if c.stream {
		scale := seconds * 1e6
		log.Printf("MB/s sector frames=%.2f owner=%.2f scope=%.2f other=%.2f; monotonically increasing frames checked, private owner ID checked=%t", float64(s.sceneBytes.Load()-s.ownerBytes.Load())/scale, float64(s.ownerBytes.Load())/scale, float64(s.scopeBytes.Load())/scale, float64(s.received.Load()-s.sceneBytes.Load()-s.scopeBytes.Load())/scale, c.packed)
	}
	delta := func(a, b [14]int64) [14]int64 {
		for n := range a {
			b[n] -= a[n]
		}
		return b
	}
	base, final := h0.Timing, h1.Timing
	log.Printf("steady steps overlapping checkpoint=%d late=%d; dropped ticker periods=%d", final.DuringSave-base.DuringSave, final.LateDuringSave-base.LateDuringSave, final.MissedPeriods-base.MissedPeriods)
	log.Printf("steady <=25,50,75,100,125,150,175,200,250,300,400,600,1000,over ms; step=%v sim=%v dispatch=%v", delta(base.Steps, final.Steps), delta(base.Sim, final.Sim), delta(base.Dispatch, final.Dispatch))
	s.latency.report("command + ping RTT")
	if c.stream {
		s.age.report("step start through scene receive")
		s.gap.report("per pilot inter-scene interval")
	}
	want := int64(*n)
	ok := h0.Online == want && h1.Online == want && s.online.Load() == want && s.firstScene.Load() == want && s.firstSelf.Load() == want && h1.SaveErrors == 0 && s.errors.Load() == 0
	if c.workload == "career" {
		log.Printf("career all phases: clients with profile=%d training receipts=%d order receipts=%d with fills=%d; steady extra queries=%d", s.profiles.Load(), s.training.Load(), s.orders.Load(), s.filled.Load(), s.queries.Load())
		ok = ok && s.profiles.Load() == want && s.training.Load() == want
		if *n >= 20000 && *duration >= c.interval*5 {
			ok = ok && s.filled.Load() > 0
		}
	}
	if *duration >= c.interval+time.Second {
		ok = ok && s.firstPong.Load() == want
	}
	cancel()
	clients.Wait()
	return ok
}
