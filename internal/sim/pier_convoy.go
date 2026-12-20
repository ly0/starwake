package sim

import (
	"fmt"
	"math"
)

// The public schedule contains no gunner identity, account balance, inventory
// or access list. A route belongs to a specific physical grid and berth.
type pierConvoy struct {
	Host    string       `json:"host"`
	Title   string       `json:"title"`
	Berth   int          `json:"berth"`
	Reward  int          `json:"reward"`
	Raiders []pierTarget `json:"raiders,omitempty"`
}
type pierTarget struct {
	ID  string `json:"id"`
	Job string `json:"job"`
}
type portBoard struct {
	Reason string     `json:"reason,omitempty"`
	Slots  []portRate `json:"slots"`
}
type portRate struct {
	Reward int `json:"reward"`
	Need   int `json:"need"`
}

func pierRate(level int) int {
	return codex.Convoys[level-1].Reward + 48000*level
}

func (z *sector) inboundStatus(x *stead, now int64) string {
	switch {
	case z.info.Security >= .5 || schoolSpace(z.info.ID):
		return "危险航班只进入低安和零安港区"
	case x == nil || !x.fixed() || x.Item < 5332 || x.Item-5332 >= len(installedDoors) || !x.built(now) || !x.warm() || x.Retirement != 0 || z.posts[x.ID] == nil:
		return "接应港需要正常运行的驻港建筑"
	case x.Reinforced > now || x.Recover > now:
		return "港区正在强化或抢修"
	}
	return ""
}
func (z *sector) inboundBlock(x *stead, now int64) string {
	if why := z.inboundStatus(x, now); why != "" {
		return why
	}
	if z.convoy != nil {
		return "本区已有在途航班或正在结算"
	}
	for _, u := range x.Parts {
		a := product(u.Item)
		if u.On && u.Done <= now && wallRack(a) && a.Role == "bastion" && u.Clip.Units > 0 && wallCapacity(a, product(u.Clip.Charge)) > 0 {
			return ""
		}
	}
	return "请先为在线的多用途导弹发射器装弹"
}
func (z *sector) portOffers(x *stead, p *pilot, now int64) *portBoard {
	board := &portBoard{Reason: z.inboundBlock(x, now)}
	for i, plan := range codex.Convoys {
		board.Slots = append(board.Slots, portRate{Reward: pierRate(i + 1), Need: max(0, plan.Need-p.History.Convoys)})
	}
	return board
}

// Called with the market lock held. Do not call callConvoy, which takes its
// own lock and departs from the public shipping office in the central grid.
func (z *sector) dispatchPier(h *clearingHouse, x *stead, p *pilot, req Command, now int64) string {
	if why := z.inboundBlock(x, now); why != "" {
		return why
	}
	if req.Item < 1 || req.Item > len(codex.Convoys) || req.Target != "" || req.Origin != 0 || req.Slot != 0 {
		return "请选择接应班次"
	}
	plan := codex.Convoys[req.Item-1]
	if p.History.Convoys < plan.Need {
		return "护航资历不足"
	}
	id := fmt.Sprintf("convoy-%x", h.next())
	for z.objects[id] != nil {
		id = fmt.Sprintf("convoy-%x", h.next())
	}
	c := &escortRoute{post: x.ID, crossing: crossing{
		ID: id, Name: plan.Name, Level: req.Item, Phase: "ready", Ready: 60, Time: 2250 + req.Item*300, Capacity: plan.Shield, Pilots: 1,
		Arrival: &pierConvoy{Host: postID(x.ID), Title: x.Title, Reward: pierRate(req.Item)}},
		vessel:  Entity{ID: id, Name: plan.Call, Kind: "trader", Variant: 1, Action: "idle", HP: plan.HP, MaxHP: plan.HP, Shield: plan.Shield},
		records: make(map[string]*watchEntry)}
	c.deadline = now + int64(c.Time*TickMS/1000) + 15
	c.vessel.RimM = freightRadius(&c.vessel)
	if !z.approachChannel(x, c) {
		return "港口水平净空不足，无法安排进场"
	}
	c.join(p.ID)
	z.convoy = c
	z.objects[id] = &c.vessel
	z.announce(fmt.Sprintf("%s 呼叫 %s · %02d 号侧港，12 秒后开始进场，护航舰请前来接应", plan.Call, x.Title, c.Arrival.Berth))
	return ""
}

