package sim

import (
	"errors"
	"fmt"
	"maps"
	"math"
	"slices"
	"strings"
)

type operationTicket struct {
	ID       int64 `json:"id,omitempty"`
	Plan     int   `json:"plan,omitempty"`
	Home     int   `json:"home,omitempty"`
	Bonus    int64 `json:"bonus,omitempty"`
	Due      int64 `json:"due,omitempty"`
	Complete int64 `json:"complete,omitempty"`
	Failed   int64 `json:"failed,omitempty"`
}
type operationResult struct {
	ID     int64  `json:"id"`
	Plan   int    `json:"plan"`
	Star   int    `json:"star"`
	When   int64  `json:"when"`
	Income int    `json:"income"`
	LP     int    `json:"lp"`
	Points int    `json:"points"`
	Status string `json:"status"`
}

// This journal is copied into a frozen pilot profile by value. A reconnect
// cannot revive a returned ticket or replay an already paid encounter.
type operationLog struct {
	Escort  int64              `json:"escort,omitempty"`
	Trust   int                `json:"trust,omitempty"`
	Ticket  operationTicket    `json:"ticket,omitzero"`
	Won     [5]int             `json:"won,omitzero"`
	Lost    int                `json:"lost,omitempty"`
	History [6]operationResult `json:"history,omitzero"`
}

func opTime(v int64) bool { return v >= 0 && v <= 1<<52 }
func (b operationLog) valid() bool {
	if !opTime(b.Escort) || b.Trust < -1000 || b.Trust > 1000 || b.Lost < 0 || b.Lost > maxBalance {
		return false
	}
	for _, v := range b.Won {
		if v < 0 || v > maxBalance {
			return false
		}
	}
	if t := b.Ticket; t != (operationTicket{}) {
		a := planFor(t.Plan)
		if a == nil || !a.solo() || !validSector(t.Home) || t.ID < 1 || !opTime(t.ID) || t.Due <= t.Bonus || t.Bonus <= 0 || !opTime(t.Due) || !opTime(t.Complete) || !opTime(t.Failed) || t.Complete > 0 && t.Failed > 0 || t.Complete > t.Due || t.Failed > t.Due {
			return false
		}
	}
	for _, v := range b.History {
		if v == (operationResult{}) {
			continue
		}
		if v.ID < 1 || !opTime(v.ID) || planFor(v.Plan) == nil || !validSector(v.Star) || v.When <= 0 || !opTime(v.When) || v.Income < 0 || v.Income > maxBalance || v.Points < 0 || v.Points > opPointCap || v.LP < 0 || v.LP > maxLoyalty || v.Status == "" || len(v.Status) > 160 {
			return false
		}
	}
	return true
}
func (b *operationLog) remember(line operationResult) {
	copy(b.History[1:], b.History[:len(b.History)-1])
	b.History[0] = line
}
func (p *pilot) operationCharges(now int64) int {
	return clamp(int((fullRecovery-max(0, p.RelayKey.Full-now))/(fullRecovery/3)), 0, 3)
}
func (p *pilot) ownAnalyzer() bool { return p.Load[5000] > 0 && p.unmet(product(5000).Need) == "" }
func (p *pilot) leaseAnalyzer() int {
	if p.ownAnalyzer() {
		return 0
	}
	return opContactPrice
}
func (h *clearingHouse) interference(star int) int64 {
	return max(0, h.Airwaves[star].Drift-quietSpan+quietSpan/12)
}

const opPointCap = 10000000

type operationMember struct {
	Points    int   `json:"points"`
	Logistics int   `json:"logistics,omitempty"`
	Duties    int   `json:"duties,omitempty"`
	Cool      int64 `json:"cool,omitempty"`
	Sabotage  bool  `json:"sabotage,omitempty"`
}

