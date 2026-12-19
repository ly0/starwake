package sim

import (
	"fmt"
	"math"
)

const (
	claimPoints = 24
	claimKM     = 30
	assistKM    = 26
)

// This is a snapshot for a single pilot. Never put the running balances in
// raidState or Scene. The shared pulse clock advances independently of it.
type claimBand struct {
	System  int    `json:"system"`
	Site    string `json:"site"`
	Points  int    `json:"points"`
	Repairs int    `json:"repairs"`
	// Position relative to this one fixed site in mm. The driver can plan
	// a coast using the same private fix even where a resting helm has
	// already gone back to compact packets.
	Offset [3]int32 `json:"offset"`
	// Ceiling in metres keeps the two inclusive range tests exact, even
	// where the public tactical marker has been rounded to 10 m.
	Range int    `json:"range"`
	State string `json:"state"`
}

func (r *encounter) standing(p *pilot) claimBand {
	b := claimBand{System: p.sector, Site: r.ID, Points: r.credit[p.ID], Repairs: r.restored[p.ID]}
	b.Offset = millimetres(p.position().sub(axis3{r.source.X, r.source.Y, r.source.Z}))
	d := distance(&p.ship, &r.source.Entity)
	b.Range = int(math.Ceil(d * 1000))
	switch {
	case p.Docked:
		b.State = "dock"
	case p.crossing() || p.masked():
		b.State = "transit"
	case d > claimKM:
		b.State = "outside"
	case b.Points < claimPoints:
		b.State = "short"
	default:
		b.State = "ready"
	}
	return b
}

// A distant observer or an unrelated docked player keeps the compact P3
// record. A contributor retains their own reading on the return journey.
func (z *sector) claimBand(p *pilot) claimBand {
	r := z.space.raid
	if r == nil || r.Post != 0 || farAddress(z.info.Orbit) {
		return claimBand{}
	}
	b := r.standing(p)
	if b.Points == 0 && (b.Range > 31000 || b.State == "dock" || b.State == "transit") {
		return claimBand{}
	}
	return b
}

func (b claimBand) missed() string {
	why := ""
	switch b.State {
	case "dock":
		why = "结算时已停靠"
	case "transit":
		why = "结算时尚在转场"
	case "outside":
		why = fmt.Sprintf("距观测站超过 30 km，还差 %d m", b.Range-claimKM*1000)
	case "short":
		why = fmt.Sprintf("贡献还差 %d 点", claimPoints-b.Points)
	default:
		return ""
	}
	return fmt.Sprintf("本次未结算 · %s（贡献 %d，含修复 %d）", why, b.Points, b.Repairs)
}
