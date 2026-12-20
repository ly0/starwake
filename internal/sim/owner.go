package sim

import (
	"encoding/binary"
	"encoding/json"
	"math"
)

// S3 keeps the S1 sector body. A private P3 record replaces S2's repeated
// JSON names and punctuation. Integer fields are in fixed order, including
// zeros. No delta state, time rounding or reference to other pilots.
// See web/stream.js and the equivalence test through the real JS decoder.
const (
	seated byte = 1 << iota
	withDuty
	withReach
	withPhase
	withCD
	withShipment
	withLane
	withFix
)

func IsPackedSelf(data []byte) bool {
	return len(data) >= 3 && data[0] == 'P' && data[1] == 3
}

// P3 is fixed-layout. Rich owner-only data travels in the existing S2
// envelope. Keep both generations usable across a live engine switch.
func (v *Self) packet(allowPacked bool) []byte {
	if allowPacked && v.Descent == nil && v.Footprint == (fieldStamp{}) && v.Interdiction == (netReading{}) && v.Pier == (pierAdvice{}) && v.Reagent == (siphonLock{}) && v.Systems == nil && v.OreBay == (oreGauge{}) && v.Waves == nil && v.DockEntry == nil && v.PodDeadline == 0 && v.Breach == 0 && v.Tether == (tetherReading{}) && v.Citadel == 0 && v.Shuttle == (passengerTrip{}) && v.DockName == "" && v.Reclaim == nil && v.Distortion == (signalEffects{}) && v.Selene == (moonReading{}) && v.PrismBeacon == (beaconNotice{}) && v.Crystal == (crystalReading{}) && v.Antenna == (postProgress{}) && v.Optics == (opticalState{}) && v.SlingMS == 0 && v.CellFraction == 0 && v.Safety == safetyFull && v.Incoming == nil && v.Rack == (battery{}) && v.Combat == (monitor{}) && v.Law == (justice{}) && v.Invite == (challenge{}) && v.Change == (handover{}) && v.PortClock == (portClock{}) && v.GateWait == 0 && v.GateMode == "" && v.Mining == (miningCycle{}) && v.Sensors == (sensorBank{}) && v.Claim == (claimBand{}) && v.LightRun == nil && v.Helm == (helmReading{}) && v.BoostTicks == 0 && v.Alignment == nil && v.Wing == nil && v.Pilotage == nil && v.Drop == nil && v.Inbound == nil && v.Emergence == nil {
		return v.packed()
	}
	b, _ := json.Marshal(v)
	return b
}
func (v *Self) packed() []byte {
	b := make([]byte, 3, 128)
	b[0], b[1] = 'P', 3
	var flags byte
	if v.Docked {
		flags |= seated
	}
	b = putString(b, v.ID)
	b = putString(b, v.Action)
	b = putString(b, v.Target)
	b = putString(b, v.Mission)
	b = putString(b, v.Fire)
	b = binary.AppendUvarint(b, v.Revision)
	b = binary.AppendUvarint(b, uint64(v.Comms))
	for _, n := range [...]int{
		v.Credits, v.Cargo, v.Capacity, v.Hull, v.MaxHull, v.Shield, v.MaxShield, v.Energy,
		v.Speed, v.MaxSpeed, v.Level, v.Fit, v.Blueprints, v.Boost, v.Progress, v.Goal, v.Reward,
		v.Class, v.Freight, v.Cooldown, v.Signal, v.Sync, v.ScanTotal, v.Flare, v.Barrier,
		v.OrbitKM, v.TaskTime, v.SectorScan,
	} {
		b = binary.AppendVarint(b, int64(n))
	}
	if v.Duty != (watch{}) {
		flags |= withDuty
		joined := byte(0)
		if v.Duty.Joined {
			joined = 1
		}
		b = append(b, joined)
		b = binary.AppendVarint(b, int64(v.Duty.Points))
		b = binary.AppendVarint(b, int64(v.Duty.Link))
		b = binary.AppendVarint(b, int64(v.Duty.Paid))
	}
	if v.AttackRange != 0 {
		flags |= withReach
		b = binary.LittleEndian.AppendUint64(b, math.Float64bits(v.AttackRange))
	}
	if v.Phase != 0 {
		flags |= withPhase
		b = binary.LittleEndian.AppendUint64(b, math.Float64bits(v.Phase))
	}
	if v.CD != ([4]int{}) {
		flags |= withCD
		for _, n := range v.CD {
			b = binary.AppendVarint(b, int64(n))
		}
	}
	if v.Manifest != 0 || v.Sealed != 0 || v.Arrival != 0 {
		flags |= withShipment
		b = binary.AppendUvarint(b, uint64(v.Manifest))
		b = binary.AppendVarint(b, int64(v.Sealed))
		b = binary.AppendUvarint(b, uint64(v.Arrival))
	}
	if v.Lane != 0 {
		flags |= withLane
		b = append(b, byte(v.Lane))
	}
	if q := v.Fix; q != nil {
		flags |= withFix
		b = binary.AppendUvarint(b, uint64(q.ID))
		b = binary.AppendUvarint(b, uint64(q.Orbit))
		b = putString(b, q.Name)
		for _, x := range [...]float64{q.X, q.Y, q.Z} {
			b = binary.LittleEndian.AppendUint64(b, math.Float64bits(x))
		}
	}
	b[2] = flags
	return b
}
