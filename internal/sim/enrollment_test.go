package sim

import (
	"fmt"
	"testing"
)

func TestAcademyRoll(t *testing.T) {
	w := New()
	for _, e := range []EnrollmentChoice{{}, {-1, 1, 1}, {1, 1, 4}, {5, 1, 1}, {1, 0, 1}} {
		if w.Enroll("bad", "访客", e, "s3", 143) == nil {
			t.Fatal("invalid admission")
		}
	}
	visited := map[int]int{}
	for i := 0; i < 36; i++ {
		e := EnrollmentChoice{1 + i%4, 1 + i/12, 1 + i/4%3}
		id := fmt.Sprintf("u%016x", i+10)
		if err := w.Enroll(id, "远航", e, "s3", 143); err != nil {
			t.Fatal(err)
		}
		p := w.registry[id]
		v := p.Registry
		if v == nil || !v.valid() || v.EnrollmentChoice != e || p.sector != v.Landing || !schoolSpace(v.Landing) || p.Standing != 0 || v.Seen != 0 || !p.Docked || !p.career.valid() || p.Safety != safetyFull || p.Ranks != schools.Cultures[e.Culture-1].Ranks || p.Ranks[14] != 4 || p.Ranks[15] != 4 {
			t.Fatalf("invalid admission %d %+v", i, v)
		}
		visited[p.sector]++
		w.Command(id, Command{Op: "safety", Mode: "red", Origin: p.sector + 1, Ref: 1})
		if p.Safety != safetyFull {
			t.Fatal("opened safety in sanctuary")
		}
	}
	if len(visited) != 12 {
		t.Fatal(visited)
	}
	for _, v := range visited {
		if v != 3 {
			t.Fatal("imbalanced", visited)
		}
	}
	id := "u000000000000000a"
	p := w.registry[id]
	birth := *p.Registry
	p.Ranks[0] = 5
	p.Credits += 100
	earlier := p.profile()
	for i := 0; i < 16; i++ {
		p.learnStanding(5)
	}
	if *earlier.Career.Registry != birth || p.Registry.Seen == 0 || p.Registry.Affinity[0] <= 0 || p.Registry.Affinity[1] != 0 {
		t.Fatal("standing or copy mismatch")
	}
	before := *p.Registry
	saved := w.Leave(id)
	if err := w.JoinClient(id, "远航", -1, saved, "s3", 143); err != nil {
		t.Fatal(err)
	}
	again := w.registry[id]
	if *again.Registry != before || again.Ranks[0] != 5 || again.Credits != 28600 || again.sector != birth.Landing {
		t.Fatal("reset on reconnect")
	}
}
func TestAcademyConnectivity(t *testing.T) {
	have := map[int]bool{schools.Hub: true}
	todo := []int{schools.Hub}
	for len(todo) > 0 {
		here := todo[0]
		todo = todo[1:]
		star := geo.Stars[here]
		if star.Region != geo.Stars[schools.Hub].Region || star.Security < .5 {
			t.Fatal(here)
		}
		for _, k := range star.Links {
			if schoolSpace(k) && !have[k] {
				todo = append(todo, k)
				have[k] = true
			}
		}
	}
	if len(have) != 53 {
		t.Fatal("disconnected training area", len(have))
	}
	for _, f := range schools.Cultures {
		for _, i := range f.Ports {
			if schoolSpace(i) || geo.Stars[i].Security < .5 {
				t.Fatal(f.Name, i)
			}
		}
	}
}
