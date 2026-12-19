package sim

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
	"testing"
)

func TestClaimRange(t *testing.T) {
	for _, test := range []struct {
		distance    float64
		points      int
		mode, state string
		metres      int
	}{
		{29.999999, 23, "", "short", 30000},
		{30, 24, "", "ready", 30000},
		{30.000001, 24, "", "outside", 30001},
		{30, 24, "dock", "dock", 30000},
		{12, 42, "cross", "transit", 12000},
		{1, 44, "entry", "transit", 1000},
		{31, 0, "", "outside", 31000},
		{31.001, 0, "", "", 0},
		{0, 0, "dock", "", 0},
		{0, 0, "cross", "", 0},
	} {
		r := berth(t)
		p, z := r.p, r.z
		s := z.location("breach", "Test", 2, 0, 0, 600)
		z.begin(p, s)
		p.Docked = test.mode == "dock"
		p.Action = test.mode
		if test.mode == "entry" {
			p.entry.Steps = 1
		}
		p.ship.X, p.ship.Y, p.ship.Z = s.X, s.Y, s.Z+test.distance
		a := z.space.raid
		a.credit[p.ID] = test.points
		b := z.claimBand(p)
		if b.State != test.state || b.Range != test.metres || b.Points != test.points {
			t.Fatal("wrong 3D boundary or travel status", test, b)
		}
		before := p.Credits
		p.notices = nil
		z.finish(a, true)
		if (p.Credits > before) != (test.state == "ready") || z.claimBand(p) != (claimBand{}) {
			t.Fatal("settlement disagrees or stale reading", test, p.Credits, b, z.claimBand(p))
		}
		if test.points > 0 && test.state != "ready" && !strings.Contains(strings.Join(p.notices, ","), "本次未结算") {
			t.Fatal("no private explanation", test, p.notices)
		}
	}
}

func TestClaimPrivate(t *testing.T) {
	r := berth(t)
	z, p := r.z, r.p
	survey(t, r)
	q := join(t, r.World, "logistics", 0)
	stray := join(t, r.World, "watcher", 0)
	outside := join(t, r.World, "far", 0)
	s := seek(t, z, "breach")
	for _, u := range []*pilot{p, q, stray, outside} {
		u.ship.X, u.ship.Y, u.ship.Z = s.X, s.Y, s.Z
		u.Docked = false
		u.compact = true
		u.smallOwner = true
		u.notices = nil
	}
	outside.ship.Z += 36
	z.begin(p, s)
	a := z.space.raid
	z.spawn(a)
	z.support(q, p, 52)
	if a.credit[q.ID] != 0 {
		t.Fatal("shield before first contribution")
	}
	z.hitInvader(p, &a.units[0].Entity, 37)
	q.ship.Z += 26.000001
	z.support(q, p, 50)
	if a.credit[q.ID] != 0 {
		t.Fatal("over 26 km")
	}
	q.ship.Z = s.Z + 26
	z.support(q, p, 29)
	q.ship.Z = s.Z + 5
	z.hitInvader(q, &a.units[0].Entity, 11)
	if b := z.claimBand(q); b.Points != 40 || b.Repairs != 29 || b.State != "ready" || b.Range != 5000 || b.Offset != [3]int32{0, 0, 5000000} {
		t.Fatal(b)
	}
	for _, compact := range []bool{true, false} {
		for _, u := range z.pilots {
			u.compact = compact
			u.smallOwner = compact
		}
		seen := map[string]bool{}
		z.publish(func(id string, data []byte) {
			if IsPackedSelf(data) {
				if id != outside.ID {
					t.Fatal("lost private report", id)
				}
				seen[id] = true
				return
			}
			if !bytes.HasPrefix(data, []byte(`{"type":"self"`)) {
				if bytes.Contains(data, []byte(`"claim"`)) || bytes.Contains(data, []byte(`"repairs"`)) {
					t.Fatal("claim in shared scene", id)
				}
				return
			}
			var m Self
			if err := json.Unmarshal(data, &m); err != nil {
				t.Fatal(err)
			}
			if id != m.ID || m.Claim != z.claimBand(z.players[id]) || seen[id] {
				t.Fatal("record mismatch", m.Claim, id)
			}
			if (id == outside.ID) == bytes.Contains(data, []byte(`"claim"`)) {
				t.Fatal("wrong projection", id)
			}
			seen[id] = true
		}, true)
		if len(seen) != 4 {
			t.Fatal(compact, seen)
		}
	}
	if b := stray.Claim; b.Points != 0 || b.Repairs != 0 || b.State != "short" {
		t.Fatal("spectator", b)
	}
	if p.Claim.Points != 37 || p.Claim.Repairs != 0 {
		t.Fatal("captain", p.Claim)
	}
	z.hitInvader(p, &a.units[0].Entity, 9999)
	if a.credit[p.ID] != a.units[0].MaxHP+10*a.scale/100-11 {
		t.Fatal("overkill counted", p.Claim, a.credit)
	}
	// The final debrief includes the last hit even before a new owner packet.
	final := a.credit[p.ID]
	a.Wave = 3
	last := &a.units[1].Entity
	final += last.HP + last.Shield
	p.notices = nil
	q.notices = nil
	stray.notices = nil
	z.hitInvader(p, last, 9999)
	if z.space.raid != nil || !strings.Contains(strings.Join(p.notices, ","), "贡献 "+strconv.Itoa(final)+"，含修复 0") || !strings.Contains(strings.Join(q.notices, ","), "贡献 40，含修复 29") || strings.Contains(strings.Join(stray.notices, ","), "贡献") {
		t.Fatal("receipt", p.notices, q.notices, stray.notices)
	}
	z.publish(func(_ string, data []byte) {
		if bytes.Contains(data, []byte(`"claim"`)) {
			t.Fatal("claim lingered")
		}
	}, true)
	if p.Claim != (claimBand{}) || q.Claim != (claimBand{}) {
		t.Fatal("stale", p.Claim, q.Claim)
	}
}

