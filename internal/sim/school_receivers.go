package sim

import "fmt"

// Deliver the trial hull at its own station, then join the live exercise
// sector. The receivers are ordinary licensed pilots. Their only connection
// is to the temporary world started by the local launcher.
func (r *harborClass) receiver(x *stead, i, hull int, height float64) error {
	p := r.passengers[i]
	if !p.Docked || p.Citadel != 0 {
		return fmt.Errorf("training home %s", p.ID)
	}
	r.board(i, hull)
	if p.Active != hull {
		return fmt.Errorf("training hull %d %v", hull, p.notices)
	}
	if err := r.fit(p, fittedShip{Hull: hull}); err != nil {
		return err
	}
	r.launch(i, x.ID, axis3{0, x.rim() + 32, height})
	if p.Docked || p.grid != r.passengers[0].grid {
		return fmt.Errorf("training flight %s", p.ID)
	}
	return nil
}
