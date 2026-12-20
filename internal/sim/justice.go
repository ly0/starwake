package sim

import (
	"fmt"
	"math"
	"strings"
)

// Absolute server times in seconds except for the millisecond intercept. An offline pilot's clocks continue to
// run. A private engagement never changes a bystander's right to engage.
type engagement struct {
	Peer  string `json:"peer,omitempty"`
	Until int64  `json:"until,omitempty"`
}

type justice struct {
	Criminal  int64         `json:"criminal,omitempty"`
	Suspect   int64         `json:"suspect,omitempty"`
	Weapons   int64         `json:"weapons,omitempty"`
	Intercept int64         `json:"intercept,omitempty"` // private absolute milliseconds of first police contact
	Response  int64         `json:"response,omitempty"`
	Review    int64         `json:"review,omitempty"` // settlement time of the current best bounty
	Bounty    int           `json:"bounty,omitempty"`
	Standing  int           `json:"standing,omitempty"` // hundredths
	Rights    [8]engagement `json:"rights,omitzero"`
}

type challenge struct {
	From  string `json:"from,omitempty"`
	Name  string `json:"name,omitempty"`
	Until int64  `json:"until,omitempty"`
}

const (
	forbidden      = "blocked"
	criminal       = "criminal"
	suspect        = "suspect"
	officerVariant = 4
	// Outlaw is determined at the displayed tenth. -4.95 rounds to -5.0.
	outlawStanding = -495
	felonySeconds  = 900
	weaponsSeconds = 60
	limitedSeconds = 300
)

func (l justice) valid(id string) bool {
	validTime := func(n int64) bool { return n >= 0 && n <= 1<<52 }
	if !validTime(l.Criminal) || !validTime(l.Suspect) || !validTime(l.Weapons) || (!validTime(l.Response) || l.Response > (1<<52)/1000-1) || !validTime(l.Intercept) || l.Standing < -1000 || l.Standing > 500 || l.Criminal > 0 && l.Suspect > 0 {
		return false
	}
	if !validTime(l.Review) || (l.Review == 0) != (l.Bounty == 0) || l.Bounty < 0 || l.Bounty > maximumBounty || l.Bounty%600 != 0 {
		return false
	}
	for i, r := range l.Rights {
		if r == (engagement{}) {
			continue
		}
		if !validTime(r.Until) || r.Until == 0 || len(r.Peer) == 0 || len(r.Peer) > 96 || r.Peer == id || strings.ContainsAny(r.Peer, "\n\r\x00") {
			return false
		}
		for _, prior := range l.Rights[:i] {
			if prior.Peer == r.Peer {
				return false
			}
		}
	}
	return true
}

// One personal, real-time bounty window. The security review follows the
// pilot across jumps, docking, checkpoints and server restarts. Ordinary
// bounties, cargo and chapter progress are still granted on every kill.
const reviewSeconds = 300
const maximumBounty = 3600

func (l *justice) award(now int64) {
	if l.Review == 0 || now < l.Review {
		return
	}
	// The simulation stores personal standing in hundredths, and the gain
	// scale in basis points. Scale by the gap to ten, cap at positive five.
	bp := l.Bounty / 100
	if bp > 0 {
		gain := max(1, ((1000-l.Standing)*bp+5000)/10000)
		l.Standing = min(500, l.Standing+gain)
	}
	l.Review, l.Bounty = 0, 0
}

func (p *pilot) commend(now int64, bounty int) {
	l := &p.Law
	l.award(now)
	if l.Standing >= 500 || bounty < 600 {
		return
	}
	if l.Review == 0 {
		l.Review = now + reviewSeconds
	}
	l.Bounty = max(l.Bounty, min(maximumBounty, bounty/600*600))
	p.fresh = true
}

