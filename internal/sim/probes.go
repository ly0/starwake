package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"sort"
)

// While the array refreshes the client only receives the last observation.
// The saved scan is character-private, and the URL or UI cannot supply an
// unscanned waypoint. An exact result names a live formation, not a range.
type fixRecord struct {
	Hits    int    `json:"hits,omitempty"`
	Rank    int    `json:"rank,omitempty"`
	ID      int64  `json:"id"`
	Way     int    `json:"way"`
	Realm   int    `json:"realm"`
	Percent int    `json:"percent"` // hundredths
	Point   [3]int `json:"point"`   // 1/1000 AU
}
type surveyFlight struct {
	Queued             bool
	Rise, Move, Arrive int64
	Stops              [8]axis3
	Leg                [8]int64
	Sites              [8]aerial
	SampleAt           int64
	Marks              []echoRef
	Realm              int
	Current            [3]int
	Radius             int
	Finish             int64
	Speed              int
	Power              int
	Pinpoint           bool
	Probe              int
	Until              int64
	Count              int
}
type echoRef struct {
	Danger   string  `json:"danger,omitempty"`
	Hits     int     `json:"hits,omitempty"`
	Rank     int     `json:"rank,omitempty"`
	Code     string  `json:"code"`
	Title    string  `json:"title,omitempty"`
	Group    string  `json:"group,omitempty"`
	Percent  int     `json:"percent"`
	Point    [3]int  `json:"point"`
	Public   bool    `json:"public,omitempty"`
	Known    bool    `json:"known,omitempty"`
	Local    bool    `json:"local,omitempty"`
	Range    float64 `json:"distance,omitempty"`
	Form     string  `json:"form,omitempty"`
	Snapshot bool    `json:"snapshot,omitempty"`
	Entrance bool    `json:"entrance,omitempty"`
	stop     *traceStop
	site     surveySite
}
type surveySheet struct {
	Recon      *scanDesk          `json:"recon,omitempty"`
	Feed       *probeMeter        `json:"feed,omitempty"`
	Recovery   *salvagePanel      `json:"recovery,omitempty"`
	Lunar      *lunarConsole      `json:"lunar,omitempty"`
	Geometry   []aerial           `json:"geometry,omitempty"`
	Focused    bool               `json:"focused,omitempty"`
	Expires    int64              `json:"expires,omitempty"`
	Passages   []routeObservation `json:"passages,omitempty"`
	Type       string             `json:"type"`
	Time       int64              `json:"time"`
	Realm      int                `json:"realm"`
	Name       string             `json:"name"`
	Class      int                `json:"class"`
	Site       int                `json:"site"`
	Phenomenon int                `json:"effect"`
	Magnitude  int                `json:"magnitude,omitempty"`
	Probe      int                `json:"probe,omitempty"`
	Impulse    int                `json:"impulse"`
	Radius     int                `json:"radius"`
	Origin     [3]int             `json:"origin"`
	Ready      int64              `json:"ready"`
	Powered    bool               `json:"powered"`
	Array      int                `json:"array"`
	Can        []string           `json:"can"`
	Rows       []echoRef          `json:"rows"`
	Hole       *tunnelInfo        `json:"hole,omitempty"`
	Room       *roomDetails       `json:"room,omitempty"`
	Status     string             `json:"status,omitempty"`
	Done       string             `json:"done,omitempty"`
	Traces     []wakeReport       `json:"traces,omitempty"`
	Payload    stockpile          `json:"payload,omitempty"`
	Paths      []trailMessage     `json:"paths,omitempty"`
	Hold       int64              `json:"delay,omitempty"`
	Ward       int                `json:"ward"`
	Seats      int                `json:"seats"`
	Clearance  string             `json:"clearance,omitempty"`
	Limit      int                `json:"limit"`
	FlagAt     int                `json:"flagAt"`
}

