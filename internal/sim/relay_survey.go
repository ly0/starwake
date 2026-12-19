package sim

import (
	"fmt"
	"math"
	"slices"
)

// A radio survey is a private, optional commission on one station-to-gate
// chord. Neither the addresses nor bearings used to qualify it are client
// coordinates. Stored distances describe actual receptions.
type relayPlan struct {
	Ref    int64 `json:"ref"`
	System int   `json:"system"`
	Port   int   `json:"port"`
	Gate   int   `json:"gate"`
	Auto   bool  `json:"auto,omitempty"`
	Site   int   `json:"site,omitempty"`
	ToPort int   `json:"toPort,omitempty"`
	ToGate int   `json:"toGate,omitempty"`
}

func relayKey(id, port, gate int) uint32 {
	return uint32((id*64+port)*64 + gate)
}

func relayLeg(id, port, gate int) bool {
	if !hasStation(id, port) || exitAt(id, gate) < 0 {
		return false
	}
	d := orbitAU(id, port, gate)
	return d >= 30 && d <= 42
}

func relayPay(id, port, gate int) int {
	return 900 + 20*int(orbitAU(id, port, gate))
}

// The 12 AU standard transmitter leaves an uncovered section. A 24 AU
// antenna on the pilot's craft has to cover both ends. Leave a local
// grid of clearance for the approach and station-keeping manoeuvres.
func (q relayPlan) candidate(site int) bool {
	m, ok := readMidpoint(q.System, site)
	if !ok || m.a != min(q.Port, q.Gate) || m.b != max(q.Port, q.Gate) || !m.clear(q.System) {
		return false
	}
	for _, way := range [2]int{q.Port, q.Gate} {
		d := waySpace(q.System, way).sub(m.point).length()
		if d <= 12*kmAU+400 || d > sweepMaxKM-400 {
			return false
		}
	}
	return true
}

func (q relayPlan) complete() bool { return q.ToPort != 0 && q.ToGate != 0 }
func (q relayPlan) sampleValid(way, d int) bool {
	if d == 0 {
		return true
	}
	return float64(d) > 12*kmAU && d <= sweepMaxKM && math.Abs(waySpace(q.System, way).sub(waySpace(q.System, q.Site)).length()-float64(d)) <= 400
}

func (c *career) validRelays() bool {
	for i, k := range c.Relays {
		if i > 0 && c.Relays[i-1] >= k || !relayLeg(int(k>>12), int(k>>6&63), int(k&63)) {
			return false
		}
	}
	q := c.Relay
	if q.Ref == 0 {
		return q == (relayPlan{})
	}
	if q.Ref < 1 || q.Ref > c.Serial || !relayLeg(q.System, q.Port, q.Gate) {
		return false
	}
	if _, ok := slices.BinarySearch(c.Relays, relayKey(q.System, q.Port, q.Gate)); ok {
		return false
	}
	if q.Site == 0 {
		return q.ToPort == 0 && q.ToGate == 0
	}
	if q.Auto || !q.candidate(q.Site) || !q.sampleValid(q.Port, q.ToPort) || !q.sampleValid(q.Gate, q.ToGate) {
		return false
	}
	return q.complete() || slices.ContainsFunc(c.Markers, func(m bookmark) bool { return m.ID == q.System && m.Orbit == q.Site })
}

func (p *pilot) flagRelaySite(id, way int) bool {
	q := &p.Relay
	if q.Ref == 0 || q.Site != 0 || q.System != id || !q.candidate(way) {
		return false
	}
	q.Site, q.Auto = way, false
	p.dirty()
	p.notice("中继选址 · 航标在双向覆盖区，抵达后请折返测量")
	return true
}

func (p *pilot) relayRemoved(m bookmark) {
	q := &p.Relay
	if q.Ref == 0 || q.Site == 0 || m.ID != q.System || m.Orbit != q.Site || q.complete() {
		return
	}
	for _, other := range p.Markers {
		if other.ID == q.System && other.Orbit == q.Site {
			return
		}
	}
	q.Site, q.ToPort, q.ToGate = 0, 0, 0
	p.notice("中继航标已移除，请重新留标并测量两端")
}

func (p *pilot) relayMark(z *sector) {
	q := &p.Relay
	if !q.Auto || q.System != z.info.ID || !p.passingHalfway() {
		return
	}
	a, b := z.info.Orbit, p.voyage.To
	if !(a == q.Port && b == q.Gate || a == q.Gate && b == q.Port) {
		return
	}
	z.markInFlight(p, Command{Origin: q.System + 1, Item: a, Value: b, Note: "中继 · " + geo.Stars[exitAt(q.System, q.Gate)].Name})
}

