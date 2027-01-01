package sim

import (
	"encoding/json"
	"math"
	"slices"
)

// The private panel is requested when the fitting view changes, never
// attached to a shared scene. All costs use the same routines as ignition.
type systemReadout struct {
	Siege     *siegeReading  `json:"siege,omitempty"`
	Release   *releaseReport `json:"release,omitempty"`
	Focus     *limiterView   `json:"focus,omitempty"`
	Ring      *ringView      `json:"ring,omitempty"`
	Link      *mandateView   `json:"link,omitempty"`
	Mill      *pressMeter    `json:"mill,omitempty"`
	Service   *aidProjection `json:"service,omitempty"`
	Gun       *gunSolution   `json:"gun,omitempty"`
	Slot      int            `json:"slot"`
	Unit      int            `json:"unit"`
	Offline   bool           `json:"offline,omitempty"`
	Steps     int            `json:"steps"`
	Cool      int            `json:"cool,omitempty"`
	Delay     int            `json:"delay,omitempty"`
	Fuel      int            `json:"fuel,omitempty"`
	Count     int            `json:"count,omitempty"`
	Draw      int            `json:"draw,omitempty"`
	Reach     int            `json:"reach,omitempty"`
	Loss      int            `json:"loss,omitempty"`
	Buff      int            `json:"buff,omitempty"`
	Scale     float64        `json:"scale,omitempty"`
	Riders    int            `json:"riders,omitempty"`
	Capitals  int            `json:"capitals,omitempty"`
	Gain      int            `json:"gain,omitempty"`
	CanRepeat bool           `json:"canRepeat,omitempty"`
	Block     string         `json:"block,omitempty"`
}
type pressStack struct {
	Item   int    `json:"item"`
	Result int    `json:"result"`
	Vault  int    `json:"vault,omitempty"`
	Hold   int    `json:"hold,omitempty"`
	Cargo  int    `json:"cargo,omitempty"`
	Role   string `json:"role"`
}
type systemsBoard struct {
	Gas        int             `json:"gas,omitempty"`
	Refinery   int64           `json:"refinery,omitempty"`
	Glass      []glassSlot     `json:"glass,omitempty"`
	Survey     []assayedRock   `json:"survey,omitempty"`
	Type       string          `json:"type"`
	System     int             `json:"system"`
	Orbit      int             `json:"orbit"`
	Hull       int             `json:"hull"`
	Pilot      string          `json:"pilot"`
	At         int64           `json:"at"`
	Revision   int64           `json:"revision"`
	Capacity   int             `json:"capacity"`
	Channels   int             `json:"channels"`
	Links      int             `json:"links"`
	Resolution int             `json:"resolution"`
	Reach      float64         `json:"reach"`
	Target     string          `json:"target,omitempty"`
	Locked     bool            `json:"locked,omitempty"`
	Aid        string          `json:"aid,omitempty"`
	Strike     string          `json:"strike,omitempty"`
	Slots      []systemReadout `json:"slots,omitempty"`
	Stock      stockpile       `json:"stock,omitempty"`
	Tank       stockpile       `json:"tank,omitempty"`
	Crates     []pressStack    `json:"crates,omitempty"`
}

func canLoop(a *article) bool {
	if a.factor("disallowRepeatingActivation") != 0 || a.Branch == "commandHead" {
		return false
	}
	switch a.Role {
	case "bridge", "industryBridge", "cloneLine", "shelter":
		return false
	}
	return true
}
func (p *pilot) repairEnvelope(a *article) float64 {
	factor := p.running("triage").ratio("siegeRemoteLogisticsRangeBonus")
	if a.Role == "shieldRelay" {
		factor *= p.running("core").ratio("industrialCoreRemoteLogisticsRangeBonus")
	}
	return factor
}

