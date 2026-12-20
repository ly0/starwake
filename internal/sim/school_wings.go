package sim

import "fmt"

func schoolManifest(course string) []int {
	switch course {
	case "sortie":
		return []int{6721, 6794, 6751}
	case "aircover":
		return []int{6751, 6751, 6751, 6754, 6754}
	}
	return nil
}

func (r *harborClass) schoolReserve() stockpile {
	line := schoolManifest(r.syllabus.Course)
	if len(line) == 0 {
		return nil
	}
	b := stockpile{}
	for _, id := range line {
		b.add(id, product(id).n("count"))
	}
	// There are spares for rearming after the mission, and a different
	// light and support type for practising exchanges in the empty tubes.
	if r.syllabus.Course == "sortie" {
		b.add(6721, 6)
		b.add(6758, 9)
		b.add(6791, 3)
	} else {
		b.add(6751, 12)
		b.add(6754, 12)
	}
	return b
}

// Prepare a docked, reloadable world. The student takes the chair and
// launches through the same controls as a permanent corporation.
func (r *harborClass) loadWings(p *pilot, ticket int64) error {
	for slot, id := range schoolManifest(r.syllabus.Course) {
		k := product(id).n("count")
		v := p.grid.deckReading(p, r.now, r.gateTime())
		if v == nil || v.Session <= 0 || v.Hangar == nil || slot >= len(v.Hangar.Tubes) {
			return fmt.Errorf("training tube %d", slot)
		}
		r.Command(p.ID, Command{Op: "gunnery", Mode: "tubeLoad", Ref: ticket, Slot: slot, RunID: v.Session, Trade: int64(v.Sequence), Item: id, Origin: k})
		b := r.hub.Yards[ticket].Hangar
		if b == nil || b.Tubes[slot].Model != id || b.Tubes[slot].Count != k || b.abroad(slot) {
			return fmt.Errorf("training launch rail %d %v", slot, p.notices)
		}
	}
	return nil
}
