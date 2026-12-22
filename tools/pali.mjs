// CIRES, University of Colorado Boulder (2014), CUDEM 1/9 arc-second
// mosaic, NOAA NCEI, doi:10.25921/ds9v-ky35. Accessed 2026-12-22.
// Use the upper-left 7680 x 7680 posts of ncei19_n22x25_w159x75_2021v1.tif
// in scanline order (little-endian float32 LMSL metres). Source file SHA256
// 1c73d38004fa26eeba80b0a9e1bdd317b097eb007cebe53bcf76f39149e0bcec.
// The input includes both sides of the tide line in a single height datum.
import { makeDistrict } from './district.mjs'
await makeDistrict({
  name: 'pali',
  getter: 'coastField',
  feature: 'coastal escarpments and perched valleys',
  credit: 'CIRES, University of Colorado Boulder (2014), NOAA NCEI CUDEM Hawaii (doi:10.25921/ds9v-ky35)',
  sha: 'ccdddf752de34bae6f3716bbb655ca1af40144c062ea9841cf8d6336770e5a25',
  cols: 7680,
  rows: 7680,
  east: 3.184,
  north: 3.418,
  centerX: 4027.5,
  centerY: 2432.5,
  spacing: 14.625,
  datum: 0,
  heightScale: 0.924,
  grade: 14,
})
