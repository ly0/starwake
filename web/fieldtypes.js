// IDs are stable across catalogue, market and flight brief. Only standalone
// infrastructure has its own exterior. An upgrade shares its host's brief.
export const moonTower = (id) => id >= 5290 && id <= 5331
export const infrastructure = (id) =>
  moonTower(id) || id === 5069 || id === 5129 || (id >= 5346 && id <= 5349) || id === 6833 || id === 6834
export const commandCenter = (id) => id >= 6825 && id <= 6832
export const inFieldbook = (id) => (id >= 5000 && id <= 5062) || infrastructure(id) || commandCenter(id)
export const inhabited = (id) => moonTower(id) || id === 5069 || id === 5129 || id === 6833 || id === 6834 || id === 5349
// Match the enclosing hull used by stead.rim(). The radar signature
// in stats.radius can be orders of magnitude smaller than the hull.
export function fieldRim(id, towerRim) {
  if (id >= 5000 && id <= 5062) return 50
  if (moonTower(id) && towerRim > 0) return towerRim
  return ({ 5129: 45000, 5346: 11000, 5347: 7000, 5348: 25000, 5349: 7000 })[id] || 650
}
// The word before the middle dot is also the assembly name in the parts list.
export const customsModule = (name) => name.startsWith('海关改造 · ')