// Range from the hull modifies optimal range only. A separate loss
// factor preserves falloff for ship effects that do not name it.
func (p *pilot) relayBands(a *article) (float64, float64) {
	x := p.repairEnvelope(a)
	best, loss := a.Stats["reachM"]*x, a.Stats["lossM"]*x
	if a.Role == "shieldRelay" {
		best *= p.trait("relayOptimal")
	}
	return best, loss
}
func (p *pilot) systemPrice(slot, id int, a *article) systemReadout {
	fuel, n, draw := p.systemBill(a, 0)
	v := systemReadout{Slot: slot, Unit: a.ID, Offline: id < 0, Steps: p.systemLength(a), Delay: a.windup(), Cool: p.systemCooldown(a), Fuel: fuel, Count: n, Draw: draw, Reach: a.n("reachM"), Loss: a.n("lossM"), CanRepeat: canLoop(a)}
	if a.Branch == "millHead" {
		v.Reach = p.millReach(a)
		if p.systems != nil && slot >= 0 && slot < firstRig {
			if r := &p.systems.slots[slot]; r.ID == a.ID && r.Left > 0 && !r.Cold {
				v.Mill = r.meter
			}
		}
	}
	switch a.Role {
	case "powerRelay", "armorRelay", "shieldRelay", "hullRelay":
		best, loss := p.relayBands(a)
		v.Reach = int(math.Round(best))
		v.Loss = int(math.Round(loss))
	case "leapField", "leapDrive":
		v.Delay = v.Steps
		v.Reach = int(a.factor("mjdJumpRange"))
		if a.Role == "leapField" {
			limits := p.jumpQuota(a)
			v.Riders, v.Capitals = limits[0], limits[1]
		}
	case "weather", "shelter":
		v.Buff = v.Steps
	}
	if x, ok := p.transferAmount(a); ok {
		v.Gain = x
	}
	if a.Branch == "commandHead" {
		_, reach, duration, scale := p.broadcastStats(a, &systemRun{})
		v.Buff = duration
		v.Reach = int(math.Round(reach * 1000))
		v.Scale = scale
	}
	if generator(a) {
		p.priceField(&v, a, slot)
	}
	if id < 0 {
		v.Block = "设备已离线"
	} else if why := p.unmet(a.Need); why != "" {
		v.Block = why
	} else if probeLauncher(a) && (p.grid.info.Security > 0 || !permittedProbeGrid(p.grid.info.ID, p.grid.info.Orbit)) {
		v.Block = "拦截探针仅可在零安与虫洞航区使用"
	} else if generator(a) && v.Focus.Charge == 0 && !p.grid.mobileAllowed() {
		v.Block = "范围拦截仅用于零安与虫洞航区，可装入脚本聚焦"
	} else if !generator(a) && a.factor("disallowInEmpireSpace") != 0 && p.grid.info.Security > 0 {
		v.Block = "只可在零安或无主航区启动"
	} else if a.factor("disallowInHighSec") != 0 && p.grid.info.Security >= .5 {
		v.Block = "高安航区禁止启动"
	} else {
		v.Block = p.disabledSystem(slot, a)
	}
	return v
}
func (p *pilot) readStacks(vault stockpile) (out []pressStack) {
	if p.inCapsule() {
		return nil
	}
	d := p.Decks[p.Active]
	units := make(map[int]pressStack)
	add := func(id, n int, mode string) {
		if n < 1 {
			return
		}
		role, target := pressRecipe(id)
		if compressedCloud(id) {
			role, target = "unpack", rawGasFor(id)
		} else if id >= pressedGoods && id <= pressedGoods+4 {
			role = "unpack"
			target = id - pressedGoods
			if target == 4 {
				target = upperAir
			}
		}
		if role == "" {
			return
		}
		x := units[id]
		x.Item, x.Role, x.Result = id, role, target
		if mode == "vault" {
			if !vaultPress(id) {
				return
			}
			x.Vault = n
		} else if mode == "hold" {
			x.Hold = n
		} else {
			x.Cargo = n
		}
		units[id] = x
	}
	for i := ore; i <= iridium; i++ {
		add(i, p.available(i), "cargo")
		if d != nil {
			add(i, d.Ore[i], "hold")
		}
	}
	for i, n := range p.Load {
		add(i, n, "cargo")
	}
	for i, n := range vault {
		add(i, n, "vault")
	}
	if d != nil {
		for i, n := range d.Mining {
			add(i, n, "hold")
		}
	}
	for _, x := range units {
		out = append(out, x)
	}
	slices.SortFunc(out, func(a, b pressStack) int { return a.Item - b.Item })
	return out
}