func freightRadius(e *Entity) int {
	return int(math.Ceil(1000 * portLibrary().traffic[trafficHull(e)]))
}

// Move along the actual rotated door normal, including its lateral offset
// and height. Protect the swept approach and the width of the interception
// corridor instead of picking a point on the building's bounding sphere.
func (z *sector) approachChannel(x *stead, c *escortRoute) bool {
	base := flightCenter(&z.posts[x.ID].Entity)
	f := z.trafficSpace(&c.vessel)
	const length = 46.
	const width = 9.
	doors := installedDoors[x.Item-5332]
	for j := range doors {
		line, ok := berthDoor(x.Item, x.installedFace(), x.rim(), (j+c.Level-1)%len(doors))
		if !ok || line.width < 2*f.radius {
			continue
		}
		end, ok := line.threshold(x.rim() + f.radius + .20)
		if !ok {
			continue
		}
		end = base.add(end)
		start := end.add(line.out.mul(length))
		if !occupies(z.limitKM()-width, start.x, start.y, start.z) || !occupies(z.limitKM()-width, end.x, end.y, end.z) || f.body.cast(start, end.sub(start), f.radius+.05).hit() {
			continue
		}
		clear := true
		for number, d := range z.posts {
			if number == x.ID {
				continue
			}
			if r := width + d.rim(); laneDistance2(start, end, flightCenter(&d.Entity)) <= r*r {
				clear = false
				break
			}
		}
		if !clear {
			continue
		}
		names := []string{"外环等候点", "前哨浮标", "转运引桥", "检疫光束", "港外安全线", fmt.Sprintf("%02d 号侧港", line.number)}
		for i, km := range []float64{length, 36, 24, 16, 9, 0} {
			q := end.add(line.out.mul(km))
			c.Path = append(c.Path, waypoint{Name: names[i], X: q.x, Y: q.y, Z: q.z})
		}
		c.length = length
		c.axis = line.out
		c.vessel.Face = c.vessel.Face.turned(c.axis.mul(-1))
		c.Arrival.Berth = line.number
		c.vessel.X, c.vessel.Y, c.vessel.Z = start.x, start.y, start.z
		return true
	}
	return false
}

func (z *sector) holdsPier(c *escortRoute, p *pilot) bool {
	if c.post == 0 || !p.Docked || p.Citadel != c.post {
		return false
	}
	d := z.fireDecks[c.post]
	return d != nil && d.helm == p
}
func (z *sector) escortPresent(c *escortRoute, p *pilot) bool {
	return z.holdsPier(c, p) || !p.Docked && !p.masked() && !p.crossing() && distance(&p.ship, &c.vessel) <= 14
}
func (z *sector) inboundClear(c *escortRoute, now int64) bool {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	return z.inboundStatus(h.Yards[c.post], now) == ""
}
func (z *sector) reserveMouth(host string) bool {
	c := z.convoy
	return c != nil && c.Arrival != nil && !c.ended() && c.Arrival.Host == host
}

func (z *sector) guideConvoy(c *escortRoute, to axis3) (float64, bool) {
	dest := Entity{X: to.x, Y: to.y, Z: to.z}
	if c.post == 0 {
		return c.helm.berth(&c.vessel, &dest, npcDrive(5, 1070), 0)
	}
	c.vessel.Target = c.Arrival.Host
	m := z.slowNPC(&c.vessel, z.windDrive(&c.vessel, npcDrive(5, 1150)))
	return c.helm.land(z.trafficSpace(&c.vessel), &c.vessel, &dest, m, 0)
}
