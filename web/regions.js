// Region order follows the server catalog. Colour temperatures, dust
// clouds and inclinations identify a route even with the HUD hidden.
const regions = [
  // sky, world, star light, bounce, atmospheric limb, ring density
  ['vela', 0, 0xffdbaf, 0x9edcff, 0x3b99ff, 0],
  ['orchid', 1, 0xffcff9, 0xabb4ff, 0xba91ff, 0.94],
  ['aurora', 3, 0xbcf3ff, 0x6c87ff, 0x86ebff, 0.14],
  ['atoll', 0, 0xbaffef, 0x6cdbef, 0x62eddd, 0.68],
  ['cirrus', 1, 0xffc2ab, 0xdabfff, 0xffbe86, 0.98],
  ['afterlight', 2, 0xffb58a, 0xc7a3ff, 0xff8134, 0.26],
  ['spire', 1, 0x9ec3ff, 0xd98dff, 0x7f78ff, 0.95],
  ['nocturne', 2, 0xffad6f, 0x76bcff, 0xff6624, 0.38],
  ['equinox', 0, 0xaddaff, 0xd2cfff, 0xa4adff, 0.84],
  ['goldrush', 1, 0xffc388, 0xffdaad, 0xffbd5b, 0.9],
  ['sidereal', 3, 0xbcfff5, 0x79e8ff, 0x63dfff, 0.2],
  ['winterfire', 2, 0xffc5ab, 0x70d7ff, 0xff9d54, 0.1],
  ['serica', 0, 0xccffd9, 0x8b9bff, 0x79ffce, 0.25],
  ['leeway', 1, 0xffdfab, 0xa6d9df, 0xead987, 0.97],
  ['crescent', 3, 0xbcd2ff, 0x87eaff, 0x75aeff, 0.32],
  ['umbra', 2, 0xffaf88, 0x99cdff, 0xff7447, 0.06],
]
export const worlds = [
  { name: '海洋行星', map: 'pelagos', air: 1, orbital: '海洋平台' },
  { name: '气态巨行星', map: 'zephyr', air: 0.74, orbital: '浮空平台' },
  { name: '熔岩行星', map: 'caldera', air: 0.46, orbital: '地热平台' },
  { name: '冰封行星', map: 'rime', air: 0.66, orbital: '冰原平台' },
  { name: '岩质行星', map: 'regolith', air: 0.025, orbital: '月面巡天台' },
  { name: '荒漠行星', map: 'mesa', air: 0.49, orbital: '荒原巡天台' },
  { name: '氨云巨行星', map: 'ammonia', air: 0.83, orbital: '深云巡天台' },
  { name: '绿洲行星', map: 'verdant', air: 0.95, orbital: '观测平台' },
]
function noise(i) {
  let n = Math.imul(i ^ (i >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function environment(id) {
  const group = id % 16
  const [sky, pick, light, bounce, halo, density] = regions[group]
  const globe = (pick + Math.floor(id / 64)) % 4
  const a = noise(id * 713),
    b = noise(id * 457),
    c = noise(id * 1379)
  const radius = id === 0 ? 0.335 : 0.205 + 0.164 * b + (globe === 1 ? 0.072 : 0)
  const ring = globe === 1 ? Math.max(0.7, density) : density
  // Some ports approach from the opposite limb, leaving the inhabited
  // disk against open space. This follows the server's regional berth plan.
  const left = [1, 3, 5, 7, 9, 12, 14].includes(group)
  const low = [4, 8, 11, 15].includes(group)
  return {
    id,
    group,
    sky,
    globe,
    world: worlds[globe],
    light,
    bounce,
    halo,
    ring,
    radius,
    pitch: id === 0 ? 0.42 : (a - 0.5) * 1.1,
    horizontal: id === 0 ? -0.243 : left ? -1.63 + (c - 0.5) * 0.73 : -0.23 + (c - 0.55) * 0.29,
    vertical:
      id === 0 ? 0.175 : low ? -0.326 + 0.19 * a : left ? 0.223 + 0.254 * a : 0.025 + a * 0.261,
    column: id === 0 ? 0.46 : 0.71 + (b - 0.5) * 0.54,
    binary: group === 15 || group === 8 || group === 5 || c > 0.84,
    moon: id === 0 ? 0.035 : 0.018 + 0.042 * c,
    eclipse: group === 7,
  }
}

// Navigation identifiers follow the published registry order. The color
// accents are chart inks, the sky itself always uses the original plates.
export const scenery = regions.map(([sky], id) => ({
  sky,
  color: [
    '#ffc387',
    '#ee95fa',
    '#82d9ff',
    '#86efcb',
    '#ffc2c4',
    '#ff8164',
    '#91acff',
    '#bb819a',
    '#adadff',
    '#ffcd60',
    '#73efff',
    '#ff858e',
    '#9fe9aa',
    '#eddbb3',
    '#69d9ed',
    '#db99ba',
  ][id],
}))
