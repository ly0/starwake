package sim

// The low eight bits are the original save schema. Each extension page
// is a whole 32-bit word, exactly representable by a browser.
type shipRoster [(hullCount - legacyShips + 31) / 32]uint32

func (f shipRoster) valid() bool {
	const tail = (hullCount - legacyShips) % 32
	return tail == 0 || f[len(f)-1]>>tail == 0
}
func (c *career) registerHull(i int, on bool) {
	if i < 0 || i >= hullCount {
		panic("unknown hull")
	}
	if !on && len(c.Magazines) != 0 {
		c.setDeckGuns(i, gunDeck{})
	}
	if !on && len(c.Cutters) != 0 {
		c.setCutters(i, cuttingTray{})
	}
	if !on && c.Vats[i] != nil {
		c.forgetVat(i)
	}
	if i == 0 && on {
		c.NoStarter = false
	}
	if i < legacyShips {
		if on {
			c.Owned |= 1 << i
		} else {
			c.Owned &^= 1 << i
		}
		return
	}
	k := i - legacyShips
	if on {
		c.Fleet[k/32] |= 1 << (k % 32)
	} else {
		c.Fleet[k/32] &^= 1 << (k % 32)
	}
}

// IDs 10..227 belong to existing skillbooks, packs and blueprints. A
// hull number is never a parcel number except for the first shipyard.
const newShipKey = 256

func shipKey(i int) int {
	if i < 1 || i >= hullCount {
		return 0
	}
	if i < legacyShips {
		return i
	}
	return newShipKey + i - legacyShips
}
func shipItem(k int) int {
	switch {
	case k > 0 && k < legacyShips:
		return k
	case k >= newShipKey && k < parcelCount:
		return k - newShipKey + legacyShips
	}
	return -1
}
func parcelCeiling(k int) int {
	if shipItem(k) >= legacyShips {
		return tradeCeiling
	}
	return maxUnitPrice
}
func capital(i int) bool {
	return i >= legacyShips && i < hullCount && codex.Hulls[i].Capital > 0
}
func freighter(i int) bool {
	return i >= legacyShips && i < hullCount && codex.Hulls[i].Freighter
}

// Travel clearance does not confer docking rights. In particular the
// main port in low security space is still an NPC station.
func supercapital(i int) bool { return capital(i) && codex.Hulls[i].Capital == 2 }

func capitalEntry(hull, system int) string {
	if capital(hull) && validSector(system) && geo.Stars[system].Security >= .5 {
		return "高安星系不接纳作战或工业旗舰，请改用低安或零安航线"
	}
	return ""
}

func berthRule(hull, port int) string {
	if !capital(hull) {
		return stationClearance(hull)
	}
	if !validPort(port) || shelterAddress(port) {
		return "该站未部署旗舰泊位"
	}
	if reason := capitalEntry(hull, port%SectorCount); reason != "" {
		return reason
	}
	if supercapital(hull) {
		return "泰坦和超级航母无法停靠普通空间站。请先停靠获准的 XL 城塞，选择「离舰 · 进入太空舱」"
	}
	return stationClearance(hull)
}
