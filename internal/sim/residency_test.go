package sim

import (
	"encoding/json"
	"testing"
)

// Start through the real save migration path on an orbital grid. The
// secondary star-sand vein at Dawn 14 has no primary industry bonus.
// Unit tests for power, work cycles and thrust use that ordinary deposit.
func onSurvey(t testing.TB, w *World, name string, system, way int) *pilot {
	t.Helper()
	saved, err := json.Marshal(profile{Version: 1, Active: true, Sector: system, Orbit: way, Level: 1, Hull: 100, Shield: 100, Energy: 100, Credits: 28500})
	if err != nil {
		t.Fatal(err)
	}
	if err = w.Join(name, name, -1, saved); err != nil {
		t.Fatal(err)
	}
	return w.registry[name]
}
func onSeam(t testing.TB, w *World, name string, system int) *pilot {
	t.Helper()
	return onSurvey(t, w, name, system, 14)
}

// Reproducible incursion fixture for close-quarters ship handling, rescue,
// wrecks and impact timing. Normal station creation must leave both slots
// empty. This lives exclusively in the test binary.
func drillAtBerth(t testing.TB, z *sector) {
	t.Helper()
	if z.port.Kind != "station" || z.crew[0].ID != "" || z.crew[1].ID != "" {
		t.Fatal("expected quiet station", z.info)
	}
	for i, e := range []Entity{
		{ID: "p1", Name: "演习领舰", Kind: "pirate", X: -1.2, Y: 22.2, HP: 80, MaxHP: 80, Shield: 10},
		{ID: "p2", Name: "演习僚舰", Kind: "pirate", X: 26, Y: -10, HP: 120, MaxHP: 120, Shield: 20},
	} {
		z.crew[i] = npc{Entity: e, home: e}
		z.objects[e.ID] = &z.crew[i].Entity
	}
	z.clearCrew()
}
