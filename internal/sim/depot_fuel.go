package sim

import "fmt"

const (
	standardBlock = 7017
	firstSection  = 8388
	harborPass    = 8404
	oldHarborLog  = 8405
	firstGrade    = 8414
	lastGrade     = 8417
	portBuilding  = 293
	// A transfer can draw from a private store and a station in the same
	// transaction. Neither inventory's own limit changes.
	maxMaterialLine = maxDeposit * 2
)

// Fuel remains the total used by the power and scheduling logic. An old
// snapshot with no mix therefore loads entirely as standard blocks.
type fuelLedger [lastGrade - firstGrade + 1]int

func (x *stead) gradeLeft(id int) int {
	if id >= firstGrade && id <= lastGrade {
		return x.FuelMix[id-firstGrade]
	}
	if id != standardBlock {
		return 0
	}
	n := x.Fuel
	for _, k := range x.FuelMix {
		n -= k
	}
	return n
}

func (x *stead) acceptsGrade(id int) bool {
	return id == standardBlock || id >= firstGrade && id <= lastGrade && (!x.starbase() || x.model().n("block") == id)
}

func (x *stead) validGrades() bool {
	if x.FuelMix == (fuelLedger{}) {
		return true
	}
	if !x.fixed() && !x.starbase() && !x.regional() {
		return false
	}
	for j, n := range x.FuelMix {
		if n < 0 || n > maxDeposit || (n > 0 && !x.acceptsGrade(firstGrade+j)) {
			return false
		}
	}
	return x.gradeLeft(standardBlock) >= 0
}

// Consume common stock, then the four marked stacks in the same order as
// the fuel pane. This is also used for missed cycles after a world reload.
func (x *stead) burnBlocks(count int) {
	if count == 0 {
		return
	}
	if count < 0 || count > x.Fuel {
		panic("invalid station fuel draw")
	}
	remaining := count - x.gradeLeft(standardBlock)
	x.Fuel -= count
	for j, n := range x.FuelMix {
		if remaining <= 0 {
			break
		}
		take := min(n, remaining)
		x.FuelMix[j] -= take
		remaining -= take
	}
}

func (x *stead) blockStacks() stockpile {
	stacks := stockpile{}
	stacks.add(standardBlock, x.gradeLeft(standardBlock))
	for j, n := range x.FuelMix {
		stacks.add(firstGrade+j, n)
	}
	return stacks
}

func (t *workTx) moveBlocks(x *stead) string {
	v, r, q := t.item, t.req, t.q
	if x.well() && x.Reinforced > t.now {
		return "强化期间燃料舱锁闭"
	}
	if v == nil || r.Count < 1 || r.Count > maxDeposit || !x.fixed() && !x.starbase() && !x.regional() {
		return "请选择燃料块和数量"
	}
	if !x.acceptsGrade(v.ID) {
		if x.starbase() {
			return "该控制塔需要" + product(x.model().n("block")).Name + "或封装燃料块"
		}
		return "该物资不能用于建筑供能"
	}
	n := r.Count
	before := x.gradeLeft(v.ID)
	where := "注入"
	if r.Action == "yardDrain" {
		if n > before {
			return fmt.Sprintf("燃料舱只有 %d 块%s", before, v.Name)
		}
		where = "取出"
		n = -n
	} else if x.Fuel > maxDeposit-n {
		return "超过燃料舱容量"
	}
	if why := t.supplyStead(x, v.ID, -n); why != "" {
		return why
	}
	if v.ID != standardBlock {
		x.FuelMix[v.ID-firstGrade] += n
	}
	x.Fuel += n
	q.Label = fmt.Sprintf("%s%s · %d 块", where, v.Name, r.Count)
	q.Warning = fmt.Sprintf("该品种 %d → %d 块，燃料舱合计 %d 块。", before, before+n, x.Fuel)
	return ""
}
