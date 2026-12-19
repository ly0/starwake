package transport

import (
	"bytes"
	"sync"

	"starwake/internal/sim"
)

// data is either a text control message or the immutable compact sector
// frame. owner is set only for a matching S2 or S3 pilot's private status update.
type packet struct {
	data  []byte
	owner []byte
}
type envelope struct {
	peer *peer
	packet
}
type lane struct {
	entries []envelope
	id      string
	current *peer
}

// Waking thousands of socket writers inside a sector lock can deschedule
// the other physics workers. Append in worker order, then deliver after
// physics. Tick timing includes delivery. Buffers are immutable and never
// forwarded to a reconnect, even if the new session has the same ID.
type dispatcher struct {
	sinks sim.LaneSet
	lanes [sim.StepLanes]lane
}

func newDispatcher(s *Server) *dispatcher {
	d := &dispatcher{}
	for i := range d.lanes {
		l := &d.lanes[i]
		d.sinks[i] = func(id string, data []byte) {
			if id != l.id {
				l.id = id
				c, _ := s.clients.Load(id)
				l.current, _ = c.(*peer)
			}
			if l.current == nil {
				return
			}
			binarySelf := sim.IsPackedSelf(data)
			if n := len(l.entries); l.current.bundle && n > 0 && len(data) <= 65535 && (binarySelf || bytes.HasPrefix(data, []byte(`{"type":"self"`))) {
				last := &l.entries[n-1]
				if last.peer == l.current && last.owner == nil && sim.IsStreamFrame(last.data) {
					last.owner = data
					return
				}
			}
			// A P3 owner is not a valid standalone WebSocket text frame.
			// It must never be sent without the adjacent scene for this session.
			if binarySelf {
				return
			}
			l.entries = append(l.entries, envelope{l.current, packet{data: data}})
		}
	}
	return d
}

func (l *lane) deliver() {
	for _, e := range l.entries {
		e.peer.push(e.packet)
	}
	clear(l.entries)
	l.entries = l.entries[:0]
	l.id = ""
	l.current = nil
}

func (d *dispatcher) deliver() {
	// All updates for a pilot in a tick are produced on a single physics
	// lane. Lanes can drain independently without reordering that stream.
	var wg sync.WaitGroup
	for i := 1; i < len(d.lanes); i++ {
		l := &d.lanes[i]
		if len(l.entries) < 256 {
			l.deliver()
			continue
		}
		wg.Add(1)
		go func() { defer wg.Done(); l.deliver() }()
	}
	d.lanes[0].deliver()
	wg.Wait()
}
