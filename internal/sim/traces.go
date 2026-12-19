package sim

import (
	"cmp"
	"fmt"
	"math"
	"slices"
	"strconv"
	"strings"
)

// A mobile result is one sample. No pilot ID, owner, direction of motion,
// fitting or live entity pointer survives in the report. The landing
// point never follows the subject after a scan has completed.
type traceSample struct {
	Realm, Way          int
	Stamp               uint32
	Kind, Title, Source string
	Chart, Pad          axis3
	Radius              int
}
type traceStop struct {
	way   int
	point axis3
}
type traceRequest struct {
	pilot *pilot
	pulse *surveyFlight
}

func (z *sector) material(e *Entity, kind, name, owner string) traceSample {
	return traceSample{z.realm(), z.info.Orbit, pilotPhase(e.ID), kind, name, owner, z.chartPosition(e), axis3{e.X, e.Y, e.Z}, z.observedSize(e)}
}
func (root *sector) resolveContacts(observers []traceRequest, objects []traceSample, now int64) {
	if len(observers) == 0 {
		return
	}
	h := &root.world.hub
	h.Lock()
	for _, x := range h.Yards {
		if x.Indoor || hostStar(x.Realm) != root.info.ID || x.expired(now) || x.received(now) || farKind(x.Way) == abyss || h.covered(x, now) {
			continue
		}
		name := x.Title
		if name == "" {
			name = x.model().Name
		}
		objects = append(objects, traceSample{x.Realm, x.Way, riftMix(int(x.ID), x.Item), "设施", name, "", x.dot(), axis3{x.Pad[0], x.Pad[1], x.Pad[2]}, x.traceRadius()})
	}
	h.Unlock()
	// The worker still holds World.mu for reading. Re-check the generation
	// under the observer lock, as a recall may have happened since sampling.
	for _, r := range observers {
		p := r.pilot
		z := p.grid
		z.Lock()
		v := p.survey
		if v == r.pulse && !v.Queued && v.SampleAt > 0 && v.SampleAt <= now {
			v.SampleAt = 0
			v.Marks = nil
			if !p.Docked && !z.behindCurtain(&p.ship, now) && z.realm() == v.Realm && v.Until > now && p.Load[v.Probe] >= v.Count && p.instrument("tracker") {
				v.Marks = v.contacts(p, objects)
			}
		}
		z.Unlock()
	}
}
func (v *surveyFlight) contacts(p *pilot, objects []traceSample) []echoRef {
	var out []echoRef
	eye := p.grid.chartPosition(&p.ship)
	for _, x := range objects {
		if x.Realm != v.Realm || x.Source == p.ID || !validPosition(p.sector, x.Way) || farKind(x.Way) == abyss {
			continue
		}
		coord := x.Chart.mul(1000 / kmAU)
		reading := v.solve(coord)
		if reading.Hits == 0 {
			continue
		}
		// Original response curve for Starwake hulls. A wider return is easier
		// to resolve, with both ends bounded for small drones and large ports.
		difficulty := max(8., min(34., 21*math.Sqrt(38/float64(max(1, x.Radius)))))
		pct := reading.response(float64(v.Power)/difficulty, 500)
		key := riftMix(int(x.Stamp)^int(pilotPhase(p.ID)), x.Realm)
		row := echoRef{Code: fmt.Sprintf("Δ-%07s", strings.ToUpper(strconv.FormatUint(uint64(key), 36))), Percent: pct, Known: pct == 10000, Hits: reading.Hits, Rank: reading.Rank, Snapshot: true}
		row.Form = row.uncertainty()
		if pct >= 2500 {
			row.Group = x.Kind
		}
		if pct >= 7500 {
			row.Title = x.Title
		}
		if row.Known {
			row.Form = "采样位置"
			way, point := x.Way, x.Pad
			if sealedWay(way) {
				way = farOrigin(way)
				point = axis3{}
				row.Entrance = true
				coord = waySpace(p.sector, way).mul(1000 / kmAU)
			}
			row.Local = p.grid.info.Orbit == way
			row.Range = eye.sub(coord.mul(kmAU/1000)).length() / kmAU
			row.stop = &traceStop{way, point}
		}
		for i, n := range []float64{coord.x, coord.y, coord.z} {
			if !row.Known {
				error := float64(riftMix(int(key)^v.Radius, i)%20001)/10000 - 1
				n += reading.Radius * .187 * error * (1 - .05*float64(p.subject(99))) * (1 - .05*float64(p.subject(94)))
			}
			row.Point[i] = int(math.Round(n))
		}
		out = append(out, row)
	}
	slices.SortFunc(out, func(a, b echoRef) int {
		if a.Percent != b.Percent {
			return b.Percent - a.Percent
		}
		return cmp.Compare(a.Code, b.Code)
	})
	// Bound the private result size in a crowded grid, keeping strongest first.
	return slices.Clip(out[:min(len(out), 192)])
}
func (z *sector) visitSignal(p *pilot, r echoRef, km int) string {
	point := r.stop
	if point == nil || !r.Known || !z.pathAllowed(p, point.way) {
		return "该回波已过期，请重新扫描"
	}
	if point.way == z.info.Orbit {
		return "该回波在本地航区"
	}
	if r.Entrance {
		if !z.departSignal(p, point.way, km) {
			return "当前无法跃迁到死亡空间入口"
		}
		return ""
	}
	if km < 0 || km > 100 {
		return "请核对落点距离"
	}
	axis := chartDirection(waySpace(p.sector, point.way), z.chartPosition(&p.ship))
	q := point.point.add(axis.mul(float64(km)))
	if !z.inside(q.x, q.y, q.z) {
		return "落点超出航区，请缩短停距"
	}
	if !z.departSignal(p, point.way, km) {
		return "无法飞往该回波"
	}
	p.Fix = &bookmark{point.way, p.sector, "远场观测点", q.x, q.y, q.z}
	z.aimDeparture(p, 0)
	return ""
}
