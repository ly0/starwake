import { Crust } from './crust.js'
import { surveyTile } from './reliefgrid.js'
let crust
self.onmessage = ({ data: { chart, centre, radius, cells, skirt, serial } }) => {
  if (chart) crust = new Crust(chart)
  const tile = surveyTile(crust, centre, radius, cells, skirt)
  self.postMessage({ serial, tile }, [tile.vertices.buffer, tile.axis.buffer, tile.depth.buffer])
}
