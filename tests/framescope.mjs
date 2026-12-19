// Opt-in timing in an isolated test tab. Count browser frames independently
// from any video recorder. The counters do not change the game or insert waits.
export async function begin(page) {
  await page.evaluate(() => {
    const scope = (window.coastScope = { ticks: [], heavy: [], gl: [] })
    const tick = (t) => {
      const me = messages.self,
        scene = messages.scene
      const light = document.querySelector('#world')?.dataset.foldLight || ''
      const now = performance.now()
      scope.ticks.push({
        now,
        t,
        at: performance.timeOrigin + now,
        frame: scene.frame,
        action: me.action,
        orbit: scene.sector.orbit || 0,
        light,
      })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          scope.heavy.push([
            Math.round(e.startTime),
            Math.round(e.duration),
            ...e.scripts
              .filter((s) => s.duration > 15)
              .map((s) => [
                s.sourceURL.split('/').pop(),
                s.sourceFunctionName,
                s.sourceCharPosition,
                s.invoker,
                Math.round(s.duration),
              ]),
          ])
      }).observe({ type: 'long-animation-frame' })
    }
    // Collect the time taken inside relatively expensive driver calls.
    for (const key of [
      'linkProgram',
      'getProgramParameter',
      'compileShader',
      'getUniformLocation',
      'getShaderParameter',
      'texImage2D',
      'texSubImage2D',
      'bufferData',
      'readPixels',
      'blitFramebuffer',
      'getActiveUniform',
      'useProgram',
      'drawImage',
      'drawElements',
      'drawArrays',
      'getContext',
      'getBoundingClientRect',
      'getComputedTextLength',
      'toDataURL',
      'createProgram',
      'getActiveAttrib',
      'getAttribLocation',
      'getUniform',
      'bindVertexArray',
      'texStorage2D',
      'bindFramebuffer',
      'generateMipmap',
      'flush',
      'getParameter',
    ]) {
      const proto = [CanvasRenderingContext2D, HTMLCanvasElement, Element, WebGL2RenderingContext]
        .map((t) => t.prototype)
        .find((x) => typeof x[key] === 'function')
      if (!proto) continue
      const orig = proto[key]
      proto[key] = function (...args) {
        const now = performance.now()
        const out = Reflect.apply(orig, this, args)
        const delta = performance.now() - now
        if (delta > 5 || key === 'texSubImage2D') {
          const input = args.find(
            (x) =>
              x instanceof HTMLImageElement ||
              x instanceof HTMLCanvasElement ||
              (typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap) ||
              ArrayBuffer.isView(x),
          )
          const desc =
            input?.src?.split('/').pop()?.slice(-40) || input?.byteLength || input?.width || ''
          scope.gl.push([key, Math.round(now), +delta.toFixed(2), desc, messages.self.action])
        }
        return out
      }
    }
  })
}
export async function stats(page, tag) {
  const r = await page.evaluate(() => {
    const { ticks, gl, heavy } = window.coastScope
    const intervals = ticks
      .slice(1)
      .map((t, i) => [
        Math.round(ticks[i].now),
        Math.round(t.now - ticks[i].now),
        t.action,
        t.orbit,
        t.frame,
        t.light,
      ])
      .sort((a, b) => b[1] - a[1])
    return {
      n: intervals.length,
      p99: intervals[Math.floor(intervals.length * 0.01)],
      max: intervals.slice(0, 4),
      heavy: heavy.slice(0, 7),
      gl: gl.slice(0, 32),
    }
  })
  console.log(tag, JSON.stringify(r))
}

// Optional source-level samples during the actual handover. Only record
// function names and timings, no protocol payloads or screenshots.
export async function sample(page) {
  const c = await page.context().newCDPSession(page)
  await c.send('Profiler.enable')
  await c.send('Profiler.setSamplingInterval', { interval: 220 })
  await c.send('Profiler.start')
  return async (tag) => {
    const {
      profile: { nodes, samples, timeDeltas },
    } = await c.send('Profiler.stop')
    await c.detach()
    const callers = new Map()
    for (const n of nodes) for (const child of n.children || []) callers.set(child, n.id)
    const byId = new Map(nodes.map((q) => [q.id, q.callFrame]))
    const top = new Map()
    for (let i = 1; i < samples.length; i++) {
      const path = []
      for (let k = samples[i]; k != null && path.length < 6; k = callers.get(k)) {
        const f = byId.get(k)
        path.push(
          (f.functionName || '-') +
            (f.url ? '/' + f.url.split('/').pop() + ':' + f.lineNumber : ''),
        )
      }
      const key = path.join(' ')
      top.set(key, (top.get(key) || 0) + timeDeltas[i])
    }
    console.log(tag, JSON.stringify([...top].sort((a, b) => b[1] - a[1]).slice(0, 9)))
  }
}
