package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func heldField(t *testing.T, w *World, tm *int64) *claimTrial {
	t.Helper()
	r := charterField(t, w, tm, 80, 80, 80)
	a := w.hub.Network.Alliances[r.g[0].Alliance]
	a.Seat.Prime = int(*tm/3600%24) + 1
	h := &w.hub
	h.Claims = map[int64]*claimWork{r.yard: {r.g[0].Alliance, tapBase - 1}}
	z := r.p[0].grid
	x := h.Yards[r.yard]
	z.runClaim(x, z.posts[r.yard], mandateVotes{side: a.ID, corp: r.g[0].ID, pilot: r.p[0].ID, live: 1}, *tm)
	d := h.Watches[x.Realm]
	if d == nil || !d.Clock.open(*tm) || d.factor(*tm, true) != 30 || h.Yards[x.ID].InTrust || !h.titled(h.Yards[x.ID]) {
		t.Fatal("new title", d)
	}
	for _, p := range r.p {
		supplyShip(t, p, 7689, 17)
	}
	steps(w, 2)
	return r
}
func (r *claimTrial) newSiege(t *testing.T) *siege {
	t.Helper()
	h := &r.hub
	x := h.Yards[r.yard]
	d := h.Watches[x.Realm]
	s := &siege{Site: x.ID, Home: x.Realm, League: d.League, Factor: 30, Began: *r.tm, Overtime: d.Clock.closes(), Work: struggle{Balance: 1}}
	h.Campaigns = map[int64]*siege{x.ID: s}
	r.reinforce(s, *r.tm)
	return s
}
func (r *claimTrial) openBattle(t *testing.T) *siege {
	s := r.newSiege(t)
	*r.tm = s.Muster
	r.settleAlliances(s.Muster)
	if len(s.Nodes) != 4 || s.Score != 60 || s.At != s.Muster {
		t.Fatal("start", s)
	}
	return s
}
func (r *claimTrial) warpOrder(i int, n *mandateNode) Command {
	p := r.p[i]
	return Command{Op: "transferOrbit", Mode: "campaign", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: nodeKey(n.Ticket), Ref: n.Ticket, Value: nodeWay(n.Ticket)}
}
func (r *claimTrial) nearRelay(n *mandateNode, ids ...int) {
	for _, i := range ids {
		p := r.p[i]
		r.shiftRealm(p, mouth{n.Star, nodeWay(n.Ticket)}, 14)
		p.ship.X, p.ship.Y, p.ship.Z = 11.5, 3.4*float64(i), 0
		p.dirty()
	}
	steps(r.World, 2)
}
func TestAssaultWindowCombat(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	x := w.hub.Yards[r.yard]
	d := w.hub.Watches[x.Realm]
	e := r.hubTarget()
	if e == nil || !e.Immortal || e.Chain == nil || e.Chain.War.Phase != "open" || e.Chain.War.Unopposed != tapBase*3 {
		t.Fatal("missing window", e)
	}
	z := r.p[0].grid
	z.damagePost(r.p[1], e, 999999999, &r.p[1].ship, "pulse")
	if x != w.hub.Yards[x.ID] || e.HP != e.MaxHP {
		t.Fatal("gunnery bypassed title")
	}
	r.lock(t, 1)
	r.lock(t, 2)
	defend, attack := r.p[2], r.p[1]
	first := r.link(t, 1)
	steps(w, first.Length-1)
	if w.hub.Campaigns[r.yard] != nil || d.lastAlarm != 0 {
		t.Fatal("warmup granted control")
	}
	steps(w, 1)
	a := w.hub.Network.Alliances[d.League]
	if !first.Tuned || d.lastAlarm <= *r.tm || !strings.Contains(a.History[len(a.History)-1].Label, "完成校准") {
		t.Fatal("no warning", attack.notices)
	}
	steps(w, 30)
	guard := r.link(t, 2)
	steps(w, guard.Length)
	s := w.hub.Campaigns[r.yard]
	credit := int64(10 * hubMend * (30 + guard.Length))
	if s == nil || s.Work.Balance != credit {
		t.Fatal("attack grant", s, credit)
	}
	steps(w, 7)
	if s.Work.Balance != credit || e.Chain.Factions != 2 || e.Chain.Status != "攻守对峙" {
		t.Fatal("did not freeze", s, e.Chain)
	}
	*r.tm = d.Clock.closes()
	steps(w, 7)
	if s.Work.Balance != credit || e.Chain.War.Phase != "overtime" {
		t.Fatal("window dropped battle", e.Chain)
	}
	w.Command(defend.ID, Command{Op: "unlock", Target: e.ID, Origin: defend.sector + 1, Item: z.info.Orbit})
	steps(w, 1)
	if !guard.Cold || s.Work.Balance != credit+int64(10*hubMend) {
		t.Fatal("disengage", s)
	}
	remaining := 3*tapBase - 30 - guard.Length - 1
	steps(w, remaining-1)
	if s.Muster != 0 {
		t.Fatal("early breach")
	}
	steps(w, 1)
	if s.Muster < *r.tm+24*3600 || s.Muster > *r.tm+72*3600 || s.Work.Balance != 0 || len(s.Nodes) != 0 {
		t.Fatal("reinforcement", s)
	}
	steps(w, 1)
	if !first.Cold || !attack.dockLocked() || e.Chain.War.Phase != "hardened" {
		t.Fatal("tail", e.Chain, *first)
	}
	muster := s.Muster
	*r.tm = muster - 1
	r.reload(t)
	if z := r.hub.Campaigns[r.yard]; z.Muster != muster || len(z.Nodes) > 0 {
		t.Fatal("timer moved")
	}
	*r.tm = muster
	r.settleAlliances(muster)
	s = r.hub.Campaigns[r.yard]
	if s.Score != 60 || len(s.Nodes) != 4 || s.At != muster {
		t.Fatal("no contest", s)
	}
	r.reload(t)
}
func TestAssaultWindowExpiryAndIdle(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	x := w.hub.Yards[r.yard]
	d := w.hub.Watches[x.Realm]
	r.lock(t, 1)
	p := r.p[1]
	fuel := p.Load[7689]
	*r.tm = d.Clock.closes()
	steps(w, 6)
	w.Command(p.ID, r.linkOrder(1))
	if p.activeChain() != nil || p.Load[7689] != fuel || r.hubTarget().Chain.War.Phase != "closed" {
		t.Fatal("outside window", p.notices)
	}
	*r.tm = d.Clock.opens()
	steps(w, 6)
	u := r.link(t, 1)
	steps(w, u.Length+37)
	s := w.hub.Campaigns[r.yard]
	if s == nil || s.Work.Balance != 37*10*hubMend {
		t.Fatal("start", s)
	}
	before := s.Work.Balance
	w.Command(p.ID, Command{Op: "unlock", Target: r.hubTarget().ID, Origin: p.sector + 1, Item: p.grid.info.Orbit})
	steps(w, 1)
	rate := int64(tapBase * s.Factor)
	if s.Work.Balance != before-rate {
		t.Fatal("idle recovery", s.Work.Balance)
	}
	r.reload(t)
	s = r.hub.Campaigns[r.yard]
	if s.Work.Balance != before-rate || s.Work.seen != (votes{}) {
		t.Fatal("saved ghost transmission", s)
	}
	steps(r.World, int(before/rate)+1)
	if len(r.hub.Campaigns) != 0 {
		t.Fatal("did not recover")
	}
}
func TestCommandRelayFlight(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	s := r.openBattle(t)
	n := s.Nodes[0]
	var sheet warReport
	if err := json.Unmarshal(w.Details(r.p[1].ID, Command{Mode: "campaign"}), &sheet); err != nil || len(sheet.Events) != 1 || len(sheet.Events[0].Nodes) != 4 || sheet.Events[0].Defending || sheet.Side != "A1" {
		t.Fatal(err, sheet)
	}
	p := r.p[1]
	w.shiftRealm(p, mouth{n.Star, 0}, 16)
	if len(p.grid.nodeContacts()) == 0 {
		t.Fatal("local coverage")
	}
	c := r.warpOrder(1, n)
	bad := c
	bad.Ref++
	w.Command(p.ID, bad)
	if p.crossing() || p.Action == "spool" {
		t.Fatal("stale contact accepted")
	}
	c.RangeKM = 10
	w.Command(p.ID, c)
	if p.Action != "spool" {
		t.Fatal("warp refused", p.Action, p.notices)
	}
	for j := 0; j < 800 && p.grid.info.Orbit != c.Value; j++ {
		steps(w, 1)
	}
	steps(w, 3)
	if p.grid.info.Orbit != c.Value || p.grid.linkNode == nil || p.grid.linkNode.ID != c.Target || distance(&p.ship, p.grid.linkNode) > 16 {
		t.Fatal("arrival", p.notices, p.grid.info.Orbit, p.ship)
	}
	e := p.grid.linkNode
	targetDevice(t, w, p, e)
	cmd := launchDevice(p, 0)
	cmd.Pulse, cmd.Target = 2, e.ID
	cmd.Note = battleIntent(r.g[0].Alliance, s.League)
	fuel := p.Load[7689]
	w.Command(p.ID, cmd)
	if p.Load[7689] != fuel || p.activeChain() != nil {
		t.Fatal("stale allegiance")
	}
	cmd.Note = battleIntent(r.g[1].Alliance, s.League)
	link := fireDevice(t, w, p, cmd)
	if link.site != n.Ticket {
		t.Fatal("wrong grid")
	}
	steps(w, link.Length)
	if !link.Tuned || n.Work.Balance >= 0 {
		t.Fatal("warmup erased prior idle time", link, n.Work)
	}
	base := n.Work.Balance
	need := int((int64(nodeTicks*nodeMend*s.Factor) - base + 10*nodeMend - 1) / (10 * nodeMend))
	steps(w, need-1)
	if s.Score != 60 || e.Chain.War.Bias < 9900 || p.activeChain() == nil {
		t.Fatal("early grant", s.Score, e.Chain, p.notices)
	}
	steps(w, 1)
	if s.Score != 53 || s.Lost != 1 || len(s.Nodes) != s.Desired || len(s.Nodes) < 4 {
		t.Fatal("not replaced", s)
	}
	steps(w, 2)
	if p.grid.linkNode != nil || p.grid.objects[e.ID] != nil || !link.Cold {
		t.Fatal("old node still present", *link)
	}
	r.reload(t)
}

