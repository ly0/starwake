import * as T from 'three'
import { tideCasting } from './portcast.js'
import { createVessel } from './traffic.js'

// Casts come from Blender with Z up and the optical axis looking down +X.
// Both the hangar and the flight renderer work with a ten-unit rigid hull.
// A broken frame keeps its own 3-D centre, independent of the cargo marker.
import { datum } from './loomaxes.js'
const lights = [0x7ee3ff, 0x78aeff, 0x57fac0, 0xffbf77]
export function seamHull(key, fixed = false, space = false) {
  const k = (key - 7615) % 4
  const dead = key > 7618
  const [scale, x] = datum[7615 + k],
    light = lights[k]
  const group = new T.Group(),
    pivot = new T.Group()
  group.add(pivot)
  const proxy = createVessel(k === 3 ? 'warden' : 'pirate')
  proxy.scale.setScalar(dead ? 0.88 : 8)
  group.add(proxy)
  const hue = new T.Color(dead ? 0xe78644 : light),
    lamp = hue.clone()
  const data = group.userData
  let still = false,
    empty = false,
    near = !space,
    closed = false,
    focus,
    horizon
  function select() {
    const active = near && focus?.loaded ? focus : horizon?.loaded ? horizon : focus?.loaded ? focus : null
    if (focus) focus.frame.visible = active === focus
    if (horizon) horizon.frame.visible = active === horizon
    proxy.visible = !active
    data.cast = active?.id
  }
  function load(id) {
    const frame = new T.Group()
    frame.rotation.x = -Math.PI / 2
    frame.scale.setScalar(dead ? 0.337 : scale)
    frame.position.x = dead ? 0 : -x * scale
    frame.visible = false
    pivot.add(frame)
    const cast = tideCasting(id, frame, proxy, hue)
    const layer = { id, cast, frame }
    layer.ready = cast.ready.then((ok) => {
      if (closed) return false
      layer.loaded = ok
      select()
      return ok
    })
    return layer
  }

  data.setFit = () => {}
  data.detailed = () => data.cast === key
  data.inspect = () => {
    if (closed) return data.detail
    if (!focus) focus = load(key)
    if (!near) {
      near = true
      select()
    }
    return focus.ready
  }
  data.standOff = () => {
    if (space && near) {
      near = false
      select()
    }
  }
  data.detail = space ? (horizon = load(key + 8)).ready : data.inspect()
  data.read = (e, quiet, tracked = false) => {
    still = quiet
    empty = dead && !(e.livery & 1)
    if (dead && space) {
      if (tracked || (!quiet && e.distance < (near ? 3.75 : 3.1))) data.inspect()
      else data.standOff()
    }
  }
  data.animate = (t, thrust = 0) => {
    const time = still || fixed ? 0 : t
    if (dead) pivot.rotation.set(time * 0.023 + 0.17 * k, time * 0.026, 0.37 + time * 0.041)
    const flow = 0.75 + Math.max(0, thrust) * 0.72 + 0.13 * Math.sin(time * 3 + k)
    lamp.copy(hue).multiplyScalar(dead ? (empty ? 0.22 : 0.91) : flow)
    if (horizon?.frame.visible) horizon.cast.frame(time, lamp)
    if (focus?.frame.visible) focus.cast.frame(time, lamp)
  }
  data.release = () => {
    closed = true
    horizon?.cast.dispose()
    focus?.cast.dispose()
  }
  return group
}
