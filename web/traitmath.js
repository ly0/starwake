// Server board ranks are authoritative. Outside the board (fitting room)
// recover learned specialty levels from the pilot's persisted study points.
// A paper queue, or a level-V comparison, never mutates a pilot.
export const traitsOf = (s,h) => s.products?.systems?.traits?.[h] || []
export const coreBonuses = (s,h) => s.products?.systems?.stability?.[h] || []
export function nativeStrength(s,h,rank) {
  return coreBonuses(s,h).reduce((sum,[id,points])=>sum+points*(id?(rank(id)||0):1),0)
}
export function specialty(s, id, plan) {
  if (plan === true || plan === 'all') return 5
  const subject = s.products?.courses?.[id]
  if (!subject) return 0
  const study = s.brief?.career?.institute
  if (!study) return subject.initial || 0
  const points = study.points?.[id] || 0
  let n = 0
  while (n < 5 && points >= 120 * Math.ceil(250 * subject.factor * 2 ** (2.5 * n))) n++
  if (plan === 'queue') {
    for (const [k,lvl] of study.queue || []) if (k === id) n = Math.max(n,lvl)
  }
  return n
}
export function factorOf(s,h,stat,ranks) {
  let x=1
  for (const t of traitsOf(s,h)) {
    if (t.stat !== stat) continue
    const rank=t.course ? (typeof ranks==='function' ? ranks(t.course) : ranks?.[t.course] || 0) : 1
    x *= 1 + .01 * t.percent * rank
  }
  return x
}