func TestClaimReconnect(t *testing.T) {
	r := berth(t)
	survey(t, r)
	s := seek(t, r.z, "breach")
	r.z.begin(r.p, s)
	other := join(t, r.World, "witness", 0)
	r.z.space.raid.credit[r.p.ID] = 25
	r.z.space.raid.restored[r.p.ID] = 8
	r.z.publish(func(string, []byte) {}, true)
	data := r.Leave(r.p.ID)
	if bytes.Contains(data, []byte(`"claim"`)) {
		t.Fatal("temporary points persisted")
	}
	if err := r.JoinSession(r.p.ID, "captain", 0, data, "s3"); err != nil {
		t.Fatal(err)
	}
	p := r.registry[r.p.ID]
	if p.grid != other.grid {
		t.Fatal("unexpected grid")
	}
	b := p.grid.claimBand(p)
	if b.Points != 25 || b.Repairs != 8 {
		t.Fatal("same active encounter", b)
	}
	p.grid.finish(p.grid.space.raid, false)
	if p.grid.claimBand(p) != (claimBand{}) {
		t.Fatal("timeout kept score")
	}
}

func TestClaimLink(t *testing.T) {
	// A support pilot need never fire. Account for actual restoration and
	// distinguish link range (16), support eligibility (26), and pay (30).
	for _, test := range []struct {
		pilot, other                          float64
		targetPoints, missing, healed, points int
	}{
		{26, 10, 1, 33, 33, 33},
		{26, 10, 1, 5, 5, 5},
		{26, 10, 1, 0, 0, 0},
		{26, 10, 0, 31, 31, 0},
		{26, 9.999999, 1, 31, 0, 0},
		{26.000001, 12, 1, 31, 31, 0},
		{30, 18, 27, 35, 35, 0},
		{14, 20, 1, 50, 37, 37},
	} {
		r := berth(t)
		survey(t, r)
		p, z := r.p, r.z
		q := join(t, r.World, "ace", 0)
		s := seek(t, z, "breach")
		for _, u := range []*pilot{p, q} {
			u.ship.X, u.ship.Y = s.X, s.Y
			u.Docked = false
		}
		p.ship.Z, q.ship.Z = s.Z+test.pilot, s.Z+test.other
		z.begin(q, s)
		a := z.space.raid
		a.credit[q.ID] = test.targetPoints
		p.stats.Abilities |= 1 << 3
		p.stats.Link = 37
		p.Energy = 90
		q.MaxShield, q.Shield = 100, 100-test.missing
		acquireForTest(t, z, p, &q.ship)
		cmd := Command{Op: "activate", Item: 3, Target: q.ID}
		r.do(cmd)
		r.do(cmd)
		b := z.claimBand(p)
		if q.Shield != 100-test.missing+test.healed || b.Points != test.points || b.Repairs != test.points || a.credit[q.ID] != test.targetPoints {
			t.Fatal(test, b, p.notices, q.Shield)
		}
		if (test.healed > 0) != (p.Energy == 68 && p.Reuse[2] == 30) {
			t.Fatal(test, p.Energy, p.Reuse)
		}
		z.finish(a, true)
		if (test.points >= 24) != (p.Items[relic] > 0) {
			t.Fatal(test, p.Items)
		}
	}
}
