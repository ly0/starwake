package sim

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
	"time"
)

func supplyPrimary(t *testing.T, w *World, tm *int64) *pilot {
	t.Helper()
	realm := connectedOffices(t, 3)[0]
	r := supplyCharter(t, w, tm, realm, 80)
	*tm = time.Now().Unix() - 90
	p := r.p[0]
	acquire(t, w, p, jurisdictionHub, 2)
	return p
}

func TestStellarSurvey(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := supplyPrimary(t, w, now)
	for _, angle := range []int{-1, 0, 1, 60, 87, 183, 359, 360, 361, tokenMod + 80} {
		r := workRequest{Action: "yardDeploy", Page: "stead", Longitude: angle, Mode: "corp", Slot: 12}
		detail := workRequest{Page: "stead", Mode: "license", Planet: 1, Moon: 1, Longitude: angle}
		var d struct {
			Pages struct {
				Stead yardDetails `json:"stead"`
			}
		}
		if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "workshop", Item: jurisdictionHub, Work: &detail}), &d); err != nil {
			t.Fatal(err)
		}
		j := d.Pages.Stead.Check
		if j == nil || len(j.Checks) != 1 || j.Longitude != angle {
			t.Fatal("survey missing", angle, j)
		}
		a := j.Checks[0]
		c, v := deckPreview(t, w, p, jurisdictionHub, r)
		if v.Quote == nil || a.Why != v.Quote.Blocked {
			t.Fatal("site mismatch", angle, v.Quote, a)
		}
		if angle < 0 || angle >= 360 {
			if c.Target != "" || a.Site == "" || a.Solar != nil {
				t.Fatal("invalid", angle, a)
			}
			continue
		}
		if angle == 0 {
			angle = defaultMeridian
		}
		if c.Target == "" || a.Site != "" || a.Solar == nil || a.Solar.Longitude != angle || a.Solar.Chord <= 0 || a.Solar.Clearance <= 0 || !strings.Contains(v.Quote.Warning, "主星锚地") {
			t.Fatal("report", angle, a, v.Quote)
		}
		c.Work.Longitude = angle%359 + 1
		badDeck(t, w, p, c)
	}
	r := workRequest{Action: "yardDeploy", Mode: "corp", Longitude: 353, Page: "stead"}
	wrong := r
	wrong.Moon = 1
	denyDeck(t, w, p, jurisdictionHub, wrong)
	wrong.Moon = 0
	wrong.Site = &sitePlan{}
	denyDeck(t, w, p, jurisdictionHub, wrong)
	x := authorizeYard(t, w, p, jurisdictionHub, r)
	if !x.InTrust || x.Planet != 0 || x.solarSurvey() == nil || x.solarSurvey().Longitude != 353 {
		t.Fatal("incorrect site", x)
	}
	denyDeck(t, w, p, jurisdictionHub, r)
	n := deckReload(t, w)
	y := n.hub.Yards[x.ID]
	if y == nil || !y.InTrust || y.Way != x.Way || y.dot() != x.dot() || !y.accurateOrbit() {
		t.Fatal("lost", y)
	}
	z := n.registry[p.ID].grid.deepArrival(y.Way)
	if z.chartPosition(&Entity{}) != y.dot() {
		t.Fatal("radial anchor mismatch")
	}
	for _, k := range []int{5341, 5349, 5346, 5345, 5128} {
		bad := *x
		bad.Item = k
		if bad.accurateOrbit() {
			t.Fatal("wrong facility", k)
		}
	}
	copy := *y
	copy.Planet = 2
	if copy.accurateOrbit() {
		t.Fatal("wrong planet")
	}
	copy = *y
	copy.Pad[0] = 1
	if copy.accurateOrbit() {
		t.Fatal("shifted anchor")
	}
	// Model an older save before taking a checkpoint. Preserve the same
	// position, neutral registration, serial number and name on restore.
	old := x.clone()
	old.Planet = 1
	if !w.hub.placeStead(old, *now) {
		t.Fatal("legacy seat")
	}
	w.hub.publishYard(old)
	z0 := old.dot()
	n = deckReload(t, w)
	y = n.hub.Yards[x.ID]
	if y == nil || y.Way != old.Way || y.dot() != z0 || y.Planet != 1 || stellarWay(y.Way) || y.solarSurvey() != nil {
		t.Fatal("legacy relocation", y)
	}
	denyDeck(t, n, n.registry[p.ID], jurisdictionHub, r)
}

func TestStellarLongitudes(t *testing.T) {
	h := &clearingHouse{}
	count := 0
	minGap := math.Inf(1)
	minAltitude := minGap
	seen := map[int]int{}
	for id, g := range geo.Stars {
		sample := farWay(id, stellarMooring, 1, 0)
		if g.Security != 0 {
			if farValid(id, sample) {
				t.Fatal("outside frontier", id)
			}
			continue
		}
		seen[g.Star]++
		p := waySpace(id, 4)
		for _, q := range []int{0, 360, 1024, tokenMod - 1} {
			if farValid(id, farWay(id, stellarMooring, q, 0)) {
				t.Fatal("angle", q)
			}
		}
		if farValid(id, sample+1) || farValid(id, sample|nightBit) || farValid(SectorCount, sample) {
			t.Fatal("invalid realm")
		}
		for a := 1; a < 360; a++ {
			x := stead{Item: jurisdictionHub, Realm: id}
			if msg := h.placeStellar(&x, a, 1); msg != "" {
				t.Fatal("unsafe", id, a, msg)
			}
			if !validPosition(id, x.Way) || !x.accurateOrbit() || moorBody(x.Way) != 0 || farKind(x.Way) != moored || stellarAngle(x.Way) != a {
				t.Fatal("address", id, a, x.Way)
			}
			q := x.dot()
			if math.Abs(p.length()-q.length()) > 1e-6 || p.z != q.z || q != x.plotDot() {
				t.Fatal("radius", p, q)
			}
			minGap = min(minGap, q.sub(p).length())
			minAltitude = min(minAltitude, q.length()-emitterKM[g.Star]-x.rim())
			count++
		}
	}
	if count == 0 || len(seen) != len(emitterKM) {
		t.Fatal("incomplete", seen)
	}
	t.Logf("%d solar anchorages, min chord %.3f km, min clear %.3f km, systems %v", count, minGap, minAltitude, seen)
}

func TestStellarNotice(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := supplyPrimary(t, w, now)
	z := p.grid
	x := authorizeYard(t, w, p, jurisdictionHub, workRequest{Action: "yardDeploy", Mode: "corp", Longitude: 92})
	z.checkYards(5)
	if z.navigation == nil || z.navigation.District != x.ID || z.navigation.DistrictWay != x.Way || z.objects[postID(x.ID)] != nil {
		t.Fatal("wrong navigation report", z.navigation)
	}
	n := *z.navigation
	w.hub.dismissPost(x, *now)
	z.checkYards(10)
	if z.navigation != nil || n.District != x.ID {
		t.Fatal("stale marker", n, z.navigation)
	}
	w.Command(p.ID, Command{Op: "undock"})
	if z.callOnYard(p, x.ID, *now, 0) == "" {
		t.Fatal("flight to revoked position")
	}
}
