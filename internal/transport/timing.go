package transport

import (
	"starwake/internal/sim"
	"sync"
	"time"
)

type Spike struct {
	Tick       int64 `json:"tick"`
	At         int64 `json:"at"`
	SimUs      int64 `json:"simUs"`
	DispatchUs int64 `json:"dispatchUs"`
	TimerUs    int64 `json:"timerUs"`
	Save       bool  `json:"save"`
}
type StepStats struct {
	DuringSave     int64 `json:"duringSave"`
	LateDuringSave int64 `json:"lateDuringSave"`
	MissedPeriods  int64 `json:"missedPeriods"`
	Worst          Spike `json:"worst"`
	TimerDelayUs   int64 `json:"timerDelayUs"`
	// Non-cumulative buckets: <=25 / 50 / 75 / 100 / 125 / 150 / 175 / 200 /
	// 250 / 300 / 400 / 600 / 1000 / over 1000 ms.
	Steps    [14]int64 `json:"stepBuckets"`
	Sim      [14]int64 `json:"simBuckets"`
	Dispatch [14]int64 `json:"dispatchBuckets"`
}
type clockStats struct {
	sync.Mutex
	StepStats
	last time.Time
}

func tickBand(d time.Duration) int {
	for i, n := range [...]int{25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 400, 600, 1000} {
		if d <= time.Duration(n)*time.Millisecond {
			return i
		}
	}
	return 13
}
func (s *clockStats) observe(n int64, scheduled, start, physics, done time.Time, saving bool) {
	s.Lock()
	defer s.Unlock()
	const period = sim.TickMS * time.Millisecond
	d := done.Sub(start)
	model, queue := physics.Sub(start), done.Sub(physics)
	s.Steps[tickBand(d)]++
	s.Sim[tickBand(model)]++
	s.Dispatch[tickBand(queue)]++
	late := max(0, start.Sub(scheduled).Microseconds())
	s.TimerDelayUs = max(s.TimerDelayUs, late)
	if !s.last.IsZero() {
		// Consecutive timestamps are computed by the ticker, independently
		// of the time at which the goroutine receives them. Allow clock jitter.
		s.MissedPeriods += max(0, int64((scheduled.Sub(s.last)+period/2)/period)-1)
	}
	s.last = scheduled
	if saving {
		s.DuringSave++
		if d > period {
			s.LateDuringSave++
		}
	}
	if d.Microseconds() > s.Worst.SimUs+s.Worst.DispatchUs {
		s.Worst = Spike{n, start.UnixMilli(), model.Microseconds(), queue.Microseconds(), late, saving}
	}
}
func (s *clockStats) snapshot() StepStats {
	s.Lock()
	defer s.Unlock()
	return s.StepStats
}