func checkReadings(b []fixRecord, locks []polarRecord) bool {
	if len(b) > 384 || len(locks) > 128 {
		return false
	}
	for _, f := range b {
		if f.Hits < 0 || f.Hits > 8 || f.Rank < 0 || f.Rank > min(f.Hits, 4) || f.ID <= 0 || f.ID > 1<<52 || f.Percent <= 0 || f.Percent > 10000 || !knownRealm(f.Realm) || !farValid(hostStar(f.Realm), f.Way) || !withinArray(f.Point) {
			return false
		}
	}
	for _, r := range locks {
		if r.ID <= 0 || r.ID > 1<<52 || r.Side < 0 || r.Side > 1 || r.Until <= 0 || r.Until > 1<<52 {
			return false
		}
	}
	return true
}
func withinArray(pt [3]int) bool {
	for _, x := range pt {
		if x < -256000 || x > 256000 {
			return false
		}
	}
	return true
}
func (p *pilot) instrument(role string) bool {
	k := p.Equipment.Instruments[p.Active]
	if role == "probe" || role == "tracker" {
		a, n := p.pickProbe(0, role)
		return a != nil && n >= 4
	}
	return k.provides(role)
}
func (p *pilot) antenna() *article {
	for _, id := range p.Equipment.Instruments[p.Active][:8] {
		if a := product(id); a != nil && (a.Role == "deep" || a.Role == "scanner") {
			return a
		}
	}
	return nil
}

