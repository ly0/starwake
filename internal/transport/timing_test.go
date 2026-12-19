package transport

import (
	"testing"
	"time"
)

func TestTiming(t *testing.T) {
	var s clockStats
	now := time.Now()
	ms := func(n int) time.Time { return now.Add(time.Duration(n) * time.Millisecond) }
	s.observe(1, ms(0), ms(1), ms(16), ms(26), true)
	s.observe(2, ms(200), ms(205), ms(355), ms(455), true)
	s.observe(3, ms(600), ms(630), ms(690), ms(830), false)
	a := s.snapshot()
	if a.MissedPeriods != 1 || a.Steps[0] != 1 || a.Steps[7] != 1 || a.Steps[8] != 1 || a.DuringSave != 2 || a.LateDuringSave != 1 || a.Worst.Tick != 2 || a.Worst.DispatchUs != 100000 || a.TimerDelayUs != 30000 {
		t.Fatal(a)
	}
}
