package sim

import (
	"errors"
	"fmt"
	"maps"
	"slices"
)

// A conversion exhausts an archived port once, for the life of the universe.
// The receipt survives sale, disassembly, loss of sovereignty, disbandment
// and destruction. It never holds a pointer to a mutable yard or charter.
type portConversion struct {
	Yard int64  `json:"yard"`
	At   int64  `json:"at"`
	Item int    `json:"item"`
	By   string `json:"by"`
}

func legacyCitadel(id int) bool { return id >= 5335 && id <= 5339 }

func (l *ledger) checkConversions() error {
	seen := make(map[int64]bool, len(l.Conversions))
	for realm, seal := range l.Conversions {
		if !legacyCitadel(seal.Item) || portRegister[realm] != seal.Item || seal.At <= 0 || seal.At > 1<<52 || seal.Yard <= 0 || seal.Yard > l.Serial || seen[seal.Yard] || !validTag(seal.By) {
			return errors.New("invalid port conversion")
		}
		if x := l.Yards[seal.Yard]; x != nil && (x.Item != seal.Item || x.Realm != realm || x.Born != seal.At) {
			return errors.New("inconsistent port conversion")
		}
		seen[seal.Yard] = true
	}
	return nil
}

type conversionRow struct {
	Port     int             `json:"port"`
	Item     int             `json:"item"`
	Owner    string          `json:"owner,omitempty"`
	Ours     bool            `json:"ours,omitempty"`
	Disputed bool            `json:"disputed,omitempty"`
	Receipt  *portConversion `json:"receipt,omitempty"`
}

func (t *workTx) portRecords() []conversionRow {
	rows := make([]conversionRow, 0, len(portRegister))
	g := t.h.Network.Rosters[t.p.ID]
	for _, port := range historicPorts {
		r := conversionRow{Port: port, Item: portRegister[port]}
		if c, ok := t.h.Conversions[port]; ok {
			r.Receipt = &c
		}
		if f := t.h.Network.Frontier[port]; f != nil {
			r.Disputed = f.Contender != 0
			if owner := t.h.Network.Charters[f.Owner]; owner != nil {
				r.Owner, r.Ours = owner.Tag, g == f.Owner
			}
		}
		rows = append(rows, r)
	}
	return rows
}

// Called on both the quotation and commit paths under the world lock.
// A conversion installs a corporation yard directly. It never mints a
// personal market item or lets yardDeploy silently consume the permit.
func (t *workTx) conversionTerms(x *stead) string {
	h, q := t.h, t.q
	if portRegister[x.Realm] != x.Item || !legacyCitadel(x.Item) {
		return "当前星系没有此型号的旧港档案"
	}
	if t.local != x.Realm || !t.p.Docked || t.p.Citadel != 0 {
		return "请停靠本星系中心港办理改建"
	}
	if _, ok := h.Conversions[x.Realm]; ok {
		return "此处旧港已改建，档案永久封存"
	}
	if !h.holdsSystem(x.Corporation, x.Realm) {
		return "改建需要所属军团控制本星系"
	}
	if f := h.Network.Frontier[x.Realm]; f.Contender != 0 {
		return "争夺期间暂停办理旧港改建"
	}
	g := h.Network.Charters[x.Corporation]
	q.Label = "旧港改建 · " + x.Title
	q.Charge = x.model().Price
	q.Warning = fmt.Sprintf("%s 的旧港仅可改建一次。将消耗此档案，向个人钱包收取改建费，建筑归 %s [%s]（%d）。解锚和战损均不恢复档案。", whereShip(x.Realm), g.Name, g.Tag, g.ID)
	return ""
}

func (t *workTx) recordConversion(x *stead) {
	h := t.h
	g := h.Network.Charters[x.Corporation]
	if h.Conversions == nil {
		h.Conversions = make(map[int]portConversion)
	}
	h.Conversions[x.Realm] = portConversion{Yard: x.ID, At: t.now, Item: x.Item, By: g.Tag}
	g.note(t.now, x.Realm, fmt.Sprintf("%s 改建旧港 · %s", t.p.ship.Name, x.Title), 0)
}

// Frozen commissioning rolls. Only zero-security primary ports with an
// actual pre-relocation survey qualified. Later additions to the sky map
// must never cause new entitlements or change the historic model.
var portRegister = map[int]int{
	316: 5336, 396: 5335, 428: 5336, 460: 5337, 492: 5339, 540: 5337, 572: 5335, 657: 5335,
	689: 5336, 721: 5337, 753: 5335, 780: 5339, 828: 5339, 833: 5339, 865: 5336, 897: 5335,
	945: 5335, 977: 5339, 1004: 5336, 1009: 5337, 1026: 5336, 1058: 5335, 1090: 5337, 1103: 5339,
	1121: 5335, 1122: 5339, 1135: 5339, 1167: 5335, 1185: 5335, 1215: 5335, 1233: 5335, 1288: 5339,
	1311: 5337, 1320: 5335, 1346: 5335, 1373: 5337, 1378: 5337, 1391: 5339, 1423: 5339, 1437: 5338,
	1455: 5335, 1485: 5337, 1490: 5339, 1512: 5336, 1517: 5339, 1522: 5335, 1557: 5339, 1566: 5336,
	1567: 5339, 1598: 5338, 1621: 5337, 1629: 5335, 1630: 5335, 1653: 5336, 1661: 5337, 1662: 5336,
	1688: 5337, 1693: 5336, 1701: 5335, 1720: 5339, 1725: 5338, 1728: 5337, 1742: 5335, 1752: 5338,
	1760: 5336, 1792: 5338, 1797: 5339, 1800: 5336, 1806: 5337, 1824: 5339, 1832: 5338, 1845: 5339,
	1854: 5336, 1886: 5337, 1909: 5337, 1918: 5335, 1963: 5335, 1968: 5336, 2062: 5336, 2075: 5339,
	2085: 5339, 2094: 5337, 2133: 5339, 2139: 5335, 2142: 5336, 2165: 5335, 2174: 5337, 2187: 5338,
	2197: 5337, 2219: 5339, 2229: 5336, 2611: 5336, 2787: 5336, 2835: 5339, 2867: 5335, 2979: 5336,
	3011: 5338, 3043: 5339, 3075: 5336, 3123: 5339, 3529: 5335, 3542: 5336, 3546: 5339, 3556: 5335,
	3561: 5337, 3578: 5335, 3591: 5336, 3610: 5337, 3642: 5336, 3655: 5339, 3668: 5337, 3673: 5335,
	3686: 5335, 3700: 5339, 3705: 5335, 3732: 5335, 3735: 5337, 3750: 5335, 3753: 5335, 3780: 5339,
	3786: 5339, 3798: 5335, 3812: 5336, 3817: 5335, 3834: 5339, 3866: 5335, 3867: 5335, 3879: 5336,
	3898: 5337, 3915: 5338, 3942: 5337, 3947: 5339, 3961: 5335, 3974: 5335, 3975: 5339, 3979: 5335,
	4006: 5336, 4011: 5335, 4020: 5335, 4023: 5337, 4038: 5335, 4041: 5335, 4042: 5338, 4068: 5335,
	4073: 5336, 4074: 5339, 4086: 5335,
}
var historicPorts = slices.Sorted(maps.Keys(portRegister))
