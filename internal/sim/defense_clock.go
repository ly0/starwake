package sim

import "fmt"

const defenseDelay int64 = 30 * 86400

// Keep a requested hour separate from the live hour. Midnight is a
// valid choice. Due, not Hour, is the discriminator on disk.
type defenseShift struct {
	Hour int   `json:"hour"`
	Due  int64 `json:"due"`
}

func (x *stead) defendedClock() bool {
	return x != nil && (x.fixed() || x.regional() || x.Item == orbitalLift)
}

func (x *stead) validClock() bool {
	q := x.Shift
	if q.Due == 0 {
		return q.Hour == 0
	}
	return x.defendedClock() && q.Hour >= 0 && q.Hour < 24 && q.Hour != x.Timer && q.Due >= x.Born+defenseDelay && q.Due < 1<<44
}
func (x *stead) planHour(hour int, now int64) string {
	if !x.defendedClock() {
		x.Timer = hour
		return x.collectionTerms()
	}
	seal := ""
	if x.collects() {
		seal = " 已确定的试剂仓窗口不变。"
	}
	if hour == x.Timer {
		if x.Shift.Due == 0 {
			return x.collectionTerms()
		}
		x.Shift = defenseShift{}
		return fmt.Sprintf("撤销待生效的时段，仍按 %02d 时 UTC 防守。", hour) + seal
	}
	if x.Shift.Due != 0 && x.Shift.Hour == hour {
		return "保留已有防守时段排期，不重新计算 30 天。" + seal
	}
	x.Shift = defenseShift{Hour: hour, Due: now + defenseDelay}
	return fmt.Sprintf("现行防守时段为 %02d 时 UTC。申请改为 %02d 时 UTC，确认后等待 30 天。届时若有战损，完全修复后生效。", x.Timer, hour) + seal
}

func (x *stead) clockReady(now int64) bool {
	return x.Shift.Due != 0 && x.Shift.Due <= now && x.Wounds == [3]int{} && x.Reinforced <= now && x.Recover <= now
}
func (x *stead) settleHour(now int64) {
	if !x.clockReady(now) {
		return
	}
	if x.collects() {
		// If the system was empty for months, draw old windows up to
		// the change under the old hour. Never reschedule a committed one.
		if x.Silo.Open == 0 || x.Silo.closes() <= x.Shift.Due {
			x.Silo = x.raidWindow(x.Shift.Due)
		}
	}
	x.Timer = x.Shift.Hour
	x.Shift = defenseShift{}
}
