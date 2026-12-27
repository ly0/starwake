package sim

import "fmt"

// Start a real frontier with an established customs office, two neighboring
// corporations, and no surface infrastructure. A station can only be built
// through the normal deployment order. This exercise does not use school pads.
func (r *harborClass) pioneer() error {
	for i, c := range [][3]string{{"秋野", "TIDE", "潮汐开拓社"}, {"清浦", "PORT", "白港商会"}, {"流萤", "KEEL", "龙骨航运"}} {
		if err := r.register(i, c[0], c[1], c[2]); err != nil {
			return err
		}
	}
	const planet = 3
	kind := pickArticle("orbit", "customs")
	center := matchCenter(climate(0, planet))
	r.now += anchorWeek
	r.station(0, stockpile{kind: 1, center: 5})
	r.station(0, officeParts())
	id, err := r.order(0, kind, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet})
	if err != nil {
		return err
	}
	r.now = r.hub.Yards[id].Finish
	if _, err := r.order(0, kind, workRequest{Action: "yardComplete", Ticket: id}); err != nil {
		return err
	}
	r.now = r.hub.Yards[id].Ready + 1
	r.syllabus.Stops[0].Planet = planet
	r.syllabus.Stops[0].Hub = id
	r.syllabus.Stops[0].Approach = bodyWay(0, planet)
	r.board(0, 5)
	if _, err := r.order(0, center, workRequest{Action: "yardLoad", Count: 3}); err != nil {
		return err
	}
	p := r.passengers[0]
	p.grid.command(p, Command{Op: "undock"})
	if p.Docked {
		return fmt.Errorf("pioneer departure")
	}
	p.clearPortClock()
	r.placeInRealm(p, mouth{0, bodyWay(0, planet)}, axis3{x: 1})
	if why := p.grid.launchProblem(p, r.now); why != "" {
		return fmt.Errorf("pioneer flight: %s", why)
	}
	if r.syllabus.Course == "quarry" {
		if _, err := r.order(0, center, workRequest{Page: "planet", Action: "buildLanding", Ticket: id, Planet: planet}); err != nil {
			return err
		}
		r.now += landingBuildSeconds + 1
	}
	return nil
}
