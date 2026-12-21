package transport

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"starwake/internal/sim"
)

type assembling struct {
	detailFleet
	line     *fleets
	officers []*peer
}

func newRoster(t *testing.T, n int) *assembling {
	t.Helper()
	server := &Server{world: sim.New()}
	r := &assembling{detailFleet: detailFleet{t, server, time.Now()}, line: &server.fleets}
	for i := 0; i < n; i++ {
		p := rallyPeer(t, server, i, 1)
		p.musterReady = true
		server.clients.Store(p.pilot.ID, p)
		r.officers = append(r.officers, p)
	}
	return r
}

func (r *assembling) take(p *peer) musterView {
	r.t.Helper()
	rows := r.read(p, "muster")
	var m musterView
	if len(rows) == 0 || json.Unmarshal(rows[len(rows)-1], &m) != nil {
		r.t.Fatal("expected a muster reply for", p.pilot.Name)
	}
	return m
}
func (r *assembling) cmd(p *peer, mode string, ref int64, target string) request {
	m := request{Command: sim.Command{Op: "muster", Mode: mode, Note: "夜渡", Ref: ref, Target: target}}
	if c := r.line.muster.crews[p.team]; c != nil {
		m.Stamp = c.stamp
	}
	return m
}
func (r *assembling) issue(p *peer, m request, ok bool) musterView {
	r.t.Helper()
	r.now = r.now.Add(1100 * time.Millisecond)
	r.line.musterOrder(p, m, r.now)
	got := r.take(p)
	if got.Failed == ok || (got.Done == m.Mode) != ok || (!ok && got.Message == "") {
		r.t.Fatalf("pilot=%s command=%s ok=%t reply=%+v", p.pilot.Name, m.Mode, ok, got)
	}
	return got
}
func (r *assembling) act(p *peer, mode string, ref int64, target string, ok bool) musterView {
	r.t.Helper()
	return r.issue(p, r.cmd(p, mode, ref, target), ok)
}
func (r *assembling) policy(p *peer, mode, policy string, limit int, ok bool) musterView {
	r.t.Helper()
	m := r.cmd(p, mode, 0, "")
	m.Muster = musterSettings{policy, limit, "傍晚出发 · 先保后勤"}
	return r.issue(p, m, ok)
}
func (r *assembling) invite(a, b *peer) int64 {
	r.t.Helper()
	r.act(a, "invite", 0, b.pilot.ID, true)
	m := r.take(b)
	if len(m.Pending) != 1 || m.Pending[0].Kind != "invite" || m.Pending[0].Until != r.now.Add(offerLife).UnixMilli() {
		r.t.Fatal(m)
	}
	return m.Pending[0].Ref
}
func (r *assembling) settle() {
	for i := 0; i < 51; i++ {
		r.s.world.Tick(func(string, []byte) {})
	}
	r.now = r.now.Add(10200 * time.Millisecond)
}
func (r *assembling) clean() {
	r.t.Helper()
	for _, p := range r.officers {
		r.line.leave(p)
	}
	b := &r.line.muster
	if len(b.crews)+len(b.dirty)+len(b.due)+len(r.line.teams)+len(r.line.rallies.byTeam) != 0 {
		r.t.Fatalf("leaked offices: %d crews, %d papers", len(b.crews), len(b.due))
	}
	for _, p := range r.officers {
		if len(p.mailbox) > 0 {
			r.t.Fatal("orphaned invitation")
		}
	}
}