// Called on the same locked tick and with the same origin, direction and
// passband as the echoes response. A broad listen or a fly-by is useful
// reconnaissance but cannot stand in for a pair of directed observations.
func (z *sector) recordRelay(p *pilot, r *sweepReport, eye, n axis3) {
	q := &p.Relay
	if q.Ref == 0 || q.Site == 0 || q.Site != z.info.Orbit || q.System != z.info.ID ||
		p.Docked || p.crossing() || p.Action == "spool" || p.Action == "slip" || r.Angle > 120 || r.Problem != "" {
		return
	}
	var out *int
	switch r.Aim {
	case q.Port:
		out = &q.ToPort
	case q.Gate:
		out = &q.ToGate
	default:
		return
	}
	if *out != 0 {
		return
	}
	v := waySpace(q.System, r.Aim).sub(eye)
	d := int(math.Round(v.length()))
	if !containsSignal(v, n, float64(r.Range), math.Cos(float64(r.Angle)*math.Pi/3600)) || !q.sampleValid(r.Aim, d) {
		return
	}
	*out = d
	p.dirty()
	if q.complete() {
		p.notice("中继测量完成 · 请返回" + stationName(q.System, q.Port) + "停靠交付")
	} else {
		p.notice("已测得" + wayName(q.System, r.Aim) + " · 请转向另一端")
	}
}

func (z *sector) relaySurvey(p *pilot, c Command, now int64) {
	q := &p.Relay
	id, port, gate := c.Origin-1, c.Item, c.Value
	if !relayLeg(id, port, gate) {
		p.notice("委托要求本站至本地星门相距 30 至 42 AU")
		return
	}
	key := relayKey(id, port, gate)
	index, paid := slices.BinarySearch(p.Relays, key)
	if paid {
		p.notice("此站门航段已归档")
		return
	}
	if c.Mode == "book" || c.Mode == "manual" {
		if z.info.ID != id || z.info.Orbit != port || p.crossing() || p.Action == "spool" || p.Action == "slip" {
			p.notice("请先抵达委托站")
			return
		}
		if q.Ref != 0 || p.Serial >= 1<<53-1 || c.Ref != p.Serial+1 {
			p.notice("请核对现有中继委托")
			return
		}
		plan := relayPlan{Ref: c.Ref, System: id, Port: port, Gate: gate, Auto: c.Mode == "book"}
		for _, m := range p.Markers {
			if m.ID == id && plan.candidate(m.Orbit) {
				plan.Site, plan.Auto = m.Orbit, false
				break
			}
		}
		if plan.Site == 0 && len(p.Markers) >= bookmarkLimit {
			p.notice("请先腾出一个私人航标名额")
			return
		}
		p.Serial++
		*q = plan
		p.dirty()
		switch {
		case q.Site != 0:
			p.notice("已找到合适的私人航标 · 可以前往测量")
		case q.Auto:
			p.notice("已预约留标 · 请折航到" + wayName(id, gate) + "门前")
		default:
			p.notice("已接中继委托 · 请在航段中部手动留标")
		}
		return
	}
	if q.Ref == 0 || q.Ref != c.Ref || q.System != id || q.Port != port || q.Gate != gate {
		p.notice("委托已变更，请核对记录")
		return
	}
	switch c.Mode {
	case "cancel":
		*q = relayPlan{}
		p.dirty()
		p.notice("委托已撤销，私人航标保留")
	case "reserve":
		if q.Site != 0 || q.Auto || len(p.Markers) >= bookmarkLimit {
			p.notice("请核对航标与剩余名额")
			return
		}
		q.Auto = true
		p.dirty()
		p.notice("已预约下次直飞航段中点留标")
	case "file":
		if !p.Docked || z.info.ID != id || z.info.Orbit != port {
			p.notice("请在委托站停靠交付")
			return
		}
		if !q.complete() {
			p.notice("请在同一个中继点测量两端")
			return
		}
		amount := relayPay(id, port, gate)
		if p.Credits > maxBalance-amount {
			p.notice("钱包余额达到上限")
			return
		}
		p.Relays = slices.Insert(p.Relays, index, key)
		*q = relayPlan{}
		p.Standing++
		p.Credits += amount
		p.write(now, "测绘局 · "+z.info.Name+"中继选址", amount)
		p.notice(fmt.Sprintf("选址已归档 · 信用点 +%d · 声望 +1 · 私人航标保留", amount))
	}
}
