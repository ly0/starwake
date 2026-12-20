package sim

import (
	"fmt"
	"math"
)

// A surveyed primary uses the observation point's latitude and distance.
// The azimuth is clockwise from the observation meridian (east/south/up).
// The address is self-describing even after the installation is dismantled.
// The zero offset is occupied by the public navigation point.
const defaultMeridian = 60

func stellarWay(way int) bool {
	return farAddress(way) && (way>>3)&31 == stellarMooring
}
func stellarAngle(way int) int { return way >> 8 & (tokenMod - 1) }
func stellarPosition(id, angle int) axis3 {
	p := waySpace(id, 4)
	s, c := math.Sincos(float64(angle) * math.Pi / 180)
	return axis3{c*p.x - s*p.y, s*p.x + c*p.y, p.z}
}

type solarSurvey struct {
	Way       int   `json:"way"`
	Longitude int   `json:"longitude"`
	Radius    int64 `json:"radius"`
	Clearance int64 `json:"clearance"`
	Chord     int64 `json:"chord"`
}

func (x *stead) solarSurvey() *solarSurvey {
	if !stellarWay(x.Way) || !farValid(x.Realm, x.Way) || x.Item != jurisdictionHub {
		return nil
	}
	p := x.plotDot()
	return &solarSurvey{Way: x.Way, Longitude: stellarAngle(x.Way),
		Radius:    int64(math.Round(p.length() * 1000)),
		Clearance: int64(math.Floor((p.length() - emitterKM[geo.Stars[x.Realm].Star] - x.rim()) * 1000)),
		Chord:     int64(math.Round(p.sub(waySpace(x.Realm, 4)).length() * 1000))}
}

func (h *clearingHouse) placeStellar(x *stead, longitude int, now int64) string {
	if longitude == 0 {
		longitude = defaultMeridian
	}
	if longitude < 1 || longitude > 359 {
		return "主星方位须为 1 至 359 度，观测点保留通航"
	}
	if x.Item != jurisdictionHub || !validSector(x.Realm) || geo.Stars[x.Realm].Security != 0 {
		return "请选择可争夺主权的零安星系"
	}
	// Discard any planet sent by pre-survey clients. A saved planet-bound
	// hub still uses its original coordinates and must never be remapped.
	x.Planet = 0
	x.Way = farWay(x.Realm, stellarMooring, longitude, 0)
	p := x.plotDot()
	if p.length()-emitterKM[geo.Stars[x.Realm].Star]-x.rim() < 2048 {
		return "主星外缘净空不足"
	}
	for w := range geo.Stars[x.Realm].Ways {
		a := radialAnchor(x.Realm, w)
		if p.sub(waySpace(x.Realm, w)).length()-x.rim()-a.rim() < 2048 {
			return "航路净空不足，请调整主星方位"
		}
	}
	for _, f := range h.Yards {
		if f.Realm != x.Realm || f.Indoor || f.expired(now) {
			continue
		}
		if f.Item == jurisdictionHub {
			return "此星系已有同类唯一设施"
		}
		gap := p.sub(f.plotDot()).length() - x.rim() - f.rim()
		if gap < 2048 {
			return fmt.Sprintf("距邻近设施外缘 %.3f km，主星锚地至少留出 2,048 km", max(0, gap))
		}
	}
	return ""
}
