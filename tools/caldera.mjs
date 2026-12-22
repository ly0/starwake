// USGS 3DEP n20w156 1/3 arc second. Extract a 2304 x 2304 window
// at (6624,5184), north first, little-endian float32 elevations.
import { makeDistrict } from './district.mjs'

await makeDistrict({
  name: 'caldera',
  getter: 'craterField',
  feature: 'volcano',
  sha: '8ab4797444a0b98ed7b9365f772d7c21470727353f9d5abc0eb7758e0af87c34',
  cols: 2304,
  rows: 2304,
  east: 9.725,
  north: 10.255,
  spacing: 20,
  datum: 1120,
  grade: 14,
})
