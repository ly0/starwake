import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const b = await charter(pilot, 1, 1180, 768)
    const a = await charter(pilot, 0)
    const { p, read, click, wait, hit, stable, shortcut } = a
    await b.shortcut('wing', 'a')
    await b.hit('wing', /^放飞/)
    await b.wait(() => messages.wingStatus?.load.air === 1)
    await b.hit('wing', /^待命/)
    await b.wait(() => messages.wingStatus?.crew?.some((u) => u.order === 'hold'))
    await shortcut('survey', 'x')
    await wait(() => messages.survey?.powered && messages.survey?.array === 8)
    await a.set('远场')
    const records = async () => {
      await hit('signal', '开始分析')
      await wait(() => messages.survey?.ready > 0)
      const end = await read(() => messages.survey.ready)
      await wait((t) => messages.survey.time >= t && !messages.survey.ready, end, 22500)
      const rows = await read(() => messages.survey.rows.filter((r) => r.snapshot))
      console.log(rows.map((r) => [r.code, r.group, r.percent, r.title]))
      return rows
    }
    let q = await records()
    assert(q.length >= 3)
    assert(q.some((r) => r.percent < 2500 && !r.group && !r.title))
    await stable('broad')
    let i = 0
    let chosen
    const ignore = new Set()
    while (!chosen && i++ < 16) {
      const row =
        q.find((r) => r.group === '舰船') ||
        q.filter((r) => !r.group && !ignore.has(r.code)).sort((a, b) => b.percent - a.percent)[0]
      if (!row) {
        await hit('resetArray')
        q = await records()
        continue
      }
      if (row.known && row.group === '舰船') {
        chosen = row
        break
      }
      await click('[data-signal="' + row.code + '"]')
      if (!row.group) {
        ignore.add(row.code)
        await p.locator('.ct-steps .btn').filter({ hasText: /^16$/ }).click()
      } else await hit('fix')
      q = await records()
    }
    assert(chosen?.known && chosen.distance > 0 && !chosen.local)
    assert(q.some((x) => x.group === '无人机'))
    assert.equal(await read(() => JSON.stringify(messages.survey).includes('ub222222222222222')), false)
    await click('[data-signal="' + chosen.code + '"]')
    await stable('fix')
    for (const width of [760, 390, 320, 1440]) {
      await p.setViewportSize({ width, height: 849 })
      await stable('contact' + width)
    }
    await hit('signal', '跃迁至信号')
    await wait(() => messages.scene?.sector.orbit === 5, null, 51000)
    await wait(() => messages.survey?.rows?.some((r) => r.snapshot && r.local))
    await stable('arrival')
    await hit('signal', '收回')
    await wait(() => !messages.survey.expires && !messages.survey.rows.some((r) => r.snapshot))
    await a.close()
    await a.snapshot('close')
    assert.deepEqual(errors, [])
    console.log('PASS timed remote array, private samples, drone visibility, warp, withdrawal')
  },
  await chartworld('hunt'),
)
