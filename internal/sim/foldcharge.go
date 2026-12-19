package sim

import "math"

// DriveSpec describes the in-system fold curve of a hull. The "half"
// distance is where half the headroom above the initial draw is consumed.
// Expose the same coefficients we debit, not a mutable pilot preference.
type DriveSpec struct {
	Start  int   `json:"start"`
	HalfKM int64 `json:"halfKm"`
}

func driveSpec(class int) DriveSpec {
	rate := geo.WarpSpeed[class]
	return DriveSpec{
		Start:  int(math.Ceil(30 / rate)),
		HalfKM: int64(math.Round((12 + 5*rate) * kmAU)),
	}
}

func FoldDrives() [len(geo.WarpSpeed)]DriveSpec {
	var out [len(geo.WarpSpeed)]DriveSpec
	for i := range out {
		out[i] = driveSpec(i)
	}
	return out
}

// Both clients and the sim use nearest whole kilometres and positive
// integer half-up rounding. The catalogue's longest allowed legs and
// all intermediate numerators fit in a JS exact integer.
func (c DriveSpec) cost(km int64) int {
	span := c.HalfKM + km
	return c.Start + int((int64(100-c.Start)*km+span/2)/span)
}

// The primary harbour supplies its own return field. Even a stranded
// pilot with zero charge can always get back to the central station.
// A local manoeuvre or crossing a gate by itself is never a fold.
func foldCost(system, from, to, hull int) int {
	if from == to || to == 0 {
		return 0
	}
	km := int64(math.Round(orbitAU(system, from, to) * kmAU))
	return driveSpec(hull).cost(km)
}

func (z *sector) foldCharge(p *pilot, to int) int {
	return reducedCost(foldCost(p.sector, z.info.Orbit, to, p.Class), p.subject(108))
}

func reducedCost(full, level int) int { return (full*(10-level) + 9) / 10 }

// Meter revisions 1..6 retain the level of the power-control skill at
// departure. Training later never invalidates a historical leg.
// A value travels with one committed transit. Older ledgers have no
// charge reading. Preserve that distinction from a measured free return.
type foldMeter struct {
	Version int `json:"v"`
	Spent   int `json:"spent"`
	Reserve int `json:"reserve"`
	Arrival int `json:"arrival"`
}

func (m foldMeter) valid(v travelLeg, verifiedAU float64) bool {
	if m == (foldMeter{}) {
		return true
	}
	if m.Version < 1 || m.Version > 6 || m.Reserve < 0 || m.Reserve > 100 || m.Arrival < m.Reserve || m.Arrival > 100 {
		return false
	}
	_, _, _, to := v.endpoints()
	debit := 0
	if to != 0 {
		debit = driveSpec(v.Hull).cost(int64(math.Round(verifiedAU * kmAU)))
	}
	return m.Spent == reducedCost(debit, m.Version-1) && m.Reserve+m.Spent <= 100
}
