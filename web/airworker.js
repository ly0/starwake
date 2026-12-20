import { chartData, landAtlas, makeSurveyMap } from './terrainkit.js'
let world
self.onmessage = ({ data: m }) => {
  if (m.chart) world = chartData(m.chart)
  if (!m.width) return
  const raster = landAtlas(world, m.width)
  const pixels = makeSurveyMap(world, raster)
  self.postMessage({ atlas: raster, pixels }, [raster.out.buffer, pixels.buffer])
}
