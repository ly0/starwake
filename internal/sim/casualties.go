package sim

import (
	"cmp"
	"encoding/json"
	"fmt"
	"maps"
	"reflect"
	"slices"
)

// Combat telemetry belongs to a vehicle, not a character. Never consult the
// killer's current ship when rendering an old record. We only keep effective
// damage and discard an unfinished engagement after 15 minutes without a hit.
const (
	incidentLimit    = 48
	contributorLimit = 24
	combatTimeout    = 15 * 60
)

type blow struct {
	Pilot   string `json:"pilot,omitempty"`
	Name    string `json:"name"`
	Kind    string `json:"kind"`
	Method  string `json:"method,omitempty"`
	Hull    int    `json:"hull"`
	Applied int    `json:"applied"`
	Final   bool   `json:"final,omitempty"`
}
type battleTrace struct {
	last    int64
	entries []blow
	others  int
}

func (z *sector) attackerStamp(attacker *Entity, method string) blow {
	a := blow{Name: attacker.Name, Kind: attacker.Kind, Hull: -1, Method: method}
	if attacker.Kind == "habitat" && z.salvo.fromBattery() {
		a.Pilot = z.salvo.pilot
	}
	if p := z.principal(attacker); p != nil && (attacker == &p.ship || attacker.Kind == "drone") {
		a.Name, a.Pilot, a.Hull, a.Kind = p.ship.Name, p.ID, p.Active, "player"
	}
	if a.Kind == "" {
		a.Kind = "environment"
	}
	if a.Name == "" {
		a.Name = "未知来源"
	}
	return a
}

func (t *battleTrace) record(a blow, amount int, now int64) {
	if amount <= 0 {
		return
	}
	if now-t.last >= combatTimeout {
		*t = battleTrace{}
	}
	t.last = now
	for i, v := range t.entries {
		if a.Pilot == v.Pilot && a.Kind == v.Kind && a.Name == v.Name && a.Hull == v.Hull {
			t.entries[i].Applied += amount
			t.entries[i].Method = a.Method
			return
		}
	}
	if len(t.entries) >= contributorLimit {
		t.others += t.entries[0].Applied
		t.entries = slices.Delete(t.entries, 0, 1)
	}
	a.Applied = amount
	t.entries = append(t.entries, a)
}

func (t *battleTrace) summary(a blow, now int64) ([]blow, int) {
	var out []blow
	var total int
	if now-t.last < combatTimeout {
		out = slices.Clone(t.entries)
		if t.others > 0 {
			out = append(out, blow{Kind: "others", Name: "其他参战方", Hull: -1, Applied: t.others})
		}
	}
	found := false
	for i, v := range out {
		total += v.Applied
		if !found && v.Pilot == a.Pilot && v.Kind == a.Kind && v.Name == a.Name && v.Hull == a.Hull {
			out[i].Final = true
			found = true
		}
	}
	if !found {
		a.Final = true
		out = append(out, a)
	}
	slices.SortStableFunc(out, func(x, y blow) int {
		if x.Final != y.Final {
			if x.Final {
				return -1
			}
			return 1
		}
		return cmp.Compare(y.Applied, x.Applied)
	})
	return out, total
}

// Once published a log and all its slices are immutable. The two mailboxes
// can expire independently. A bystander on a kill never receives a fit.
type lossLog struct {
	ID          int64      `json:"id"`
	At          int64      `json:"at"`
	Owner       string     `json:"owner"`
	Name        string     `json:"name"`
	Mode        string     `json:"mode"`
	System      int        `json:"system"`
	Orbit       int        `json:"orbit"`
	Realm       int        `json:"realm"`
	Hull        int        `json:"hull"`
	Damage      int        `json:"damage"`
	Wreck       int64      `json:"wreck,omitempty"`
	Insured     bool       `json:"insured,omitempty"`
	Sources     []blow     `json:"sources"`
	Goods       []lossLine `json:"goods,omitempty"`
	Prints      int        `json:"prints,omitempty"`
	PrintStatus string     `json:"printStatus,omitempty"`
}

func (z *sector) newLoss(owner, name, mode string, hull int, t *battleTrace, last *Entity, now int64) *lossLog {
	b, d := t.summary(z.attackerStamp(last, ""), now)
	return &lossLog{At: now, Owner: owner, Name: name, Mode: mode, System: z.info.ID, Orbit: z.info.Orbit, Realm: z.realm(), Hull: hull, Damage: d, Sources: b}
}

func (h *clearingHouse) fileLoss(r *lossLog) {
	r.ID = h.next()
	if h.Losses == nil {
		h.Losses = make(map[string][]*lossLog)
	}
	deliver := func(id string) {
		prior := h.Losses[id]
		n := min(incidentLimit-1, len(prior))
		log := make([]*lossLog, n+1)
		log[0] = r
		copy(log[1:], prior[:n])
		h.Losses[id] = log
	}
	deliver(r.Owner)
	if id := r.Sources[0].Pilot; id != "" && id != r.Owner {
		deliver(id)
	}
}

