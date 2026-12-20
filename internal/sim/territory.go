package sim

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"maps"
)

//go:embed territory.json
var harborData []byte

func TerritoryData() []byte { return harborData }

const (
	articleStart = 5000
	tradeCeiling = 999_999_999
	subjectCount = 299
)

type preflight [][2]int
type shipSystemSpec struct {
	Family int
	Ships  []int
	Flags  map[string]float64
}

type article struct {
	Distill     stockpile     `json:"distill,omitempty"`
	Dossier     *doseSpec     `json:"dossier,omitempty"`
	Reclaim     stockpile     `json:"reclaim,omitempty"`
	Fabrication *workshopBill `json:"fabrication,omitempty"`
	Applies     []string      `json:"applies,omitempty"`
	Process     string        `json:"process,omitempty"`
	Pattern     *prismRule    `json:"pattern,omitempty"`
	Flight      *shipSystemSpec
	Placement   *fieldPermit       `json:"placement,omitempty"`
	Art         int                `json:"art"`
	Batch       [4]int             `json:"batch,omitzero"`
	ID          int                `json:"id"`
	Name        string             `json:"name"`
	Group       string             `json:"group"`
	Branch      string             `json:"branch"`
	Role        string             `json:"role"`
	Price       int                `json:"price"`
	Volume      int                `json:"volume"` // litres, not stacks or m³
	Tier        int                `json:"tier"`
	Slot        int                `json:"slot"`
	Need        preflight          `json:"need"`
	Stats       map[string]float64 `json:"stats"`
	Risk        map[string]float64 `json:"risk"`
	Field       bool               `json:"field"`
}

func (a *article) n(k string) int { return int(a.Stats[k]) }

type courseSpec struct {
	Name                                              string
	Factor, Primary, Secondary, Bridge, Item, Initial int
	Need                                              preflight
}
type conversion struct {
	Item, Seconds, Units int
	Need                 [][2]int
}
type keelRecipe struct {
	Source, Seconds, Parent, Hull, Units int
	Skills                               preflight
	Inputs                               stockpile
}
type hullModifier struct {
	Family, Course int
	Stat           string
	Percent        float64
}
type harborBook struct {
	Sensors [][2]int `json:"sensors"`
	Systems struct {
		Build     int
		Cells     [][13]int
		Stability map[int][][2]int
		Bonuses   map[int][]hullModifier
		Wing      map[int]map[string]float64
		Traits    map[int][]hullTrait
	}
	Keels    map[int]keelRecipe
	Lunar    [60][][2]int
	Dispatch [3][3]int
	Drives   [][4]float64
	Version  int
	Articles []article
	Courses  []courseSpec
	Recipes  []conversion
	Worlds   []string
	RawSet   [8][5]int
	Passages [][6]int
}

var harbors harborBook
var byBranch = map[string][]int{}
var cookery = map[int]conversion{}

