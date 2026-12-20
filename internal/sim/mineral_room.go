package sim

// Mineral bulk stores are part of the pilot's existing station ledger.
// A fuel tank, ship hold, module locker, and private facility vault keep
// their old capacity. An expired listing may still return to its owner.
const (
	firstMachinePart     = 8419
	lastMachinePart      = 8454
	firstContact         = 8455
	lastContact          = 8463
	studyContract        = 8464
	bulkMineralCeiling   = 200_000_000
	maxMaterialLine      = bulkMineralCeiling
	maxManufacturingRuns = 20_000
)

func warehouseCeiling(k int) int {
	if k >= 7138 && k <= 7145 {
		return bulkMineralCeiling
	}
	return maxDeposit
}
func (s stockpile) stationInventory() bool {
	for k, n := range s {
		if product(k) == nil || n <= 0 || n > warehouseCeiling(k)+maxListings*maxOrderSize {
			return false
		}
	}
	return true
}
func rawLineCap(k int) int {
	return min(maxMaterialLine, max(warehouseCeiling(k), maxDeposit*2))
}

func (s stockpile) validLines(runs int) bool {
	if runs < 1 || runs > maxManufacturingRuns {
		return false
	}
	for k, n := range s {
		if product(k) == nil || n < 1 || n > rawLineCap(k)/runs {
			return false
		}
	}
	return true
}
func batchLimit(v *article) int {
	if v != nil && v.ID >= firstMachinePart && v.ID <= lastMachinePart {
		return maxManufacturingRuns
	}
	return 1000
}

func fixedRelay(k int) bool { return k == beaconSystem || k == jammerSystem || k == conduit }
