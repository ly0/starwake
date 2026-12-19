// IDs are stable across catalogue, market and flight brief. Only standalone
// infrastructure has its own exterior. An upgrade shares its host's brief.
export const moonTower = (id) => id >= 5290 && id <= 5331
export const infrastructure = (id) =>
  moonTower(id) || id === 5069 || id === 5129 || (id >= 5346 && id <= 5349) || id === 6833 || id === 6834
export const commandCenter = (id) => id >= 6825 && id <= 6832
export const inFieldbook = (id) => (id >= 5000 && id <= 5062) || infrastructure(id) || commandCenter(id)
export const inhabited = (id) => moonTower(id) || id === 5069 || id === 5129 || id === 6833 || id === 6834 || id === 5349
// The word before the middle dot is also the assembly name in the parts list.
export const customsModule = (name) => name.startsWith('海关改造 · ')
