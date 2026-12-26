// Reuse the persistent LOD. Far and near use the same primary shell.
import { outcrop } from './outcrop.js'
export function flowForms(c, detail, coast) {
  if (!c.channels) return null
  return Array.from({ length: c.spring?.blocks?.length ? 6 : 4 }, (_, i) => {
    const g = outcrop(c, 0, 2, 4 + i, detail?.models, coast?.models)
    const p = g.attributes.position.array
    g.dispose()
    return p
  })
}

export async function streamPrint(c, detail, coast) {
  if (!c.channels) return null
  const shells = flowForms(c, detail, coast)
  let worker
  try {
    worker = new Worker(new URL('./rapidworker.js', import.meta.url), { type: 'module' })
    const result = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data)
      worker.onerror = (e) => {
        e.preventDefault()
        reject(e)
      }
      worker.onmessageerror = reject
      worker.postMessage({ chart: c.chart, shells })
    })
    return result
  } catch {
    const { streamImage } = await import('./rockflow.js')
    return streamImage(c, shells)
  } finally {
    worker?.terminate()
  }
}

export function uploadCurrent(device, record) {
  const { width, height, pixels } = record ?? { width: 1, height: 1, pixels: new Uint8Array([0, 128, 0, 0]) }
  const image = device.createTexture({
    label: 'Boulder deflection, jets and lee eddies',
    size: [width, height],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  device.queue.writeTexture({ texture: image }, pixels, { bytesPerRow: width * 4 }, [width, height])
  return image.createView()
}
