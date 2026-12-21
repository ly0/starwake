package sim

import "encoding/json"

// The public scene stays small. Private records, bids and correspondence
// are requested explicitly by the owner, never broadcast to the sector.
type brief struct {
	WingRanks  [2]int               `json:"wingRanks"`
	Batteries  *batteryPlan         `json:"batteries,omitempty"`
	PortSerial int64                `json:"portSerial,omitempty"`
	Receipts   []berthReceipt       `json:"berthReceipts,omitempty"`
	Citadels   []citadelCard        `json:"citadels,omitempty"`
	Deliveries map[int]hullDelivery `json:"deliveries,omitempty"`
	Production []printJob           `json:"production,omitempty"`
	PrintCargo int                  `json:"printCargo,omitempty"`
	PartsPort  int                  `json:"partsPort,omitempty"`
	Parts      moduleStack          `json:"parts,omitzero"`
	Trial      *raceRun             `json:"trial,omitempty"`
	Type       string               `json:"type"`
	Time       int64                `json:"time"`
	Sector     int                  `json:"sector"`
	Revision   uint64               `json:"rev"`
	Career     career               `json:"career"`
	Ship       telemetry            `json:"stats"`
	Channels   int                  `json:"channels"` // Resting receiver capacity, before active bonuses.
	Ribbons    int                  `json:"ribbons"`
	Titles     []string             `json:"titles"`
	Offers     []assignment         `json:"offers"`
	Facilities facilities           `json:"facilities,omitzero"`
	Mandate    *mandate             `json:"mandate,omitempty"`
	Feats      honors               `json:"feats"`
	Mind       neuralEffects        `json:"mind,omitempty"`
	Economy    int                  `json:"economy,omitempty"`
}

func (w *World) Details(id string, c Command) []byte {
	if c.Mode == "survey" {
		return w.explore(id, Command{Op: "brief", Party: c.Party})
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	now := w.now()
	if p.workDue() {
		p.advanceJobs(now)
	}
	w.checkManifest(p, now)
	var reply any
	switch c.Mode {
	case "portbook":
		// Never look up the requested target. Only the authenticated pilot owns this book.
		reply = struct {
			Type string    `json:"type"`
			Book *portBook `json:"book"`
		}{"portbook", p.calls}
	case "casualties":
		return z.incidents(p, c.Ref, now)
	case "regatta":
		reply = w.raceBoard(p, now)
	case "social":
		return z.networkDetails(p, c, now)
	case "freight":
		if !validPort(c.Value) {
			return nil
		}
		reply = w.haulBoard(p, c.Value, now)
	case "planet":
		if !validSector(c.Value) {
			return nil
		}
		reply = p.geologicalSurvey(c.Value, now)
	case "campaign":
		return w.warReport(p, now)
	case "atlas":
		return w.atlas(now, p.ID)
	case "stores":
		reply = z.stores(p, now)
	case "shortList":
		reply = z.shortList(p, now)
	case "locations":
		return z.locations(p, c, now, false)
	case "workshop":
		return z.workbench(p, c, now, false)
	case "parcel":
		reply = z.parcelDesk(p, c, now)
	case "press":
		reply = z.pressDesk(p, c, now)
	case "parts":
		reply = z.partDetails(p, c, now)
	case "exchange":
		reply = z.tradeDetails(p, c, now)
	case "inspect":
		other := z.players[c.Target]
		if other == nil || other != p && (other.masked() || other.Docked && !p.Docked) {
			reply = Notice{"notice", "目标已离开当前星系"}
			break
		}
		reply = map[string]any{"type": "inspect", "id": other.ID, "name": other.ship.Name, "level": other.Level,
			"culture": func() int {
				if other.Registry != nil {
					return other.Registry.Culture
				}
				return 0
			}(), "class": other.Class, "livery": other.ship.Livery, "title": titles[other.Title], "emblem": other.Emblem, "standing": other.Standing,
			"badge": func() string {
				if b := other.insignia.Load(); b != nil {
					return b.Tag
				}
				return ""
			}(), "history": other.History}
	default:
		f := z.facilities(now)
		var m *mandate
		if p.Chapter >= codex.Accord.From {
			tally := p.Accord.tally()
			m = &tally
		}
		scores := p.progressCard()
		parts, waiting := p.localDeliveries(now)
		reply = brief{
			PortSerial: p.portSerial(), Receipts: p.berthReceipts(), Citadels: z.citadelCards(p, now),
			Deliveries: waiting, Production: p.production, PrintCargo: p.printCargo,
			PartsPort: p.berth() + 1, Parts: parts, Trial: p.run, Type: "brief",
			Time: now, Sector: p.sector, Revision: p.Revision, Career: p.career, Ship: p.stats,
			Ribbons: scores.mask(), Titles: titles[:], Offers: z.offers(now, f[0] != 0),
			Facilities: f, Mandate: m, Feats: scores, Mind: p.mind, Economy: p.subject(108),
			Batteries: p.fittedBatteries(),
			Channels:  p.channelsWith(0),
			WingRanks: p.wingRanks(),
		}
	}
	data, _ := json.Marshal(reply)
	return data
}
