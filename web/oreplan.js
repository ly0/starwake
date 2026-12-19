import {chargeAt,rechargeTime} from './powercell.js'
// Forecast after the current owner sample. Orders are absolute, so a
// second delivery between looking and clicking can never increase demand.
export const ordinaryDraw = 3,
  highDraw = 12
export const oreTones = ['#f2b571', '#bccde9', '#66e5ff', '#d59aff']

export function remaining(goal, held, room, stock) {
  const need = goal ? Math.max(0, goal - held) : room
  return { need, reachable: Math.max(0, Math.min(need, room, stock)), short: need > room }
}

// A ship already operating receives charge once per tick before cutting.
// Other modules, changes of fitting and competitors are not predictions.
export function productionTrace(cycle, quantity, energy, high = cycle.high) {
  const lines = []
  let { base, peak, recharge = 5, carry = 0, wait = 0 } = cycle
  let ticks = 0,
    count = 0,
    fallback = 0,
    spent = 0,
    accelerated = 0
  if (!(base > 0 && peak >= base && recharge > 0 && Number.isSafeInteger(quantity) && quantity >= 0))
    return null
  const units=cycle.miners||1
  const normal=ordinaryDraw*units, boostedDraw=highDraw*units
  let fraction=cycle.fraction||0
  const rechargeFor = (time) => {
    if(cycle.miners) {
      const total=chargeAt(energy+fraction,recharge,time/5)
      energy=Math.floor(total)
      fraction=total-energy
      ticks+=time
      return
    }
    carry += time * recharge
    energy = Math.min(100, energy + Math.floor(carry / 5))
    carry %= 5
    ticks += time
  }
  while (count < quantity) {
    rechargeFor(Math.max(1, wait))
    if (energy < normal) rechargeFor(cycle.miners?Math.round(rechargeTime(energy+fraction,normal,recharge)*5):Math.ceil(((normal - energy) * 5 - carry) / recharge))
    const left = quantity - count
    if (high && left > base && energy < boostedDraw) {
      high = false
      fallback = lines.length + 1
    }
    const boosted = high && left > base
    const cost = boosted ? boostedDraw : normal
    const taken = Math.min(left, boosted ? peak : base)
    energy -= cost
    spent += cost
    if (boosted) accelerated++
    count += taken
    lines.push({ cost, taken, energy, ticks, count })
    wait = 5
  }
  return { energy, count, ticks, spent, accelerated, fallback, lines }
}

export function oreInputs(recipe) {
  return Object.entries(recipe.inputs)
    .filter(([i]) => Number(i) < 4)
    .map(([i, n]) => [+i, n])
}

export function ingredients(recipe, batches, have) {
  return Object.entries(recipe.inputs).map(([i, count]) => {
    const item = Number(i),
      held = have(item),
      goal = count * batches
    return { item, held, goal, missing: Math.max(0, goal - held) }
  })
}

export function readyRecipe(catalog, recipe, batches) {
  const r = catalog?.recipes?.[recipe]
  return (
    Number.isInteger(recipe) &&
    recipe >= 0 &&
    !!r &&
    r.kind === 'good' &&
    Number.isInteger(batches) &&
    batches >= 1 &&
    batches <= 25 &&
    oreInputs(r).length > 0
  )
}

// Maximal number of full input kits that will fit without selling, moving
// or consuming existing cargo. Reserved stock occupies real space and is
// never counted twice. A missing refined ingredient also needs a slot.
export function batchRoom(recipe, room, available, mineRoom) {
  const inputs = Object.entries(recipe.inputs).map(([i, n]) => [n, available(+i), mineRoom != null && +i < 4])
  let low = 0,
    high = 25
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    let required = 0, minerals = 0
    for (const [units, held, inBay] of inputs) {
      const missing = Math.max(0, units * mid - held)
      if (inBay) minerals += missing
      else required += missing
    }
    if (required <= room && minerals <= (mineRoom ?? 0)) low = mid
    else high = mid - 1
  }
  return low
}
