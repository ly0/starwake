package transport

import (
	"strconv"
	"time"

	"starwake/internal/sim"
)

// Seats index actual offset destinations in PinOffer.Wing. Do not let a
// move change an offset after its preview was offered to the recipient.
func (f *fleets) moveSeat(p *peer, c sim.Command, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	members := f.teams[p.team]
	refuse := func(why string) {
		p.problem(why)
		f.roster(p.team, p)
	}
	if p.team == "" || !members[p] || c.Note != p.team || p.seat != c.Value {
		refuse("编队席位已变化，请重新选择")
		return
	}
	if c.Slot < 1 || c.Slot > sim.FleetLimit {
		refuse("请选择 01 到 12 号位")
		return
	}
	if c.Slot == p.seat {
		f.roster(p.team, p)
		return
	}
	for other := range members {
		if other.seat == c.Slot {
			refuse("该席位已有队员，请选择其他空位")
			return
		}
		if invite, ok := other.invitations[p]; ok {
			if !invite.until.After(now) {
				delete(other.invitations, p)
				continue
			}
			if _, wing := invite.point.Wing(p.seat); wing {
				refuse("请先处理会合页待接收的编队邀请")
				return
			}
		}
	}
	if why := p.server.world.ChangeFleet(p.pilot.ID, "seat"); why != "" {
		refuse(why)
		return
	}
	p.seat = c.Slot
	if c := f.muster.crews[p.team]; c != nil {
		c.log(callSign(p) + "　转至 " + strconv.Itoa(p.seat) + " 号位")
		f.muster.update(c)
		f.muster.flush(now)
	}
	f.roster(p.team, nil)
}
