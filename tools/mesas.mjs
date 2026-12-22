// Derive an independent shelf from the public-domain USGS 3DEP
// 1/3 arc second tile n39w110 (July 2026). Use the 3072x2560 window
// at (0,6144), north edge first, little-endian float metres.
import { makeDistrict } from './district.mjs'

await makeDistrict({
  name: 'mesas',
  getter: 'mesaField',
  feature: 'canyon',
  sha: 'b802f012c547b814080f813645f8b7f7654ed0bfb37a16e58b46ac39c3f31ad6',
  cols: 3072,
  rows: 2560,
  east: 8.1,
  north: 10.3,
  spacing: 23.5,
  datum: 1180,
  grade: 18,
})
