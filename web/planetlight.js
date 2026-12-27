// Keep flight and its terrain workers alive during a graphics switch.
// A device request can finish after the player has left the planet.
export function planetLight(renderer, c, initial, surface) {
  let current,
    active,
    generation = 0,
    reason,
    disposed = false,
    since,
    visible = false
  const fail = (key, why) => {
    if (key !== generation || disposed) return
    generation++
    active = null
    reason = why
    visible = false
  }
  async function select(mode) {
    if (current === mode || disposed) return
    current = mode
    if (mode === 'compat' || !c.solid) {
      generation++
      active?.dispose()
      active = null
      visible = false
      reason = c.solid ? 'compat' : 'remote'
      return
    }
    // Both WebGPU modes share the device, even while it is starting.
    if (active || reason === 'warming') return
    const key = ++generation
    reason = 'warming'
    if (!isSecureContext) return fail(key, 'address')
    if (!navigator.gpu) return fail(key, 'unavailable')
    try {
      const { uplight } = await import('./uplight.js')
      if (key !== generation) return
      const next = await uplight(renderer, c, () => fail(key, 'lost'), surface)
      if (key !== generation) {
        next?.dispose()
        return
      }
      if (!next) return fail(key, 'unavailable')
      active = next
      reason = 'ready'
      since = undefined
    } catch (e) {
      console.warn('Planet lighting unavailable', e.message)
      fail(key, 'unavailable')
    }
  }
  if (surface) {
    // The same sheet material covers all rings. One copy before water
    // and one after it leave later transparent effects in the foreground.
    surface.material.onBeforeRender = () => {
      if (active?.bed()) surface.material.depthWrite = true
    }
    surface.last.onAfterRender = () => active?.sheet()
  }
  select(initial)
  return {
    weight(mode, h, t) {
      if (mode !== current) select(mode)
      if (!active) return 0
      since ??= t
      const u = Math.min(1, Math.max(0, (t - since) * 2))
      const weight = u * u * (3 - 2 * u) * (1 - Math.min(1, Math.max(0, (h - 11000) / 20000)))
      active.begin(h, weight, current === 'high')
      if (surface && active) surface.last.renderOrder = 3.125
      return active ? weight : 0
    },
    clouds(cam, uniforms) {
      active?.clouds(cam, uniforms)
    },
    present(cam, uniforms, at, h, t, weight, light) {
      if (surface) {
        surface.material.depthWrite = false
        surface.last.renderOrder = 3
      }
      if (active) visible = active.render(cam, uniforms, at, h, t, weight, light)
    },
    state() {
      return active ? (visible ? (current === 'high' ? 'high' : 'balanced') : 'standby') : reason
    },
    dispose() {
      disposed = true
      generation++
      active?.dispose()
      active = null
    },
  }
}
