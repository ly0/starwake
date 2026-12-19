package sim

import (
	"math"
	"math/rand/v2"
)

// Arrival centres measured in metres. Public mass samples in CCP's
// Hyperion design notes (https://www.eveonline.com/news/view/into-the-known-unknowns).
// Log interpolation between those samples, the end stops, the dispersion
// distribution and the 3D bearings here are Starwake simulation choices.
var exitRadii = [...]struct{ kg, m int }{
	{10000, 4000}, {1280000, 5500}, {14300000, 6900}, {101000000, 8800},
	{250000000, 10100}, {1120000000, 13500}, {1240000000, 13800}, {1600000000, 14000},
}

func exitRadius(kg int) int {
	if kg <= exitRadii[0].kg {
		return exitRadii[0].m
	}
	for i := 1; i < len(exitRadii); i++ {
		a, b := exitRadii[i-1], exitRadii[i]
		if kg <= b.kg {
			fraction := math.Log(float64(kg)/float64(a.kg)) / math.Log(float64(b.kg)/float64(a.kg))
			return a.m + int(math.Round(fraction*float64(b.m-a.m)))
		}
	}
	return exitRadii[len(exitRadii)-1].m
}

// Sample after accepting the jump and charging its mass, so even a
// collapsing passage has a well defined final landing. No exit depends
// on the existence of the other side, or a later clock or ship load.
func (x tunnel) receiver(mass int) reception {
	used := 1 - max(0., min(1., float64(x.Left)/float64(x.Allowance)))
	return reception{Passage: x.ID, MassKG: mass, SpreadM: 2000 + int(math.Round(3000*used)), Roll: 1 + int64(rand.IntN(1<<48))}
}
func (r reception) arrivalPad(pilot string) axis3 {
	roll := func(i int) float64 {
		identity := riftMix(r.MassKG^int(r.Passage), r.SpreadM+int(r.Passage>>32)+int(int64(r.MassKG)>>32))
		v := riftMix(int(r.Roll)^int(pilotPhase(pilot)), int(r.Roll>>32)*13+i+int(identity))
		return (float64(v) + 0.5) / 4294967296.
	}
	// Uniform solid angle: a uniform latitude would overpopulate the poles.
	bearing := 2 * math.Pi * roll(2)
	dz := 2*roll(3) - 1
	flat := math.Sqrt(1 - dz*dz)
	distance := max(2500., float64(exitRadius(r.MassKG))+(2*roll(1)-1)*float64(r.SpreadM)) / 1000
	return axis3{flat * math.Cos(bearing), flat * math.Sin(bearing), dz}.mul(distance)
}
