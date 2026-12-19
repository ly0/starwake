package sim

import (
	"encoding/json"
	"fmt"
)

// A capsule can be the pilot's vehicle, but never a ship, parcel, order,
// blueprint or licence. Keep all existing hull and market numbers stable.
const (
	capsuleClass           = hullCount
	vehicleCount           = hullCount + 1
	capsuleRadius          = 2
	capsuleWarp            = 4
	capsuleShield          = 63
	capsuleArmor           = 156
	capsuleFrame           = 150
	capsuleTransferSeconds = 10
)

// The battery and equipment tickers index tables by the active vehicle.
// The final, empty position is an isolation slot in memory. It is not an
// inventory slot and must not increase the on-disk/on-wire ship count.
type mountTable[T comparable] [vehicleCount]T

func (m mountTable[T]) MarshalJSON() ([]byte, error) {
	var zero T
	if m[capsuleClass] != zero {
		return nil, fmt.Errorf("equipment on capsule")
	}
	return json.Marshal(m[:hullCount])
}
func (m *mountTable[T]) UnmarshalJSON(data []byte) error {
	var slots [hullCount]T
	if err := json.Unmarshal(data, &slots); err != nil {
		return err
	}
	*m = mountTable[T]{}
	copy(m[:], slots[:])
	return nil
}

func (p *pilot) inCapsule() bool { return p.Active == capsuleClass }
func (p *pilot) capsuleStats() {
	p.Class, p.ship.Class = capsuleClass, capsuleClass
	p.ship.RimM, p.ship.Livery = capsuleRadius, 0
	p.Capacity, p.MaxSpeed, p.MaxShield, p.MaxHull = 0, 150, capsuleShield, capsuleArmor+capsuleFrame
	p.AttackRange, p.reachBase = 0, 0
	p.stats = telemetry{
		Receiver: receiver{Signature: 25},
		Drive:    handling{Mass: 32000, HotMass: 32000, Inertia: 2, Cruise: 150, Peak: 150},
		Energy:   5,
	}
}

func (p *pilot) capsuleWait(now int64) bool {
	if now >= p.TransferUntil {
		return false
	}
	p.notice(fmt.Sprintf("正在切换载具，还需 %d 秒", p.TransferUntil-now))
	return true
}

func (p *pilot) leaveShip(c Command, now int64) {
	if !p.Docked || p.grid.separate() || p.Citadel == 0 && p.grid.port.Kind != "station" {
		p.notice("请先停靠空间站或城塞，再安全离舰")
		return
	}
	if p.inCapsule() {
		p.notice("当前已在太空舱内")
		return
	}
	if c.Item != p.Active || c.Origin != p.berth()+1 || c.Ref != p.Citadel || c.Mode != "hangar" {
		p.notice("舰船或泊位已变化，请重新确认离舰")
		return
	}
	if p.capsuleWait(now) {
		return
	}
	if p.Law.Weapons > now || p.Law.Criminal > now || p.PendingTrace > now {
		p.notice("交战或执法追踪期间无法离舰")
		return
	}
	if p.Manifest != 0 || p.Sealed != 0 || p.ship.Units != 0 || p.Task.Units != 0 || p.Rescue.Mask != 0 {
		p.notice("请先结清交易、任务货物、托运和救援任务")
		return
	}
	if p.loaded() != c.Value {
		p.notice("货舱已变动，请重新确认离舰")
		return
	}
	if why := p.sealAtBerth(); why != "" {
		p.notice(why)
		return
	}
	old := p.Active
	p.retire("离舰，计时终止")
	p.practice = nil
	p.parkHull(old, capsuleClass)
	p.LastShip = old + 1
	p.Active = capsuleClass
	p.TransferUntil = now + capsuleTransferSeconds
	p.endCombat()
	p.setStats()
	p.restore()
	p.dirty()
	p.grid.fresh = true
	p.notice("已离舰 · " + codex.Hulls[old].Name + " 和装配留在本港，当前驾驶太空舱")
}

// Permit movement and services unrelated to ship hardware. Orders sent
// from a stale fitting window cannot write into the empty capsule slot.
func (p *pilot) capsuleBlocks(c Command, now int64) bool {
	if p.TransferUntil > now {
		switch c.Op {
		case "eject", "boardEmpty", "starter", "undock", "castoff", "board", "shuttle", "passenger", "refit", "outfit", "leaveShip":
			return p.capsuleWait(now)
		}
	}
	if !p.inCapsule() {
		return false
	}
	switch c.Op {
	case "lightRun", "joinTrial", "insurance", "lock", "attack", "cycle", "systemCycle", "array", "battery", "install", "device", "activate", "design", "fit", "refit", "outfit", "switchgear", "enamel", "boost", "repair", "mine", "mineTo", "miningPower", "scanPulse", "air", "relaySurvey", "rescue", "convoy", "outpost", "castoff", "sling", "survey", "salvage", "recover", "breach", "assist", "bridge", "jumpDrive":
		p.notice("太空舱仅供航行，无法锁定或使用舰载设备")
		return true
	}
	return false
}

func (p *pilot) vehicleName() string {
	if p.inCapsule() {
		return "太空舱"
	}
	return codex.Hulls[p.Class].Name
}

// Exploration packets enter through a separate route under the world lock.
// Keep known destinations, bookmarks and exits, without permitting cargo,
// probe launchers or work on the previous ship.
func capsuleRoute(mode string) bool {
	switch mode {
	case "", "list", "read", "freeWreck", "refresh", "recall", "save", "journal", "warp", "exit", "through", "bridge", "shelter", "kiosk", "planet", "yard", "moonCourse":
		return true
	}
	return false
}
