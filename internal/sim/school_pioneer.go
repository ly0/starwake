package sim

import (
	"fmt"
	"time"
)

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
	if r.syllabus.Course == "picket" {
		return r.preparePicket(id, planet, center)
	}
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
	if r.syllabus.Course != "frontier" {
		if _, err := r.order(0, center, workRequest{Page: "planet", Action: "buildLanding", Ticket: id, Planet: planet}); err != nil {
			return err
		}
		r.now += landingBuildSeconds + 1
	}
	if r.syllabus.Course == "charter" || r.syllabus.Course == "tidal" {
		// The claim exercise opens with a full store. Start the inspection
		// instead during a real batch, leaving room for the whole flight.
		age := int64(4 * 3600)
		if r.syllabus.Course == "tidal" {
			age = 12 * 60
		}
		r.now = max(r.now, time.Now().Unix()-age-2)
		// Include a private plot, not just an empty company. On a successful
		// claim the participant can open the exact same graph as an estate.
		raw := landMaterials(0, planet)[0]
		station := r.hub.district(0, planet).Stations[0]
		if _, err := r.order(0, raw, workRequest{Page: "planet", Action: "plantBuild", Mode: "kit", Ticket: station.ID, Planet: planet}); err != nil {
			return err
		}
		if r.syllabus.Course == "tidal" {
			// The flight opens in orbit. Build the same real terminal and
			// start a line, leaving the entire piloting sequence to the player.
			b, ok := bodyAt(0, planet)
			if !ok {
				return fmt.Errorf("missing tidal harbour")
			}
			chart := airChart(b)
			r.syllabus.Stops[0].Landing = &surveyClass{Way: b.orbit(), Name: chart.Name}
			start := r.now
			r.now += 270
			for j := range 3 {
				mode, design, wait := "build", [...]int{2, 1, 3}[j], monumentBuild
				if old := chart.ruin(j); old != 0 {
					mode, design, wait = "restore", old, monumentRefit
				}
				if _, err := r.order(0, raw, workRequest{Page: "planet", Action: "monument", Mode: mode, Ticket: station.ID, Planet: planet, Node: j, Count: design}); err != nil {
					return err
				}
				r.now += int64(wait)
			}
			r.now = max(r.now, start+age)
			return nil
		}
		if _, err := r.order(0, center, workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 5000, Y: 5000}); err != nil {
			return err
		}
		if _, err := r.order(0, raw, workRequest{Page: "planet", Action: "piPreset", Planet: planet, Count: 24}); err != nil {
			return err
		}
		r.now += age
	}
	return nil
}

// A fresh, private orbital range. The instructor starts docked. Only a
// trainee actually joining the second seat brings a suspect into range.
func (r *harborClass) preparePicket(id int64, planet, center int) error {
	if _, err := r.order(0, center, workRequest{Page: "planet", Action: "buildLanding", Ticket: id, Planet: planet}); err != nil {
		return err
	}
	r.now += landingBuildSeconds + 1
	station := r.hub.district(0, planet).Stations[0]
	raw := landMaterials(0, planet)[0]
	if _, err := r.order(0, raw, workRequest{Page: "planet", Action: "plantBuild", Mode: "kit", Ticket: station.ID, Planet: planet}); err != nil {
		return err
	}
	r.now += 720
	if _, err := r.order(0, 0, workRequest{Page: "planet", Action: "planetClaim", Planet: planet, Ticket: id}); err != nil {
		return err
	}
	r.station(0, stockpile{ringRack: 1, ringRound: ringLimit()})
	r.now = max(r.now, time.Now().Unix()-2)
	r.board(1, 5)
	p := r.passengers[1]
	p.grid.command(p, Command{Op: "undock"})
	if p.Docked {
		return fmt.Errorf("picket departure")
	}
	p.clearPortClock()
	r.placeInRealm(p, mouth{0, bodyWay(0, planet)}, axis3{x: 1})
	p.Law.Suspect = r.now + 600
	return nil
}