func TestCampaignDefenseAndLoss(t *testing.T) {
	for _, wins := range []bool{true, false} {
		w := New()
		r := heldField(t, w, justiceClock(w))
		h := &w.hub
		s := r.openBattle(t)
		old := s.Nodes[0]
		r.nearRelay(old, 0, 1, 2)
		for _, i := range []int{0, 1, 2} {
			p := r.p[i]
			targetDevice(t, w, p, p.grid.linkNode)
		}
		for _, p := range r.p {
			c := launchDevice(p, 0)
			c.Target = nodeKey(old.Ticket)
			c.Note = battleIntent(w.hub.Network.member(p.ID).Alliance, s.League)
			c.Pulse = 2
			fireDevice(t, w, p, c)
		}
		earned := old.Work.Balance
		steps(w, systemSteps(120000)+14)
		if old.Work.Balance != earned || old.Work.seen.guard != 2 || old.Work.seen.attack != 1 || r.p[0].grid.linkNode.Chain.Factions != 2 {
			t.Fatal("contestation", old.Work)
		}
		for _, i := range []int{0, 1, 2} {
			if (i == 1) == wins {
				p := r.p[i]
				w.Command(p.ID, Command{Op: "unlock", Target: nodeKey(old.Ticket), Origin: p.sector + 1, Item: p.grid.info.Orbit})
			}
		}
		steps(w, 1)
		delta := int64(10 * nodeMend)
		if wins {
			delta = -int64(s.Factor * nodeMend)
		}
		if old.Work.Balance != earned+delta {
			t.Fatal("head count multiplied capture rate", old.Work)
		}
		frozen := h.frozen()
		before := frozen.Campaigns[s.Site].Nodes[0].Work.Balance
		steps(w, 5)
		if frozen.Campaigns[s.Site].Nodes[0].Work.Balance != before || before == old.Work.Balance {
			t.Fatal("save alias")
		}
		r.reload(t)
		h = &r.hub
		s = h.Campaigns[r.yard]
		if s.Nodes[0].Work.Balance != before+delta*5 || !r.hasNodes.Load() || len(r.p[0].grid.nodeContacts()) == 0 {
			t.Fatal("reload lost relay")
		}
		total := 9
		if wins {
			total = 6
		}
		for j := 0; j < total; j++ {
			n := s.Nodes[0]
			if wins {
				n.Work.Balance = 1 - int64(nodeTicks*s.Factor*nodeMend)
				n.Work.pending.guard = 1
			} else {
				n.Work.Balance = int64(nodeTicks*s.Factor*nodeMend) - 1
				n.Work.pending.attack = 1
			}
			r.settleCampaigns(*r.tm)
			if j < total-1 && (h.Campaigns[r.yard] == nil || len(s.Nodes) < 4 || s.Nodes[0].Ticket == n.Ticket) {
				t.Fatal("wrong rollover", s)
			}
		}
		x := h.Yards[s.Site]
		if h.Campaigns[s.Site] != nil || wins != (x != nil) || wins != (h.Network.Frontier[s.Home] != nil) || wins != (h.Watches[s.Home] != nil) {
			t.Fatal("title", wins, s)
		}
		if len(h.Verdicts) != 1 || h.Verdicts[0].Site != s.Site || h.Verdicts[0].Won != s.Won || h.Verdicts[0].Lost != s.Lost || !h.Verdicts[0].valid(h.Serial) {
			t.Fatal("missing outcome", h.Verdicts)
		}
		steps(r.World, 3)
		if r.p[0].grid.linkNode != nil || len(r.p[0].grid.nodeContacts()) != 0 {
			t.Fatal("orphan nodes")
		}
		if wins {
			d := h.Watches[s.Home]
			if !d.Clock.open(*r.tm) || d.Secure != d.Clock.closes() {
				t.Fatal("victory not protected", d)
			}
			if _, why := h.openAssault(x, *r.tm); why == "" {
				t.Fatal("second breach same day")
			}
			*r.tm = d.Clock.closes()
			h.refreshDefense(*r.tm)
			*r.tm = d.Clock.opens()
			h.refreshDefense(*r.tm)
			if _, why := h.openAssault(x, *r.tm); why != "" {
				t.Fatal(why)
			}
		} else if h.Network.Alliances[s.League].Seat.Realm != 0 {
			t.Fatal("capital survived")
		}
		r.reload(t)
	}
}
func TestCampaignWaveAndPassiveClock(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	s := r.openBattle(t)
	s.Desired = nodeCapacity
	w.hub.deployNodes(s, *r.tm)
	counts := map[int]int{}
	for _, n := range s.Nodes {
		counts[n.Star]++
		if counts[n.Star] > systemCapacity || geo.Stars[n.Star].Group != geo.Stars[s.Home].Group {
			t.Fatal("constellation distribution", counts)
		}
	}
	if len(s.Nodes) != min(nodeCapacity, 5*len(geo.Groups[geo.Stars[s.Home].Group].Members)) {
		t.Fatal("count")
	}
	for _, p := range r.p {
		w.Leave(p.ID)
	}
	steps(w, nodeMend-1)
	if s.Score != 60 || len(w.hub.Campaigns) == 0 {
		t.Fatal("early passive resolution", s)
	}
	steps(w, 1)
	if len(w.hub.Campaigns) != 0 || w.hub.Yards[r.yard] == nil {
		t.Fatal("empty server stalled")
	}
	for _, f := range []int{10, 16, 30, 60} {
		var u struggle
		for i := 1; i <= nodeTicks; i++ {
			u.pending.guard = 1
			out, _ := u.tick(nodeTicks, nodeMend, f)
			if (out < 0) != (i == nodeTicks) {
				t.Fatal("defense modifier", i, f)
			}
		}
		u = struggle{}
		for i := 1; i <= nodeTicks*f/10; i++ {
			u.pending.attack = 4
			out, _ := u.tick(nodeTicks, nodeMend, f)
			if (out > 0) != (i == nodeTicks*f/10) {
				t.Fatal("attack modifier", i, f)
			}
		}
	}
}
func TestCampaignTransferAndDissolution(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	s := r.openBattle(t)
	h := &w.hub
	a := h.Network.Alliances[s.League]
	f := h.Network.Frontier[s.Home]
	g := r.g[0]
	w.removeSignatory(a, g, *r.tm, "退出试验")
	v := h.Yards[r.yard]
	if g.Alliance != 0 || v.Corporation != r.g[2].ID || v.Owner != r.p[2].ID || f.Owner != v.Corporation || h.Campaigns[s.Site] == nil || h.Watches[s.Home].League != s.League || v.management(h, r.p[0].ID) || !v.management(h, r.p[2].ID) {
		t.Fatal("handover")
	}
	r.reload(t)
	h = &r.hub
	r.dissolve(h.Network.Alliances[s.League], *r.tm)
	if h.Network.Frontier[s.Home] != nil || h.Campaigns[s.Site] != nil || h.Watches[s.Home] != nil || h.Yards[r.yard] != nil {
		t.Fatal("ghost ownership")
	}
	r.reload(t)
}
func TestCampaignScuttle(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	p := r.p[0]
	arm := workRequest{Action: "yardScuttle", Page: "stead", Ticket: r.yard}
	recall := arm
	recall.Action = "yardRecall"
	for _, q := range r.p[1:] {
		denyDeck(t, w, q, jurisdictionHub, arm)
	}
	denyDeck(t, w, p, jurisdictionHub, recall)
	denyDeck(t, w, p, jurisdictionHub, workRequest{Action: "yardRemoveAll", Ticket: r.yard})
	first, d := deckPreview(t, w, p, jurisdictionHub, arm)
	if d.Quote == nil || d.Quote.Warning == "" || d.Quote.Wait != scuttleLead {
		t.Fatal("confirmation", d.Quote)
	}
	doDeck(t, w, p, jurisdictionHub, arm)
	badDeck(t, w, p, first)
	due := w.hub.Watches[p.sector].Scuttle
	if due != *r.tm+scuttleLead {
		t.Fatal("deadline")
	}
	*r.tm = due - 3
	doDeck(t, w, p, jurisdictionHub, recall)
	*r.tm = due
	steps(w, 6)
	if w.hub.Yards[r.yard] == nil {
		t.Fatal("recall failed")
	}
	doDeck(t, w, p, jurisdictionHub, arm)
	*r.tm += scuttleLead
	r.reload(t)
	if r.hub.Watches[p.sector] != nil || r.hub.Yards[r.yard] != nil || r.hub.Network.Frontier[p.sector] != nil {
		t.Fatal("restart defused demolition")
	}
}
func TestCampaignCorruptSave(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	s := r.openBattle(t)
	h := &w.hub
	for _, drift := range []func(*siege){
		func(u *siege) { u.Nodes[0].Star = SectorCount },
		func(u *siege) { u.Nodes[1] = u.Nodes[0] },
		func(u *siege) { u.Nodes[0].Ticket = h.Serial + 1 },
		func(u *siege) { u.Nodes[0].Work.Balance = 1 << 56 },
		func(u *siege) { u.Home = -1 },
		func(u *siege) { u.Won++ },
		func(u *siege) { u.Score = 101 },
		func(u *siege) { u.Factor = 61 },
		func(u *siege) { u.Nodes = nil },
	} {
		f := h.frozen()
		drift(f.Campaigns[s.Site])
		if err := f.validate(h.names); err == nil {
			t.Fatal("accepted malformed battle")
		}
	}
	r.reload(t)
}

