import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
await game(async (pilot) => {
  const { p, click, open, close, wait, action, snapshot } = await pilot()
  const claim = async (chapter) => {
    await wait(
      (n) => messages.brief?.career?.chapter === n - 1 && messages.brief.career.achieved > 0,
      chapter,
    )
    await click('#dossier button')
    await action('chapter')
    await wait((n) => messages.brief.career.chapter === n, chapter)
    await close()
  }
  await open('tasks')
  assert.equal(await p.locator('.chapters .shelf-item').count(), 15)
  await action('fly')
  await wait(()=>document.querySelector('#rows [data-hop="way-30"].active'))
  assert.equal(await p.locator('#rows .asteroid[data-select]').count(),0)
  await p.keyboard.press('s')
  await wait(()=>messages.scene.sector.orbit===30 && messages.self.action==='idle',null,48000)
  await p.keyboard.press('F2')
  await wait(() => messages.self.cargo >= 20,null,43000)
  await p.keyboard.press('Space')
  await claim(1)
  await p.keyboard.press('d')
  await p.keyboard.press('3')
  await wait(() => messages.self.docked,null,58000)
  await claim(2)
  await open('industry')
  await action('produce')
  await wait(() => messages.brief.career.jobs?.length === 1)
  await snapshot('check-production')
  await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 24000)
  await action('collect')
  await wait(() => messages.brief.career.items[6] === 5)
  await close()
  await claim(3)
  await click('#services [data-act=undock]')
  await wait(() => !messages.self.docked)
  await open('scan')
  await action('scan')
  await wait(() => messages.self.sectorScan)
  await wait(() => messages.scene.entities.filter((e) => e.kind === 'echo').length === 2)
  await snapshot('check-scan')
  await close()
  await claim(4)
  await open('scan')
  await click('#content [data-action=recover]')
  await p.keyboard.press('3')
  await wait(() => messages.self.signal, null, 30000)
  await snapshot('check-tone')
  for (let stage = 0; stage < 3; stage++) {
    await wait(
      (n) =>
        (messages.self.sync || 0) === n &&
        document.querySelector('.tones button')?.dataset.index === String(n),
      stage,
    )
    const option = await p.evaluate(() => {
      const points = document.querySelector('.wave polyline').getAttribute('points')
      return [...document.querySelectorAll('.tones polyline')].findIndex(
        (e) => e.getAttribute('points') === points,
      )
    })
    assert.ok(option >= 0)
    await p.locator('.tones button').nth(option).click()
  }
  await wait(() => messages.brief.career.items[5] >= 1 && messages.self.action === 'idle')
  await claim(5)
  await p.reload()
  await wait(
    () =>
      messages.brief?.career.chapter === 5 &&
      messages.brief.career.items[6] === 5 &&
      messages.brief.career.items[5] >= 1,
  )
  console.log(
    'PASS first five campaign chapters through real mining, docking, industry, scanner, three reference waveform matches and durable rewards',
  )
})
