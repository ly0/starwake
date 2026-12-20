package sim

import (
	"math"
	"slices"
)

// A machine is indexed by the output or research activity, never the
// order book number. Keep the factors separate through the last rounding.
type processFactors struct {
	Cost     float64 `json:"cost"`
	Duration float64 `json:"duration"`
	Material float64 `json:"material"`
}

type lineSource struct {
	processFactors
	Item      int     `json:"item"`
	Weight    float64 `json:"weight,omitempty"`
	Exception string  `json:"exception,omitempty"`
}

type productionRecord struct {
	processFactors
	Job     string       `json:"job"`
	Zone    string       `json:"zone"`
	Sources []lineSource `json:"sources,omitempty"`
}

func neutralProcess() processFactors { return processFactors{1, 1, 1} }

func (p *processFactors) join(v processFactors) {
	p.Cost *= v.Cost
	p.Duration *= v.Duration
	p.Material *= v.Material
}

func productProcess(v *article, service string) string {
	if v == nil {
		return ""
	}
	if v.Fabrication != nil && v.Process != "" {
		return v.Process
	}
	if r, ok := harbors.Keels[v.ID]; ok {
		if r.Hull == 0 {
			return v.Process
		}
		switch {
		case capital(r.Hull):
			return "capital"
		case r.Parent != 0:
			return "advancedLarge"
		default:
			return "large"
		}
	}
	switch service {
	case "alloy":
		return "composite"
	case "polymer":
		return "hybrid"
	case "serum":
		return "biochemical"
	case "refine":
		return "refine"
	}
	switch v.Group {
	case "module", "rig":
		return "structure"
	case "planet":
		return "structure"
	case "base":
		if v.Branch == "mobile" {
			return "equipment"
		}
		return "structure"
	case "drone":
		return "flight"
	case "supply":
		switch v.Branch {
		case "siegeStock", "flak", "crystal", "isotopes":
			return "ammo"
		case "stores":
			if v.Role == "fuel" {
				return "structure"
			}
			return "advancedPart"
		}
	case "capital":
		switch v.Branch {
		case "orderAmmo", "xlStock", "sphereRound", "focusScript", "bombRound":
			return "ammo"
		}
	case "rift":
		if v.Branch == "filament" {
			return "ammo"
		}
	}
	return "equipment"
}

func reactionJob(job string) bool {
	return job == "composite" || job == "hybrid" || job == "biochemical"
}
func laboratoryJob(job string) bool {
	return job == "invent" || job == "copy" || job == "researchMaterial" || job == "researchTime"
}

func (x *stead) zoneKey() string {
	switch sec := x.security(); {
	case sec <= 0:
		return "dark"
	case sec < .5:
		return "rim"
	default:
		return "law"
	}
}
func (x *stead) regionBonus(a *article) float64 {
	if n, ok := a.Stats[x.zoneKey()]; ok {
		return n
	}
	return 1
}

func lineFactor(a *article, zone, job string) lineSource {
	row := lineSource{Item: a.ID, processFactors: neutralProcess()}
	switch {
	case a.Branch == "works":
		if reactionJob(job) || job == "refine" {
			row.Exception = "category"
			return row
		}
		row.Cost = a.Stats["shopCost"]
		row.Duration = a.Stats["shopTime"]
		if !laboratoryJob(job) {
			row.Material = a.Stats["shopMaterial"]
		}
	case a.Branch == "foundry":
		if !reactionJob(job) || a.Stats["reactionTime"] == 0 {
			row.Exception = "category"
			return row
		}
		row.Duration = a.Stats["reactionTime"]
	default:
		if !slices.Contains(a.Applies, job) {
			row.Exception = "category"
			return row
		}
		if a.n("outsideLaw") > 0 && zone == "law" {
			row.Exception = "law"
			return row
		}
		row.Weight = a.Stats[zone]
		m := a.Stats["material"]
		// The special tool has an alternate destination, not a second
		// multiplicative saving on top of the ordinary material effect.
		if bonus := a.Stats["capitalSaving"]; bonus != 0 && (job == "capitalPart" || job == "advancedCapitalPart") {
			m = bonus
		}
		row.Cost += a.Stats["cost"] * row.Weight / 100
		row.Duration += a.Stats["time"] * row.Weight / 100
		row.Material += m * row.Weight / 100
	}
	return row
}

func (x *stead) productionRecord(job string, now int64, detail bool) *productionRecord {
	p := &productionRecord{processFactors: neutralProcess(), Job: job, Zone: x.zoneKey()}
	add := func(s lineSource) {
		if s.Exception == "" {
			p.processFactors.join(s.processFactors)
		}
		if detail {
			p.Sources = append(p.Sources, s)
		}
	}
	if b := x.model(); b.Branch == "works" || b.Branch == "foundry" && b.Stats["reactionTime"] != 0 {
		add(lineFactor(b, p.Zone, job))
	}
	for _, slot := range x.Parts {
		a := product(slot.Item)
		if a == nil || len(a.Applies) == 0 {
			continue
		}
		if !slot.On || slot.Done > now {
			add(lineSource{Item: a.ID, Exception: "offline", processFactors: neutralProcess()})
			continue
		}
		add(lineFactor(a, p.Zone, job))
	}
	return p
}

func (t *workTx) productionRecord(x *stead, v *article, key string) *productionRecord {
	// Public clients get the totals needed to price their job. Only a
	// manager sees exactly which rig is installed or out of service.
	detail := t.h != nil && t.p != nil && x.management(t.h, t.p.ID)
	return x.productionRecord(productProcess(v, key), t.now, detail)
}

// Round a lot, not its individual runs. A unit required once per run
// cannot disappear when the customer submits a long order.
func batchInput(per, runs int, rate float64) int {
	return max(runs, int(math.Ceil(math.Round(float64(per*runs)*rate*100)/100)))
}
func batchSeconds(per, runs int, rate float64) int {
	return max(1, int(math.Ceil(float64(per*runs)*rate-1e-8)))
}
