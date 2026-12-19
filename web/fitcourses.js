// The training window must forecast the *whole* simulated fit. Having a
// module's entry skill does not imply that the ship can bring it online.
import { off, unpack } from './fitdata.js'
import { inspectFit } from './fitphysics.js'
import { queuedRanks, planLevels, books } from './education.js'

const [integration, processor, grid, extension, efficiency, advanced] = [9, 14, 15, 16, 18, 19]

export function accessGoals(s, plan) {
  const entries = new Map()
  for (const n of plan.slots) {
    if (!n || off(n)) continue
    const req = s.catalog.hardware[n].requires
    if (req) entries.set(req[0], Math.max(entries.get(req[0]) || 0, req[1]))
  }
  return Array.from(entries, ([skill, rank]) => ({ skill, rank }))
}
function after(ranks, jobs) {
  const result = ranks.slice()
  for (const j of jobs) result[j.i] = j.rank
  return result
}
export function projection(s, code, jobs) {
  const plan = unpack(s, code)
  if (!plan) return
  return inspectFit(s, plan, after(queuedRanks(s), jobs))
}

// Check the first queued level that will make the *actual* fit valid.
// Adding levels cannot reduce the grid or CPU available to a given hull.
export function fitReadiness(s, plan) {
  const c = s.brief.career,
    queue = c.study || []
  const blockers = inspectFit(
    s,
    plan,
    c.ranks.map(() => 5),
  ).issues
  if (blockers.length) return { blocked: blockers[0].text }
  if (!queue.length || inspectFit(s, plan, queuedRanks(s)).issues.length) return {}
  const rank = c.ranks.slice()
  for (const job of queue) {
    rank[job.skill] = job.rank
    if (!inspectFit(s, plan, rank).issues.length) return { job }
  }
  return {}
}

// Rank interactions are sampled through the same fitting calculator used
// by the real ship preview. Output depends on CPU Management, Integration
// and Grid Management. Demand varies with shield and emitter upgrades.
// 36 evaluations cover the six independent one- or two-variable curves.
function curves(s, plan, floor) {
  const table = []
  for (let a = 0; a <= 5; a++) {
    const row = []
    for (let b = 0; b <= 5; b++) {
      const rank = floor.slice()
      rank[integration] = rank[extension] = rank[processor] = a
      rank[grid] = rank[advanced] = rank[efficiency] = b
      const { cpu, usedCPU, pg, usedPG } = inspectFit(s, plan, rank)
      row.push({ cpu, usedCPU, pg, usedPG })
    }
    table.push(row)
  }
  return table
}

export function qualificationPaths(s, plan) {
  const queued = queuedRanks(s)
  const required = accessGoals(s, plan)
  const base = planLevels(s, required)
  const floor = after(queued, base.jobs)
  const needs = inspectFit(s, plan, floor)
  if (!needs.issues.length) return base.jobs.length ? [required] : []
  if (
    inspectFit(
      s,
      plan,
      floor.map(() => 5),
    ).issues.length
  )
    return []

  const cost = new Map()
  const price = (i) => {
    if (!cost.has(i)) {
      const a = books(s, i)
      cost.set(i, a.nearby ? 0 : a.direct)
    }
    return cost.get(i)
  }
  const constraints = curves(s, plan, floor)
  let quick, budget
  const [prerequisite, level] = s.catalog.skills[advanced].prerequisites[0]
  if (prerequisite !== efficiency) return []
  // For each demand, keep the minimum rank that satisfies the output.
  // Greater ranks of those two skills cost more time and cannot reduce
  // the number of books. Re-expand shared prerequisites before scoring.
  for (let e = floor[efficiency]; e <= 5; e++) {
    let cpu = floor[processor]
    while (cpu <= 5 && constraints[cpu][e].cpu < constraints[cpu][e].usedCPU) cpu++
    if (cpu > 5) continue
    for (let a = floor[advanced]; a <= 5; a++) {
      if (a > floor[advanced] && e < level) continue
      for (let x = floor[extension]; x <= 5; x++) {
        const used = constraints[x][a].usedPG
        for (let n = floor[integration]; n <= 5; n++) {
          let pg = floor[grid]
          while (pg <= 5 && constraints[n][pg].pg < used) pg++
          if (pg > 5) continue
          const choice = new Map(required.map((g) => [g.skill, g.rank]))
          const add = (i, value) => {
            if (value > floor[i]) choice.set(i, value)
          }
          add(processor, cpu)
          if (a === floor[advanced] || e > level) add(efficiency, e)
          add(advanced, a)
          add(extension, x)
          add(integration, n)
          add(grid, pg)
          const goals = Array.from(choice, ([skill, rank]) => ({ skill, rank }))
          const { total, lacks, jobs } = planLevels(s, goals)
          const bill = lacks.reduce((sum, i) => sum + price(i), 0)
          const faster = !quick || total < quick.total || (total === quick.total && bill < quick.bill)
          const cheaper = !budget || bill < budget.bill || (bill === budget.bill && total < budget.total)
          if (!faster && !cheaper) continue
          if (inspectFit(s, plan, after(queued, jobs)).issues.length) continue
          const next = { goals, total, bill }
          if (faster) quick = next
          if (cheaper) budget = next
        }
      }
    }
  }
  if (!quick) return []
  return quick === budget ? [quick.goals] : [quick.goals, budget.goals]
}
