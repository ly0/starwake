package sim

import "fmt"

// The briefing identifies an orbit, never a pre-launched craft or a
// completed flight. The production service issues the actual charter.
type surveyClass struct {
	Sector int         `json:"sector"`
	Way    int         `json:"way"`
	Name   string      `json:"name"`
	Sample cargoSample `json:"sample"`
}

func (r *harborClass) enterSurveyOrbit(course string) error {
	realm, planet, terrain := 1, 6, 7
	if course == "redsalt" {
		realm, planet, terrain = 0, 1, 5
	}
	b, ok := bodyAt(realm, planet)
	if !ok || b.Planet != planet || b.Moon != 0 || b.Terrain != terrain {
		return fmt.Errorf("missing survey planet for %s", course)
	}
	chart := airChart(b)
	p := r.passengers[0]
	p.grid.command(p, Command{Op: "undock"})
	if p.Docked {
		return fmt.Errorf("training launch clearance")
	}
	p.clearPortClock()
	r.placeInRealm(p, mouth{b.Realm, b.orbit()}, axis3{x: 1})
	if reason := p.grid.launchProblem(p, r.now); reason != "" {
		return fmt.Errorf("training survey: %s", reason)
	}
	r.syllabus.Stops[0].Landing = &surveyClass{p.sector, b.orbit(), chart.Name, chart.tray()[0]}
	return nil
}
