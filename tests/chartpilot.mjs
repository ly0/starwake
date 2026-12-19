import assert from 'node:assert/strict'
export async function charter(pilot, i = 0, w = 1440, h = 900) {
  const face = await pilot(w, h, i)
  const { p, wait, click, snapshot } = face
  p.setDefaultTimeout(11000)
  const peek = () => p.evaluate(() => messages.workshop)
  const read = (fn) => p.evaluate(fn)
  const cmd = (key) => p.locator('#content [data-cmd="' + key + '"]')
  const qFor = (key) =>
    p.locator(
      '#content [data-cmd="quote"][data-meta*=":' +
        String.fromCharCode(92) +
        '"' +
        key +
        String.fromCharCode(92) +
        '""]',
    )
  const hit = async (key, label) => {
    const b = cmd(key)
    await (label ? b.filter({ hasText: label }) : b).first().click()
  }
  const set = (label) => hit('set', label)
  const ct = (key) => p.locator('#content [data-ct="' + key + '"]').first()
  const input = async (k, n) => ct(k).fill(String(n))
  const pick = async (k, n) => ct(k).selectOption(String(n))
  const quote = async (key, which = 0) => {
    const x = typeof which === 'number' ? qFor(key).nth(which) : qFor(key).filter({ hasText: which }).first()
    await x.click()
    await wait((k) => document.querySelector('.ct-veil') && messages.workshop?.quote?.action === k, key)
    return (await peek()).quote
  }
  const sign = async (key) => {
    const stamp = (await peek()).ref
    await hit('commit')
    await wait(
      ([k, r]) =>
        (messages.workshop?.ref > r && !document.querySelector('.ct-veil')) ||
        (messages.workshop?.message &&
          messages.workshop?.request.action === k &&
          messages.workshop?.message !== ''),
      [key, stamp],
    )
    const result = await peek()
    assert.ok(result.ref > stamp, key + ' failed ' + result.message)
    console.log('confirmed', key, result.balance)
    return result
  }
  const trade = async (key, n = 0) => {
    const q = await quote(key, n)
    assert.ok(!q.blocked && q.key, key + ' ' + q.blocked)
    return sign(key)
  }
  const arrive = async (key) =>
    wait(
      (k) => messages.workshop?.request.page === k && !!document.querySelector('.ct-' + k + ' .ct-top'),
      key,
    )
  const shortcut = async (key, code) => {
    if(key === 'course' && code === 'k'){
      // Shift+K opens the combat log. Enter through the real skills tab.
      await p.keyboard.press('k')
      await face.tab('specialty')
    } else await p.keyboard.press('Shift+' + code)
    await arrive(key)
  }
  const stable = async (label) => {
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('.ct-window img')]
          .filter(
            (a) =>
              a.getBoundingClientRect().top > 0 &&
              a.getBoundingClientRect().top < innerHeight &&
              a.offsetWidth,
          )
          .every((a) => a.complete && a.naturalWidth > 0),
      null,
      { timeout: 7000 },
    )
    await snapshot(label)
    const errors = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.ct-window,.ct-window .ct-read,.ct-productbar,.ct-window .ct-card,.ct-sheet,.ct-top,.ct-picker',
        ),
      ]
        .filter((a) => a.clientWidth && a.scrollWidth > a.clientWidth + 3)
        .map((a) => a.className + ' ' + a.clientWidth + ' ' + a.scrollWidth),
    )
    assert.deepEqual(errors, [], 'overflow at ' + label + ' ' + JSON.stringify(errors))
  }
  return {
    ...face,
    read,
    peek,
    cmd,
    qFor,
    hit,
    set,
    ct,
    input,
    pick,
    quote,
    sign,
    trade,
    arrive,
    shortcut,
    stable,
  }
}
