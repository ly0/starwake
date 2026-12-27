import { projection, mapGlobe, mapLocal } from './planisphere.js'
import { groundPlate, coverage } from './mapframe.js'
import { chartGlass } from './chartglass.js'
import { offsetPoint, smooth, rangeBearing, entryFix } from './geodesy.js'

// A software path for machines where Chrome cannot allocate a second
// context. The globe is always computed at the requested centre. Local
// plates rotate by their geographic east, including across a meridian.
function sheetCanvas(page) {
  if (page.canvas) return page.canvas
  const canvas = document.createElement('canvas')
  canvas.width = page.width
  canvas.height = page.height
  canvas.getContext('2d').putImageData(new ImageData(page.pixels, page.width, page.height), 0, 0)
  return (page.canvas = canvas)
}
function software(ctx, view, chart, source, previous, current, alpha, drag) {
  const { width: w, height: h, point, mode, zoom } = view
  if (mode !== 'local') {
    if (!source) return
    const k = Math.min(1, Math.sqrt((drag ? 80000 : 480000) / (w * h)))
    const dim = { width: Math.round(w * k), height: Math.round(h * k), point, mode, zoom }
    const key = [...point, w, h, mode, zoom, k].join()
    if (key !== source.key) {
      const map = { ...source, xs: source.width, ys: source.height }
      source.projected = sheetCanvas({ ...dim, pixels: mapGlobe(chart, map, dim) })
      source.key = key
    }
    ctx.drawImage(source.projected, 0, 0, w, h)
    return
  }
  const place = (item, opacity) => {
    if (!item || !Number.isFinite(coverage(view, item))) return
    const [x, y] = view.place(item.point)
    const [u, v] = view.place(offsetPoint(item.point, 5, 0, chart.radius))
    const ratio = item.step / view.metres
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(v - y, u - x))
    ctx.scale(ratio, ratio)
    ctx.drawImage(sheetCanvas(item), -item.width / 2, -item.height / 2)
    ctx.restore()
  }
  place(previous, 1)
  place(current, previous ? alpha : 1)
}