func (l *justice) expire(now int64) {
	l.award(now)
	if l.Criminal <= now {
		l.Criminal = 0
	}
	if l.Suspect <= now {
		l.Suspect = 0
	}
	if l.Weapons <= now {
		l.Weapons = 0
	}
	for i, r := range l.Rights {
		if r.Until <= now {
			l.Rights[i] = engagement{}
		}
	}
}
func (l *justice) tag(now int64) string {
	if flag := l.localFlag(now); flag != "" {
		return flag
	}
	if l.Standing <= outlawStanding {
		return "outlaw"
	}
	return ""
}
func (l *justice) right(peer string, now int64) bool {
	for _, r := range l.Rights {
		if r.Peer == peer && r.Until > now {
			return true
		}
	}
	return false
}
func (l *justice) slot(peer string, now int64) int {
	n := -1
	for i, r := range l.Rights {
		if r.Peer == peer {
			return i
		}
		if n < 0 && r.Until <= now {
			n = i
		}
	}
	return n
}
func reciprocate(p, q *pilot, now int64) bool {
	i, j := p.Law.slot(q.ID, now), q.Law.slot(p.ID, now)
	if i < 0 || j < 0 {
		return false
	}
	p.Law.Rights[i] = engagement{q.ID, now + limitedSeconds}
	q.Law.Rights[j] = engagement{p.ID, now + limitedSeconds}
	p.fresh, q.fresh = true, true
	return true
}

// The right to interact with a contact, the durability of its hull and the
// civil consequences of activating an offensive cycle are independent.
// The generated labels are also sent by the compact scope dictionary.
func (z *sector) disposition(e *Entity, now int64) (tag string, immortal bool) {
	if e == nil {
		return "", true
	}
	switch e.Kind {
	case bombKind:
		return "munition", e.HP <= 0
	case "player", "drone":
		if z.stationWing(e) != nil {
			return "infrastructure", e.Immortal
		}
		if p := z.principal(e); p != nil {
			return p.Law.tag(now), e.Immortal
		}
	case "vacant":
		return "vacant", false
	case "pirate":
		if strings.Contains(e.ID, "seam-") {
			return "belt", e.Immortal
		}
		if e.Variant > 0 {
			return "intercept", e.Immortal
		}
		return "raider", e.Immortal
	case "coffer":
		return "", e.Immortal
	case "raider", "warden":
		return "rift", e.Immortal
	case "guard":
		if e.Variant == officerVariant {
			if e.Flag == "sentry" || e.Flag == "marshal" || e.Flag == "police" {
				return e.Flag, e.Immortal
			}
			return "patrol", e.Immortal
		}
		return "patrol", e.Immortal
	case "trader":
		if z.battle != nil && z.battle.protected(e) {
			return "convoy", e.Immortal
		}
		// Timetabled liners are projections of a system-wide schedule.
		// Rescue ships and the physical cargo escort have separate roles.
		if portJob(e) != nil || e.ID == z.crew[3].ID && e.ID != "" {
			return "civil", e.Immortal
		}
		if c := z.convoy; c != nil && c.ID == e.ID {
			return "convoy", e.Immortal
		}
		return "service", true
	case "habitat", "depot", "silo":
		return "infrastructure", e.Immortal
	case "station", "gate":
		return "infrastructure", true
	case "wreck", "flotsam":
		return "salvage", e.Immortal
	}
	return "", true
}
func (z *sector) liability(p *pilot, e *Entity, now int64) string {
	if schoolSpace(z.info.ID) && e != nil && (e.Kind == "player" || e.Kind == "drone" || e.Kind == "vacant" || e.Kind == "habitat") {
		return forbidden
	}
	if !z.scannable(p, e) {
		return forbidden
	}
	mark, immune := z.disposition(e, now)
	switch e.Kind {
	case "player", "drone":
		if f := z.stationWing(e); f != nil {
			if v := z.posts[f.post]; v == nil || v.Principal == p.ID || immune || f.HP <= 0 {
				return forbidden
			}
			break
		}
		q := z.principal(e)
		if q == nil || q == p || q.masked() || q.Docked || q.crossing() || q.Action == "slip" || immune {
			return forbidden
		}
		if mark != "" || p.Law.right(q.ID, now) {
			return ""
		}
		if e.Kind == "player" && q.inCapsule() && z.info.Security > 0 {
			return criminal
		}
	case "vacant":
		if e.HP <= 0 || z.vacant[e.ID] == nil {
			return forbidden
		}
		if e.Principal == p.ID {
			return ""
		}
	case "wreck", "flotsam":
		if immune || e.HP <= 0 {
			return forbidden
		}
		if z.lawfulWreck(p, e.Principal, now) {
			return ""
		}
		if schoolSpace(z.info.ID) {
			return forbidden
		}
	case bombKind, "pirate", "raider", "warden", "coffer", "silo":
		if immune || e.HP <= 0 {
			return forbidden
		}
		return ""
	case "habitat", "depot":
		if immune || e.HP <= 0 || e.Principal == p.ID {
			return forbidden
		}
		if e.Kind == "depot" && z.info.Security > 0 {
			return suspect
		}
	case "station", "gate", "trader", "guard":
		// An immune public installation can still register an attempted
		// attack. Resource/progress counters never stand in for hit points.
	default:
		return forbidden
	}
	if z.info.Security >= .5 {
		return criminal
	}
	if z.info.Security > 0 {
		return suspect
	}
	return ""
}
func (z *sector) canAttack(p *pilot, e *Entity) bool {
	return z.liability(p, e, z.world.now()) != forbidden
}
func (z *sector) orderFire(p *pilot, e *Entity, c Command, closeIn bool) bool {
	if p.invulnerable() {
		p.notice("应急保护中不能射击")
		return false
	}
	risk := z.liability(p, e, z.world.now())
	if risk == forbidden {
		p.notice("该目标无法交战或仍受航行保护")
		return false
	}
	if (c.Origin != 0 || c.Mode != "" || risk != "") && (c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || risk != c.Mode) {
		p.notice("交战条件已变或尚未授权，请重新选择目标")
		return false
	}
	if !p.allowRisk(risk) {
		return false
	}
	if p.stats.Equipment != nil {
		return z.runChannels(p, e, c, closeIn, risk)
	}
	if c.Slot != 0 || !z.requestFire(p, e, closeIn) {
		return false
	}
	p.consent = risk
	return true
}