func TestMusterAdmission(t *testing.T) {
	r := newRoster(t, 4)
	defer r.clean()
	a, b, c, d := r.officers[0], r.officers[1], r.officers[2], r.officers[3]
	r.policy(a, "found", "bad", 2, false)
	r.policy(a, "found", "review", 13, false)
	bad := r.cmd(a, "found", 0, "")
	bad.Muster = musterSettings{"open", 12, "甲\n" + strings.Repeat("乙", 161)}
	r.issue(a, bad, false)
	lead := r.policy(a, "found", "review", 3, true)
	if lead.ChiefID != a.pilot.ID || lead.Stamp < 1 || lead.Limit != 3 {
		t.Fatal(lead)
	}
	r.policy(b, "found", "open", 12, false)
	r.line.change(b, "夜渡")
	if b.team != "" || len(r.read(b, "error")) != 1 {
		t.Fatal("generic entry bypassed review")
	}
	req := r.act(b, "apply", 0, "", true).Pending[0]
	if req.Until != r.now.Add(requestLife).UnixMilli() || req.Kind != "request" {
		t.Fatal(req)
	}
	r.act(b, "apply", 0, "", false)
	r.act(c, "withdraw", req.Ref, "", false)
	r.act(b, "accept", req.Ref, "", false)
	r.act(d, "approve", req.Ref, "", false)
	r.act(a, "approve", req.Ref, "", true)
	offer := r.take(b).Pending[0]
	if offer.Kind != "approved" || offer.Ref == req.Ref || b.team != "" || b.seat != 0 {
		t.Fatal("approval joined pilot", offer)
	}
	r.act(a, "approve", req.Ref, "", false)
	r.act(b, "accept", req.Ref, "", false)
	r.act(d, "accept", offer.Ref, "", false)
	r.act(b, "accept", offer.Ref, "", true)
	if b.team != "夜渡" || b.seat != 2 || len(b.mailbox) > 0 {
		t.Fatal("incorrect arrival")
	}
	r.act(b, "accept", offer.Ref, "", false)
	r.act(b, "invite", 0, c.pilot.ID, false)
	r.act(b, "promote", 0, b.pilot.ID, false)
	r.policy(b, "settings", "open", 10, false)
	r.policy(a, "settings", "open", 1, false)
	r.act(a, "promote", 0, b.pilot.ID, true)
	r.act(b, "remove", 0, a.pilot.ID, false)
	r.act(b, "hand", 0, b.pilot.ID, false)
	id := r.invite(b, c)
	if info := r.act(c, "sync", 0, "", true); info.Code != "" || info.Log != nil || info.ChiefID != "" || info.Pending[0].Code != "" {
		t.Fatal("disclosed private roster", info)
	}
	r.act(a, "demote", 0, b.pilot.ID, true)
	r.act(c, "accept", id, "", false)
	nm := r.act(c, "apply", 0, "", true)
	if other := r.act(b, "sync", 0, "", true); other.Pending != nil {
		t.Fatal("member received application")
	}
	r.act(a, "reject", nm.Pending[0].Ref, "", true)
	r.act(c, "accept", nm.Pending[0].Ref, "", false)
	r.act(a, "remove", 0, b.pilot.ID, false) // the original ten-second handover still runs
	r.settle()
	m := r.act(a, "remove", 0, b.pilot.ID, true)
	if b.team != "" || len(m.Excluded) != 1 || m.Excluded[0].Name != b.pilot.Name {
		t.Fatal("missing exclusion")
	}
	r.settle()
	r.policy(a, "settings", "open", 4, true)
	r.line.change(b, "夜渡")
	if b.team != "" {
		t.Fatal("removal bypassed by code")
	}
	r.act(a, "restore", m.Excluded[0].Ref, "", true)
	r.line.change(b, "夜渡")
	if b.team != "夜渡" {
		t.Fatal("restored pilot could not return")
	}
}

func TestMusterHandover(t *testing.T) {
	r := newRoster(t, 6)
	defer r.clean()
	a, b, c, d, e, g := r.officers[0], r.officers[1], r.officers[2], r.officers[3], r.officers[4], r.officers[5]
	r.policy(a, "found", "open", 6, true)
	r.line.change(b, "夜渡")
	r.line.change(c, "夜渡")
	r.line.change(d, "夜渡")
	old := r.cmd(a, "hand", 0, b.pilot.ID)
	r.act(a, "promote", 0, d.pilot.ID, true)
	r.act(a, "promote", 0, c.pilot.ID, true)
	r.issue(a, old, false)
	id := r.invite(c, e)
	r.line.leave(a)
	office := r.line.muster.crews["夜渡"]
	if office.owner != c || office.members[c].deputy {
		t.Fatal("longest-serving deputy not selected")
	}
	r.act(e, "accept", id, "", false)
	r.act(c, "hand", 0, b.pilot.ID, true)
	if office.owner != b || office.officer(c) {
		t.Fatal("former leader retained rights")
	}
	r.policy(c, "settings", "invite", 6, false)
	r.policy(b, "settings", "invite", 6, true)
	r.line.change(g, "夜渡")
	if g.team != "" {
		t.Fatal("joined a private squad")
	}
	r.act(g, "apply", 0, "", false)
	stamp := r.cmd(b, "promote", 0, c.pilot.ID)
	ref := r.invite(b, g)
	r.line.leave(b)
	if office.owner != d {
		t.Fatal("remaining deputy passed over")
	}
	r.line.leave(d)
	if office.owner != c {
		t.Fatal("last member failed succession")
	}
	r.line.leave(c)
	if len(r.line.muster.crews) != 0 || len(g.mailbox) != 0 {
		t.Fatal("dissolution left live messages")
	}
	r.policy(e, "found", "open", 6, true)
	r.act(g, "accept", ref, "", false)
	r.issue(e, stamp, false)
	if g.team != "" {
		t.Fatal("old invitation joined reused code")
	}
}