// Positions persist with hit points, not just the wave counter. A crew
// that leaves a site cannot bring a dead hauler or an emptied case back.
type operationUnit struct {
	Damage    map[string]int `json:"damage,omitempty"`
	Slot      int            `json:"slot"`
	Role      string         `json:"role"`
	Freighter int            `json:"freighter,omitempty"`
	ReadBy    string         `json:"readBy,omitempty"`
	ReadTicks int            `json:"readTicks,omitempty"`
	Call      string         `json:"call"`
	Hull      int            `json:"hull"`
	Style     int            `json:"style"`
	Max       int            `json:"max"`
	HP        int            `json:"hp"`
	Shield    int            `json:"shield,omitempty"`
	Peak      int            `json:"peak,omitempty"`
	Breach    int            `json:"breach,omitempty"`
	Rim       int            `json:"rim,omitempty"`
	XYZ       [3]float64     `json:"pos"`
	Velocity  [3]float64     `json:"velocity,omitzero"`
	Mark      int            `json:"mark,omitempty"`
	Acquire   int            `json:"acquire,omitempty"`
	Next      int            `json:"next,omitempty"`
}
type operationRecord struct {
	ID          int64                      `json:"id"`
	Star        int                        `json:"star"`
	Plan        int                        `json:"plan"`
	Originator  string                     `json:"creator"`
	Born        int64                      `json:"born"`
	Start       int64                      `json:"start,omitempty"`
	Limit       int64                      `json:"limit"`
	Finish      int64                      `json:"finish,omitempty"`
	Outcome     string                     `json:"outcome,omitempty"`
	MissionWork operationWork              `json:"missionWork,omitzero"`
	Front       int64                      `json:"front,omitempty"`
	Serial      int                        `json:"serial,omitempty"`
	Wave        int                        `json:"wave,omitempty"`
	Next        int                        `json:"next,omitempty"`
	Elapsed     int                        `json:"elapsed,omitempty"`
	Allied      int                        `json:"allied,omitempty"`
	RepairLoss  int                        `json:"repairLoss,omitempty"`
	TugPos      [3]float64                 `json:"tugPos,omitzero"`
	TugMove     [3]float64                 `json:"tugMove,omitzero"`
	Energy      int                        `json:"energy,omitempty"`
	Window      int                        `json:"window,omitempty"`
	Codes       [2]int                     `json:"codes,omitzero"`
	Errors      int                        `json:"errors,omitempty"`
	Lots        [3]int                     `json:"lots,omitzero"`
	LotAt       [3][3]float64              `json:"lotAt,omitzero"`
	Spent       [3]int                     `json:"spent,omitzero"`
	Picked      int                        `json:"picked,omitempty"`
	Delivered   int                        `json:"delivered,omitempty"`
	Linked      int64                      `json:"linked,omitempty"`
	Synced      int                        `json:"synced,omitempty"`
	Release     int64                      `json:"release,omitempty"`
	LinkPilot   string                     `json:"linkPilot,omitempty"`
	LinkHull    int                        `json:"linkHull,omitempty"`
	Scan        int                        `json:"scan,omitempty"`
	Trigger     int                        `json:"trigger,omitempty"`
	PulseDelay  int                        `json:"pulseDelay,omitempty"`
	Pulse       int                        `json:"pulse,omitempty"`
	Blast       [3]float64                 `json:"blast,omitzero"`
	Repairing   int                        `json:"repairing,omitempty"`
	Crew        map[string]operationMember `json:"crew,omitempty"`
	Forces      []operationUnit            `json:"forces,omitempty"`
}

func (v *operationRecord) copy() *operationRecord {
	n := *v
	n.Crew = maps.Clone(v.Crew)
	n.Forces = slices.Clone(v.Forces)
	for i := range n.Forces {
		n.Forces[i].Damage = maps.Clone(n.Forces[i].Damage)
	}
	return &n
}

// Reserve a token bit for the interceptor's size gate. A salvager,
// combat probe or bookmark warp reaches the same check as the board,
// without reading or re-locking a shared battle map during navigation.
func operationWay(star, plan int, id int64) int {
	token := int(id) % (tokenMod / 2)
	if plan == opDuel {
		token += tokenMod / 2
	}
	return farWay(star, operationField, token, 0)
}
func (v *operationRecord) way() int             { return operationWay(v.Star, v.Plan, v.ID) }
func (v *operationRecord) key() areaID          { return reachKey(v.Star, v.way()) }
func (v *operationRecord) plan() *operationPlan { return planFor(v.Plan) }
func (v *operationRecord) live(now int64) bool  { return v != nil && v.Finish == 0 && now < v.Limit }
func (v *operationRecord) mine() bool           { return v.Plan == opVein || v.Plan == opSample }
func (v *operationRecord) freight() (int, int) {
	if v.Plan == opSample {
		return starKey, 8
	}
	if v.Plan == opFreight {
		return 13, 24
	}
	return 0, 0
}
func (v *operationRecord) canReopen(now int64) bool {
	if v.Finish != 0 {
		return v.Finish+60 <= now
	}
	return now >= v.Limit
}