func (z *sector) factionPursuit(p *pilot) bool {
	return !p.inCapsule() && z.info.Security >= .5 && p.Law.Standing <= -700+int(math.Round(z.info.Security*500))
}

func (z *sector) offense(p *pilot, e *Entity, risk string, now int64) {
	l := &p.Law
	fresh := l.Criminal <= now && (risk == criminal || l.Suspect <= now)
	if risk == criminal || l.Criminal > now {
		l.Criminal, l.Suspect = now+felonySeconds, 0
	} else {
		l.Suspect = now + felonySeconds
	}
	if fresh {
		name := e.Name
		if q := z.players[e.ID]; q != nil && q.masked() {
			name = "未识别接触"
		}
		fine := 10
		if risk == criminal {
			fine = 25
		}
		l.Standing = max(-1000, l.Standing-fine)
		if l.Criminal > now {
			if z.info.Security >= .5 {
				p.notice("刑事标记 15 分钟 · " + name + " · 高安执法队正在响应")
			} else {
				p.notice("刑事标记 15 分钟 · " + name + " · 进入高安将遭执法追缉")
			}
		} else {
			p.notice("嫌疑标记 15 分钟 · " + name + " · 所有飞行员可合法交战")
		}
		p.write(now, "治安记录 · "+name, 0)
	}
	if z.info.Security >= .5 {
		if l.Criminal > now && l.Intercept == 0 {
			if p.escortGuard != nil && p.escortGuard.Flag == "marshal" && &p.escortGuard.Entity != e {
				z.dismissPatrol(p)
			}
			z.scheduleResponse(p)
		}
	} else if z.gate.Kind == "gate" || z.port.Kind == "station" {
		p.sentry = true
	}
	p.fresh, z.fresh = true, true
}

// Charge at activation, never on selection or locking. A suspect timer
// expiring during acquisition cannot silently turn a legal order into a crime.
func (z *sector) commitCycle(p *pilot, e *Entity, now int64) bool {
	return z.commitAuthorized(p, e, now, p.consent)
}
func (z *sector) commitAuthorized(p *pilot, e *Entity, now int64, consent string) bool {
	risk := z.liability(p, e, now)
	if !p.Safety.permits(risk) || risk != "" && risk != consent {
		return false
	}
	if risk != "" {
		z.offense(p, e, risk, now)
	}
	if q := z.principal(e); q != nil {
		if risk == "" && !reciprocate(p, q, now) {
			return false
		}
		p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
		q.PendingTrace = now + 900
		p.PendingTrace = now + 900
		q.fresh = true
	} else if risk != "" {
		p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	}
	return true
}