// Retained for one flight only. Worker replies carry the centre, physical
// extent and pixel density they were requested with. Never stretch a late
// reply over a new viewport. A distant preview never needs to wait for
// the full resolution survey of a previous view.
export function chartCache(c, renderer = chartGlass) {
  let source,
    active,
    closed = false,
    failed = false,
    glass
  const survey = {},
    preview = {}
  const plates = [],
    ports = []
  let nextPort = 0
  let previous,
    current,
    started,
    clock = 0
  let lastPrime
  // Changes in motion and power do not invalidate the building footprint.
  const roofStamp = () => (c.chart.ports?.built ?? 7) |
    (c.chart.ports?.mills || []).reduce((bits, m, i) => m ? bits | (8 << i) : bits, 0)
  let activePads = roofStamp()
  // A worker owns a structured clone of the chart. Retire readings and
  // in-flight replies together when the surface gains an installation.
  function syncPads() {
    const next = roofStamp()
    if (activePads === next || closed) return
    activePads = next
    for (const lane of [survey,preview]) {
      lane.worker?.terminate()
      lane.worker = lane.busy = null
    }
    for (const page of [...plates,...ports]) forget(page)
    previous = current = lastPrime = null
    ports.length = plates.length = nextPort = 0
  }
  function forget(page) {
    if (page) glass?.forget(page)
  }
  function receive(page) {
    if (closed) return
    page.used = ++clock
    if (page.port != null) ports[page.port] = page
    else plates.push(page)
    // Bound the store even if the pilot visits all three continents or
    // moves repeatedly between very different zoom levels.
    if (plates.length > 5) {
      const old = plates.filter((q) => q !== current && q !== previous).sort((a, b) => a.used - b.used)[0]
      plates.splice(plates.indexOf(old), 1)
      forget(old)
    }
    active?.()
  }
  function request(dim) {
    const lane = dim.coarse ? preview : survey
    if (closed || lane.busy) return
    if (!failed && typeof Worker !== 'undefined') {
      if (!lane.worker) {
        const worker = (lane.worker = new Worker(new URL('./chartworker.js', import.meta.url), {
          type: 'module',
        }))
        worker.onmessage = ({ data }) => {
          if (worker !== lane.worker || closed) return
          lane.busy = null
          receive({ ...data.dim, pixels: data.pixels })
        }
        worker.onerror = () => {
          if (worker !== lane.worker || closed) return
          failed = true
          worker.terminate()
          lane.busy = lane.worker = null
          active?.()
        }
        worker.postMessage({ chart: c.chart })
      }
      lane.busy = dim
      lane.worker.postMessage({ dim })
      return
    }
    receive({ ...dim, pixels: mapLocal(c, dim) })
  }
  function best(view, target) {
    let pick,
      cost = Infinity
    for (const page of [...plates, ...ports]) {
      if (!page) continue
      const reach = coverage(view, page)
      const error = Math.abs(Math.log2(page.step / target.step))
      const score =
        error +
        (page.coarse ? 2 : 0) +
        Math.max(0, reach - 0.72) * 2 +
        Math.max(0, reach - 0.89) * 28 +
        (reach > 0.94 ? 10 : 0)
      if (score < cost) {
        cost = score
        pick = { page, reach, error }
      }
    }
    return pick
  }
  function plan(view, dpr, drag, now) {
    const target = groundPlate(view, failed ? 0.43 : dpr)
    const hit = best(view, target)
    if (!hit || hit.reach > 0.94) {
      request(groundPlate(view, dpr, true))
    } else if (!drag && (hit.page.coarse || hit.reach > 0.79 || hit.error > 0.41)) {
      request(target)
    }
    if (hit && current !== hit.page) {
      previous = current && coverage(view, current) < 1.5 ? current : null
      current = hit.page
      current.used = ++clock
      started = now
    }
  }
  function draw(ctx, view, dpr, drag) {
    syncPads()
    if (closed) return
    const now = performance.now()
    const local = view.mode === 'local'
    if (local) plan(view, dpr, drag, now)
    let fade = 1
    if (previous && local) {
      fade = smooth((now - started) / 220)
      if (fade >= 1) previous = null
      else active?.()
    }
    if (glass === undefined) glass = renderer(c.chart) || null
    const a = local ? previous : undefined,
      b = local ? current : undefined
    if (glass?.draw(ctx, view, source, a, b, fade)) return
    if (!local && source?.reserve?.(ctx, view, drag)) return
    software(ctx, view, c.chart, source, a, b, fade, drag)
  }
  return {
    draw,
    sampling: () => current?.step,
    open(redraw) {
      active = redraw
      return () => {
        if (active === redraw) active = null
      }
    },
    source(pixels, width, height, reserve) {
      if (closed) return
      forget(source)
      source = { pixels, width, height, reserve }
      active?.()
    },
    // A landing pass normally has several seconds before the pilot needs
    // the local chart. Sample once near the final approach in a worker.
    prime(state) {
      syncPads()
      if (closed || active || !c.solid || failed || typeof Worker === 'undefined') return
      // Keep a wider, inexpensive preview for each published landing
      // field. Launch at most one per state update, outside map gestures.
      if (!preview.busy && nextPort < c.chart.sites.length) {
        const at = c.chart.sites[nextPort].at
        const port = projection('local', 820, 560, at, c.R)
        request({ ...groundPlate(port, 1, true), port: nextPort++ })
      }
      if (survey.busy || state.height > 21000) return
      const dest = state.phase === 'entry' ? entryFix(state) : state.at
      if (!dest || (lastPrime && rangeBearing(lastPrime, dest, c.R).range < 3100)) return
      if (!['air', 'ground', 'entry', 'settle'].includes(state.phase)) return
      const view = projection('local', 820, 560, dest, c.R)
      lastPrime = dest.slice()
      const target = groundPlate(view, 1)
      const hit = best(view, target)
      if (!hit || hit.page.coarse || hit.reach > 0.86 || hit.error > 0.41) request(target)
    },
    dispose() {
      closed = true
      for (const lane of [survey, preview]) {
        lane.worker?.terminate()
        lane.worker = lane.busy = null
      }
      glass?.dispose()
      active = source = previous = current = glass = null
      ports.length = plates.length = 0
    },
  }
}
