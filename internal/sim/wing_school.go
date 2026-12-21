package sim

import (
	"fmt"
	"math"
)

// Like the rescue clinic this world has no live account store. All ships
// use real alignment, charge, access, transit and receiving-grid rules.
type WingSchool struct {
	world    *World
	members  [FleetLimit]*pilot
	state    Lesson
	launched *Wing
	to       int
}
type WingReport struct {
	Orbit   int `json:"orbit"`
	Arrived int `json:"arrived"`
	Shape   int `json:"shape"`
	Nearest int `json:"nearest"` // metres between centres at exit
	Width   int `json:"width"`
	Drift   int `json:"drift"` // greatest relative offset error, metres
}

func NewWingSchool() (*WingSchool, error) {
	s := &WingSchool{world: New(), state: Lesson{Type: "lesson", Phase: "outbound", Round: 1, Rounds: 2, Total: 2, Convoy: &WingReport{}}}
	s.world.flightSchool = true
	pilots := [FleetLimit]string{"领航学员", "霜羽", "穹灯", "潮痕", "微岚", "北庭", "余晖", "星屿", "寒芒", "初汐", "烛影", "远帆"}
	ships := [FleetLimit]int{58, 56, 57, 49, 50, 48, 51, 25, 24, 27, 26, 59}
	for i, name := range pilots {
		row := Cadet{fmt.Sprintf("w%016x", i+1), name, ships[i]}
		s.state.Crew = append(s.state.Crew, row)
		pad := axis3{-41 + float64(i%4)*3, 40 + float64(i/4)*4, 6 + float64(i%3)}
		p, err := exerciseHull(s.world, row, meterRack{}, pad)
		if err != nil {
			return nil, err
		}
		s.members[i] = p
	}
	return s, nil
}
func (s *WingSchool) World() *World  { return s.world }
func (s *WingSchool) Lesson() Lesson { return s.state }

// The trainee can cancel and re-offer any number of times. Progress is
// witnessed only on physical hand-off after every ship completed the leg.
func (s *WingSchool) Evaluate() {
	p := s.members[0]
	if p.Wing != nil {
		if s.launched != nil {
			return
		}
		s.launched = p.Wing
		s.to = p.voyage.To
		s.state.Phase = "cross"
		return
	}
	if s.launched == nil {
		return
	}
	group := s.launched
	s.launched = nil
	note := WingReport{Shape: group.Formation.Shape, Orbit: p.grid.info.Orbit}
	var shortest, longest, errKm float64
	shortest = math.Inf(1)
	for i, m := range s.members {
		if m.grid.info.Orbit != s.to || m.crossing() || i >= len(group.Seats) || m.ID != group.Seats[i].Pilot {
			continue
		}
		note.Arrived++
		delta := m.position().sub(p.position())
		exact := group.Seats[i].point().sub(group.Seats[0].point())
		errKm = max(errKm, delta.sub(exact).length())
		for _, a := range s.members[:i] {
			dist := m.position().sub(a.position()).length()
			shortest = min(shortest, dist)
			longest = max(longest, dist)
		}
	}
	if note.Arrived > 1 && !math.IsInf(shortest, 1) {
		note.Nearest = int(math.Round(shortest * 1000))
		note.Width = int(math.Round(longest * 1000))
	}
	note.Drift = int(math.Round(errKm * 1000))
	s.state.Convoy = &note
	if note.Arrived != FleetLimit || note.Drift > 1 {
		s.state.Phase = "retry"
		return
	}
	if s.state.Completed == 0 && s.to != 0 {
		s.state.Completed, s.state.Round, s.state.Phase = 1, 2, "home"
	} else if s.state.Completed == 1 && s.to == 0 && note.Shape == relativeWing {
		s.state.Completed, s.state.Phase = 2, "complete"
	} else if s.state.Completed == 2 {
		s.state.Phase = "complete"
	}
}