func (l *ledger) checkLosses(known map[string]string, tickets map[int64]string) error {
	shared := make(map[int64]*lossLog)
	references := make(map[int64]int64)
	for reader, inbox := range l.Losses {
		if known[reader] == "" || len(inbox) == 0 || len(inbox) > incidentLimit {
			return fmt.Errorf("invalid loss archive %q", reader)
		}
		prev := l.Serial + 1
		for _, r := range inbox {
			if r == nil || r.ID <= 0 || r.ID >= prev || !r.valid(known) || (reader != r.Owner && reader != r.Sources[0].Pilot) {
				return fmt.Errorf("invalid private combat record %q", reader)
			}
			if a := shared[r.ID]; a != nil {
				if !reflect.DeepEqual(a, r) {
					return fmt.Errorf("mismatched combat record %d", r.ID)
				}
			} else if tickets[r.ID] != "" {
				return fmt.Errorf("duplicate combat record %d", r.ID)
			}
			if v := l.Wrecks[r.Wreck]; r.Wreck != 0 && v != nil && (v.Lot.Claim != r.Owner || v.Hull != r.Hull || v.System != r.System || v.Orbit != r.Orbit || v.Born != r.At) {
				return fmt.Errorf("mismatched wreck %d", r.Wreck)
			}
			if r.Wreck != 0 {
				if old := references[r.Wreck]; old != 0 && old != r.ID {
					return fmt.Errorf("duplicate wreck reference %d", r.Wreck)
				}
				references[r.Wreck] = r.ID
				if v := l.Wrecks[r.Wreck]; v != nil && shared[r.ID] == nil {
					full := r.remaining()
					pieces := r.fragments()
					for k, f := range v.Pieces {
						if f != pieces[k] {
							return fmt.Errorf("unexpected wreck refraction %d", r.Wreck)
						}
					}
					// Removing cargo is irreversible. The live container must
					// always be a subset of the archived drop.
					for k, n := range v.Stacks {
						if n > full[k] {
							return fmt.Errorf("unexpected wreck cargo %d", r.Wreck)
						}
					}
					if v.Revision == 1 && !maps.Equal(full, v.Stacks) {
						return fmt.Errorf("incomplete new wreck %d", r.Wreck)
					}
				}
			}
			shared[r.ID], tickets[r.ID], prev = r, r.Owner, r.ID
		}
	}
	return nil
}
func (r *lossLog) valid(known map[string]string) bool {
	if r.At < 0 || r.At > 1<<52 || !validPosition(r.System, r.Orbit) || r.Realm != realmOf(r.System, r.Orbit) || known[r.Owner] == "" || r.Name == "" || len(r.Name) > 160 || len(r.Sources) < 1 || len(r.Sources) > contributorLimit+2 || r.Hull < 0 || r.Hull >= vehicleCount || r.Wreck < 0 || r.Wreck >= r.ID || len(r.Goods) > maxLossLines || r.Prints < 0 || r.Prints > blueprintLimit || r.Prints == 0 && r.PrintStatus != "" || r.Prints > 0 && r.PrintStatus != "home" && r.PrintStatus != "lost" {
		return false
	}
	switch r.Mode {
	case "loss", "vacant":
		if r.Hull == capsuleClass || r.Wreck == 0 || farKind(r.Orbit) == abyss {
			return false
		}
	case "medical":
		if r.Hull != capsuleClass || r.Wreck != 0 {
			return false
		}
	case "abyss":
		if r.Wreck != 0 || farKind(r.Orbit) != abyss {
			return false
		}
	default:
		return false
	}
	var total int
	for i, b := range r.Sources {
		if b.Name == "" || len(b.Name) > 240 || b.Kind == "" || len(b.Kind) > 48 || len(b.Method) > 96 || b.Pilot != "" && known[b.Pilot] == "" || b.Hull < -1 || b.Hull >= vehicleCount || b.Applied < 0 || b.Applied > 1<<46 || b.Final != (i == 0) {
			return false
		}
		total += b.Applied
	}
	seen := map[int64]bool{}
	for _, g := range r.Goods {
		if f := g.Piece; f != nil {
			if seen[f.Serial] || f.Serial >= r.ID || r.Mode == "abyss" && g.Status == "space" {
				return false
			}
			seen[f.Serial] = true
		}
		if !g.valid() {
			return false
		}
	}
	return total == r.Damage
}

type incidentCard struct {
	ID       int64  `json:"id"`
	At       int64  `json:"at"`
	Mode     string `json:"mode"`
	Owner    string `json:"owner"`
	Name     string `json:"name"`
	Target   string `json:"target"`
	Hull     int    `json:"hull"`
	System   int    `json:"system"`
	Realm    int    `json:"realm"`
	Damage   int    `json:"damage"`
	Estimate int64  `json:"estimate"`
}
type incidentList struct {
	Type    string           `json:"type"`
	Time    int64            `json:"time"`
	Entries []incidentCard   `json:"entries"`
	Detail  *lossLog         `json:"detail,omitempty"`
	Items   map[int]itemCard `json:"items,omitempty"`
	Live    string           `json:"live,omitempty"`
	Expires int64            `json:"expires,omitempty"`
	Local   bool             `json:"local,omitempty"`
}

func (z *sector) incidents(p *pilot, id int64, now int64) []byte {
	h := &z.world.hub
	h.Lock()
	entries := h.Losses[p.ID]
	var current *flightWreck
	for _, r := range entries {
		if r.ID == id || id == 0 {
			current = h.Wrecks[r.Wreck]
			break
		}
	}
	h.Unlock()
	out := incidentList{Type: "casualties", Time: now, Entries: make([]incidentCard, 0, len(entries))}
	for i, r := range entries {
		v := incidentCard{r.ID, r.At, r.Mode, r.Owner, r.Name, r.Sources[0].Name, r.Hull, r.System, r.Realm, r.Damage, r.estimate()}
		out.Entries = append(out.Entries, v)
		if r.ID == id || id == 0 && i == 0 {
			out.Detail = r
			out.Items = make(map[int]itemCard)
			for _, g := range r.Goods {
				out.Items[g.Item] = recoveryCard(g.Item)
			}
			if current != nil && current.Lot.Expiry > now {
				out.Expires = current.Lot.Expiry
				out.Local = z.info.ID == r.System && z.info.Orbit == r.Orbit && !p.Docked
				out.Live = current.entityID()
			}
		}
	}
	b, err := json.Marshal(out)
	if err != nil {
		panic(err)
	}
	return b
}