// Isolated Chrome worlds use the public deployment and handover path.
// Start one in an open window, the other during a constellation event.
func campaignChart(t *testing.T, w *World, tm *int64, path, mode string) {
	r := heldField(t, w, tm)
	x := w.hub.Yards[r.yard]
	if mode == "hub" {
		for i, p := range r.p {
			p.ship.X = x.Pad[0] + x.rim() + p.ship.rim() + 13 + float64(i)
		}
	} else {
		s := r.newSiege(t)
		s.Muster = *tm + 4
		*tm = s.Muster
		r.settleAlliances(*tm)
		s.Score, s.Won, s.Lost = 53, 2, 3
		stars := geo.Groups[geo.Stars[s.Home].Group].Members
		other := []int{}
		for _, i := range stars {
			if i != s.Home {
				other = append(other, i)
			}
		}
		if len(other) < 1 {
			t.Fatal("no remote systems")
		}
		for i, n := range s.Nodes {
			if i == 0 || i == 2 {
				n.Star = s.Home
			} else {
				n.Star = other[(i/2)%len(other)]
			}
			n.Work.Balance = int64([]int{1325, -358, 0, -1810}[i]) * int64(nodeMend*s.Factor*nodeTicks) / 10000
		}
		if mode == "end" {
			s.Score, s.Won, s.Lost = 95, 5, 0
			s.Nodes[0].Work.Balance = -int64(nodeTicks * s.Factor * (nodeMend - 60))
		}
		r.nearRelay(s.Nodes[0], 0, 1)
		w.shiftRealm(r.p[2], mouth{s.Home, 0}, 15)
	}
	saveChartFixture(t, w, path, r.p...)
}

