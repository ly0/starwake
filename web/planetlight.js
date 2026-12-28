// Queue completion is only a pacing hint. Never wait on the GPU in the
// animation callback. Keep a separate window for each lighting device.
export function groundFrames(gpu) {
  const pending = new Set()
  let tracking = true
  let until = -Infinity
  let outstanding = 0
  function blocked(t, moving = false) {
    // Stay responsive if callbacks are delayed, including after tab suspension.
    for (const ticket of pending) {
      if (t - ticket.t < 0.1 && t >= ticket.t) break
      pending.delete(ticket)
    }
    if (!pending.size) return false
    const age = t - pending.values().next().value.t
    const overdue = 0.056
    // The berth is stationary during a tour, but the camera is not.
    // Keep two frames in flight at 60 Hz. Allow a third at faster
    // refresh rates only while the oldest is under half the age limit.
    // Once a late frame clears, let the camera catch up immediately.
    if (moving) return age >= overdue || pending.size >= (age < overdue / 2 ? 3 : 2)
    if (age >= overdue) {
      until = t + 0.13
      return true
    }
    return pending.size >= 3 || t < until
  }
  function sent(t) {
    // An expired ticket can still have a live callback. Bound that count
    // independently in case queue notifications stop arriving altogether.
    if (!tracking || outstanding >= 6) return
    const ticket = { t }
    pending.add(ticket)
    outstanding++
    function done() {
      pending.delete(ticket)
      outstanding--
    }
    function stop() {
      tracking = false
      pending.clear()
    }
    try {
      gpu.submitted().then(done, stop)
    } catch {
      stop()
    }
  }
  return { blocked, sent }
}

// Keep flight and its terrain workers alive during a graphics switch.
// A device request can finish after the player has left the planet.
export function planetLight(renderer, c, initial, surface) {
  let current,
    active,
    frames,
    generation = 0,
    reason,
    disposed = false,
    since,
    visible = false
  const fail = (key, why) => {
    if (key !== generation || disposed) return
    generation++
    active = frames = null
    reason = why
    visible = false
  }
  async function select(mode) {
    if (current === mode || disposed) return
    current = mode
    if (mode === 'compat' || !c.solid) {
      generation++
      active?.dispose()
      active = frames = null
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
      frames = groundFrames(next)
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
    busy(t, mode, moving) {
      return visible && mode === current && !!frames?.blocked(t, moving)
    },
    sent(t) {
      if (visible) frames?.sent(t)
    },
    state() {
      return active ? (visible ? (current === 'high' ? 'high' : 'balanced') : 'standby') : reason
    },
    dispose() {
      disposed = true
      generation++
      active?.dispose()
      active = frames = null
    },
  }
}