func TestMusterLifetime(t *testing.T) {
	r := newRoster(t, 4)
	defer r.clean()
	a, b, c, d := r.officers[0], r.officers[1], r.officers[2], r.officers[3]
	r.policy(a, "found", "review", 4, true)
	r.act(b, "quiet", 0, "", true)
	r.act(a, "invite", 0, b.pilot.ID, false)
	r.act(b, "listen", 0, "", true)
	r.act(a, "invite", 0, "missing", false)
	r.s.world.Command(a.pilot.ID, sim.Command{Op: "contact", Mode: "mute", Target: b.pilot.ID})
	r.act(a, "invite", 0, b.pilot.ID, false)
	r.act(b, "apply", 0, "", false)
	r.s.world.Command(a.pilot.ID, sim.Command{Op: "contact", Mode: "unmute", Target: b.pilot.ID})
	id := r.invite(a, b)
	r.s.world.Command(b.pilot.ID, sim.Command{Op: "contact", Mode: "mute", Target: a.pilot.ID})
	r.act(b, "accept", id, "", false)
	if b.team != "" || len(b.mailbox) != 0 {
		t.Fatal("muted offer survived")
	}
	r.act(c, "decline", r.invite(a, c), "", true)
	r.act(a, "invite", 0, c.pilot.ID, false)
	req := r.act(d, "apply", 0, "", true).Pending[0]
	r.act(d, "withdraw", req.Ref, "", true)
	r.now = r.now.Add(offerLife)
	id = r.invite(a, c)
	r.act(a, "cancel", id, "", true)
	r.act(c, "accept", id, "", false)
	r.invite(a, c)
	r.act(d, "apply", 0, "", true)
	r.now = r.now.Add(offerLife)
	r.line.expireMuster(r.now)
	if len(c.mailbox) != 0 || len(d.mailbox) != 1 || len(r.line.muster.due) != 1 {
		t.Fatal("expiry order or heap invalid")
	}
	r.now = r.now.Add(requestLife)
	r.line.expireMuster(r.now)
	if len(r.line.muster.due) != 0 || len(d.mailbox) != 0 || len(r.line.muster.crews[a.team].pending) != 0 {
		t.Fatal("missing expiry notification")
	}
	r.invite(a, c)
	r.line.change(c, "别队")
	if len(c.mailbox) != 0 || len(r.line.muster.due) != 0 || c.team != "别队" {
		t.Fatal("membership did not invalidate offers")
	}
}

func TestMusterFinalSeat(t *testing.T) {
	r := newRoster(t, 14)
	defer r.clean()
	a := r.officers[0]
	r.policy(a, "found", "invite", 2, true)
	var wg sync.WaitGroup
	var orders []request
	for _, q := range r.officers[1:] {
		ref := r.invite(a, q)
		orders = append(orders, r.cmd(q, "accept", ref, ""))
	}
	for i, q := range r.officers[1:] {
		wg.Add(1)
		go func() { defer wg.Done(); r.line.musterOrder(q, orders[i], r.now) }()
	}
	wg.Wait()
	k := 0
	for _, q := range r.officers[1:] {
		if q.team != "" {
			k++
			if q.seat != 2 || len(q.mailbox) != 0 {
				t.Fatal("seat collision")
			}
		} else if len(q.mailbox) != 1 {
			t.Fatal("full consumed offer")
		}
	}
	if k != 1 || len(r.line.teams[a.team]) != 2 {
		t.Fatal("winner count", k)
	}
}