// A formation uses a single probe type. A large launcher can also load
// core probes, but core probes cannot resolve a player trace.
func (p *pilot) pickProbe(want int, role string) (*article, int) {
	launcher := p.antenna()
	var probe *article
	count := 0
	for _, id := range byBranch["kit"] {
		if want != 0 && want != id || p.Load[id] == 0 {
			continue
		}
		a := product(id)
		if a.Role != "probe" && a.Role != "tracker" || role != "" && a.Role != role || a.Role == "tracker" && (launcher == nil || launcher.Role != "deep") || p.unmet(a.Need) != "" {
			continue
		}
		n := min(8, p.Load[id])
		if probe == nil || n >= 4 && count < 4 || (n >= 4) == (count >= 4) && n*a.n("impulse") > count*probe.n("impulse") {
			probe, count = a, n
		}
	}
	return probe, count
}
func (p *pilot) sensorsOnline(want int) (bool, int, int, []string, *article) {
	var flags []string
	launcher := p.antenna()
	for _, k := range []string{"scanner", "deep", "tracker", "relic", "data", "hybrid", "gas", "shade"} {
		if p.instrument(k) {
			flags = append(flags, k)
		}
	}
	if want == 0 {
		if p.survey != nil {
			want = p.survey.Probe
		} else if p.feed.Count >= 4 {
			want = p.feed.Item
		}
	}
	probe, count := p.pickProbe(want, "")
	if probe != nil {
		if v := p.survey; v != nil && v.Probe == probe.ID {
			count = min(count, v.Count)
		} else if p.feed.Item == probe.ID && p.feed.Count >= 4 {
			count = min(count, p.feed.Count)
		}
	}
	ok := launcher != nil && p.subject(94) > 0
	if !ok || probe == nil {
		return ok, count, 0, flags, probe
	}
	power := probe.Stats["impulse"] * (1 + .02*float64(p.analysisGrade(probe))) * (1 + .01*launcher.Stats["sound"] + .03*float64(p.analysisGrade(launcher)))
	power *= (1 + .05*float64(p.subject(94))) * (1 + .05*float64(p.subject(98))) * p.mind.mult("array") * (1 + .03*float64(max(0, p.stats.Scan-1)))
	return ok, count, int(math.Round(power)), flags, probe
}
func (p *pilot) beginSweep(r *workRequest, now int64, listen bool) string {
	if r == nil || r.Slot < 0 || r.Slot > 7 || r.Mode != "spread" && r.Mode != "focus" {
		return "请选择探针阵型和半径"
	}
	pt := [3]int{r.X, r.Y, r.Z}
	if !withinArray(pt) {
		return "探针原点超出有效范围"
	}
	if p.survey != nil && (p.survey.Queued || p.survey.Finish > now || p.survey.SampleAt > 0) {
		return "阵列仍在分析"
	}
	if p.receiving() {
		return "抵达保护中，等待保护结束或主动显形后才能发射探针"
	}
	if p.Docked || p.crossing() || p.Action == "slip" || farKind(p.grid.info.Orbit) == abyss {
		return "请离港并结束当前航程"
	}
	if p.grid.behindCurtain(&p.ship, now) {
		return "消隐场内无法启动阵列"
	}
	ok, count, power, _, probe := p.sensorsOnline(r.Node)
	if !ok || count < 4 || probe == nil {
		return "请上线勘探仪并携带至少 4 枚同型号的适配探针"
	}

	base := p.antenna().Stats["cycle"] * .001
	seconds := int(math.Ceil(base * (1 - .05*float64(p.subject(94))) * (1 - .05*float64(p.subject(100)))))
	v := &surveyFlight{Realm: p.grid.realm(), Current: pt, Radius: probe.n("spread") << r.Slot, Speed: seconds, Power: power * count / 8, Pinpoint: r.Mode == "focus", Probe: probe.ID, Count: count}
	if !v.layout(r.Slot, r.Path) {
		return "请检查探针数量、半径和偏移量"
	}
	return p.prepareFlight(v, p.grid.world.gateTime(), listen)
}
func echoPosition(realm, way int) [3]int {
	v := reachPoint(hostStar(realm), way)
	scale := func(x float64) int { return int(math.Round(x / kmAU * 1000)) }
	return [3]int{scale(v.x), scale(v.y), scale(v.z)}
}
func (p *pilot) measure(s surveySite, finish bool) fixRecord {
	truePoint := echoPosition(s.Realm, s.Way)
	if farKind(s.Way) == trace {
		u := waySpace(p.sector, s.Origin)
		truePoint = [3]int{int(math.Round(u.x * 1000 / kmAU)), int(math.Round(u.y * 1000 / kmAU)), int(math.Round(u.z * 1000 / kmAU))}
	}
	sample := fixRecord{ID: s.ID, Way: s.Way, Realm: s.Realm, Point: truePoint}
	if s.public(p.grid.world.now()) {
		sample.Percent = 10000
		return sample
	}
	idx := slices.IndexFunc(p.Readings, func(f fixRecord) bool { return f.ID == s.ID && f.Realm == s.Realm && f.Way == s.Way })
	if idx >= 0 {
		sample = p.Readings[idx]
	}
	if p.grid.info.Orbit == s.Way {
		sample.Percent = 10000
		sample.Point = truePoint
	} else if !finish || sample.Percent == 10000 {
		return sample
	} else {
		w := p.survey
		reading := w.solve(axis3{float64(truePoint[0]), float64(truePoint[1]), float64(truePoint[2])})
		if reading.Hits == 0 {
			return sample
		}
		// A broad scan returns a noisy point. Re-centering then reducing the
		// radius improves coherence. Difficult patterns need stronger sensors.
		difficulty := 30. + float64(s.Tier*3)
		switch farKind(s.Way) {
		case aperture:
			difficulty = 29
		case dataVault, artifact, blackout:
			difficulty = 32 + float64(s.Tier)
		case chemicalLab:
			difficulty = 38 + float64(s.Tier*2)
		case digitalLab:
			difficulty = 46 + float64(s.Tier*2)
		case derelict:
			difficulty = 58 + float64(s.Tier*3)
		case trace:
			difficulty = 18
		}
		probe := product(w.Probe)
		if probe == nil || farKind(s.Way) == trace && probe.Role != "tracker" {
			return sample
		}
		found := reading.response(float64(w.Power)/difficulty, probe.Stats["spread"])
		if found <= sample.Percent {
			return sample
		}
		sample.Percent, sample.Hits, sample.Rank = found, reading.Hits, reading.Rank
		if found < 10000 {
			deviation := reading.Radius * .374 * probe.Stats["deviation"] / probe.Stats["spread"] * (1 - .05*float64(p.subject(99))) * (1 - .05*float64(p.subject(94)))
			for i := range sample.Point {
				v := float64(riftMix(int(s.ID)*37+w.Radius, i)%20001)/10000 - 1
				sample.Point[i] = truePoint[i] + int(math.Round(v*deviation))
			}
		}
	}
	if idx >= 0 && p.Readings[idx] == sample {
		return sample
	}
	if idx < 0 {
		if len(p.Readings) >= 384 {
			p.Readings = slices.Delete(p.Readings, 0, 1)
		}
		p.Readings = append(p.Readings, sample)
	} else {
		p.Readings[idx] = sample
	}
	p.dirty()
	return sample
}
func (p *pilot) scanRow(s surveySite, finish bool) echoRef {
	f := p.measure(s, finish)
	if f.Percent == 0 {
		f.Point = [3]int{}
	}
	row := echoRef{Hits: f.Hits, Rank: f.Rank, site: s, Code: tagFor(s.ID, s.Realm), Point: f.Point, Percent: f.Percent, Known: f.Percent >= 10000, Public: s.public(p.grid.world.now()), Local: farOrigin(p.grid.info.Orbit) == s.Way}
	if row.Known {
		way := s.Way
		if farKind(way) == trace {
			way = s.Origin
		}
		row.Range = orbitAU(p.sector, p.grid.info.Orbit, way)
	}
	row.Form = row.uncertainty()
	if row.Percent >= 2500 {
		row.Group = siteApproach(s.Way)
	}
	if row.Percent >= 7500 {
		row.Title = s.title()
		if laboratory(farKind(s.Way)) {
			row.Danger = "lab"
		}
		if s.Realm >= SectorCount && farKind(s.Way) != aperture {
			switch farKind(s.Way) {
			case artifact, dataVault, derelict:
				row.Danger = "archive"
				// Expose the type of the site, never the current status of a
				// secretly visited grid, or whether another ship has cleared it.
				if s.Reef > 0 || farKind(s.Way) == derelict || nightClass(s.Realm) >= 4 && nightClass(s.Realm) <= 6 {
					row.Danger = "guard"
				}
			case skirmish:
				row.Danger = "guard"
			case outcrop, frostField, nebula:
				if s.Realm != shelterRealm || farKind(s.Way) == nebula {
					row.Danger = "delayed"
				}
			}
		}
		if farKind(s.Way) == aperture {
			row.Title = "天然虫洞"
		}
		if farKind(s.Way) == trace {
			row.Title = "正在消散的深渊余迹"
		}
	}
	return row
}
func (h *clearingHouse) surveyReport(p *pilot, now int64, party []string) *surveySheet {
	realm := p.grid.realm()
	way := p.grid.info.Orbit
	q := &surveySheet{Type: "survey", Time: now, Realm: realm, Name: realmName(realm), Class: nightClass(realm), Site: way, Radius: 32000}
	if farKind(way) == abyss {
		q.Name = "深渊空间"
		q.Room = h.roomReport(p, now)
		q.Phenomenon = 0
		return q
	}
	q.Recon = h.scanPanel(p, now)
	q.Recovery = h.recoverySheet(p, now, party)
	q.Lunar = p.grid.lunarReport(p, now)
	q.Phenomenon, q.Magnitude = nightField(realm)
	q.Passages = p.routeSurvey(now)
	want := 0
	ms := p.grid.world.gateTime()
	p.advanceTubes(ms)
	if p.survey != nil {
		want = p.survey.Probe
	}
	var probe *article
	q.Powered, q.Array, q.Impulse, q.Can, probe = p.sensorsOnline(want)
	if probe == nil && want != 0 {
		p.survey = nil
		q.Powered, q.Array, q.Impulse, q.Can, probe = p.sensorsOnline(0)
	}
	if probe != nil {
		q.Probe = probe.ID
		q.Radius = probe.n("spread") << 7
	}
	q.Feed = p.probeStatus(ms)
	finish := false
	if p.survey != nil {
		w := p.survey
		q.Expires = w.Until
		q.Ready = w.Finish
		q.Origin = w.Current
		q.Geometry = w.Sites[:w.Count]
		q.Focused = w.Pinpoint
		q.Radius = w.Radius
		if now >= w.Finish || w.Realm != realm || p.Docked || !q.Powered || q.Array < 4 {
			finish = !w.Queued && !p.grid.behindCurtain(&p.ship, now) && now >= w.Finish && w.Finish != 0 && w.Realm == realm && !p.Docked && q.Powered && q.Array >= 4
			q.Ready = w.SampleAt
			if q.Ready != 0 {
				finish = false
			}
		}
	}
	if farKind(way) != abyss {
		for _, site := range h.sitesIn(realm, p.ID, now) {
			row := p.scanRow(site, finish)
			if farKind(site.Way) == prismField && site.Frontier.First == 0 && row.Known {
				site.discover(now)
				h.setSite(site)
				row.site = site
			}
			q.Rows = append(q.Rows, row)
		}
		for _, hole := range h.lanes(realm, now) {
			side := 0
			if hole.Ends[0].Realm != realm {
				side = 1
			}
			m := hole.Ends[side]
			s := surveySite{ID: hole.ID, Realm: m.Realm, Way: m.Way}
			q.Rows = append(q.Rows, p.scanRow(s, finish))
			if way == m.Way {
				v := hole.observation(p, side, now)
				q.Hole = &v
			}
		}
	}
	if q.Ready == 0 && p.survey != nil {
		p.survey.Finish = 0
	}
	q.Room = h.roomReport(p, now)
	h.travelLog(q, p, finish, now)
	if v := p.survey; v != nil && v.Realm == realm && v.Until > now && !p.Docked {
		for _, row := range v.Marks {
			if row.stop != nil {
				row.Local = row.stop.way == way
			}
			q.Rows = append(q.Rows, row)
		}
	}
	sort.SliceStable(q.Rows, func(i, j int) bool { return q.Rows[i].Code < q.Rows[j].Code })
	return q
}
func (w *World) explore(id string, c Command) []byte {
	// Passage is a membership change. Keep the same order as Tick and
	// Capture. Sensor-only reads take shared membership + their own grid.
	transfer := c.Op == "explore" && (c.Mode == "bridge" || c.Mode == "through" || c.Mode == "abyss" || c.Mode == "exit" || c.Mode == "joinAbyss")
	if transfer {
		w.mu.Lock()
		defer w.mu.Unlock()
	} else {
		w.mu.RLock()
		defer w.mu.RUnlock()
	}
	p := w.registry[id]
	if p == nil {
		return nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	now := w.now()
	out := h.surveyReport(p, now, c.Party)
	if c.Op == "explore" {
		msg := ""
		if p.nearFlight != nil {
			msg = "请先收回登陆舰"
		} else if p.hospital != 0 {
			msg = "正在转往医疗母港"
		} else if transfer && p.handoffLeft() > 0 {
			msg = p.changeReason()
		} else if (transfer || c.Mode == "step") && p.siphoning() {
			msg = p.heldReason()
		} else if (c.Mode == "bridge" || c.Mode == "through") && p.TransferUntil > now {
			msg = "切换载具期间不能过门，可先跃迁"
		} else if p.inCapsule() && !capsuleRoute(c.Mode) {
			msg = "太空舱仅供航行，无法使用舰载设备"
		} else if p.Shuttle.Total > 0 {
			msg = "请等候抵达或取消行程"
		} else if c.Origin != p.sector+1 || c.Item != z.info.Orbit {
			msg = "当前星系或轨道已变化"
		} else if p.fastening(now) && c.Mode != "recall" && c.Mode != "pulse" && c.Mode != "save" {
			msg = "分析台连接中，暂不能转场"
		} else if p.surveyHidden(c) {
			msg = "请先解除光隐，既有探针阵列仍可重新布阵"
		} else if p.SlingMS > 0 && c.Mode != "recall" {
			msg = "转接完成后才能操作"
		} else {
			switch c.Mode {
			case "surveyPost", "readPost", "assistPost", "releasePost":
				msg = h.scanOrder(p, c, now)
			case "moonCourse", "moonAim", "moonLaunch", "moonClear":
				msg = z.lunarCommand(p, c, now)
			case "takeWreck", "freeWreck", "stripWreck":
				msg = z.recoveryOrder(h, p, c, now)
			case "phaseLink":
				msg = z.connectPrism(p, h, c, now)
			case "shade":
				msg = z.shadeOrder(p, c)
			case "pulse", "launchProbes":
				msg = p.beginSweep(c.Work, now, c.Mode == "pulse")
			case "chargeProbes", "unloadProbes", "autoProbes":
				msg = p.checkMagazine(c, w.gateTime())
			case "recall":
				p.survey = nil
			case "kiosk":
				msg = z.callKiosk(p, c)
			case "shelter":
				msg = z.callShelter(p, c)
			case "planet":
				msg = z.callOnPlanet(p, c.Value, c.Slot, c.RangeKM)
			case "bridge":
				msg = w.takeBridge(p, h, c, now)
			case "castPoint":
				msg = z.flyToCast(p, c, now)
			case "yard":
				msg = z.callOnYard(p, c.Ref, now, c.RangeKM)
			case "through":
				msg = w.takeTunnel(p, h, c.Ref, now)
			case "dispatch":
				msg = h.dispatch(p, c, now)
			case "journal":
				msg = h.departClue(p, c, now)
			case "warp":
				i := slices.IndexFunc(out.Rows, func(x echoRef) bool { return x.Code == c.Target })
				if i < 0 || !out.Rows[i].Known {
					msg = "需获得 100% 探测精度"
					break
				}
				if out.Rows[i].Snapshot {
					msg = z.visitSignal(p, out.Rows[i], c.RangeKM)
					break
				}
				way := out.Rows[i].site.Way
				if farKind(way) == trace {
					msg = z.followTrace(p, out.Rows[i].site)
					break
				}
				if !z.pathAllowed(p, way) || !z.departSignal(p, way, c.RangeKM) {
					msg = "当前无法跃迁至该目标"
					break
				}
			case "save":
				if len(p.Markers) >= bookmarkLimit || !farAddress(z.info.Orbit) || farKind(z.info.Orbit) == abyss || p.crossing() || p.Docked || p.Action == "slip" {
					msg = "当前位置不可保存或航标已满"
					break
				}
				name := clean(c.Note, 24)
				if name == "" {
					name = reachNames[farKind(z.info.Orbit)] + " · " + out.Name
				}
				if len([]byte(name)) > 96 {
					msg = "航标名称过长"
					break
				}
				p.Markers = append(p.Markers, bookmark{z.info.Orbit, p.sector, name, p.ship.X, p.ship.Y, p.ship.Z})
				p.dirty()
			default:
				msg = w.roomOrder(p, c, now)
			}
		}
		h.closeReader(p, now, false)
		out = h.surveyReport(p, now, c.Party)
		if msg != "" {
			out.Status = msg
			p.notice(msg)
		} else {
			out.Done = c.Mode
			switch c.Mode {
			case "shade", "pulse", "launchProbes", "moonLaunch", "surveyPost", "takeWreck", "stripWreck", "phaseLink":
				p.uncover()
			}
		}
		p.fresh, z.fresh = true, true
	}
	data, err := json.Marshal(out)
	if err != nil {
		panic(fmt.Sprintf("survey: %v", err))
	}
	return data
}
