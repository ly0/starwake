package sim

import (
	"cmp"
	"slices"
)

// Only sent to members of the owning corporation, separate from the public
// directory and from the pilot's personal vault and market orders.
type corporateSite struct {
	Profile    int64   `json:"profile,omitempty"`
	Caption    string  `json:"caption,omitempty"`
	Art        int     `json:"art"`
	ID         int64   `json:"id"`
	Item       int     `json:"item"`
	Name       string  `json:"name"`
	Type       string  `json:"model"`
	Realm      int     `json:"realm"`
	System     string  `json:"system"`
	Security   float64 `json:"security"`
	Phase      string  `json:"phase"`
	Policy     string  `json:"policy"`
	Allowed    bool    `json:"allowed"`
	Fee        int     `json:"fee"`
	XL         bool    `json:"xl,omitempty"`
	Size       int     `json:"size,omitempty"`
	PowerUntil int64   `json:"powerUntil,omitempty"`
}

func (h *clearingHouse) corporateAssets(g *charter, id string, now int64) []corporateSite {
	if g == nil || g.Members[id] == 0 {
		return nil
	}
	var out []corporateSite
	for _, site := range h.Yards {
		if site.Corporation != g.ID || site.expired(now) {
			continue
		}
		x := site.advance(now)
		view := corporateSite{
			ID: x.ID, Item: x.Item, Art: x.model().Art, Name: x.Title, Type: x.model().Name,
			Realm: x.Realm, System: realmName(x.Realm), Security: territorySecurity(x.Realm),
			Phase: x.phase(now), Policy: x.Policy, Allowed: x.allows(h, id),
			Fee: x.Fee, XL: x.xlCitadel(), Size: x.citadelSize(),
		}
		if x.Profile != 0 {
			view.Policy = "profile"
			view.Fee = 0
			if g.Members[id] >= 2 {
				view.Caption = h.Permits.Profiles[x.Profile].Name
				view.Profile = x.Profile
			}
		}
		if g.Members[id] >= 2 && x.PaidTo > now {
			if rate := x.rate(); rate > 0 {
				view.PowerUntil = x.PaidTo + int64(x.Fuel/rate)*3600
			}
		}
		out = append(out, view)
	}
	slices.SortFunc(out, func(a, b corporateSite) int {
		if d := cmp.Compare(a.Realm, b.Realm); d != 0 {
			return d
		}
		return cmp.Compare(a.ID, b.ID)
	})
	return out
}

// Destruction seals the common locker for the corporation, independent
// of where the anchoring pilot subsequently goes. Tenant vaults stay personal.
func (b safetyLot) entitled(h *clearingHouse, id string) bool {
	if b.Corporation == 0 {
		return id == b.Owner
	}
	g := h.Network.member(id)
	return g != nil && g.ID == b.Corporation && g.Members[id] >= 2
}