// A private invitation is local and short-lived. Both parties must be in
// free flight on the same grid at acceptance time. Each side can then act
// against the other for five minutes, independent of fleet and guild colors.
func (z *sector) challengeOrder(p *pilot, c Command, now int64) {
	if schoolSpace(z.info.ID) {
		p.notice("归航学区禁止决斗")
		return
	}
	q := z.players[c.Target]
	if q == nil || p == q || c.Origin != p.sector+1 || c.Item != z.info.Orbit || p.masked() || q.masked() || !z.canAddress(p, &q.ship, c.Mode == "accept" || c.Mode == "decline") {
		p.notice("请在当前航区选择在航的飞行员")
		return
	}
	switch c.Mode {
	case "offer":
		if p.Law.right(q.ID, now) || p.challengeAt > now || q.Invite.Until > now || p.Law.tag(now) != "" || q.Law.tag(now) != "" {
			p.notice("此时无法发起演练邀请")
			return
		}
		q.Invite = challenge{p.ID, p.ship.Name, now + 30}
		q.inviter = p
		p.challengeAt = now + 30
		q.notice(p.ship.Name + " 提出限时交战 · 接受前双方仍受保护")
		p.notice("已发送演练邀请，有效期 30 秒")
	case "accept", "decline":
		if p.inviter != q || p.Invite.Until <= now || p.Invite.From != q.ID || c.Ref != p.Invite.Until {
			p.notice("邀请已失效")
			return
		}
		p.Invite, p.inviter = challenge{}, nil
		if c.Mode == "decline" {
			q.notice(p.ship.Name + " 谢绝了演练")
			return
		}
		if p.Law.tag(now) != "" || q.Law.tag(now) != "" || !reciprocate(p, q, now) {
			p.notice("当前无法建立交战许可")
			return
		}
		p.notice("双方交战许可生效 · 5 分钟 · 舰船和货物仍会损失")
		q.notice(p.ship.Name + " 已接受 · 5 分钟内可相互交战")
	}
	p.fresh, q.fresh, z.fresh = true, true, true
}
func (z *sector) held(p *pilot, op string, now int64) bool {
	if p.theftBlock(op) {
		return true
	}
	if reason := p.systemBlock(op); reason != "" {
		p.notice(reason)
		return true
	}
	if p.fixedBlocks(op, now) {
		return true
	}
	if p.SlingMS > 0 {
		switch op {
		case "workshop", "air", "lock", "unlock", "battery", "repair", "safety":
		default:
			p.notice("转接台预热中，舰首方向已锁定")
			return true
		}
	}
	if z.holdInLab(p, op) || z.firmament(p, op) {
		return true
	}
	if p.Docked {
		return false
	}
	switch op {
	case "dock", "jump":
		if op == "jump" && capital(p.Active) && p.lockedField().count > 0 {
			p.notice("聚焦拦截中，旗舰不能使用星门")
			return true
		}
		// Let the capsule leave the wreck immediately. Each port and
		// gate checks the handover again at physical admission.
		if p.Law.Weapons > now {
			p.notice(fmt.Sprintf("交战计时 · %d 秒后可停靠或过门", p.Law.Weapons-now))
			return true
		}
		// A regional pursuit is not a universal public flag or a docking ban.
		if !p.inCapsule() && op == "dock" && z.info.Security >= .5 && p.Law.Standing <= outlawStanding {
			p.notice("个人安等达到通缉线 −4.95，高安区拒绝本舰停靠")
			return true
		}
	case "slip", "slipMark", "returnMark", "transferOrbit", "arrivalOrbit", "standby":
		if p.foldHeld() {
			p.notice(p.heldReason())
			return true
		}
	default:
		return false
	}
	if !p.inCapsule() && p.Law.pending(now) && z.info.Security >= .5 {
		p.notice("刑事追缉期间，高安区禁止跃迁、过门和停靠")
		return true
	}
	return false
}