func TestCampaignOpticalArray(t *testing.T) {
	z := &sector{linkNode: &Entity{Kind: "signalNode", RimM: controlRadiusM}}
	body := z.solid()
	if body.model == nil || body.model.reach != z.linkNode.rim() || body.model.count < 60000 {
		t.Fatal("missing array")
	}
	hits, empty, stops := 0, 0, 0
	f := freeFlight{body, .002, localLimitKM}
	for i := -12; i <= 12; i++ {
		for j := -12; j <= 12; j++ {
			pos := axis3{float64(i) * .026, float64(j) * .026, -.6}
			ray := axis3{z: 1.2}
			r := body.cast(pos, ray, f.radius)
			if !r.hit() {
				empty++
				continue
			}
			hits++
			if r.fraction < .22 || r.fraction > .78 || r.normal.length() < .99 {
				t.Fatal(r)
			}
			if r.normal.z > -.3 {
				continue
			}
			edge := pos.add(ray.mul(r.fraction))
			v := axis3{z: .45}
			out := f.step(edge.sub(v.mul(.07)), v, envelope{.45, 3}, v)
			if out.contacts < 1 || out.first.sub(edge).length() > .0003 ||
				out.contacts == 1 && out.v.dot(r.normal) < -.001 ||
				out.v.length() > .450001 || body.cast(out.pos, axis3{}, f.radius-.00001).hit() {
				t.Fatal("unresolved impact", r, out)
			}
			stops++
		}
	}
	t.Log(body.model.count, hits, empty, stops)
	if hits < 108 || empty < 80 || stops < 40 {
		t.Fatal("incorrect occupation")
	}
	z.linkNode = nil
	if z.solid().model != nil {
		t.Fatal("invisible obstruction")
	}
}

