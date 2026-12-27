// While looking in from outside, spend at most one idle interval per
// part of the deck. Sitting down never has to wait for this path.
export function idleDeck(station, rain, host = globalThis) {
  let pending,
    wet = false,
    prepared = false,
    done = !host.requestIdleCallback
  function run(deadline) {
    pending = undefined
    if (done || deadline.timeRemaining() < 5) return
    if (!prepared) {
      station.prepare()
      prepared = true
      done = !rain
    } else if (wet) done = rain.prime()
  }
  return {
    afterFrame(raining) {
      if (done) return
      wet = raining
      if (pending == null && (!prepared || wet)) pending = host.requestIdleCallback(run)
    },
    stop() {
      done = true
      if (pending != null) host.cancelIdleCallback(pending)
      pending = undefined
    },
  }
}
