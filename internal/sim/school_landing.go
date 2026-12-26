package sim

import "fmt"

// The briefing identifies an orbit, never a pre-launched craft or a
// completed flight. The production service issues the actual charter.
type surveyClass struct {
	Sector  int          `json:"sector"`
	Way     int          `json:"way"`
	Name    string       `json:"name"`
	Pad     int          `json:"pad"`
	Target  int          `json:"target"`
	Orbital bool         `json:"orbital,omitempty"`
	Sample  *cargoSample `json:"sample,omitempty"`
}

// Body numbers are chart indices. A moon has its own orbit and cannot
// be selected by passing the parent planet's number to bodyAt.
type surveyDestination struct{ realm, body, planet, moon, terrain, pad, target int }

var trainingFields = map[string]surveyDestination{
	"landfall": {1, 6, 6, 0, 7, 0, coreSlot},
	"redsalt":  {0, 1, 1, 0, 5, 0, coreSlot},
	"blueice":  {0, 5, 5, 0, 3, 1, coreSlot + 1},
	"cinder":   {0, 10, 1, 2, 2, 1, coreSlot + 3},
	"mare":     {0, 2, 2, 0, 4, 1, coreSlot + 3},
	"coral":    {0, 3, 3, 0, 0, 2, coreSlot + 2},
	"ringmoon": {1073, 12, 4, 1, 4, 1, coreSlot + 4},
	// A negative pad denotes an orbital itinerary. The last marker is
	// inclusive. There is no cargo item or artificial landing receipt.
	"cloudsea":  {0, 4, 4, 0, 1, -1, signalSlot},
	"jetstream": {0, 6, 6, 0, 6, -1, signalSlot + 1},
}

func (r *harborClass) enterSurveyOrbit(course string) error {
	v, has := trainingFields[course]
	b, ok := bodyAt(v.realm, v.body)
	if !has || !ok || b.Planet != v.planet || b.Moon != v.moon || b.Terrain != v.terrain {
		return fmt.Errorf("missing survey body for %s", course)
	}
	chart := airChart(b)
	seat := &surveyClass{Way: b.orbit(), Name: chart.Name, Pad: v.pad, Target: v.target, Orbital: !chart.solid()}
	if seat.Orbital {
		if v.pad != -1 || v.target < signalSlot || v.target >= coreSlot || chart.Broken {
			return fmt.Errorf("invalid orbital itinerary for %s", course)
		}
	} else {
		if v.pad < 0 || v.pad >= signalSlot || v.target < coreSlot || v.target >= trackSlot {
			return fmt.Errorf("invalid surface itinerary for %s", course)
		}
		q := chart.tray()[v.target-coreSlot]
		seat.Sample = &q
	}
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
	seat.Sector = p.sector
	r.syllabus.Stops[0].Landing = seat
	return nil
}
