// The tower accepts one revision at a time. Keep quick successive inputs on
// independent racks until the preceding revision arrives. Never change a mark,
// choose another module, resubmit a rejected command or carry area consents.
const timed = new Set(['load', 'unload', 'once', 'repeat', 'halt'])
export function deckOrders(transmit, toast, now = () => performance.now()) {
  let pending = null
  const buffer = []
  const reset = () => {
    pending = null
    buffer.length = 0
  }
  function start(p) {
    if (!transmit(p)) {
      reset()
      return false
    }
    pending = { p, time: now() }
    return true
  }
  function signal(p) {
    if (p.mode === 'release') {
      reset()
      return transmit(p)
    }
    if (
      !pending ||
      pending.p.trade !== p.trade ||
      p.runId !== pending.p.runId ||
      now() - pending.time >= 1100
    ) {
      reset()
      return start(p)
    }
    if (p.mode === 'cease') {
      buffer.length = 0
      buffer.push({ p, time: now() })
      return true
    }
    const conflict =
      (timed.has(pending.p.mode) && pending.p.slot === p.slot) ||
      buffer.some((x) => x.p.mode === 'cease' || x.p.slot === p.slot)
    if (!timed.has(p.mode) || !p.runId || conflict || buffer.length >= 7) {
      toast('上一条指令尚未确认，请稍后再试', false)
      return false
    }
    buffer.push({ p, time: now() })
    return true
  }
  function receive(v, eligible) {
    if (!pending) return
    if (!v?.session || pending.p.runId !== v.session || pending.p.ref !== v.post) {
      reset()
      return
    }
    if (v.sequence === pending.p.trade && now() - pending.time < 1100) return
    if (v.sequence !== pending.p.trade + 1 || now() - pending.time >= 1100) {
      if (buffer.length) toast('火控确认超时，已取消后续指令', false)
      reset()
      return
    }
    pending = null
    while (buffer.length) {
      const { p, time } = buffer.shift()
      if (p.mode === 'cease') return start({ ...p, trade: v.sequence })
      const r = v.racks?.find((r) => r.slot === p.slot)
      if (
        now() - time < 1350 &&
        r &&
        r.mount === p.item &&
        (r.clip.stamp || 0) === p.price &&
        (r.clip.charge || 0) === p.charge &&
        (r.clip.units || 0) === p.value &&
        eligible(p, r)
      )
        return start({ ...p, trade: v.sequence })
      toast('机架或目标状态已变化，请重新下达指令', false)
    }
  }
  return { reset, signal, receive }
}