func TestCampaignMapPrivacy(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	s := r.openBattle(t)
	members := geo.Groups[geo.Stars[s.Home].Group].Members
	var remote int
	for _, id := range members {
		if id != s.Home {
			remote = id
			break
		}
	}
	for i, n := range s.Nodes {
		n.Star = remote
		if i == 2 {
			n.Star = s.Home
		}
	}
	data := w.atlas(*r.tm)
	var out struct {
		Cards []campaignBeacon `json:"campaigns"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Cards) != 2 || strings.Contains(string(data), "sig-") || strings.Contains(string(data), "unopposed") || strings.Contains(string(data), "workforce") {
		t.Fatal("map privacy", len(out.Cards))
	}
	for _, v := range out.Cards {
		if v.Home != s.Home || v.Score != firstScore || v.Muster != s.Muster || v.Site != s.Site || v.Star == remote && v.Count != 3 || v.Star == s.Home && v.Count != 1 || v.Star != remote && v.Star != s.Home {
			t.Fatal(v)
		}
	}
	delete(w.hub.Campaigns, s.Site)
	if strings.Contains(string(w.atlas(*r.tm)), "campaigns") {
		t.Fatal("stale markers")
	}
}

func TestCampaignRetireGrid(t *testing.T) {
	for _, check := range []bool{false, true} {
		w := New()
		r := heldField(t, w, justiceClock(w))
		z := r.p[0].grid
		id := r.yard
		if z.posts[id] == nil || z.posts[id].Chain == nil || z.posts[id].Chain.War == nil {
			t.Fatal("missing title")
		}
		w.retireTitle(w.hub.Yards[id], *r.tm, "自毁完成")
		if check {
			z.checkYards(5)
		}
		z.advanceLinks(*r.tm)
		z.checkYards(10)
		if z.posts[id] != nil || z.objects[postID(id)] != nil || w.hub.Yards[id] != nil || w.hub.Watches[r.p[0].sector] != nil {
			t.Fatal("stale hub")
		}
		count := 0
		for _, k := range z.effects {
			if k.Victim == postID(id) && k.Effect == "shatter" {
				count++
			}
		}
		if count != 1 {
			t.Fatal("expected one shatter per observed removal", count)
		}
	}
}

func TestCampaignHistoryRoundTrip(t *testing.T) {
	w := New()
	r := heldField(t, w, justiceClock(w))
	h := &w.hub
	for i := 0; i < verdictLimit; i++ {
		h.recordEnd(h.Yards[r.yard], *r.tm+int64(i), "中枢恢复控制")
	}
	frozen := h.frozen()
	h.recordEnd(h.Yards[r.yard], *r.tm+verdictLimit, "中枢恢复控制")
	if len(h.Verdicts) != verdictLimit || h.Verdicts[0].End != *r.tm+1 || frozen.Verdicts[0].End != *r.tm || h.validVerdicts() != nil {
		t.Fatal("bad retention")
	}
	frozen.Verdicts[0].Tag = "<unsafe>"
	if frozen.validVerdicts() == nil {
		t.Fatal("bad tag")
	}
	frozen.Verdicts[0] = h.Verdicts[0]
	frozen.Verdicts[0].Result = "守住指挥网络"
	if frozen.validVerdicts() == nil {
		t.Fatal("missing nodes")
	}
	*r.tm += verdictLimit + 1
	r.reload(t)
	var view warReport
	if err := json.Unmarshal(r.warReport(r.p[1], *r.tm), &view); err != nil || len(view.History) != verdictLimit || view.History[0] != h.Verdicts[0] {
		t.Fatal("history reload", err)
	}
}
