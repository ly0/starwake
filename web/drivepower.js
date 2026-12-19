import { chargeAt, rechargeTime } from './powercell.js'
import { stars, wayAt } from './galaxy.js'

// A passage through a gate and a local approach are not inter-orbit
// folds. Central harbours maintain a free return channel. Only a server
// that advertises calibrated drives has distance-dependent costs.
export function driveDraw(spec, km) {
  if (!spec) return 28
  const d = Math.round(km)
  const span = spec.halfKm + d
  return spec.start + Math.floor(((100 - spec.start) * d + Math.floor(span / 2)) / span)
}
export function chartCharge(drives, id, from, to, hull = 0) {
  if (to === 0 || to === from) return 0
  const spec = drives?.[hull]
  if (!spec) return 28
  const a = wayAt(stars[id], from),
    b = wayAt(stars[id], to)
  if (!a || !b) return null
  return driveDraw(spec, Math.hypot(a[0] - b[0], a[1] - b[1], a[6] - b[6]))
}
export function foldCost(
  s,
  to,
  from = s.scene?.sector?.orbit || 0,
  id = s.scene?.sector?.id,
  hull = s.self?.class || 0,
) {
  const full=chartCharge(s.drives,id,from,to,hull)
  return full===null?null:Math.ceil(full*(10-(s.brief?.economy||0))/10)
}
export const needsCharge = (s, to) => s.self.energy < foldCost(s, to)

// The server also accrues charge in fifths. The unreported fractional
// part can make readiness one tick earlier than this conservative bound.
export function budget(s, to, cost = foldCost(s, to)) {
  const current = s.self.energy
  const rate = s.brief?.stats?.energy || 5
  const short = Math.max(0, cost - current)
  if (s.brief?.stats?.equipment) {
    const fraction = s.self.cellFraction || 0
    return {cost,current,rate,short,wait:rechargeTime(current+fraction,cost,rate),nonlinear:true,fraction}
  }
  return { cost, current, rate, short, wait: Math.ceil((short * 5) / rate) / 5 }
}

// Predict without creating a command. Regeneration accumulates in
// server tick units. An unknown sub-unit remainder can move a single
// update earlier; spend only at the boundary between spool and flight.
export function powerTimeline({ cost, current, rate, short, wait, nonlinear=false, fraction=0 }, seconds, aligned = 0) {
  const hold = Math.round(wait * 5),
    spool = 13 - aligned,
    flight = Math.round(seconds * 5) - 13
  const debit = hold + spool,
    end = debit + flight
  if(nonlinear){
    // Carry the exact fraction across the debit and into the next leg.
    const at = n => chargeAt(current+fraction,rate,n/5)
    const before=at(debit), after=before-cost
    const final=chargeAt(after,rate,flight/5)
    return {hold,spool,flight,debit,end,current,short,cost,rate,ready:Math.floor(at(hold)),
      charged:Math.floor(before),remaining:Math.floor(after),landed:Math.floor(final),nonlinear:true,
      before,after,final,fraction}
  }
  const replenish = (frames) => Math.floor((frames * rate) / 5)
  const ready = Math.min(100, current + replenish(hold))
  const charged = Math.min(100, current + replenish(debit))
  const remaining = charged - cost
  const landed = Math.min(100, remaining + replenish(end) - replenish(debit))
  return {
    hold,
    spool,
    flight,
    debit,
    end,
    current,
    short,
    cost,
    rate,
    ready,
    charged,
    remaining,
    landed,
  }
}

// Predict a continuous route under the present fit. Its ledger includes
// recharge during an approach and handover. A gate already in reach may
// be used with an empty cell. Its interstellar span is never a debit.
export function chargeLedger(ship, selected) {
  if (!ship?.drives || !selected?.report) return null
  const { report, time } = selected
  const { drives, hull = 0, regen = 5, nonlinear = false } = ship
  let fraction=ship.fraction||0
  let energy = ship.charge ?? 100
  const rows = []
  let total = 0,
    peak = 0,
    waiting = 0
  for (let i = 0; i <= report.legs.length; i++) {
    const jump = report.legs[i],
      q = jump || report.landing
    if (!q) break
    const id = jump ? q.from : q.id,
      from = q.origin,
      to = jump ? q.gate : q.way
    const extra = jump ? time.approaches[i] : time.docking + (time.drift || 0)
    if (q.time) {
      const cost = chartCharge(drives, id, from, to, hull)
      const short = Math.max(0, cost - energy)
      const wait = nonlinear?rechargeTime(energy+fraction,cost,regen):Math.ceil((5 * short) / regen) / 5
      const calibration = report.calibration ?? 13
      const line = powerTimeline(
        { current: energy, rate: regen, cost, short, wait, nonlinear, fraction },
        q.time + (13 - calibration) / 5,
        13 - calibration,
      )
      rows.push({ ...line, id, from, to, i, au: q.au })
      total += cost
      peak = Math.max(peak, cost)
      waiting += line.hold
      energy = line.landed
      if(nonlinear)fraction=line.final-energy
    }
    if(nonlinear){
      const c=chargeAt(energy+fraction,regen,Math.round(extra*5)/5)
      energy=Math.floor(c)
      fraction=c-energy
    }else energy = Math.min(100, energy + Math.floor((Math.round(extra * 5) * regen) / 5))
  }
  return { total, peak, waiting, rows, end: energy }
}
