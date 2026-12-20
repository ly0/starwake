package sim

import "math"

const (
	flakID            = 8332
	engineeringCourse = 288
)

// Keep a sample and the curve on which the sample was taken. A quiet grid
// has no timer and a status read never dirties the ledger. A refit closes
// the previous interval before changing either parameter of the curve.
type stationCell struct {
	At       int64   `json:"at"`
	Charge   float64 `json:"charge"`
	Capacity int     `json:"capacity"`
	Period   int     `json:"period"`
}

func (x *stead) validStationCell() bool {
	b := x.Bank
	if b == (stationCell{}) {
		return true
	}
	if !x.fixed() || b.At < 1 || b.At > 1<<52 || b.Charge < 0 || b.Charge > float64(b.Capacity) || math.IsNaN(b.Charge) {
		return false
	}
	cap, period := x.stationCurve()
	return cap > 0 && period > 0 && b.Capacity == cap && b.Period == period
}

func (x *stead) stationCurve() (int, int) {
	base := x.model()
	capacity, period := base.n("reserveGJ"), base.Stats["refillMS"]
	if capacity <= 0 {
		return 0, 0
	}
	for _, part := range x.Parts {
		if !part.On {
			continue
		}
		a := product(part.Item)
		if a.Branch != "power" {
			continue
		}
		switch a.Role {
		case "cell":
			capacity += a.n("cell")
		case "feed":
			period *= a.Stats["cellTime"]
		}
	}
	return capacity, int(math.Round(period))
}

func (b stationCell) at(ms int64) stationCell {
	if b.At <= 0 || ms <= b.At || b.Period <= 0 || b.Capacity <= 0 {
		return b
	}
	// Exact integral of dQ/dt = (10*C/T)(sqrt(Q/C)-Q/C).
	v := math.Sqrt(b.Charge / float64(b.Capacity))
	v = 1 - (1-v)*math.Exp(-5*float64(ms-b.At)/float64(b.Period))
	b.Charge = float64(b.Capacity) * v * v
	b.At = ms
	return b
}

func (b stationCell) flow() float64 {
	if b.Period <= 0 || b.Capacity <= 0 {
		return 0
	}
	f := b.Charge / float64(b.Capacity)
	return 10000 * float64(b.Capacity) / float64(b.Period) * (math.Sqrt(f) - f)
}

func (x *stead) readStationCell(ms int64) stationCell {
	if x.Bank.At > 0 {
		return x.Bank.at(ms)
	}
	cap, period := x.stationCurve()
	return stationCell{At: ms, Capacity: cap, Period: period, Charge: float64(cap)}
}

func (x *stead) refitStationCell(before stationCell) {
	cap, period := x.stationCurve()
	if cap <= 0 || cap == before.Capacity && period == before.Period {
		return
	}
	before.Capacity, before.Period = cap, period
	before.Charge = min(before.Charge, float64(cap))
	x.Bank = before
}

func (v wallSpec) cost(a *article) int {
	if rippleMount(a) {
		return a.n("drawGJ")
	}
	if signalMount(a) {
		// Skill and rig groups overlap on jammers only. Round after both
		// adjustments, once, to the minimum whole GJ the capacitor can pay.
		rate := 1.
		if a.Role == "web" || a.Role == "interdict" || a.Role == "jammer" {
			rate = 1 - .03*float64(v.Electronic)
		}
		if projectedEW(a) {
			rate *= v.factor("signalCostPct")
		}
		return int(math.Ceil(float64(a.n("drawGJ"))*rate - 1e-9))
	}
	if arcGun(a) {
		return a.n("drawGJ")
	}
	rate := 1.
	if flakGun(a) {
		rate = v.FlakCost
	} else if engineeringGun(a) && a.Role == "drain" {
		rate = v.factor("drainCostPct")
	}
	return int(math.Ceil(float64(a.n("drawGJ")*(100-2*v.Engineering))*rate/100 - 1e-9))
}

func (x *stead) drawStationCell(ms int64, amount int) bool {
	if amount == 0 {
		return true
	}
	b := x.readStationCell(ms)
	if amount < 0 || b.Charge+1e-8 < float64(amount) || ms < b.At {
		return false
	}
	b.Charge = max(0, b.Charge-float64(amount))
	x.Bank = b
	return true
}

func engineeringGun(a *article) bool {
	return a != nil && a.Branch == "power" && (a.Role == "repel" || a.Role == "drain")
}
func flakGun(a *article) bool { return engineeringGun(a) && a.Role == "repel" }
func wallCount(a *article) int {
	if rippleMount(a) || signalMount(a) || arcGun(a) || engineeringGun(a) && a.Role == "drain" {
		return 0
	}
	return max(1, a.n("salvoUnits"))
}
func (v wallSpec) flakRange(a *article) int {
	return int(math.Round(float64(a.n("radiusM")) * v.FlakReach))
}
func flakDamage(a *article) int {
	return 4 * product(flakID).n("band") * a.n("flakPct") / 100
}
func (v *wallSpec) meter(x *stead, ms int64) {
	b := x.readStationCell(ms)
	v.Energy = int(math.Floor(b.Charge + 1e-8))
	v.Capacity = b.Capacity
	v.Refill = b.Period
	if b.Period > 0 {
		v.Peak = 2500 * float64(b.Capacity) / float64(b.Period)
		v.Flow = b.flow()
	}
}