func TestMusterFinder(t *testing.T) {
	r := newRoster(t, 4)
	defer r.clean()
	a, b, c, d := r.officers[0], r.officers[1], r.officers[2], r.officers[3]
	x := r.policy(a, "found", "review", 3, true)
	post := sim.Command{Mode: "post", Origin: 2, Value: 12, Slot: 1, Lane: 2, RunID: x.Stamp}
	ad := watchRally(t, a, post, r.now, true).Records[0]
	if !ad.Review || ad.Limit != 3 {
		t.Fatal("wrong terms", ad)
	}
	join := sim.Command{Mode: "join", Origin: 2, Item: 1, Value: 12, Ref: ad.ID, Slot: 2}
	watchRally(t, b, join, r.now, false)
	join.Mode = "apply"
	board := watchRally(t, b, join, r.now, true)
	if !board.Records[0].Applied || board.Records[0].Count != 1 || b.team != "" {
		t.Fatal("premature enrolment")
	}
	// watchRally consumes the earlier desk notification on this socket.
	info := r.act(b, "sync", 0, "", true)
	data, _ := json.Marshal(info)
	if len(info.Pending) != 1 || info.Pending[0].Role != 2 || info.Pending[0].Listing != ad.ID ||
		bytes.Contains(data, []byte("夜渡")) || bytes.Contains(data, []byte("rally-pilot-")) || bytes.Contains(data, []byte("orbit")) {
		t.Fatal("non-public details", info)
	}
	r.act(a, "approve", info.Pending[0].Ref, "", true)
	r.act(b, "accept", r.take(b).Pending[0].Ref, "", true)
	listings := watchRally(t, b, sim.Command{Mode: "list"}, r.now, true)
	if !listings.Records[0].Aboard || listings.Records[0].Role != 2 || listings.Records[0].Count != 2 {
		t.Fatal(listings)
	}
	watchRally(t, c, join, r.now, true)
	ref := r.act(c, "sync", 0, "", true).Pending[0].Ref
	r.act(a, "approve", ref, "", true)
	ref = r.take(c).Pending[0].Ref
	watchRally(t, a, sim.Command{Mode: "close", Ref: ad.ID}, r.now, true)
	r.act(c, "accept", ref, "", false)
	watchRally(t, a, post, r.now, false)
	post.RunID = r.line.muster.crews[a.team].stamp
	ad = watchRally(t, a, post, r.now, true).Records[0]
	join.Ref = ad.ID
	watchRally(t, d, join, r.now, true)
	r.policy(a, "settings", "invite", 3, true)
	if len(d.mailbox)+len(r.line.rallies.byTeam) != 0 {
		t.Fatal("private transition kept listing")
	}
	post.RunID = r.line.muster.crews[a.team].stamp
	watchRally(t, a, post, r.now, false)
	r.act(a, "hand", 0, b.pilot.ID, true)
	if len(r.line.muster.due) != 0 {
		t.Fatal("application leaked")
	}
}

func TestMusterSocket(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	connect := func(i int) (*websocket.Conn, string) {
		ws, _, err := websocket.DefaultDialer.Dial(h.ws, nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { ws.Close() })
		send(t, ws, map[string]any{"op": "join", "clientBuild": 325, "name": fmt.Sprintf("鹭%d", i)})
		welcome := read(t, ws, "welcome")
		read(t, ws, "self")
		return ws, welcome.ID
	}
	next := func(ws *websocket.Conn) musterView {
		ws.SetReadDeadline(time.Now().Add(3 * time.Second))
		for {
			var m musterView
			if err := ws.ReadJSON(&m); err != nil {
				t.Fatal(err)
			}
			if m.Type == "muster" {
				return m
			}
		}
	}
	a, aid := connect(1)
	b, bid := connect(2)
	send(t, a, map[string]any{"op": "muster", "mode": "found", "note": "邀约", "muster": musterSettings{"invite", 5, "打捞一队"}})
	view := next(a)
	if view.ChiefID != aid || view.Policy != "invite" {
		t.Fatal(view)
	}
	send(t, b, map[string]any{"op": "fleet", "text": "邀约"})
	if !strings.Contains(read(t, b, "error").Text, "邀请") {
		t.Fatal("generic entrance")
	}
	send(t, a, map[string]any{"op": "muster", "mode": "invite", "note": "邀约", "target": bid, "stamp": view.Stamp})
	ticket := next(b)
	if len(ticket.Pending) != 1 || ticket.Code != "" {
		t.Fatal(ticket)
	}
	send(t, b, map[string]any{"op": "muster", "mode": "accept", "ref": ticket.Pending[0].Ref})
	if len(read(t, b, "fleet").Members) != 2 || next(b).Done != "accept" {
		t.Fatal("missing confirmation")
	}
	a.Close()
	if got := next(b); got.ChiefID != bid || len(got.Pending) != 0 {
		t.Fatal("failed succession", got)
	}
}

