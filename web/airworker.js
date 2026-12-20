import {
  chartData,
  terrainGrid,
  terrainPatch,
  terrainProps,
  landAtlas,
  makeSurveyMap,
  contactField,
} from './terrainkit.js'
let world, grid
self.onmessage = ({ data: m }) => {
  if (m.chart) world = chartData(m.chart)
  if (m.width) {
    const raster = landAtlas(world, m.width)
    const pixels = makeSurveyMap(world, raster)
    self.postMessage({ atlas: raster, pixels }, [raster.out.buffer, pixels.buffer])
  } else if (m.at) {
    if (!grid) grid = terrainGrid(m.half, m.levels)
    const patch = terrainPatch(world, m.at, m.spacing, grid)
    if (m.props) patch.props = terrainProps(world, m.at, m.props, patch, grid)
    if (patch.props) patch.shade = contactField(world, m.at, patch.props)
    const arrays = [patch.place, patch.normals, patch.data, patch.sea, patch.props, patch.shade]
      .filter(Boolean)
      .map((a) => a.buffer)
    self.postMessage({ patch }, arrays)
  }
}