func (z *sector) readSystems(p *pilot, target string, now int64) []byte {
	d := systemsBoard{Type: "systemReadings", Pilot: p.ID, System: p.sector, Orbit: z.info.Orbit, Hull: p.Active, At: now, Revision: p.Equipment.Order, Capacity: p.cell(0), Channels: p.channelLimit(), Links: p.cell(3)}
	if !p.inCapsule() {
		d.Glass = p.glassPanel()
		d.Survey = z.surveyRocks(p)
		d.Resolution = p.scanResolution()
		d.Reach = p.radioReach()
		if e := z.objects[target]; e != nil && z.scannable(p, e) {
			d.Target = target
			d.Locked = z.hasFix(p, e)
			d.Strike = z.liability(p, e, now)
			d.Aid = forbidden
			if g := z.battle; g != nil && g.ally == e && g.record.live(now) {
				d.Aid = ""
			}
			if z.fieldActor(e) != nil {
				d.Aid = ""
			}
			if q := z.players[target]; q != nil && !q.noRemote() {
				d.Aid = z.assistanceRisk(p, q, now)
			}
		}
		var siege *siegeReading
		var blocked string
		for slot, id := range p.Equipment.Instruments[p.Active] {
			if id == 0 {
				continue
			}
			a := mounted(id)
			if a == nil || a.Flight == nil {
				continue
			}
			a = p.projectedUnit(p.Active, slot, a)
			unit := p.systemPrice(slot, id, a)
			if a.Role == "daystar" && id > 0 && !p.Docked {
				if z.info.Security >= .5 {
					unit.Block = "高安航区禁止启动"
				} else if e := z.objects[d.Target]; e != nil && !z.daystarHull(e) {
					unit.Block = daystarTargets
				}
			}
			if a.Role == linkRole && id > 0 {
				unit.Link = z.checkMandate(p, a, &systemRun{runRecord: runRecord{Target: target}}, true)
				if unit.Block == "" {
					unit.Block = unit.Link.Why
				}
			}
			if id > 0 && unit.Gain > 0 {
				var recipient *pilot
				if a.Role == "bulkShield" || a.Role == "bulkPlate" {
					recipient = p
				} else if d.Locked && d.Aid != forbidden && d.Target != p.ID {
					recipient = z.players[d.Target]
				}
				if recipient != nil {
					est := z.aidEstimate(p, recipient, a)
					unit.Service = &est
				} else if g := z.battle; g != nil && g.ally != nil && d.Locked && d.Target == g.ally.ID && d.Aid != forbidden {
					est := g.aidEstimate(p, a)
					unit.Service = &est
				} else if d.Locked && z.fieldActor(z.objects[d.Target]) != nil {
					preview, reason := z.fieldCycle(p, a, &systemRun{runRecord: runRecord{Target: d.Target}}, false)
					unit.Service = preview
					if unit.Block == "" {
						unit.Block = reason
					}
				}
			}
			if ringDevice(a) {
				var why string
				unit.Ring, why = z.ringRead(p, a, slot)
				if f := p.Equipment.Prismatic[p.Active].at(slot); f.Serial > 0 && unit.Ring != nil {
					unit.Ring.Piece = &f
				}
				if unit.Block == "" {
					unit.Block = why
				}
			}
			if dropBay(a) {
				z.priceDrop(p, a, &unit, slot)
			}
			if probeLauncher(a) {
				q := p.magazine(slot)
				b := product(q.ID)
				unit.Gun = &gunSolution{chamberLoad: q, Reload: a.early("reloadTime"), Capacity: roundsIn(a, b), Steps: p.systemLength(a)}
				if chargeMatches(a, b) {
					unit.Reach = b.n("radiusM")
					unit.Buff = systemSteps(b.n("durationMS"))
					unit.Delay = systemSteps(b.n("delayMS"))
				}
				if unit.Block == "" && !p.Docked {
					unit.Block = z.checkSphere(p, Command{Slot: slot, Pulse: 1, Charge: q.ID, Price: q.Units}, a)
				}
			}
			if heavyBattery(a) {
				e := z.objects[d.Target]
				if id > 0 && !p.Docked && portTarget(e) {
					if siege == nil && blocked == "" {
						siege, blocked = z.readBatteryPost(p, e, d.Locked, now)
					}
					unit.Siege = siege
					if unit.Block == "" {
						unit.Block = blocked
					}
				}
				shot := z.mountedSolution(p, e, slot, a)
				unit.Draw = shot.Draw
				unit.Steps = shot.Steps
				unit.Reach = int(math.Round(shot.Reach))
				unit.Loss = int(math.Round(shot.Falloff))
				unit.Gun = &shot
			}
			d.Slots = append(d.Slots, unit)
		}
		for id, n := range p.Load {
			if flightRound(id) || focusScript(id) || sphereRound(id) || id >= 7858 && id <= 8042 || id >= glassFirst && id < glassFirst+48 || id >= 7687 && id <= 7705 || id >= saltStart && id < saltStart+4 {
				if d.Stock == nil {
					d.Stock = stockpile{}
				}
				d.Stock[id] = n
			}
		}
		for i, n := range p.Engine.Tanks[p.Active] {
			if n > 0 {
				if d.Tank == nil {
					d.Tank = stockpile{}
				}
				d.Tank[i+saltStart] = n
			}
		}
		var vault stockpile
		if p.Docked && p.Citadel > 0 {
			h := &z.world.hub
			h.Lock()
			t := workTx{z: z, p: p, h: h, now: now, local: p.berth(), req: workRequest{Ticket: p.Citadel}}
			site := t.refineSite()
			d.Gas = t.gasRate(site)
			if d.Gas != 0 {
				d.Refinery = p.Citadel
				vault = site.Vault[p.ID]
			}
			h.Unlock()
		}
		d.Crates = p.readStacks(vault)
	}
	b, _ := json.Marshal(d)
	return b
}
