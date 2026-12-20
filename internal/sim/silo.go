package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
	"strconv"
)

const (
	siloDay     = int64(86400)
	siloHours   = 2 * 3600
	siloAdvance = 2 * 3600
	siloShield  = 30000
	siloLink    = 600
	siloExit    = 120
	siloRange   = 30.0
)

// Only the committed opening and accepted damage are durable. Reading a
// panel must never redraw a window, even on an old save. A changed timer
// takes effect on the next draw and does not move the current interval.
type siloClock struct {
	Open   int64 `json:"open,omitempty"`
	Damage int   `json:"damage,omitempty"`
}

func (c siloClock) closes() int64       { return c.Open + siloHours }
func (c siloClock) live(now int64) bool { return c.Open > 0 && c.Open <= now && now < c.closes() }
func (c siloClock) public(now int64) bool {
	return c.Open > 0 && c.Open-siloAdvance <= now && now < c.closes()
}
func (x *stead) collects() bool {
	return x != nil && x.Item == orbitalLift && planetFlux(x.Realm, x.Planet).Material > 0
}
func (x *stead) validSilo() bool {
	c := x.Silo
	return c == (siloClock{}) || x.collects() && c.Open > 0 && c.Open >= x.Finish && c.Open < 1<<44 && c.Damage >= 0 && c.Damage <= siloShield
}
func (x *stead) drawWindow(after int64) siloClock {
	// Sample a wrapped normal distribution on the UTC clock, then choose
	// its first occurrence at least three days after the preceding close.
	r := rand.New(rand.NewPCG(uint64(x.ID)^0x7cf882ba0c8c15d7, uint64(after)^0x5c2de453ed9f7423))
	offset := int64(x.Timer)*3600 + int64(math.Round(r.NormFloat64()*10800))
	delay := (offset - after) % siloDay
	if delay < 0 {
		delay += siloDay
	}
	return siloClock{Open: after + 3*siloDay + delay}
}
func (x *stead) raidWindow(now int64) siloClock {
	if !x.collects() {
		return siloClock{}
	}
	c := x.Silo
	if c.Open == 0 {
		c = x.drawWindow(x.Finish)
	}
	for c.closes() <= now {
		c = x.drawWindow(c.closes())
	}
	return c
}
func (x *stead) reagents(h *clearingHouse, id string) bool {
	return x.management(h, id) || x.Profile != 0 && x.permitted(h, id, "reagents")
}

type raidBeam struct {
	Pilot    string `json:"pilot"`
	Start    int64  `json:"start"`
	End      int64  `json:"end"`
	Friendly bool   `json:"friendly,omitempty"`
	sent     int
}

type siphonReport struct {
	Port       int64     `json:"port"`
	Open       int64     `json:"open,omitempty"`
	Close      int64     `json:"close,omitempty"`
	Shield     int       `json:"shield"`
	Material   int       `json:"material"`
	Duration   int       `json:"duration,omitempty"`
	Authorized bool      `json:"authorized,omitempty"`
	Beam       *raidBeam `json:"beam,omitempty"`
}
type raidLanding struct {
	siphonReport
	Star   int    `json:"star"`
	Planet int    `json:"planet"`
	Way    int    `json:"way"`
	Name   string `json:"name"`
	Owner  string `json:"owner"`
	Own    bool   `json:"own,omitempty"`
}

func siloID(id int64) string { return "silo-" + strconv.FormatInt(id, 36) }
func (h *clearingHouse) siloCard(x *stead, id string, here bool, now int64) *siphonReport {
	if !x.collects() || !x.built(now) {
		return nil
	}
	f := planetFlux(x.Realm, x.Planet)
	b := &siphonReport{Port: x.ID, Material: f.Material}
	if id != "" {
		b.Authorized = x.reagents(h, id)
		b.Duration = siloLink
		if b.Authorized {
			b.Duration /= 2
		}
	}
	c := x.raidWindow(now)
	if here || id != "" && x.management(h, id) || c.public(now) {
		b.Open, b.Close, b.Shield = c.Open, c.closes(), siloShield-c.Damage
		if run := h.thefts[x.ID]; run != nil && c.live(now) {
			copy := *run
			b.Beam = &copy
		}
	}
	return b
}
func (h *clearingHouse) openings(now int64, user string, private bool) []raidLanding {
	var out []raidLanding
	for k, raw := range h.Yards {
		if !raw.collects() || !raw.built(now) {
			continue
		}
		mine := private && raw.management(h, user)
		if private && !mine {
			continue
		}
		x := h.yard(k, now)
		if !mine && !x.Silo.public(now) {
			continue
		}
		row := raidLanding{siphonReport: *h.siloCard(x, user, mine, now), Star: x.Realm, Way: x.Way, Planet: x.Planet, Name: x.Title, Own: mine}
		if g := h.Network.Charters[x.Corporation]; g != nil {
			row.Owner = g.Tag
		}
		out = append(out, row)
	}
	slices.SortFunc(out, func(a, b raidLanding) int {
		if a.Open != b.Open {
			if a.Open < b.Open {
				return -1
			}
			return 1
		}
		return int(a.Port - b.Port)
	})
	return out
}

func (x *stead) collectionTerms() string {
	if !x.collects() {
		return ""
	}
	return fmt.Sprintf("当前试剂仓开放时刻保持不变。后续窗口按 %02d 时 UTC 附近抽取。", x.Timer)
}
