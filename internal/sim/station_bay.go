package sim

import "math"

// Dimensions are metres, collision radii in the flight library are km.
// Admit only a hull which can rotate inside the clear cylinder. This is
// deliberately stronger than a flat plan view of its beam. Frame padding
// and beacon rounding are already inside the reserved 250 m per side.
func throughBay(length, beam, height, radius float64) bool {
	diameter := math.Max(2*radius, math.Max(length, math.Max(beam, height)))
	envelope := diameter + 2*stationMarginM
	return length > 0 && radius > 0 && beam >= 0 && height >= 0 &&
		envelope <= stationBoreM && envelope <= stationDepthM
}
func stationFits(hull int) bool {
	if hull < 0 || hull >= vehicleCount {
		return false
	}
	if hull == capsuleClass {
		return true
	}
	h := &codex.Hulls[hull]
	return throughBay(float64(h.Length), h.Beam, h.Height, 1000*portLibrary().radius[hull])
}
func stationClearance(hull int) string {
	if !stationFits(hull) {
		return "本舰超出空间站的坞门或泊位净空限制"
	}
	return ""
}