type operationFront struct {
	ID       int64          `json:"id"`
	Began    int64          `json:"began"`
	Until    int64          `json:"until"`
	Cleared  int            `json:"cleared"`
	Complete int64          `json:"complete,omitempty"`
	Escrow   map[string]int `json:"escrow,omitempty"`
}

func (v *operationFront) copy() *operationFront { n := *v; n.Escrow = maps.Clone(v.Escrow); return &n }
func (v *operationFront) active(now int64) bool { return v != nil && v.Complete == 0 && now < v.Until }
func (v *operationFront) influence() int {
	if v == nil {
		return 100
	}
	return [...]int{100, 85, 65, 40, 10, 0}[v.Cleared]
}
func validOpVec(v [3]float64) bool {
	for _, x := range v {
		if math.IsNaN(x) || math.Abs(x) > 20000 {
			return false
		}
	}
	return true
}
func validOpRole(role string) bool {
	switch role {
	case "light", "heavy", "medic", "captain", "drain", "runner", "node", "core", "anchor", "snare", "sapper", "rare", "cargo", "clear", "wanted", "charger":
		return true
	}
	return false
}
func (l *ledger) validateOperations(known map[string]string) error {
	ids := map[int64]bool{}
	for group, v := range l.Fronts {
		if v == nil || group < 0 || group >= len(geo.Groups) || v.ID <= 0 || v.ID > l.Serial || ids[v.ID] || v.Began <= 0 || !opTime(v.Until) || v.Until != v.Began+86400 || v.Cleared < 0 || v.Cleared > 5 || (v.Complete != 0) != (v.Cleared == 5) || v.Complete != 0 && (v.Complete < v.Began || v.Complete > v.Until || len(v.Escrow) != 0) {
			return errors.New("invalid constellation campaign")
		}
		ids[v.ID] = true
		for id, n := range v.Escrow {
			if known[id] == "" || n <= 0 || n > maxLoyalty {
				return errors.New("invalid campaign reserve")
			}
		}
	}
	for id, n := range l.Awards {
		if known[id] == "" || n <= 0 || n > maxLoyalty {
			return errors.New("invalid campaign award")
		}
	}
	slots := map[operationSlot]bool{}
	for k, v := range l.Battles {
		if v == nil || v.ID <= 0 || v.ID > l.Serial || ids[v.ID] || !validSector(v.Star) || k != v.key() || known[v.Originator] == "" || v.Born <= 0 || v.Limit <= v.Born || !opTime(v.Limit) || v.Start != 0 && (v.Start < v.Born || v.Start >= v.Limit) || v.Finish != 0 && (v.Finish < v.Born || v.Finish > v.Limit) || len(v.Outcome) > 160 || (v.Finish == 0) != (v.Outcome == "") {
			return fmt.Errorf("invalid battle identity %d", k)
		}
		ids[v.ID] = true
		a := v.plan()
		if a == nil || !v.validWork(l.Serial) || a.siege() != (v.Front > 0) || !opTime(v.Front) || v.Front > l.Serial || v.Wave < 0 || v.Wave > a.Waves || v.Serial < 0 || v.Serial > 256 || len(v.Forces) > 48 || v.Elapsed < 0 || v.Elapsed > 500000 || v.Next < 0 || v.Next > 10000 || v.Trigger < 0 || v.Trigger > 31 || v.Pulse < 0 || v.Pulse > 100 || v.PulseDelay < 0 || v.PulseDelay > 92 || v.Repairing < 0 || v.Repairing > 300 || !validOpVec(v.Blast) {
			return errors.New("invalid operation clock")
		}
		if v.Finish == 0 {
			name := v.place()
			if slots[name] {
				return errors.New("duplicate battlefield")
			}
			slots[name] = true
		}
		if v.Allied < 0 || v.Allied > opAllyMax || v.RepairLoss < 0 || v.RepairLoss > opAllyMax || !validOpVec(v.TugPos) || !validOpVec(v.TugMove) || v.Plan != opRescueContract && (v.TugPos != [3]float64{} || v.TugMove != [3]float64{}) || v.Energy < 0 || v.Energy > 100 || v.Window < 0 || v.Window > 600 || v.Errors < 0 || v.Errors > 20000 || v.Scan < 0 || v.Scan > opScanSeconds*5 || !opTime(v.Linked) {
			return errors.New("invalid objective state")
		}
		if v.Linked == 0 {
			if v.LinkPilot != "" || v.LinkHull != 0 || v.Scan != 0 || v.Synced != 0 || v.Release != 0 {
				return errors.New("invalid inactive link")
			}
		} else if !a.combatLink() || v.Start == 0 || v.Linked < v.Start || v.Linked >= v.Limit || v.LinkPilot != v.Originator || known[v.LinkPilot] == "" || !beaconPilot(v.LinkHull) ||
			v.Synced < 0 || v.Synced > opContactSeconds || v.Synced < opContactSeconds && (v.Scan != 0 || v.Release != 0) ||
			v.Synced == opContactSeconds && (v.Release < v.Linked+opContactSeconds+opReleaseSeconds || v.Release > v.Limit+opReleaseSeconds) {
			return errors.New("invalid analysis link")
		}
		for _, n := range v.Codes {
			if n < 0 || n > 3 {
				return errors.New("invalid relay state")
			}
		}
		_, units := v.freight()
		if v.Delivered < 0 || v.Picked < v.Delivered || v.Picked > units {
			return errors.New("invalid relief cargo")
		}
		left := 0
		for j, n := range v.Lots {
			if !validOpVec(v.LotAt[j]) || n < 0 || n > units || v.Spent[j] < 0 || v.Spent[j] > opRockLot || !v.mine() && v.Spent[j] != 0 {
				return errors.New("invalid battle cargo")
			}
			left += n
		}
		if left+v.Picked > units {
			return errors.New("duplicate supplies")
		}
		seen := map[int]bool{}
		for _, u := range v.Forces {
			freight := u.Role == "cargo" || u.Role == "clear" || u.Role == "wanted"
			if (u.Freighter != 0) != freight || u.Freighter < 0 || u.Freighter > 4 || freight && v.Plan != opCustoms ||
				u.ReadTicks < 0 || u.ReadTicks > opInspectTicks || (u.ReadTicks == 0) != (u.ReadBy == "") ||
				u.ReadTicks > 0 && (u.Role != "cargo" || known[u.ReadBy] == "") || u.Role == "charger" && v.Plan != opDampers {
				return errors.New("invalid coastal unit")
			}
			if u.Slot < 1 || u.Slot > v.Serial || seen[u.Slot] || !validOpRole(u.Role) || u.Call == "" || len(u.Call) > 120 || strings.ContainsAny(u.Call, "\r\n\x00") || u.Hull < 0 || u.Hull >= hullCount || u.Style < 1 || u.Style > 4 || u.Max < 1 || u.Max > opPointCap || u.HP < 1 || u.HP > u.Max || u.Shield < 0 || u.Shield > opPointCap || u.Peak < u.Shield || u.Peak > opPointCap || u.Breach < 0 || u.Breach > u.Max || u.Rim < 0 || u.Rim > 20000 || !validOpVec(u.XYZ) || !validOpVec(u.Velocity) || u.Mark < -9 || u.Mark < -1 && v.Plan != opDrives && v.Plan != opDampers || u.Mark > v.Serial || u.Mark == u.Slot || u.Acquire < 0 || u.Acquire > 10000 || u.Mark == 0 && u.Acquire > 0 || u.Next < 0 || u.Next > 1000 {
				return errors.New("invalid battlefield unit")
			}
			for id, n := range u.Damage {
				if known[id] == "" || n <= 0 || n > opPointCap {
					return errors.New("invalid combat credit")
				}
			}
			seen[u.Slot] = true
		}
		for id, m := range v.Crew {
			if known[id] == "" || m.Points < 0 || m.Points > opPointCap || m.Logistics < 0 || m.Logistics > m.Points || m.Duties < 0 || m.Duties > m.Points || !opTime(m.Cool) {
				return errors.New("invalid operation credit")
			}
		}
	}
	return nil
}
