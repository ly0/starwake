package sim

// Reserve a compatible tube on a scratch manifest. The private readiness
// display and the all-ready launch use this same order. A crew in an
// inactive structure cannot prevent the operator's own carrier launching.
func (load *yardTally) prepare(v *article, u *airUnit, limit hangarSpec, out bool, unmet string, now int64) bool {
	if v.Branch != "fighter" || out || u.Moor != nil || u.Rest > now || unmet != "" || u.Count <= 0 {
		return false
	}
	next := *load
	next.useTube(v)
	if v.n("bay") == 1 {
		for i, n := range next.Posts {
			if n > limit.Posts[i] {
				return false
			}
		}
	} else {
		if next.Tubes > limit.Tubes {
			return false
		}
		for i, n := range next.Classes {
			if n > limit.Classes[i] {
				return false
			}
		}
	}
	*load = next
	return true
}
