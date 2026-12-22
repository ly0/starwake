// USGS 3DEP n47w122, 1/3 arc second, August 2025. Window at
// (512,0), north first, 4096 by 3072 little-endian float32 metres.
import { makeDistrict } from './district.mjs'

await makeDistrict({
  name: 'icefall',
  getter: 'iceField',
  feature: 'glacier',
  sha: '78980d077a5422b5304e83f8d4b9220db642ee14558153f85c13b774cbfe671c',
  cols: 4096,
  rows: 3072,
  east: 7.056,
  north: 10.294,
  spacing: 27.25,
  datum: 2400,
  grade: 28.5,
})
