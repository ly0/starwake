// Browser helpers operate only on visible controls and normal server replies.
import assert from 'node:assert/strict'
export const ctl = (task, arg) =>
  `#content [data-do=press][data-task="${task}"]` + (arg == null ? '' : `[data-arg="${arg}"]`)
export function bench({ p, click, wait }, touch = false) {
  const point = (q) => (touch ? p.locator(q).first().tap() : click(q))
  const act = (task, arg) => point(ctl(task, arg))
  const desk = () => p.evaluate(() => messages.press)
  const state = async (mode, id) => {
    await wait(
      ([mode, id]) => {
        const root = document.querySelector('.pb')
        return (
          root?.dataset.state === mode &&
          (!id || +root.dataset.part === id) &&
          (mode === 'receipt' || messages.press?.request?.action === mode)
        )
      },
      [mode, id],
    )
    return desk()
  }
  const enabled = async (action, timeout = 15000) => {
    await p.locator(ctl('sign', action) + ':enabled').waitFor({ timeout })
    const res = await desk()
    assert.equal(res.request.action, action)
    assert.ok(res.quote.key && !res.quote.blocked)
    return res
  }
  const submit = async (action, verify, timeout) => {
    const d = await enabled(action, timeout)
    const before = d.ledger.ref
    await act('sign', action)
    if (!['cancel', 'deliver', 'pack', 'store'].includes(action)) {
      const sheet = p.locator('#checkAction .pb-invoice')
      await sheet.waitFor()
      if (verify) await verify(await sheet.innerText(), d)
      assert.equal((await desk()).ledger.ref, before, 'opening the invoice should not commit')
      await point('#checkAction [data-do=yes]')
    }
    await wait((n) => messages.press.ledger.ref === n, before + 1)
    return desk()
  }
  const select = async (id) => {
    if (!(await p.locator('.pb-archive').isVisible())) await act('view')
    await act('shelf', 'catalog')
    await act('entry', id)
  }
  const open = async () => {
    await p.keyboard.press('Shift+u')
    await p.locator('.pb').waitFor()
  }
  const finish = async (duration = 30000) => {
    await submit('deliver', null, duration)
    await state('receipt')
    return p.locator('.pb-delivery').innerText()
  }
  return { point, act, desk, state, enabled, submit, select, open, finish }
}
