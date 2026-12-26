package sim

import "fmt"

// The briefing identifies an orbit, never a pre-launched craft or a
// completed flight. The production service issues the actual charter.
type surveyClass struct {
	Sector int         `json:"sector"`
	Way    int         `json:"way"`
	Name   string      `json:"name"`
	Pad    int         `json:"pad"`
	Target int         `json:"target"`
	Sample cargoSample `json:"sample"`
}

// Body numbers are chart indices. A moon has its own orbit and cannot
// be selected by passing the parent planet's number to bodyAt.
type surveyDestination struct{ realm, body, planet, moon, terrain, pad, sample int }

var trainingFields = map[string]surveyDestination{
	"landfall": {1, 6, 6, 0, 7, 0, 0},
	"redsalt":  {0, 1, 1, 0, 5, 0, 0},
	"blueice":  {0, 5, 5, 0, 3, 1, 1},
	"cinder":   {0, 10, 1, 2, 2, 1, 3},
	"mare":     {0, 2, 2, 0, 4, 1, 3},
	"coral":    {0, 3, 3, 0, 0, 2, 2},
	"ringmoon": {1073, 12, 4, 1, 4, 1, 4},
}

func (r *harborClass) enterSurveyOrbit(course string) error {
	v, has := trainingFields[course]
	b, ok := bodyAt(v.realm, v.body)
	if !has || !ok || b.Planet != v.planet || b.Moon != v.moon || b.Terrain != v.terrain {
		return fmt.Errorf("missing survey body for %s", course)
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
	r.syllabus.Stops[0].Landing = &surveyClass{p.sector, b.orbit(), chart.Name, v.pad, coreSlot + v.sample, chart.tray()[v.sample]}
	return nil
}
