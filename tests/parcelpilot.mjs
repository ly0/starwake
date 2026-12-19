// Chrome controls shared by isolated market scenarios.
const touch = process.env.SW_TOUCH === '1'
const gpu = process.env.SW_GPU === '1'
export const btn = (op) => '[data-act=begin][data-op=' + op + ']'
const tab = '.paneTabs [data-tab=parcel]'
export async function screen(pilot, id) {
  const actor = await pilot(touch ? 390 : 1480, touch ? 844 : 938, id)
  const { p, wait, snapshot } = actor
  p.on('pageerror', (e) => console.error('market error', e.stack.slice(0, 380)))
  const hit = async (sel) => {
    const el = p.locator(sel).filter({ visible: true }).first()
    if (touch) await el.tap()
    else await el.click()
  }
  const pane = async (name) => {
    if (touch) await hit('.pq-mode [data-panel=' + name + ']')
  }
  const enter = async () => {
    await p.keyboard.press('b')
    await hit(tab)
    await wait(() => messages.parcel?.docked === true && document.querySelector('.pq-hero'))
    if (gpu) await wait(() => document.querySelector('.pq .model-holder canvas'))
  }
  async function quote(op, qty = 1, price = 0, query = '') {
    await hit(query || btn(op))
    if (qty !== 1 && op !== 'cancel') await p.locator('.pq [data-pq=quantity]').fill(String(qty))
    if (price) await p.locator('.pq [data-pq=limitPrice]').fill(String(price))
    await wait(
      ([op, n, k]) =>
        messages.parcel?.request?.action === op &&
        messages.parcel.request.count === n &&
        (!k || messages.parcel.request.price === k) &&
        document.querySelector('.pq-confirm:enabled'),
      [op, qty, price],
    )
  }
  async function sign(op, proof = '') {
    const ref = await p.evaluate(() => messages.parcel.ref)
    await hit('.pq-confirm')
    if (proof) await snapshot(proof)
    await hit('#checkAction [data-do=yes]')
    await wait(
      (n) => messages.parcel?.ref === n + 1 && document.querySelector('.pq-flash:not(.warning)'),
      ref,
    )
  }
  const trade = async (op, n = 1, price = 0, query = '', proof = '') => {
    await quote(op, n, price, query)
    await sign(op, proof)
  }
  const stock = (key) => p.evaluate((k) => messages.parcel.stock[k], key)
  return { ...actor, hit, pane, enter, quote, sign, trade, stock }
}
