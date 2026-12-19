// Every station faces the same pilot beacon. The line of flight is clear
// space, with service machinery cantilevered over it from different banks.
// Bearings in this drawing are in the transverse plane. Dimensions are metres.
import {
  china,
  brass,
  copper,
  clay,
  indigo,
  silver,
  teal,
  glacier,
  tide,
  ice,
  fire,
  day,
  white,
  amber,
} from './yardloft.js'
import { landingWorks } from './landingworks.js'

const jade = 0x63ffd9
const lime = 0x91e891
const honey = 0xf5ca72
// The bed aims along the long axis of the facility. Each pier has its
// own footing, height, span and head. Open sectors remain navigable.
export function buildQuay(yard, id, gauge) {
  const { bed, wall, fork, sail, crane, bridge, beacon, finish } = landingWorks(yard, gauge)
  switch (id) {
    case 3:
      // Glass canopies open obliquely, leaving a long diagonal slot.
      bed('garden', 0.31, 48, 1.03, teal, lime)
      sail(121, 410, 2470, 680, 1)
      sail(247, 2120, 1520, 1180, -1)
      beacon(10, 2780, 3)
      break
    case 4:
      bed('array', 0.68, 0, 1.12, indigo, ice)
      fork(30, 2840, 970, 1260, 520)
      fork(210, 1050, 1260, 1410, -370)
      crane(166, 640, 2140, -1)
      break
    case 6:
      bed('array', 0.31, 83, 1.09, brass, honey)
      sail(8, 3090, 2440, 1130, -1)
      sail(147, 2250, 2040, 820, -1)
      sail(234, 1240, 1320, 970, -1)
      break
    case 7:
      bed('rail', 0.46, 0, 1.57, brass, day)
      bridge(1, 3, 0.66, 0.05)
      bridge(-1, -3, 0.64, 0.08)
      wall(90, 3960, 4250, 1460, 510)
      fork(267, 630, 870, 1470, 309)
      break
    case 8:
      bed('garden', 0.41, 37, 1.11, glacier, ice)
      wall(61, 1360, 2640, 1340, -830)
      wall(152, 4150, 1640, 1750, -40)
      beacon(278, 1600, 4)
      break
    case 9:
      // One side of the rail yard is deliberately left open for tugs.
      bed('dry', 0.21, 0, 1.52, silver, ice)
      bridge(-1, 0, 0.77, 0.12)
      bridge(1, 0, 0.7, 0.16)
      fork(92, 1530, 1460, 1780, 0)
      crane(43, 299, 1580, -1)
      crane(124, 2120, 1190, 1)
      wall(-90, 5740, 3560, 910, 1110)
      break
    case 10:
      bed('foundry', 0.56, -37, 1.29, clay, fire)
      wall(218, 70, 2250, 2940, -470)
      wall(15, 2800, 1840, 1670, 482)
      wall(104, 4910, 3010, 2500, -730)
      bridge(1, -37, 0.53, 0.14)
      beacon(-25, 2020, 2)
      break
    case 11:
      bed('garden', 0.55, 22, 0.91, brass, honey)
      sail(88, 1010, 1470, 1310, 1)
      sail(284, 4600, 1140, 1170, -1)
      beacon(208, 3520, 1)
      break
    case 12:
      // A receiver spine opposed by two much lower navigation sticks.
      bed('array', 0.29, 58, 1.31, tide, ice)
      fork(92, 136, 1150, 2140, -510)
      bridge(-1, 58, 0.49, 0.28)
      beacon(219, 3940, 1)
      beacon(313, 5050, 2)
      break
    case 13:
      bed('array', 0.21, 14, 0.99, china, day)
      sail(113, 2140, 1980, 1470, 1)
      beacon(303, 1260, 3)
      break
    case 14:
      bed('rail', 0.78, 91, 1, silver, ice)
      fork(12, 1040, 870, 980, -180)
      wall(182, 5360, 1720, 870, 960)
      beacon(237, 4560, 2)
      break
    case 15:
      bed('foundry', 0.47, -17, 1.16, copper, fire)
      crane(10, 1570, 1350, 1)
      wall(112, 1850, 1430, 2080, -720)
      wall(284, 2560, 1540, 1740, 490)
      crane(191, 2800, 1270, 1)
      break
    case 16:
      bed('dry', 0.38, 0, 1.34, china, ice)
      fork(84, 620, 1220, 1440, -502)
      fork(271, 4350, 1700, 1240, 360)
      bridge(-1, 0, 0.75, 0.19)
      bridge(1, 0, 0.75, 0.19)
      break
    case 17:
      bed('array', 0.23, 0, 1.01, glacier, white)
      sail(38, 2130, 1650, 1610, 1)
      sail(161, 4180, 1990, 1710, 1)
      sail(281, 370, 1370, 1120, 1)
      break
    case 18:
      bed('foundry', 0.32, 23, 1.28, clay, fire)
      wall(78, 4900, 2800, 2660, 430)
      wall(270, 3910, 1740, 2340, 1320)
      crane(164, 680, 1590, 1)
      crane(211, 3260, 1390, -1)
      bridge(1, 23, 0.56, 0.22)
      break
    case 19:
      bed('foundry', 0.89, 0, 1.44, copper, amber)
      fork(179, 320, 1520, 1670, 130)
      wall(4, 330, 1840, 1820, 260)
      bridge(-1, 0, 0.48, 0.04)
      bridge(1, 0, 0.48, 0.04)
      break
    case 20:
      bed('dry', 0.46, 88, 1.41, silver, ice)
      // Successive pairs of ribs are cut away at different levels.
      fork(22, 3490, 1110, 1460, -190)
      fork(166, 1210, 1090, 1340, 440)
      fork(221, 4520, 1170, 1710, 390)
      crane(-32, 670, 1460, -1)
      break
    case 21:
      bed('dry', 0.94, -15, 1.38, china, amber)
      bridge(-1, -15, 0.54, 0.08)
      crane(140, 150, 1820, -1)
      crane(232, 1320, 1180, 1)
      crane(54, 3180, 890, -1)
      break
    case 22:
      bed('garden', 0.55, 73, 1.06, teal, jade)
      sail(165, 1430, 2310, 1120, 1)
      fork(326, 2070, 1060, 1240, 380)
      beacon(61, 1640, 4)
      break
    case 23:
      bed('rail', 0.3, 90, 1.6, brass, amber)
      bridge(1, 90, 0.71, 0.17)
      wall(247, 210, 2740, 3440, 651)
      wall(39, 4960, 3310, 1890, 1630)
      wall(149, 3280, 2370, 2180, -730)
      break
    case 24:
      bed('array', 0.2, -61, 0.95, brass, day)
      sail(194, 4270, 2100, 740, 1)
      crane(54, 3260, 1530, 1)
      fork(286, 90, 1310, 980, -510)
      break
    default:
      throw new RangeError('Unknown landing works ' + id)
  }
  finish()
}
