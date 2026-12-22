// NASA GSFC LOLA LDEM_80S_20MPP_ADJ.TIF, July 2023.
// Barker et al. (2023) Planet. Sci. J. 4, 183. doi:10.3847/PSJ/acf3e1.
// Grid doi:10.60903/gsfcpgda-lola-spole. Use the 5120 x 4096 window
// starting at column 12800, scanline 13312 in image order, float32 LE.
// Rescale uneven ground about a datum before packing signed sixteenths.
import { makeDistrict } from './district.mjs'

await makeDistrict({
  name: 'shackleton',
  getter: 'polarField',
  feature: 'lunar basin',
  credit: 'NASA GSFC LOLA, Barker et al. 2023 (doi:10.3847/PSJ/acf3e1)',
  sha: '76b9a75dfea5de0d16d263f96c6cac19d71e61e1b03d7095de33cc506b91cf00',
  cols: 5120,
  rows: 4096,
  east: 20,
  north: 20,
  centerX: 2778.5,
  centerY: 2214.5,
  spacing: 48,
  datum: -1180,
  heightScale: 0.5,
  grade: 24,
})
