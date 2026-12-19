// SP is a readout of the server's completed levels and earned training
// time. No client prediction is used to authorize a module or debit a book.
// Existing courses keep their accelerated Starwake durations.
export function threshold(skill, level) {
  if (level <= 0) return 0
  return Math.round(250 * (skill.trainingFactor || 1) * Math.pow(32, (Math.min(level, 5) - 1) / 2))
}
export function ledger(s, i, now = s.now?.() || s.brief.time) {
  const c = s.brief.career,
    skill = s.catalog.skills[i],
    level = c.ranks[i],
    b = c.books,
    first = c.study?.[0]
  const active = first?.skill === i && first.rank === level + 1
  const paused = b?.paused || 0
  const base = threshold(skill, level),
    next = threshold(skill, level + 1)
  const stored = b?.progress?.[i] || 0
  const span = level >= 5 ? 0 : active ? first.end - first.start + stored : skill.seconds * (level + 1) ** 2
  const elapsed = stored + (active ? Math.max(0, (paused || now) - first.start) : 0)
  // Committing a level always waits for a new authoritative brief.
  const portion = span ? Math.min(Math.max(0, elapsed / span), 1) : 0
  const score = span ? base + Math.min(next - base - 1, Math.floor((next - base) * portion)) : base
  return {
    score,
    base,
    next,
    partial: span > 0 && elapsed > 0,
    active,
    paused: active && paused > 0,
    level,
    portion,
    span,
  }
}
export const totalPoints = (s, now) => s.catalog.skills.reduce((a, _, i) => a + ledger(s, i, now).score, 0)
