// Livery records the exact family and grade. The three legacy variants
// only select an optical pass, never a cargo or market index.
export const moonType = (e) =>
  e?.kind === 'asteroid' && e.livery >= 10 && e.livery < 70 ? 7195 + e.livery - 10 : 0
export const moonChip = (k) => k - ((k - 7195) % 3)
export const moonGrade = (k) => 4 << Math.floor((k - 7195) / 12)
export const moonColor = (k) =>
  ['#89dbef', '#83ebc4', '#edbc82', '#d798ff', '#ffa59f'][Math.floor((k - 7195) / 12)]
export const oreCaption = (s, k) =>
  s.products?.articles[k - 5000]?.name || s.entities?.find((e) => moonType(e) === k)?.name || '卫星矿物'
export function oreCounts(s, e) {
  const k = moonType(e)
  if (!k) return s.self.crystal
  const a = s.self.selene
  const row = a?.ore?.find(([id]) => id === k)
  return row ? { held: row[1], room: a.room, target: e.id } : null
}
export const moonIcon = (k) => '<img class="goods" alt="卫星矿物" src="/art/mill/' + moonChip(k) + '.webp">'