func product(k int) *article {
	if k < articleStart || k >= articleStart+len(harbors.Articles) {
		return nil
	}
	return &harbors.Articles[k-articleStart]
}
func pickArticle(branch, role string) int {
	for _, id := range byBranch[branch] {
		if role == "" || product(id).Role == role {
			return id
		}
	}
	return 0
}
func unitCap(id int) int {
	if id >= parcelOffset && id < parcelOffset+parcelCount {
		return parcelCeiling(id - parcelOffset)
	}
	if product(id) != nil {
		return tradeCeiling
	}
	return maxUnitPrice
}
func checkSubjects(q preflight) bool {
	var visited [subjectCount]bool
	for _, s := range q {
		if s[0] < 0 || s[0] >= subjectCount || visited[s[0]] || s[1] < 1 || s[1] > 5 {
			return false
		}
		visited[s[0]] = true
	}
	return true
}
func init() {
	if err := json.Unmarshal(harborData, &harbors); err != nil {
		panic(err)
	}
	if harbors.Version != 150 || len(harbors.Courses) != subjectCount || len(harbors.Articles) != 3716 || len(harbors.Sensors) != hullCount-legacyShips || len(harbors.Systems.Cells) != 206 || harbors.Systems.Build != 3857798 || len(harbors.Keels) != 124 || len(harbors.Drives) != 5 || len(harbors.Recipes) != 68 || len(harbors.Worlds) != 8 {
		panic("incomplete harbour manifest")
	}
	names := map[string]bool{}
	for i, a := range harbors.Articles {
		if a.ID != i+articleStart || a.Name == "" || names[a.Name] || a.Price < 1 || a.Price > tradeCeiling || a.Volume < 1 || a.Volume > 1<<40 || !checkSubjects(a.Need) {
			panic(fmt.Sprintf("invalid stock %d %s", a.ID, a.Name))
		}
		if (a.Branch == "mobile") != (a.Placement != nil) || a.Placement != nil && (a.Placement.Text == "" || a.Placement.Wait < 0 || a.Placement.Life > 0 && a.Placement.Life < a.Placement.Wait || a.Placement.Life == 0 && a.Role != "observer" && a.Role != "proxy") {
			panic(fmt.Sprintf("invalid mobile %d", a.ID))
		}
		names[a.Name] = true
		byBranch[a.Branch] = append(byBranch[a.Branch], a.ID)
	}
	validatePrisms()
	checkKeelRecipes()
	checkWorkshopBills()
	_ = doseProducts()
	checkHullTraits()
	checkCoreBonuses()
	for k, assay := range harbors.Lunar {
		seen := map[int]bool{}
		if len(assay) < 1 {
			panic("missing lunar assay")
		}
		for _, m := range assay {
			if product(m[0]) == nil || m[1] <= 0 || seen[m[0]] {
				panic("invalid mineral fraction")
			}
			seen[m[0]] = true
		}
		for _, a := range []*article{product(lunarFeed + k), product(lunarPress + k)} {
			if a == nil || a.n("composition") != k || a.Role != "lunarOre" || a.n("parcelSize") != 100 || a.n("rarity") != (4<<(k/12)) {
				panic("invalid mineral batch")
			}
		}
	}
	for i, c := range harbors.Courses {
		if !checkSubjects(c.Need) || c.Factor < 1 || c.Factor > 20 || c.Primary < 0 || c.Secondary < 0 || c.Primary >= 5 || c.Secondary >= 5 || c.Bridge < 0 || c.Bridge > skillCount || c.Initial < 0 || c.Initial > 5 || c.Bridge == 0 && (product(c.Item) == nil || product(c.Item).n("course") != i) {
			panic(fmt.Sprintf("invalid course %d", i))
		}
	}
	for _, row := range harbors.RawSet {
		var seen [15]bool
		for _, i := range row {
			if i < 0 || i >= len(seen) || seen[i] || i >= len(byBranch["raw"]) {
				panic("invalid planet resource table")
			}
			seen[i] = true
		}
	}
	for _, r := range harbors.Recipes {
		if product(r.Item) == nil || cookery[r.Item].Item != 0 || r.Seconds < 1 || r.Units < 1 || len(r.Need) == 0 {
			panic("invalid conversion")
		}
		for _, input := range r.Need {
			if product(input[0]) == nil || input[0] >= r.Item || input[1] < 1 {
				panic("cyclic planetary input")
			}
		}
		cookery[r.Item] = r
	}
}

// Sparse stock is shared by the warehouse, the vessel and specialist bays.
// Canonical encoding omits zero balances. Containers are detached on write.
type stockpile map[int]int

func (s stockpile) copy() stockpile { return maps.Clone(s) }
func (s stockpile) valid(limit int) bool {
	for id, n := range s {
		if product(id) == nil || n < 1 || n > limit {
			return false
		}
	}
	return true
}
func (s *stockpile) add(id, n int) {
	if n == 0 {
		return
	}
	if *s == nil {
		*s = stockpile{}
	}
	(*s)[id] += n
	if (*s)[id] == 0 {
		delete(*s, id)
	}
}
func (s stockpile) litres() int {
	v := 0
	for k, n := range s {
		a := product(k)
		if a == nil || n < 0 || n > warehouseCeiling(k)+maxListings*maxOrderSize || n > 0 && a.Volume > (1<<52-v)/n {
			return 1 << 52
		}
		v += a.Volume * n
	}
	return v
}
func (a *holding) kits(id int) stockpile {
	if a != nil {
		if b := a.Vaults[id]; b != nil {
			return b.Kits
		}
	}
	return nil
}
func (a *holding) articleOrder() int64 {
	if a == nil {
		return 0
	}
	return a.Deals
}
