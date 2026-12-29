package sim

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

// A time-shifted, isolated solar system for Chrome's longer end-to-end
// journeys. Only the test binary can create one. No gameplay timeouts,
// permissions or deploy restrictions are relaxed in the play server.
func TestChartWalkthrough(t *testing.T) {
	path := os.Getenv("SW_TEST_CHART")
	if path == "" {
		t.Skip("invoked by the browser harness")
	}
	if os.Getenv("SW_TEST_STAGE") == "overfallProof" {
		exportOverfall(t, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "graniteProof" {
		exportGraniteSurvey(t, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "hoofProof" {
		exportHooves(t, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "lifeProof" {
		exportBiota(t, path)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "cameraProof" || strings.HasPrefix(stage, "cameraProof/") {
		exportCameraPasses(t, path, strings.TrimPrefix(stage, "cameraProof/"))
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "terrainProof" {
		exportTerrainProof(t, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "limbAtlas" {
		projectLimbAtlas(t, path)
		return
	}
	w := New()
	clock := justiceClock(w)
	*clock = time.Now().Unix() - anchorWeek - 86400 - 1800 - 3600
	if os.Getenv("SW_TEST_STAGE") == "autowell" {
		*clock -= anchorWeek + 2700 + 7200
	}
	if os.Getenv("SW_TEST_STAGE") == "moonworks" {
		*clock -= anchorWeek + 900 + 86400 + 900 + 1 + 6*86400 + 30
	}
	if os.Getenv("SW_TEST_STAGE") == "pier" {
		*clock -= 10 * 86400
	}
	if os.Getenv("SW_TEST_STAGE") == "mill" {
		*clock -= 100000
	}
	if os.Getenv("SW_TEST_STAGE") == "prism" {
		*clock -= 72120
	}
	ids := []string{"ua111111111111111", "ub222222222222222"}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "grading" || stage == "gradeHold" {
		*clock = time.Now().Unix() - anchorWeek - 86400 - 900 - 3600
		a, p, _ := gradingFixture(t, w, clock, ids, stage == "gradeHold")
		*clock = time.Now().Unix()
		saveChartFixture(t, w, path, p, a)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "berthwatch" {
		*clock = time.Now().Unix()
		p, q := berthwatchPair(t, w)
		saveChartFixture(t, w, path, p, q)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "limiter" || stage == "limiterDock" || stage == "limiterGuard" {
		*clock = time.Now().Unix()
		fieldPair(t, w, path, ids, stage)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "wingCombat" || stage == "wingDepot" || stage == "wingCivil" || stage == "wingRelief" {
		*clock = time.Now().Unix()
		a, b, _ := garrisonPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "labProbe" || stage == "labWork" || stage == "labMirror" || stage == "labWatch" {
		*clock = time.Now().Unix()
		a, b := labPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "dewglass" || stage == "firedamp" {
		*clock = time.Now().Unix()
		a, b, _ := cloudbankPair(t, w, ids, stage == "firedamp")
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "componentLab" {
		*clock = time.Now().Unix()
		a, b, _ := machineShop(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "deckWorks" {
		*clock = time.Now().Unix()
		a, b, _ := deckWorksPair(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "reclaimBench" {
		*clock = time.Now().Unix()
		a, b, _ := reclaimerPair(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "materialDesk" {
		*clock = time.Now().Unix()
		a, b, _ := materialPilot(t, w, ids, true)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "clinicDose" {
		*clock = time.Now().Unix()
		p := slotPilot(t, w, ids[0], 0, 0)
		p.Credits = 1000000000
		trader := slotPilot(t, w, ids[1], 0, 0)
		stageOrder(w, trader, trader.berth(), stockpile{6446: 1})
		doDeck(t, w, trader, 6446, workRequest{Action: "ask", Price: 4027, Days: 7, Count: 1})
		saveChartFixture(t, w, path, p, trader)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "formulary" {
		*clock = time.Now().Unix()
		a, b := formularyPair(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "retorts" {
		*clock = time.Now().Unix()
		a, b, _ := retortPair(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "workcell" || stage == "reactionCell" {
		*clock = time.Now().Unix()
		a, b, _ := workcellPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "trimDock" || stage == "trimLive" {
		*clock = time.Now().Unix()
		a, b, _ := trimPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "opticsRange" || stage == "opticsDock" {
		*clock = time.Now().Unix()
		a, b, _ := opticsPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "rippleBlind" || stage == "rippleWeb" || stage == "rippleBubble" || stage == "rippleDamp" || stage == "rippleGuard" || stage == "rippleDrain" {
		*clock = time.Now().Unix()
		a, b, _ := ripplePair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "signalRack" || stage == "signalReach" || stage == "signalFocus" || stage == "signalGuard" {
		*clock = time.Now().Unix()
		a, b, _ := signalPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "arcChain" || stage == "arcCivil" || stage == "arcLaw" || stage == "arcBasic" {
		*clock = time.Now().Unix()
		a, b, _ := arcPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "flak" || stage == "flakStore" || stage == "flakSafe" || stage == "flakDry" || stage == "flakHalf" {
		*clock = time.Now().Unix()
		a, b, _ := gunRingPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "pierDuty" || stage == "pierRisk" {
		*clock = time.Now().Unix()
		p, q := pierPartners(t, w, ids)
		if stage == "pierRisk" {
			x := w.hub.Yards[p.Citadel].clone()
			x.Policy = "private"
			w.hub.publishYard(x)
			shoreRange(q, x, 6.5)
			q.castLoose()
		}
		saveChartFixture(t, w, path, p, q)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "wall" || stage == "wallGuard" || stage == "wallStore" || stage == "wallAccess" {
		*clock = time.Now().Unix()
		a, b, _ := dockPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "bomb" || stage == "bombDock" || stage == "bombDrain" || stage == "bombGuard" {
		*clock = time.Now().Unix()
		a, b := dropPair(t, w, ids, stage)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "refraction" {
		*clock = time.Now().Unix()
		a, b := atelierPair(t, w, ids)
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "radial" || stage == "radialDock" || stage == "radialWear" || stage == "radialBan" {
		*clock = time.Now().Unix()
		sys := 1090
		if stage == "radialBan" {
			sys = 0
		}
		a, b := dictorPair(t, w, ids, sys, 100, 0, true)
		switch stage {
		case "radial":
			pulseFit(t, a, 8210, 8159, 8214, 8214, 8214, 8214, 8188)
			b.Credits = 480000000
			readyDictor(t, w, b, 53, broadSphere)
			systemsAway(t, w, a, 36, 22)
			systemsAway(t, w, b, 40, 22)
			a.ship.Z, b.ship.Z = 9, 9
		case "radialWear":
			pulseFit(t, a, 8159, -8159)
			a.Equipment.Wear[a.Active][0] = 73
			a.Equipment.Wear[a.Active][1] = 100
		case "radialBan":
			pulseFit(t, a, 8257, 8159)
			systemsAway(t, w, a, 20, 2)
			a.ship.X = a.grid.port.X + a.ship.rim() + a.grid.port.rim() + 3
			a.ship.Y, a.ship.Z = a.grid.port.Y, a.grid.port.Z
		}
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "sphereDock" || stage == "sphere" || stage == "sphereWeb" || stage == "sphereBanned" {
		*clock = time.Now().Unix()
		round, sys := broadSphere, 1090
		switch stage {
		case "sphereDock":
			round = 0
		case "sphereWeb":
			round = washSphere
		case "sphereBanned":
			sys = 0
		}
		a, b := dictorPair(t, w, ids, sys, 52, round, stage == "sphereDock")
		if stage == "sphere" {
			supplyShip(t, a, washSphere, 10)
			supplyShip(t, a, narrowSphere, 7)
		}
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "stability" || stage == "stabilityDock" {
		*clock = time.Now().Unix()
		a, b := stablePair(t, w, ids, stage == "stabilityDock")
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "nullifier" {
		a, b, _ := screenTrial(t, w, clock, 23)
		saveChartFixture(t, w, path, b, a)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "interception" {
		a, b, c, _ := fieldExercise(t, w, clock)
		saveChartFixture(t, w, path, a, b, c)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "campaign-"); ok {
		campaignChart(t, w, clock, path, mode)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "precinct-"); ok {
		var trial *relayTrial
		switch mode {
		case "transfer", "ports":
			var guestPort *stead
			trial, _, guestPort = precinctPilot(t)
			if mode == "transfer" {
				q := trial.p[1]
				trial.Command(q.ID, Command{Op: "undock"})
				steps(trial.World, q.PortClock.Hold)
				visitHook(t, trial.World, q, guestPort, guestPort.rim()+1)
				orderCitadel(trial.World, q, guestPort)
				untilMoored(t, trial.World, q, guestPort)
			}
			if mode == "ports" {
				trial.Command(trial.p[0].ID, Command{Op: "undock"})
			}
		case "map", "delivery":
			trial, _, _ = precinctFixture(t)
			if mode == "delivery" {
				p := trial.p[0]
				p.equip(Command{Op: "purchase", Item: 5}, *trial.tm, 0)
				p.equip(Command{Op: "board", Item: 5}, *trial.tm, 0)
				doDeck(t, trial.World, p, 5333, workRequest{Action: "yardLoad", Count: 1})
				p.grid.command(p, Command{Op: "undock"})
			}
		default:
			t.Fatal("scene", mode)
		}
		saveChartFixture(t, trial.World, path, trial.p...)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "plot-"); ok {
		r, _ := charterPlot(t, mode == "field")
		saveChartFixture(t, r.World, path, r.p...)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "harbor-range" {
		r := harborTrial(t)
		saveChartFixture(t, r.World, path, r.p...)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "radio-"); ok {
		radioChart(t, path, mode)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "recon-"); ok {
		reconFixture(t, path, mode)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "relief-"); ok {
		repairChart(t, path, mode, ids[0])
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "relay-"); ok {
		if mode == "anchor" {
			r := buildRelays(t, 0)
			x := r.hub.Yards[r.post[0]]
			r.hub.dismissPost(x, *r.tm)
			stageOrder(r.World, r.p[0], x.Realm, stockpile{relayItem: 1})
			saveChartFixture(t, r.World, path, r.p...)
			return
		}
		if mode == "yard" {
			r := buildRelays(t, 1)
			saveChartFixture(t, r.World, path, r.p...)
			return
		}
		r := buildRelays(t, 2)
		if mode == "loss" {
			a := r.hub.Network.Alliances[r.league]
			r.removeSignatory(a, r.g[2], *r.tm, "迁离")
			x := r.hub.Yards[r.post[0]]
			x.Drive.Sent, x.Drive.Last, x.Drive.Charge, x.Drive.Stamp = 29, 60000, 12800, *r.tm
		}
		if mode == "oneway" {
			r.hub.Yards[r.post[1]].Policy = "corp"
		}
		r.at(r.p[0], 0)
		steps(r.World, 4)
		saveChartFixture(t, r.World, path, r.p...)
		return
	}
	if mode, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "silo-"); ok {
		r := siloField(t, w, clock, mode != "strike")
		if mode == "cargo" {
			*clock -= 300
			r.openBeam(t, 1)
			*clock += 300
			steps(w, 5)
			if len(w.hub.Wrecks) != 1 {
				t.Fatal("cargo")
			}
			for _, wreck := range w.hub.Wrecks {
				nearLoss(r.p[0], r.p[0].grid.find(wreck.entityID()), 2)
			}
		}
		saveChartFixture(t, w, path, r.p...)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "orbital" {
		r := orbitalTrial(t, w, clock)
		saveChartFixture(t, w, path, r.p...)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "stellar" {
		p := supplyPrimary(t, w, clock)
		saveChartFixture(t, w, path, p)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "mandate" {
		r := charterField(t, w, clock, 80, 80, 80)
		saveChartFixture(t, w, path, r.p...)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "defense" {
		defenseChart(t, w, clock, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "workforce" {
		workforceChart(t, w, clock, path)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "substation" {
		p, _ := dispatchPort(t, w, clock, ids[0])
		saveChartFixture(t, w, path, p)
		return
	}
	if scene, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "treaty-"); ok {
		allianceChart(t, w, clock, path, ids, scene)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "officers" {
		*clock = time.Now().Unix() - 60
		a := slotPilot(t, w, ids[0], 0, 0)
		b := slotPilot(t, w, ids[1], 0, 0)
		g := found(t, w, a, "TIDE")
		w.affiliate(g, b.ID, 2)
		g.Establishment = [4]int{}
		for _, k := range managerCourses {
			a.Institute.Injected[k] = true
			a.Institute.Points[k] = courseThreshold(k, 5)
		}
		b.Credits = 1_000_000_000
		saveChartFixture(t, w, path, a, b)
		return
	}
	if stage, ok := strings.CutPrefix(os.Getenv("SW_TEST_STAGE"), "plant"); ok {
		code, converted := strings.CutSuffix(stage, "-built")
		item, err := strconv.Atoi(code)
		if err != nil {
			t.Fatal(err)
		}
		plantChart(t, w, clock, path, ids, item, converted)
		return
	}
	if operationFixture(t, w, clock, path, ids[0], os.Getenv("SW_TEST_STAGE")) {
		return
	}
	if systemScene(t, w, clock, path, ids, os.Getenv("SW_TEST_STAGE")) {
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "portbook" {
		*clock = time.Now().Unix() - 600
		portBookChart(t, w, path, ids, clock)
		return
	}
	if stage := os.Getenv("SW_TEST_STAGE"); stage == "spectrum" || stage == "spectrumDock" {
		*clock = time.Now().Unix()
		a := signalPilot(t, w, ids[0], 7345, 7347, 7353)
		b := signalPilot(t, w, ids[1], 7368, 7365, 7349)
		b.ship.X += 5
		if stage == "spectrumDock" {
			a.grid.dock(a)
			b.grid.dock(b)
		} else {
			a.Law.Rights[0] = engagement{b.ID, *clock + 300}
			b.Law.Rights[0] = engagement{a.ID, *clock + 300}
		}
		saveChartFixture(t, w, path, a, b)
		return
	}
	if os.Getenv("SW_TEST_STAGE") == "archives" {
		a, _ := archivedPort(t, w, ids[0], 316)
		b := slotPilot(t, w, ids[1], 316, 0)
		*clock = time.Now().Unix() - 3
		saveChartFixture(t, w, path, a, b)
		return
	}
	a := slotPilot(t, w, ids[0], 0, 0)
	sectorB := 0
	if os.Getenv("SW_TEST_STAGE") == "signal" || os.Getenv("SW_TEST_STAGE") == "prism" {
		sectorB = 240
	}
	b := slotPilot(t, w, ids[1], sectorB, 0)
	found(t, w, a, "TIDE")
	a.Credits = 1000000000
	b.Credits = 1000000000
	*clock += anchorWeek
	r := workRequest{Action: "yardDeploy", Mode: "public", Planet: 1, Slot: 7, Price: 4, Aim: "望舒 · 外环公共港"}
	acquire(t, w, a, 5333, 1)
	site := authorizeYard(t, w, a, 5333, r)
	*clock = site.Finish
	key := matchArticle("heart", func(v article) bool { return v.n("key") == site.coreType() })
	acquire(t, w, a, key, 1)
	doDeck(t, w, a, key, workRequest{Action: "yardCore", Ticket: site.ID})
	*clock += 900
	acquire(t, w, a, 7017, 9000)
	doDeck(t, w, a, 7017, workRequest{Action: "yardFuel", Ticket: site.ID, Count: 9000})
	for i, id := range []int{5406, pickArticle("service", "forge")} {
		acquire(t, w, a, id, 1)
		doDeck(t, w, a, id, workRequest{Action: "yardFit", Ticket: site.ID})
		doDeck(t, w, a, id, workRequest{Action: "yardEnable", Ticket: site.ID, Node: i})
	}
	a.Ranks[harbors.Courses[24].Bridge-1] = 1
	for _, k := range []int{5370, 5462, 6606, 5006, 7017, 7020, 7022, 7024, 5341} {
		acquire(t, w, a, k, 12)
	}
	*clock += 3600
	stage := os.Getenv("SW_TEST_STAGE")
	if (stage == "rail" || stage == "code" || stage == "launch" || stage == "abyss" || stage == "lantern" || stage == "beadring") && os.Getenv("SW_TEST_FIT") != "stock" {
		// Common fitted frigate with trained core support, all acquired at
		// actual prices through the normal fitting validation.
		for i, n := range map[int]int{2: 3, 3: 3, 4: 3, 15: 2, 16: 1, 17: 2} {
			a.Ranks[i] = n
		}
		a.setStats()
		v := fittedShip{Primary: 1, Slots: [equipmentSlots]uint8{0: 21, 1: 21, 8: 42, 9: 40, 16: 33, 17: 35, 24: 49, 25: 54, 26: 54}}
		fitNow(t, w, a, v)
		a.Shield, a.Hull = a.MaxShield, a.MaxHull
	}
	switch stage {
	case "yard":
	case "lantern", "beadring":
		form := 6
		if stage == "beadring" {
			form = 2
		}
		if raw := os.Getenv("SW_LANDMARK"); len(raw) == 1 && raw[0] >= '1' && raw[0] <= '9' {
			form = int(raw[0] - '0')
		}
		f := landmark(t, w, form)
		target := f.Realm
		for i, p := range []*pilot{a, b} {
			p.grid.command(p, Command{Op: "undock"})
			w.shiftRealm(p, mouth{target, f.Way}, float64(8+i*4))
		}
		steps(w, 3)
	case "casualty", "resurrection":
		// Synthetic accounts in a quiet high-security grid. Use the actual
		// combat loss and checkpoint paths, not an injected wreck or UI reply.
		*clock = time.Now().Unix() - 13
		w.Rename(a.ID, "星海试航员")
		w.Rename(b.ID, "云海行者")
		a.deliverHull(192)
		w.Command(a.ID, Command{Op: "board", Item: 192})
		for i, p := range []*pilot{a, b} {
			w.Command(p.ID, Command{Op: "undock"})
			if p.Docked {
				t.Fatal("undock", p.notices)
			}
			p.course("move", "")
			p.ship.X, p.ship.Y, p.ship.Z = 44+float64(i*15), 28, 7
			p.stop()
		}
		if a.Active != 192 || a.grid.info.Security < .5 {
			t.Fatal("expected Titan and empire space")
		}
		a.Cargo = 73
		a.adjust(ice, 7)
		a.grid.hitPilot(a, 75, &Entity{Kind: "raider", Name: "铁鸢 · 追猎舰"})
		v := lossTarget(t, w, a, b)
		nearLoss(b, v, 1.25)
		if stage == "resurrection" {
			a.grid.hitPilot(a, 900, &b.ship)
			w.Tick(nil)
			if !a.Docked || !a.inCapsule() {
				t.Fatal("no medical ward")
			}
		}
	case "drifters":
		*clock = time.Now().Unix() - 90
		a.Ranks[3] = 3
		a.installFaculty(a.academyCopy(*clock))
		a.Institute.Bank = 1000000
		teachDeck(t, w, a, 40, 5)
		doDeck(t, w, a, firstTool+1, workRequest{Action: "rackMount", Page: "survey", Mode: "buy", Slot: 2})
		f := landmark(t, w, 6)
		for i, p := range []*pilot{a, b} {
			p.grid.command(p, Command{Op: "undock"})
			w.shiftRealm(p, mouth{f.Realm, f.Way}, float64(i+4))
		}
		steps(w, 12)
		beatSurvey(t, w, a)
		steps(w, 6)
		v := a.grid.space.finds[0]
		alongsideWreck(a, v, 3.1)
		alongsideWreck(b, v, 2.12)
	case "clinicward":
		a.registerAt(EnrollmentChoice{3, 1, 2}, schools.Landings[2], *clock, true)
		w.shiftRealm(a, mouth{shelterRealm, shelterWay(3)}, 4)
		a.grid.dock(a)
		doDeck(t, w, a, 0, wardTo("here", a.berth()))
		w.shiftRealm(a, mouth{0, 0}, 0)
		a.grid.dock(a)
		stageLocker(t, w, a)
		w.shiftRealm(a, mouth{shelterRealm, shelterWay(1)}, 4)
		a.grid.dock(a)
	case "consulate":
		a.grid.command(a, Command{Op: "undock"})
		if !a.rewardCargo(archiveKey, 360) || !a.rewardCargo(annals, 255) {
			t.Fatal("currencies")
		}
		w.shiftRealm(a, mouth{consulateRealm, kioskWay(0)}, 4.7)
		steps(w, 5)
	case "bookroom":
		*clock = time.Now().Unix() - 210
		for _, p := range []*pilot{a, b} {
			p.grid.command(p, Command{Op: "undock"})
		}
		lanes := w.hub.lanes(shelterRealm, *clock)
		w.shiftRealm(a, lanes[0].Ends[0], 4)
		w.shiftRealm(b, lanes[1].Ends[0], 4)
		steps(w, 4)
		folder := pinCommand(t, w, a, "create", locationRequest{Name: "沉舟海 · 东行", Shared: true}, true).Selected
		pinCommand(t, w, a, "here", locationRequest{Folder: folder, Revision: 1, Name: "远岸 01", TTL: 172800, Memo: "接近至 5 km 后再核对质量和返航极化"}, true)
		*clock += 210
	case "shelter":
		for _, p := range []*pilot{a, b} {
			p.grid.command(p, Command{Op: "undock"})
		}
		lane := w.hub.lanes(shelterRealm, *clock)[0]
		w.shiftRealm(a, lane.Ends[0], 4)
		w.shiftRealm(b, mouth{shelterRealm, shelterWay(0)}, 5)
		b.grid.dock(b)
		acquire(t, w, b, 7017, 21)
		doDeck(t, w, b, 7017, workRequest{Action: "ask", Price: 19, Count: 17, Days: 1})
		steps(w, 4)
	case "autowell":
		a.Credits = maxBalance / 2
		f := primeWell(t, w, a, clock, 4000, 2600)
		*clock += 7200
		w.shiftRealm(b, mouth{240, 0}, 4)
		b.grid.dock(b)
		permit := yardCall(f, "yardGuest")
		permit.Slot = 1
		permit.Aim = b.ID
		doDeck(t, w, a, 0, permit)
	case "moonworks":
		f := manualSite(t, w, a, clock, 6000)
		for _, part := range []int{5424, 5425} {
			acquire(t, w, a, part, 1)
			doDeck(t, w, a, part, yardCall(f, "yardFit"))
		}
		start := yardCall(f, "yardMine")
		start.Days = 6
		doDeck(t, w, a, 0, start)
		*clock = w.hub.Yards[f.ID].Cultivation + 30
		a.grid.command(a, Command{Op: "undock"})
		b.grid.command(b, Command{Op: "undock"})
		w.shiftRealm(a, mouth{f.Realm, f.Way}, 7.5)
		w.shiftRealm(b, mouth{f.Realm, f.Way}, 7)
		steps(w, 10)
		if a.grid.strata.Ray == [3]int{} {
			t.Fatal("no ray")
		}
	case "lunascope":
		w.shiftRealm(a, mouth{240, 0}, 4)
		a.grid.dock(a)
		kitMoon(t, w, a, true)
		w.shiftRealm(a, mouth{240, moonWay(240, 1, 1)}, 6)
		steps(w, 5)
	case "pier":
		denID, _ := denWorld()
		w.shiftRealm(a, mouth{denID, 0}, 4)
		a.grid.dock(a)
		hook, x := preparePier(t, w, a, clock, 5035)
		visitHook(t, w, a, hook, 9)
		b.grid.command(b, Command{Op: "undock"})
		visitHook(t, w, b, hook, 9)
		*clock = time.Now().Unix()
		steps(w, 5)
		if x := w.hub.yard(x.ID, *clock); x.Den.Disorder < 40 || len(w.hub.denChart(x, *clock).Tasks) == 0 {
			t.Fatal("missing offer", x.Den)
		}
	case "prism":
		w.shiftRealm(a, mouth{240, 0}, 4)
		a.grid.dock(a)
		rigSurvey(t, w, a, 7)
		*clock = time.Now().Unix() - 72120
		_, x := installPrism(t, w, a, clock)
		a.ship.X, a.ship.Y, a.ship.Z = x.Pad[0]+1, x.Pad[1], x.Pad[2]
		b.grid.command(b, Command{Op: "undock"})
		*clock = time.Now().Unix()
		steps(w, 6)
		if a.grid.lode.Stage != 3 || b.grid.prismBeacon.Code == "" {
			t.Fatal("public")
		}
	case "mill":
		w.shiftRealm(a, mouth{240, 0}, 4)
		a.grid.dock(a)
		a.Credits = maxBalance / 2
		x := buildRefinery(t, w, a, clock)
		*clock = time.Now().Unix()
		if !x.service("refine", *clock) {
			t.Fatal("refinery not online", x.Finish, *clock)
		}
		st := w.hub.Markets.account(a.ID).at(a.berth())
		// Receive a lot compressed in space by a working industrial
		// core and moon compressor. Refineries can only process it.
		batch := moonPressForAssay(t)(7195, 300)
		for k, n := range map[int]int{7135: 1200, 7074: 300, 7146: 400, 7154: 1, 7138: 5000, 7195: 200, batch: 300} {
			st.addTraded(k, n)
		}
		teachDeck(t, w, a, 116, 2)
	case "cabinet":
		acquire(t, w, a, 5024, 1)
	case "spindle", "brood", "matrix":
		w.shiftRealm(a, mouth{240, 0}, 4)
		a.grid.dock(a)
		*clock = time.Now().Unix() - 90
		if stage == "brood" || stage == "matrix" {
			*clock -= 350
		}
		x := prepareTower(t, w, a, 5001)
		if stage != "spindle" {
			*clock = x.Finish
			doDeck(t, w, a, 0, workRequest{Action: "yardLink", Ticket: x.ID})
			if stage == "matrix" {
				*clock += 240
				for _, boundary := range x.thresholds() {
					*clock += int64(boundary - w.hub.Yards[x.ID].Field.Seconds)
					a.grid.checkYards(5)
					for _, e := range a.grid.space.raid.units {
						a.grid.hitInvader(a, &e.Entity, 100000)
					}
				}
				at := w.hub.Yards[x.ID].clone()
				at.Born -= 1400
				at.Finish -= 1400
				at.Field.Linked -= 1400
				at.Field.Last = time.Now().Unix() - int64(x.analysisTime()-at.Field.Seconds) - 3
				w.hub.publishYard(at)
				*clock = time.Now().Unix()
				a.grid.checkYards(15)
			}
		}
	case "veil":
		dressShade(t, w, a, 7117)
		provideTrace(t, w, b)
		standAt(b, 56)
	case "signal":
		prepareSkipper(t, w, a, 5)
		*clock -= 90
		deployFlare(t, w, b, 5013)
		*clock += 90
	case "leap":
		*clock -= 120
		teachDeck(t, w, a, 3, 1)
		openMoor(t, w, a, 5020)
		a.face = heading{9000, 0}
		*clock += 120
	case "depot":
		*clock -= 110
		acquire(t, w, a, 7067, 1)
		for _, id := range []int{6606, 7067} {
			doDeck(t, w, a, id, workRequest{Action: "load", Count: 1})
		}
		openMoor(t, w, a, 5006)
		*clock += 110
	case "galleries":
		// Chrome fixture for the five launch galleries. No privileges or
		// items from this synthetic account exist in the live server.
		*clock = time.Now().Unix()
		a.grid.command(a, Command{Op: "undock"})
		w.shiftRealm(a, mouth{1, 0}, 28)
		a.grid.dock(a)
		a.deliverHull(189)
		w.Command(a.ID, Command{Op: "board", Item: 189})
		if a.Active != 189 {
			t.Fatal(a.notices)
		}
		a.Institute = a.academyCopy(*clock)
		a.Institute.Bank = 50000000
		for _, req := range [][2]int{{12, 5}, {60, 5}, {84, 5}, {15, 1}, {26, 1}, {19, 1}, {48, 1}} {
			teachDeck(t, w, a, req[0], req[1])
		}
		for _, k := range []int{6713, 6717, 6747, 6759, 6716} {
			airframe(t, w, a, k, product(k).n("count"))
			if reason := a.unmet(product(k).Need); reason != "" {
				t.Fatal(k, reason)
			}
		}
		a.grid.command(a, Command{Op: "undock"})
		if a.Docked {
			t.Fatal(a.notices)
		}
		a.ship.X, a.ship.Y, a.ship.Z = 28, 16, 6
		a.stop()
	case "squad":
		equipSquad(t, w, a, 6713, *clock)
		a.grid.command(a, Command{Op: "undock"})
		field := w.hub.createSite(0, skirmish, 4, *clock)
		w.hub.setSite(field)
		w.shiftRealm(a, mouth{0, field.Way}, 4.5)
	case "trail":
		doDeck(t, w, a, 0, workRequest{Action: "supplyScan"})
		a.grid.command(a, Command{Op: "undock"})
		for _, id := range []int{0, moveBand(8)[0]} {
			from := moveBand(7)[2]
			h := &w.hub
			line := h.next()
			f := h.createSite(id, expeditionTrail, 3, *clock)
			f.Owner = a.ID
			part := 2
			if id != 0 {
				part = 4
			}
			f.Log = &itinerary{Origin: from, First: from, Stage: part, Parts: 4, Arc: line}
			h.setSite(f)
		}
	case "pioneer":
		for i, p := range []*pilot{a, b} {
			p.grid.command(p, Command{Op: "undock"})
			w.shiftRealm(p, []mouth{{0, 6}, {1, 0}}[i], 2.5)
			p.grid.dock(p)
			for h := 1; h < hullCount; h++ {
				p.deliverHull(h)
				if v, ok := parseEquipment(p.Equipment.Ships[h]); !ok {
					t.Fatalf("missing default equipment %d %s", h, p.Equipment.Ships[h])
				} else if _, reason := p.inspectShip(v, p.mind); reason != "" {
					t.Errorf("rejected standard equipment %d %s", h, reason)
				}
				if capital(h) {
					p.Berths[h] = 1 + 1
				} else {
					p.Berths[h] = 6*SectorCount + 1
				}
			}
			if i == 0 {
				p.equip(Command{Op: "board", Item: 6}, w.now(), 0)
			}
			p.setStats()
			p.restore()
			p.dirty()
			if i == 0 && p.Active != 6 || !p.career.valid() || !p.validEquipment() || !p.Rack.valid(p) {
				t.Fatalf("unusable hangar fixture pilot %d, active=%d berth=%d career=%t equipment=%t rack=%t", i, p.Active, p.berth(), p.career.valid(), p.validEquipment(), p.Rack.valid(p))
			}
		}
	case "sisters":
		twinFrame(t, w, a)
	case "tubes":
		provideTrace(t, w, a)
		if !a.rewardCargo(7107, 8) || !a.rewardCargo(7105, 80) {
			t.Fatal("tube supplies")
		}
	case "hunt":
		provideTrace(t, w, a)
		teachDeck(t, w, b, 25, 1)
		airframe(t, w, b, patrolOne(), 1)
		b.grid.command(b, Command{Op: "undock"})
		w.shiftRealm(b, mouth{0, 5}, 18)
	case "gunner", "arsenal":
		*clock = time.Now().Unix()
		v := stockFit()
		v.Slots[1], v.Slots[2], v.Slots[27] = 23, 22, 25
		fitNow(t, w, a, v)
		for _, p := range []*pilot{a, b} {
			w.Command(p.ID, Command{Op: "undock"})
			// Both gunners are at their firing stations, beyond departure
			// protection. Keep the production lock and damage rules intact.
			p.clearPortClock()
			p.Law.Suspect = *clock + 800
			p.ship.X, p.ship.Y, p.ship.Z = -31.6, 43.5, 1.75
		}
		b.ship.X += 4.1
		b.ship.Y += 1.1
		if stage == "gunner" {
			b.Shield = 7
			b.Hull = b.condition().Max[2] + 10
			b.Breach = 0
		}
	case "stationDread":
		// A regular capital docked at a working medical station in low sec.
		// Keep corporate structures and the player's actual account out of
		// the fixture. Departure and docking use the public commands.
		*clock = time.Now().Unix()
		for i, crew := range []*pilot{a, b} {
			w.Command(crew.ID, Command{Op: "undock"})
			w.shiftRealm(crew, mouth{1, 0}, 12)
			crew.grid.dock(crew)
			ship := 166 + i
			crew.deliverHull(ship)
			w.Command(crew.ID, Command{Op: "board", Item: ship})
			if crew.Active != ship || !crew.Docked {
				t.Fatal("station boarding", ship, crew.Active, crew.notices)
			}
		}
	case "sunforge", "sunforgeSmall", "sunforgeTitan", "sunforgePod":
		*clock = time.Now().Unix()
		ship := map[string]int{"sunforge": 152, "sunforgeSmall": 0, "sunforgeTitan": 192, "sunforgePod": capsuleClass}[stage]
		if ship == capsuleClass {
			*clock -= capsuleTransferSeconds * 2
		}
		admitCorporateMember(t, w, a, b)
		if ship == 0 {
			fitNow(t, w, a, stockFit())
		}
		for _, crew := range []*pilot{a, b} {
			w.Command(crew.ID, Command{Op: "undock"})
			w.shiftRealm(crew, mouth{1, 0}, 12)
			crew.grid.dock(crew)
			if ship != 0 && ship != capsuleClass {
				crew.deliverHull(ship)
				w.Command(crew.ID, Command{Op: "board", Item: ship})
			}
			if ship == capsuleClass {
				w.Command(crew.ID, leaveAt(crew))
				*clock += capsuleTransferSeconds
			}
			if crew.Active != ship {
				t.Fatal("boarding", ship, crew.Active, crew.notices)
			}
		}
		site = openHaven(t, w, a).clone()
		site.Title, site.Corporation, site.Policy = "白鹿天垒", a.guild(), "corp"
		w.hub.publishYard(site)
		for i, crew := range []*pilot{a, b} {
			w.Command(crew.ID, Command{Op: "undock"})
			orderCitadel(w, crew, site)
			untilMoored(t, w, crew, site)
			w.Command(crew.ID, Command{Op: "undock"})
			shoreRange(crew, site, 2.45+float64(i)*6.3)
			w.Tick(nil)
			if !crew.Tether.Active {
				t.Fatal("missing shore protection", crew.Tether)
			}
		}
		if ship == 0 {
			w.Command(a.ID, Command{Op: "switchgear", Mode: "offline", Item: a.grid.info.Orbit, Origin: a.sector + 1, Ref: a.Equipment.Order, Slot: 0, Target: a.Equipment.Ships[a.Active]})
			a.Equipment.Wear[0][0] = 100
			a.Bay = craftBay{Sequence: 1, Units: []airUnit{{Serial: 1, Ship: a.Active, Model: 6598, Count: 1, Lost: 6}}}
			if !a.validEquipment() || !a.equipmentCondition() || !a.Bay.valid(&a.career) {
				t.Fatal("invalid small ship maintenance case", a.notices, a.equipmentCondition(), a.Bay.valid(&a.career))
			}
		}
		a.Hull = max(1, a.condition().Max[frameBand]*7/100)
		a.normalizeBreach()
		a.Shield = 0
		a.Energy = 23
		a.Law.Weapons = *clock + 14
		a.castLoose()
		b.Law.Weapons = *clock + 14
		b.castLoose()
	case "keelShop", "keelYard", "deckShip", "deckPlant", "deckMine":
		*clock = time.Now().Unix()
		w.Command(a.ID, Command{Op: "undock"})
		w.shiftRealm(a, mouth{1, 0}, 12)
		a.grid.dock(a)
		a.Institute = newFaculty(*clock)
		for i, c := range harbors.Courses {
			if c.Bridge == 0 {
				a.Institute.Points[i] = courseThreshold(i, 5)
				a.Institute.Injected[i] = true
			}
		}
		for i := range a.Ranks {
			a.Ranks[i] = 5
		}
		a.setStats()
		a.Credits = maxBalance / 3
		if host := map[string]int{"deckShip": 212, "deckPlant": 213, "deckMine": 150}[stage]; host != 0 {
			a.deliverHull(host)
			w.Command(a.ID, Command{Op: "board", Item: host})
			if a.Active != host {
				t.Fatal("load host", a.notices)
			}
			if host == 212 {
				a.deliverHull(208)
				a.deliverHull(204)
			}
			if host == 213 {
				stageOrder(w, a, 1, stockpile{5341: 1, 5415: 3})
			}
			if host == 150 {
				stageOrder(w, a, 1, stockpile{lunarFeed: 21})
				if !a.storeMined(ore, 85000) {
					t.Fatal("load mining hold")
				}
			}
			break
		}
		for _, hull := range []int{136, 172} {
			k := pattern(hull)
			stageOrder(w, a, 1, harbors.Keels[k].Inputs)
			if hull == 136 {
				stageOrder(w, a, 1, stockpile{k: 1})
			}
		}
		site = openIndustrialDock(t, w, a, 5342)
		equipYard(t, w, a, site, 5415)
		x := w.hub.Yards[site.ID].clone()
		x.Vault = map[string]stockpile{a.ID: {pattern(172): 1}}
		w.hub.publishYard(x)
		if stage == "keelYard" {
			w.Command(a.ID, Command{Op: "undock"})
			orderCitadel(w, a, x)
			untilMoored(t, w, a, x)
		}
	case "dock5341", "dock5342", "dock5343", "dock5344", "dock5345":
		*clock = time.Now().Unix()
		model, _ := strconv.Atoi(stage[4:])
		w.Command(a.ID, Command{Op: "undock"})
		w.shiftRealm(a, mouth{1, 0}, 12)
		a.grid.dock(a)
		site = openIndustrialDock(t, w, a, model)
		w.Command(a.ID, Command{Op: "undock"})
		orderCitadel(w, a, site)
		untilMoored(t, w, a, site)
	case "citadelmenu", "shore":
		*clock = time.Now().Unix()
		admitCorporateMember(t, w, a, b)
		for _, crew := range []*pilot{a, b} {
			w.Command(crew.ID, Command{Op: "undock"})
			w.shiftRealm(crew, mouth{1, 0}, 12)
			crew.grid.dock(crew)
		}
		// Two different same-system addresses, plus an older structure in
		// another system. An implicit "first port" would dock at the wrong one.
		small := openHaven(t, w, a).clone()
		small.Item, small.Kernel, small.Title = 5332, 5416, "小港"
		small.Parts, small.Fuel, small.PaidTo = nil, 0, 0
		small.Corporation, small.Policy = a.guild(), "corp"
		w.hub.publishYard(small)
		site = openHaven(t, w, a).clone()
		site.Corporation, site.Policy = a.guild(), "corp"
		w.hub.publishYard(site)
		if stage == "shore" {
			for i, crew := range []*pilot{a, b} {
				w.Command(crew.ID, Command{Op: "undock"})
				orderCitadel(w, crew, site)
				untilMoored(t, w, crew, site)
				w.Command(crew.ID, Command{Op: "undock"})
				// Exercise the independent tether after visible departure protection expires.
				steps(w, crew.PortClock.Guard)
				// Both ships are within sensor range and inside the same
				// tether sphere. One is within 2 km of its outer boundary.
				shoreRange(crew, site, 1.75+float64(i)*7)
				w.Tick(nil)
				if !crew.Tether.Active {
					t.Fatal("missing shore protection", crew.Tether)
				}
			}
		}
	case "citadel", "citadeldock", "citadelapron":
		*clock = time.Now().Unix()
		a.grid.command(a, Command{Op: "undock"})
		w.shiftRealm(a, mouth{1, 0}, 12)
		a.grid.dock(a)
		a.deliverHull(199)
		a.deliverHull(186)
		w.Command(a.ID, Command{Op: "board", Item: 199})
		if a.Active != 199 {
			t.Fatal(a.notices)
		}
		site = openHaven(t, w, a).clone()
		site.Corporation, site.Policy = a.guild(), "corp"
		w.hub.publishYard(site)
		if stage != "citadel" {
			w.Command(a.ID, Command{Op: "undock"})
			orderCitadel(w, a, site)
			untilMoored(t, w, a, site)
			if stage == "citadelapron" {
				w.Command(a.ID, Command{Op: "undock"})
			}
		}
	case "quay":
		a.grid.command(a, Command{Op: "undock"})
		w.shiftRealm(a, mouth{0, site.Way}, 14)
	case "rail", "code", "archive", "cloud", "quarry", "vault", "ghost", "alarm":
		kind := map[string]int{"code": recess, "rail": compound, "archive": dataVault, "cloud": nebula, "quarry": outcrop, "vault": derelict, "ghost": blackout, "alarm": blackout}[stage]
		if stage == "cloud" {
			a.Ranks[6] = 4
			a.setStats()
			teachDeck(t, w, a, 97, 1)
			equipGas(t, w, a)
		}
		doDeck(t, w, a, 0, workRequest{Action: "supplyScan"})
		a.grid.command(a, Command{Op: "undock"})
		f := w.hub.createSite(0, kind, 1, *clock)
		if stage == "alarm" {
			f.Watch = *clock + 30
		}
		w.hub.setSite(f)
		w.shiftRealm(a, mouth{0, f.Way}, 4.5)
	case "abyss", "launch", "electric", "mist", "fire", "dark", "gravity":
		doDeck(t, w, a, 0, workRequest{Action: "supplyScan"})
		a.grid.command(a, Command{Op: "undock"})
		toPlanet(t, w, a)
		weather := map[string]int{"abyss": 2, "launch": 2, "electric": 0, "mist": 1, "fire": 2, "dark": 3, "gravity": 4}
		action := openLine(t, w, a, weather[stage], 0)
		if stage != "launch" {
			sounding(t, w, a, action, true)
		}
	case "light1", "light2", "light3", "light4", "light5", "light6":
		doDeck(t, w, a, 0, workRequest{Action: "supplyScan"})
		a.grid.command(a, Command{Op: "undock"})
		for id := SectorCount; id < SectorCount+reachCount; id++ {
			k, n := nightField(id)
			if k == int(stage[5]-'0') && n == 100 {
				lane := w.hub.lanes(id, *clock)[0]
				w.shiftRealm(a, lane.Ends[0], 4.5)
				break
			}
		}
	case "mouth", "night", "orb", "satellite", "shatter", "tandem":
		doDeck(t, w, a, 0, workRequest{Action: "supplyScan"})
		a.grid.command(a, Command{Op: "undock"})
		lanes := w.hub.lanes(0, *clock)
		lane := lanes[0]
		for _, f := range lanes {
			if f.Ends[1].Realm >= SectorCount {
				lane = f
				break
			}
		}
		to := lane.Ends[0]
		if stage != "mouth" {
			w.shiftRealm(a, lane.Ends[0], 4.5)
			if msg := w.takeTunnel(a, &w.hub, lane.ID, *clock); msg != "" {
				t.Fatal(msg)
			}
			to = lane.Ends[1]
			if to.Realm < SectorCount {
				t.Fatal("need uncharted destination", lanes)
			}
			if stage == "shatter" {
				for !shattered(to.Realm) {
					to.Realm++
				}
			}
			if stage == "orb" || stage == "satellite" || stage == "shatter" {
				moon := 0
				no := 1
				if stage == "satellite" {
					moon = 1
					for no <= numWorlds(to.Realm) && !hasSublunar(to.Realm, no) {
						no++
					}
				}
				to.Way = farWay(to.Realm, outerPlanet, no+16*moon, 0)
			}
		}
		if stage == "tandem" {
			doDeck(t, w, b, 0, workRequest{Action: "supplyScan"})
			b.grid.command(b, Command{Op: "undock"})
			w.shiftRealm(b, to, 8)
		}
		if stage != "night" {
			w.shiftRealm(a, to, 4.5)
		}
	case "trace":
		doDeck(t, w, b, 0, workRequest{Action: "supplyScan"})
		b.grid.command(b, Command{Op: "undock"})
		x := w.hub.lanes(0, *clock)[0]
		w.shiftRealm(b, x.Ends[0], 4)
	default:
		t.Fatal("unknown fixture")
	}
	saveChartFixture(t, w, path, a, b)
}
func saveChartFixture(t *testing.T, w *World, path string, pilots ...*pilot) {
	t.Helper()
	data, shared := w.Checkpoint()
	var ids, names []string
	var states []json.RawMessage
	for _, p := range pilots {
		ids = append(ids, p.ID)
		names = append(names, p.ship.Name)
		states = append(states, data[p.ID])
	}
	image, err := json.Marshal(struct {
		IDs    []string          `json:"pilotIds"`
		Names  []string          `json:"pilotNames"`
		Data   []json.RawMessage `json:"states"`
		Ledger json.RawMessage   `json:"universe"`
	}{ids, names, states, shared})
	if err != nil {
		t.Fatal(err)
	}
	dst, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		t.Fatal(err)
	}
	defer dst.Close()
	if _, err = dst.Write(image); err != nil {
		t.Fatal(err)
	}
}