func TestMusterContactsAndOccupancy(t *testing.T) {
	r := newRoster(t, 5)
	defer r.clean()
	a, b, c, d, e := r.officers[0], r.officers[1], r.officers[2], r.officers[3], r.officers[4]
	r.policy(a, "found", "review", 3, true)
	r.act(b, "accept", r.invite(a, b), "", true)
	r.act(a, "promote", 0, b.pilot.ID, true)
	block := func(p, q *peer, op string) {
		r.s.world.Command(p.pilot.ID, sim.Command{Op: "contact", Mode: op, Target: q.pilot.ID})
		r.line.contactChanged(p, r.now)
	}
	req := r.act(c, "apply", 0, "", true).Pending[0]
	block(b, c, "mute")
	if len(r.take(b).Pending) != 0 || len(c.mailbox) != 1 {
		t.Fatal("deputy can skip but not silently veto an application")
	}
	r.act(b, "approve", req.Ref, "", false)
	r.act(a, "approve", req.Ref, "", true)
	ref := r.take(c).Pending[0].Ref
	block(c, a, "mute")
	block(c, a, "unmute")
	r.act(c, "accept", ref, "", false)
	if len(r.line.muster.due) != 0 || len(c.mailbox) > 0 {
		t.Fatal("restored contact resurrected a ticket")
	}
	ref = r.invite(b, d)
	block(b, d, "mute")
	r.act(d, "accept", ref, "", false)
	waiting := r.invite(a, d)
	r.act(e, "accept", r.invite(a, e), "", true)
	if offer := r.take(d).Pending[0]; offer.Size != 3 || offer.Ref != waiting {
		t.Fatal("occupancy did not reach waiting pilot", offer)
	}
	if result := r.act(c, "apply", 0, "", false); result.Message != "舰队名额已满" {
		t.Fatal("no full squad feedback", result.Message)
	}
	r.settle()
	r.act(a, "remove", 0, e.pilot.ID, true)
	if offer := r.take(d).Pending[0]; offer.Size != 2 || offer.Ref != waiting {
		t.Fatal("empty seat was not signalled", offer)
	}
	log := r.line.muster.crews["夜渡"].events
	if !strings.Contains(log[len(log)-1].Text, "由队长移出") {
		t.Fatal("duplicate leave record")
	}
	r.act(d, "accept", waiting, "", true)
}

func TestMusterMixedClients(t *testing.T) {
	r := newRoster(t, 3)
	defer r.clean()
	a, b, c := r.officers[0], r.officers[1], r.officers[2]
	b.musterReady = false
	r.policy(a, "found", "open", 3, true)
	r.line.change(b, "夜渡")
	r.line.change(c, "夜渡")
	r.act(a, "promote", 0, b.pilot.ID, false)
	r.act(a, "hand", 0, b.pilot.ID, false)
	if len(r.read(b, "muster")) != 0 {
		t.Fatal("old bridge received unsupported message")
	}
	r.line.leave(a)
	if crew := r.line.muster.crews["夜渡"]; crew.owner != c {
		t.Fatal("legacy member prevented succession")
	}
	r.line.leave(c)
	if crew := r.line.muster.crews["夜渡"]; crew.owner != b || len(crew.members) != 1 {
		t.Fatal("legacy member lost temporary fleet")
	}
}
